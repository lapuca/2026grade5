import { useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  AllocationEvaluation,
  AllocationSettings,
  Student,
  TraitDefinition,
} from '../types';
import { getTraitsForGender } from '../constants/traits';
import { exportAllocationCSV } from '../utils/allocator';
import { ExcelDownloadModal } from './ExcelDownloadModal';

interface BalanceReportViewProps {
  students: Student[];
  settings: AllocationSettings;
  traitDefs: TraitDefinition[];
  evaluation: AllocationEvaluation;
}

export function BalanceReportView({
  students,
  settings,
  traitDefs,
  evaluation,
}: BalanceReportViewProps) {
  const [showExcelModal, setShowExcelModal] = useState(false);

  const { classStats, assignedCount } = evaluation;
  const K = settings.targetClassCount;
  const S = settings.sourceClassCount;

  const prevClasses = Array.from({ length: S }, (_, i) => i + 1);

  const boyTraitsToShow = getTraitsForGender(traitDefs, 'M');
  const girlTraitsToShow = getTraitsForGender(traitDefs, 'F');

  const calcSpread = (values: number[]) => {
    if (values.length === 0) return { sum: 0, min: 0, max: 0, diff: 0 };
    const sum = values.reduce((a, b) => a + b, 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    return { sum, min, max, diff: max - min };
  };

  if (assignedCount === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center">
        <p className="text-sm font-medium text-slate-600">
          먼저 학생 명단을 입력하고 상단의 &ldquo;자동 분반 실행&rdquo; 버튼을 눌러 {K}개반 배정을 완료하면 학급별 균형 분석표가 표시됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            학급별 균형 분석표 ({K}개반)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            남녀 인원, 출신 반 분산, 남학생·여학생 세부 특성 분포가 모든 반에 고르게 배분되었는지 한눈에 검증합니다.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExcelModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>엑셀(.xlsx) 반별 저장</span>
          </button>
          <button
            type="button"
            onClick={() => exportAllocationCSV(students, K, traitDefs)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>CSV 저장</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>분석표 인쇄</span>
          </button>
        </div>
      </div>

      {/* Table 1: Headcount & Previous Class Mixing */}
      <section className="print-break-inside-avoid bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            1. 새 학급별 인원 및 기존 반(1~{S}반) 출신 분포
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse tabular-nums text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-semibold">
                <th className="py-2.5 px-4 text-left w-36">구분</th>
                {classStats.map((st) => (
                  <th key={st.classNum} className="py-2.5 px-3">
                    새 {st.classNum}반
                  </th>
                ))}
                <th className="py-2.5 px-4 bg-slate-100/70 text-slate-800">합계 (편차)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(() => {
                const totals = classStats.map((c) => c.total);
                const sp = calcSpread(totals);
                return (
                  <tr className="font-bold text-slate-900 bg-slate-50/30">
                    <td className="py-2.5 px-4 text-left">총 인원</td>
                    {classStats.map((st) => (
                      <td key={st.classNum} className="py-2.5 px-3">
                        {st.total}명
                      </td>
                    ))}
                    <td className="py-2.5 px-4 bg-slate-100/50">
                      {sp.sum}명 ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })()}

              {(() => {
                const boys = classStats.map((c) => c.boys);
                const sp = calcSpread(boys);
                return (
                  <tr className="text-sky-900">
                    <td className="py-2 px-4 text-left font-semibold">남학생</td>
                    {classStats.map((st) => (
                      <td key={st.classNum} className="py-2 px-3 font-medium">
                        {st.boys}명
                      </td>
                    ))}
                    <td className="py-2 px-4 bg-slate-50 font-semibold">
                      {sp.sum}명 ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })()}

              {(() => {
                const girls = classStats.map((c) => c.girls);
                const sp = calcSpread(girls);
                return (
                  <tr className="text-rose-900">
                    <td className="py-2 px-4 text-left font-semibold">여학생</td>
                    {classStats.map((st) => (
                      <td key={st.classNum} className="py-2 px-3 font-medium">
                        {st.girls}명
                      </td>
                    ))}
                    <td className="py-2 px-4 bg-slate-50 font-semibold">
                      {sp.sum}명 ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })()}

              {prevClasses.map((p) => {
                const counts = classStats.map((st) => st.prevClassCounts[p] || 0);
                const sp = calcSpread(counts);
                return (
                  <tr key={p} className="text-slate-600 hover:bg-slate-50/70">
                    <td className="py-2 px-4 text-left">기존 {p}반 출신</td>
                    {classStats.map((st) => (
                      <td key={st.classNum} className="py-2 px-3">
                        {st.prevClassCounts[p] || 0}
                      </td>
                    ))}
                    <td className="py-2 px-4 bg-slate-50 text-slate-700">
                      {sp.sum} ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Table 2: Boys Trait Balance */}
      <section className="print-break-inside-avoid bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-sky-50/60">
          <h2 className="text-sm font-bold text-sky-950">
            2. 남학생 세부 특성 학급별 분포표
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse tabular-nums text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-semibold">
                <th className="py-2.5 px-4 text-left w-44">남학생 특성</th>
                {classStats.map((st) => (
                  <th key={st.classNum} className="py-2.5 px-3">
                    새 {st.classNum}반
                  </th>
                ))}
                <th className="py-2.5 px-4 bg-slate-100/70 text-slate-800">합계 (최소~최대)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {boyTraitsToShow.map((trait) => {
                const vals = classStats.map((st) => st.boyTraits[trait.id] || 0);
                const sp = calcSpread(vals);
                return (
                  <tr key={trait.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-left font-semibold text-slate-800">
                      {trait.label}
                    </td>
                    {classStats.map((st) => {
                      const val = st.boyTraits[trait.id] || 0;
                      return (
                        <td
                          key={st.classNum}
                          className={`py-2.5 px-3 font-medium ${
                            sp.diff >= 2 && val === sp.max
                              ? 'text-amber-700 font-bold bg-amber-50/40'
                              : 'text-slate-700'
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 bg-slate-50 font-semibold text-slate-800">
                      {sp.sum}명 ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Table 3: Girls Trait Balance */}
      <section className="print-break-inside-avoid bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-rose-50/60">
          <h2 className="text-sm font-bold text-rose-950">
            3. 여학생 세부 특성 학급별 분포표
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse tabular-nums text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 font-semibold">
                <th className="py-2.5 px-4 text-left w-44">여학생 특성</th>
                {classStats.map((st) => (
                  <th key={st.classNum} className="py-2.5 px-3">
                    새 {st.classNum}반
                  </th>
                ))}
                <th className="py-2.5 px-4 bg-slate-100/70 text-slate-800">합계 (최소~최대)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {girlTraitsToShow.map((trait) => {
                const vals = classStats.map((st) => st.girlTraits[trait.id] || 0);
                const sp = calcSpread(vals);
                return (
                  <tr key={trait.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-left font-semibold text-slate-800">
                      {trait.label}
                    </td>
                    {classStats.map((st) => {
                      const val = st.girlTraits[trait.id] || 0;
                      return (
                        <td
                          key={st.classNum}
                          className={`py-2.5 px-3 font-medium ${
                            sp.diff >= 2 && val === sp.max
                              ? 'text-amber-700 font-bold bg-amber-50/40'
                              : 'text-slate-700'
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 bg-slate-50 font-semibold text-slate-800">
                      {sp.sum}명 ({sp.min}~{sp.max})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showExcelModal && (
        <ExcelDownloadModal
          students={students}
          targetClassCount={K}
          classStats={classStats}
          traitDefs={traitDefs}
          onClose={() => setShowExcelModal(false)}
        />
      )}
    </div>
  );
}
