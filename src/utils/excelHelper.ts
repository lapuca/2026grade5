import * as XLSX from 'xlsx';
import { Gender, Student, TraitDefinition } from '../types';
import { buildTraitMap } from '../constants/traits';
import { matchTraitsFromText, parseBulkStudents } from './allocator';

export interface ParsedExcelResult {
  students: Omit<Student, 'id' | 'assignedClass' | 'locked'>[];
  sheetNames: string[];
  hasExplicitClassColumn: boolean;
  hasExplicitGenderColumn: boolean;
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
            idx !== colNote
          ) {
            const val = String(cell ?? '').trim();
            if (val) extraTexts.push(val);
          }
        });

        const traits = matchTraitsFromText(
          [traitsText, ...extraTexts].join(' '),
          gender,
          traitDefs
        );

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

export function downloadExcelTemplate(
  traitDefs: TraitDefinition[],
  sourceClassCount: number
) {
  const wb = XLSX.utils.book_new();

  const wsData = [['기존반', '출석번호', '성별', '이름', '특성', '비고']];
  const ws1 = XLSX.utils.aoa_to_sheet(wsData);
  ws1['!cols'] = [
    { wch: 10 },
    { wch: 10 },
    { wch: 8 },
    { wch: 14 },
    { wch: 32 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, '학생명단');

  const guideRows = [
    ['항목', '입력 방법', '설명'],
    ['기존반', `1 ~ ${sourceClassCount} 또는 1반 ~ ${sourceClassCount}반`, '현재 소속된 반을 입력합니다. (시트 이름을 1반, 2반으로 나누어 올려도 자동 인식됩니다.)'],
    ['출석번호', '숫자 (선택)', '기존 반에서의 출석번호를 입력합니다.'],
    ['성별', '남 또는 여', '남학생은 남, 여학생은 여로 입력합니다.'],
    ['이름', '학생 성명', '학생 이름을 입력합니다.'],
    ['특성', '쉼표(,)로 구분하여 여러 개 입력 가능', '아래 등록된 특성명을 입력하면 업로드 시 자동으로 체크됩니다.'],
    ['비고', '자유 입력', '교사 참고 메모를 입력합니다.'],
    ['', '', ''],
    ['현재 등록된 분반 고려 특성 목록', '단축명', '적용 성별'],
    ...traitDefs.map((t) => [
      t.label,
      t.shortLabel,
      t.applicableTo === 'M' ? '남학생' : t.applicableTo === 'F' ? '여학생' : '공통(남·여)',
    ]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(guideRows);
  ws2['!cols'] = [{ wch: 28 }, { wch: 30 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, ws2, '입력안내');

  XLSX.writeFile(wb, '학급_분반_명단_입력양식.xlsx');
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
