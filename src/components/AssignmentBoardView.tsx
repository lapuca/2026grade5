import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Printer,
  Redo2,
  Search,
  Sparkles,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import {
  AllocationEvaluation,
  AllocationSettings,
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
import { exportAllocationCSV } from '../utils/allocator';
import { ExcelDownloadModal } from './ExcelDownloadModal';

interface AssignmentBoardViewProps {
  students: Student[];
  constraints: PairConstraint[];
  settings: AllocationSettings;
  traitDefs: TraitDefinition[];
  evaluation: AllocationEvaluation;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRunAllocation: () => void;
  onMoveStudent: (studentId: string, targetClass: number) => void;
  onSwapStudents: (studentAId: string, studentBId: string) => void;
  onUpdateStudent: (id: string, patch: Partial<Student>) => void;
  onGoToRoster: () => void;
}

export function AssignmentBoardView({
  students,
  constraints,
  settings,
  traitDefs,
  evaluation,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRunAllocation,
  onMoveStudent,
  onSwapStudents,
  onUpdateStudent,
  onGoToRoster,
}: AssignmentBoardViewProps) {
  const [layoutMode, setLayoutMode] = useState<'9col' | '3col'>('9col');
  const [genderFilter, setGenderFilter] = useState<Gender | 'all'>('all');
  const [sortViewMode, setSortViewMode] = useState<'split_alpha' | 'combined_alpha'>('split_alpha');
  const [spotlightTrait, setSpotlightTrait] = useState<TraitId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [draggedStudentId, setDraggedStudentId] = useState<string | null>(null);
  const [dragOverClass, setDragOverClass] = useState<number | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [swapSearch, setSwapSearch] = useState('');
  const [swapTargetClass, setSwapTargetClass] = useState<number | 'all'>('all');

  const [showExcelModal, setShowExcelModal] = useState(false);

  const traitMap = useMemo(() => buildTraitMap(traitDefs), [traitDefs]);

  const K = settings.targetClassCount;
  const classNumbers = useMemo(() => Array.from({ length: K }, (_, i) => i + 1), [K]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const issueStudentSet = useMemo(() => {
    const set = new Set<string>();
    for (const iss of evaluation.issues) {
      for (const id of iss.studentIds) set.add(id);
    }
    return set;
  }, [evaluation.issues]);

  const studentsByClass = useMemo(() => {
    const map = new Map<number, { boys: Student[]; girls: Student[]; combined: Student[] }>();
    for (const c of classNumbers) {
      map.set(c, { boys: [], girls: [], combined: [] });
    }
    for (const s of students) {
      if (!s.assignedClass || !map.has(s.assignedClass)) continue;
      const bucket = map.get(s.assignedClass)!;
      if (s.gender === 'M') bucket.boys.push(s);
      else bucket.girls.push(s);
      bucket.combined.push(s);
    }
    for (const [, bucket] of map.entries()) {
      bucket.boys.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      bucket.girls.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      bucket.combined.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    }
    return map;
  }, [students, classNumbers]);

  const getMoveWarnings = (student: Student, targetClass: number): string[] => {
    const warnings: string[] = [];
    const targetMembers = students.filter(
      (s) => s.assignedClass === targetClass && s.id !== student.id
    );

    for (const c of constraints) {
      const ids = getConstraintStudentIds(c);
      if (!ids.includes(student.id)) continue;
      const others = ids
        .filter((id) => id !== student.id)
        .map((id) => students.find((x) => x.id === id))
        .filter((x): x is Student => Boolean(x));

      for (const other of others) {
        if (c.type === 'separate' && other.assignedClass === targetClass) {
          warnings.push(`분리 대상(${other.name})과 같은 반`);
        }
        if (c.type === 'together' && other.assignedClass && other.assignedClass !== targetClass) {
          warnings.push(`동반 희망(${other.name}, ${other.assignedClass}반)과 분리`);
        }
      }
    }

    if (settings.separateSameName) {
      const sameName = targetMembers.find((m) => m.name.trim() === student.name.trim());
      if (sameName) {
        warnings.push(`동명이인('${sameName.name}') 중복`);
      }
    }
    return warnings;
  };

  const handleDragStart = (e: React.DragEvent, studentId: string) => {
    setDraggedStudentId(studentId);
    e.dataTransfer.setData('text/plain', studentId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, classNum: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverClass !== classNum) setDragOverClass(classNum);
  };

  const handleDrop = (e: React.DragEvent, targetClass: number) => {
    e.preventDefault();
    const id = draggedStudentId || e.dataTransfer.getData('text/plain');
    setDraggedStudentId(null);
    setDragOverClass(null);
    if (!id) return;
    const st = students.find((s) => s.id === id);
    if (!st || st.assignedClass === targetClass) return;
    onMoveStudent(id, targetClass);
  };

  const handleDragEnd = () => {
    setDraggedStudentId(null);
    setDragOverClass(null);
  };

  const swapCandidates = useMemo(() => {
    if (!selectedStudent) return [];
    const q = swapSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (s.id === selectedStudent.id) return false;
        if (s.gender !== selectedStudent.gender) return false;
        if (!s.assignedClass || s.assignedClass === selectedStudent.assignedClass) return false;
        if (swapTargetClass !== 'all' && s.assignedClass !== swapTargetClass) return false;
        if (q && !s.name.toLowerCase().includes(q) && !`${s.assignedClass}반`.includes(q))
          return false;
        return true;
      })
      .sort((a, b) => {
        if ((a.assignedClass || 0) !== (b.assignedClass || 0)) {
          return (a.assignedClass || 0) - (b.assignedClass || 0);
        }
        return a.name.localeCompare(b.name, 'ko');
      });
  }, [selectedStudent, students, swapSearch, swapTargetClass]);

  const query = searchQuery.trim().toLowerCase();

  if (evaluation.assignedCount === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-20 px-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          {students.length === 0
            ? '먼저 학생 명단을 입력해 주세요'
            : `아직 ${K}개반 배정이 실행되지 않았습니다`}
        </h1>
        <p className="text-sm text-slate-600 max-w-lg mx-auto">
          {students.length === 0
            ? '학생 명단 탭에서 엑셀 파일을 업로드하거나 이름을 입력한 뒤 자동 분반을 실행할 수 있습니다.'
            : `등록된 ${students.length}명의 학생을 남학생·여학생별로 분리 계산하여 ${K}개반에 고르게 배정합니다.`}
        </p>
        {students.length === 0 ? (
          <button
            type="button"
            onClick={onGoToRoster}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <span>학생 명단 입력하러 가기</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunAllocation}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{K}개반 자동 분반 실행하기</span>
          </button>
        )}
      </div>
    );
  }

  const renderStudentItem = (s: Student, orderNumber: number, showGenderHint = false) => {
    const isSelected = selectedStudentId === s.id;
    const hasIssue = issueStudentSet.has(s.id);
    const matchesSearch = query ? s.name.toLowerCase().includes(query) : false;
    const matchesTrait = spotlightTrait !== 'all' ? s.traits.includes(spotlightTrait) : true;
    const dimmed = (query && !matchesSearch) || (spotlightTrait !== 'all' && !matchesTrait);

    return (
      <div
        key={s.id}
        draggable
        onDragStart={(e) => handleDragStart(e, s.id)}
        onDragEnd={handleDragEnd}
        onClick={() => setSelectedStudentId(s.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedStudentId(s.id);
          }
        }}
        className={`group px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer select-none ${
          isSelected
            ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
            : hasIssue
            ? 'bg-rose-50/70 border-rose-300 hover:border-rose-400'
            : matchesSearch || (spotlightTrait !== 'all' && matchesTrait)
            ? 'bg-white border-slate-200 hover:border-blue-400 hover:bg-slate-50'
            : 'bg-white border-slate-200 hover:border-slate-300'
        } ${dimmed ? 'opacity-35' : 'opacity-100'}`}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0 w-4">
              {orderNumber}
            </span>
            <span className="text-[13px] font-semibold text-slate-900 truncate">
              {s.name}
            </span>
            {showGenderHint && (
              <span
                className={`text-[10px] font-semibold shrink-0 ${
                  s.gender === 'M' ? 'text-sky-700' : 'text-rose-700'
                }`}
              >
                {s.gender === 'M' ? '남' : '여'}
              </span>
            )}
            {s.locked && (
              <Lock
                className="w-3 h-3 text-blue-700 shrink-0"
                aria-label="반 고정됨"
              />
            )}
            {hasIssue && (
              <AlertTriangle
                className="w-3 h-3 text-rose-600 shrink-0"
                aria-label="규칙 확인 필요"
              />
            )}
          </div>
          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
            {s.prevClass}-{s.prevNumber ?? '?'}
          </span>
        </div>

        {(s.traits.length > 0 || s.note) && (
          <div className="mt-1 pl-5 flex flex-wrap items-center gap-1">
            {s.traits.map((tId) => {
              const meta = traitMap[tId];
              if (!meta) return null;
              const style = getTraitStyle(meta);
              return (
                <span
                  key={tId}
                  className={`px-1 py-0 text-[10px] font-medium rounded border leading-tight ${style.toneClass}`}
                >
                  {meta.shortLabel}
                </span>
              );
            })}
            {s.note && layoutMode === '3col' && (
              <span className="text-[10px] text-slate-500 truncate max-w-[140px]">
                · {s.note}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & Main Action Bar */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {K}개반 분반 결과 보드
          </h1>
          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
            총 {evaluation.assignedCount}명 배정 완료 · 남·여 가나다순 번호 및 기존 반-번호(예: 1-12)가 표시되며 드래그·클릭으로 언제든 수정할 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="실행 취소"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-white border-r border-slate-200 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>실행 취소</span>
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="다시 실행"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-white cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>다시 실행</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowExcelModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>엑셀(.xlsx) 반별 저장</span>
          </button>

          <button
            type="button"
            onClick={() => exportAllocationCSV(students, K, traitDefs)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV 저장</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>인쇄하기</span>
          </button>
        </div>
      </div>

      {/* Validation Status Banner */}
      <div
        className={`no-print rounded-xl border px-4 py-3 ${
          evaluation.issues.length === 0
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            : evaluation.issues.some((i) => i.severity === 'error')
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        {evaluation.issues.length === 0 ? (
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              모든 분리·동반 규칙 및 동명이인 분리가 충족되었으며, 남녀 인원과 특성 균형이 고르게 유지되고 있습니다.
            </span>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>확인 필요한 항목 {evaluation.issues.length}건</span>
            </div>
            <ul className="space-y-1 pl-6 list-disc text-xs">
              {evaluation.issues.map((iss) => (
                <li key={iss.id}>{iss.message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Board Filter & View Controls */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setLayoutMode('9col')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === '9col'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {K}열 한눈에
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('3col')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === '3col'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3열 크게 보기
            </button>
          </div>

          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setSortViewMode('split_alpha')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sortViewMode === 'split_alpha'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              남·여 따로 가나다순
            </button>
            <button
              type="button"
              onClick={() => setSortViewMode('combined_alpha')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                sortViewMode === 'combined_alpha'
                  ? 'bg-white text-blue-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              남·여 통합 가나다순
            </button>
          </div>

          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            {(['all', 'M', 'F'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  genderFilter === g
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'all' ? '남·여 전체' : g === 'M' ? '남학생만' : '여학생만'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap">특성 강조:</span>
            <select
              value={spotlightTrait}
              onChange={(e) => setSpotlightTrait(e.target.value)}
              className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">전체 표시</option>
              {traitDefs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.applicableTo === 'M' ? '남' : t.applicableTo === 'F' ? '여' : '공통'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="학생 이름 찾기..."
            className="h-8 pl-8 pr-7 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 w-44"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Board Grid */}
      <div
        className={
          layoutMode === '9col'
            ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-9 gap-2.5 items-start'
            : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start'
        }
      >
        {classNumbers.map((classNum) => {
          const stat = evaluation.classStats[classNum - 1];
          const bucket = studentsByClass.get(classNum) || {
            boys: [],
            girls: [],
            combined: [],
          };
          const isDropTarget = dragOverClass === classNum;

          const traitSummaryParts: string[] = [];
          for (const t of traitDefs) {
            const total = (stat.boyTraits[t.id] || 0) + (stat.girlTraits[t.id] || 0);
            if (total > 0) {
              traitSummaryParts.push(`${t.shortLabel}${total}`);
            }
          }

          return (
            <section
              key={classNum}
              onDragOver={(e) => handleDragOver(e, classNum)}
              onDragLeave={() => {
                if (dragOverClass === classNum) setDragOverClass(null);
              }}
              onDrop={(e) => handleDrop(e, classNum)}
              className={`print-break-inside-avoid bg-white rounded-xl border transition-colors flex flex-col ${
                isDropTarget
                  ? 'border-blue-600 ring-2 ring-blue-200 bg-blue-50/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50/80 rounded-t-xl">
                <div className="flex items-baseline justify-between gap-1">
                  <h2 className="text-sm font-bold text-slate-900 tabular-nums">
                    새 {classNum}반
                  </h2>
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    {stat.total}명
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>
                    남 {stat.boys} · 여 {stat.girls}
                  </span>
                </div>
                {traitSummaryParts.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-slate-200/70 text-[10px] text-slate-500 tabular-nums leading-relaxed">
                    {traitSummaryParts.join(' · ')}
                  </div>
                )}
              </div>

              <div className="p-2 space-y-2.5">
                {sortViewMode === 'split_alpha' || genderFilter !== 'all' ? (
                  <>
                    {genderFilter !== 'F' && (
                      <div className="space-y-1">
                        <div className="px-1 flex items-center justify-between text-[11px] font-semibold text-sky-800">
                          <span>남학생 (가나다순)</span>
                          <span className="tabular-nums">{bucket.boys.length}명</span>
                        </div>
                        <div className="space-y-1">
                          {bucket.boys.map((s, idx) => renderStudentItem(s, idx + 1, false))}
                        </div>
                      </div>
                    )}

                    {genderFilter !== 'M' && (
                      <div className="space-y-1">
                        <div className="px-1 flex items-center justify-between text-[11px] font-semibold text-rose-800">
                          <span>여학생 (가나다순)</span>
                          <span className="tabular-nums">{bucket.girls.length}명</span>
                        </div>
                        <div className="space-y-1">
                          {bucket.girls.map((s, idx) => renderStudentItem(s, idx + 1, false))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-1">
                    <div className="px-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span>전체 가나다순</span>
                      <span className="tabular-nums">{bucket.combined.length}명</span>
                    </div>
                    <div className="space-y-1">
                      {bucket.combined.map((s, idx) => renderStudentItem(s, idx + 1, true))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Selected Student Move / Swap Drawer */}
      {selectedStudent && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/35">
          <div
            className="flex-1"
            onClick={() => setSelectedStudentId(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-md bg-white border-l border-slate-200 h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">{selectedStudent.name}</h3>
                  <span
                    className={`text-xs font-semibold ${
                      selectedStudent.gender === 'M' ? 'text-sky-700' : 'text-rose-700'
                    }`}
                  >
                    {selectedStudent.gender === 'M' ? '남학생' : '여학생'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  기존 {selectedStudent.prevClass}반{' '}
                  {selectedStudent.prevNumber ? `${selectedStudent.prevNumber}번 ` : ''}→ 현재 배정: 새 {selectedStudent.assignedClass}반
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-6 flex-1">
              <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <div className="text-sm font-semibold text-slate-900">현재 반 고정</div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    고정하면 자동 재분반을 다시 실행해도 이 반에 유지됩니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStudent(selectedStudent.id, { locked: !selectedStudent.locked })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    selectedStudent.locked
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {selectedStudent.locked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>고정됨</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>고정하기</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-slate-900">다른 반으로 바로 이동</h4>
                <p className="text-xs text-slate-500">
                  이동 시 분리·동반 규칙 위반이나 동명이인 중복 여부를 미리 표시합니다.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {classNumbers.map((c) => {
                    const isCurrent = selectedStudent.assignedClass === c;
                    const stat = evaluation.classStats[c - 1];
                    const warnings = isCurrent ? [] : getMoveWarnings(selectedStudent, c);
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => onMoveStudent(selectedStudent.id, c)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-default ${
                          isCurrent
                            ? 'bg-blue-50 border-blue-600 text-blue-900'
                            : warnings.length > 0
                            ? 'bg-rose-50/60 border-rose-200 hover:border-rose-400 text-slate-900'
                            : 'bg-white border-slate-200 hover:border-blue-500 hover:bg-slate-50 text-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                          <span>{c}반</span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {stat.total}명
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                          남{stat.boys} · 여{stat.girls}
                        </div>
                        {warnings.length > 0 && (
                          <div className="mt-1 text-[10px] font-semibold text-rose-700 leading-tight">
                            {warnings[0]}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">
                    다른 반 {selectedStudent.gender === 'M' ? '남학생' : '여학생'}과 1:1 맞교환
                  </h4>
                  <span className="text-[11px] text-slate-500">학급 인원수 유지</span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={swapSearch}
                    onChange={(e) => setSwapSearch(e.target.value)}
                    placeholder="맞교환할 학생 이름 검색..."
                    className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <select
                    value={swapTargetClass}
                    onChange={(e) =>
                      setSwapTargetClass(
                        e.target.value === 'all' ? 'all' : Number(e.target.value)
                      )
                    }
                    className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                  >
                    <option value="all">전체 반</option>
                    {classNumbers
                      .filter((c) => c !== selectedStudent.assignedClass)
                      .map((c) => (
                        <option key={c} value={c}>
                          {c}반
                        </option>
                      ))}
                  </select>
                </div>

                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {swapCandidates.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      조건에 맞는 맞교환 대상 학생이 없습니다.
                    </div>
                  ) : (
                    swapCandidates.map((cand) => {
                      const targetCls = cand.assignedClass!;
                      const srcCls = selectedStudent.assignedClass!;
                      const warnA = getMoveWarnings(selectedStudent, targetCls).filter(
                        (w) => !w.includes(cand.name)
                      );
                      const warnB = getMoveWarnings(cand, srcCls).filter(
                        (w) => !w.includes(selectedStudent.name)
                      );
                      const hasWarn = warnA.length > 0 || warnB.length > 0;

                      return (
                        <div
                          key={cand.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-bold text-slate-900 tabular-nums">
                                {cand.assignedClass}반
                              </span>
                              <span className="font-semibold text-slate-900">{cand.name}</span>
                              <span className="text-slate-400 tabular-nums">
                                ({cand.prevClass}반{cand.prevNumber ? ` ${cand.prevNumber}번` : ''})
                              </span>
                            </div>
                            {cand.traits.length > 0 && (
                              <div className="mt-0.5 text-[10px] text-slate-500">
                                {cand.traits
                                  .map((t) => traitMap[t]?.shortLabel)
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                            {hasWarn && (
                              <div className="mt-0.5 text-[10px] text-rose-700 font-medium">
                                주의: {[...warnA, ...warnB][0]}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSwapStudents(selectedStudent.id, cand.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 shrink-0 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>맞교환</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {(() => {
                const linkedRules = constraints.filter((c) =>
                  getConstraintStudentIds(c).includes(selectedStudent.id)
                );
                if (linkedRules.length === 0) return null;
                return (
                  <div className="space-y-2 pt-4 border-t border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">연결된 분리·동반 묶음</h4>
                    <div className="space-y-1.5">
                      {linkedRules.map((c) => {
                        const others = getConstraintStudentIds(c)
                          .filter((id) => id !== selectedStudent.id)
                          .map((id) => students.find((s) => s.id === id))
                          .filter((s): s is Student => Boolean(s));
                        return (
                          <div
                            key={c.id}
                            className={`px-3 py-2 rounded-lg border text-xs ${
                              c.type === 'separate'
                                ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                                : 'bg-blue-50/70 border-blue-200 text-blue-900'
                            }`}
                          >
                            <span className="font-bold">
                              {c.type === 'separate' ? '같은 반 금지: ' : '같은 반 배정: '}
                            </span>
                            <span>
                              {others
                                .map(
                                  (o) =>
                                    `${o.name}(${
                                      o.assignedClass ? `새 ${o.assignedClass}반` : `${o.prevClass}반`
                                    })`
                                )
                                .join(', ')}
                            </span>
                            {c.reason && (
                              <div className="mt-0.5 text-[11px] opacity-80">{c.reason}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <h4 className="text-sm font-bold text-slate-900">학생 정보·특성 및 메모 수정</h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      기존 반
                    </label>
                    <select
                      value={selectedStudent.prevClass}
                      onChange={(e) =>
                        onUpdateStudent(selectedStudent.id, { prevClass: Number(e.target.value) })
                      }
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                    >
                      {Array.from({ length: settings.sourceClassCount }, (_, i) => i + 1).map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}반
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      기존 출석번호
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={selectedStudent.prevNumber ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        onUpdateStudent(selectedStudent.id, {
                          prevNumber: raw ? Number(raw) : null,
                        });
                      }}
                      placeholder="번호 입력"
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {getTraitsForGender(traitDefs, selectedStudent.gender).map((t) => {
                    const active = selectedStudent.traits.includes(t.id);
                    const style = getTraitStyle(t);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? selectedStudent.traits.filter((x) => x !== t.id)
                            : [...selectedStudent.traits, t.id];
                          onUpdateStudent(selectedStudent.id, { traits: next });
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                          active
                            ? style.activeButtonClass
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={selectedStudent.note}
                  onChange={(e) =>
                    onUpdateStudent(selectedStudent.id, { note: e.target.value })
                  }
                  placeholder="특이사항 메모..."
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </aside>
        </div>
      )}

      {showExcelModal && (
        <ExcelDownloadModal
          students={students}
          targetClassCount={K}
          classStats={evaluation.classStats}
          traitDefs={traitDefs}
          onClose={() => setShowExcelModal(false)}
        />
      )}
    </div>
  );
}
