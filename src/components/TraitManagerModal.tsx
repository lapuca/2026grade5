import React, { useState } from 'react';
import { CheckCircle2, Download, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  TraitColorKey,
  TraitDefinition,
  TraitPriority,
} from '../types';
import { TRAIT_COLOR_PRESETS } from '../constants/traits';

interface TraitManagerModalProps {
  traits: TraitDefinition[];
  onAddTrait: (trait: Omit<TraitDefinition, 'id'>) => void;
  onUpdateTrait: (id: string, patch: Partial<TraitDefinition>) => void;
  onDeleteTrait: (id: string) => void;
  onResetDefaultTraits: () => void;
  onDownloadTemplate?: () => Promise<void> | void;
  onClose: () => void;
}

const COLOR_KEYS: TraitColorKey[] = [
  'emerald',
  'amber',
  'rose',
  'blue',
  'orange',
  'slate',
  'indigo',
  'teal',
  'violet',
];

export function TraitManagerModal({
  traits,
  onAddTrait,
  onUpdateTrait,
  onDeleteTrait,
  onResetDefaultTraits,
  onDownloadTemplate,
  onClose,
}: TraitManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [templateDownloaded, setTemplateDownloaded] = useState(false);

  // Add new trait form state
  const [label, setLabel] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [applicableTo, setApplicableTo] = useState<'M' | 'F' | 'both'>('both');
  const [priority, setPriority] = useState<TraitPriority>('normal');
  const [colorKey, setColorKey] = useState<TraitColorKey>('violet');
  const [description, setDescription] = useState('');

  // Edit existing trait form state
  const [editLabel, setEditLabel] = useState('');
  const [editShortLabel, setEditShortLabel] = useState('');
  const [editApplicableTo, setEditApplicableTo] = useState<'M' | 'F' | 'both'>('both');
  const [editPriority, setEditPriority] = useState<TraitPriority>('normal');
  const [editColorKey, setEditColorKey] = useState<TraitColorKey>('blue');
  const [editDescription, setEditDescription] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = label.trim();
    if (!trimmedLabel) return;
    const trimmedShort = shortLabel.trim() || trimmedLabel.slice(0, 3);
    onAddTrait({
      label: trimmedLabel,
      shortLabel: trimmedShort,
      applicableTo,
      priority,
      colorKey,
      description: description.trim(),
    });
    setLabel('');
    setShortLabel('');
    setDescription('');
  };

  const startEdit = (t: TraitDefinition) => {
    setEditingId(t.id);
    setEditLabel(t.label);
    setEditShortLabel(t.shortLabel);
    setEditApplicableTo(t.applicableTo);
    setEditPriority(t.priority);
    setEditColorKey(t.colorKey);
    setEditDescription(t.description);
  };

  const saveEdit = (id: string) => {
    const trimmedLabel = editLabel.trim();
    if (!trimmedLabel) return;
    onUpdateTrait(id, {
      label: trimmedLabel,
      shortLabel: editShortLabel.trim() || trimmedLabel.slice(0, 3),
      applicableTo: editApplicableTo,
      priority: editPriority,
      colorKey: editColorKey,
      description: editDescription.trim(),
    });
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">분반 고려 특성 추가 및 변경</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              학교 실정에 맞게 분반 시 균형을 맞출 학생 특성을 새로 추가하거나 기존 특성명·성별·중요도를 변경할 수 있습니다.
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

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Add New Trait Form */}
          <form
            onSubmit={handleCreate}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-bold text-slate-800">새 분반 특성 추가</div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  특성 이름
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="예: 쌍둥이, 다문화, 돌봄"
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  보드 단축 표기 (2~4자)
                </label>
                <input
                  type="text"
                  value={shortLabel}
                  onChange={(e) => setShortLabel(e.target.value)}
                  placeholder="예: 쌍둥이"
                  maxLength={6}
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  적용 대상
                </label>
                <select
                  value={applicableTo}
                  onChange={(e) => setApplicableTo(e.target.value as 'M' | 'F' | 'both')}
                  className="w-full h-9 px-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  <option value="both">공통 (남·여 모두)</option>
                  <option value="M">남학생 전용</option>
                  <option value="F">여학생 전용</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  분산 중요도
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TraitPriority)}
                  className="w-full h-9 px-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  <option value="normal">보통</option>
                  <option value="high">높음 (우선 분산)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 mr-1">표시 색상:</span>
                {COLOR_KEYS.map((ck) => {
                  const preset = TRAIT_COLOR_PRESETS[ck];
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setColorKey(ck)}
                      title={preset.label}
                      className={`w-6 h-6 rounded-md flex items-center justify-center border cursor-pointer ${
                        colorKey === ck
                          ? 'border-slate-900 ring-2 ring-slate-300'
                          : 'border-slate-200'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-sm ${preset.swatchClass}`} />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="설명 (선택)"
                  className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg w-44 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={!label.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>특성 추가</span>
                </button>
              </div>
            </div>
          </form>

          {/* Existing Traits List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700">
                등록된 특성 목록 ({traits.length}개)
              </h3>
              <button
                type="button"
                onClick={onResetDefaultTraits}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>기본 특성으로 되돌리기</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {traits.map((t) => {
                const isEditing = editingId === t.id;
                const style = TRAIT_COLOR_PRESETS[t.colorKey] || TRAIT_COLOR_PRESETS.slate;

                if (isEditing) {
                  return (
                    <div key={t.id} className="p-3.5 bg-blue-50/40 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          placeholder="특성 이름"
                          className="sm:col-span-4 h-8 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          value={editShortLabel}
                          onChange={(e) => setEditShortLabel(e.target.value)}
                          placeholder="단축명"
                          maxLength={6}
                          className="sm:col-span-3 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                        <select
                          value={editApplicableTo}
                          onChange={(e) =>
                            setEditApplicableTo(e.target.value as 'M' | 'F' | 'both')
                          }
                          className="sm:col-span-3 h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="both">공통 (남·여)</option>
                          <option value="M">남학생 전용</option>
                          <option value="F">여학생 전용</option>
                        </select>
                        <select
                          value={editPriority}
                          onChange={(e) =>
                            setEditPriority(e.target.value as TraitPriority)
                          }
                          className="sm:col-span-2 h-8 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="normal">보통</option>
                          <option value="high">높음</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {COLOR_KEYS.map((ck) => {
                            const preset = TRAIT_COLOR_PRESETS[ck];
                            return (
                              <button
                                key={ck}
                                type="button"
                                onClick={() => setEditColorKey(ck)}
                                className={`w-5 h-5 rounded flex items-center justify-center border cursor-pointer ${
                                  editColorKey === ck
                                    ? 'border-slate-900 ring-1 ring-slate-400'
                                    : 'border-slate-200'
                                }`}
                              >
                                <span className={`w-3.5 h-3.5 rounded-xs ${preset.swatchClass}`} />
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="설명"
                            className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg w-48"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(t.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                          >
                            저장
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            취소
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={t.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded border shrink-0 ${style.toneClass}`}
                      >
                        {t.shortLabel}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold text-slate-900">{t.label}</span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs text-slate-600">
                            {t.applicableTo === 'M'
                              ? '남학생 전용'
                              : t.applicableTo === 'F'
                              ? '여학생 전용'
                              : '공통(남·여)'}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span
                            className={`text-xs font-medium ${
                              t.priority === 'high' ? 'text-amber-700' : 'text-slate-500'
                            }`}
                          >
                            {t.priority === 'high' ? '우선 분산' : '일반 균등'}
                          </span>
                        </div>
                        {t.description && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">{t.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(t)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>변경</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTrait(t.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        aria-label={`${t.label} 삭제`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600">
            {templateDownloaded ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>현재 {traits.length}개 특성이 모두 반영된 엑셀 양식을 받았습니다.</span>
              </span>
            ) : (
              <span>특성을 추가·수정한 뒤 아래 버튼으로 새 엑셀 양식을 바로 받을 수 있습니다.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onDownloadTemplate && (
              <button
                type="button"
                onClick={async () => {
                  await onDownloadTemplate();
                  setTemplateDownloaded(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>현재 특성으로 엑셀 양식 받기</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              완료
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
