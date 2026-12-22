import React from 'react';

export type MoodId =
  | 'warm'
  | 'happy'
  | 'calm'
  | 'thinking'
  | 'proud'
  | 'empathetic'
  | 'curious'
  | 'playful';

const MOOD_META: Record<
  MoodId,
  { emoji: string; label: string; bg: string; text: string }
> = {
  warm: {
    emoji: '😊',
    label: 'Warm',
    bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/60',
    text: 'text-amber-700 dark:text-amber-300',
  },
  happy: {
    emoji: '😄',
    label: 'Happy',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/70 dark:border-emerald-800/60',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  calm: {
    emoji: '😌',
    label: 'Calm',
    bg: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200/70 dark:border-sky-800/60',
    text: 'text-sky-700 dark:text-sky-300',
  },
  thinking: {
    emoji: '🤔',
    label: 'Thinking',
    bg: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200/70 dark:border-indigo-800/60',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
  proud: {
    emoji: '🎉',
    label: 'Proud',
    bg: 'bg-violet-50 dark:bg-violet-950/40 border-violet-200/70 dark:border-violet-800/60',
    text: 'text-violet-700 dark:text-violet-300',
  },
  empathetic: {
    emoji: '🫂',
    label: 'Here for you',
    bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200/70 dark:border-rose-800/60',
    text: 'text-rose-700 dark:text-rose-300',
  },
  curious: {
    emoji: '✨',
    label: 'Curious',
    bg: 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200/70 dark:border-cyan-800/60',
    text: 'text-cyan-700 dark:text-cyan-300',
  },
  playful: {
    emoji: '😉',
    label: 'Playful',
    bg: 'bg-orange-50 dark:bg-orange-950/40 border-orange-200/70 dark:border-orange-800/60',
    text: 'text-orange-700 dark:text-orange-300',
  },
};

export const VALID_MOODS = new Set<MoodId>(Object.keys(MOOD_META) as MoodId[]);

export const STICKER_PRESETS: Array<{ id: MoodId; emoji: string; label: string; prompt: string }> = [
  { id: 'happy', emoji: '😄', label: 'Happy', prompt: 'Feeling great right now! 😄' },
  { id: 'warm', emoji: '🙏', label: 'Thanks', prompt: 'Thank you, really appreciate it! 🙏' },
  { id: 'thinking', emoji: '🤔', label: 'Thinking', prompt: 'I am thinking about something… 🤔' },
  { id: 'empathetic', emoji: '😮‍💨', label: 'Stressed', prompt: 'Feeling a bit stressed today 😮‍💨' },
  { id: 'proud', emoji: '🎉', label: 'Celebrate', prompt: 'Good news! Something went well today 🎉' },
  { id: 'playful', emoji: '😂', label: 'Laugh', prompt: 'Haha that made me laugh 😂' },
];

export function stripMoodMarker(
  text: string,
  hidePendingPrefix = false
): { cleanText: string; mood?: MoodId } {
  const match = text.match(/^\s*\[\[mood:([a-z]+)\]\]\s*/i);
  if (match) {
    const raw = match[1].toLowerCase() as MoodId;
    const cleanText = text.slice(match[0].length);
    return {
      cleanText,
      mood: VALID_MOODS.has(raw) ? raw : undefined,
    };
  }
  if (hidePendingPrefix) {
    const trimmedStart = text.trimStart();
    if (
      trimmedStart === '[' ||
      (trimmedStart.startsWith('[[') &&
        trimmedStart.length < 24 &&
        !trimmedStart.includes(']]'))
    ) {
      return { cleanText: '' };
    }
  }
  return { cleanText: text };
}

interface MoodStickerProps {
  mood: MoodId;
}

export const MoodSticker: React.FC<MoodStickerProps> = ({ mood }) => {
  const meta = MOOD_META[mood];
  if (!meta) return null;
  return (
    <span
      title={meta.label}
      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-xs font-medium select-none ${meta.bg} ${meta.text}`}
    >
      <span className="text-sm leading-none" aria-hidden="true">
        {meta.emoji}
      </span>
      <span>{meta.label}</span>
    </span>
  );
};
