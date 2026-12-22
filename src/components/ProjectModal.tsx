import React, { useEffect, useState } from 'react';
import { FolderPlus, Trash2, X } from 'lucide-react';
import type { Project, ProjectColorId, UiLanguage } from '../types/chat';
import { PROJECT_COLOR_OPTIONS } from '../utils/projectUtils';

interface ProjectModalProps {
  open: boolean;
  editing: Project | null;
  uiLang: UiLanguage;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    instructions: string;
    color: ProjectColorId;
  }) => void;
  onDelete?: (id: string) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  editing,
  uiLang,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [color, setColor] = useState<ProjectColorId>('sky');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setInstructions(editing.instructions);
      setColor(editing.color);
    } else {
      setName('');
      setInstructions('');
      setColor('sky');
    }
  }, [editing, open]);

  if (!open) return null;

  const isRtl = uiLang === 'ur' || uiLang === 'ps';
  const labels =
    uiLang === 'ur'
      ? {
          createTitle: 'نیا پروجیکٹ بنائیں',
          editTitle: 'پروجیکٹ میں ترمیم',
          nameLabel: 'پروجیکٹ کا نام',
          namePh: 'مثلاً میری دکان، تھیسس، یا نئی ایپ',
          instLabel: 'پروجیکٹ کی خاص ہدایات (اختیاری)',
          instPh: 'مثلاً اس پروجیکٹ میں ہمیشہ مختصر اردو میں جواب دو اور حساب پاکستان روپے میں رکھو…',
          colorLabel: 'رنگ',
          save: 'محفوظ کریں',
          cancel: 'منسوخ',
          del: 'پروجیکٹ حذف کریں',
          hint: 'اس پروجیکٹ کی تمام چیٹس پر یہ ہدایات خود لاگو ہوں گی۔',
        }
      : uiLang === 'ps'
      ? {
          createTitle: 'نوې پروژه جوړه کړئ',
          editTitle: 'پروژه سمه کړئ',
          nameLabel: 'د پروژې نوم',
          namePh: 'لکه زما کاروبار، زده کړه یا اپ',
          instLabel: 'د پروژې ځانګړې لارښوونې (اختیاري)',
          instPh: 'د مثال په توګه: په دې پروژه کې تل لنډ پښتو ځواب راکړه…',
          colorLabel: 'رنګ',
          save: 'خوندي کړئ',
          cancel: 'لغوه',
          del: 'پروژه پاکه کړئ',
          hint: 'د دې پروژې په ټولو چیټونو به دا لارښوونې پخپله عملي شي.',
        }
      : {
          createTitle: 'New Project',
          editTitle: 'Edit Project',
          nameLabel: 'Project name',
          namePh: 'e.g. My Shop, BSCS Thesis, App Launch',
          instLabel: 'Project instructions (optional)',
          instPh: 'e.g. Always reply concisely with practical action steps and track budgets in PKR…',
          colorLabel: 'Color',
          save: 'Save Project',
          cancel: 'Cancel',
          del: 'Delete project',
          hint: 'These instructions apply automatically to every chat inside this project.',
        };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onSave({
      id: editing?.id,
      name: cleaned.slice(0, 60),
      instructions: instructions.trim().slice(0, 2000),
      color,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs"
      />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        dir={isRtl ? 'rtl' : 'ltr'}
        aria-label={editing ? labels.editTitle : labels.createTitle}
        className="relative z-10 w-full max-w-sm rounded-2xl bg-white dark:bg-[#11161f] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            {editing ? labels.editTitle : labels.createTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.cancel}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
            {labels.nameLabel}
          </label>
          <input
            autoFocus
            type="text"
            dir="auto"
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 60))}
            placeholder={labels.namePh}
            className="w-full h-9 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
            {labels.instLabel}
          </label>
          <textarea
            rows={3}
            dir="auto"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value.slice(0, 2000))}
            placeholder={labels.instPh}
            className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35 resize-none"
          />
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500 leading-snug">
            {labels.hint}
          </p>
        </div>

        <div>
          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            {labels.colorLabel}
          </span>
          <div className="flex items-center gap-2">
            {PROJECT_COLOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-label={opt.label}
                aria-pressed={color === opt.id}
                onClick={() => setColor(opt.id)}
                className={`h-7 w-7 rounded-full flex items-center justify-center border-2 cursor-pointer transition-transform ${
                  color === opt.id
                    ? 'border-slate-900 dark:border-white scale-110'
                    : 'border-transparent'
                }`}
              >
                <span className={`h-4.5 w-4.5 rounded-full ${opt.dotClass}`} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {editing && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(editing.id);
                onClose();
              }}
              className="h-9 px-3 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {labels.del}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {labels.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              {labels.save}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
