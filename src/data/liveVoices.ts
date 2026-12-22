import { LiveVoiceId } from '../types/chat';

export interface LiveVoiceOption {
  id: LiveVoiceId;
  name: string;
  gender: 'female' | 'male';
  tagline: string;
  description: string;
}

export interface LiveVoiceCategory {
  gender: 'female' | 'male';
  label: string;
  voices: LiveVoiceOption[];
}

export const DEFAULT_LIVE_VOICE: LiveVoiceId = 'despina';

export const LIVE_VOICE_OPTIONS: LiveVoiceOption[] = [
  // Female (3 curated studio-quality voices)
  {
    id: 'despina',
    name: 'Despina',
    gender: 'female',
    tagline: 'Smooth & graceful',
    description: 'Warm, polished, and effortlessly calm.',
  },
  {
    id: 'sulafat',
    name: 'Sulafat',
    gender: 'female',
    tagline: 'Warm & inviting',
    description: 'Gentle, comforting, and natural tone.',
  },
  {
    id: 'achernar',
    name: 'Achernar',
    gender: 'female',
    tagline: 'Soft & soothing',
    description: 'Quiet, airy, and peaceful delivery.',
  },
  // Male (3 curated studio-quality voices)
  {
    id: 'algieba',
    name: 'Algieba',
    gender: 'male',
    tagline: 'Calm & smooth',
    description: 'Relaxed, deep, and refined low pitch.',
  },
  {
    id: 'charon',
    name: 'Charon',
    gender: 'male',
    tagline: 'Deep & steady',
    description: 'Grounded, composed, and crystal clear.',
  },
  {
    id: 'achird',
    name: 'Achird',
    gender: 'male',
    tagline: 'Warm & friendly',
    description: 'Approachable, natural lower-middle tone.',
  },
];

export const LIVE_VOICE_CATEGORIES: LiveVoiceCategory[] = [
  {
    gender: 'female',
    label: 'Female Voices',
    voices: LIVE_VOICE_OPTIONS.filter((v) => v.gender === 'female'),
  },
  {
    gender: 'male',
    label: 'Male Voices',
    voices: LIVE_VOICE_OPTIONS.filter((v) => v.gender === 'male'),
  },
];

const VALID_VOICE_IDS = new Set<LiveVoiceId>(
  LIVE_VOICE_OPTIONS.map((v) => v.id)
);

export function normalizeLiveVoiceId(raw: string | null | undefined): LiveVoiceId {
  if (!raw) return DEFAULT_LIVE_VOICE;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'female') return 'despina';
  if (cleaned === 'male') return 'algieba';
  if (VALID_VOICE_IDS.has(cleaned as LiveVoiceId)) {
    return cleaned as LiveVoiceId;
  }
  return DEFAULT_LIVE_VOICE;
}

export function getLiveVoiceOption(id: LiveVoiceId): LiveVoiceOption {
  return (
    LIVE_VOICE_OPTIONS.find((v) => v.id === id) ?? LIVE_VOICE_OPTIONS[0]
  );
}
