import type { ChatFolderId, FocusMode, PersonaId, ThinkingLevel, UiLanguage } from '../types/chat';

export const UI_LANG_KEY = 'mariana_ui_lang_v1';

export const UI_LANGUAGE_OPTIONS: Array<{
  id: UiLanguage;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}> = [
  { id: 'en', nativeLabel: 'English', dir: 'ltr' },
  { id: 'ur', nativeLabel: 'اردو', dir: 'rtl' },
  { id: 'ps', nativeLabel: 'پښتو', dir: 'rtl' },
];

export const CHAT_FOLDER_IDS: ChatFolderId[] = [
  'work',
  'coding',
  'study',
  'business',
  'personal',
];

export function loadUiLanguage(): UiLanguage {
  try {
    const raw = localStorage.getItem(UI_LANG_KEY);
    if (raw === 'ur' || raw === 'ps' || raw === 'en') return raw;
  } catch {
    // Ignore
  }
  return 'en';
}

export function isRtlUi(lang: UiLanguage): boolean {
  return lang === 'ur' || lang === 'ps';
}

export interface UiStrings {
  dir: 'ltr' | 'rtl';
  // Header & nav
  toggleSidebar: string;
  newChat: string;
  settings: string;
  closeSidebar: string;
  // Home
  greetingNamed: (name: string) => string;
  greetingAnon: string;
  homePrompt: string;
  focusLabels: Record<FocusMode, string>;
  focusPlaceholders: Record<FocusMode, string>;
  // Sidebar
  searchChats: string;
  clearSearch: string;
  noSearchMatches: string;
  emptyChats: string;
  pinned: string;
  today: string;
  yesterday: string;
  earlier: string;
  allFolders: string;
  folders: Record<ChatFolderId, string>;
  moveToFolder: string;
  noFolder: string;
  pin: string;
  unpin: string;
  rename: string;
  delete: string;
  chatCount: (n: number) => string;
  light: string;
  dark: string;
  chatOptions: string;
  // Composer
  askPlaceholder: string;
  askFilesPlaceholder: string;
  askPhotosPlaceholder: string;
  recordingPlaceholder: string;
  transcribingPlaceholder: string;
  transcribingBanner: string;
  listeningShort: string;
  cancel: string;
  done: string;
  uploadPhotos: string;
  camera: string;
  uploadFile: string;
  webSearch: string;
  deepResearch: string;
  deepResearchHint: string;
  off: string;
  responseMode: string;
  modeLabels: Record<ThinkingLevel, string>;
  modeHints: Record<ThinkingLevel, string>;
  quickReactions: string;
  aiDisclaimer: string;
  // Messages
  analysisNotes: string;
  thinking: string;
  thinkingDeeply: string;
  researchingDeeply: string;
  copy: string;
  copied: string;
  read: string;
  loading: string;
  stop: string;
  deeper: string;
  research: string;
  retry: string;
  edit: string;
  saveAndSend: string;
  resumeVoice: string;
  // Code & charts
  preview: string;
  code: string;
  chart: string;
  data: string;
  downloadCsv: string;
  expand: string;
  collapse: string;
  preparingChart: string;
  previewNotice: string;
  // Settings
  interfaceLanguage: string;
  appearance: string;
  defaultResponseMode: string;
  defaultModeDesc: Record<ThinkingLevel, string>;
  autoWebSearch: string;
  autoWebSearchHint: string;
  liveVoice: string;
  personalization: string;
  nicknameLabel: string;
  nicknamePlaceholder: string;
  roleLabel: string;
  rolePlaceholder: string;
  traitsLabel: string;
  notesLabel: string;
  notesPlaceholder: string;
  smartMemory: string;
  scanChats: string;
  scanning: string;
  clearAll: string;
  addFactPlaceholder: string;
  add: string;
  memoryHint: string;
  responsePersona: string;
  personaLabels: Record<PersonaId, string>;
  customInstruction: string;
  exportBackup: string;
  saveMd: string;
  savePdf: string;
  exportAll: string;
  importBtn: string;
  privacySecurity: string;
  keyboardHint: string;
  deleteThisChat: string;
  clearAllChats: string;
  confirmDeleteAll: string;
  deleteAll: string;
  cloudSync: string;
  cloudSyncHint: string;
  continueWithGoogle: string;
  syncNow: string;
  signOut: string;
  synced: string;
  syncing: string;
  issue: string;
  // Live voice
  connecting: string;
  switchingTo: (name: string) => string;
  speaking: string;
  listening: string;
  micMuted: string;
  disconnected: string;
  mute: string;
  unmute: string;
  captions: string;
  voice: string;
  end: string;
  transcript: string;
  autoSaveCallHint: string;
  speakNaturallyHint: string;
  reconnect: string;
  callTranscript: string;
}

const EN: UiStrings = {
  dir: 'ltr',
  toggleSidebar: 'Toggle sidebar',
  newChat: 'New Chat',
  settings: 'Settings',
  closeSidebar: 'Close sidebar',
  greetingNamed: (name) => `Hey ${name}, I'm Mariana`,
  greetingAnon: "Hey, I'm Mariana",
  homePrompt: 'What would you like to work on?',
  focusLabels: {
    coding: 'Code & ML',
    study: 'Study & Math',
    photo: 'Photo Analysis',
    song: 'Songwriting',
    writing: 'Write & Edit',
    security: 'Cybersecurity',
    research: 'Deep Research',
    business: 'Business Plan',
    translate: 'Translate',
    summarize: 'Summarize',
    brainstorm: 'Ideas',
    interview: 'Interview Prep',
    email: 'Pro Email',
    design: 'UI & Design',
    fitness: 'Daily Plan',
  },
  focusPlaceholders: {
    coding: 'Describe code, a bug, or an ML problem…',
    study: 'Ask a math, physics, or study question…',
    photo: 'Add a photo or describe what to inspect…',
    song: 'Share a mood, theme, or language for your song…',
    writing: 'Share what you want to write or polish…',
    security: 'Share code, architecture, or a defensive security question…',
    research: 'What topic or comparison should we analyze deeply…',
    business: 'Share an idea, offer, client pitch, or growth goal…',
    translate: 'Paste text in Pashto (پښتو), Urdu, Hindi, English, or Arabic…',
    summarize: 'Paste text or attach a PDF for a crisp summary…',
    brainstorm: 'What should we brainstorm fresh ideas for…',
    interview: 'Tell me the role or question to practice…',
    email: 'Describe who you are writing to and your goal…',
    design: 'Describe a screen, brand, or layout to improve…',
    fitness: 'Share your tasks, hours, or routine goal for today…',
  },
  searchChats: 'Search chats...',
  clearSearch: 'Clear search',
  noSearchMatches: 'No conversations match your search.',
  emptyChats: 'Your conversations will appear here.',
  pinned: 'Pinned',
  today: 'Today',
  yesterday: 'Yesterday',
  earlier: 'Earlier',
  allFolders: 'All',
  folders: {
    work: 'Work',
    coding: 'Coding',
    study: 'Study',
    business: 'Business',
    personal: 'Personal',
  },
  moveToFolder: 'Folder',
  noFolder: 'None',
  pin: 'Pin',
  unpin: 'Unpin',
  rename: 'Rename',
  delete: 'Delete',
  chatCount: (n) => `${n} ${n === 1 ? 'chat' : 'chats'}`,
  light: 'Light',
  dark: 'Dark',
  chatOptions: 'Chat options',
  askPlaceholder: 'Ask Mariana',
  askFilesPlaceholder: 'Ask about these files…',
  askPhotosPlaceholder: 'Ask about these photos…',
  recordingPlaceholder: 'Speak your full message, then tap Done…',
  transcribingPlaceholder: 'Transcribing voice…',
  transcribingBanner: 'Transcribing your full voice accurately…',
  listeningShort: 'Listening…',
  cancel: 'Cancel',
  done: 'Done',
  uploadPhotos: 'Upload photos',
  camera: 'Camera',
  uploadFile: 'Upload PDF / file',
  webSearch: 'Web search',
  deepResearch: 'Deep Research',
  deepResearchHint: 'Multi-source report & papers',
  off: 'Off',
  responseMode: 'Response mode',
  modeLabels: {
    low: 'Fast',
    medium: 'Balanced',
    high: 'Deep',
  },
  modeHints: {
    low: 'Instant reply · Concise',
    medium: 'Smart & nuanced · Everyday',
    high: 'Deep reasoning & verified STEM',
  },
  quickReactions: 'Quick reactions',
  aiDisclaimer: 'AI can make mistakes.',
  analysisNotes: 'Analysis notes',
  thinking: 'Thinking',
  thinkingDeeply: 'Thinking deeply',
  researchingDeeply: 'Researching deeply',
  copy: 'Copy',
  copied: 'Copied',
  read: 'Read',
  loading: 'Loading',
  stop: 'Stop',
  deeper: 'Deeper',
  research: 'Research',
  retry: 'Retry',
  edit: 'Edit',
  saveAndSend: 'Save & Send',
  resumeVoice: 'Resume voice',
  preview: 'Preview',
  code: 'Code',
  chart: 'Chart',
  data: 'Data',
  downloadCsv: 'CSV',
  expand: 'Expand',
  collapse: 'Compact',
  preparingChart: 'Preparing chart…',
  previewNotice: 'Isolated offline preview',
  interfaceLanguage: 'App language',
  appearance: 'Appearance',
  defaultResponseMode: 'Default response mode',
  defaultModeDesc: {
    low: 'Fast gives instant, concise everyday answers.',
    medium: 'Balanced blends strong reasoning, warmth, and speed.',
    high: 'Deep uses rigorous multi-step verification for STEM, code & life.',
  },
  autoWebSearch: 'Auto web search',
  autoWebSearchHint: 'Turn on live news, web & arXiv research in new chats.',
  liveVoice: 'Live Voice',
  personalization: 'Personalization',
  nicknameLabel: 'What should Mariana call you?',
  nicknamePlaceholder: 'Your name or nickname',
  roleLabel: 'What do you do?',
  rolePlaceholder: 'e.g. CS student, software developer, lyricist',
  traitsLabel: 'How should Mariana respond?',
  notesLabel: 'Anything else Mariana should know?',
  notesPlaceholder: 'e.g. Reply in Roman Urdu, explain math step by step',
  smartMemory: 'Smart Memory',
  scanChats: 'Scan chats',
  scanning: 'Scanning…',
  clearAll: 'Clear all',
  addFactPlaceholder: 'Add a detail (e.g. Prefer Urdu)',
  add: 'Add',
  memoryHint: 'Auto-learns details you share (name, language, goals) across chats.',
  responsePersona: 'Response persona',
  personaLabels: {
    assistant: 'Balanced',
    concise: 'Concise',
    tutor: 'Tutor',
    coder: 'Engineer',
    custom: 'Custom Instructions',
  },
  customInstruction: 'Custom instruction',
  exportBackup: 'Export & Backup',
  saveMd: 'Save .md',
  savePdf: 'Save PDF',
  exportAll: 'Export All',
  importBtn: 'Import',
  privacySecurity: 'Privacy & Security',
  keyboardHint: 'Enter sends · Shift+Enter newline · Ctrl+Enter saves edits',
  deleteThisChat: 'Delete This Chat',
  clearAllChats: 'Clear All Conversations',
  confirmDeleteAll: 'Delete all saved conversations?',
  deleteAll: 'Delete All',
  cloudSync: 'Cloud Sync',
  cloudSyncHint: 'Sign in with Google to keep your chats, memory, and settings synced across devices.',
  continueWithGoogle: 'Continue with Google',
  syncNow: 'Sync now',
  signOut: 'Sign out',
  synced: 'Synced',
  syncing: 'Syncing…',
  issue: 'Issue',
  connecting: 'Connecting…',
  switchingTo: (name) => `Switching to ${name}…`,
  speaking: 'Speaking',
  listening: 'Listening',
  micMuted: 'Microphone muted',
  disconnected: 'Disconnected',
  mute: 'Mute',
  unmute: 'Unmute',
  captions: 'Captions',
  voice: 'Voice',
  end: 'End',
  transcript: 'Transcript',
  autoSaveCallHint: 'Conversation saves automatically when you end',
  speakNaturallyHint: 'Speak naturally in English, Pashto, or Urdu',
  reconnect: 'Reconnect',
  callTranscript: 'Call transcript',
};

const UR: UiStrings = {
  dir: 'rtl',
  toggleSidebar: 'سائیڈ بار کھولیں یا بند کریں',
  newChat: 'نئی چیٹ',
  settings: 'سیٹنگز',
  closeSidebar: 'سائیڈ بار بند کریں',
  greetingNamed: (name) => `السلام علیکم ${name}، میں ماریانہ ہوں`,
  greetingAnon: 'السلام علیکم، میں ماریانہ ہوں',
  homePrompt: 'آج ہم کس چیز پر کام کریں؟',
  focusLabels: {
    coding: 'کوڈنگ و ایم ایل',
    study: 'پڑھائی اور ریاضی',
    photo: 'تصویر کا تجزیہ',
    song: 'نغمہ نگاری',
    writing: 'لکھائی اور تدوین',
    security: 'سائبر سکیورٹی',
    research: 'گہری تحقیق',
    business: 'کاروباری منصوبہ',
    translate: 'ترجمہ',
    summarize: 'خلاصہ',
    brainstorm: 'نئے خیالات',
    interview: 'انٹرویو کی تیاری',
    email: 'پیشہ ورانہ ای میل',
    design: 'ڈیزائن و یو آئی',
    fitness: 'یومیہ منصوبہ',
  },
  focusPlaceholders: {
    coding: 'کوڈ، بگ یا مشین لرنینگ کا سوال لکھیں…',
    study: 'ریاضی، فزکس یا پڑھائی کا سوال پوچھیں…',
    photo: 'تصویر لگائیں یا بتائیں کہ کیا دیکھنا ہے…',
    song: 'گانے یا نظم کا موڈ، موضوع یا زبان بتائیں…',
    writing: 'کیا لکھنا یا بہتر بنانا چاہتے ہیں؟',
    security: 'کوڈ یا دفاعی سکیورٹی کا سوال لکھیں…',
    research: 'کس موضوع کا تفصیلی موازنہ یا تحقیق کرنی ہے؟',
    business: 'کاروباری خیال، قیمت یا منصوبہ بتائیں…',
    translate: 'پشتو، اردو، ہندی، انگریزی یا عربی متن لکھیں…',
    summarize: 'متن پیسٹ کریں یا پی ڈی ایف فائل لگائیں…',
    brainstorm: 'کس چیز کے لیے نئے آئیڈیاز چاہیے؟',
    interview: 'کردار یا سوال بتائیں جس کی مشق کرنی ہے…',
    email: 'کس کو اور کس مقصد سے ای میل لکھنی ہے؟',
    design: 'کس اسکرین یا ڈیزائن کو بہتر بنانا ہے؟',
    fitness: 'آج کے کام، وقت یا روٹین کا ہدف لکھیں…',
  },
  searchChats: 'چیٹس تلاش کریں…',
  clearSearch: 'تلاش صاف کریں',
  noSearchMatches: 'تلاش کے مطابق کوئی چیٹ نہیں ملی۔',
  emptyChats: 'آپ کی چیٹس یہاں نظر آئیں گی۔',
  pinned: 'پن شدہ',
  today: 'آج',
  yesterday: 'کل',
  earlier: 'پہلے',
  allFolders: 'سب',
  folders: {
    work: 'کام',
    coding: 'کوڈنگ',
    study: 'پڑھائی',
    business: 'کاروبار',
    personal: 'ذاتی',
  },
  moveToFolder: 'فولڈر',
  noFolder: 'کوئی نہیں',
  pin: 'پن کریں',
  unpin: 'پن ہٹائیں',
  rename: 'نام بدلیں',
  delete: 'حذف کریں',
  chatCount: (n) => `${n} چیٹس`,
  light: 'روشن',
  dark: 'تاریک',
  chatOptions: 'چیٹ کے اختیارات',
  askPlaceholder: 'ماریانہ سے پوچھیں',
  askFilesPlaceholder: 'ان فائلوں کے بارے میں پوچھیں…',
  askPhotosPlaceholder: 'ان تصاویر کے بارے میں پوچھیں…',
  recordingPlaceholder: 'مکمل بات بولیں، پھر مکمل پر ٹیپ کریں…',
  transcribingPlaceholder: 'آواز لکھی جا رہی ہے…',
  transcribingBanner: 'آپ کی آواز درست طریقے سے لکھی جا رہی ہے…',
  listeningShort: 'سن رہی ہوں…',
  cancel: 'منسوخ',
  done: 'مکمل',
  uploadPhotos: 'تصاویر لگائیں',
  camera: 'کیمرہ',
  uploadFile: 'پی ڈی ایف / فائل لگائیں',
  webSearch: 'لائیو ویب سرچ',
  deepResearch: 'گہری تحقیق',
  deepResearchHint: 'کئی ذرائع اور تحقیقی رپورٹ',
  off: 'بند',
  responseMode: 'جواب کا انداز',
  modeLabels: {
    low: 'تیز',
    medium: 'متوازن',
    high: 'گہرا',
  },
  modeHints: {
    low: 'فوری اور مختصر جواب',
    medium: 'ذہین اور متوازن روزمرہ انداز',
    high: 'گہری سوچ اور تصدیق شدہ سائنس و کوڈ',
  },
  quickReactions: 'فوری اشارے',
  aiDisclaimer: 'اے آئی سے غلطی ہو سکتی ہے۔',
  analysisNotes: 'تحقیقی نوٹس',
  thinking: 'سوچ رہی ہوں',
  thinkingDeeply: 'گہرائی سے سوچ رہی ہوں',
  researchingDeeply: 'تفصیلی تحقیق جاری ہے',
  copy: 'کاپی',
  copied: 'کاپی ہو گیا',
  read: 'سنیں',
  loading: 'تیار ہو رہا ہے',
  stop: 'روکیں',
  deeper: 'مزید گہرا',
  research: 'تحقیق',
  retry: 'دوبارہ کوشش',
  edit: 'ترمیم',
  saveAndSend: 'محفوظ کر کے بھیجیں',
  resumeVoice: 'آواز جاری رکھیں',
  preview: 'پریویو',
  code: 'کوڈ',
  chart: 'چارٹ',
  data: 'ڈیٹا',
  downloadCsv: 'CSV',
  expand: 'بڑا کریں',
  collapse: 'چھوٹا کریں',
  preparingChart: 'چارٹ تیار ہو رہا ہے…',
  previewNotice: 'محفوظ آف لائن پریویو',
  interfaceLanguage: 'ایپ کی زبان',
  appearance: 'ظاہری انداز',
  defaultResponseMode: 'پہلے سے طے شدہ انداز',
  defaultModeDesc: {
    low: 'تیز موڈ فوری اور مختصر روزمرہ جواب دیتا ہے۔',
    medium: 'متوازن موڈ سمجھ بوجھ، نرمی اور رفتار کا امتزاج ہے۔',
    high: 'گہرا موڈ ریاضی، کوڈ اور پیچیدہ سوالوں کی باریک جانچ کرتا ہے۔',
  },
  autoWebSearch: 'خودکار ویب سرچ',
  autoWebSearchHint: 'نئی چیٹ میں تازہ خبریں اور ویب سرچ خود آن رکھیں۔',
  liveVoice: 'لائیو آواز',
  personalization: 'ذاتی پسند',
  nicknameLabel: 'ماریانہ آپ کو کس نام سے پکارے؟',
  nicknamePlaceholder: 'آپ کا نام یا عرفیت',
  roleLabel: 'آپ کیا کرتے ہیں؟',
  rolePlaceholder: 'مثلاً طالب علم، ڈویلپر، کاروباری',
  traitsLabel: 'ماریانہ کس انداز میں جواب دے؟',
  notesLabel: 'کچھ اور جو ماریانہ کو معلوم ہونا چاہیے؟',
  notesPlaceholder: 'مثلاً اردو میں جواب دیں، حساب قدم بہ قدم سمجھائیں',
  smartMemory: 'اسمارٹ میموری',
  scanChats: 'چیٹس اسکین کریں',
  scanning: 'اسکین ہو رہا ہے…',
  clearAll: 'سب صاف کریں',
  addFactPlaceholder: 'کوئی بات شامل کریں (مثلاً اردو پسند)',
  add: 'شامل کریں',
  memoryHint: 'آپ کی بتائی ہوئی اہم باتیں (نام، زبان، شہر، اہداف) خود یاد رکھتی ہے۔',
  responsePersona: 'جوابی شخصیت',
  personaLabels: {
    assistant: 'متوازن',
    concise: 'مختصر',
    tutor: 'استاد',
    coder: 'انجینئر',
    custom: 'اپنی ہدایات',
  },
  customInstruction: 'اپنی خاص ہدایت',
  exportBackup: 'ایکسپورٹ اور بیک اپ',
  saveMd: '.md محفوظ کریں',
  savePdf: 'PDF محفوظ کریں',
  exportAll: 'سب ایکسپورٹ کریں',
  importBtn: 'امپورٹ',
  privacySecurity: 'رازداری اور سکیورٹی',
  keyboardHint: 'Enter بھیجنے کے لیے · Shift+Enter نئی سطر · Ctrl+Enter محفوظ ترمیم',
  deleteThisChat: 'یہ چیٹ حذف کریں',
  clearAllChats: 'تمام چیٹس صاف کریں',
  confirmDeleteAll: 'کیا واقعی تمام محفوظ چیٹس حذف کر دیں؟',
  deleteAll: 'سب حذف کریں',
  cloudSync: 'کلاؤڈ سنک',
  cloudSyncHint: 'گوگل سے سائن اِن کریں تاکہ چیٹس، میموری اور سیٹنگز ہر ڈیوائس پر محفوظ رہیں۔',
  continueWithGoogle: 'گوگل کے ساتھ جاری رکھیں',
  syncNow: 'اب سنک کریں',
  signOut: 'سائن آؤٹ',
  synced: 'سنک ہو گیا',
  syncing: 'سنک ہو رہا ہے…',
  issue: 'مسئلہ',
  connecting: 'کنیکٹ ہو رہا ہے…',
  switchingTo: (name) => `${name} کی آواز پر جا رہی ہوں…`,
  speaking: 'بول رہی ہوں',
  listening: 'سن رہی ہوں',
  micMuted: 'مائیک بند ہے',
  disconnected: 'کنکشن ٹوٹ گیا',
  mute: 'مائیک بند',
  unmute: 'مائیک آن',
  captions: 'لکھائی',
  voice: 'آواز',
  end: 'ختم',
  transcript: 'مکالمہ',
  autoSaveCallHint: 'کال ختم کرنے پر گفتگو خود محفوظ ہو جاتی ہے',
  speakNaturallyHint: 'پشتو، اردو یا انگریزی میں آرام سے بولیں',
  reconnect: 'دوبارہ کنیکٹ کریں',
  callTranscript: 'کال کا مکمل ریکارڈ',
};

const PS: UiStrings = {
  dir: 'rtl',
  toggleSidebar: 'سایډبار پرانیزئ یا وتړئ',
  newChat: 'نوی چیټ',
  settings: 'تنظیمات',
  closeSidebar: 'سایډبار وتړئ',
  greetingNamed: (name) => `سلام ${name}، زه ماریانه یم`,
  greetingAnon: 'سلام، زه ماریانه یم',
  homePrompt: 'نن پر څه کار وکړو؟',
  focusLabels: {
    coding: 'کوډنګ او ایم ایل',
    study: 'زده کړه او ریاضي',
    photo: 'انځور څېړنه',
    song: 'سندرې لیکل',
    writing: 'لیکل او سمون',
    security: 'سایبر امنیت',
    research: 'ژوره څېړنه',
    business: 'کاروباري پلان',
    translate: 'ژباړه',
    summarize: 'لنډیز',
    brainstorm: 'نوي فکرونه',
    interview: 'مرکې چمتووالی',
    email: 'مسلکي ایمیل',
    design: 'ډیزاین او یو آی',
    fitness: 'ورځنی پلان',
  },
  focusPlaceholders: {
    coding: 'د کوډ، تېروتنې یا ماشین زده کړې پوښتنه ولیکئ…',
    study: 'د ریاضي، فزیک یا زده کړې پوښتنه وکړئ…',
    photo: 'انځور اضافه کړئ یا ووایئ څه وګورم…',
    song: 'د سندرې یا شعر موډ، موضوع یا ژبه ولیکئ…',
    writing: 'څه غواړئ ولیکئ یا سم کړئ؟',
    security: 'کوډ یا دفاعي امنیتي پوښتنه ولیکئ…',
    research: 'د کوم موضوع ژوره څېړنه وکړو؟',
    business: 'خپل کاروباري خیال یا هدف ولیکئ…',
    translate: 'پښتو، اردو، انګلیسي یا عربي متن ولیکئ…',
    summarize: 'متن ولیکئ یا پی ډی ایف فایل اضافه کړئ…',
    brainstorm: 'د څه لپاره نوي نظرونه غواړئ؟',
    interview: 'د کومې دندې یا پوښتنې تمرین کوئ؟',
    email: 'چا ته او د څه لپاره ایمیل لیکئ؟',
    design: 'کوم سکرین یا ډیزاین ښه کول غواړئ؟',
    fitness: 'د نن ورځې کارونه یا هدفونه ولیکئ…',
  },
  searchChats: 'چیټونه وپلټئ…',
  clearSearch: 'پلټنه پاکه کړئ',
  noSearchMatches: 'ستاسو له پلټنې سره کوم چیټ ونه موندل شو.',
  emptyChats: 'ستاسو خبرې اترې به دلته ښکاره شي.',
  pinned: 'پین شوي',
  today: 'نن',
  yesterday: 'پرون',
  earlier: 'پخوا',
  allFolders: 'ټول',
  folders: {
    work: 'کار',
    coding: 'کوډنګ',
    study: 'زده کړه',
    business: 'کاروبار',
    personal: 'شخصي',
  },
  moveToFolder: 'فولډر',
  noFolder: 'هېڅ',
  pin: 'پین کړئ',
  unpin: 'پین لرې کړئ',
  rename: 'نوم بدل کړئ',
  delete: 'پاک کړئ',
  chatCount: (n) => `${n} چیټونه`,
  light: 'روښانه',
  dark: 'تیاره',
  chatOptions: 'د چیټ اختیارونه',
  askPlaceholder: 'له ماریانه وپوښتئ',
  askFilesPlaceholder: 'د دې فایلونو په اړه وپوښتئ…',
  askPhotosPlaceholder: 'د دې انځورونو په اړه وپوښتئ…',
  recordingPlaceholder: 'خپله خبره وکړئ، بیا بشپړ ووهئ…',
  transcribingPlaceholder: 'غږ لیکل کېږي…',
  transcribingBanner: 'ستاسو غږ په سم ډول لیکل کېږي…',
  listeningShort: 'اورم…',
  cancel: 'لغوه',
  done: 'بشپړ',
  uploadPhotos: 'انځورونه اضافه کړئ',
  camera: 'کمره',
  uploadFile: 'پی ډی ایف / فایل',
  webSearch: 'ژوندۍ پلټنه',
  deepResearch: 'ژوره څېړنه',
  deepResearchHint: 'ګڼې سرچینې او مفصل راپور',
  off: 'بند',
  responseMode: 'د ځواب طریقه',
  modeLabels: {
    low: 'تېز',
    medium: 'متوازن',
    high: 'ژور',
  },
  modeHints: {
    low: 'سمدستي او لنډ ځواب',
    medium: 'هوښیار او متوازن انداز',
    high: 'ژور فکر او تصدیق شوی حساب',
  },
  quickReactions: 'چټک غبرګونونه',
  aiDisclaimer: 'اے آی تېروتنه کولای شي.',
  analysisNotes: 'د څېړنې یادښتونه',
  thinking: 'فکر کوم',
  thinkingDeeply: 'په ژوره توګه فکر کوم',
  researchingDeeply: 'ژوره څېړنه روانه ده',
  copy: 'کاپي',
  copied: 'کاپي شو',
  read: 'واورئ',
  loading: 'چمتو کېږي',
  stop: 'ودروئ',
  deeper: 'نور ژور',
  research: 'څېړنه',
  retry: 'بیا هڅه',
  edit: 'سمون',
  saveAndSend: 'خوندي او ولېږئ',
  resumeVoice: 'غږ روان وساتئ',
  preview: 'کتنه',
  code: 'کوډ',
  chart: 'چارټ',
  data: 'ډېټا',
  downloadCsv: 'CSV',
  expand: 'غټ کړئ',
  collapse: 'کوچنی',
  preparingChart: 'چارټ چمتو کېږي…',
  previewNotice: 'خوندي آفلاین کتنه',
  interfaceLanguage: 'د اپ ژبه',
  appearance: 'بڼه',
  defaultResponseMode: 'د ځواب اصلي طریقه',
  defaultModeDesc: {
    low: 'تېز حالت سمدستي او لنډ ځواب ورکوي.',
    medium: 'متوازن حالت هوښیارتیا، نرمي او تېزي یوځای کوي.',
    high: 'ژور حالت د سختو پوښتنو دقیق تحلیل کوي.',
  },
  autoWebSearch: 'پخپله ویب پلټنه',
  autoWebSearchHint: 'په نوي چیټ کې ژوندۍ خبرونه او پلټنه پخپله چالان وساتئ.',
  liveVoice: 'ژوندی غږ',
  personalization: 'شخصي خوښه',
  nicknameLabel: 'ماریانه تاسو ته په کوم نوم غږ وکړي؟',
  nicknamePlaceholder: 'ستاسو نوم یا لنډ نوم',
  roleLabel: 'تاسو څه کار کوئ؟',
  rolePlaceholder: 'لکه زده کوونکی، پروګرامر، سوداګر',
  traitsLabel: 'ماریانه څنګه ځواب درکړي؟',
  notesLabel: 'بله کومه خبره چې ماریانه یې باید پوه شي؟',
  notesPlaceholder: 'لکه په پښتو کې ځواب راکړئ، ریاضي ګام په ګام تشریح کړئ',
  smartMemory: 'هوښیار حافظه',
  scanChats: 'چیټونه وګورئ',
  scanning: 'ګوري…',
  clearAll: 'ټول پاک کړئ',
  addFactPlaceholder: 'یو معلومات زیات کړئ (لکه پښتو خوښوم)',
  add: 'زیات کړئ',
  memoryHint: 'ستاسو مهمې خبرې (نوم، ژبه، ښار، موخې) پخپله یاد ساتي.',
  responsePersona: 'د ځواب شخصیت',
  personaLabels: {
    assistant: 'متوازن',
    concise: 'لنډ',
    tutor: 'ښوونکی',
    coder: 'انجینر',
    custom: 'خپلې لارښوونې',
  },
  customInstruction: 'ځانګړې لارښوونه',
  exportBackup: 'بیک اپ او خوندي کول',
  saveMd: '.md خوندي',
  savePdf: 'PDF خوندي',
  exportAll: 'ټول صادرول',
  importBtn: 'راوړل',
  privacySecurity: 'محرمیت او امنیت',
  keyboardHint: 'Enter لېږل · Shift+Enter نوې کرښه · Ctrl+Enter سمون خوندي کول',
  deleteThisChat: 'دا چیټ پاک کړئ',
  clearAllChats: 'ټول چیټونه پاک کړئ',
  confirmDeleteAll: 'آیا ټول خوندي شوي چیټونه پاک کړئ؟',
  deleteAll: 'ټول پاکول',
  cloudSync: 'کلاوډ همغږي',
  cloudSyncHint: 'له ګوګل سره ننوځئ چې چیټونه، حافظه او تنظیمات په هره وسیله خوندي پاتې شي.',
  continueWithGoogle: 'له ګوګل سره دوام ورکړئ',
  syncNow: 'اوس همغږي کړئ',
  signOut: 'وتل',
  synced: 'همغږی شو',
  syncing: 'همغږي کېږي…',
  issue: 'ستونزه',
  connecting: 'نښلي…',
  switchingTo: (name) => `د ${name} غږ ته اوړم…`,
  speaking: 'خبرې کوم',
  listening: 'اورم',
  micMuted: 'مایک بند دی',
  disconnected: 'اړیکه پرې شوه',
  mute: 'مایک بند',
  unmute: 'مایک خلاص',
  captions: 'لیکنه',
  voice: 'غږ',
  end: 'ختم',
  transcript: 'متن',
  autoSaveCallHint: 'د اړیکې پای کې خبرې پخپله خوندي کېږي',
  speakNaturallyHint: 'په پښتو، اردو یا انګلیسي په آرامۍ وغږېږئ',
  reconnect: 'بیا ونښلوئ',
  callTranscript: 'د اړیکې بشپړ متن',
};

const DICTIONARIES: Record<UiLanguage, UiStrings> = {
  en: EN,
  ur: UR,
  ps: PS,
};

export function getUiText(lang: UiLanguage): UiStrings {
  return DICTIONARIES[lang] ?? EN;
}
