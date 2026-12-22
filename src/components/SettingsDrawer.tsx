import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Brain,
  Check,
  ChevronDown,
  Cloud,
  Download,
  FileText,
  Globe,
  Keyboard,
  Loader2,
  LogOut,
  Moon,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  getLiveVoiceOption,
  LIVE_VOICE_CATEGORIES,
} from '../data/liveVoices';
import { PERSONA_PRESETS } from '../data/presets';
import {
  LiveVoiceId,
  PersonaId,
  PersonalizationProfile,
  PersonalizationTrait,
  ThinkingLevel,
  UiLanguage,
} from '../types/chat';
import { getUiText, UI_LANGUAGE_OPTIONS } from '../utils/i18n';
import { PERSONALIZATION_TRAITS } from '../utils/memoryUtils';
import { PWAInstallButton } from './PWAInstallButton';

export interface SyncUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

interface SettingsDrawerProps {
  open: boolean;
  darkMode: boolean;
  uiLang: UiLanguage;
  liveVoice: LiveVoiceId;
  personaId: PersonaId;
  customInstruction: string;
  defaultThinkingLevel: ThinkingLevel;
  defaultWebSearch: boolean;
  memoryFacts: string[];
  personalization: PersonalizationProfile;
  canDeleteCurrentChat?: boolean;
  canExportCurrentChat?: boolean;
  authUser?: SyncUserSummary | null;
  authReady?: boolean;
  syncState?: CloudSyncState;
  syncError?: string | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onSyncNow?: () => void;
  onClose: () => void;
  onToggleTheme: () => void;
  onUiLangChange: (lang: UiLanguage) => void;
  onLiveVoiceChange: (voice: LiveVoiceId) => void;
  onPersonaChange: (id: PersonaId) => void;
  onCustomInstructionChange: (value: string) => void;
  onDefaultThinkingLevelChange: (level: ThinkingLevel) => void;
  onToggleDefaultWebSearch: () => void;
  onPersonalizationChange: (next: PersonalizationProfile) => void;
  onAddMemoryFact: (fact: string) => void;
  onRemoveMemoryFact: (index: number) => void;
  onClearMemory: () => void;
  onScanPastChats?: () => void;
  memoryScanning?: boolean;
  onExportText: () => void;
  onPrintPdf: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onDeleteCurrentChat?: () => void;
  onClearAllChats: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  darkMode,
  uiLang,
  liveVoice,
  personaId,
  customInstruction,
  defaultThinkingLevel,
  defaultWebSearch,
  memoryFacts,
  personalization,
  canDeleteCurrentChat = false,
  canExportCurrentChat = false,
  authUser = null,
  authReady = true,
  syncState = 'idle',
  syncError = null,
  onSignIn,
  onSignOut,
  onSyncNow,
  onClose,
  onToggleTheme,
  onUiLangChange,
  onLiveVoiceChange,
  onPersonaChange,
  onCustomInstructionChange,
  onDefaultThinkingLevelChange,
  onToggleDefaultWebSearch,
  onPersonalizationChange,
  onAddMemoryFact,
  onRemoveMemoryFact,
  onClearMemory,
  onScanPastChats,
  memoryScanning = false,
  onExportText,
  onPrintPdf,
  onExportBackup,
  onImportBackup,
  onDeleteCurrentChat,
  onClearAllChats,
}) => {
  const t = getUiText(uiLang);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [voiceListOpen, setVoiceListOpen] = useState(false);
  const [newFact, setNewFact] = useState('');
  const [previewVoiceId, setPreviewVoiceId] = useState<LiveVoiceId | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<LiveVoiceId | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewCacheRef = useRef<Map<LiveVoiceId, string>>(new Map());

  const stopPreview = () => {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewLoadingId(null);
    setPreviewVoiceId(null);
  };

  useEffect(() => {
    if (!open) stopPreview();
  }, [open]);

  useEffect(() => {
    const cache = previewCacheRef.current;
    return () => {
      previewAbortRef.current?.abort();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      for (const url of cache.values()) URL.revokeObjectURL(url);
      cache.clear();
    };
  }, []);

  const handlePreviewVoice = async (voiceId: LiveVoiceId, name: string) => {
    if (previewVoiceId === voiceId || previewLoadingId === voiceId) {
      stopPreview();
      return;
    }
    stopPreview();

    const playBlobUrl = (url: string) => {
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null;
          setPreviewVoiceId(null);
        }
      };
      audio.onerror = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null;
          setPreviewVoiceId(null);
        }
      };
      setPreviewVoiceId(voiceId);
      audio.play().catch(() => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null;
          setPreviewVoiceId(null);
        }
      });
    };

    const cached = previewCacheRef.current.get(voiceId);
    if (cached) {
      playBlobUrl(cached);
      return;
    }

    const controller = new AbortController();
    previewAbortRef.current = controller;
    setPreviewLoadingId(voiceId);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `Hi, I am ${name}. How can I help you today?`,
          voice: voiceId,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Preview failed');
      const data = (await res.json()) as { audio?: string; mimeType?: string };
      if (!data.audio) throw new Error('Empty audio');
      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const blobUrl = URL.createObjectURL(blob);
      previewCacheRef.current.set(voiceId, blobUrl);
      if (previewAbortRef.current !== controller) return;
      previewAbortRef.current = null;
      setPreviewLoadingId(null);
      playBlobUrl(blobUrl);
    } catch {
      if (previewAbortRef.current === controller) previewAbortRef.current = null;
      setPreviewLoadingId(null);
    }
  };

  if (!open) return null;

  const selectedVoice = getLiveVoiceOption(liveVoice);

  const submitFact = () => {
    const cleaned = newFact.trim();
    if (!cleaned) return;
    onAddMemoryFact(cleaned);
    setNewFact('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        onClick={() => {
          setConfirmClearAll(false);
          onClose();
        }}
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/35"
      />
      <section
        role="dialog"
        dir={t.dir}
        aria-label={t.settings}
        className="relative z-10 w-full max-w-sm h-full bg-white dark:bg-[#11161f] border-l border-slate-200 dark:border-slate-800 flex flex-col"
      >
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.settings}
          </h2>
          <button
            type="button"
            onClick={() => {
              setConfirmClearAll(false);
              onClose();
            }}
            aria-label="Close settings"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto chat-scrollbar p-5 space-y-6">
          {/* Account & Cloud Sync */}
          {onSignIn && onSignOut && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/45 space-y-3">
              {authUser ? (
                <>
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {authUser.photoURL && /^https?:\/\//i.test(authUser.photoURL) ? (
                        <img
                          src={authUser.photoURL}
                          alt={authUser.displayName || 'Account'}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center shrink-0">
                          {(authUser.displayName || authUser.email || 'U').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {authUser.displayName || 'Signed in'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {authUser.email || (syncState === 'syncing' ? 'Syncing…' : 'Cloud sync active')}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {syncState === 'syncing'
                        ? t.syncing
                        : syncState === 'error'
                        ? t.issue
                        : t.synced}
                    </span>
                  </div>
                  {syncError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 leading-relaxed">
                      {syncError}
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    {onSyncNow && (
                      <button
                        type="button"
                        onClick={onSyncNow}
                        disabled={syncState === 'syncing'}
                        className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                        />
                        {t.syncNow}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {t.signOut}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2.5">
                    <Cloud className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {t.cloudSync}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                        {t.cloudSyncHint}
                      </p>
                    </div>
                  </div>
                  {syncError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 leading-relaxed">
                      {syncError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={!authReady}
                    className="w-full h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {!authReady ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5" />
                    )}
                    {t.continueWithGoogle}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Interface Language (English / Urdu / Pashto) */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.interfaceLanguage}
            </span>
            <div
              role="group"
              aria-label={t.interfaceLanguage}
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
            >
              {UI_LANGUAGE_OPTIONS.map((opt) => {
                const active = uiLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUiLangChange(opt.id)}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Appearance */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.appearance}
            </span>
            <div
              role="group"
              aria-label={t.appearance}
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
            >
              <button
                type="button"
                aria-pressed={!darkMode}
                onClick={() => {
                  if (darkMode) onToggleTheme();
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  !darkMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                {t.light}
              </button>
              <button
                type="button"
                aria-pressed={darkMode}
                onClick={() => {
                  if (!darkMode) onToggleTheme();
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-slate-900 text-slate-100 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                {t.dark}
              </button>
            </div>
          </div>

          {/* Default Intelligence & Online Access */}
          <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
            <div>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {t.defaultResponseMode}
              </span>
              <div
                role="group"
                aria-label={t.defaultResponseMode}
                className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
              >
                {(['low', 'medium', 'high'] as ThinkingLevel[]).map((modeId) => {
                  const active = defaultThinkingLevel === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onDefaultThinkingLevelChange(modeId)}
                      className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.modeLabels[modeId]}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                {t.defaultModeDesc[defaultThinkingLevel]}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  {t.autoWebSearch}
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-snug">
                  {t.autoWebSearchHint}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={defaultWebSearch}
                onClick={onToggleDefaultWebSearch}
                className={`relative h-6 w-10 rounded-full transition-colors shrink-0 cursor-pointer ${
                  defaultWebSearch
                    ? 'bg-sky-600 dark:bg-sky-500'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    defaultWebSearch ? 'left-[18px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Live Voice Selection (Categorized: 3 Female + 3 Male) */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              <AudioLines className="w-3.5 h-3.5" />
              {t.liveVoice}
            </div>
            <button
              type="button"
              aria-expanded={voiceListOpen}
              onClick={() => setVoiceListOpen((v) => !v)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <div className="text-left min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                  {selectedVoice.name}
                  <span className="ml-1.5 text-xs font-normal text-slate-400 capitalize">
                    {selectedVoice.gender}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {selectedVoice.tagline} · {selectedVoice.description}
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  voiceListOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {voiceListOpen && (
              <div className="mt-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3.5">
                {LIVE_VOICE_CATEGORIES.map((category) => (
                  <div key={category.gender}>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                      {category.label}
                    </p>
                    <div className="space-y-1">
                      {category.voices.map((v) => {
                        const active = liveVoice === v.id;
                        const isPreviewing = previewVoiceId === v.id;
                        const isLoadingPreview = previewLoadingId === v.id;
                        return (
                          <div
                            key={v.id}
                            className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                              active
                                ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-100'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onLiveVoiceChange(v.id);
                                setVoiceListOpen(false);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="text-xs font-semibold leading-tight">
                                {v.name}
                                <span className="ml-1.5 font-normal text-slate-400">
                                  {v.tagline}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {v.description}
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlePreviewVoice(v.id, v.name);
                                }}
                                aria-label={isPreviewing ? `Stop ${v.name} preview` : `Preview ${v.name} voice`}
                                title={isPreviewing ? 'Stop preview' : 'Preview voice'}
                                className="h-7 w-7 rounded-md inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                              >
                                {isLoadingPreview ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600 dark:text-sky-400" />
                                ) : isPreviewing ? (
                                  <Square className="w-3 h-3 fill-current text-sky-600 dark:text-sky-400" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ChatGPT-style Personalization */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sparkles className="w-3.5 h-3.5" />
              {t.personalization}
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
              <div>
                <label
                  htmlFor="mariana-nickname"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  {t.nicknameLabel}
                </label>
                <input
                  id="mariana-nickname"
                  type="text"
                  value={personalization.nickname}
                  onChange={(e) =>
                    onPersonalizationChange({
                      ...personalization,
                      nickname: e.target.value.slice(0, 60),
                    })
                  }
                  placeholder={t.nicknamePlaceholder}
                  className="w-full h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
                />
              </div>

              <div>
                <label
                  htmlFor="mariana-role"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  {t.roleLabel}
                </label>
                <input
                  id="mariana-role"
                  type="text"
                  value={personalization.roleOrField}
                  onChange={(e) =>
                    onPersonalizationChange({
                      ...personalization,
                      roleOrField: e.target.value.slice(0, 100),
                    })
                  }
                  placeholder={t.rolePlaceholder}
                  className="w-full h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
                />
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  {t.traitsLabel}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PERSONALIZATION_TRAITS.map((trait) => {
                    const active = personalization.traits.includes(trait.id);
                    const toggleTrait = (id: PersonalizationTrait) => {
                      const nextTraits = active
                        ? personalization.traits.filter((t) => t !== id)
                        : [...personalization.traits, id];
                      onPersonalizationChange({
                        ...personalization,
                        traits: nextTraits,
                      });
                    };
                    return (
                      <button
                        key={trait.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTrait(trait.id)}
                        className={`h-7 px-2.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {trait.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="mariana-notes"
                  className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  Anything else Mariana should know?
                </label>
                <textarea
                  id="mariana-notes"
                  rows={2}
                  value={personalization.notes}
                  onChange={(e) =>
                    onPersonalizationChange({
                      ...personalization,
                      notes: e.target.value.slice(0, 600),
                    })
                  }
                  placeholder="e.g. Reply in Roman Urdu, explain math step by step"
                  className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Smart Cross-Chat Memory */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label
                htmlFor="mariana-memory-input"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                <Brain className="w-3.5 h-3.5" />
                {t.smartMemory}
                <span className="text-[10px] font-mono-tabular text-slate-400">
                  ({memoryFacts.length}/40)
                </span>
              </label>
              <div className="flex items-center gap-2.5">
                {onScanPastChats && (
                  <button
                    type="button"
                    onClick={onScanPastChats}
                    disabled={memoryScanning}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${memoryScanning ? 'animate-spin' : ''}`} />
                    {memoryScanning ? t.scanning : t.scanChats}
                  </button>
                )}
                {memoryFacts.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearMemory}
                    className="text-[11px] text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    {t.clearAll}
                  </button>
                )}
              </div>
            </div>

            {memoryFacts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {memoryFacts.map((fact, idx) => (
                  <span
                    key={`${fact}-${idx}`}
                    className="inline-flex items-center gap-1 max-w-full px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <span className="truncate max-w-[240px]">{fact}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveMemoryFact(idx)}
                      aria-label={`Remove memory: ${fact}`}
                      className="text-slate-400 hover:text-red-500 shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                id="mariana-memory-input"
                type="text"
                value={newFact}
                onChange={(e) => setNewFact(e.target.value.slice(0, 140))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitFact();
                  }
                }}
                placeholder={t.addFactPlaceholder}
                className="flex-1 min-w-0 h-9 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
              />
              <button
                type="button"
                onClick={submitFact}
                disabled={!newFact.trim()}
                className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40 cursor-pointer shrink-0"
              >
                {t.add}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
              {t.memoryHint}
            </p>
          </div>

          {/* Response Persona */}
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              {t.responsePersona}
            </p>
            <div className="space-y-2">
              {PERSONA_PRESETS.map((preset) => {
                const active = personaId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onPersonaChange(preset.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.personaLabels[preset.id]}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {preset.description}
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onPersonaChange('custom')}
                className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  personaId === 'custom'
                    ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.personaLabels.custom}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Write your own tone, role, or formatting guidelines.
                </div>
              </button>
            </div>
          </div>

          {personaId === 'custom' && (
            <div>
              <label
                htmlFor="custom-system-instruction"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
              >
                Custom instruction
              </label>
              <textarea
                id="custom-system-instruction"
                rows={4}
                value={customInstruction}
                onChange={(e) => onCustomInstructionChange(e.target.value)}
                placeholder="Example: Respond like a concise product manager. Prefer numbered action items."
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35 resize-none"
              />
            </div>
          )}

          {/* Export & Backup */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              {t.exportBackup}
            </p>
            {canExportCurrentChat && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onExportText();
                    onClose();
                  }}
                  className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {t.saveMd}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    window.setTimeout(() => onPrintPdf(), 120);
                  }}
                  className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {t.savePdf}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.exportAll}
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {t.importBtn}
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportBackup(file);
                    onClose();
                  }
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Install App (PWA) */}
          <PWAInstallButton />

          {/* Privacy & Shortcuts */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/35 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              {t.privacySecurity}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {authUser
                ? 'Signed-in chats, memory, and settings sync privately to your account only. Large media files stay on your device, and all requests are strictly validated.'
                : 'Conversations stay on your device unless you sign in for private cloud sync. File uploads are checked for real format headers and connections are strictly hardened.'}
            </p>
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Keyboard className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>{t.keyboardHint}</span>
            </div>
          </div>
        </div>

        <footer className="p-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {canDeleteCurrentChat && onDeleteCurrentChat && (
            <button
              type="button"
              onClick={() => {
                onDeleteCurrentChat();
                setConfirmClearAll(false);
                onClose();
              }}
              className="w-full h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {t.deleteThisChat}
            </button>
          )}

          {confirmClearAll ? (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 space-y-2.5">
              <p className="text-xs text-red-700 dark:text-red-300 text-center">
                {t.confirmDeleteAll}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllChats();
                    setConfirmClearAll(false);
                    onClose();
                  }}
                  className="flex-1 h-9 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
                >
                  {t.deleteAll}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="w-full h-10 px-4 rounded-xl border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {t.clearAllChats}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
};
