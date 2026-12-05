import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  AllocationSettings,
  ConstraintType,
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
  const [searchA, setSearchA] = useState('');
  const [searchB, setSearchB] = useState('');
  const [studentAId, setStudentAId] = useState('');
  const [studentBId, setStudentBId] = useState('');
  const [reason, setReason] = useState('');

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) => {
        if (a.prevClass !== b.prevClass) return a.prevClass - b.prevClass;
        return a.name.localeCompare(b.name, 'ko');
      }),
    [students]
  );

  const filteredStudentsA = useMemo(() => {
    const q = searchA.trim().toLowerCase();
    return sortedStudents.filter(
      (s) =>
        s.id !== studentBId &&
        (!q || s.name.toLowerCase().includes(q) || `${s.prevClass}반`.includes(q))
    );
  }, [sortedStudents, searchA, studentBId]);

  const filteredStudentsB = useMemo(() => {
    const q = searchB.trim().toLowerCase();
    return sortedStudents.filter(
      (s) =>
        s.id !== studentAId &&
        (!q || s.name.toLowerCase().includes(q) || `${s.prevClass}반`.includes(q))
    );
  }, [sortedStudents, searchB, studentAId]);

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
    if (!studentAId || !studentBId || studentAId === studentBId) return;

    const alreadyExists = constraints.some(
      (c) =>
        (c.studentAId === studentAId && c.studentBId === studentBId) ||
        (c.studentAId === studentBId && c.studentBId === studentAId)
    );
    if (alreadyExists) return;

    onAddConstraint({
      type: ruleType,
      studentAId,
      studentBId,
      reason: reason.trim(),
    });
    setStudentAId('');
    setStudentBId('');
    setSearchA('');
    setSearchB('');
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
            학급 수 변경({settings.sourceClassCount}개반 → {settings.targetClassCount}개반), 분리·동반 배정 대상, 분반 고려 특성 항목을 설정합니다.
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

          {/* Active Trait List Overview */}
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

        {/* Right: Separation & Together Pair Constraints */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">분리 배정 · 동반 배정 지정</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              교우 갈등, 쌍둥이 분리, 수업 방해 등으로 반드시 떨어뜨려야 하는 학생 쌍 또는 함께 배정할 학생 쌍을 지정합니다.
            </p>
          </div>

          <form
            onSubmit={handleSubmitConstraint}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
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
                  <span>절대 분리 (다른 반)</span>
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
                  <span>동반 희망 (같은 반)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">첫 번째 학생</label>
                <input
                  type="text"
                  value={searchA}
                  onChange={(e) => setSearchA(e.target.value)}
                  placeholder="이름 또는 반 검색"
                  className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <select
                  value={studentAId}
                  onChange={(e) => setStudentAId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">학생 선택...</option>
                  {filteredStudentsA.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.prevClass}반 · {s.gender === 'M' ? '남' : '여'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">두 번째 학생</label>
                <input
                  type="text"
                  value={searchB}
                  onChange={(e) => setSearchB(e.target.value)}
                  placeholder="이름 또는 반 검색"
                  className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <select
                  value={studentBId}
                  onChange={(e) => setStudentBId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">학생 선택...</option>
                  {filteredStudentsB.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.prevClass}반 · {s.gender === 'M' ? '남' : '여'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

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
                  disabled={!studentAId || !studentBId || studentAId === studentBId}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>규칙 추가</span>
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                등록된 분리·동반 규칙 ({constraints.length}건)
              </h3>
            </div>

            {constraints.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                등록된 분리·동반 규칙이 없습니다. 위 양식에서 필요한 학생 쌍을 추가하세요.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {constraints.map((c) => {
                  const sA = studentMap.get(c.studentAId);
                  const sB = studentMap.get(c.studentBId);
                  if (!sA || !sB) return null;

                  const assignedBoth = Boolean(sA.assignedClass && sB.assignedClass);
                  const violated =
                    assignedBoth &&
                    ((c.type === 'separate' && sA.assignedClass === sB.assignedClass) ||
                      (c.type === 'together' && sA.assignedClass !== sB.assignedClass));

                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 bg-white hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span
                            className={`text-xs font-bold ${
                              c.type === 'separate' ? 'text-rose-700' : 'text-blue-700'
                            }`}
                          >
                            {c.type === 'separate' ? '절대 분리' : '동반 희망'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-900">
                            {sA.name}{' '}
                            <span className="text-xs font-normal text-slate-500 tabular-nums">
                              ({sA.prevClass}반 · {sA.gender === 'M' ? '남' : '여'}
                              {sA.assignedClass ? ` → 새 ${sA.assignedClass}반` : ''})
                            </span>
                          </span>
                          <span className="text-slate-400">↔</span>
                          <span className="font-semibold text-slate-900">
                            {sB.name}{' '}
                            <span className="text-xs font-normal text-slate-500 tabular-nums">
                              ({sB.prevClass}반 · {sB.gender === 'M' ? '남' : '여'}
                              {sB.assignedClass ? ` → 새 ${sB.assignedClass}반` : ''})
                            </span>
                          </span>
                        </div>
                        {c.reason && <p className="text-xs text-slate-500">{c.reason}</p>}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {assignedBoth && (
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
                          aria-label="규칙 삭제"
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
