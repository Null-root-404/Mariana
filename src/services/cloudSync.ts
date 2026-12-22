import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  ChatMessage,
  Conversation,
  FocusMode,
  LiveVoiceId,
  PersonaId,
  PersonalizationProfile,
  PersonalizationTrait,
  ThinkingLevel,
} from '../types/chat';

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
const VALID_VOICES = new Set<LiveVoiceId>([
  'despina',
  'sulafat',
  'achernar',
  'algieba',
  'charon',
  'achird',
]);
const VALID_THINKING = new Set<ThinkingLevel>(['low', 'medium', 'high']);
const VALID_PERSONAS = new Set<PersonaId>([
  'assistant',
  'concise',
  'tutor',
  'coder',
  'custom',
]);
const VALID_TRAITS = new Set<PersonalizationTrait>([
  'warm',
  'concise',
  'analytical',
  'encouraging',
  'direct',
  'creative',
]);

export interface SyncedSettingsPayload {
  darkMode: boolean;
  liveVoice: LiveVoiceId;
  defaultThinkingLevel: ThinkingLevel;
  defaultWebSearch: boolean;
  personalization: PersonalizationProfile;
  memoryFacts: string[];
}

export interface CloudSnapshot {
  settings: SyncedSettingsPayload | null;
  settingsExists: boolean;
  conversations: Conversation[];
  conversationMeta: Map<string, { createdAtMs: number; createdAt: Timestamp | null }>;
}

export function isValidDocId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_RE.test(id);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function clampString(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.length > max ? val.slice(0, max) : val;
}

function sanitizeMessagesForCloud(messages: ChatMessage[]): Array<Record<string, unknown>> {
  const bounded = messages.slice(-200);
  // Dynamically keep total payload safely well below Firestore's 1 MiB document cap
  let remainingTextBudget = 450_000;
  return bounded.map((m) => {
    const rawText = typeof m.text === 'string' ? m.text : '';
    const perMsgCap = Math.min(20_000, Math.max(200, remainingTextBudget));
    const safeText = rawText.length > perMsgCap ? `${rawText.slice(0, perMsgCap)}…` : rawText;
    remainingTextBudget = Math.max(0, remainingTextBudget - safeText.length);

    const out: Record<string, unknown> = {
      id: isValidDocId(m.id) ? m.id : `m_${Math.max(0, Math.round(m.createdAt || Date.now())).toString(36)}`,
      role: m.role === 'assistant' ? 'assistant' : 'user',
      text: safeText,
      createdAt: Number.isFinite(m.createdAt) && m.createdAt >= 0 ? Math.round(m.createdAt) : Date.now(),
    };
    if (typeof m.thoughtSummary === 'string' && m.thoughtSummary.trim()) {
      out.thoughtSummary = m.thoughtSummary.slice(0, 4000);
    }
    if (m.depthUsed && VALID_THINKING.has(m.depthUsed)) {
      out.depthUsed = m.depthUsed;
    }
    if (Array.isArray(m.sources) && m.sources.length > 0) {
      out.sources = m.sources
        .slice(0, 12)
        .filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
        .map((s) => ({
          title: clampString(s.title, 180, 'Source'),
          url: clampString(s.url, 500),
          ...(typeof s.source === 'string' ? { source: clampString(s.source, 60) } : {}),
        }));
    }
    if (m.usedWebSearch) out.usedWebSearch = true;
    if (m.usedDeepResearch) out.usedDeepResearch = true;
    if (m.isError) out.isError = true;
    // Strip binary image/PDF data; store lightweight attachment labels only
    const imgCount = Array.isArray(m.images)
      ? m.images.length
      : m.image
      ? 1
      : 0;
    if (imgCount > 0) {
      out.attachmentNote = imgCount === 1 ? 'Photo attached locally' : `${imgCount} photos attached locally`;
    }
    if (Array.isArray(m.files) && m.files.length > 0) {
      out.files = m.files.slice(0, 3).map((f) => ({
        name: clampString(f.name, 120, 'file'),
        mimeType: clampString(f.mimeType, 80, 'application/octet-stream'),
        ...(typeof f.sizeBytes === 'number' && Number.isFinite(f.sizeBytes) ? { sizeBytes: f.sizeBytes } : {}),
      }));
    }
    return out;
  });
}

function hydrateMessagesFromCloud(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m) => ({
      id: typeof m.id === 'string' ? m.id : `m_${Date.now().toString(36)}`,
      role: m.role === 'assistant' ? 'assistant' : 'user',
      text: typeof m.text === 'string' ? m.text : '',
      createdAt: typeof m.createdAt === 'number' && Number.isFinite(m.createdAt) ? m.createdAt : Date.now(),
      ...(typeof m.thoughtSummary === 'string' ? { thoughtSummary: m.thoughtSummary } : {}),
      ...(typeof m.depthUsed === 'string' && VALID_THINKING.has(m.depthUsed as ThinkingLevel)
        ? { depthUsed: m.depthUsed as ThinkingLevel }
        : {}),
      ...(Array.isArray(m.sources)
        ? {
            sources: m.sources
              .filter(
                (s): s is { title?: string; url?: string; source?: string } =>
                  Boolean(s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
              )
              .map((s) => ({
                title: String(s.title || 'Source'),
                url: String(s.url),
                ...(typeof s.source === 'string' ? { source: s.source } : {}),
              })),
          }
        : {}),
      ...(m.usedWebSearch === true ? { usedWebSearch: true } : {}),
      ...(m.usedDeepResearch === true ? { usedDeepResearch: true } : {}),
      ...(m.isError === true ? { isError: true } : {}),
      ...(Array.isArray(m.files)
        ? {
            files: m.files
              .filter((f): f is { name?: string; mimeType?: string; sizeBytes?: number } =>
                Boolean(f && typeof f === 'object')
              )
              .map((f) => ({
                name: String(f.name || 'file'),
                mimeType: String(f.mimeType || 'application/octet-stream'),
                ...(typeof f.sizeBytes === 'number' ? { sizeBytes: f.sizeBytes } : {}),
              })),
          }
        : {}),
    }));
}

export function computeSettingsHash(s: SyncedSettingsPayload): string {
  return JSON.stringify({
    d: s.darkMode,
    v: s.liveVoice,
    t: s.defaultThinkingLevel,
    w: s.defaultWebSearch,
    p: s.personalization,
    m: s.memoryFacts,
  });
}

export function computeConversationHash(c: Conversation): string {
  const last = c.messages[c.messages.length - 1];
  return JSON.stringify({
    t: c.title,
    p: c.personaId,
    ci: c.customInstruction,
    tl: c.thinkingLevel,
    w: Boolean(c.webSearchEnabled),
    dr: Boolean(c.deepResearchEnabled),
    pin: Boolean(c.pinned),
    fm: c.focusMode ?? '',
    u: c.updatedAt,
    mc: c.messages.length,
    lt: last ? `${last.id}:${last.text.length}:${last.sources?.length ?? 0}:${last.isError ? 1 : 0}` : '',
  });
}

export async function fetchCloudSnapshot(uid: string): Promise<CloudSnapshot> {
  if (!isValidDocId(uid)) {
    return {
      settings: null,
      settingsExists: false,
      conversations: [],
      conversationMeta: new Map(),
    };
  }

  let settings: SyncedSettingsPayload | null = null;
  let settingsExists = false;
  const settingsPath = `users/${uid}/profile/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'settings'));
    if (snap.exists()) {
      settingsExists = true;
      const d = snap.data();
      const rawVoice = typeof d.liveVoice === 'string' ? d.liveVoice : 'despina';
      const rawThinking = typeof d.defaultThinkingLevel === 'string' ? d.defaultThinkingLevel : 'low';
      const traits = Array.isArray(d.traits)
        ? d.traits.filter((t): t is PersonalizationTrait => typeof t === 'string' && VALID_TRAITS.has(t as PersonalizationTrait)).slice(0, 6)
        : [];
      const memoryFacts = Array.isArray(d.memoryFacts)
        ? d.memoryFacts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).map((f) => f.trim().slice(0, 200)).slice(0, 40)
        : [];
      settings = {
        darkMode: Boolean(d.darkMode),
        liveVoice: VALID_VOICES.has(rawVoice as LiveVoiceId) ? (rawVoice as LiveVoiceId) : 'despina',
        defaultThinkingLevel: VALID_THINKING.has(rawThinking as ThinkingLevel)
          ? (rawThinking as ThinkingLevel)
          : 'low',
        defaultWebSearch: Boolean(d.defaultWebSearch),
        personalization: {
          nickname: clampString(d.nickname, 80),
          roleOrField: clampString(d.roleOrField, 120),
          traits,
          notes: clampString(d.notes, 600),
        },
        memoryFacts,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const conversations: Conversation[] = [];
  const conversationMeta = new Map<string, { createdAtMs: number; createdAt: Timestamp | null }>();
  const listPath = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      const personaRaw = typeof d.personaId === 'string' ? d.personaId : 'assistant';
      const thinkRaw = typeof d.thinkingLevel === 'string' ? d.thinkingLevel : 'low';
      const createdAtMs =
        typeof d.createdAtMs === 'number' && Number.isFinite(d.createdAtMs)
          ? d.createdAtMs
          : Date.now();
      const updatedAtMs =
        typeof d.updatedAtMs === 'number' && Number.isFinite(d.updatedAtMs)
          ? d.updatedAtMs
          : createdAtMs;
      conversationMeta.set(docSnap.id, {
        createdAtMs,
        createdAt: (d.createdAt as Timestamp | undefined) ?? null,
      });
      conversations.push({
        id: docSnap.id,
        title: clampString(d.title, 200, 'New chat'),
        createdAt: createdAtMs,
        updatedAt: updatedAtMs,
        messages: hydrateMessagesFromCloud(d.messages),
        personaId: VALID_PERSONAS.has(personaRaw as PersonaId)
          ? (personaRaw as PersonaId)
          : 'assistant',
        customInstruction: clampString(d.customInstruction, 2000),
        thinkingLevel: VALID_THINKING.has(thinkRaw as ThinkingLevel)
          ? (thinkRaw as ThinkingLevel)
          : 'low',
        webSearchEnabled: Boolean(d.webSearchEnabled),
        deepResearchEnabled: Boolean(d.deepResearchEnabled),
        pinned: Boolean(d.pinned),
        isVoiceCall: Boolean(d.isVoiceCall),
        ...(typeof d.focusMode === 'string' && d.focusMode.trim()
          ? { focusMode: clampString(d.focusMode, 32) as FocusMode }
          : {}),
      });
    }
    conversations.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, listPath);
  }

  return { settings, settingsExists, conversations, conversationMeta };
}

export async function upsertCloudSettings(
  uid: string,
  payload: SyncedSettingsPayload,
  existsAlready: boolean
): Promise<void> {
  if (!isValidDocId(uid)) return;
  const path = `users/${uid}/profile/settings`;
  const ref = doc(db, 'users', uid, 'profile', 'settings');
  const fields = {
    darkMode: Boolean(payload.darkMode),
    liveVoice: VALID_VOICES.has(payload.liveVoice) ? payload.liveVoice : 'despina',
    defaultThinkingLevel: VALID_THINKING.has(payload.defaultThinkingLevel)
      ? payload.defaultThinkingLevel
      : 'low',
    defaultWebSearch: Boolean(payload.defaultWebSearch),
    nickname: clampString(payload.personalization.nickname.trim(), 80),
    roleOrField: clampString(payload.personalization.roleOrField.trim(), 120),
    traits: payload.personalization.traits
      .filter((t): t is PersonalizationTrait => typeof t === 'string' && VALID_TRAITS.has(t))
      .slice(0, 6),
    notes: clampString(payload.personalization.notes.trim(), 600),
    memoryFacts: payload.memoryFacts
      .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      .map((f) => f.trim().slice(0, 200))
      .slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsAlready) {
      await updateDoc(ref, fields);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function upsertCloudConversation(
  uid: string,
  conv: Conversation,
  knownExists: boolean
): Promise<void> {
  if (!isValidDocId(uid) || !isValidDocId(conv.id)) return;
  if (conv.messages.length === 0) return;

  const path = `users/${uid}/conversations/${conv.id}`;
  const ref = doc(db, 'users', uid, 'conversations', conv.id);
  const title = clampString((conv.title || 'New chat').trim(), 200, 'New chat');
  const commonFields = {
    title,
    personaId: VALID_PERSONAS.has(conv.personaId) ? conv.personaId : 'assistant',
    customInstruction: clampString(conv.customInstruction || '', 2000),
    thinkingLevel: VALID_THINKING.has(conv.thinkingLevel) ? conv.thinkingLevel : 'low',
    webSearchEnabled: Boolean(conv.webSearchEnabled),
    deepResearchEnabled: Boolean(conv.deepResearchEnabled),
    pinned: Boolean(conv.pinned),
    isVoiceCall: Boolean(conv.isVoiceCall),
    focusMode: clampString(conv.focusMode || '', 32),
    updatedAtMs: Math.max(0, Math.round(conv.updatedAt || Date.now())),
    messages: sanitizeMessagesForCloud(conv.messages),
    updatedAt: serverTimestamp(),
  };

  try {
    if (knownExists) {
      await updateDoc(ref, commonFields);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...commonFields,
        createdAtMs: Math.max(0, Math.round(conv.createdAt || Date.now())),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      knownExists ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteCloudConversation(
  uid: string,
  conversationId: string
): Promise<void> {
  if (!isValidDocId(uid) || !isValidDocId(conversationId)) return;
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllCloudConversations(
  uid: string,
  conversationIds: string[]
): Promise<void> {
  if (!isValidDocId(uid)) return;
  const validIds = conversationIds.filter((id) => isValidDocId(id));
  if (validIds.length === 0) return;

  const path = `users/${uid}/conversations`;
  try {
    for (let i = 0; i < validIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of validIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, 'conversations', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function mergeConversations(
  localList: Conversation[],
  cloudList: Conversation[]
): { merged: Conversation[]; toPush: Conversation[] } {
  const localMap = new Map<string, Conversation>();
  for (const c of localList) {
    if (c.messages.length > 0 && isValidDocId(c.id)) {
      localMap.set(c.id, c);
    }
  }
  const cloudMap = new Map<string, Conversation>();
  for (const c of cloudList) {
    if (isValidDocId(c.id)) {
      cloudMap.set(c.id, c);
    }
  }

  const allIds = new Set<string>([...localMap.keys(), ...cloudMap.keys()]);
  const merged: Conversation[] = [];
  const toPush: Conversation[] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const cloud = cloudMap.get(id);
    if (local && !cloud) {
      merged.push(local);
      toPush.push(local);
    } else if (!local && cloud) {
      merged.push(cloud);
    } else if (local && cloud) {
      if (local.updatedAt > cloud.updatedAt + 1000) {
        merged.push(local);
        toPush.push(local);
      } else {
        // Preserve local image previews/data for messages with matching IDs
        const localMsgById = new Map(local.messages.map((m) => [m.id, m]));
        const hydratedMessages = cloud.messages.map((cm) => {
          const lm = localMsgById.get(cm.id);
          if (!lm) return cm;
          return {
            ...cm,
            ...(lm.image ? { image: lm.image } : {}),
            ...(lm.images ? { images: lm.images } : {}),
            ...(lm.files ? { files: lm.files } : {}),
          };
        });
        merged.push({ ...cloud, messages: hydratedMessages });
      }
    }
  }

  merged.sort((a, b) => b.updatedAt - a.updatedAt);
  return { merged, toPush };
}
