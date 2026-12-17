import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import {
  AllocationSettings,
  ConstraintType,
  Gender,
  getConstraintStudentIds,
  PairConstraint,
  Student,
  TraitDefinition,
} from '../types';
import { getTraitStyle } from '../constants/traits';

interface ConstraintsViewProps {
  students: Student[];
  constraints: PairConstraint[];
  settings: AllocationSettings;
  traitDefs: TraitDefinition[];
  onUpdateSettings: (patch: Partial<AllocationSettings>) => void;
  onAddConstraint: (constraint: Omit<PairConstraint, 'id'>) => void;
  onDeleteConstraint: (id: string) => void;
  onOpenTraitManager: () => void;
}

export function ConstraintsView({
  students,
  constraints,
  settings,
  traitDefs,
  onUpdateSettings,
  onAddConstraint,
  onDeleteConstraint,
  onOpenTraitManager,
}: ConstraintsViewProps) {
  const [ruleType, setRuleType] = useState<ConstraintType>('separate');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerClassFilter, setPickerClassFilter] = useState<number | 'all'>('all');
  const [pickerGenderFilter, setPickerGenderFilter] = useState<Gender | 'all'>('all');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) => {
        if (a.prevClass !== b.prevClass) return a.prevClass - b.prevClass;
        const numA = a.prevNumber ?? 9999;
        const numB = b.prevNumber ?? 9999;
        if (numA !== numB) return numA - numB;
        return a.name.localeCompare(b.name, 'ko');
      }),
    [students]
  );

  const filteredPickerStudents = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return sortedStudents.filter((s) => {
      if (pickerClassFilter !== 'all' && s.prevClass !== pickerClassFilter) return false;
      if (pickerGenderFilter !== 'all' && s.gender !== pickerGenderFilter) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !`${s.prevClass}반`.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sortedStudents, pickerSearch, pickerClassFilter, pickerGenderFilter]);

  const checkedStudents = useMemo(
    () => checkedIds.map((id) => studentMap.get(id)).filter((s): s is Student => Boolean(s)),
    [checkedIds, studentMap]
  );

  const toggleCheckedStudent = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const sameNameGroups = useMemo(() => {
    const map = new Map<string, Student[]>();
    for (const s of students) {
      const trimmed = s.name.trim();
      if (!trimmed) continue;
      const arr = map.get(trimmed) || [];
      arr.push(s);
      map.set(trimmed, arr);
    }
    return Array.from(map.entries())
      .filter(([, list]) => list.length > 1)
      .sort((a, b) => b[1].length - a[1].length);
  }, [students]);

  const handleSubmitConstraint = (e: React.FormEvent) => {
    e.preventDefault();
    const uniqueIds = Array.from(new Set(checkedIds)).filter((id) => studentMap.has(id));
    if (uniqueIds.length < 2) return;

    const sortedKey = [...uniqueIds].sort().join('|');
    const alreadyExists = constraints.some((c) => {
      if (c.type !== ruleType) return false;
      const existingKey = [...getConstraintStudentIds(c)].sort().join('|');
      return existingKey === sortedKey;
    });
    if (alreadyExists) return;

    onAddConstraint({
      type: ruleType,
      studentAId: uniqueIds[0],
      studentBId: uniqueIds[1],
      studentIds: uniqueIds,
      reason: reason.trim(),
    });
    setCheckedIds([]);
    setReason('');
  };

  const quickReasons =
    ruleType === 'separate'
      ? ['교우 갈등 이력', '수업 집중 방해', '쌍둥이·남매 분리', '학부모 분리 요청']
      : ['적응 도움 친구', '정서적 의지', '통학·돌봄 동반'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            학급 편성 원칙 및 분리·동반 규칙 설정
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            학급 수 변경({settings.sourceClassCount}개반 → {settings.targetClassCount}개반), 같은 반 금지·같은 반 배정 묶음, 분반 고려 특성 항목을 설정합니다.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenTraitManager}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>분반 고려 특성 추가·변경</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Class Count, Traits Preview & Global Balancing Options */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">학급 수 및 기본 분반 원칙</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              남학생과 여학생을 각각 독립적으로 계산하여 모든 특성이 반별로 균형을 이루도록 배정합니다.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                현재 학급 수 (기존 반)
              </label>
              <select
                value={settings.sourceClassCount}
                onChange={(e) => onUpdateSettings({ sourceClassCount: Number(e.target.value) })}
                className="w-full h-9 px-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg tabular-nums"
              >
                {Array.from({ length: 14 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>
                    {n}개반
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                내년 학급 수 (분반 목표)
              </label>
              <select
                value={settings.targetClassCount}
                onChange={(e) => onUpdateSettings({ targetClassCount: Number(e.target.value) })}
                className="w-full h-9 px-2.5 text-sm font-semibold text-blue-700 bg-white border border-blue-300 rounded-lg tabular-nums"
              >
                {Array.from({ length: 14 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>
                    {n}개반
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                현재 적용 중인 분반 고려 특성 ({traitDefs.length}개)
              </span>
              <button
                type="button"
                onClick={onOpenTraitManager}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                추가·변경하기
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {traitDefs.map((t) => {
                const style = getTraitStyle(t);
                return (
                  <span
                    key={t.id}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border ${style.toneClass}`}
                  >
                    {t.label} ({t.applicableTo === 'M' ? '남' : t.applicableTo === 'F' ? '여' : '공통'})
                  </span>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            <div className="py-3 flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">남녀 학생 분리 배정 및 인원 균형</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  남학생과 여학생을 따로 분반하여 각 반의 성비와 전체 인원 편차를 ±1명 이내로 맞춥니다. (필수 적용)
                </p>
              </div>
              <span className="text-xs font-semibold text-blue-700 whitespace-nowrap pt-0.5">
                항상 적용
              </span>
            </div>

            <label className="py-3 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">동명이인 자동 분리</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  이름이 같은 학생({sameNameGroups.length}쌍 감지됨)을 서로 다른 반에 우선 배정합니다.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.separateSameName}
                onChange={(e) => onUpdateSettings({ separateSameName: e.target.checked })}
                className="mt-1 h-4 w-4 accent-blue-700 rounded cursor-pointer"
              />
            </label>

            <label className="py-3 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">출신 반(기존 반) 균등 분산</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  기존 같은 반이었던 학생들이 새 학급에 몰리지 않도록 성별별로 고르게 섞습니다.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.balancePrevClass}
                onChange={(e) => onUpdateSettings({ balancePrevClass: e.target.checked })}
                className="mt-1 h-4 w-4 accent-blue-700 rounded cursor-pointer"
              />
            </label>

            <label className="py-3 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  우선 분산 성향(높음) 집중 방지
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  분산 중요도가 &lsquo;높음&rsquo;으로 설정된 특성 학생들이 한 반에 중복 집중되지 않게 억제합니다.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.separateHighConflictTraits}
                onChange={(e) =>
                  onUpdateSettings({ separateHighConflictTraits: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-blue-700 rounded cursor-pointer"
              />
            </label>

            <label className="py-3 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">리더십 및 모든 특성 균등 배분</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  학급 중재자(리더십)와 등록된 모든 특성을 각 반에 고르게 배치합니다.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.balanceLeadershipAndCare}
                onChange={(e) =>
                  onUpdateSettings({ balanceLeadershipAndCare: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-blue-700 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* Detected Same-Name Pairs */}
          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-700">자동 감지된 동명이인 현황</h3>
              <span className="text-xs text-slate-500 tabular-nums">{sameNameGroups.length}개 이름</span>
            </div>
            {sameNameGroups.length === 0 ? (
              <p className="text-xs text-slate-500">현재 명단에 동명이인이 없습니다.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {sameNameGroups.map(([name, list]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <span className="font-semibold text-slate-900">{name}</span>
                    <span className="text-slate-600 tabular-nums">
                      {list.map((s) => `${s.prevClass}반(${s.gender === 'M' ? '남' : '여'})`).join(' · ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Multi-Select Checklist Grouping for Separation & Together */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              같은 반 금지 · 같은 반 배정 학생 묶기 (체크 선택)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              아래 명단에서 2명 이상의 학생을 체크한 뒤 &lsquo;같은 반 금지&rsquo; 또는 &lsquo;같은 반 배정&rsquo;으로 묶으세요. (3명 이상도 한 번에 묶을 수 있습니다)
            </p>
          </div>

          <form
            onSubmit={handleSubmitConstraint}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4"
          >
            {/* Rule Type Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRuleType('separate')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    ruleType === 'separate'
                      ? 'bg-rose-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>같은 반 금지 (절대 분리)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRuleType('together')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    ruleType === 'together'
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>같은 반 배정 (필수 동반)</span>
                </button>
              </div>

              {checkedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCheckedIds([])}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  체크 초기화 ({checkedIds.length}명)
                </button>
              )}
            </div>

            {/* Filter & Search inside Student Checklist */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="학생 이름 또는 반 검색 (예: 1반, 민준)..."
                    className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <select
                  value={pickerClassFilter}
                  onChange={(e) =>
                    setPickerClassFilter(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                  className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-lg tabular-nums"
                >
                  <option value="all">기존 반 전체</option>
                  {Array.from({ length: settings.sourceClassCount }, (_, i) => i + 1).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}반
                      </option>
                    )
                  )}
                </select>

                <div className="flex items-center p-0.5 bg-white border border-slate-300 rounded-lg">
                  {(['all', 'M', 'F'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setPickerGenderFilter(g)}
                      className={`px-2 py-1 text-xs font-medium rounded cursor-pointer ${
                        pickerGenderFilter === g
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {g === 'all' ? '전체' : g === 'M' ? '남' : '여'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Checkbox Grid */}
              {students.length === 0 ? (
                <div className="py-8 text-center bg-white border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                  학생 명단이 비어 있습니다. &lsquo;학생 명단&rsquo; 탭에서 먼저 학생을 입력해 주세요.
                </div>
              ) : filteredPickerStudents.length === 0 ? (
                <div className="py-8 text-center bg-white border border-slate-200 rounded-lg text-xs text-slate-500">
                  검색 조건에 맞는 학생이 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-56 overflow-y-auto p-2 bg-white border border-slate-200 rounded-lg">
                  {filteredPickerStudents.map((s) => {
                    const checked = checkedIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleCheckedStudent(s.id)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          checked
                            ? ruleType === 'separate'
                              ? 'bg-rose-50 border-rose-500 text-rose-950'
                              : 'bg-blue-50 border-blue-600 text-blue-950'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? ruleType === 'separate'
                                ? 'bg-rose-700 border-rose-700 text-white'
                                : 'bg-blue-700 border-blue-700 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{s.name}</div>
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            {s.prevClass}반{s.prevNumber ? ` ${s.prevNumber}번` : ''} ·{' '}
                            {s.gender === 'M' ? '남' : '여'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Checked Students Preview Tray */}
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  체크된 학생 ({checkedStudents.length}명)
                </span>
                {checkedStudents.length < 2 && (
                  <span className="text-slate-400">2명 이상 체크해 주세요</span>
                )}
              </div>
              {checkedStudents.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {checkedStudents.map((s) => (
                    <span
                      key={s.id}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border ${
                        ruleType === 'separate'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-blue-50 border-blue-200 text-blue-900'
                      }`}
                    >
                      <span>
                        {s.name} ({s.prevClass}반·{s.gender === 'M' ? '남' : '여'})
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleCheckedStudent(s.id)}
                        className="hover:opacity-70 cursor-pointer"
                        aria-label={`${s.name} 선택 해제`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Reason & Submit */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 mr-1">자주 쓰는 사유:</span>
                {quickReasons.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className="px-2 py-0.5 text-xs text-slate-600 bg-white border border-slate-200 rounded hover:border-slate-300 cursor-pointer"
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="사유 입력 (예: 교우 갈등, 쌍둥이 분리, 적응 지원)"
                  className="flex-1 h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={checkedStudents.length < 2}
                  className={`inline-flex items-center gap-1.5 h-9 px-4 text-sm font-semibold text-white rounded-lg disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${
                    ruleType === 'separate'
                      ? 'bg-rose-700 hover:bg-rose-800'
                      : 'bg-blue-700 hover:bg-blue-800'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {checkedStudents.length >= 2
                      ? `${checkedStudents.length}명 ${
                          ruleType === 'separate' ? '같은 반 금지로 묶기' : '같은 반 배정으로 묶기'
                        }`
                      : ruleType === 'separate'
                      ? '같은 반 금지로 묶기'
                      : '같은 반 배정으로 묶기'}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Registered Groups List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                등록된 분리·동반 묶음 ({constraints.length}건)
              </h3>
            </div>

            {constraints.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                등록된 분리·동반 묶음이 없습니다. 위 명단에서 학생들을 체크하여 추가하세요.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {constraints.map((c) => {
                  const members = getConstraintStudentIds(c)
                    .map((id) => studentMap.get(id))
                    .filter((s): s is Student => Boolean(s));
                  if (members.length < 2) return null;

                  const assignedList = members.filter((m) => m.assignedClass !== null);
                  const allAssigned = assignedList.length === members.length;
                  let violated = false;
                  if (assignedList.length >= 2) {
                    const clsSet = new Set(assignedList.map((m) => m.assignedClass!));
                    if (c.type === 'separate' && clsSet.size < assignedList.length) {
                      violated = true;
                    } else if (c.type === 'together' && clsSet.size > 1) {
                      violated = true;
                    }
                  }

                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 bg-white hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <span
                            className={`text-xs font-bold ${
                              c.type === 'separate' ? 'text-rose-700' : 'text-blue-700'
                            }`}
                          >
                            {c.type === 'separate' ? '같은 반 금지' : '같은 반 배정'} ({members.length}명)
                          </span>
                          <span className="text-slate-300">·</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {members.map((m, idx) => (
                              <React.Fragment key={m.id}>
                                <span className="font-semibold text-slate-900">
                                  {m.name}{' '}
                                  <span className="text-xs font-normal text-slate-500 tabular-nums">
                                    ({m.prevClass}반 · {m.gender === 'M' ? '남' : '여'}
                                    {m.assignedClass ? ` → 새 ${m.assignedClass}반` : ''})
                                  </span>
                                </span>
                                {idx < members.length - 1 && (
                                  <span className="text-slate-400 text-xs">·</span>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                        {c.reason && <p className="text-xs text-slate-500">{c.reason}</p>}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {allAssigned && (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              violated ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {violated ? (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>위반</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>충족</span>
                              </>
                            )}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteConstraint(c.id)}
                          aria-label="묶음 삭제"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
