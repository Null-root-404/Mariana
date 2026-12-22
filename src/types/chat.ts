export type ThinkingLevel = 'low' | 'medium' | 'high';

export type PersonaId = 'assistant' | 'concise' | 'tutor' | 'coder' | 'custom';

export interface MessageImage {
  mimeType: string;
  data: string; // raw base64 without data URL prefix
  previewUrl: string; // data URL for rendering
  name: string;
  sizeBytes?: number;
}

export interface MessageFile {
  name: string;
  mimeType: string; // 'application/pdf' | 'text/plain' etc.
  sizeBytes?: number;
  data?: string; // base64 for PDFs
  textContent?: string; // extracted text for TXT/MD/CSV/JSON/code files
}

export interface WebSource {
  title: string;
  url: string;
  source?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  image?: MessageImage; // legacy single-image compatibility
  images?: MessageImage[]; // up to 4 photos per message
  files?: MessageFile[]; // up to 3 PDFs / text / code files per message
  thoughtSummary?: string;
  researchStage?: string;
  depthUsed?: ThinkingLevel;
  sources?: WebSource[];
  usedWebSearch?: boolean;
  usedDeepResearch?: boolean;
  isError?: boolean;
}

export type FocusMode =
  | 'coding'
  | 'study'
  | 'photo'
  | 'song'
  | 'writing'
  | 'security'
  | 'research'
  | 'business'
  | 'translate'
  | 'summarize'
  | 'brainstorm'
  | 'interview'
  | 'email'
  | 'design'
  | 'fitness';

export type LiveVoiceId =
  | 'despina'
  | 'sulafat'
  | 'achernar'
  | 'algieba'
  | 'charon'
  | 'achird';

export interface VoiceTranscriptTurn {
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export type PersonalizationTrait =
  | 'warm'
  | 'concise'
  | 'analytical'
  | 'encouraging'
  | 'direct'
  | 'creative';

export interface PersonalizationProfile {
  nickname: string;
  roleOrField: string;
  traits: PersonalizationTrait[];
  notes: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  personaId: PersonaId;
  customInstruction: string;
  thinkingLevel: ThinkingLevel;
  webSearchEnabled?: boolean;
  deepResearchEnabled?: boolean;
  pinned?: boolean;
  focusMode?: FocusMode;
  isVoiceCall?: boolean;
}

export type UiLanguage = 'en' | 'ur' | 'ps';

export type ChatFolderId = 'work' | 'coding' | 'study' | 'business' | 'personal';

export type ProjectColorId = 'slate' | 'sky' | 'emerald' | 'amber' | 'violet' | 'rose';

export interface Project {
  id: string;
  name: string;
  instructions: string;
  color: ProjectColorId;
  createdAt: number;
  updatedAt: number;
}

export type ReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly';

export type ReminderStatus = 'pending' | 'snoozed' | 'done' | 'dismissed';

export interface ReminderItem {
  id: string;
  task: string;
  originalNote?: string;
  dueAt: number;
  repeat: ReminderRepeat;
  status: ReminderStatus;
  createdAt: number;
  sourceChatId?: string;
  lastTriggeredAt?: number;
}

export interface PersonaPreset {
  id: Exclude<PersonaId, 'custom'>;
  label: string;
  description: string;
  instruction: string;
}
