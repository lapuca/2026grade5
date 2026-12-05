import { Play } from 'lucide-react';
import { AppTab } from '../types';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  targetClassCount: number;
  hasAssignedStudents: boolean;
  onRunAllocation: () => void;
  studentCount: number;
}

export function TopNav({
  activeTab,
  onSelectTab,
  targetClassCount,
  hasAssignedStudents,
  onRunAllocation,
  studentCount,
}: TopNavProps) {
  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'roster', label: '학생 명단' },
    { id: 'constraints', label: '분반 규칙' },
    { id: 'board', label: `${targetClassCount}개반 보드` },
    { id: 'report', label: '균형 분석' },
  ];

  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('board')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          학급 분반 플래너
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-blue-700 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={studentCount === 0}
            onClick={onRunAllocation}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{hasAssignedStudents ? '자동 재분반 실행' : '자동 분반 실행'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
