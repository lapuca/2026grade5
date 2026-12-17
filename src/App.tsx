import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AllocationSettings,
  AppTab,
  getConstraintStudentIds,
  PairConstraint,
  Student,
  TraitDefinition,
} from './types';
import { DEFAULT_SETTINGS, DEFAULT_TRAITS } from './constants/traits';
import { evaluateAllocation, runClassAllocation } from './utils/allocator';
import { downloadExcelTemplate } from './utils/excelHelper';
import { TopNav } from './components/TopNav';
import { RosterInputView } from './components/RosterInputView';
import { ConstraintsView } from './components/ConstraintsView';
import { AssignmentBoardView } from './components/AssignmentBoardView';
import { BalanceReportView } from './components/BalanceReportView';
import { TraitManagerModal } from './components/TraitManagerModal';

const STORAGE_KEY = 'school-class-allocator-v2';

interface SavedState {
  students: Student[];
  constraints: PairConstraint[];
  settings: AllocationSettings;
  traitDefs: TraitDefinition[];
}

function loadLocalFallback(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      if (Array.isArray(parsed.students) && parsed.settings) {
        return {
          students: parsed.students,
          constraints: Array.isArray(parsed.constraints) ? parsed.constraints : [],
          settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
          traitDefs:
            Array.isArray(parsed.traitDefs) && parsed.traitDefs.length > 0
              ? parsed.traitDefs
              : DEFAULT_TRAITS,
        };
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }
  return {
    students: [],
    constraints: [],
    settings: { ...DEFAULT_SETTINGS },
    traitDefs: [...DEFAULT_TRAITS],
  };
}

export default function App() {
  const [initial] = useState<SavedState>(() => loadLocalFallback());
  const [isHydrated, setIsHydrated] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>(
    initial.students.some((s) => s.assignedClass !== null) ? 'board' : 'roster'
  );

  const [students, setStudents] = useState<Student[]>(initial.students);
  const [constraints, setConstraints] = useState<PairConstraint[]>(initial.constraints);
  const [settings, setSettings] = useState<AllocationSettings>(initial.settings);
  const [traitDefs, setTraitDefs] = useState<TraitDefinition[]>(initial.traitDefs);
  const [showTraitManager, setShowTraitManager] = useState(false);

  const [historyPast, setHistoryPast] = useState<Student[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<Student[][]>([]);

  const skipNextSaveRef = useRef(true);

  // Load shared persistent state from backend server on initial mount
  useEffect(() => {
    let cancelled = false;
    async function hydrateFromServer() {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as {
            exists: boolean;
            data?: Partial<SavedState>;
          };
          if (!cancelled && json.exists && json.data) {
            const d = json.data;
            const nextStudents = Array.isArray(d.students) ? d.students : [];
            const nextConstraints = Array.isArray(d.constraints) ? d.constraints : [];
            const nextSettings = d.settings
              ? { ...DEFAULT_SETTINGS, ...d.settings }
              : { ...DEFAULT_SETTINGS };
            const nextTraits =
              Array.isArray(d.traitDefs) && d.traitDefs.length > 0
                ? d.traitDefs
                : [...DEFAULT_TRAITS];

            skipNextSaveRef.current = true;
            setStudents(nextStudents);
            setConstraints(nextConstraints);
            setSettings(nextSettings);
            setTraitDefs(nextTraits);
            setActiveTab(
              nextStudents.some((s) => s.assignedClass !== null) ? 'board' : 'roster'
            );
          }
        }
      } catch {
        // Keep local cache if server is temporarily unreachable
      } finally {
        if (!cancelled) {
          setIsHydrated(true);
        }
      }
    }
    hydrateFromServer();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist to both localStorage and shared backend server
  useEffect(() => {
    if (!isHydrated) return;

    const payload: SavedState = { students, constraints, settings, traitDefs };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }

    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          setSaveError('서버 저장 중 오류가 발생했습니다. 브라우저에는 임시 보관되었습니다.');
        } else {
          setSaveError(null);
        }
      } catch {
        setSaveError('서버와 연결할 수 없어 현재 브라우저에만 저장되었습니다.');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [students, constraints, settings, traitDefs, isHydrated]);

  const commitStudentChange = useCallback((updater: (prev: Student[]) => Student[]) => {
    setStudents((prev) => {
      const next = updater(prev);
      setHistoryPast((h) => [...h.slice(-24), prev]);
      setHistoryFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setStudents((current) => {
        setHistoryFuture((f) => [current, ...f]);
        return previous;
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setStudents((current) => {
        setHistoryPast((p) => [...p, current]);
        return next;
      });
      return future.slice(1);
    });
  }, []);

  const evaluation = useMemo(
    () => evaluateAllocation(students, constraints, settings, traitDefs),
    [students, constraints, settings, traitDefs]
  );

  const handleRunAllocation = useCallback(() => {
    commitStudentChange((prev) =>
      runClassAllocation(prev, constraints, settings, traitDefs)
    );
    setActiveTab('board');
  }, [commitStudentChange, constraints, settings, traitDefs]);

  const handleAddStudent = useCallback(
    (entry: Omit<Student, 'id' | 'assignedClass' | 'locked'>) => {
      const newStudent: Student = {
        ...entry,
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        assignedClass: null,
        locked: false,
      };
      commitStudentChange((prev) => [...prev, newStudent]);
    },
    [commitStudentChange]
  );

  const handleBulkAddStudents = useCallback(
    (entries: Omit<Student, 'id' | 'assignedClass' | 'locked'>[]) => {
      const now = Date.now();
      const added: Student[] = entries.map((entry, idx) => ({
        ...entry,
        id: `st-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        assignedClass: null,
        locked: false,
      }));
      commitStudentChange((prev) => [...prev, ...added]);
    },
    [commitStudentChange]
  );

  const handleUpdateStudent = useCallback(
    (id: string, patch: Partial<Student>) => {
      commitStudentChange((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
      );
    },
    [commitStudentChange]
  );

  const handleDeleteStudent = useCallback(
    (id: string) => {
      commitStudentChange((prev) => prev.filter((s) => s.id !== id));
      setConstraints((prev) =>
        prev.flatMap<PairConstraint>((c) => {
          const remaining = getConstraintStudentIds(c).filter((sid) => sid !== id);
          if (remaining.length < 2) return [];
          return [
            {
              ...c,
              studentAId: remaining[0],
              studentBId: remaining[1],
              studentIds: remaining,
            },
          ];
        })
      );
    },
    [commitStudentChange]
  );

  const handleMoveStudent = useCallback(
    (studentId: string, targetClass: number) => {
      commitStudentChange((prev) =>
        prev.map((s) =>
          s.id === studentId ? { ...s, assignedClass: targetClass } : s
        )
      );
    },
    [commitStudentChange]
  );

  const handleSwapStudents = useCallback(
    (studentAId: string, studentBId: string) => {
      commitStudentChange((prev) => {
        const sA = prev.find((s) => s.id === studentAId);
        const sB = prev.find((s) => s.id === studentBId);
        if (!sA || !sB) return prev;
        const clsA = sA.assignedClass;
        const clsB = sB.assignedClass;
        return prev.map((s) => {
          if (s.id === studentAId) return { ...s, assignedClass: clsB };
          if (s.id === studentBId) return { ...s, assignedClass: clsA };
          return s;
        });
      });
    },
    [commitStudentChange]
  );

  const handleClearAll = useCallback(() => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setStudents([]);
    setConstraints([]);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<AllocationSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddConstraint = useCallback((c: Omit<PairConstraint, 'id'>) => {
    const item: PairConstraint = {
      ...c,
      id: `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setConstraints((prev) => [...prev, item]);
  }, []);

  const handleDeleteConstraint = useCallback((id: string) => {
    setConstraints((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleAddTrait = useCallback((trait: Omit<TraitDefinition, 'id'>) => {
    const newTrait: TraitDefinition = {
      ...trait,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setTraitDefs((prev) => [...prev, newTrait]);
  }, []);

  const handleUpdateTrait = useCallback(
    (id: string, patch: Partial<TraitDefinition>) => {
      setTraitDefs((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
      );
      if (patch.applicableTo === 'M' || patch.applicableTo === 'F') {
        setStudents((prev) =>
          prev.map((s) =>
            s.gender !== patch.applicableTo && s.traits.includes(id)
              ? { ...s, traits: s.traits.filter((tid) => tid !== id) }
              : s
          )
        );
      }
    },
    []
  );

  const handleDeleteTrait = useCallback((id: string) => {
    setTraitDefs((prev) => prev.filter((t) => t.id !== id));
    setStudents((prev) =>
      prev.map((s) =>
        s.traits.includes(id)
          ? { ...s, traits: s.traits.filter((tid) => tid !== id) }
          : s
      )
    );
  }, []);

  const handleResetDefaultTraits = useCallback(() => {
    setTraitDefs([...DEFAULT_TRAITS]);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        targetClassCount={settings.targetClassCount}
        hasAssignedStudents={evaluation.assignedCount > 0}
        onRunAllocation={handleRunAllocation}
        studentCount={students.length}
      />

      <main className="max-w-[1600px] mx-auto px-6 py-6">
        {saveError && (
          <div className="no-print mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs font-medium text-amber-900">
            {saveError}
          </div>
        )}

        {!isHydrated ? (
          <div className="py-20 text-center text-sm text-slate-500">
            저장된 학급 명단을 불러오는 중입니다...
          </div>
        ) : (
          <>
            {activeTab === 'roster' && (
              <RosterInputView
                students={students}
                constraints={constraints}
                traitDefs={traitDefs}
                sourceClassCount={settings.sourceClassCount}
                onAddStudent={handleAddStudent}
                onBulkAddStudents={handleBulkAddStudents}
                onUpdateStudent={handleUpdateStudent}
                onDeleteStudent={handleDeleteStudent}
                onClearAll={handleClearAll}
                onOpenTraitManager={() => setShowTraitManager(true)}
                onAddConstraint={handleAddConstraint}
              />
            )}

            {activeTab === 'constraints' && (
              <ConstraintsView
                students={students}
                constraints={constraints}
                settings={settings}
                traitDefs={traitDefs}
                onUpdateSettings={handleUpdateSettings}
                onAddConstraint={handleAddConstraint}
                onDeleteConstraint={handleDeleteConstraint}
                onOpenTraitManager={() => setShowTraitManager(true)}
              />
            )}

            {activeTab === 'board' && (
              <AssignmentBoardView
                students={students}
                constraints={constraints}
                settings={settings}
                traitDefs={traitDefs}
                evaluation={evaluation}
                canUndo={historyPast.length > 0}
                canRedo={historyFuture.length > 0}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onRunAllocation={handleRunAllocation}
                onMoveStudent={handleMoveStudent}
                onSwapStudents={handleSwapStudents}
                onUpdateStudent={handleUpdateStudent}
                onGoToRoster={() => setActiveTab('roster')}
              />
            )}

            {activeTab === 'report' && (
              <BalanceReportView
                students={students}
                settings={settings}
                traitDefs={traitDefs}
                evaluation={evaluation}
              />
            )}
          </>
        )}
      </main>

      {showTraitManager && (
        <TraitManagerModal
          traits={traitDefs}
          onAddTrait={handleAddTrait}
          onUpdateTrait={handleUpdateTrait}
          onDeleteTrait={handleDeleteTrait}
          onResetDefaultTraits={handleResetDefaultTraits}
          onDownloadTemplate={() => downloadExcelTemplate(traitDefs, settings.sourceClassCount)}
          onClose={() => setShowTraitManager(false)}
        />
      )}
    </div>
  );
}
