import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { Gender, Student, TraitDefinition } from '../types';
import { buildTraitMap } from '../constants/traits';
import { matchTraitsFromText, parseBulkStudents } from './allocator';

export interface ParsedExcelResult {
  students: Omit<Student, 'id' | 'assignedClass' | 'locked'>[];
  sheetNames: string[];
  hasExplicitClassColumn: boolean;
  hasExplicitGenderColumn: boolean;
}

function colToLetter(col: number): string {
  let temp = col;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

function normalizeHeaderKey(text: string): string {
  return text
    .replace(/\[(남|여|공통)\]/g, '')
    .replace(/\((남|여|공통|선택)\)/g, '')
    .replace(/[\r\n\s]+/g, '')
    .toLowerCase();
}

function matchHeaderToTrait(
  headerText: string,
  traitDefs: TraitDefinition[]
): TraitDefinition | null {
  const cleaned = normalizeHeaderKey(headerText);
  if (!cleaned) return null;

  for (const t of traitDefs) {
    if (
      cleaned === normalizeHeaderKey(t.label) ||
      cleaned === normalizeHeaderKey(t.shortLabel) ||
      cleaned === normalizeHeaderKey(t.id)
    ) {
      return t;
    }
  }

  const sortedByLen = [...traitDefs].sort(
    (a, b) => normalizeHeaderKey(b.label).length - normalizeHeaderKey(a.label).length
  );
  for (const t of sortedByLen) {
    const labelKey = normalizeHeaderKey(t.label);
    const shortKey = normalizeHeaderKey(t.shortLabel);
    if (
      (labelKey.length >= 2 && cleaned.includes(labelKey)) ||
      (shortKey.length >= 2 && cleaned.includes(shortKey))
    ) {
      return t;
    }
  }

  return null;
}

function isAffirmativeCell(raw: unknown, trait: TraitDefinition): boolean {
  if (raw === true || raw === 1) return true;
  const str = String(raw ?? '').trim();
  if (!str) return false;
  if (/^(-|--|x|n|no|false|0|없음|해당없음|해제|미해당|아니오)$/i.test(str)) {
    return false;
  }
  if (/^(o|○|●|◎|v|✓|✔|☑|✅|1|y|yes|true|예|해당|체크|있음|선택)$/i.test(str)) {
    return true;
  }
  const cleaned = normalizeHeaderKey(str);
  return (
    cleaned === normalizeHeaderKey(trait.label) ||
    cleaned === normalizeHeaderKey(trait.shortLabel)
  );
}

function parseGenderCell(raw: string): Gender | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (/^(남|남자|남학생|m|male)$/.test(s)) return 'M';
  if (/^(여|여자|여학생|f|female)$/.test(s)) return 'F';
  return null;
}

function parseClassCell(raw: string, maxClass: number): number | null {
  const s = raw.trim();
  if (!s) return null;
  const banMatch = s.match(/(\d{1,2})\s*반/);
  if (banMatch) {
    const num = Number(banMatch[1]);
    if (num >= 1 && num <= maxClass) return num;
  }
  const dashMatch = s.match(/^\d{1,2}[-.](\d{1,2})$/);
  if (dashMatch) {
    const num = Number(dashMatch[1]);
    if (num >= 1 && num <= maxClass) return num;
  }
  const plainMatch = s.match(/^(\d{1,2})$/);
  if (plainMatch) {
    const num = Number(plainMatch[1]);
    if (num >= 1 && num <= maxClass) return num;
  }
  return null;
}

function parseNumberCell(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})\s*번?$/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 99) return n;
  }
  return null;
}

function extractClassFromSheetName(sheetName: string, maxClass: number): number | null {
  const banMatch = sheetName.match(/(\d{1,2})\s*반/);
  if (banMatch) {
    const num = Number(banMatch[1]);
    if (num >= 1 && num <= maxClass) return num;
  }
  const numOnly = sheetName.trim().match(/^(\d{1,2})$/);
  if (numOnly) {
    const num = Number(numOnly[1]);
    if (num >= 1 && num <= maxClass) return num;
  }
  return null;
}

export async function parseExcelOrCsvFile(
  file: File,
  traitDefs: TraitDefinition[],
  defaultPrevClass: number,
  defaultGender: Gender,
  maxPrevClass: number
): Promise<ParsedExcelResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = await file.text();
    const lines = text.split(/\r?\n/);
    const filtered = lines.filter((line, idx) => {
      if (idx === 0 && (line.includes('이름') || line.includes('성명'))) {
        return false;
      }
      return line.trim().length > 0;
    });
    const students = parseBulkStudents(
      filtered.join('\n'),
      defaultPrevClass,
      defaultGender,
      maxPrevClass,
      traitDefs
    );
    return {
      students,
      sheetNames: [file.name],
      hasExplicitClassColumn: true,
      hasExplicitGenderColumn: true,
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const collected: Omit<Student, 'id' | 'assignedClass' | 'locked'>[] = [];
  let hasExplicitClassColumn = false;
  let hasExplicitGenderColumn = false;

  for (const sheetName of workbook.SheetNames) {
    if (sheetName.includes('안내') || sheetName.includes('설명') || sheetName.includes('가이드')) {
      continue;
    }

    const ws = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!rows || rows.length === 0) continue;

    const sheetClassDefault =
      extractClassFromSheetName(sheetName, maxPrevClass) ?? defaultPrevClass;
    if (extractClassFromSheetName(sheetName, maxPrevClass) !== null) {
      hasExplicitClassColumn = true;
    }

    let headerIdx = -1;
    let colName = -1;
    let colClass = -1;
    let colNumber = -1;
    let colGender = -1;
    let colTraits = -1;
    let colNote = -1;
    const traitColumnMap = new Map<number, TraitDefinition>();

    for (let r = 0; r < Math.min(5, rows.length); r++) {
      const row = rows[r].map((cell) => String(cell ?? '').trim());
      const nameIdx = row.findIndex((c) =>
        /^(이름|성명|학생명|학생이름|name)$/i.test(c.replace(/\s+/g, ''))
      );
      if (nameIdx !== -1) {
        headerIdx = r;
        colName = nameIdx;
        colClass = row.findIndex((c) =>
          /^(반|기존반|학급|현재반|출신반|class)$/i.test(c.replace(/\s+/g, ''))
        );
        colNumber = row.findIndex((c) =>
          /^(번호|출석번호|기존번호|기존출석번호|연번|no\.?)$/i.test(c.replace(/\s+/g, ''))
        );
        colGender = row.findIndex((c) =>
          /^(성별|남녀|gender|sex)$/i.test(c.replace(/\s+/g, ''))
        );
        colTraits = row.findIndex((c) =>
          /^(특성|분반특성|고려특성|특징|성향|traits?)$/i.test(c.replace(/\s+/g, ''))
        );
        colNote = row.findIndex((c) =>
          /^(비고|메모|특이사항|참고|note)$/i.test(c.replace(/\s+/g, ''))
        );

        row.forEach((cellText, idx) => {
          if (
            idx === colName ||
            idx === colClass ||
            idx === colNumber ||
            idx === colGender ||
            idx === colTraits ||
            idx === colNote
          ) {
            return;
          }
          const matched = matchHeaderToTrait(cellText, traitDefs);
          if (matched) {
            traitColumnMap.set(idx, matched);
          }
        });
        break;
      }
    }

    if (headerIdx !== -1 && colName !== -1) {
      if (colClass !== -1) hasExplicitClassColumn = true;
      if (colGender !== -1) hasExplicitGenderColumn = true;

      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        const rawName = String(row[colName] ?? '').trim();
        if (!rawName) continue;

        let prevClass = sheetClassDefault;
        if (colClass !== -1) {
          const parsedCls = parseClassCell(String(row[colClass] ?? ''), maxPrevClass);
          if (parsedCls !== null) prevClass = parsedCls;
        }

        let prevNumber: number | null = null;
        if (colNumber !== -1) {
          prevNumber = parseNumberCell(String(row[colNumber] ?? ''));
        }

        let gender: Gender = defaultGender;
        if (colGender !== -1) {
          const parsedG = parseGenderCell(String(row[colGender] ?? ''));
          if (parsedG !== null) gender = parsedG;
        }

        const matchedIds: string[] = [];

        // 1) Check dedicated clickable trait columns
        traitColumnMap.forEach((traitDef, colIdx) => {
          if (
            (traitDef.applicableTo === 'both' || traitDef.applicableTo === gender) &&
            isAffirmativeCell(row[colIdx], traitDef)
          ) {
            matchedIds.push(traitDef.id);
          }
        });

        // 2) Check legacy single "특성" text column + unmapped extra columns
        const traitsText = colTraits !== -1 ? String(row[colTraits] ?? '').trim() : '';
        const noteText = colNote !== -1 ? String(row[colNote] ?? '').trim() : '';

        const extraTexts: string[] = [];
        row.forEach((cell, idx) => {
          if (
            idx !== colName &&
            idx !== colClass &&
            idx !== colNumber &&
            idx !== colGender &&
            idx !== colTraits &&
            idx !== colNote &&
            !traitColumnMap.has(idx)
          ) {
            const val = String(cell ?? '').trim();
            if (val) extraTexts.push(val);
          }
        });

        const textTraits = matchTraitsFromText(
          [traitsText, ...extraTexts].join(' '),
          gender,
          traitDefs
        );

        const traits = Array.from(new Set([...matchedIds, ...textTraits]));

        collected.push({
          name: rawName,
          gender,
          prevClass,
          prevNumber,
          traits,
          note: noteText,
        });
      }
    } else {
      for (const row of rows) {
        const cells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
        if (cells.length === 0) continue;

        if (cells.length === 1 && (/^(번호|연번|no\.?)$/i.test(cells[0]) || /^\d+$/.test(cells[0]))) {
          continue;
        }

        let prevClass = sheetClassDefault;
        let prevNumber: number | null = null;
        let gender: Gender = defaultGender;
        let name = '';
        const textBucket: string[] = [];
        let note = '';

        for (const cell of cells) {
          const clsParsed =
            /반/.test(cell) || /^\d{1,2}[-.]\d{1,2}$/.test(cell)
              ? parseClassCell(cell, maxPrevClass)
              : null;
          if (clsParsed !== null) {
            prevClass = clsParsed;
            hasExplicitClassColumn = true;
            continue;
          }

          if (/^\d{1,2}번$/.test(cell)) {
            prevNumber = parseNumberCell(cell);
            continue;
          }

          if (cells.length >= 2 && /^\d{1,2}$/.test(cell) && !name) {
            const num = Number(cell);
            if (cell === cells[0] && num >= 1 && num <= maxPrevClass && !hasExplicitClassColumn) {
              prevClass = num;
              hasExplicitClassColumn = true;
              continue;
            }
            if (prevNumber === null && num >= 1 && num <= 60) {
              prevNumber = num;
              continue;
            }
          }

          const gParsed = parseGenderCell(cell);
          if (gParsed !== null) {
            gender = gParsed;
            hasExplicitGenderColumn = true;
            continue;
          }

          const matchedTraits = matchTraitsFromText(cell, gender, traitDefs);
          if (matchedTraits.length > 0 && name) {
            textBucket.push(cell);
            continue;
          }

          if (!name && !/^\d+$/.test(cell)) {
            name = cell.replace(/^\d+[.)\s]+/, '').trim();
          } else if (name) {
            if (matchTraitsFromText(cell, gender, traitDefs).length > 0) {
              textBucket.push(cell);
            } else {
              note = note ? `${note}, ${cell}` : cell;
            }
          }
        }

        if (name) {
          const traits = matchTraitsFromText(textBucket.join(' '), gender, traitDefs);
          collected.push({
            name,
            gender,
            prevClass,
            prevNumber,
            traits,
            note,
          });
        }
      }
    }
  }

  return {
    students: collected,
    sheetNames: workbook.SheetNames,
    hasExplicitClassColumn,
    hasExplicitGenderColumn,
  };
}

export async function downloadExcelTemplate(
  traitDefs: TraitDefinition[],
  sourceClassCount: number
): Promise<void> {
  const MAX_TEMPLATE_ROWS = 300;
  const ExcelNS = ExcelJS as unknown as {
    Workbook?: typeof ExcelJS.Workbook;
    default?: { Workbook?: typeof ExcelJS.Workbook };
  };
  const WorkbookCtor = ExcelNS.Workbook ?? ExcelNS.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook constructor unavailable');
  }

  const wb = new WorkbookCtor();
  wb.creator = '학급 분반 플래너';

  const ws = wb.addWorksheet('학생명단', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const baseStartHeaders = ['기존반', '출석번호', '성별', '이름'];
  const traitHeaders = traitDefs.map((t) =>
    t.applicableTo === 'M'
      ? `${t.label}\n[남]`
      : t.applicableTo === 'F'
      ? `${t.label}\n[여]`
      : t.label
  );
  const allHeaders = [...baseStartHeaders, ...traitHeaders, '비고'];

  const headerRow = ws.addRow(allHeaders);
  headerRow.height = 36;

  // Column widths (dynamically fit custom trait names)
  ws.getColumn(1).width = 10;
  ws.getColumn(2).width = 10;
  ws.getColumn(3).width = 9;
  ws.getColumn(4).width = 14;
  traitDefs.forEach((t, idx) => {
    ws.getColumn(5 + idx).width = Math.max(14, Math.min(24, Math.ceil(t.label.length * 1.9) + 4));
  });
  ws.getColumn(5 + traitDefs.length).width = 24;

  // Style header cells
  const noteColIndex = 5 + traitDefs.length;
  headerRow.eachCell((cell, colNumber) => {
    let bgArgb = 'FF1E293B'; // slate-800
    if (colNumber >= 5 && colNumber < noteColIndex) {
      const t = traitDefs[colNumber - 5];
      if (t.applicableTo === 'M') bgArgb = 'FF0369A1'; // sky-700
      else if (t.applicableTo === 'F') bgArgb = 'FFBE123C'; // rose-700
      else bgArgb = 'FF0F766E'; // teal-700
    }

    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgArgb },
    };
    cell.font = {
      bold: true,
      size: 10,
      color: { argb: 'FFFFFFFF' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  const classOptionsList = Array.from({ length: sourceClassCount }, (_, i) => `${i + 1}반`).join(',');
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };

  for (let r = 2; r <= MAX_TEMPLATE_ROWS; r++) {
    const row = ws.getRow(r);
    row.height = 22;

    const cClass = row.getCell(1);
    cClass.alignment = { vertical: 'middle', horizontal: 'center' };
    cClass.border = thinBorder;

    const cNum = row.getCell(2);
    cNum.alignment = { vertical: 'middle', horizontal: 'center' };
    cNum.border = thinBorder;

    const cGender = row.getCell(3);
    cGender.alignment = { vertical: 'middle', horizontal: 'center' };
    cGender.border = thinBorder;

    const cName = row.getCell(4);
    cName.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cName.border = thinBorder;

    for (let tIdx = 0; tIdx < traitDefs.length; tIdx++) {
      const cTrait = row.getCell(5 + tIdx);
      cTrait.alignment = { vertical: 'middle', horizontal: 'center' };
      cTrait.font = { bold: true, color: { argb: 'FF166534' } };
      cTrait.border = thinBorder;
    }

    const cNote = row.getCell(noteColIndex);
    cNote.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    cNote.border = thinBorder;
  }

  // Range-based Data Validations (clean XML, zero duplicate sqref)
  const dvManager = (
    ws as unknown as {
      dataValidations: { add: (ref: string, rule: ExcelJS.DataValidation) => void };
    }
  ).dataValidations;

  dvManager.add(`A2:A${MAX_TEMPLATE_ROWS}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`"${classOptionsList}"`],
    showErrorMessage: false,
  });

  dvManager.add(`C2:C${MAX_TEMPLATE_ROWS}`, {
    type: 'list',
    allowBlank: true,
    formulae: ['"남,여"'],
    showErrorMessage: false,
  });

  // Highlight selected "O" cells cleanly like checkboxes + attach click dropdown
  if (traitDefs.length > 0) {
    const firstTraitCol = colToLetter(5);
    const lastTraitCol = colToLetter(4 + traitDefs.length);
    const traitRange = `${firstTraitCol}2:${lastTraitCol}${MAX_TEMPLATE_ROWS}`;

    dvManager.add(traitRange, {
      type: 'list',
      allowBlank: true,
      formulae: ['"O"'],
      showErrorMessage: false,
    });

    ws.addConditionalFormatting({
      ref: traitRange,
      rules: [
        {
          type: 'cellIs',
          operator: 'equal',
          priority: 1,
          formulae: ['"O"'],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } },
            font: { bold: true, color: { argb: 'FF166534' } },
          },
        },
      ],
    });
  }

  // Guide Sheet
  const wsGuide = wb.addWorksheet('입력안내');
  wsGuide.getColumn(1).width = 28;
  wsGuide.getColumn(2).width = 30;
  wsGuide.getColumn(3).width = 58;

  const guideRows = [
    ['항목', '클릭 입력 방법', '설명'],
    [
      '기존반',
      `셀 클릭 → 드롭다운(${sourceClassCount}개반) 선택`,
      '현재 소속된 반을 클릭해 선택합니다. (시트를 1반, 2반으로 나누어 올려도 인식됩니다.)',
    ],
    ['출석번호', '숫자 입력 (선택)', '기존 반에서의 출석번호를 입력합니다.'],
    ['성별', '셀 클릭 → 드롭다운(남/여) 선택', '남 또는 여를 클릭해 선택합니다.'],
    ['이름', '학생 성명 입력', '학생 이름을 입력합니다.'],
    [
      '각 특성 열 (체크 방식)',
      '해당 특성 셀 클릭 → ▼ 클릭 → O 선택',
      '글자를 타이핑할 필요 없이 해당하는 특성 칸을 클릭해 O만 고르면 됩니다. (V, 1, ✓ 입력도 인식됩니다.)',
    ],
    ['비고', '자유 입력', '교사 참고 메모를 입력합니다.'],
    ['', '', ''],
    ['현재 등록된 분반 고려 특성 목록', '적용 성별', '설명'],
    ...traitDefs.map((t) => [
      t.label,
      t.applicableTo === 'M' ? '남학생' : t.applicableTo === 'F' ? '여학생' : '공통(남·여)',
      t.description || '-',
    ]),
  ];

  guideRows.forEach((rowVals, idx) => {
    const r = wsGuide.addRow(rowVals);
    r.height = 22;
    if (idx === 0 || idx === 8) {
      r.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      });
    } else {
      r.eachCell((cell) => {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        cell.border = thinBorder;
      });
    }
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '학급_분반_명단_입력양식.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildSortedClassRows(
  students: Student[],
  classNum: number,
  traitMap: Record<string, TraitDefinition>
): Array<Array<string | number>> {
  const boys = students
    .filter((s) => s.assignedClass === classNum && s.gender === 'M')
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const girls = students
    .filter((s) => s.assignedClass === classNum && s.gender === 'F')
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  const rows: Array<Array<string | number>> = [
    ['새번호(남여별)', '성별', '이름', '기존반', '기존출석번호', '고정여부', '특성', '비고'],
  ];

  boys.forEach((s, idx) => {
    rows.push([
      idx + 1,
      '남',
      s.name,
      `${s.prevClass}반`,
      s.prevNumber ?? '',
      s.locked ? '고정' : '',
      s.traits.map((t) => traitMap[t]?.label || t).join(', '),
      s.note || '',
    ]);
  });

  girls.forEach((s, idx) => {
    rows.push([
      idx + 1,
      '여',
      s.name,
      `${s.prevClass}반`,
      s.prevNumber ?? '',
      s.locked ? '고정' : '',
      s.traits.map((t) => traitMap[t]?.label || t).join(', '),
      s.note || '',
    ]);
  });

  return rows;
}

export function exportSingleClassExcel(
  students: Student[],
  classNum: number,
  traitDefs: TraitDefinition[]
) {
  const traitMap = buildTraitMap(traitDefs);
  const wb = XLSX.utils.book_new();
  const rows = buildSortedClassRows(students, classNum, traitMap);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 14 },
    { wch: 10 },
    { wch: 13 },
    { wch: 10 },
    { wch: 30 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, `새 ${classNum}반`);
  XLSX.writeFile(wb, `새_${classNum}반_분반명단.xlsx`);
}

export function exportAllClassesSeparately(
  students: Student[],
  targetClassCount: number,
  traitDefs: TraitDefinition[]
) {
  for (let c = 1; c <= targetClassCount; c++) {
    setTimeout(() => {
      exportSingleClassExcel(students, c, traitDefs);
    }, (c - 1) * 180);
  }
}

export function exportAllocationExcel(
  students: Student[],
  targetClassCount: number,
  traitDefs: TraitDefinition[]
) {
  const traitMap = buildTraitMap(traitDefs);
  const wb = XLSX.utils.book_new();

  const allRows: Array<Array<string | number>> = [
    ['배정반', '새번호(남여별)', '성별', '이름', '기존반', '기존출석번호', '고정여부', '특성', '비고'],
  ];

  for (let c = 1; c <= targetClassCount; c++) {
    const classRows = buildSortedClassRows(students, c, traitMap).slice(1);
    for (const r of classRows) {
      allRows.push([`${c}반`, ...r]);
    }
  }

  const wsAll = XLSX.utils.aoa_to_sheet(allRows);
  wsAll['!cols'] = [
    { wch: 10 },
    { wch: 14 },
    { wch: 8 },
    { wch: 14 },
    { wch: 10 },
    { wch: 13 },
    { wch: 10 },
    { wch: 30 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAll, '전체배정명단');

  for (let c = 1; c <= targetClassCount; c++) {
    const rows = buildSortedClassRows(students, c, traitMap);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 14 },
      { wch: 8 },
      { wch: 14 },
      { wch: 10 },
      { wch: 13 },
      { wch: 10 },
      { wch: 30 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, `새 ${c}반`);
  }

  XLSX.writeFile(wb, `학급_분반_결과_${targetClassCount}개반_전체.xlsx`);
}
