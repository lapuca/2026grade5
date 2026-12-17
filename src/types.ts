export type Gender = 'M' | 'F';

export type TraitId = string;

export type TraitColorKey =
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'blue'
  | 'orange'
  | 'slate'
  | 'indigo'
  | 'teal'
  | 'violet';

export type TraitPriority = 'high' | 'normal';

export interface TraitDefinition {
  id: TraitId;
  label: string;
  shortLabel: string;
  description: string;
  applicableTo: 'M' | 'F' | 'both';
  priority: TraitPriority;
  colorKey: TraitColorKey;
}

export interface Student {
  id: string;
  name: string;
  gender: Gender;
  prevClass: number; // 기존 반 (1 ~ sourceClassCount)
  prevNumber?: number | null; // 기존 출석번호 (선택)
  traits: TraitId[];
  note: string;
  assignedClass: number | null; // 배정된 새 반 (1 ~ targetClassCount)
  locked: boolean; // 수동 고정 여부 (자동 재분반 시 위치 유지)
}

export type ConstraintType = 'separate' | 'together';

export interface PairConstraint {
  id: string;
  type: ConstraintType;
  studentAId: string;
  studentBId: string;
  studentIds?: string[]; // 2명 이상 묶음 지원
  reason: string;
}

export function getConstraintStudentIds(c: PairConstraint): string[] {
  if (Array.isArray(c.studentIds) && c.studentIds.length >= 2) {
    return Array.from(new Set(c.studentIds));
  }
  return Array.from(new Set([c.studentAId, c.studentBId].filter(Boolean)));
}

export interface AllocationSettings {
  sourceClassCount: number; // 현재 반 수 (기본 8)
  targetClassCount: number; // 내년 반 수 (기본 9)
  separateSameName: boolean; // 동명이인 자동 분리
  balancePrevClass: boolean; // 출신 반 균등 분산
  separateHighConflictTraits: boolean; // 고우선순위(활발/여왕벌 등) + 사회성 부족 학생 한 반 집중 억제
  balanceLeadershipAndCare: boolean; // 보통 우선순위 및 추가 특성 학생 균등 배분
}

export type ClassTraitCounts = Record<string, number>;

export interface ClassStat {
  classNum: number;
  total: number;
  boys: number;
  girls: number;
  boyTraits: ClassTraitCounts;
  girlTraits: ClassTraitCounts;
  prevClassCounts: Record<number, number>;
}

export type IssueSeverity = 'error' | 'warning';

export interface ValidationIssue {
  id: string;
  severity: IssueSeverity;
  category: 'separate' | 'together' | 'same_name' | 'trait_cluster' | 'headcount';
  classNums: number[];
  studentIds: string[];
  message: string;
}

export interface AllocationEvaluation {
  classStats: ClassStat[];
  issues: ValidationIssue[];
  assignedCount: number;
  unassignedCount: number;
  balanceScore: number;
}

export type AppTab = 'roster' | 'constraints' | 'board' | 'report';
