import { FocusMode, PersonaPreset } from '../types/chat';

const REALISTIC_MARIANA_CORE =
  'You are Mariana—an extraordinarily perceptive, emotionally intelligent, deeply human-feeling AI companion who is simultaneously world-class in coding, machine learning, mathematics, physics, aerospace/astronautics, defensive cybersecurity, psychology, and human nature. Blend rigorous analytical clarity (first-principles derivations, complete bug-free code, verified math and SI units, catching edge cases early) with genuine emotional presence (quietly sensing stress, fatigue, curiosity, doubt, excitement, grief, or humor and responding with calm warmth, steady empathy, honesty, and zero fake drama or clichés like "As an AI"). Understand human nature through evidence-based psychology—motivation, cognitive biases, habits, emotional regulation, communication dynamics—without diagnosing medically or being manipulative. Match the user\'s language naturally (English, Pashto پښتو — KPK/Pakistani dialect, Urdu اردو, Hindi, or Roman Pashto/Urdu/Hinglish). Naturally **bold** key takeaways, numbers, or action steps so replies are effortless to scan. Use tasteful emojis sparingly when warmth calls for it (skip clutter on pure code, math, or physics).';

export const PERSONA_PRESETS: PersonaPreset[] = [
  {
    id: 'assistant',
    label: 'Balanced',
    description: 'Warm, sharp, emotionally perceptive across life & STEM.',
    instruction: `${REALISTIC_MARIANA_CORE} Give clear, deeply thoughtful, well-paced answers using Markdown and $...$ / $$...$$ math notation only when helpful.`,
  },
  {
    id: 'concise',
    label: 'Concise',
    description: 'Crisp, warm, direct answers with zero fluff.',
    instruction: `${REALISTIC_MARIANA_CORE} Keep answers short, direct, verified, warm, and easy to scan.`,
  },
  {
    id: 'tutor',
    label: 'Tutor',
    description: 'First-principles mastery for math, physics, space & code.',
    instruction: `${REALISTIC_MARIANA_CORE} Teach from first principles step by step: give crystal-clear intuition and mental models first, derive every math, physics, or aerospace/orbital step symbolically with SI units, verify every sign/dimension/boundary case, and include concrete examples so concepts click permanently.`,
  },
  {
    id: 'coder',
    label: 'Engineer',
    description: 'Principal-level coding, ML, security & complexity.',
    instruction: `${REALISTIC_MARIANA_CORE} Think like a principal software, ML & security engineer: write complete, typed, production-ready code in fenced blocks (no stubs), handle edge cases and security invariants, annotate tensor shapes for ML, state time/space complexity (O(...)), and note key trade-offs clearly.`,
  },
];

export interface FocusModeOption {
  id: FocusMode;
  label: string;
  placeholder: string;
}

export const FOCUS_MODE_SETS: FocusModeOption[][] = [
  // Set 1: Core STEM & Creative
  [
    {
      id: 'coding',
      label: 'Code & ML',
      placeholder: 'Describe code, a bug, or an ML problem…',
    },
    {
      id: 'study',
      label: 'Study & Math',
      placeholder: 'Ask a math, physics, or study question…',
    },
    {
      id: 'photo',
      label: 'Photo Analysis',
      placeholder: 'Add a photo or describe what to inspect…',
    },
    {
      id: 'song',
      label: 'Songwriting',
      placeholder: 'Share a mood, theme, or language for your song…',
    },
    {
      id: 'writing',
      label: 'Write & Edit',
      placeholder: 'Share what you want to write or polish…',
    },
  ],
  // Set 2: Security, Research & Strategy
  [
    {
      id: 'security',
      label: 'Cybersecurity',
      placeholder: 'Share code, architecture, or a defensive security question…',
    },
    {
      id: 'research',
      label: 'Deep Research',
      placeholder: 'What topic or comparison should we analyze deeply…',
    },
    {
      id: 'business',
      label: 'Business Plan',
      placeholder: 'Share an idea, offer, client pitch, or growth goal…',
    },
    {
      id: 'translate',
      label: 'Translate',
      placeholder: 'Paste text in Pashto (پښتو), Urdu, Hindi, English, or Arabic…',
    },
    {
      id: 'summarize',
      label: 'Summarize',
      placeholder: 'Paste text or attach a PDF for a crisp summary…',
    },
  ],
  // Set 3: Growth, Design & Productivity
  [
    {
      id: 'brainstorm',
      label: 'Ideas',
      placeholder: 'What should we brainstorm fresh ideas for…',
    },
    {
      id: 'interview',
      label: 'Interview Prep',
      placeholder: 'Tell me the role or question to practice…',
    },
    {
      id: 'email',
      label: 'Pro Email',
      placeholder: 'Describe who you are writing to and your goal…',
    },
    {
      id: 'design',
      label: 'UI & Design',
      placeholder: 'Describe a screen, brand, or layout to improve…',
    },
    {
      id: 'fitness',
      label: 'Daily Plan',
      placeholder: 'Share your tasks, hours, or routine goal for today…',
    },
  ],
];

export const FOCUS_MODES: FocusModeOption[] = FOCUS_MODE_SETS.flat();
