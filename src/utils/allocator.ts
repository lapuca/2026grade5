import {
  AllocationEvaluation,
  AllocationSettings,
  ClassStat,
  ClassTraitCounts,
  Gender,
  getConstraintStudentIds,
  PairConstraint,
  Student,
  TraitDefinition,
  TraitId,
  ValidationIssue,
} from '../types';
import { buildTraitMap } from '../constants/traits';

function emptyTraitCounts(traitDefs: TraitDefinition[]): ClassTraitCounts {
  const counts: ClassTraitCounts = {};
  for (const t of traitDefs) {
    counts[t.id] = 0;
  }
  return counts;
}

function getTraitWeight(trait: TraitDefinition | undefined): number {
  if (!trait) return 220;
  if (trait.id === 'adhd' || trait.id === 'queen_bee') return 600;
  if (trait.priority === 'high') return 480;
  if (trait.id === 'academic_high' || trait.id === 'academic_low') return 340;
  return 260;
}

interface InternalCostContext {
  constraints: PairConstraint[];
  settings: AllocationSettings;
  traitDefs: TraitDefinition[];
  traitMap: Record<string, TraitDefinition>;
  sameNameGroups: Map<string, string[]>;
  boyTraitTotals: ClassTraitCounts;
  girlTraitTotals: ClassTraitCounts;
  boyPrevTotals: Record<number, number>;
  girlPrevTotals: Record<number, number>;
  targetBoyQuotas: number[];
  targetGirlQuotas: number[];
}

function computeTotalCost(
  assignment: Map<string, number>,
  students: Student[],
  ctx: InternalCostContext
): number {
  const K = ctx.settings.targetClassCount;
  let cost = 0;

  const boyCounts = new Array(K + 1).fill(0);
  const girlCounts = new Array(K + 1).fill(0);
  const boyTraits: ClassTraitCounts[] = Array.from({ length: K + 1 }, () =>
    emptyTraitCounts(ctx.traitDefs)
  );
  const girlTraits: ClassTraitCounts[] = Array.from({ length: K + 1 }, () =>
    emptyTraitCounts(ctx.traitDefs)
  );
  const boyPrev: Record<number, number>[] = Array.from({ length: K + 1 }, () => ({}));
  const girlPrev: Record<number, number>[] = Array.from({ length: K + 1 }, () => ({}));

  for (const s of students) {
    const cls = assignment.get(s.id);
    if (!cls || cls < 1 || cls > K) continue;

    if (s.gender === 'M') {
      boyCounts[cls]++;
      boyPrev[cls][s.prevClass] = (boyPrev[cls][s.prevClass] || 0) + 1;
      for (const t of s.traits) {
        if (ctx.traitMap[t]) {
          boyTraits[cls][t] = (boyTraits[cls][t] || 0) + 1;
        }
      }
    } else {
      girlCounts[cls]++;
      girlPrev[cls][s.prevClass] = (girlPrev[cls][s.prevClass] || 0) + 1;
      for (const t of s.traits) {
        if (ctx.traitMap[t]) {
          girlTraits[cls][t] = (girlTraits[cls][t] || 0) + 1;
        }
      }
    }
  }

  for (const c of ctx.constraints) {
    const clsA = assignment.get(c.studentAId);
    const clsB = assignment.get(c.studentBId);
    if (!clsA || !clsB) continue;
    if (c.type === 'separate' && clsA === clsB) {
      cost += 120000;
    } else if (c.type === 'together' && clsA !== clsB) {
      cost += 90000;
    }
  }

  if (ctx.settings.separateSameName) {
    for (const [, ids] of ctx.sameNameGroups.entries()) {
      if (ids.length < 2) continue;
      const seen = new Map<number, number>();
      for (const id of ids) {
        const cls = assignment.get(id);
        if (!cls) continue;
        const count = (seen.get(cls) || 0) + 1;
        seen.set(cls, count);
        if (count > 1) {
          cost += 25000 * (count - 1);
        }
      }
    }
  }

  for (let c = 1; c <= K; c++) {
    const bDiff = boyCounts[c] - ctx.targetBoyQuotas[c - 1];
    const gDiff = girlCounts[c] - ctx.targetGirlQuotas[c - 1];
    cost += (bDiff * bDiff + gDiff * gDiff) * 5000;
  }

  const boyTraitDefs = ctx.traitDefs.filter(
    (t) =>
      (t.applicableTo === 'both' || t.applicableTo === 'M') &&
      (ctx.settings.balanceLeadershipAndCare || t.priority === 'high' || t.id !== 'leadership')
  );
  const girlTraitDefs = ctx.traitDefs.filter(
    (t) =>
      (t.applicableTo === 'both' || t.applicableTo === 'F') &&
      (ctx.settings.balanceLeadershipAndCare || t.priority === 'high' || t.id !== 'leadership')
  );

  for (const t of boyTraitDefs) {
    const total = ctx.boyTraitTotals[t.id] || 0;
    if (total === 0) continue;
    const mean = total / K;
    const w = getTraitWeight(t);
    for (let c = 1; c <= K; c++) {
      const cnt = boyTraits[c][t.id] || 0;
      const diff = cnt - mean;
      cost += diff * diff * w;
      if (t.priority === 'high' && cnt > Math.ceil(mean)) {
        cost += (cnt - Math.ceil(mean)) * 1800;
      }
    }
  }

  for (const t of girlTraitDefs) {
    const total = ctx.girlTraitTotals[t.id] || 0;
    if (total === 0) continue;
    const mean = total / K;
    const w = getTraitWeight(t);
    for (let c = 1; c <= K; c++) {
      const cnt = girlTraits[c][t.id] || 0;
      const diff = cnt - mean;
      cost += diff * diff * w;
      if (t.priority === 'high' && cnt > Math.ceil(mean)) {
        cost += (cnt - Math.ceil(mean)) * 1800;
      }
    }
  }

  if (ctx.settings.separateHighConflictTraits) {
    const highBoyIds = ctx.traitDefs
      .filter((t) => t.priority === 'high' && (t.applicableTo === 'both' || t.applicableTo === 'M'))
      .map((t) => t.id);
    const highGirlIds = ctx.traitDefs
      .filter((t) => t.priority === 'high' && (t.applicableTo === 'both' || t.applicableTo === 'F'))
      .map((t) => t.id);

    for (let c = 1; c <= K; c++) {
      let totalHighBoys = 0;
      for (const id of highBoyIds) totalHighBoys += boyTraits[c][id] || 0;
      let totalHighGirls = 0;
      for (const id of highGirlIds) totalHighGirls += girlTraits[c][id] || 0;

      cost += totalHighBoys * totalHighBoys * 60 + totalHighGirls * totalHighGirls * 60;

      const acadSpread = Math.abs(
        (boyTraits[c].academic_high || 0) +
          (girlTraits[c].academic_high || 0) -
          ((boyTraits[c].academic_low || 0) + (girlTraits[c].academic_low || 0))
      );
      cost += acadSpread * 40;
    }
  }

  if (ctx.settings.balancePrevClass) {
    for (const [prevStr, total] of Object.entries(ctx.boyPrevTotals)) {
      const prev = Number(prevStr);
      const mean = total / K;
      for (let c = 1; c <= K; c++) {
        const diff = (boyPrev[c][prev] || 0) - mean;
        cost += diff * diff * 75;
      }
    }
    for (const [prevStr, total] of Object.entries(ctx.girlPrevTotals)) {
      const prev = Number(prevStr);
      const mean = total / K;
      for (let c = 1; c <= K; c++) {
        const diff = (girlPrev[c][prev] || 0) - mean;
        cost += diff * diff * 75;
      }
    }
  }

  return cost;
}

export function runClassAllocation(
  students: Student[],
  constraints: PairConstraint[],
  settings: AllocationSettings,
  traitDefs: TraitDefinition[]
): Student[] {
  if (students.length === 0) return students;
  const K = Math.max(2, settings.targetClassCount);
  const traitMap = buildTraitMap(traitDefs);

  const boys = students.filter((s) => s.gender === 'M');
  const girls = students.filter((s) => s.gender === 'F');

  const baseBoys = Math.floor(boys.length / K);
  const remBoys = boys.length % K;
  const baseGirls = Math.floor(girls.length / K);
  const remGirls = girls.length % K;

  const targetBoyQuotas = new Array(K).fill(baseBoys);
  const targetGirlQuotas = new Array(K).fill(baseGirls);

  for (let i = 0; i < remBoys; i++) {
    targetBoyQuotas[i]++;
  }
  for (let i = 0; i < remGirls; i++) {
    targetGirlQuotas[K - 1 - i]++;
  }

  const sameNameGroups = new Map<string, string[]>();
  const boyTraitTotals = emptyTraitCounts(traitDefs);
  const girlTraitTotals = emptyTraitCounts(traitDefs);
  const boyPrevTotals: Record<number, number> = {};
  const girlPrevTotals: Record<number, number> = {};

  for (const s of students) {
    const trimmed = s.name.trim();
    if (trimmed) {
      const arr = sameNameGroups.get(trimmed) || [];
      arr.push(s.id);
      sameNameGroups.set(trimmed, arr);
    }
    if (s.gender === 'M') {
      boyPrevTotals[s.prevClass] = (boyPrevTotals[s.prevClass] || 0) + 1;
      for (const t of s.traits) {
        if (traitMap[t]) boyTraitTotals[t] = (boyTraitTotals[t] || 0) + 1;
      }
    } else {
      girlPrevTotals[s.prevClass] = (girlPrevTotals[s.prevClass] || 0) + 1;
      for (const t of s.traits) {
        if (traitMap[t]) girlTraitTotals[t] = (girlTraitTotals[t] || 0) + 1;
      }
    }
  }

  const ctx: InternalCostContext = {
    constraints,
    settings,
    traitDefs,
    traitMap,
    sameNameGroups,
    boyTraitTotals,
    girlTraitTotals,
    boyPrevTotals,
    girlPrevTotals,
    targetBoyQuotas,
    targetGirlQuotas,
  };

  const assignment = new Map<string, number>();
  const currentBoyCounts = new Array(K + 1).fill(0);
  const currentGirlCounts = new Array(K + 1).fill(0);

  for (const s of students) {
    if (s.locked && s.assignedClass && s.assignedClass >= 1 && s.assignedClass <= K) {
      assignment.set(s.id, s.assignedClass);
      if (s.gender === 'M') currentBoyCounts[s.assignedClass]++;
      else currentGirlCounts[s.assignedClass]++;
    }
  }

  const constraintDegree = new Map<string, number>();
  for (const c of constraints) {
    constraintDegree.set(c.studentAId, (constraintDegree.get(c.studentAId) || 0) + 1);
    constraintDegree.set(c.studentBId, (constraintDegree.get(c.studentBId) || 0) + 1);
  }

  const getPriority = (s: Student) => {
    let score = (constraintDegree.get(s.id) || 0) * 1000;
    if ((sameNameGroups.get(s.name.trim())?.length || 0) > 1) score += 300;
    for (const t of s.traits) {
      score += getTraitWeight(traitMap[t]);
    }
    return score + Math.random() * 15;
  };

  const placeGenderGroup = (group: Student[], quotas: number[], counts: number[]) => {
    const unlocked = group
      .filter((s) => !assignment.has(s.id))
      .sort((a, b) => getPriority(b) - getPriority(a));

    for (const s of unlocked) {
      let bestClass = 1;
      let bestCost = Infinity;

      const candidateClasses: number[] = [];
      for (let c = 1; c <= K; c++) {
        if (counts[c] < quotas[c - 1]) candidateClasses.push(c);
      }
      if (candidateClasses.length === 0) {
        for (let c = 1; c <= K; c++) candidateClasses.push(c);
      }

      for (const c of candidateClasses) {
        assignment.set(s.id, c);
        const cost = computeTotalCost(assignment, students, ctx);
        if (cost < bestCost) {
          bestCost = cost;
          bestClass = c;
        }
      }
      assignment.set(s.id, bestClass);
      counts[bestClass]++;
    }
  };

  placeGenderGroup(boys, targetBoyQuotas, currentBoyCounts);
  placeGenderGroup(girls, targetGirlQuotas, currentGirlCounts);

  const unlockedBoys = boys.filter((s) => !s.locked);
  const unlockedGirls = girls.filter((s) => !s.locked);

  let currentCost = computeTotalCost(assignment, students, ctx);
  let bestAssignment = new Map(assignment);
  let bestCost = currentCost;

  const iterations = Math.min(4500, Math.max(1500, students.length * 20));
  for (let iter = 0; iter < iterations; iter++) {
    const useBoys =
      unlockedBoys.length >= 2 && (unlockedGirls.length < 2 || iter % 2 === 0);
    const pool = useBoys ? unlockedBoys : unlockedGirls;
    if (pool.length < 2) continue;

    const idxA = Math.floor(Math.random() * pool.length);
    let idxB = Math.floor(Math.random() * pool.length);
    if (idxA === idxB) idxB = (idxA + 1) % pool.length;

    const sA = pool[idxA];
    const sB = pool[idxB];
    const clsA = assignment.get(sA.id)!;
    const clsB = assignment.get(sB.id)!;
    if (clsA === clsB) continue;

    assignment.set(sA.id, clsB);
    assignment.set(sB.id, clsA);

    const newCost = computeTotalCost(assignment, students, ctx);
    const temperature = Math.max(1, 350 * (1 - iter / iterations));
    const delta = newCost - currentCost;

    if (delta <= 0 || Math.random() < Math.exp(-delta / temperature)) {
      currentCost = newCost;
      if (newCost < bestCost) {
        bestCost = newCost;
        bestAssignment = new Map(assignment);
      }
    } else {
      assignment.set(sA.id, clsA);
      assignment.set(sB.id, clsB);
    }
  }

  return students.map((s) => ({
    ...s,
    assignedClass: bestAssignment.get(s.id) ?? s.assignedClass,
  }));
}

export function evaluateAllocation(
  students: Student[],
  constraints: PairConstraint[],
  settings: AllocationSettings,
  traitDefs: TraitDefinition[]
): AllocationEvaluation {
  const K = Math.max(2, settings.targetClassCount);
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const traitMap = buildTraitMap(traitDefs);

  const classStats: ClassStat[] = Array.from({ length: K }, (_, idx) => ({
    classNum: idx + 1,
    total: 0,
    boys: 0,
    girls: 0,
    boyTraits: emptyTraitCounts(traitDefs),
    girlTraits: emptyTraitCounts(traitDefs),
    prevClassCounts: {},
  }));

  let assignedCount = 0;
  let unassignedCount = 0;

  for (const s of students) {
    if (!s.assignedClass || s.assignedClass < 1 || s.assignedClass > K) {
      unassignedCount++;
      continue;
    }
    assignedCount++;
    const stat = classStats[s.assignedClass - 1];
    stat.total++;
    stat.prevClassCounts[s.prevClass] = (stat.prevClassCounts[s.prevClass] || 0) + 1;
    if (s.gender === 'M') {
      stat.boys++;
      for (const t of s.traits) {
        if (traitMap[t]) stat.boyTraits[t] = (stat.boyTraits[t] || 0) + 1;
      }
    } else {
      stat.girls++;
      for (const t of s.traits) {
        if (traitMap[t]) stat.girlTraits[t] = (stat.girlTraits[t] || 0) + 1;
      }
    }
  }

  const issues: ValidationIssue[] = [];

  for (const c of constraints) {
    const sA = studentMap.get(c.studentAId);
    const sB = studentMap.get(c.studentBId);
    if (!sA || !sB || !sA.assignedClass || !sB.assignedClass) continue;

    if (c.type === 'separate' && sA.assignedClass === sB.assignedClass) {
      issues.push({
        id: `sep-${c.id}`,
        severity: 'error',
        category: 'separate',
        classNums: [sA.assignedClass],
        studentIds: [sA.id, sB.id],
        message: `${sA.assignedClass}반 분리 위반: ${sA.name}(${sA.prevClass}반) ↔ ${sB.name}(${sB.prevClass}반)${c.reason ? ` — ${c.reason}` : ''}`,
      });
    } else if (c.type === 'together' && sA.assignedClass !== sB.assignedClass) {
      issues.push({
        id: `tog-${c.id}`,
        severity: 'warning',
        category: 'together',
        classNums: [sA.assignedClass, sB.assignedClass],
        studentIds: [sA.id, sB.id],
        message: `동반 희망 미충족: ${sA.name}(${sA.assignedClass}반) ↔ ${sB.name}(${sB.assignedClass}반)${c.reason ? ` — ${c.reason}` : ''}`,
      });
    }
  }

  if (settings.separateSameName && assignedCount > 0) {
    for (const stat of classStats) {
      const clsStudents = students.filter((s) => s.assignedClass === stat.classNum);
      const nameBuckets = new Map<string, Student[]>();
      for (const s of clsStudents) {
        const n = s.name.trim();
        if (!n) continue;
        const arr = nameBuckets.get(n) || [];
        arr.push(s);
        nameBuckets.set(n, arr);
      }
      for (const [name, list] of nameBuckets.entries()) {
        if (list.length > 1) {
          issues.push({
            id: `same-${stat.classNum}-${name}`,
            severity: 'warning',
            category: 'same_name',
            classNums: [stat.classNum],
            studentIds: list.map((x) => x.id),
            message: `${stat.classNum}반 동명이인 중복: '${name}' ${list.length}명 (${list.map((x) => `${x.prevClass}반`).join(', ')})`,
          });
        }
      }
    }
  }

  if (assignedCount > 0) {
    const totals = classStats.map((c) => c.total);
    const maxTotal = Math.max(...totals);
    const minTotal = Math.min(...totals);
    if (maxTotal - minTotal > 2) {
      issues.push({
        id: 'headcount-imbalance',
        severity: 'warning',
        category: 'headcount',
        classNums: classStats
          .filter((c) => c.total === maxTotal || c.total === minTotal)
          .map((c) => c.classNum),
        studentIds: [],
        message: `학급 인원 편차 주의: 최소 ${minTotal}명 ~ 최대 ${maxTotal}명 (${maxTotal - minTotal}명 차이)`,
      });
    }

    const boyCounts = classStats.map((c) => c.boys);
    const girlCounts = classStats.map((c) => c.girls);
    if (Math.max(...boyCounts) - Math.min(...boyCounts) > 2) {
      issues.push({
        id: 'boy-imbalance',
        severity: 'warning',
        category: 'headcount',
        classNums: [],
        studentIds: [],
        message: `남학생 인원 편차 주의: 최소 ${Math.min(...boyCounts)}명 ~ 최대 ${Math.max(...boyCounts)}명`,
      });
    }
    if (Math.max(...girlCounts) - Math.min(...girlCounts) > 2) {
      issues.push({
        id: 'girl-imbalance',
        severity: 'warning',
        category: 'headcount',
        classNums: [],
        studentIds: [],
        message: `여학생 인원 편차 주의: 최소 ${Math.min(...girlCounts)}명 ~ 최대 ${Math.max(...girlCounts)}명`,
      });
    }

    const checkCluster = (gender: Gender, trait: TraitDefinition) => {
      const counts = classStats.map((c) =>
        gender === 'M' ? c.boyTraits[trait.id] || 0 : c.girlTraits[trait.id] || 0
      );
      const maxC = Math.max(...counts);
      const minC = Math.min(...counts);
      if (maxC - minC >= 2) {
        const highClasses = classStats
          .filter((c) => (gender === 'M' ? c.boyTraits[trait.id] || 0 : c.girlTraits[trait.id] || 0) === maxC)
          .map((c) => `${c.classNum}반`);
        issues.push({
          id: `cluster-${gender}-${trait.id}`,
          severity: 'warning',
          category: 'trait_cluster',
          classNums: classStats
            .filter((c) => (gender === 'M' ? c.boyTraits[trait.id] || 0 : c.girlTraits[trait.id] || 0) === maxC)
            .map((c) => c.classNum),
          studentIds: [],
          message: `${gender === 'M' ? '남' : '여'}학생 '${trait.label}' 편중: ${highClasses.join(', ')} (${maxC}명) ↔ 최소 ${minC}명`,
        });
      }
    };

    for (const t of traitDefs) {
      if (t.priority !== 'high') continue;
      if (t.applicableTo === 'both' || t.applicableTo === 'M') checkCluster('M', t);
      if (t.applicableTo === 'both' || t.applicableTo === 'F') checkCluster('F', t);
    }
  }

  let penalty = 0;
  for (const iss of issues) {
    penalty += iss.severity === 'error' ? 25 : 6;
  }
  const balanceScore = Math.max(0, Math.min(100, 100 - penalty));

  return {
    classStats,
    issues,
    assignedCount,
    unassignedCount,
    balanceScore,
  };
}

export function matchTraitsFromText(
  text: string,
  gender: Gender,
  traitDefs: TraitDefinition[]
): TraitId[] {
  const normalized = text.toLowerCase().replace(/\s+/g, '');
  if (!normalized) return [];

  const matched: TraitId[] = [];
  const legacyAliases: Record<string, string[]> = {
    athletic: ['운동', '체육', 'athletic'],
    adhd: ['활발', 'adhd', '주의', '산만', '과잉'],
    queen_bee: ['여왕벌', '여왕', 'queen'],
    academic_high: ['공부잘함', '학습우수', '우수', '상위', '학습+'],
    academic_low: ['공부부족', '학습부족', '부진', '기초', '학습-'],
    social_low: ['사회성', '교우', '외톨이'],
    leadership: ['리더', '임원', '반장'],
    special_care: ['배려', '특수', '도움'],
  };

  for (const t of traitDefs) {
    if (t.applicableTo !== 'both' && t.applicableTo !== gender) continue;
    const labelNorm = t.label.toLowerCase().replace(/\s+/g, '');
    const shortNorm = t.shortLabel.toLowerCase().replace(/\s+/g, '');
    const aliases = legacyAliases[t.id] || [];
    const hit =
      (labelNorm && normalized.includes(labelNorm)) ||
      (shortNorm && normalized.includes(shortNorm)) ||
      aliases.some((a) => normalized.includes(a));

    if (hit && !matched.includes(t.id)) {
      matched.push(t.id);
    }
  }
  return matched;
}

export function parseBulkStudents(
  rawText: string,
  defaultPrevClass: number,
  defaultGender: Gender,
  maxPrevClass: number,
  traitDefs: TraitDefinition[]
): Omit<Student, 'id' | 'assignedClass' | 'locked'>[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: Omit<Student, 'id' | 'assignedClass' | 'locked'>[] = [];

  for (const line of lines) {
    const hasTab = line.includes('\t');
    const parts = (hasTab ? line.split('\t') : line.split(','))
      .map((p) => p.trim())
      .filter((p, i) => i === 0 || p !== '');

    const looksLikeNameList =
      !hasTab &&
      parts.length > 1 &&
      parts.every((p) => !/^(남|여|M|F|\d+반?|\d+번)$/i.test(p)) &&
      parts.every((p) => p.length <= 6);

    if (looksLikeNameList) {
      for (const name of parts) {
        if (!name) continue;
        results.push({
          name,
          gender: defaultGender,
          prevClass: defaultPrevClass,
          prevNumber: null,
          traits: [],
          note: '',
        });
      }
      continue;
    }

    if (parts.length === 1) {
      const numPrefixMatch = parts[0].match(/^(\d{1,2})[.)\s]+(.+)$/);
      if (numPrefixMatch) {
        results.push({
          name: numPrefixMatch[2].trim(),
          gender: defaultGender,
          prevClass: defaultPrevClass,
          prevNumber: Number(numPrefixMatch[1]),
          traits: [],
          note: '',
        });
      } else if (parts[0]) {
        results.push({
          name: parts[0],
          gender: defaultGender,
          prevClass: defaultPrevClass,
          prevNumber: null,
          traits: [],
          note: '',
        });
      }
      continue;
    }

    let prevClass = defaultPrevClass;
    let prevNumber: number | null = null;
    let gender: Gender = defaultGender;
    let name = '';
    const traitTokens: string[] = [];
    let note = '';

    for (const token of parts) {
      const classMatch = token.match(/^(\d{1,2})반$/);
      if (classMatch) {
        const num = Number(classMatch[1]);
        if (num >= 1 && num <= maxPrevClass) {
          prevClass = num;
          continue;
        }
      }
      const numMatch = token.match(/^(\d{1,2})번$/);
      if (numMatch) {
        prevNumber = Number(numMatch[1]);
        continue;
      }
      if (/^\d{1,2}$/.test(token)) {
        const num = Number(token);
        if (token === parts[0] && num >= 1 && num <= maxPrevClass) {
          prevClass = num;
          continue;
        }
        if (prevNumber === null && num >= 1 && num <= 60) {
          prevNumber = num;
          continue;
        }
      }
      if (/^(남|남자|남학생|M)$/i.test(token)) {
        gender = 'M';
        continue;
      }
      if (/^(여|여자|여학생|F)$/i.test(token)) {
        gender = 'F';
        continue;
      }

      const potentialTraits = matchTraitsFromText(token, gender, traitDefs);
      if (potentialTraits.length > 0) {
        traitTokens.push(token);
        continue;
      }

      if (!name) {
        name = token;
      } else {
        note = note ? `${note}, ${token}` : token;
      }
    }

    const traits = matchTraitsFromText(traitTokens.join(' '), gender, traitDefs);

    if (name) {
      results.push({
        name,
        gender,
        prevClass,
        prevNumber,
        traits,
        note,
      });
    }
  }

  return results;
}

export function exportAllocationCSV(
  students: Student[],
  targetClassCount: number,
  traitDefs: TraitDefinition[]
) {
  const traitMap = buildTraitMap(traitDefs);
  const header = ['배정반', '새번호(남여별)', '성별', '이름', '기존반', '기존출석번호', '고정여부', '특성', '비고'];
  const rows: string[][] = [];

  for (let c = 1; c <= targetClassCount; c++) {
    const boys = students
      .filter((s) => s.assignedClass === c && s.gender === 'M')
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    const girls = students
      .filter((s) => s.assignedClass === c && s.gender === 'F')
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));

    boys.forEach((s, idx) => {
      rows.push([
        `${c}반`,
        `${idx + 1}`,
        '남',
        s.name,
        `${s.prevClass}반`,
        s.prevNumber ? `${s.prevNumber}` : '',
        s.locked ? '고정' : '',
        s.traits.map((t) => traitMap[t]?.label || t).join(' / '),
        s.note || '',
      ]);
    });

    girls.forEach((s, idx) => {
      rows.push([
        `${c}반`,
        `${idx + 1}`,
        '여',
        s.name,
        `${s.prevClass}반`,
        s.prevNumber ? `${s.prevNumber}` : '',
        s.locked ? '고정' : '',
        s.traits.map((t) => traitMap[t]?.label || t).join(' / '),
        s.note || '',
      ]);
    });
  }

  const unassigned = students.filter((s) => !s.assignedClass);
  for (const s of unassigned) {
    rows.push([
      '미배정',
      '',
      s.gender === 'M' ? '남' : '여',
      s.name,
      `${s.prevClass}반`,
      s.prevNumber ? `${s.prevNumber}` : '',
      '',
      s.traits.map((t) => traitMap[t]?.label || t).join(' / '),
      s.note || '',
    ]);
  }

  const escapeCell = (val: string) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent =
    '\uFEFF' +
    [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `학급_분반_결과_${targetClassCount}개반.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
