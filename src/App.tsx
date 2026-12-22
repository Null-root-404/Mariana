import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  AudioLines,
  Bell,
  Briefcase,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  FileSearch,
  FileText,
  GraduationCap,
  Languages,
  Layers,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquareQuote,
  Music2,
  Palette,
  PanelLeft,
  Pencil,
  PenLine,
  RotateCw,
  ScanEye,
  Search,
  Settings,
  ShieldCheck,
  SquarePen,
  Telescope,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChatSidebar } from './components/ChatSidebar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ComposerBar } from './components/ComposerBar';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { MarkdownMessage } from './components/MarkdownMessage';
import { stripMoodMarker } from './components/MoodSticker';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PhotoLightbox } from './components/PhotoLightbox';
import { ProjectModal } from './components/ProjectModal';
import { ReminderCallModal } from './components/ReminderCallModal';
import { RemindersModal } from './components/RemindersModal';
import { SourcesControl } from './components/SourcesControl';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import {
  computeConversationHash,
  computeSettingsHash,
  deleteAllCloudConversations,
  deleteCloudConversation,
  fetchCloudSnapshot,
  isValidDocId,
  mergeConversations,
  signInWithGoogle,
  signOutUser,
  upsertCloudConversation,
  upsertCloudSettings,
} from './services/cloudSync';
import { SettingsDrawer, type CloudSyncState } from './components/SettingsDrawer';
import { getLiveVoiceOption, normalizeLiveVoiceId } from './data/liveVoices';
import { FOCUS_MODE_SETS, PERSONA_PRESETS } from './data/presets';
import {
  ChatFolderId,
  ChatMessage,
  Conversation,
  FocusMode,
  LiveVoiceId,
  MessageFile,
  MessageImage,
  PersonaId,
  PersonalizationProfile,
  Project,
  ProjectColorId,
  ReminderItem,
  ReminderRepeat,
  ThinkingLevel,
  UiLanguage,
  VoiceTranscriptTurn,
  WebSource,
} from './types/chat';
import { formatFileSize, markdownToSpeechText } from './utils/fileUtils';
import {
  CHAT_FOLDER_IDS,
  getUiText,
  loadUiLanguage,
  UI_LANG_KEY,
} from './utils/i18n';
import { buildOfflineReply } from './utils/offlineAssistant';
import {
  createProjectId,
  getProjectDotClass,
  loadChatProjectMap,
  loadProjects,
  saveChatProjectMap,
  saveProjects,
} from './utils/projectUtils';
import {
  buildInstantReminderChatReply,
  computeNextRepeatTime,
  createReminderItem,
  extractReminderBlocks,
  formatReminderTime,
  loadReminderPrefs,
  loadReminders,
  parseReminderFromMessage,
  prewarmReminderCall,
  ReminderPrefs,
  saveReminderPrefs,
  saveReminders,
  unlockReminderAudio,
} from './utils/reminderUtils';
import {
  buildCrossChatContext,
  buildMemoryScanDigest,
  EMPTY_PERSONALIZATION,
  extractMemoryFromConversations,
  extractSmartMemoryFromMessage,
  formatPersonalizationContext,
  isSafeMemoryFact,
  loadMemoryFacts,
  loadPersonalization,
  mergeUniqueFacts,
  serializeMemoryFacts,
  shouldRunDeepMemoryExtract,
} from './utils/memoryUtils';

const STORAGE_KEY = 'meridian_chat_conversations_v1';
const THEME_KEY = 'meridian_chat_theme_v1';
const MEMORY_KEY = 'mariana_memory_v1';
const PERSONALIZATION_KEY = 'mariana_personalization_v1';
const LIVE_VOICE_KEY = 'mariana_live_voice_v1';
const FOCUS_SET_KEY = 'mariana_focus_set_v1';
const DEFAULT_THINKING_KEY = 'mariana_default_thinking_v1';
const DEFAULT_WEBSEARCH_KEY = 'mariana_default_websearch_v1';
const FOLDERS_KEY = 'mariana_chat_folders_v1';
const VALID_FOLDER_IDS = new Set<string>(CHAT_FOLDER_IDS);

function loadFolderMap(): Record<string, ChatFolderId> {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, ChatFolderId> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string' && VALID_FOLDER_IDS.has(v)) {
        clean[k] = v as ChatFolderId;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function loadDefaultThinking(): ThinkingLevel {
  try {
    const raw = localStorage.getItem(DEFAULT_THINKING_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  } catch {
    // Ignore
  }
  return 'medium';
}

function loadDefaultWebSearch(): boolean {
  try {
    return localStorage.getItem(DEFAULT_WEBSEARCH_KEY) === 'true';
  } catch {
    return false;
  }
}

function createId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function getMessageImages(msg: ChatMessage): MessageImage[] {
  if (Array.isArray(msg.images) && msg.images.length > 0) return msg.images;
  if (msg.image) return [msg.image];
  return [];
}

function deriveTitle(text: string, photoCount: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return photoCount > 1
      ? `Photos (${photoCount})`
      : photoCount === 1
      ? 'Photo analysis'
      : 'New chat';
  }
  return cleaned.length > 44 ? `${cleaned.slice(0, 44).trim()}…` : cleaned;
}

function createEmptyConversation(
  personaId: PersonaId = 'assistant',
  customInstruction = '',
  thinkingLevel: ThinkingLevel = 'medium',
  webSearchEnabled = false
): Conversation {
  const now = Date.now();
  return {
    id: createId(),
    title: 'New chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
    personaId,
    customInstruction,
    thinkingLevel,
    webSearchEnabled,
    deepResearchEnabled: false,
  };
}

function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    let shouldMigrateWs = false;
    try {
      const wsDefaultOn = localStorage.getItem(DEFAULT_WEBSEARCH_KEY) === 'true';
      if (!wsDefaultOn && localStorage.getItem('mariana_ws_migrated_v1') !== '1') {
        shouldMigrateWs = true;
        localStorage.setItem('mariana_ws_migrated_v1', '1');
      }
    } catch {
      // Ignore storage errors
    }

    return parsed
      .filter(
        (item): item is Conversation =>
          Boolean(item) && typeof item.id === 'string' && Array.isArray(item.messages)
      )
      .map((conv) => ({
        ...conv,
        ...(shouldMigrateWs ? { webSearchEnabled: false } : {}),
        messages: conv.messages.filter((m) => {
          if (!m || (m.role !== 'user' && m.role !== 'assistant')) return false;
          const hasText = typeof m.text === 'string' && m.text.trim().length > 0;
          const hasPhotos = getMessageImages(m).length > 0;
          const hasFiles = Array.isArray(m.files) && m.files.length > 0;
          return hasText || hasPhotos || hasFiles;
        }),
      }));
  } catch {
    return [];
  }
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImagePreviewUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('blob:')) return true;
  return isSafeHttpUrl(trimmed);
}

const VALID_IMPORT_PERSONAS = new Set<PersonaId>([
  'assistant',
  'concise',
  'tutor',
  'coder',
  'custom',
]);
const VALID_IMPORT_THINKING = new Set<ThinkingLevel>(['low', 'medium', 'high']);

function saveConversations(conversations: Conversation[]): void {
  const nonEmpty = conversations.filter((c) => c.messages.length > 0);
  // Proactively strip raw PDF/binary base64 blobs over 40 KB so localStorage never fills up
  const stripHeavyFiles = (list: Conversation[], stripTextCap?: number, stripImages?: boolean) =>
    list.map((c) => ({
      ...c,
      messages: c.messages.map((m) => ({
        ...m,
        image:
          stripImages && m.image
            ? { ...m.image, data: '', previewUrl: '' }
            : m.image
            ? { ...m.image, data: m.image.data && m.image.data.length > 80_000 ? '' : m.image.data }
            : undefined,
        images: m.images
          ? m.images.map((img) =>
              stripImages
                ? { ...img, data: '', previewUrl: '' }
                : { ...img, data: img.data && img.data.length > 80_000 ? '' : img.data }
            )
          : undefined,
        files: m.files
          ? m.files.map((f) => ({
              ...f,
              data: f.data && f.data.length > 40_000 ? '' : f.data,
              textContent:
                stripTextCap && f.textContent && f.textContent.length > stripTextCap
                  ? `${f.textContent.slice(0, stripTextCap)}…`
                  : f.textContent,
            }))
          : undefined,
      })),
    }));

  const safeWrite = (payload: Conversation[]): boolean => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  };

  if (safeWrite(stripHeavyFiles(nonEmpty))) return;
  if (safeWrite(stripHeavyFiles(nonEmpty, 2000, true))) return;
  safeWrite(stripHeavyFiles(nonEmpty.slice(0, 60), 400, true));
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
    } catch {
      // Ignore
    }
    return false;
  });

  const [defaultThinkingLevel, setDefaultThinkingLevel] = useState<ThinkingLevel>(() =>
    loadDefaultThinking()
  );
  const [defaultWebSearch, setDefaultWebSearch] = useState<boolean>(() =>
    loadDefaultWebSearch()
  );
  const [uiLang, setUiLang] = useState<UiLanguage>(() => loadUiLanguage());
  const t = useMemo(() => getUiText(uiLang), [uiLang]);
  const [folderMap, setFolderMap] = useState<Record<string, ChatFolderId>>(() =>
    loadFolderMap()
  );
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [chatProjectMap, setChatProjectMap] = useState<Record<string, string>>(() =>
    loadChatProjectMap()
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [pendingDeleteChatId, setPendingDeleteChatId] = useState<string | null>(null);

  const [reminders, setReminders] = useState<ReminderItem[]>(() => loadReminders());
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPrefs>(() =>
    loadReminderPrefs()
  );
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [ringingReminder, setRingingReminder] = useState<ReminderItem | null>(null);
  const ringingIdRef = useRef<string | null>(null);
  ringingIdRef.current = ringingReminder?.id ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(UI_LANG_KEY, uiLang);
    } catch {
      // Ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = uiLang;
    }
  }, [uiLang]);

  useEffect(() => {
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(folderMap));
    } catch {
      // Ignore
    }
  }, [folderMap]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    saveChatProjectMap(chatProjectMap);
  }, [chatProjectMap]);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    saveReminderPrefs(reminderPrefs);
  }, [reminderPrefs]);

  // Precision auto-call scheduler: exact millisecond timeout + 1s ticker + Wake Lock + SW notifications
  const remindersRef = useRef<ReminderItem[]>(reminders);
  remindersRef.current = reminders;
  const reminderPrefsRef = useRef<ReminderPrefs>(reminderPrefs);
  reminderPrefsRef.current = reminderPrefs;
  const liveVoiceRef = useRef<LiveVoiceId>('despina');
  const nicknameRef = useRef<string>('');
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const justClosedIdsRef = useRef<Map<string, number>>(new Map());

  const fireBackgroundNotification = useCallback((due: ReminderItem) => {
    if (notifiedIdsRef.current.has(due.id)) return;
    notifiedIdsRef.current.add(due.id);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    const payload = {
      body: due.task,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `mariana-rem-${due.id}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 180, 500, 180, 280],
      data: { reminderId: due.id },
      actions: [
        { action: 'answer', title: 'Answer' },
        { action: 'snooze', title: 'Snooze 10m' },
      ],
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification('Mariana Calling…', payload))
        .catch(() => {
          try {
            new Notification('Mariana Calling…', {
              body: due.task,
              icon: '/pwa-192x192.png',
              tag: due.id,
            });
          } catch {
            // Ignore
          }
        });
    } else {
      try {
        new Notification('Mariana Calling…', {
          body: due.task,
          icon: '/pwa-192x192.png',
          tag: due.id,
        });
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    const checkDueReminders = () => {
      if (ringingIdRef.current) return;
      const now = Date.now();
      // Never immediately re-open a call the user just dismissed/closed/finished
      for (const [closedId, ts] of justClosedIdsRef.current.entries()) {
        if (now - ts > 15_000) justClosedIdsRef.current.delete(closedId);
      }
      const due = remindersRef.current
        .filter(
          (r) =>
            (r.status === 'pending' || r.status === 'snoozed') &&
            r.dueAt <= now &&
            !justClosedIdsRef.current.has(r.id)
        )
        .sort((a, b) => a.dueAt - b.dueAt)[0];
      if (!due) return;

      setRingingReminder(due);
      if (typeof document !== 'undefined' && document.hidden) {
        fireBackgroundNotification(due);
      }
    };

    // Immediate check + exact timeout for the soonest upcoming reminder + 1s fallback ticker
    checkDueReminders();
    const upcoming = reminders
      .filter((r) => (r.status === 'pending' || r.status === 'snoozed') && r.dueAt > Date.now())
      .sort((a, b) => a.dueAt - b.dueAt)[0];

    let exactTimer: number | null = null;
    let prewarmTimer: number | null = null;
    if (upcoming) {
      const remainingMs = upcoming.dueAt - Date.now();
      const waitMs = Math.max(20, Math.min(remainingMs + 50, 2_147_483_000));
      exactTimer = window.setTimeout(checkDueReminders, waitMs);

      // Silently pre-warm connection & calm greeting ~10s before dueAt (never blocks ringing!)
      if (reminderPrefs.voiceSpeakEnabled && remainingMs <= 15 * 60_000) {
        const prewarmLeadMs = 10_000;
        const prewarmDelay = Math.max(50, remainingMs - prewarmLeadMs);
        prewarmTimer = window.setTimeout(() => {
          const activeVoice = liveVoiceRef.current;
          prewarmReminderCall(upcoming, uiLang, {
            voiceId: activeVoice,
            gender: getLiveVoiceOption(activeVoice).gender,
            nickname: nicknameRef.current,
          });
        }, prewarmDelay);
      }
    }

    const interval = window.setInterval(checkDueReminders, 1000);
    const onWake = () => {
      if (document.visibilityState === 'visible') checkDueReminders();
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    window.addEventListener('pageshow', onWake);

    return () => {
      if (exactTimer !== null) window.clearTimeout(exactTimer);
      if (prewarmTimer !== null) window.clearTimeout(prewarmTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('pageshow', onWake);
    };
  }, [fireBackgroundNotification, reminderPrefs.voiceSpeakEnabled, reminders, uiLang]);

  // Keep phone lightly awake for imminent timers (< 15 min) via Screen Wake Lock API
  useEffect(() => {
    const hasImminent = reminders.some(
      (r) =>
        (r.status === 'pending' || r.status === 'snoozed') &&
        r.dueAt > Date.now() - 60_000 &&
        r.dueAt - Date.now() <= 15 * 60_000
    );
    if (!hasImminent) return;

    let wakeLock: { release: () => Promise<void> } | null = null;
    const reqWake = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Unsupported or battery-saver — ignore gracefully
      }
    };
    void reqWake();
    const onVis = () => {
      if (document.visibilityState === 'visible' && !wakeLock) void reqWake();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void wakeLock?.release().catch(() => undefined);
    };
  }, [reminders]);

  // Handle tapping an OS reminder notification (focus / open straight to ringing call)
  useEffect(() => {
    const openById = (id: string, action?: string) => {
      const target = remindersRef.current.find((r) => r.id === id);
      if (!target) return;
      if (action === 'snooze') {
        setReminders((prev) =>
          prev.map((r) =>
            r.id === id
              ? { ...r, dueAt: Date.now() + 10 * 60_000, status: 'snoozed' }
              : r
          )
        );
        return;
      }
      setRingingReminder(target);
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const ansId = params.get('answerReminder');
      if (ansId) {
        openById(ansId);
        params.delete('answerReminder');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore
    }

    if (!('serviceWorker' in navigator)) return;
    const onMsg = (event: MessageEvent) => {
      const data = event.data as { type?: string; reminderId?: string; action?: string } | undefined;
      if (data?.type === 'OPEN_REMINDER_CALL' && data.reminderId) {
        openById(data.reminderId, data.action);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);

  const addReminderSafely = useCallback((incoming: ReminderItem) => {
    unlockReminderAudio();
    // Politely request notification permission once on user gesture so background alerts work
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default' &&
      reminderPrefsRef.current.notificationsEnabled
    ) {
      void Notification.requestPermission().catch(() => undefined);
    }
    setReminders((prev) => {
      const duplicate = prev.some(
        (existing) =>
          (existing.status === 'pending' || existing.status === 'snoozed') &&
          existing.task.toLowerCase() === incoming.task.toLowerCase() &&
          Math.abs(existing.dueAt - incoming.dueAt) < 15_000
      );
      if (duplicate) return prev;
      return [incoming, ...prev].slice(0, 200);
    });
  }, []);

  const handleSaveProject = useCallback(
    (data: { id?: string; name: string; instructions: string; color: ProjectColorId }) => {
      const now = Date.now();
      if (data.id) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === data.id
              ? { ...p, name: data.name, instructions: data.instructions, color: data.color, updatedAt: now }
              : p
          )
        );
      } else {
        const created: Project = {
          id: createProjectId(),
          name: data.name,
          instructions: data.instructions,
          color: data.color,
          createdAt: now,
          updatedAt: now,
        };
        setProjects((prev) => [created, ...prev]);
        setActiveProjectId(created.id);
      }
    },
    []
  );

  const handleDeleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setChatProjectMap((prev) => {
      const next: Record<string, string> = {};
      for (const [chatId, pid] of Object.entries(prev)) {
        if (pid !== id) next[chatId] = pid;
      }
      return next;
    });
    setActiveProjectId((prev) => (prev === id ? null : prev));
  }, []);

  const handleSetChatProject = useCallback((chatId: string, projectId: string | null) => {
    setChatProjectMap((prev) => {
      if (!projectId) {
        if (!(chatId in prev)) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      }
      if (prev[chatId] === projectId) return prev;
      return { ...prev, [chatId]: projectId };
    });
  }, []);

  const handleReminderDone = useCallback((id: string) => {
    justClosedIdsRef.current.set(id, Date.now());
    setRingingReminder(null);
    if (id === 'test_call') return;
    setReminders((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextTime = computeNextRepeatTime(r.dueAt, r.repeat);
        if (nextTime) {
          return { ...r, dueAt: nextTime, status: 'pending', lastTriggeredAt: Date.now() };
        }
        return { ...r, status: 'done', lastTriggeredAt: Date.now() };
      })
    );
  }, []);

  const handleReminderSnooze = useCallback((id: string, minutes: number) => {
    justClosedIdsRef.current.set(id, Date.now());
    setRingingReminder(null);
    if (id === 'test_call') return;
    setReminders((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, dueAt: Date.now() + minutes * 60_000, status: 'snoozed', lastTriggeredAt: Date.now() }
          : r
      )
    );
  }, []);

  const handleReminderDismiss = useCallback((id: string) => {
    justClosedIdsRef.current.set(id, Date.now());
    setRingingReminder(null);
    if (id === 'test_call') return;
    setReminders((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextTime = computeNextRepeatTime(r.dueAt, r.repeat);
        if (nextTime) {
          return { ...r, dueAt: nextTime, status: 'pending', lastTriggeredAt: Date.now() };
        }
        return { ...r, status: 'dismissed', lastTriggeredAt: Date.now() };
      })
    );
  }, []);

  const handleDeleteReminder = useCallback((id: string) => {
    setRingingReminder((prev) => (prev?.id === id ? null : prev));
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const [toast, setToast] = useState<{ message: string; kind: 'ok' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, kind: 'ok' | 'error' = 'ok') => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ message, kind });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const handleCreateReminder = useCallback(
    (task: string, dueAt: number, repeat: ReminderRepeat) => {
      const item = createReminderItem({ task, dueAt, repeat, originalNote: task });
      addReminderSafely(item);
      showToast(
        uiLang === 'ur'
          ? `یاد دہانی محفوظ: ${formatReminderTime(dueAt, uiLang)}`
          : uiLang === 'ps'
          ? `یادونه خوندي شوه: ${formatReminderTime(dueAt, uiLang)}`
          : `Reminder set: ${formatReminderTime(dueAt, uiLang)}`,
        'ok'
      );
    },
    [addReminderSafely, showToast, uiLang]
  );

  const activeReminderCount = useMemo(
    () => reminders.filter((r) => r.status === 'pending' || r.status === 'snoozed').length,
    [reminders]
  );

  const [initialData] = useState<{ conversations: Conversation[]; activeId: string }>(() => {
    const loaded = loadConversations().filter((c) => c.messages.length > 0);
    const latest = loaded[0];
    const fresh = createEmptyConversation(
      latest?.personaId ?? 'assistant',
      latest?.customInstruction ?? '',
      loadDefaultThinking(),
      loadDefaultWebSearch()
    );
    return { conversations: [fresh, ...loaded], activeId: fresh.id };
  });

  useEffect(() => {
    try {
      localStorage.setItem(DEFAULT_THINKING_KEY, defaultThinkingLevel);
    } catch {
      // Ignore
    }
  }, [defaultThinkingLevel]);

  useEffect(() => {
    try {
      localStorage.setItem(DEFAULT_WEBSEARCH_KEY, String(defaultWebSearch));
    } catch {
      // Ignore
    }
  }, [defaultWebSearch]);

  const [conversations, setConversations] = useState<Conversation[]>(
    initialData.conversations
  );
  const [activeId, setActiveId] = useState<string>(initialData.activeId);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [resumeVoiceContext, setResumeVoiceContext] = useState('');
  const [memoryFacts, setMemoryFacts] = useState<string[]>(() => {
    try {
      return loadMemoryFacts(localStorage.getItem(MEMORY_KEY) || '');
    } catch {
      return [];
    }
  });
  const [memoryScanning, setMemoryScanning] = useState(false);
  const [personalization, setPersonalization] = useState<PersonalizationProfile>(
    () => {
      try {
        return loadPersonalization(localStorage.getItem(PERSONALIZATION_KEY) || '');
      } catch {
        return { ...EMPTY_PERSONALIZATION };
      }
    }
  );
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<MessageImage | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [photoPickerTrigger, setPhotoPickerTrigger] = useState(0);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [focusSetIndex, setFocusSetIndex] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(FOCUS_SET_KEY);
      const prev = raw === null ? -1 : Number(raw);
      const next = Number.isFinite(prev) && prev >= 0
        ? (prev + 1) % FOCUS_MODE_SETS.length
        : 0;
      localStorage.setItem(FOCUS_SET_KEY, String(next));
      return next;
    } catch {
      return 0;
    }
  });
  const advanceFocusSet = useCallback(() => {
    setFocusSetIndex((prev) => {
      const next = (prev + 1) % FOCUS_MODE_SETS.length;
      try {
        localStorage.setItem(FOCUS_SET_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const liveVoiceFinishRef = useRef<(() => void) | null>(null);
  const [liveVoice, setLiveVoice] = useState<LiveVoiceId>(() => {
    try {
      return normalizeLiveVoiceId(localStorage.getItem(LIVE_VOICE_KEY));
    } catch {
      return 'despina';
    }
  });
  liveVoiceRef.current = liveVoice;
  nicknameRef.current = personalization.nickname;

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_VOICE_KEY, liveVoice);
    } catch {
      // Ignore
    }
  }, [liveVoice]);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRef = useRef(true);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_KEY, serializeMemoryFacts(memoryFacts));
    } catch {
      // Ignore
    }
  }, [memoryFacts]);

  // Recover highlight details from already-saved past conversations once on startup (zero API cost)
  const initialMemoryBackfillRef = useRef(false);
  useEffect(() => {
    if (initialMemoryBackfillRef.current) return;
    initialMemoryBackfillRef.current = true;
    const found = extractMemoryFromConversations(initialData.conversations);
    if (found.length > 0) {
      setMemoryFacts((prev) => {
        const merged = mergeUniqueFacts(prev, found);
        return merged.length === prev.length && merged.every((f, i) => f === prev[i])
          ? prev
          : merged;
      });
    }
  }, [initialData.conversations]);

  const memoryFactsRef = useRef<string[]>(memoryFacts);
  memoryFactsRef.current = memoryFacts;

  const extractMemoryInBackground = useCallback((text: string) => {
    if (!shouldRunDeepMemoryExtract(text)) return;
    void fetch('/api/memory/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 2200),
        existingFacts: memoryFactsRef.current.slice(-40),
        mode: 'turn',
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { facts?: unknown } | null) => {
        if (!data || !Array.isArray(data.facts) || data.facts.length === 0) return;
        const incoming = data.facts
          .filter((f): f is string => typeof f === 'string')
          .filter(isSafeMemoryFact);
        if (incoming.length === 0) return;
        setMemoryFacts((prev) => {
          const merged = mergeUniqueFacts(prev, incoming);
          return merged.length === prev.length && merged.every((f, i) => f === prev[i])
            ? prev
            : merged;
        });
      })
      .catch(() => undefined);
  }, []);

  const handleScanPastChats = useCallback(async () => {
    if (memoryScanning) return;
    setMemoryScanning(true);
    try {
      const localFound = extractMemoryFromConversations(conversationsRef.current);
      let aiFound: string[] = [];
      const digest = buildMemoryScanDigest(conversationsRef.current);
      if (digest.length >= 16) {
        const res = await fetch('/api/memory/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: digest,
            existingFacts: mergeUniqueFacts(memoryFactsRef.current, localFound),
            mode: 'scan',
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { facts?: unknown };
          if (Array.isArray(data.facts)) {
            aiFound = data.facts
              .filter((f): f is string => typeof f === 'string')
              .filter(isSafeMemoryFact);
          }
        }
      }
      const prev = memoryFactsRef.current;
      const merged = mergeUniqueFacts(prev, [...localFound, ...aiFound]);
      const addedCount = merged.filter((f) => !prev.includes(f)).length;
      setMemoryFacts(merged);
      showToast(
        addedCount > 0
          ? `Learned ${addedCount} new detail${addedCount === 1 ? '' : 's'} from your chats.`
          : 'Memory is already up to date with your chats.',
        'ok'
      );
    } catch {
      showToast('Could not scan past chats right now.', 'error');
    } finally {
      setMemoryScanning(false);
    }
  }, [memoryScanning, showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(PERSONALIZATION_KEY, JSON.stringify(personalization));
    } catch {
      // Ignore
    }
  }, [personalization]);

  // Firebase Auth & private per-user cloud sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncState, setSyncState] = useState<CloudSyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const cloudReadyForUidRef = useRef<string | null>(null);
  const settingsExistsRef = useRef(false);
  const syncedSettingsHashRef = useRef<string>('');
  const cloudConvExistsRef = useRef<Set<string>>(new Set());
  const syncedConvHashesRef = useRef<Map<string, string>>(new Map());
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;
  const activeIdRef = useRef<string>(activeId);
  activeIdRef.current = activeId;
  const settingsPayloadRef = useRef({
    darkMode,
    liveVoice,
    defaultThinkingLevel,
    defaultWebSearch,
    personalization,
    memoryFacts,
  });
  settingsPayloadRef.current = {
    darkMode,
    liveVoice,
    defaultThinkingLevel,
    defaultWebSearch,
    personalization,
    memoryFacts,
  };

  const pullAndMergeCloud = useCallback(async (uid: string) => {
    setSyncState('syncing');
    setSyncError(null);
    try {
      const snapshot = await fetchCloudSnapshot(uid);
      cloudReadyForUidRef.current = uid;
      settingsExistsRef.current = snapshot.settingsExists;

      if (snapshot.settings) {
        const s = snapshot.settings;
        syncedSettingsHashRef.current = computeSettingsHash(s);
        setDarkMode(s.darkMode);
        document.documentElement.classList.toggle('dark', s.darkMode);
        setLiveVoice(s.liveVoice);
        setDefaultThinkingLevel(s.defaultThinkingLevel);
        setDefaultWebSearch(s.defaultWebSearch);
        setPersonalization(s.personalization);
        setMemoryFacts(s.memoryFacts);
      } else {
        const current = settingsPayloadRef.current;
        await upsertCloudSettings(uid, current, false);
        settingsExistsRef.current = true;
        syncedSettingsHashRef.current = computeSettingsHash(current);
      }

      const existsSet = new Set<string>();
      const hashMap = new Map<string, string>();
      for (const c of snapshot.conversations) {
        existsSet.add(c.id);
        hashMap.set(c.id, computeConversationHash(c));
      }
      cloudConvExistsRef.current = existsSet;
      syncedConvHashesRef.current = hashMap;

      const { merged, toPush } = mergeConversations(
        conversationsRef.current,
        snapshot.conversations
      );
      if (merged.length > 0) {
        setConversations((prev) => {
          const emptyActive = prev.find(
            (c) => c.id === activeIdRef.current && c.messages.length === 0
          );
          return emptyActive ? [emptyActive, ...merged] : merged;
        });
      }

      // Push local-only or newer conversations in the background (capped per sync)
      for (const conv of toPush.slice(0, 25)) {
        const known = cloudConvExistsRef.current.has(conv.id);
        await upsertCloudConversation(uid, conv, known);
        cloudConvExistsRef.current.add(conv.id);
        syncedConvHashesRef.current.set(conv.id, computeConversationHash(conv));
      }

      setSyncState('synced');
    } catch {
      setSyncState('error');
      setSyncError('Could not sync right now. Your chats remain safe on this device.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        cloudReadyForUidRef.current = null;
        settingsExistsRef.current = false;
        syncedSettingsHashRef.current = '';
        cloudConvExistsRef.current.clear();
        syncedConvHashesRef.current.clear();
        setSyncState('idle');
        setSyncError(null);
        return;
      }
      void pullAndMergeCloud(user.uid);
    });
    return unsub;
  }, [pullAndMergeCloud]);

  // Debounced cloud settings & memory sync (zero writes while unchanged)
  useEffect(() => {
    if (!authUser || cloudReadyForUidRef.current !== authUser.uid) return;
    const payload = {
      darkMode,
      liveVoice,
      defaultThinkingLevel,
      defaultWebSearch,
      personalization,
      memoryFacts,
    };
    const nextHash = computeSettingsHash(payload);
    if (nextHash === syncedSettingsHashRef.current) return;
    const timer = window.setTimeout(() => {
      setSyncState('syncing');
      void upsertCloudSettings(authUser.uid, payload, settingsExistsRef.current)
        .then(() => {
          settingsExistsRef.current = true;
          syncedSettingsHashRef.current = nextHash;
          setSyncState('synced');
          setSyncError(null);
        })
        .catch(() => {
          setSyncState('error');
          setSyncError('Settings sync paused — retry when online.');
        });
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [authUser, darkMode, liveVoice, defaultThinkingLevel, defaultWebSearch, personalization, memoryFacts]);

  // Sync changed conversations only when not actively streaming (quota-safe)
  useEffect(() => {
    if (!authUser || isStreaming || cloudReadyForUidRef.current !== authUser.uid) {
      return;
    }
    const dirty = conversations.filter((c) => {
      if (c.messages.length === 0 || !isValidDocId(c.id)) return false;
      const hash = computeConversationHash(c);
      return syncedConvHashesRef.current.get(c.id) !== hash;
    });
    if (dirty.length === 0) return;

    const timer = window.setTimeout(() => {
      setSyncState('syncing');
      void (async () => {
        try {
          for (const conv of dirty.slice(0, 10)) {
            const known = cloudConvExistsRef.current.has(conv.id);
            await upsertCloudConversation(authUser.uid, conv, known);
            cloudConvExistsRef.current.add(conv.id);
            syncedConvHashesRef.current.set(conv.id, computeConversationHash(conv));
          }
          setSyncState('synced');
          setSyncError(null);
        } catch {
          setSyncState('error');
          setSyncError('Could not save changes to the cloud yet.');
        }
      })();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, conversations, isStreaming]);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    try {
      await signInWithGoogle();
    } catch {
      setSyncState('error');
      setSyncError('Google sign-in was cancelled or blocked. Please try again.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
    } catch {
      setSyncError('Could not sign out right now.');
    }
  }, []);

  const handleSyncNow = useCallback(() => {
    if (!authUser) return;
    void pullAndMergeCloud(authUser.uid);
  }, [authUser, pullAndMergeCloud]);

  const formattedMemory = useMemo(
    () => memoryFacts.map((f) => `- ${f}`).join('\n'),
    [memoryFacts]
  );

  const formattedPersonalization = useMemo(
    () => formatPersonalizationContext(personalization),
    [personalization]
  );

  const stopAllSpeech = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore
    }
    setTtsLoadingId(null);
    setSpeakingId(null);
  }, []);

  useEffect(() => {
    const cache = ttsCacheRef.current;
    return () => {
      ttsAbortRef.current?.abort();
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore
      }
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#0d1117' : '#ffffff');
    }
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  // Handle Android home-screen shortcut actions (?action=voice or ?action=new)
  const shortcutHandledRef = useRef(false);
  useEffect(() => {
    if (shortcutHandledRef.current || typeof window === 'undefined') return;
    shortcutHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'voice') {
      setResumeVoiceContext('');
      setLiveVoiceOpen(true);
    } else if (action === 'new') {
      const fresh = createEmptyConversation();
      setConversations((prev) => [fresh, ...prev.filter((c) => c.messages.length > 0)]);
      setActiveId(fresh.id);
    }
    if (action || params.has('source')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Android back-button support: close open overlay cleanly without stacking stale history entries
  const overlayDepthRef = useRef(false);
  const suppressPopRef = useRef(false);
  useEffect(() => {
    const mobileSidebarOpen =
      typeof window !== 'undefined' && window.innerWidth < 768 && sidebarOpen;
    const hasOverlay =
      liveVoiceOpen || settingsOpen || Boolean(lightboxPhoto) || mobileSidebarOpen;

    if (hasOverlay && !overlayDepthRef.current) {
      overlayDepthRef.current = true;
      window.history.pushState({ marianaOverlay: true }, '');
    } else if (!hasOverlay && overlayDepthRef.current) {
      overlayDepthRef.current = false;
      const state = window.history.state as { marianaOverlay?: boolean } | null;
      if (state?.marianaOverlay) {
        suppressPopRef.current = true;
        window.history.back();
      }
    }
  }, [liveVoiceOpen, settingsOpen, lightboxPhoto, sidebarOpen]);

  useEffect(() => {
    const onPopState = () => {
      if (suppressPopRef.current) {
        suppressPopRef.current = false;
        return;
      }
      if (lightboxPhoto) {
        overlayDepthRef.current = false;
        setLightboxPhoto(null);
      } else if (liveVoiceOpen) {
        overlayDepthRef.current = false;
        if (liveVoiceFinishRef.current) {
          liveVoiceFinishRef.current();
        } else {
          setLiveVoiceOpen(false);
          setResumeVoiceContext('');
        }
      } else if (settingsOpen) {
        overlayDepthRef.current = false;
        setSettingsOpen(false);
      } else if (window.innerWidth < 768 && sidebarOpen) {
        overlayDepthRef.current = false;
        setSidebarOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lightboxPhoto, liveVoiceOpen, settingsOpen, sidebarOpen]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    if (!isStreaming) {
      setStreamElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setStreamElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [isStreaming]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === activeId) ??
      conversations[0] ??
      null,
    [conversations, activeId]
  );

  useEffect(() => {
    if (!activeConversation && conversations.length === 0) {
      const fresh = createEmptyConversation();
      setConversations([fresh]);
      setActiveId(fresh.id);
    } else if (activeConversation && activeConversation.id !== activeId) {
      setActiveId(activeConversation.id);
    }
  }, [activeConversation, activeId, conversations.length]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    if (behavior === 'auto') {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior });
    }
  }, []);

  useEffect(() => {
    if (autoScrollRef.current) {
      scrollToBottom('auto');
    }
  }, [activeConversation?.messages, isStreaming, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 100;
    autoScrollRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && el.scrollHeight > el.clientHeight + 80);
  };

  const getSystemInstruction = (conv: Conversation): string => {
    const base =
      conv.personaId === 'custom' && conv.customInstruction.trim()
        ? conv.customInstruction.trim()
        : (PERSONA_PRESETS.find((p) => p.id === conv.personaId) ?? PERSONA_PRESETS[0])
            .instruction;
    const pid = chatProjectMap[conv.id];
    const proj = pid ? projects.find((p) => p.id === pid) : undefined;
    if (proj && proj.instructions.trim()) {
      return `${base}\n\nActive Project Workspace: "${proj.name}"\nProject Instructions:\n${proj.instructions.trim()}`;
    }
    if (proj) {
      return `${base}\n\nActive Project Workspace: "${proj.name}"`;
    }
    return base;
  };

  const streamAssistantResponse = useCallback(
    async (
      convId: string,
      historyForApi: ChatMessage[],
      assistantMsgId: string,
      systemInstruction: string,
      thinkingLevel: ThinkingLevel,
      webSearch: boolean,
      deepResearch: boolean,
      memoryOverride?: string,
      crossChatContext?: string,
      focusMode?: FocusMode
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      autoScrollRef.current = true;

      const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId ? updater(m) : m
              ),
            };
          })
        );
      };

      try {
        const payload = {
          messages: historyForApi
            .filter((m) => !m.isError)
            .map((m) => {
              const imgs =
                m.role === 'user'
                  ? getMessageImages(m)
                      .filter((i) => Boolean(i.data))
                      .map((i) => ({ mimeType: i.mimeType, data: i.data }))
                  : [];
              const attachedFiles =
                m.role === 'user' && Array.isArray(m.files)
                  ? m.files
                      .filter((f) => Boolean(f.data) || Boolean(f.textContent))
                      .map((f) => ({
                        name: f.name,
                        mimeType: f.mimeType,
                        data: f.data,
                        textContent: f.textContent,
                      }))
                  : [];
              return {
                role: m.role,
                text: (m.text || '').trim(),
                images: imgs.length > 0 ? imgs : undefined,
                files: attachedFiles.length > 0 ? attachedFiles : undefined,
              };
            })
            .filter(
              (m) =>
                m.text.length > 0 ||
                (m.images && m.images.length > 0) ||
                (m.files && m.files.length > 0)
            ),
          systemInstruction,
          thinkingLevel,
          webSearch,
          deepResearch,
          memory: (memoryOverride ?? formattedMemory).trim() || undefined,
          personalization: formattedPersonalization.trim() || undefined,
          crossChatContext: crossChatContext?.trim() || undefined,
          focusMode,
        };

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errMsg = `Request failed (${response.status}).`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) errMsg = errJson.error;
          } catch {
            // Keep status message
          }
          updateAssistant((m) => ({
            ...m,
            text: errMsg,
            isError: true,
          }));
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          updateAssistant((m) => ({
            ...m,
            text: 'No response stream received from the server.',
            isError: true,
          }));
          return;
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let thoughtAccum = '';
        let sawError = false;
        let sawDone = false;
        let deltaRaf: number | null = null;

        const flushDelta = () => {
          if (deltaRaf !== null) {
            cancelAnimationFrame(deltaRaf);
            deltaRaf = null;
          }
          if (!accumulated) return;
          const snapshot = accumulated;
          updateAssistant((m) => ({
            ...m,
            text: snapshot,
            researchStage: undefined,
            isError: false,
          }));
        };

        const scheduleDeltaFlush = () => {
          if (deltaRaf !== null) return;
          deltaRaf = requestAnimationFrame(() => {
            deltaRaf = null;
            if (!accumulated) return;
            const snapshot = accumulated;
            updateAssistant((m) => ({
              ...m,
              text: snapshot,
              researchStage: undefined,
              isError: false,
            }));
          });
        };

        const processEventChunk = (rawEvent: string): boolean => {
          const lines = rawEvent.split('\n');
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;

            let parsed: {
              type?: string;
              text?: string;
              stage?: string;
              replace?: boolean;
              message?: string;
              empty?: boolean;
              sources?: WebSource[];
            };
            try {
              parsed = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (parsed.type === 'stage' && typeof parsed.stage === 'string') {
              const nextStage = parsed.stage.trim();
              if (nextStage) {
                updateAssistant((m) => ({
                  ...m,
                  researchStage: nextStage,
                }));
              }
            } else if (parsed.type === 'sources' && Array.isArray(parsed.sources)) {
              const validSources = parsed.sources.filter(
                (s): s is WebSource =>
                  Boolean(s) && typeof s.title === 'string' && typeof s.url === 'string'
              );
              if (validSources.length > 0) {
                updateAssistant((m) => ({
                  ...m,
                  sources: validSources,
                  usedWebSearch: true,
                }));
              }
            } else if (parsed.type === 'delta' && typeof parsed.text === 'string') {
              accumulated += parsed.text;
              scheduleDeltaFlush();
            } else if (
              parsed.type === 'thought' &&
              typeof parsed.text === 'string'
            ) {
              thoughtAccum = parsed.replace
                ? parsed.text
                : `${thoughtAccum}${parsed.text}`;
              const snapThought = thoughtAccum;
              updateAssistant((m) => ({
                ...m,
                thoughtSummary: snapThought,
              }));
            } else if (parsed.type === 'error') {
              flushDelta();
              sawError = true;
              updateAssistant((m) => ({
                ...m,
                text: parsed.message || 'An unexpected error occurred.',
                isError: true,
              }));
              return true;
            } else if (parsed.type === 'done') {
              flushDelta();
              sawDone = true;
              if (parsed.empty && !accumulated) {
                updateAssistant((m) => ({
                  ...m,
                  text: 'I could not get a reply that time. Please click Retry.',
                  isError: true,
                }));
              }
            }
          }
          return false;
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            if (buffer.trim()) {
              processEventChunk(buffer.replace(/\r\n/g, '\n'));
              buffer = '';
            }
            flushDelta();
            break;
          }
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            if (processEventChunk(rawEvent)) {
              flushDelta();
              return;
            }
          }
        }
        flushDelta();

        if (accumulated) {
          const { cleanText, reminders: aiReminders } = extractReminderBlocks(accumulated);
          if (aiReminders.length > 0) {
            updateAssistant((m) => ({
              ...m,
              text: cleanText,
            }));
            for (const draft of aiReminders) {
              const item = createReminderItem(draft, convId);
              addReminderSafely(item);
            }
            showToast(
              uiLang === 'ur'
                ? `یاد دہانی سیٹ ہو گئی: ${formatReminderTime(aiReminders[0].dueAt, uiLang)}`
                : uiLang === 'ps'
                ? `یادونه ټاکل شوه: ${formatReminderTime(aiReminders[0].dueAt, uiLang)}`
                : `Reminder set: ${formatReminderTime(aiReminders[0].dueAt, uiLang)}`,
              'ok'
            );
          }
        }

        if (!sawError && !sawDone && !accumulated) {
          updateAssistant((m) => ({
            ...m,
            text: 'The connection closed before a reply arrived. Please click Retry.',
            isError: true,
          }));
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        const looksOffline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (looksOffline) {
          const lastUser = [...historyForApi].reverse().find((m) => m.role === 'user')?.text ?? '';
          const offlineText = buildOfflineReply({
            query: lastUser,
            uiLang,
            conversations: conversationsRef.current,
            memoryFacts: memoryFactsRef.current,
            personalization,
            reminders: remindersRef.current,
          });
          updateAssistant((m) => ({
            ...m,
            text: offlineText,
            isError: false,
          }));
          return;
        }
        updateAssistant((m) => ({
          ...m,
          text:
            err instanceof Error
              ? err.message
              : 'Network error while contacting the server.',
          isError: true,
        }));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [addReminderSafely, formattedMemory, formattedPersonalization, personalization, showToast, uiLang]
  );

  const handleSend = useCallback(
    (text: string, images?: MessageImage[], files?: MessageFile[]) => {
      if (!activeConversation || isStreaming) return;
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        text,
        createdAt: now,
        images,
        files,
      };
      const assistantMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        text: '',
        createdAt: now + 1,
        depthUsed: activeConversation.thinkingLevel,
      };

      const isFirstMessage = activeConversation.messages.length === 0;
      const nextHistory = [...activeConversation.messages, userMsg];
      const nextTitle = isFirstMessage
        ? deriveTitle(
            text || files?.[0]?.name || '',
            images?.length ?? 0
          )
        : activeConversation.title;

      const convId = activeConversation.id;
      const systemInstruction = getSystemInstruction(activeConversation);
      const thinkingLevel = activeConversation.thinkingLevel;
      const webSearch = Boolean(activeConversation.webSearchEnabled);
      const deepResearch = Boolean(
        activeConversation.deepResearchEnabled || activeConversation.focusMode === 'research'
      );

      const extractedFacts = extractSmartMemoryFromMessage(text);
      const nextMemoryFacts =
        extractedFacts.length > 0
          ? mergeUniqueFacts(memoryFacts, extractedFacts)
          : memoryFacts;
      if (extractedFacts.length > 0) {
        setMemoryFacts(nextMemoryFacts);
      }
      const memoryForTurn = nextMemoryFacts.map((f) => `- ${f}`).join('\n');
      const crossChatContext = buildCrossChatContext(conversations, convId);

      // Local natural-language reminder parsing (works online AND 100% offline!)
      const parsedRemDraft = parseReminderFromMessage(text, uiLang);
      const createdRem = parsedRemDraft
        ? createReminderItem(parsedRemDraft, convId)
        : null;
      if (createdRem) {
        addReminderSafely(createdRem);
        showToast(
          uiLang === 'ur'
            ? `یاد دہانی سیٹ: ${formatReminderTime(createdRem.dueAt, uiLang)}`
            : uiLang === 'ps'
            ? `یادونه خوندي شوه: ${formatReminderTime(createdRem.dueAt, uiLang)}`
            : `Reminder set: ${formatReminderTime(createdRem.dueAt, uiLang)}`,
          'ok'
        );
      }

      const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
      const shouldShortCircuitReminder = Boolean(createdRem);
      if (shouldShortCircuitReminder && createdRem) {
        assistantMsg.text = buildInstantReminderChatReply(createdRem, uiLang);
      } else if (isOfflineNow) {
        const offlineText = buildOfflineReply({
          query: text,
          uiLang,
          conversations,
          memoryFacts: nextMemoryFacts,
          personalization,
          reminders,
          reminderJustCreated: null,
        });
        assistantMsg.text = offlineText;
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: nextTitle,
                updatedAt: now,
                messages: [...c.messages, userMsg, assistantMsg],
              }
            : c
        )
      );

      if (shouldShortCircuitReminder || isOfflineNow) {
        return;
      }

      void streamAssistantResponse(
        convId,
        nextHistory,
        assistantMsg.id,
        systemInstruction,
        thinkingLevel,
        webSearch,
        deepResearch,
        memoryForTurn,
        crossChatContext,
        activeConversation.focusMode
      );
      extractMemoryInBackground(text);
    },
    [
      activeConversation,
      addReminderSafely,
      conversations,
      extractMemoryInBackground,
      isStreaming,
      memoryFacts,
      personalization,
      reminders,
      showToast,
      streamAssistantResponse,
      uiLang,
    ]
  );

  const handleRegenerateWithLevel = useCallback(
    (overrideLevel?: ThinkingLevel, forceDeepResearch?: boolean) => {
      if (!activeConversation || isStreaming) return;
      const msgs = activeConversation.messages;
      if (msgs.length === 0) return;

      const lastUserIdx = [...msgs]
        .reverse()
        .findIndex((m) => m.role === 'user');
      if (lastUserIdx === -1) return;
      const cutoff = msgs.length - lastUserIdx;
      const historyUpToUser = msgs.slice(0, cutoff);
      const level = overrideLevel ?? activeConversation.thinkingLevel;
      const deepResearch = Boolean(
        forceDeepResearch ??
          (activeConversation.deepResearchEnabled ||
            activeConversation.focusMode === 'research')
      );

      const assistantMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        text: '',
        createdAt: Date.now(),
        depthUsed: deepResearch ? 'high' : level,
        usedDeepResearch: deepResearch,
      };

      const convId = activeConversation.id;
      const systemInstruction = getSystemInstruction(activeConversation);
      const webSearch = Boolean(activeConversation.webSearchEnabled);
      const crossChatContext = buildCrossChatContext(conversations, convId);

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: [...historyUpToUser, assistantMsg],
              }
            : c
        )
      );

      void streamAssistantResponse(
        convId,
        historyUpToUser,
        assistantMsg.id,
        systemInstruction,
        deepResearch ? 'high' : level,
        webSearch,
        deepResearch,
        formattedMemory,
        crossChatContext,
        activeConversation.focusMode
      );
    },
    [
      activeConversation,
      conversations,
      formattedMemory,
      isStreaming,
      streamAssistantResponse,
    ]
  );

  const handleSaveEditMessage = useCallback(
    (msgId: string, rawNewText: string) => {
      if (!activeConversation || isStreaming) return;
      const newText = rawNewText.trim();
      if (!newText) return;
      const idx = activeConversation.messages.findIndex(
        (m) => m.id === msgId && m.role === 'user'
      );
      if (idx === -1) return;

      const updatedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        text: newText,
      };
      const historyUpToEdited = [
        ...activeConversation.messages.slice(0, idx),
        updatedUserMsg,
      ];
      const assistantMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        text: '',
        createdAt: Date.now(),
        depthUsed: activeConversation.thinkingLevel,
      };

      const extractedFacts = extractSmartMemoryFromMessage(newText);
      const nextMemoryFacts =
        extractedFacts.length > 0
          ? mergeUniqueFacts(memoryFacts, extractedFacts)
          : memoryFacts;
      if (extractedFacts.length > 0) {
        setMemoryFacts(nextMemoryFacts);
      }
      const memoryForTurn = nextMemoryFacts.map((f) => `- ${f}`).join('\n');
      const convId = activeConversation.id;
      const systemInstruction = getSystemInstruction(activeConversation);
      const crossChatContext = buildCrossChatContext(conversations, convId);
      const nextTitle =
        idx === 0
          ? deriveTitle(newText, getMessageImages(updatedUserMsg).length)
          : activeConversation.title;

      setEditingMsgId(null);
      setEditDraft('');
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: nextTitle,
                updatedAt: Date.now(),
                messages: [...historyUpToEdited, assistantMsg],
              }
            : c
        )
      );

      void streamAssistantResponse(
        convId,
        historyUpToEdited,
        assistantMsg.id,
        systemInstruction,
        activeConversation.thinkingLevel,
        Boolean(activeConversation.webSearchEnabled),
        Boolean(
          activeConversation.deepResearchEnabled ||
            activeConversation.focusMode === 'research'
        ),
        memoryForTurn,
        crossChatContext,
        activeConversation.focusMode
      );
    },
    [
      activeConversation,
      conversations,
      isStreaming,
      memoryFacts,
      streamAssistantResponse,
    ]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleNewChat = useCallback(() => {
    handleStop();
    advanceFocusSet();
    const fresh = createEmptyConversation(
      activeConversation?.personaId ?? 'assistant',
      activeConversation?.customInstruction ?? '',
      defaultThinkingLevel,
      defaultWebSearch
    );
    if (activeProjectId) {
      setChatProjectMap((prev) => ({ ...prev, [fresh.id]: activeProjectId }));
    }
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    autoScrollRef.current = true;
  }, [activeConversation, activeProjectId, advanceFocusSet, defaultThinkingLevel, defaultWebSearch, handleStop]);

  const handleSelectChat = useCallback(
    (id: string) => {
      if (id === activeId) return;
      handleStop();
      setActiveId(id);
      autoScrollRef.current = true;
    },
    [activeId, handleStop]
  );

  const handleRenameChat = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title } : c))
    );
  }, []);

  const handleTogglePinChat = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
  }, []);

  const handleSetChatFolder = useCallback(
    (chatId: string, folder: ChatFolderId | null) => {
      setFolderMap((prev) => {
        if (!folder) {
          if (!(chatId in prev)) return prev;
          const next = { ...prev };
          delete next[chatId];
          return next;
        }
        if (prev[chatId] === folder) return prev;
        return { ...prev, [chatId]: folder };
      });
    },
    []
  );

  const handleDeleteChat = useCallback(
    (id: string) => {
      if (id === activeId) handleStop();
      setFolderMap((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setChatProjectMap((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
      if (authUser && cloudConvExistsRef.current.has(id)) {
        cloudConvExistsRef.current.delete(id);
        syncedConvHashesRef.current.delete(id);
        void deleteCloudConversation(authUser.uid, id).catch(() => {
          setSyncState('error');
          setSyncError('Could not delete chat from cloud.');
        });
      }
    },
    [activeId, authUser, handleStop]
  );

  const requestDeleteChat = useCallback((id: string) => {
    setPendingDeleteChatId(id);
  }, []);

  const handleClearAllChats = useCallback(() => {
    handleStop();
    const toDelete = Array.from(cloudConvExistsRef.current);
    const fresh = createEmptyConversation();
    setFolderMap({});
    setConversations([fresh]);
    setActiveId(fresh.id);
    if (authUser && toDelete.length > 0) {
      cloudConvExistsRef.current.clear();
      syncedConvHashesRef.current.clear();
      void deleteAllCloudConversations(authUser.uid, toDelete).catch(() => {
        setSyncState('error');
        setSyncError('Could not clear all cloud chats.');
      });
    }
  }, [authUser, handleStop]);

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      const { cleanText } = stripMoodMarker(msg.text);
      await navigator.clipboard.writeText(cleanText);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const handleToggleSpeak = async (msg: ChatMessage) => {
    if (speakingId === msg.id || ttsLoadingId === msg.id) {
      stopAllSpeech();
      return;
    }

    stopAllSpeech();
    const { cleanText: withoutMood } = stripMoodMarker(msg.text);
    const cleanText = markdownToSpeechText(withoutMood);
    if (!cleanText) return;

    const fallbackBrowserSpeech = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeakingId(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const hasPashto = /[ښږځڅڼړټډګېۍ]/.test(cleanText);
      const hasUrdu = /[\u0600-\u06FF]/.test(cleanText);
      const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
      utterance.lang = hasPashto ? 'ps-PK' : hasUrdu ? 'ur-PK' : hasDevanagari ? 'hi-IN' : 'en-US';
      utterance.rate = 1.02;
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(msg.id);
      window.speechSynthesis.speak(utterance);
    };

    const cacheKey = `${liveVoice}:${cleanText.length}:${cleanText.slice(0, 120)}`;
    const cachedUrl = ttsCacheRef.current.get(cacheKey);
    const playUrl = (url: string) => {
      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      audio.onended = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
          setSpeakingId(null);
        }
      };
      audio.onerror = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
          fallbackBrowserSpeech();
        }
      };
      setSpeakingId(msg.id);
      audio.play().catch(() => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
          fallbackBrowserSpeech();
        }
      });
    };

    if (cachedUrl) {
      playUrl(cachedUrl);
      return;
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setTtsLoadingId(msg.id);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, voice: liveVoice }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('TTS unavailable');
      const data = (await res.json()) as { audio?: string; mimeType?: string };
      if (!data.audio) throw new Error('Empty TTS audio');

      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const blobUrl = URL.createObjectURL(blob);
      if (ttsCacheRef.current.size >= 24) {
        const oldestKey = ttsCacheRef.current.keys().next().value;
        if (oldestKey) {
          const oldUrl = ttsCacheRef.current.get(oldestKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          ttsCacheRef.current.delete(oldestKey);
        }
      }
      ttsCacheRef.current.set(cacheKey, blobUrl);

      if (ttsAbortRef.current !== controller) return;
      ttsAbortRef.current = null;
      setTtsLoadingId(null);
      playUrl(blobUrl);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
      setTtsLoadingId(null);
      fallbackBrowserSpeech();
    }
  };

  const handleExportText = () => {
    if (!activeConversation) return;
    const lines: string[] = [`# ${activeConversation.title}`, ''];
    for (const msg of activeConversation.messages) {
      const label = msg.role === 'user' ? 'You' : 'Mariana';
      lines.push(`**${label}**`);
      if (msg.files && msg.files.length > 0) {
        lines.push(`Files: ${msg.files.map((f) => f.name).join(', ')}`);
      }
      if (msg.text) {
        lines.push(msg.role === 'assistant' ? stripMoodMarker(msg.text).cleanText : msg.text);
      }
      lines.push('', '---', '');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9-_ ]/gi, '').trim() || 'mariana-chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'Mariana',
      exportedAt: new Date().toISOString(),
      uiLang,
      folderMap,
      projects,
      chatProjectMap,
      reminders,
      memory: formattedMemory,
      memoryFacts,
      personalization,
      conversations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mariana-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      showToast('Backup file is too large (max 15 MB).', 'error');
      return;
    }
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as {
        uiLang?: unknown;
        folderMap?: unknown;
        projects?: unknown;
        chatProjectMap?: unknown;
        reminders?: unknown;
        conversations?: unknown;
        memory?: unknown;
        memoryFacts?: unknown;
        personalization?: unknown;
      };
      let importedChats = 0;
      if (Array.isArray(parsed.conversations) && parsed.conversations.length > 0) {
        const valid = parsed.conversations
          .filter(
            (c): c is Conversation =>
              Boolean(c) &&
              typeof (c as Conversation).id === 'string' &&
              Array.isArray((c as Conversation).messages)
          )
          .map((c) => {
            const safeId = isValidDocId(c.id) ? c.id : createId();
            const safePersona: PersonaId = VALID_IMPORT_PERSONAS.has(c.personaId)
              ? c.personaId
              : 'assistant';
            const safeThinking: ThinkingLevel = VALID_IMPORT_THINKING.has(c.thinkingLevel)
              ? c.thinkingLevel
              : 'medium';
            return {
              ...c,
              id: safeId,
              personaId: safePersona,
              thinkingLevel: safeThinking,
              customInstruction:
                typeof c.customInstruction === 'string'
                  ? c.customInstruction.slice(0, 2000)
                  : '',
              title: typeof c.title === 'string' ? c.title.slice(0, 100) : 'Imported chat',
              messages: c.messages
                .filter(
                  (m) =>
                    Boolean(m) &&
                    (m.role === 'user' || m.role === 'assistant') &&
                    typeof m.text === 'string'
                )
                .map((m) => ({
                  ...m,
                  id: typeof m.id === 'string' && isValidDocId(m.id) ? m.id : createId(),
                  text: m.text.slice(0, 30_000),
                  image:
                    m.image && isSafeImagePreviewUrl(m.image.previewUrl)
                      ? m.image
                      : undefined,
                  images: Array.isArray(m.images)
                    ? m.images
                        .filter((img) => img && isSafeImagePreviewUrl(img.previewUrl))
                        .slice(0, 4)
                    : undefined,
                  sources: Array.isArray(m.sources)
                    ? m.sources
                        .filter(
                          (s) =>
                            s &&
                            typeof s.url === 'string' &&
                            isSafeHttpUrl(s.url) &&
                            typeof s.title === 'string'
                        )
                        .slice(0, 12)
                    : undefined,
                }))
                .slice(-200),
            };
          })
          .filter((c) => c.messages.length > 0)
          .slice(0, 200);
        if (valid.length > 0) {
          setConversations(valid);
          setActiveId(valid[0].id);
          importedChats = valid.length;
        }
      }
      let importedMemory = false;
      if (Array.isArray(parsed.memoryFacts)) {
        const validFacts = parsed.memoryFacts
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .map((f) => f.trim().slice(0, 160));
        setMemoryFacts(mergeUniqueFacts([], validFacts));
        importedMemory = validFacts.length > 0;
      } else if (typeof parsed.memory === 'string' && parsed.memory.trim()) {
        setMemoryFacts(loadMemoryFacts(parsed.memory));
        importedMemory = true;
      }
      let importedPrefs = false;
      if (parsed.personalization && typeof parsed.personalization === 'object') {
        setPersonalization(
          loadPersonalization(JSON.stringify(parsed.personalization))
        );
        importedPrefs = true;
      }
      if (parsed.uiLang === 'en' || parsed.uiLang === 'ur' || parsed.uiLang === 'ps') {
        setUiLang(parsed.uiLang);
        importedPrefs = true;
      }
      if (parsed.folderMap && typeof parsed.folderMap === 'object' && !Array.isArray(parsed.folderMap)) {
        const cleanFolders: Record<string, ChatFolderId> = {};
        for (const [k, v] of Object.entries(parsed.folderMap as Record<string, unknown>)) {
          if (typeof k === 'string' && typeof v === 'string' && VALID_FOLDER_IDS.has(v)) {
            cleanFolders[k] = v as ChatFolderId;
          }
        }
        if (Object.keys(cleanFolders).length > 0) {
          setFolderMap((prev) => ({ ...prev, ...cleanFolders }));
          importedPrefs = true;
        }
      }
      if (Array.isArray(parsed.projects)) {
        const validProjects = parsed.projects
          .filter(
            (p): p is Project =>
              Boolean(p) && typeof (p as Project).id === 'string' && typeof (p as Project).name === 'string'
          )
          .slice(0, 40);
        if (validProjects.length > 0) {
          setProjects(validProjects);
          importedPrefs = true;
        }
      }
      if (parsed.chatProjectMap && typeof parsed.chatProjectMap === 'object' && !Array.isArray(parsed.chatProjectMap)) {
        const cleanMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed.chatProjectMap as Record<string, unknown>)) {
          if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
            cleanMap[k] = v;
          }
        }
        if (Object.keys(cleanMap).length > 0) {
          setChatProjectMap((prev) => ({ ...prev, ...cleanMap }));
        }
      }
      if (Array.isArray(parsed.reminders)) {
        const validRem = parsed.reminders
          .filter(
            (r): r is ReminderItem =>
              Boolean(r) &&
              typeof (r as ReminderItem).id === 'string' &&
              typeof (r as ReminderItem).task === 'string' &&
              typeof (r as ReminderItem).dueAt === 'number'
          )
          .slice(0, 200);
        if (validRem.length > 0) {
          setReminders(validRem);
          importedPrefs = true;
        }
      }
      if (importedChats > 0) {
        showToast(
          `Restored ${importedChats} chat${importedChats === 1 ? '' : 's'}${importedMemory || importedPrefs ? ' & preferences' : ''}.`,
          'ok'
        );
      } else if (importedMemory || importedPrefs) {
        showToast('Preferences & memory restored.', 'ok');
      } else {
        showToast('No valid chats or settings found in that backup.', 'error');
      }
    } catch {
      showToast('Could not read backup file. Please choose a valid JSON export.', 'error');
    }
  };

  const handleSaveVoiceChat = useCallback(
    (
      turns: VoiceTranscriptTurn[],
      _durationSec: number,
      voiceId: LiveVoiceId
    ) => {
      const cleanTurns = turns.filter((t) => t.text.trim().length > 0);
      if (cleanTurns.length === 0) return;

      const now = Date.now();
      const firstUser = cleanTurns.find((t) => t.role === 'user');
      const voiceLabel = getLiveVoiceOption(voiceId).name;
      const baseTitle = firstUser
        ? deriveTitle(firstUser.text, 0)
        : `Voice chat (${voiceLabel})`;

      const messages: ChatMessage[] = cleanTurns.map((t, idx) => ({
        id: `${createId()}_${idx}`,
        role: t.role,
        text: t.text,
        createdAt: t.createdAt || now,
      }));

      // Learn durable preferences/facts spoken during live voice too
      const userSpeechAll = cleanTurns
        .filter((t) => t.role === 'user')
        .map((t) => t.text.trim())
        .filter(Boolean);
      const userFacts = userSpeechAll.flatMap((t) => extractSmartMemoryFromMessage(t));
      if (userFacts.length > 0) {
        setMemoryFacts((prev) => mergeUniqueFacts(prev, userFacts));
      }
      if (userSpeechAll.length > 0) {
        extractMemoryInBackground(userSpeechAll.join('\n'));
      }

      const voiceConv: Conversation = {
        id: createId(),
        title: baseTitle,
        createdAt: cleanTurns[0]?.createdAt || now,
        updatedAt: now,
        messages,
        personaId: activeConversation?.personaId ?? 'assistant',
        customInstruction: activeConversation?.customInstruction ?? '',
        thinkingLevel: activeConversation?.thinkingLevel ?? 'low',
        isVoiceCall: true,
      };

      setConversations((prev) => [
        voiceConv,
        ...prev.filter((c) => c.messages.length > 0),
      ]);
      setActiveId(voiceConv.id);
      autoScrollRef.current = true;
    },
    [
      activeConversation?.customInstruction,
      activeConversation?.personaId,
      activeConversation?.thinkingLevel,
      extractMemoryInBackground,
    ]
  );

  const messages = activeConversation?.messages ?? [];

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-white dark:bg-[#0d1117] text-slate-900 dark:text-slate-100">
      <ChatSidebar
        conversations={conversations}
        activeId={activeConversation?.id ?? null}
        open={sidebarOpen}
        darkMode={darkMode}
        uiLang={uiLang}
        folderMap={folderMap}
        projects={projects}
        chatProjectMap={chatProjectMap}
        activeProjectId={activeProjectId}
        onSelectProject={setActiveProjectId}
        onOpenNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onEditProject={(proj) => {
          setEditingProject(proj);
          setProjectModalOpen(true);
        }}
        onSetChatProject={handleSetChatProject}
        onToggleTheme={toggleTheme}
        onCloseMobile={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onRenameChat={handleRenameChat}
        onTogglePinChat={handleTogglePinChat}
        onSetChatFolder={handleSetChatFolder}
        onDeleteChat={requestDeleteChat}
      />

      <main className="flex-1 min-w-0 flex flex-col h-full relative bg-white dark:bg-[#0d1117]">
        {/* Minimalist Professional Header */}
        <header className="min-h-14 pt-[env(safe-area-inset-top)] shrink-0 px-3 sm:px-5 flex items-center justify-between border-b border-slate-200/50 dark:border-slate-800/60 bg-white/85 dark:bg-[#0d1117]/85 backdrop-blur-md no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={t.toggleSidebar}
              title={t.toggleSidebar}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>

            <h1 className="font-display text-[20px] font-medium tracking-[-0.025em] text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 select-none">
              Mariana
            </h1>

            {activeConversation &&
              chatProjectMap[activeConversation.id] &&
              (() => {
                const proj = projects.find((p) => p.id === chatProjectMap[activeConversation.id]);
                if (!proj) return null;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProject(proj);
                      setProjectModalOpen(true);
                    }}
                    className="hidden sm:inline-flex items-center gap-1.5 px-2 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer max-w-[140px] truncate"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${getProjectDotClass(proj.color)}`} />
                    <span className="truncate">{proj.name}</span>
                  </button>
                );
              })()}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setRemindersModalOpen(true)}
              aria-label={uiLang === 'ur' ? 'یاد دہانیاں' : uiLang === 'ps' ? 'یادونې' : 'Reminders'}
              title={uiLang === 'ur' ? 'یاد دہانیاں اور الارم' : uiLang === 'ps' ? 'یادونې او الارم' : 'Reminders & Alarm Calls'}
              className="relative h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <Bell className="w-[17px] h-[17px]" strokeWidth={1.75} />
              {activeReminderCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0d1117]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              aria-label={t.newChat}
              title={t.newChat}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <SquarePen className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settings}
              title={t.settings}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <Settings className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Open Calm Conversation Canvas */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto chat-scrollbar print-canvas"
        >
          {messages.length === 0 ? (
            <div className="min-h-full flex flex-col items-center justify-center px-5 py-10">
              <div className="w-full max-w-xl text-center" dir={t.dir}>
                <h2
                  className="font-display text-[2rem] sm:text-[2.45rem] font-normal tracking-[-0.028em] leading-[1.16] text-slate-900 dark:text-slate-100 mb-2"
                  style={{ textWrap: 'balance' }}
                >
                  {personalization.nickname.trim()
                    ? t.greetingNamed(personalization.nickname.trim())
                    : t.greetingAnon}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                  {t.homePrompt}
                </p>

                <div
                  key={focusSetIndex}
                  className="flex flex-wrap items-center justify-center gap-2 animate-chip-set"
                >
                  {FOCUS_MODE_SETS[focusSetIndex].map((mode) => {
                    const active = activeConversation?.focusMode === mode.id;
                    const IconMap: Record<FocusMode, React.ComponentType<{ className?: string }>> = {
                      coding: Code2,
                      study: GraduationCap,
                      photo: ScanEye,
                      song: Music2,
                      writing: PenLine,
                      security: ShieldCheck,
                      research: Search,
                      business: Briefcase,
                      translate: Languages,
                      summarize: FileSearch,
                      brainstorm: Lightbulb,
                      interview: MessageSquareQuote,
                      email: Mail,
                      design: Palette,
                      fitness: CalendarCheck,
                    };
                    const ColorMap: Record<FocusMode, string> = {
                      coding: 'text-sky-600 dark:text-sky-400',
                      study: 'text-indigo-600 dark:text-indigo-400',
                      photo: 'text-emerald-600 dark:text-emerald-400',
                      song: 'text-rose-600 dark:text-rose-400',
                      writing: 'text-amber-600 dark:text-amber-400',
                      security: 'text-cyan-600 dark:text-cyan-400',
                      research: 'text-violet-600 dark:text-violet-400',
                      business: 'text-blue-600 dark:text-blue-400',
                      translate: 'text-teal-600 dark:text-teal-400',
                      summarize: 'text-orange-600 dark:text-orange-400',
                      brainstorm: 'text-amber-500 dark:text-amber-400',
                      interview: 'text-indigo-600 dark:text-indigo-400',
                      email: 'text-sky-600 dark:text-sky-400',
                      design: 'text-fuchsia-600 dark:text-fuchsia-400',
                      fitness: 'text-emerald-600 dark:text-emerald-400',
                    };
                    const Icon = IconMap[mode.id];
                    const iconColor = ColorMap[mode.id];

                    return (
                      <button
                        key={mode.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (!activeConversation) return;
                          const id = activeConversation.id;
                          const nextMode: FocusMode | undefined = active
                            ? undefined
                            : mode.id;
                          setConversations((prev) =>
                            prev.map((c) =>
                              c.id === id ? { ...c, focusMode: nextMode } : c
                            )
                          );
                          if (mode.id === 'photo' && nextMode === 'photo') {
                            setPhotoPickerTrigger((n) => n + 1);
                          } else {
                            setFocusTrigger((n) => n + 1);
                          }
                        }}
                        className={`h-9 px-3.5 rounded-xl border text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-slate-500 ${
                          active
                            ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                            : 'border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-[#18202c]'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? 'text-current' : iconColor
                          }`}
                        />
                        {t.focusLabels[mode.id] ?? mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-8 space-y-8">
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;
                const isUser = msg.role === 'user';

                if (isUser) {
                  const userPhotos = getMessageImages(msg).filter((p) =>
                    isSafeImagePreviewUrl(p.previewUrl)
                  );
                  const isEditingThis = editingMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className="group flex flex-col items-end gap-1"
                    >
                      {isEditingThis ? (
                        <div className="w-full max-w-[88%] rounded-2xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#131922] p-3 space-y-2.5 shadow-sm">
                          <textarea
                            dir="auto"
                            rows={Math.min(6, Math.max(2, editDraft.split('\n').length))}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingMsgId(null);
                                setEditDraft('');
                              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault();
                                handleSaveEditMessage(msg.id, editDraft);
                              }
                            }}
                            className="w-full bg-transparent text-[0.9375rem] leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none resize-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditDraft('');
                              }}
                              className="h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                            <button
                              type="button"
                              disabled={!editDraft.trim() || isStreaming}
                              onClick={() => handleSaveEditMessage(msg.id, editDraft)}
                              className="h-8 px-3.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40 cursor-pointer"
                            >
                              {t.saveAndSend}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-[82%] rounded-[22px] px-4.5 py-2.5 bg-[#f3f4f6] dark:bg-[#1d2532] text-slate-900 dark:text-slate-100 space-y-2">
                            {userPhotos.length > 0 && (
                              <div
                                className={`grid gap-2 ${
                                  userPhotos.length === 1
                                    ? 'grid-cols-1'
                                    : 'grid-cols-2'
                                }`}
                              >
                                {userPhotos.map((photo, pIdx) => (
                                  <button
                                    key={`${photo.name}-${pIdx}`}
                                    type="button"
                                    onClick={() => setLightboxPhoto(photo)}
                                    aria-label={`Inspect ${photo.name}`}
                                    className="rounded-xl overflow-hidden bg-black/10 cursor-zoom-in block"
                                  >
                                    <img
                                      src={photo.previewUrl}
                                      alt={photo.name}
                                      referrerPolicy="no-referrer"
                                      className={`w-full object-cover ${
                                        userPhotos.length === 1
                                          ? 'max-h-64 object-contain'
                                          : 'h-32'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                            {msg.files && msg.files.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.files.map((doc, dIdx) => (
                                  <div
                                    key={`${doc.name}-${dIdx}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-200"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                    <span className="truncate max-w-[180px] font-medium">
                                      {doc.name}
                                    </span>
                                    {doc.sizeBytes ? (
                                      <span className="text-[10px] text-slate-400 font-mono-tabular">
                                        {formatFileSize(doc.sizeBytes)}
                                      </span>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            )}
                            {msg.text && (
                              <p
                                dir="auto"
                                className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap break-words"
                              >
                                {msg.text}
                              </p>
                            )}
                          </div>
                          {!isStreaming && msg.text && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditDraft(msg.text);
                              }}
                              aria-label={t.edit}
                              title={t.edit}
                              className="h-6 px-1.5 rounded-md text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 opacity-55 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer no-print"
                            >
                              <Pencil className="w-3 h-3" />
                              {t.edit}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                }

                const streamingThis = isStreaming && isLast;
                const { cleanText: displayedText } = msg.isError
                  ? { cleanText: msg.text }
                  : stripMoodMarker(msg.text, streamingThis);
                const pending = streamingThis && !displayedText && !msg.isError;
                const showThought = Boolean(expandedThoughts[msg.id]);

                return (
                  <div key={msg.id} className="flex flex-col items-start gap-1">
                    <div className="w-full min-w-0">

                      {msg.thoughtSummary && (
                        <div className="mb-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThoughts((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showThought ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                            {t.analysisNotes}
                          </button>
                          {showThought && (
                            <div className="mt-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                              {msg.thoughtSummary}
                            </div>
                          )}
                        </div>
                      )}

                      {pending ? (
                        <div className="space-y-2 py-1" aria-live="polite">
                          <p className="text-xs text-slate-400 dark:text-slate-500 font-mono-tabular">
                            {msg.researchStage
                              ? msg.researchStage
                              : msg.usedDeepResearch
                              ? t.researchingDeeply
                              : msg.depthUsed === 'high'
                              ? t.thinkingDeeply
                              : t.thinking}
                            {streamElapsedSec > 0 ? ` · ${streamElapsedSec}s` : ''}
                          </p>
                          <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                          <div className="h-3.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                        </div>
                      ) : msg.isError ? (
                        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{msg.text}</span>
                          </div>
                          {isLast && !isStreaming && (
                            <button
                              type="button"
                              onClick={() => handleRegenerateWithLevel()}
                              className="shrink-0 h-7 px-2.5 rounded-lg bg-red-100/90 dark:bg-red-900/50 hover:bg-red-200/90 dark:hover:bg-red-800/70 text-xs font-medium text-red-800 dark:text-red-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <RotateCw className="w-3 h-3" />
                              {t.retry}
                            </button>
                          )}
                        </div>
                      ) : (
                        <MarkdownMessage content={displayedText} sources={msg.sources} uiLang={uiLang} />
                      )}
                    </div>

                    {!pending && (displayedText || (msg.sources && msg.sources.length > 0)) && (
                      <div className="flex items-center gap-1.5 flex-wrap -ml-1.5 pt-0.5 no-print">
                        {msg.sources && msg.sources.length > 0 && (
                          <SourcesControl sources={msg.sources} />
                        )}
                        {displayedText && (
                        <>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="h-7 px-2 rounded-lg text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              {t.copied}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              {t.copy}
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg)}
                          className="h-7 px-2 rounded-lg text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {ttsLoadingId === msg.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 animate-spin" />
                              {t.loading}
                            </>
                          ) : speakingId === msg.id ? (
                            <>
                              <VolumeX className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              {t.stop}
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              {t.read}
                            </>
                          )}
                        </button>

                        {isLast && !isStreaming && msg.depthUsed !== 'high' && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateWithLevel('high', false)}
                            className="h-7 px-2 rounded-lg text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-sky-600 dark:hover:text-sky-400 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            {t.deeper}
                          </button>
                        )}

                        {isLast && !isStreaming && !msg.usedDeepResearch && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateWithLevel('high', true)}
                            className="h-7 px-2 rounded-lg text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Telescope className="w-3.5 h-3.5" />
                            {t.research}
                          </button>
                        )}

                        {isLast && !isStreaming && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateWithLevel()}
                            className="h-7 px-2 rounded-lg text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            {t.retry}
                          </button>
                        )}

                        {isLast && !isStreaming && activeConversation?.isVoiceCall && (
                          <button
                            type="button"
                            onClick={() => {
                              const recent = messages
                                .filter((m) => !m.isError && m.text.trim())
                                .slice(-8)
                                .map(
                                  (m) =>
                                    `${m.role === 'user' ? 'User' : 'Mariana'}: ${m.text.trim().slice(0, 260)}`
                                )
                                .join('\n');
                              setResumeVoiceContext(recent);
                              setLiveVoiceOpen(true);
                            }}
                            className="h-7 px-2 rounded-lg text-xs text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <AudioLines className="w-3.5 h-3.5" />
                            {t.resumeVoice}
                          </button>
                        )}
                        </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Jump to Latest */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label="Scroll to latest message"
            className="absolute bottom-28 right-5 z-20 h-9 w-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md inline-flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer no-print"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}

        <ComposerBar
          disabled={!activeConversation}
          isStreaming={isStreaming}
          uiLang={uiLang}
          thinkingLevel={activeConversation?.thinkingLevel ?? defaultThinkingLevel}
          webSearchEnabled={Boolean(activeConversation?.webSearchEnabled)}
          deepResearchEnabled={Boolean(
            activeConversation?.deepResearchEnabled ||
              activeConversation?.focusMode === 'research'
          )}
          placeholderOverride={
            activeConversation?.focusMode
              ? t.focusPlaceholders[activeConversation.focusMode]
              : undefined
          }
          photoPickerTrigger={photoPickerTrigger}
          focusTrigger={focusTrigger}
          onThinkingChange={(level) => {
            if (!activeConversation) return;
            const id = activeConversation.id;
            setConversations((prev) =>
              prev.map((c) => (c.id === id ? { ...c, thinkingLevel: level } : c))
            );
          }}
          onToggleWebSearch={() => {
            if (!activeConversation) return;
            const id = activeConversation.id;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === id
                  ? { ...c, webSearchEnabled: !c.webSearchEnabled }
                  : c
              )
            );
          }}
          onToggleDeepResearch={() => {
            if (!activeConversation) return;
            const id = activeConversation.id;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== id) return c;
                const currentlyOn = Boolean(
                  c.deepResearchEnabled || c.focusMode === 'research'
                );
                return {
                  ...c,
                  deepResearchEnabled: !currentlyOn,
                  focusMode:
                    currentlyOn && c.focusMode === 'research'
                      ? undefined
                      : c.focusMode,
                };
              })
            );
          }}
          onSend={handleSend}
          onStop={handleStop}
          onOpenLiveVoice={() => {
            setResumeVoiceContext('');
            setLiveVoiceOpen(true);
          }}
        />
      </main>

      <SettingsDrawer
        open={settingsOpen}
        darkMode={darkMode}
        uiLang={uiLang}
        onUiLangChange={setUiLang}
        liveVoice={liveVoice}
        personaId={activeConversation?.personaId ?? 'assistant'}
        customInstruction={activeConversation?.customInstruction ?? ''}
        defaultThinkingLevel={defaultThinkingLevel}
        defaultWebSearch={defaultWebSearch}
        memoryFacts={memoryFacts}
        personalization={personalization}
        canDeleteCurrentChat={Boolean(activeConversation && messages.length > 0)}
        canExportCurrentChat={Boolean(activeConversation && messages.length > 0)}
        authUser={
          authUser
            ? {
                uid: authUser.uid,
                displayName: authUser.displayName,
                email: authUser.email,
                photoURL: authUser.photoURL,
              }
            : null
        }
        authReady={authReady}
        syncState={syncState}
        syncError={syncError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSyncNow={handleSyncNow}
        onClose={() => setSettingsOpen(false)}
        onToggleTheme={toggleTheme}
        onLiveVoiceChange={setLiveVoice}
        onPersonaChange={(personaId) => {
          if (!activeConversation) return;
          const id = activeConversation.id;
          setConversations((prev) =>
            prev.map((c) => (c.id === id ? { ...c, personaId } : c))
          );
        }}
        onCustomInstructionChange={(customInstruction) => {
          if (!activeConversation) return;
          const id = activeConversation.id;
          setConversations((prev) =>
            prev.map((c) => (c.id === id ? { ...c, customInstruction } : c))
          );
        }}
        onDefaultThinkingLevelChange={(level) => {
          setDefaultThinkingLevel(level);
          if (activeConversation && activeConversation.messages.length === 0) {
            const id = activeConversation.id;
            setConversations((prev) =>
              prev.map((c) => (c.id === id ? { ...c, thinkingLevel: level } : c))
            );
          }
        }}
        onToggleDefaultWebSearch={() => {
          setDefaultWebSearch((prev) => {
            const next = !prev;
            if (activeConversation && activeConversation.messages.length === 0) {
              const id = activeConversation.id;
              setConversations((list) =>
                list.map((c) => (c.id === id ? { ...c, webSearchEnabled: next } : c))
              );
            }
            return next;
          });
        }}
        onPersonalizationChange={setPersonalization}
        onAddMemoryFact={(fact) =>
          setMemoryFacts((prev) => mergeUniqueFacts(prev, [fact]))
        }
        onRemoveMemoryFact={(index) =>
          setMemoryFacts((prev) => prev.filter((_, i) => i !== index))
        }
        onClearMemory={() => setMemoryFacts([])}
        onScanPastChats={handleScanPastChats}
        memoryScanning={memoryScanning}
        onExportText={handleExportText}
        onPrintPdf={handlePrintPdf}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onDeleteCurrentChat={() => {
          if (!activeConversation) return;
          requestDeleteChat(activeConversation.id);
        }}
        onClearAllChats={handleClearAllChats}
      />

      <PhotoLightbox
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
      />

      <LiveVoiceModal
        open={liveVoiceOpen}
        voice={liveVoice}
        uiLang={uiLang}
        memoryText={formattedMemory}
        personalizationText={formattedPersonalization}
        resumeContext={resumeVoiceContext}
        onVoiceChange={setLiveVoice}
        onSaveVoiceChat={handleSaveVoiceChat}
        finishRef={liveVoiceFinishRef}
        onClose={() => {
          setLiveVoiceOpen(false);
          setResumeVoiceContext('');
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-medium shadow-lg border no-print ${
            toast.kind === 'error'
              ? 'bg-red-600 border-red-500 text-white'
              : 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}

      <ProjectModal
        open={projectModalOpen}
        editing={editingProject}
        uiLang={uiLang}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
      />

      <RemindersModal
        open={remindersModalOpen}
        reminders={reminders}
        prefs={reminderPrefs}
        uiLang={uiLang}
        onClose={() => setRemindersModalOpen(false)}
        onCreate={handleCreateReminder}
        onMarkDone={handleReminderDone}
        onDelete={handleDeleteReminder}
        onTestCall={(sample) => setRingingReminder(sample)}
        onPrefsChange={setReminderPrefs}
      />

      <ReminderCallModal
        reminder={ringingReminder}
        prefs={reminderPrefs}
        uiLang={uiLang}
        voiceId={liveVoice}
        voiceGender={getLiveVoiceOption(liveVoice).gender}
        nickname={personalization.nickname}
        onMarkDone={handleReminderDone}
        onSnooze={handleReminderSnooze}
        onDismiss={handleReminderDismiss}
        onStartLiveCall={(item) => {
          handleReminderDone(item.id);
          setResumeVoiceContext(
            `You just called the user to remind them about: "${item.task}". Speak ONE very short, warm, natural sentence reminding them about this task, then naturally listen and have a live conversation. If they say OK, thanks, or bye, say a brief warm goodbye.`
          );
          setLiveVoiceOpen(true);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteChatId)}
        dir={uiLang === 'ur' || uiLang === 'ps' ? 'rtl' : 'ltr'}
        title={
          uiLang === 'ur'
            ? 'چیٹ ڈیلیٹ کریں؟'
            : uiLang === 'ps'
            ? 'چیټ ډیلیټ کړئ؟'
            : 'Delete chat?'
        }
        description={(() => {
          const title =
            conversations.find((c) => c.id === pendingDeleteChatId)?.title ||
            (uiLang === 'ur' ? 'اس چیٹ' : uiLang === 'ps' ? 'دا چیټ' : 'this chat');
          if (uiLang === 'ur') return `کیا آپ واقعی "${title}" کو مستقل طور پر ڈیلیٹ کرنا چاہتے ہیں؟`;
          if (uiLang === 'ps') return `آیا تاسو غواړئ "${title}" د تل لپاره ډیلیټ کړئ؟`;
          return `Are you sure you want to permanently delete "${title}"?`;
        })()}
        cancelLabel={uiLang === 'ur' ? 'منسوخ' : uiLang === 'ps' ? 'لغوه' : 'Cancel'}
        confirmLabel={uiLang === 'ur' ? 'ڈیلیٹ' : uiLang === 'ps' ? 'ډیلیټ' : 'Delete'}
        onCancel={() => setPendingDeleteChatId(null)}
        onConfirm={() => {
          if (!pendingDeleteChatId) return;
          const id = pendingDeleteChatId;
          setPendingDeleteChatId(null);
          handleDeleteChat(id);
        }}
      />

      <OfflineIndicator uiLang={uiLang} />
    </div>
  );
}
