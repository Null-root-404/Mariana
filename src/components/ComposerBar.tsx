import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  FileText,
  Globe,
  ImagePlus,
  Loader2,
  Mic,
  Plus,
  Square,
  Telescope,
  X,
} from 'lucide-react';
import { MessageFile, MessageImage, ThinkingLevel, UiLanguage } from '../types/chat';
import { getUiText } from '../utils/i18n';
import {
  compressImageFile,
  MAX_PHOTOS_PER_MESSAGE,
} from '../utils/imageUtils';
import {
  formatFileSize,
  isSupportedDocumentFile,
  MAX_FILES_PER_MESSAGE,
  processDocumentFile,
} from '../utils/fileUtils';
import { STICKER_PRESETS } from './MoodSticker';

type TranscribeMode = 'auto' | 'en' | 'ps' | 'ur' | 'roman' | 'hi' | 'ar';

const TRANSCRIBE_LANG_KEY = 'mariana_transcribe_lang_v1';

const TRANSCRIBE_LANG_OPTIONS: Array<{
  id: TranscribeMode;
  code: string;
  label: string;
  hint?: string;
}> = [
  { id: 'auto', code: 'AUTO', label: 'Auto-detect', hint: 'پښتو, اردو, EN…' },
  { id: 'en', code: 'EN', label: 'English', hint: 'Translate to EN' },
  { id: 'ps', code: 'PS', label: 'پښتو (Pashto)', hint: 'KPK / Pathani' },
  { id: 'ur', code: 'UR', label: 'اردو (Urdu)' },
  { id: 'roman', code: 'RM', label: 'Roman', hint: 'Pashto / Urdu' },
  { id: 'hi', code: 'HI', label: 'हिन्दी (Hindi)' },
  { id: 'ar', code: 'AR', label: 'العربية (Arabic)' },
];

function loadTranscribeMode(): TranscribeMode {
  try {
    const raw = localStorage.getItem(TRANSCRIBE_LANG_KEY);
    if (TRANSCRIBE_LANG_OPTIONS.some((o) => o.id === raw)) {
      return raw as TranscribeMode;
    }
  } catch {
    // Ignore
  }
  return 'auto';
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

interface ComposerBarProps {
  disabled: boolean;
  isStreaming: boolean;
  thinkingLevel: ThinkingLevel;
  webSearchEnabled: boolean;
  deepResearchEnabled?: boolean;
  uiLang?: UiLanguage;
  placeholderOverride?: string;
  photoPickerTrigger?: number;
  focusTrigger?: number;
  onThinkingChange: (level: ThinkingLevel) => void;
  onToggleWebSearch: () => void;
  onToggleDeepResearch?: () => void;
  onSend: (text: string, images?: MessageImage[], files?: MessageFile[]) => void;
  onStop: () => void;
  onOpenLiveVoice?: () => void;
}

export const ComposerBar: React.FC<ComposerBarProps> = ({
  disabled,
  isStreaming,
  thinkingLevel,
  webSearchEnabled,
  deepResearchEnabled = false,
  uiLang = 'en',
  placeholderOverride,
  photoPickerTrigger = 0,
  focusTrigger = 0,
  onThinkingChange,
  onToggleWebSearch,
  onToggleDeepResearch,
  onSend,
  onStop,
  onOpenLiveVoice,
}) => {
  const t = getUiText(uiLang);
  const [text, setText] = useState('');
  const [images, setImages] = useState<MessageImage[]>([]);
  const [files, setFiles] = useState<MessageFile[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Full-voice record -> Gemini transcription state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>([0.18, 0.25, 0.2, 0.3, 0.22]);
  const [transcribeMode, setTranscribeMode] = useState<TranscribeMode>(() =>
    loadTranscribeMode()
  );
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const langMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOpenedRef = useRef(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef(false);
  const recTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const transcribeModeRef = useRef<TranscribeMode>('auto');
  transcribeModeRef.current = transcribeMode;

  useEffect(() => {
    try {
      localStorage.setItem(TRANSCRIBE_LANG_KEY, transcribeMode);
    } catch {
      // Ignore
    }
  }, [transcribeMode]);

  useEffect(() => {
    if (!isRecording) {
      setLangMenuOpen(false);
    }
  }, [isRecording]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  useEffect(() => {
    if (photoPickerTrigger > 0) {
      fileInputRef.current?.click();
    }
  }, [photoPickerTrigger]);

  useEffect(() => {
    if (focusTrigger > 0) {
      textareaRef.current?.focus();
    }
  }, [focusTrigger]);

  // Close `+` popover or language picker when clicking outside or pressing Escape
  useEffect(() => {
    if (!menuOpen && !langMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuOpen &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
      if (
        langMenuOpen &&
        langMenuContainerRef.current &&
        !langMenuContainerRef.current.contains(e.target as Node)
      ) {
        setLangMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setLangMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen, langMenuOpen]);

  const cleanupRecordingResources = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSec(0);
    setAudioLevels([0.18, 0.25, 0.2, 0.3, 0.22]);
  }, []);

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      try {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      cleanupRecordingResources();
    };
  }, [cleanupRecordingResources]);

  const transcribeRecordedBlob = useCallback(async (blob: Blob) => {
    if (blob.size < 800) {
      setMediaError('Recording was too short. Hold and speak clearly, then tap Done.');
      return;
    }
    setIsTranscribing(true);
    setMediaError(null);
    try {
      const base64 = await blobToBase64(blob);
      const mimeType = blob.type || 'audio/webm';
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audio: base64,
          mimeType,
          mode: transcribeModeRef.current,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Transcription failed (${res.status}).`);
      }
      const transcript = (json.text ?? '').trim();
      if (!transcript) {
        setMediaError('No clear speech detected. Please speak a bit closer to the mic.');
        return;
      }
      setText((prev) => {
        const trimmed = prev.trim();
        return trimmed ? `${trimmed} ${transcript}` : transcript;
      });
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 40);
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? err.message
          : 'Could not transcribe audio. Please try again.'
      );
    } finally {
      setIsTranscribing(false);
    }
  }, []);

  const stopRecording = useCallback(
    (cancel: boolean) => {
      cancelRecordingRef.current = cancel;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          cleanupRecordingResources();
        }
      } else {
        cleanupRecordingResources();
      }
    },
    [cleanupRecordingResources]
  );

  const startRecording = useCallback(async () => {
    if (isRecording || isTranscribing) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMediaError(
        'Voice recording is not supported in this browser. Try Chrome, Edge, or Safari.'
      );
      return;
    }

    setMediaError(null);
    cancelRecordingRef.current = false;
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mime = pickSupportedAudioMime();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64_000 })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldCancel = cancelRecordingRef.current;
        const mimeType = recorder.mimeType || mime || 'audio/webm';
        const fullBlob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        cleanupRecordingResources();
        if (!shouldCancel) {
          void transcribeRecordedBlob(fullBlob);
        }
      };

      recorder.onerror = () => {
        cleanupRecordingResources();
        setMediaError('Recording interrupted. Please try again.');
      };

      // Live audio level bars reacting smoothly to user's voice
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(data);
            const bars = [2, 5, 8, 12, 16].map((idx) => {
              const v = (data[idx] ?? 0) / 255;
              return Math.max(0.16, Math.min(1, v * 1.35));
            });
            setAudioLevels(bars);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Level meter is optional enhancement
      }

      recorder.start(250);
      setIsRecording(true);
      const startedAt = Date.now();
      setRecordingSec(0);
      recTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordingSec(elapsed);
        // Auto-stop at 3 minutes so recordings stay fast and within payload limits
        if (elapsed >= 180) {
          stopRecording(false);
        }
      }, 250);
    } catch (err) {
      cleanupRecordingResources();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMediaError(
          'Microphone permission denied. Please allow microphone access in your browser.'
        );
      } else {
        setMediaError('Could not access microphone. Please check your mic and try again.');
      }
    }
  }, [
    cleanupRecordingResources,
    isRecording,
    isTranscribing,
    stopRecording,
    transcribeRecordedBlob,
  ]);

  const toggleVoiceRecording = () => {
    if (isRecording) {
      stopRecording(false);
    } else if (!isTranscribing) {
      void startRecording();
    }
  };

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const slotsLeft = MAX_PHOTOS_PER_MESSAGE - images.length;
      if (slotsLeft <= 0) {
        setMediaError(`You can attach up to ${MAX_PHOTOS_PER_MESSAGE} photos per message.`);
        return;
      }

      const selected = list.slice(0, slotsLeft);
      if (list.length > slotsLeft) {
        setMediaError(
          `Only the first ${slotsLeft} photo${slotsLeft === 1 ? '' : 's'} fit (max ${MAX_PHOTOS_PER_MESSAGE}).`
        );
      } else {
        setMediaError(null);
      }

      setProcessingPhotos(true);
      try {
        const compressed = await Promise.all(
          selected.map((f) => compressImageFile(f))
        );
        setImages((prev) => [...prev, ...compressed].slice(0, MAX_PHOTOS_PER_MESSAGE));
      } catch (err) {
        setMediaError(
          err instanceof Error ? err.message : 'Could not attach selected photo.'
        );
      } finally {
        setProcessingPhotos(false);
      }
    },
    [images.length]
  );

  const addDocumentFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const list = Array.from(fileList);
      if (list.length === 0) return;

      const slotsLeft = MAX_FILES_PER_MESSAGE - files.length;
      if (slotsLeft <= 0) {
        setMediaError(`You can attach up to ${MAX_FILES_PER_MESSAGE} files per message.`);
        return;
      }

      const selected = list.slice(0, slotsLeft);
      setMediaError(null);
      setProcessingPhotos(true);
      try {
        const parsed = await Promise.all(
          selected.map((f) => processDocumentFile(f))
        );
        setFiles((prev) => [...prev, ...parsed].slice(0, MAX_FILES_PER_MESSAGE));
      } catch (err) {
        setMediaError(
          err instanceof Error ? err.message : 'Could not attach selected file.'
        );
      } finally {
        setProcessingPhotos(false);
      }
    },
    [files.length]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void addFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDocChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void addDocumentFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void addFiles(imageFiles);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const allFiles = Array.from(e.dataTransfer.files);
    const imgFiles = allFiles.filter((f) => f.type.startsWith('image/'));
    const docFiles = allFiles.filter(
      (f) => !f.type.startsWith('image/') && isSupportedDocumentFile(f)
    );
    if (imgFiles.length > 0) void addFiles(imgFiles);
    if (docFiles.length > 0) void addDocumentFiles(docFiles);
  };

  const handleSubmit = () => {
    if (isStreaming || disabled || processingPhotos || isRecording || isTranscribing) return;
    const combined = text.trim();
    if (!combined && images.length === 0 && files.length === 0) return;
    onSend(
      combined,
      images.length > 0 ? images : undefined,
      files.length > 0 ? files : undefined
    );
    setText('');
    setImages([]);
    setFiles([]);
    setMediaError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSend =
    (text.trim().length > 0 || images.length > 0 || files.length > 0) &&
    !disabled &&
    !processingPhotos &&
    !isRecording &&
    !isTranscribing;

  return (
    <div className="shrink-0 px-3 sm:px-4 pt-2 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white dark:bg-[#0d1117] no-print">
      <div className="max-w-3xl mx-auto">
        {mediaError && (
          <div className="mb-2 px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{mediaError}</span>
            <button
              type="button"
              onClick={() => setMediaError(null)}
              aria-label="Dismiss error"
              className="cursor-pointer shrink-0 p-0.5 hover:opacity-75"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Hidden file & camera inputs triggered strictly from the `+` menu */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={docInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.csv,.json,.xml,.html,.css,.js,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.sql,.yaml,.yml,.log,application/pdf,text/plain"
          onChange={handleDocChange}
          className="hidden"
        />

        {/* High-Accuracy Full-Voice Recording / Transcribing Bar */}
        {isRecording && (
          <div className="mb-2 px-3 py-2 rounded-2xl bg-slate-50 dark:bg-[#151c27] border border-red-200/80 dark:border-red-900/60 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-medium min-w-0">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" />
              <div className="flex items-end gap-[3px] h-4 shrink-0" aria-hidden="true">
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-[3px] rounded-full bg-red-500/85 transition-all duration-75"
                    style={{ height: `${Math.round(lvl * 16)}px` }}
                  />
                ))}
              </div>
              <span className="font-mono-tabular shrink-0">{formatDuration(recordingSec)}</span>
              <span className="text-slate-500 dark:text-slate-400 font-normal hidden sm:inline truncate">
                {t.listeningShort}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Single Minimal Language Code Pill (Long-press or tap to switch) */}
              <div ref={langMenuContainerRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={langMenuOpen}
                  title="Hold or tap to change voice language"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={() => {
                    longPressOpenedRef.current = false;
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                    }
                    longPressTimerRef.current = window.setTimeout(() => {
                      longPressOpenedRef.current = true;
                      setLangMenuOpen(true);
                      try {
                        navigator.vibrate?.(12);
                      } catch {
                        // Ignore
                      }
                    }, 320);
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerLeave={() => {
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (longPressTimerRef.current !== null) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onClick={() => {
                    if (longPressOpenedRef.current) {
                      longPressOpenedRef.current = false;
                      return;
                    }
                    setLangMenuOpen((v) => !v);
                  }}
                  className={`h-7 min-w-[44px] px-2.5 rounded-lg border font-mono-tabular text-[11px] font-semibold tracking-wider select-none transition-colors cursor-pointer ${
                    langMenuOpen
                      ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900/90 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-500'
                  }`}
                >
                  {TRANSCRIBE_LANG_OPTIONS.find((o) => o.id === transcribeMode)?.code ?? 'AUTO'}
                </button>

                {langMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Voice language"
                    className="absolute bottom-9 right-0 z-40 w-48 rounded-2xl bg-white dark:bg-[#1a2230] border border-slate-200 dark:border-slate-700 shadow-lg p-1.5"
                  >
                    {TRANSCRIBE_LANG_OPTIONS.map((opt) => {
                      const active = transcribeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setTranscribeMode(opt.id);
                            setLangMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-100 dark:bg-slate-700/70 text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-700/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium leading-tight truncate">
                              {opt.label}
                            </div>
                            {opt.hint && (
                              <div className="text-[10px] text-slate-400 dark:text-slate-400 truncate mt-0.5">
                                {opt.hint}
                              </div>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <span className="font-mono-tabular text-[10px] font-semibold text-slate-400">
                              {opt.code}
                            </span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => stopRecording(true)}
                aria-label="Cancel recording"
                className="h-7 w-7 sm:w-auto sm:px-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.cancel}</span>
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {t.done}
              </button>
            </div>
          </div>
        )}

        {isTranscribing && (
          <div className="mb-2 px-3 py-2 rounded-2xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-900/60 flex items-center gap-2 text-xs text-sky-700 dark:text-sky-300 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            {t.transcribingBanner}
          </div>
        )}

        {/* Clean ChatGPT / Gemini Style Unified Composer Pill */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`relative rounded-[26px] bg-white dark:bg-[#161c26] border shadow-[0_6px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_6px_28px_rgba(0,0,0,0.32)] transition-all ${
            isDragOver
              ? 'border-sky-500 ring-2 ring-sky-500/20'
              : 'border-slate-200/90 dark:border-slate-700/75 focus-within:border-slate-300 dark:focus-within:border-slate-500 focus-within:shadow-[0_8px_32px_rgba(15,23,42,0.09)] dark:focus-within:shadow-[0_8px_32px_rgba(0,0,0,0.42)]'
          }`}
        >
          {/* Attached Photo Thumbnails & File Chips */}
          {(images.length > 0 || files.length > 0 || processingPhotos) && (
            <div className="px-4 pt-3.5 pb-1 flex flex-wrap items-center gap-2">
              {images.map((img, idx) => (
                <div
                  key={`${img.name}-${idx}`}
                  className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-cover block"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove ${img.name}`}
                    className="absolute top-1 right-1 h-4.5 w-4.5 rounded-full bg-slate-950/80 text-white inline-flex items-center justify-center hover:bg-slate-950 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {files.map((doc, idx) => (
                <div
                  key={`${doc.name}-${idx}`}
                  className="inline-flex items-center gap-2 max-w-[220px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{doc.name}</div>
                    {doc.sizeBytes ? (
                      <div className="text-[10px] text-slate-400 font-mono-tabular">
                        {formatFileSize(doc.sizeBytes)}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFiles((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove ${doc.name}`}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {processingPhotos && (
                <div className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 dark:text-slate-400 inline-flex items-center">
                  Preparing…
                </div>
              )}
            </div>
          )}

          <div className="flex items-end gap-1.5 p-2">
            {/* `+` Action Menu Button (Upload, Camera, Response Depth) */}
            <div ref={menuContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Add photos or change mode"
                aria-expanded={menuOpen}
                className={`h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  menuOpen
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70'
                }`}
              >
                <Plus
                  className={`w-5 h-5 transition-transform duration-150 ${
                    menuOpen ? 'rotate-45' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                  <div
                    role="menu"
                    dir={t.dir}
                    className="absolute bottom-12 left-0 z-30 w-56 rounded-2xl bg-white dark:bg-[#1a2230] border border-slate-200 dark:border-slate-700 shadow-lg p-1.5"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      {t.uploadPhotos}
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        cameraInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      {t.camera}
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        docInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      {t.uploadFile}
                    </button>

                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={webSearchEnabled}
                      onClick={() => {
                        onToggleWebSearch();
                        setMenuOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        {t.webSearch}
                      </span>
                      {webSearchEnabled ? (
                        <Check className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      ) : (
                        <span className="text-[11px] text-slate-400">{t.off}</span>
                      )}
                    </button>

                    {onToggleDeepResearch && (
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={deepResearchEnabled}
                        onClick={() => {
                          onToggleDeepResearch();
                          setMenuOpen(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl text-start text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center justify-between gap-2.5 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Telescope className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                          <span>
                            {t.deepResearch}
                            <span className="block text-[10px] font-normal text-slate-400 leading-tight">
                              {t.deepResearchHint}
                            </span>
                          </span>
                        </span>
                        {deepResearchEnabled ? (
                          <Check className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                        ) : (
                          <span className="text-[11px] text-slate-400">{t.off}</span>
                        )}
                      </button>
                    )}

                    <div className="my-1.5 border-t border-slate-200/80 dark:border-slate-700/80" />
                    <div className="px-3 pt-1 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-400">
                      {t.responseMode}
                    </div>

                    {(['low', 'medium', 'high'] as ThinkingLevel[]).map((modeId) => (
                      <button
                        key={modeId}
                        type="button"
                        role="menuitemradio"
                        aria-checked={thinkingLevel === modeId}
                        onClick={() => {
                          onThinkingChange(modeId);
                          setMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-start hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-tight">
                            {t.modeLabels[modeId]}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.modeHints[modeId]}
                          </div>
                        </div>
                        {thinkingLevel === modeId && (
                          <Check className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        )}
                      </button>
                    ))}

                    <div className="my-1.5 border-t border-slate-200/80 dark:border-slate-700/80" />
                    <div className="px-3 pt-1 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-400">
                      {t.quickReactions}
                    </div>
                  <div className="grid grid-cols-6 gap-1 px-1.5 pb-1">
                    {STICKER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={disabled || isStreaming}
                        title={preset.label}
                        aria-label={`Send ${preset.label} reaction`}
                        onClick={() => {
                          setMenuOpen(false);
                          if (!disabled && !isStreaming) {
                            onSend(preset.prompt);
                          }
                        }}
                        className="h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/70 inline-flex items-center justify-center text-base transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
                      >
                        <span aria-hidden="true">{preset.emoji}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Clean Auto-Resizing Input Box (receives high-accuracy Gemini transcription) */}
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              dir="auto"
              placeholder={
                isRecording
                  ? t.recordingPlaceholder
                  : isTranscribing
                  ? t.transcribingPlaceholder
                  : files.length > 0
                  ? t.askFilesPlaceholder
                  : images.length > 0
                  ? t.askPhotosPlaceholder
                  : placeholderOverride || t.askPlaceholder
              }
              aria-label={t.askPlaceholder}
              className={`flex-1 min-w-0 resize-none bg-transparent py-2 px-1.5 text-[0.9375rem] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none max-h-[180px] chat-scrollbar ${
                text.length === 0 ? 'overflow-y-hidden' : 'overflow-y-auto'
              }`}
            />

            {deepResearchEnabled && onToggleDeepResearch && (
              <button
                type="button"
                onClick={onToggleDeepResearch}
                title="Deep Research is on (click to turn off)"
                aria-label="Turn off Deep Research"
                className="h-9 w-9 rounded-full shrink-0 inline-flex items-center justify-center bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 hover:bg-violet-200/80 dark:hover:bg-violet-900/60 transition-colors cursor-pointer"
              >
                <Telescope className="w-4 h-4" />
              </button>
            )}

            {webSearchEnabled && !deepResearchEnabled && (
              <button
                type="button"
                onClick={onToggleWebSearch}
                title="Web search is on (click to turn off)"
                aria-label="Turn off web search"
                className="h-9 w-9 rounded-full shrink-0 inline-flex items-center justify-center bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 hover:bg-sky-200/80 dark:hover:bg-sky-900/60 transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4" />
              </button>
            )}

            {/* High-Accuracy Voice Record Button */}
            <button
              type="button"
              onClick={toggleVoiceRecording}
              disabled={disabled || isStreaming || isTranscribing}
              aria-label={
                isRecording
                  ? 'Stop recording and transcribe'
                  : isTranscribing
                  ? 'Transcribing voice'
                  : 'Record voice message'
              }
              title={
                isRecording
                  ? 'Stop & transcribe'
                  : 'Voice input (records full message, then transcribes accurately)'
              }
              className={`h-9 w-9 rounded-full shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
                isRecording
                  ? 'bg-red-600 text-white hover:bg-red-500'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70'
              }`}
            >
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isRecording ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-4.5 h-4.5" />
              )}
            </button>

            {/* Live Voice Call Icon */}
            {onOpenLiveVoice && !isStreaming && !isRecording && !isTranscribing && (
              <button
                type="button"
                onClick={onOpenLiveVoice}
                disabled={disabled}
                aria-label="Start live voice conversation"
                title="Live voice"
                className="h-9 w-9 rounded-full shrink-0 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-colors cursor-pointer disabled:opacity-40"
              >
                <AudioLines className="w-4.5 h-4.5" />
              </button>
            )}

            {/* Send / Stop Circle Button */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                className="h-9 w-9 rounded-full shrink-0 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSend}
                aria-label="Send message"
                className={`h-9 w-9 rounded-full shrink-0 inline-flex items-center justify-center transition-colors ${
                  canSend
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-white cursor-pointer'
                    : 'bg-slate-200 dark:bg-slate-700/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <ArrowUp className="w-4.5 h-4.5 stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          {t.aiDisclaimer}
        </p>
      </div>
    </div>
  );
};
