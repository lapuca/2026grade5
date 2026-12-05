import {
  AllocationSettings,
  Gender,
  TraitColorKey,
  TraitDefinition,
} from '../types';

export const DEFAULT_SETTINGS: AllocationSettings = {
  sourceClassCount: 8,
  targetClassCount: 9,
  separateSameName: true,
  balancePrevClass: true,
  separateHighConflictTraits: true,
  balanceLeadershipAndCare: true,
};

export interface ColorStyleMeta {
  key: TraitColorKey;
  label: string;
  toneClass: string;
  activeButtonClass: string;
  swatchClass: string;
}

export const TRAIT_COLOR_PRESETS: Record<TraitColorKey, ColorStyleMeta> = {
  emerald: {
    key: 'emerald',
    label: '초록',
    toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    activeButtonClass: 'bg-emerald-700 text-white border-emerald-700',
    swatchClass: 'bg-emerald-600',
  },
  amber: {
    key: 'amber',
    label: '노랑',
    toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
    activeButtonClass: 'bg-amber-600 text-white border-amber-600',
    swatchClass: 'bg-amber-500',
  },
  rose: {
    key: 'rose',
    label: '분홍',
    toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
    activeButtonClass: 'bg-rose-700 text-white border-rose-700',
    swatchClass: 'bg-rose-600',
  },
  blue: {
    key: 'blue',
    label: '파랑',
    toneClass: 'text-blue-800 bg-blue-50 border-blue-200',
    activeButtonClass: 'bg-blue-700 text-white border-blue-700',
    swatchClass: 'bg-blue-600',
  },
  orange: {
    key: 'orange',
    label: '주황',
    toneClass: 'text-orange-800 bg-orange-50 border-orange-200',
    activeButtonClass: 'bg-orange-600 text-white border-orange-600',
    swatchClass: 'bg-orange-500',
  },
  slate: {
    key: 'slate',
    label: '회색',
    toneClass: 'text-slate-700 bg-slate-100 border-slate-300',
    activeButtonClass: 'bg-slate-700 text-white border-slate-700',
    swatchClass: 'bg-slate-600',
  },
  indigo: {
    key: 'indigo',
    label: '남색',
    toneClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
    activeButtonClass: 'bg-indigo-700 text-white border-indigo-700',
    swatchClass: 'bg-indigo-600',
  },
  teal: {
    key: 'teal',
    label: '청록',
    toneClass: 'text-teal-800 bg-teal-50 border-teal-200',
    activeButtonClass: 'bg-teal-700 text-white border-teal-700',
    swatchClass: 'bg-teal-600',
  },
  violet: {
    key: 'violet',
    label: '보라',
    toneClass: 'text-violet-800 bg-violet-50 border-violet-200',
    activeButtonClass: 'bg-violet-700 text-white border-violet-700',
    swatchClass: 'bg-violet-600',
  },
};

export const DEFAULT_TRAITS: TraitDefinition[] = [
  {
    id: 'athletic',
    label: '운동 우수',
    shortLabel: '운동',
    description: '체육 활동 및 운동 능력이 뛰어난 학생',
    applicableTo: 'both',
    priority: 'normal',
    colorKey: 'emerald',
  },
  {
    id: 'adhd',
    label: '매우 활발 (ADHD)',
    shortLabel: '활발',
    description: '에너지가 넘치거나 주의 집중·행동 지도가 필요한 남학생',
    applicableTo: 'M',
    priority: 'high',
    colorKey: 'amber',
  },
  {
    id: 'queen_bee',
    label: '여왕벌 스타일',
    shortLabel: '여왕벌',
    description: '또래 집단을 강하게 주도하거나 교우 관계 갈등 소지가 있는 여학생',
    applicableTo: 'F',
    priority: 'high',
    colorKey: 'rose',
  },
  {
    id: 'academic_high',
    label: '공부 잘함',
    shortLabel: '학습+',
    description: '학업 성취도가 높고 학습 분위기에 긍정적 영향을 주는 학생',
    applicableTo: 'both',
    priority: 'normal',
    colorKey: 'blue',
  },
  {
    id: 'academic_low',
    label: '공부 부족',
    shortLabel: '학습-',
    description: '기초 학습 보충 및 개별 학습 지도가 필요한 학생',
    applicableTo: 'both',
    priority: 'normal',
    colorKey: 'orange',
  },
  {
    id: 'social_low',
    label: '사회성 부족',
    shortLabel: '사회성',
    description: '교우 관계 형성에 어려움을 겪거나 소극적·외톨이 성향의 학생',
    applicableTo: 'both',
    priority: 'high',
    colorKey: 'slate',
  },
  {
    id: 'leadership',
    label: '리더십·중재',
    shortLabel: '리더',
    description: '학급 임원감 또는 친구 간 갈등을 중재할 수 있는 학생',
    applicableTo: 'both',
    priority: 'normal',
    colorKey: 'indigo',
  },
  {
    id: 'special_care',
    label: '특별 배려',
    shortLabel: '배려',
    description: '건강, 정서, 특수교육 또는 다문화 등 세심한 배려가 필요한 학생',
    applicableTo: 'both',
    priority: 'high',
    colorKey: 'teal',
  },
];

export function getTraitsForGender(
  traits: TraitDefinition[],
  gender: Gender
): TraitDefinition[] {
  return traits.filter((t) => t.applicableTo === 'both' || t.applicableTo === gender);
}

export function buildTraitMap(traits: TraitDefinition[]): Record<string, TraitDefinition> {
  const map: Record<string, TraitDefinition> = {};
  for (const t of traits) {
    map[t.id] = t;
  }
  return map;
}

export function getTraitStyle(trait: TraitDefinition | undefined): ColorStyleMeta {
  if (!trait) return TRAIT_COLOR_PRESETS.slate;
  return TRAIT_COLOR_PRESETS[trait.colorKey] || TRAIT_COLOR_PRESETS.slate;
}
