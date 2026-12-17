import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import {
  Gender,
  getConstraintStudentIds,
  PairConstraint,
  Student,
  TraitDefinition,
  TraitId,
} from '../types';
import {
  buildTraitMap,
  getTraitsForGender,
  getTraitStyle,
} from '../constants/traits';
import { parseBulkStudents } from '../utils/allocator';
import {
  downloadExcelTemplate,
  parseExcelOrCsvFile,
} from '../utils/excelHelper';

interface RosterInputViewProps {
  students: Student[];
  constraints: PairConstraint[];
  traitDefs: TraitDefinition[];
  sourceClassCount: number;
  onAddStudent: (student: Omit<Student, 'id' | 'assignedClass' | 'locked'>) => void;
  onBulkAddStudents: (list: Omit<Student, 'id' | 'assignedClass' | 'locked'>[]) => void;
  onUpdateStudent: (id: string, patch: Partial<Student>) => void;
  onDeleteStudent: (id: string) => void;
  onClearAll: () => void;
  onOpenTraitManager: () => void;
  onAddConstraint: (constraint: Omit<PairConstraint, 'id'>) => void;
}

export function RosterInputView({
  students,
  constraints,
  traitDefs,
  sourceClassCount,
  onAddStudent,
  onBulkAddStudents,
  onUpdateStudent,
  onDeleteStudent,
  onClearAll,
  onOpenTraitManager,
  onAddConstraint,
}: RosterInputViewProps) {
  const [selectedClassFilter, setSelectedClassFilter] = useState<number | 'all'>('all');
  const [genderFilter, setGenderFilter] = useState<Gender | 'all'>('all');
  const [traitFilter, setTraitFilter] = useState<TraitId | 'all' | 'any_trait'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Row selection checkboxes for quick separation/together grouping
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [groupReason, setGroupReason] = useState('');

  // Quick Add Form State
  const [newPrevClass, setNewPrevClass] = useState<number>(1);
  const [newPrevNumber, setNewPrevNumber] = useState<string>('');
  const [newGender, setNewGender] = useState<Gender>('M');
  const [newName, setNewName] = useState('');
  const [newTraits, setNewTraits] = useState<TraitId[]>([]);
  const [newNote, setNewNote] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Bulk Paste Modal State
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkPrevClass, setBulkPrevClass] = useState<number>(1);
  const [bulkGender, setBulkGender] = useState<Gender>('M');

  // Excel Upload State
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [uploadBanner, setUploadBanner] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingExcelData, setPendingExcelData] = useState<{
    fileName: string;
    students: Omit<Student, 'id' | 'assignedClass' | 'locked'>[];
    hasExplicitClassColumn: boolean;
    hasExplicitGenderColumn: boolean;
  } | null>(null);
  const [excelFallbackClass, setExcelFallbackClass] = useState<number>(1);
  const [excelFallbackGender, setExcelFallbackGender] = useState<Gender>('M');

  // Clear confirmation
  const [confirmClear, setConfirmClear] = useState(false);

  const traitMap = useMemo(() => buildTraitMap(traitDefs), [traitDefs]);
  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  // Map student ID -> constraint summary labels
  const studentConstraintSummary = useMemo(() => {
    const map = new Map<string, { separateCount: number; togetherCount: number; names: string[] }>();
    for (const c of constraints) {
      const ids = getConstraintStudentIds(c);
      for (const id of ids) {
        const entry = map.get(id) || { separateCount: 0, togetherCount: 0, names: [] };
        if (c.type === 'separate') entry.separateCount++;
        else entry.togetherCount++;
        const others = ids
          .filter((o) => o !== id)
          .map((o) => studentMap.get(o)?.name)
          .filter((n): n is string => Boolean(n));
        for (const n of others) {
          entry.names.push(`${c.type === 'separate' ? '금지' : '동반'}:${n}`);
        }
        map.set(id, entry);
      }
    }
    return map;
  }, [constraints, studentMap]);

  const classOptions = useMemo(
    () => Array.from({ length: sourceClassCount }, (_, i) => i + 1),
    [sourceClassCount]
  );

  const classSummaries = useMemo(() => {
    return classOptions.map((cls) => {
      const list = students.filter((s) => s.prevClass === cls);
      const boys = list.filter((s) => s.gender === 'M').length;
      const girls = list.filter((s) => s.gender === 'F').length;
      return { cls, total: list.length, boys, girls };
    });
  }, [students, classOptions]);

  const totalBoys = useMemo(() => students.filter((s) => s.gender === 'M').length, [students]);
  const totalGirls = useMemo(() => students.filter((s) => s.gender === 'F').length, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (selectedClassFilter !== 'all' && s.prevClass !== selectedClassFilter) return false;
        if (genderFilter !== 'all' && s.gender !== genderFilter) return false;
        if (traitFilter === 'any_trait' && s.traits.length === 0) return false;
        if (traitFilter !== 'all' && traitFilter !== 'any_trait' && !s.traits.includes(traitFilter))
          return false;
        if (q && !s.name.toLowerCase().includes(q) && !s.note.toLowerCase().includes(q))
          return false;
        return true;
      })
      .sort((a, b) => {
        if (a.prevClass !== b.prevClass) return a.prevClass - b.prevClass;
        const numA = a.prevNumber ?? 9999;
        const numB = b.prevNumber ?? 9999;
        if (numA !== numB) return numA - numB;
        if (a.gender !== b.gender) return a.gender === 'M' ? -1 : 1;
        return a.name.localeCompare(b.name, 'ko');
      });
  }, [students, selectedClassFilter, genderFilter, traitFilter, searchQuery]);

  const toggleRowCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGroupChecked = (type: 'separate' | 'together') => {
    const validIds = Array.from(new Set(checkedIds)).filter((id) => studentMap.has(id));
    if (validIds.length < 2) return;
    onAddConstraint({
      type,
      studentAId: validIds[0],
      studentBId: validIds[1],
      studentIds: validIds,
      reason: groupReason.trim(),
    });
    const names = validIds
      .map((id) => studentMap.get(id)?.name)
      .filter(Boolean)
      .join(', ');
    setUploadError(null);
    setUploadBanner(
      `${names} (${validIds.length}명)을 '${
        type === 'separate' ? '같은 반 금지(절대 분리)' : '같은 반 배정(필수 동반)'
      }'으로 묶었습니다.`
    );
    setCheckedIds([]);
    setGroupReason('');
  };

  const handleToggleNewTrait = (trait: TraitId) => {
    setNewTraits((prev) =>
      prev.includes(trait) ? prev.filter((t) => t !== trait) : [...prev, trait]
    );
  };

  const handleGenderSwitchInForm = (g: Gender) => {
    setNewGender(g);
    setNewTraits((prev) =>
      prev.filter((t) => {
        const meta = traitMap[t];
        return meta && (meta.applicableTo === 'both' || meta.applicableTo === g);
      })
    );
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const parsedNum = newPrevNumber.trim() ? Number(newPrevNumber.trim()) : null;
    const validNum =
      parsedNum !== null && Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : null;

    onAddStudent({
      name: trimmed,
      gender: newGender,
      prevClass: newPrevClass,
      prevNumber: validNum,
      traits: newTraits,
      note: newNote.trim(),
    });
    setNewName('');
    setNewPrevNumber(validNum !== null ? String(validNum + 1) : '');
    setNewTraits([]);
    setNewNote('');
    nameInputRef.current?.focus();
  };

  const toggleStudentTrait = (student: Student, trait: TraitId) => {
    const exists = student.traits.includes(trait);
    const nextTraits = exists
      ? student.traits.filter((t) => t !== trait)
      : [...student.traits, trait];
    onUpdateStudent(student.id, { traits: nextTraits });
  };

  const handleStudentGenderChange = (student: Student, gender: Gender) => {
    if (student.gender === gender) return;
    const cleanedTraits = student.traits.filter((t) => {
      const meta = traitMap[t];
      return meta && (meta.applicableTo === 'both' || meta.applicableTo === gender);
    });
    onUpdateStudent(student.id, { gender, traits: cleanedTraits });
  };

  const parsedBulkPreview = useMemo(() => {
    if (!bulkText.trim()) return [];
    return parseBulkStudents(
      bulkText,
      bulkPrevClass,
      bulkGender,
      sourceClassCount,
      traitDefs
    );
  }, [bulkText, bulkPrevClass, bulkGender, sourceClassCount, traitDefs]);

  const handleConfirmBulkImport = () => {
    if (parsedBulkPreview.length === 0) return;
    onBulkAddStudents(parsedBulkPreview);
    setUploadError(null);
    setUploadBanner(`${parsedBulkPreview.length}명의 학생이 명단에 추가되었습니다.`);
    setBulkText('');
    setShowBulkModal(false);
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadBanner(null);

    try {
      const defaultCls = selectedClassFilter === 'all' ? newPrevClass : selectedClassFilter;
      const result = await parseExcelOrCsvFile(
        file,
        traitDefs,
        defaultCls,
        newGender,
        sourceClassCount
      );

      if (result.students.length === 0) {
        setUploadError(
          '업로드한 파일에서 학생 이름을 찾지 못했습니다. "이름" 열이 포함된 엑셀 파일인지 확인해주세요.'
        );
        return;
      }

      if (result.hasExplicitClassColumn && result.hasExplicitGenderColumn) {
        onBulkAddStudents(result.students);
        const boys = result.students.filter((s) => s.gender === 'M').length;
        const girls = result.students.filter((s) => s.gender === 'F').length;
        setUploadBanner(
          `'${file.name}'에서 ${result.students.length}명(남 ${boys}명 · 여 ${girls}명)을 자동으로 입력했습니다.`
        );
      } else {
        setExcelFallbackClass(defaultCls);
        setExcelFallbackGender(newGender);
        setPendingExcelData({
          fileName: file.name,
          students: result.students,
          hasExplicitClassColumn: result.hasExplicitClassColumn,
          hasExplicitGenderColumn: result.hasExplicitGenderColumn,
        });
      }
    } catch {
      setUploadError(
        '엑셀 파일을 읽는 중 오류가 발생했습니다. .xlsx, .xls 또는 .csv 파일인지 확인해주세요.'
      );
    }
  };

  const handleConfirmPendingExcel = () => {
    if (!pendingExcelData) return;
    const finalized = pendingExcelData.students.map((s) => ({
      ...s,
      prevClass: pendingExcelData.hasExplicitClassColumn ? s.prevClass : excelFallbackClass,
      gender: pendingExcelData.hasExplicitGenderColumn ? s.gender : excelFallbackGender,
    }));
    onBulkAddStudents(finalized);
    const boys = finalized.filter((s) => s.gender === 'M').length;
    const girls = finalized.filter((s) => s.gender === 'F').length;
    setUploadBanner(
      `'${pendingExcelData.fileName}'에서 ${finalized.length}명(남 ${boys}명 · 여 ${girls}명)을 자동으로 입력했습니다.`
    );
    setPendingExcelData(null);
  };

  const handleDownloadTemplate = async () => {
    setUploadError(null);
    try {
      await downloadExcelTemplate(traitDefs, sourceClassCount);
      setUploadBanner(
        `현재 등록된 ${traitDefs.length}개 특성(${traitDefs
          .map((t) => t.label)
          .join(', ')})이 모두 반영된 클릭형 엑셀 양식을 다운로드했습니다.`
      );
    } catch {
      setUploadError('엑셀 양식을 생성하는 중 오류가 발생했습니다.');
    }
  };

  const formAvailableTraits = getTraitsForGender(traitDefs, newGender);
  const checkedStudentsList = checkedIds
    .map((id) => studentMap.get(id))
    .filter((s): s is Student => Boolean(s));

  return (
    <div className="space-y-6">
      {/* Page Title & Bulk Actions */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            현재 학급 학생 명단 및 특성 입력
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            현재 {sourceClassCount}개반 · 등록된 학생 {students.length}명 (남 {totalBoys}명 · 여 {totalGirls}명) · 모든 변경사항이 서버에 자동 저장됩니다
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => excelInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>엑셀 업로드 (.xlsx / .csv)</span>
          </button>
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.tsv,.txt"
            onChange={handleExcelFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              void handleDownloadTemplate();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>엑셀 양식 받기</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBulkPrevClass(selectedClassFilter === 'all' ? 1 : selectedClassFilter);
              setShowBulkModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4 text-slate-500" />
            <span>이름 붙여넣기</span>
          </button>

          <button
            type="button"
            onClick={onOpenTraitManager}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>분반 특성 추가·변경</span>
          </button>

          {students.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>명단 비우기</span>
            </button>
          )}

          {confirmClear && (
            <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              <span className="text-xs font-medium text-rose-800 whitespace-nowrap">전체 삭제할까요?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setCheckedIds([]);
                  setConfirmClear(false);
                  setUploadBanner(null);
                }}
                className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
              >
                삭제
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                취소
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Upload / Action Feedback Banners */}
      {uploadBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{uploadBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {uploadError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-900">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick Add Student Form */}
      <form
        onSubmit={handleQuickAddSubmit}
        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">기존 반</label>
            <select
              value={newPrevClass}
              onChange={(e) => {
                setNewPrevClass(Number(e.target.value));
                setNewPrevNumber('');
              }}
              className="h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
            >
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}반
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">출석번호</label>
            <input
              type="number"
              min={1}
              max={99}
              value={newPrevNumber}
              onChange={(e) => setNewPrevNumber(e.target.value)}
              placeholder="번호"
              className="h-9 px-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 w-16 tabular-nums"
            />
          </div>

          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => handleGenderSwitchInForm('M')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                newGender === 'M'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              남학생
            </button>
            <button
              type="button"
              onClick={() => handleGenderSwitchInForm('F')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                newGender === 'F'
                  ? 'bg-rose-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              여학생
            </button>
          </div>

          <input
            ref={nameInputRef}
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="학생 이름 입력 후 Enter"
            className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 w-44"
          />

          <input
            type="text"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="특이사항 메모 (선택)"
            className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 flex-1 min-w-[160px]"
          />

          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>학생 추가</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1">
              {newGender === 'M' ? '남학생 특성:' : '여학생 특성:'}
            </span>
            {formAvailableTraits.map((t) => {
              const active = newTraits.includes(t.id);
              const style = getTraitStyle(t);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleToggleNewTrait(t.id)}
                  title={t.description}
                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? style.activeButtonClass
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenTraitManager}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
          >
            + 특성 추가·변경
          </button>
        </div>
      </form>

      {/* Class Filter Tabs & Search */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setSelectedClassFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
              selectedClassFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            전체 ({students.length}명)
          </button>
          {classSummaries.map(({ cls, total, boys, girls }) => (
            <button
              key={cls}
              type="button"
              onClick={() => {
                setSelectedClassFilter(cls);
                setNewPrevClass(cls);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                selectedClassFilter === cls
                  ? 'bg-white text-blue-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cls}반 {total}명 (남{boys}·여{girls})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="이름 또는 메모 검색..."
                className="h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-56"
              />
            </div>

            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(['all', 'M', 'F'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenderFilter(g)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    genderFilter === g
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g === 'all' ? '성별 전체' : g === 'M' ? '남학생' : '여학생'}
                </button>
              ))}
            </div>

            <select
              value={traitFilter}
              onChange={(e) => setTraitFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">특성 전체 보기</option>
              <option value="any_trait">특성 체크된 학생만</option>
              {traitDefs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.applicableTo === 'M' ? '남' : t.applicableTo === 'F' ? '여' : '공통'})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            표시 중: {filteredStudents.length}명 · 체크박스로 같은 반 금지/배정 학생을 묶을 수 있습니다
          </div>
        </div>
      </div>

      {/* Contextual Action Bar when students are checked */}
      {checkedStudentsList.length > 0 && (
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-lg">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-blue-300 tabular-nums whitespace-nowrap">
              {checkedStudentsList.length}명 선택됨:
            </span>
            <span className="text-xs text-slate-200 truncate max-w-md">
              {checkedStudentsList.map((s) => `${s.name}(${s.prevClass}반)`).join(', ')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={groupReason}
              onChange={(e) => setGroupReason(e.target.value)}
              placeholder="묶기 사유 입력 (선택)"
              className="h-8 px-2.5 text-xs bg-slate-800 border border-slate-700 text-white placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 w-44"
            />
            <button
              type="button"
              disabled={checkedStudentsList.length < 2}
              onClick={() => handleGroupChecked('separate')}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:bg-slate-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>같은 반 금지로 묶기</span>
            </button>
            <button
              type="button"
              disabled={checkedStudentsList.length < 2}
              onClick={() => handleGroupChecked('together')}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>같은 반 배정으로 묶기</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCheckedIds([]);
                setGroupReason('');
              }}
              className="h-8 px-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              선택 해제
            </button>
          </div>
        </div>
      )}

      {/* High-Density Student Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-4">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-slate-800">
                {students.length === 0
                  ? '등록된 학생 명단이 없습니다'
                  : '검색 또는 필터 조건에 해당하는 학생이 없습니다'}
              </p>
              <p className="text-sm text-slate-500 max-w-lg mx-auto">
                {students.length === 0
                  ? '엑셀 양식에서는 특성 칸을 클릭해 드롭다운(O)으로 간단히 체크할 수 있습니다. 작성한 엑셀 파일을 업로드하면 반·출석번호·성별·이름·특성이 자동 입력됩니다.'
                  : '검색어나 상단 반/성별 필터를 변경해 보세요.'}
              </p>
            </div>
            {students.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>엑셀 파일 업로드하기</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadTemplate();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  <span>엑셀 입력 양식 다운로드</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pl-3 pr-1 w-10 text-center" title="같은 반 금지·배정 묶기 선택">
                    묶기
                  </th>
                  <th className="py-2.5 px-3 w-20">기존 반</th>
                  <th className="py-2.5 px-3 w-20">출석번호</th>
                  <th className="py-2.5 px-3 w-20">성별</th>
                  <th className="py-2.5 px-3 w-28">이름</th>
                  <th className="py-2.5 px-3">분반 고려 특성 (클릭하여 선택)</th>
                  <th className="py-2.5 px-3 w-44">메모 / 분리·동반</th>
                  <th className="py-2.5 px-3 w-12 text-right">삭제</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((student) => {
                  const availableTraits = getTraitsForGender(traitDefs, student.gender);
                  const isChecked = checkedIds.includes(student.id);
                  const ruleInfo = studentConstraintSummary.get(student.id);

                  return (
                    <tr
                      key={student.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2 pl-3 pr-1 text-center">
                        <button
                          type="button"
                          onClick={() => toggleRowCheck(student.id)}
                          aria-label={`${student.name} 선택`}
                          className={`w-4 h-4 rounded border inline-flex items-center justify-center align-middle cursor-pointer ${
                            isChecked
                              ? 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          value={student.prevClass}
                          onChange={(e) =>
                            onUpdateStudent(student.id, { prevClass: Number(e.target.value) })
                          }
                          className="h-7 px-1.5 text-xs font-medium bg-white border border-slate-200 rounded text-slate-800 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600"
                        >
                          {classOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}반
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={student.prevNumber ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            onUpdateStudent(student.id, {
                              prevNumber: raw ? Number(raw) : null,
                            });
                          }}
                          placeholder="-"
                          className="w-14 h-7 px-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="inline-flex rounded border border-slate-200 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => handleStudentGenderChange(student, 'M')}
                            className={`px-2 py-0.5 text-xs font-medium cursor-pointer ${
                              student.gender === 'M'
                                ? 'bg-sky-700 text-white'
                                : 'bg-white text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            남
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStudentGenderChange(student, 'F')}
                            className={`px-2 py-0.5 text-xs font-medium cursor-pointer ${
                              student.gender === 'F'
                                ? 'bg-rose-700 text-white'
                                : 'bg-white text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            여
                          </button>
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={student.name}
                          onChange={(e) =>
                            onUpdateStudent(student.id, { name: e.target.value })
                          }
                          className="w-full h-7 px-2 text-sm font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:bg-white focus:border-blue-600 rounded focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {availableTraits.map((t) => {
                            const active = student.traits.includes(t.id);
                            const style = getTraitStyle(t);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => toggleStudentTrait(student, t.id)}
                                title={t.description || t.label}
                                className={`px-2 py-0.5 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
                                  active
                                    ? style.activeButtonClass
                                    : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:text-slate-800'
                                }`}
                              >
                                {t.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={student.note}
                            onChange={(e) =>
                              onUpdateStudent(student.id, { note: e.target.value })
                            }
                            placeholder="메모 입력..."
                            className="w-full h-7 px-2 text-xs text-slate-700 bg-transparent border border-transparent hover:border-slate-200 focus:bg-white focus:border-blue-600 rounded focus:outline-none placeholder:text-slate-300"
                          />
                          {ruleInfo && (
                            <div className="px-2 text-[11px] font-medium text-slate-500 truncate max-w-[170px]">
                              {ruleInfo.names.join(' · ')}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteStudent(student.id)}
                          aria-label={`${student.name} 삭제`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk Paste Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900">학생 명단 일괄 붙여넣기</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  나이스(NEIS)·엑셀에서 복사한 이름 목록이나 표 데이터를 그대로 붙여넣으세요.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700">기본 기존 반</label>
                  <select
                    value={bulkPrevClass}
                    onChange={(e) => setBulkPrevClass(Number(e.target.value))}
                    className="h-8 px-2 text-xs bg-white border border-slate-300 rounded text-slate-900 tabular-nums"
                  >
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}반
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700">기본 성별</label>
                  <div className="flex items-center p-0.5 bg-white rounded border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setBulkGender('M')}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                        bulkGender === 'M' ? 'bg-sky-700 text-white' : 'text-slate-600'
                      }`}
                    >
                      남학생
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkGender('F')}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                        bulkGender === 'F' ? 'bg-rose-700 text-white' : 'text-slate-600'
                      }`}
                    >
                      여학생
                    </button>
                  </div>
                </div>
                <span className="text-xs text-slate-500">
                  (행에 반·출석번호·성별이 포함되면 자동 인식됩니다)
                </span>
              </div>

              <div>
                <textarea
                  rows={8}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`이름을 한 줄에 한 명씩 입력하거나 엑셀에서 복사한 표를 붙여넣으세요.\n예: 1반[탭]12[탭]남[탭]홍길동[탭]운동 우수`}
                  className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                <span>인식된 학생 수:</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {parsedBulkPreview.length}명 (남{' '}
                  {parsedBulkPreview.filter((x) => x.gender === 'M').length} · 여{' '}
                  {parsedBulkPreview.filter((x) => x.gender === 'F').length})
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={parsedBulkPreview.length === 0}
                onClick={handleConfirmBulkImport}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer"
              >
                {parsedBulkPreview.length}명 명단에 추가
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending Excel Missing Class/Gender Modal */}
      {pendingExcelData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">엑셀 기본 반·성별 지정</h2>
              <button
                type="button"
                onClick={() => setPendingExcelData(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>{pendingExcelData.fileName}</strong>에서{' '}
                <strong>{pendingExcelData.students.length}명</strong>을 읽었습니다. 파일에 일부 열이 없어 아래 기본값으로 등록합니다.
              </p>

              {!pendingExcelData.hasExplicitClassColumn && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    기존 반 선택
                  </label>
                  <select
                    value={excelFallbackClass}
                    onChange={(e) => setExcelFallbackClass(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                  >
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}반
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!pendingExcelData.hasExplicitGenderColumn && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    성별 선택
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setExcelFallbackGender('M')}
                      className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        excelFallbackGender === 'M'
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      남학생
                    </button>
                    <button
                      type="button"
                      onClick={() => setExcelFallbackGender('F')}
                      className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        excelFallbackGender === 'F'
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      여학생
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingExcelData(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingExcel}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                {pendingExcelData.students.length}명 불러오기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
