import { Download, FileSpreadsheet, Files, X } from 'lucide-react';
import { ClassStat, Student, TraitDefinition } from '../types';
import {
  exportAllClassesSeparately,
  exportAllocationExcel,
  exportSingleClassExcel,
} from '../utils/excelHelper';

interface ExcelDownloadModalProps {
  students: Student[];
  targetClassCount: number;
  classStats: ClassStat[];
  traitDefs: TraitDefinition[];
  onClose: () => void;
}

export function ExcelDownloadModal({
  students,
  targetClassCount,
  classStats,
  traitDefs,
  onClose,
}: ExcelDownloadModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">엑셀(.xlsx) 파일 다운로드</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              각 반별로 따로 다운로드하거나 전체 통합 엑셀 파일로 저장할 수 있습니다. (남·여 가나다순 정렬)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Individual Class Downloads */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">반별 개별 엑셀 파일 다운로드</h3>
              <button
                type="button"
                onClick={() => exportAllClassesSeparately(students, targetClassCount, traitDefs)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <Files className="w-3.5 h-3.5" />
                <span>{targetClassCount}개반 각각 일괄 다운로드</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {classStats.map((st) => (
                <button
                  key={st.classNum}
                  type="button"
                  onClick={() => exportSingleClassExcel(students, st.classNum, traitDefs)}
                  className="p-3 bg-white border border-slate-200 rounded-lg hover:border-emerald-600 hover:bg-emerald-50/40 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      새 {st.classNum}반
                    </span>
                    <Download className="w-3.5 h-3.5 text-emerald-700" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    총 {st.total}명 (남 {st.boys} · 여 {st.girls})
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Combined Workbook Download */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">전체 통합 엑셀 1개 파일</div>
              <p className="text-xs text-slate-500 mt-0.5">
                전체배정명단 시트와 새 1반~{targetClassCount}반 시트가 모두 포함된 통합 파일입니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                exportAllocationExcel(students, targetClassCount, traitDefs);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>통합 파일 저장</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
