import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellOff,
  CalendarPlus,
  Check,
  Clock,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Volume1,
  Volume2,
  X,
} from 'lucide-react';
import type { ReminderItem, UiLanguage } from '../types/chat';
import {
  AudioOutputMode,
  loadAudioOutputMode,
  saveAudioOutputMode,
} from '../utils/audioOutput';
import {
  buildCallGoodbyeReply,
  buildCallSnoozeReply,
  buildSpokenReminderAnnouncement,
  classifyCallReplyIntent,
  consumePrewarmedVoice,
  disposePrewarmedVoice,
  downloadReminderIcs,
  fetchReminderCallReply,
  formatReminderTime,
  playPreparedAudioUrl,
  PreparedReminderVoice,
  prepareReminderVoice,
  ReminderPrefs,
  ReminderRingtone,
  setActiveReminderOutputMode,
  speakReminderAnnouncement,
  speakReminderWithBestVoice,
  stopReminderSpeech,
} from '../utils/reminderUtils';

interface ReminderCallModalProps {
  reminder: ReminderItem | null;
  prefs: ReminderPrefs;
  uiLang: UiLanguage;
  voiceId?: string;
  voiceGender?: 'female' | 'male';
  nickname?: string;
  onMarkDone: (id: string) => void;
  onSnooze: (id: string, minutes: number) => void;
  onDismiss: (id: string) => void;
  onStartLiveCall?: (item: ReminderItem) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type ReminderCallModalInnerProps = Omit<ReminderCallModalProps, 'reminder'> & {
  reminder: ReminderItem;
};

const ReminderCallModalInner: React.FC<ReminderCallModalInnerProps> = ({
  reminder,
  prefs,
  uiLang,
  voiceId = 'despina',
  voiceGender = 'female',
  nickname = '',
  onMarkDone,
  onSnooze,
  onDismiss,
  onStartLiveCall,
}) => {
  const [answered, setAnswered] = useState(false);
  const [mutedRing, setMutedRing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [isPreparingVoice, setIsPreparingVoice] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [spokenLine, setSpokenLine] = useState('');
  const [heardLine, setHeardLine] = useState('');
  const [outputMode, setOutputMode] = useState<AudioOutputMode>(() =>
    loadAudioOutputMode()
  );
  const [hardwareRouted, setHardwareRouted] = useState<boolean | null>(null);

  const ringtoneRef = useRef<ReminderRingtone | null>(null);
  const preparedRef = useRef<PreparedReminderVoice | null>(null);
  const preparePromiseRef = useRef<Promise<PreparedReminderVoice> | null>(null);
  const prepareAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeReminderRef = useRef<ReminderItem | null>(reminder);
  const micMutedRef = useRef(false);
  const answeredRef = useRef(false);
  const closingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pickupPauseTimerRef = useRef<number | null>(null);
  const outputModeRef = useRef<AudioOutputMode>(outputMode);

  activeReminderRef.current = reminder;
  micMutedRef.current = micMuted;
  answeredRef.current = answered;
  outputModeRef.current = outputMode;

  const isRtl = uiLang === 'ur' || uiLang === 'ps';

  const labels =
    uiLang === 'ur'
      ? {
          incoming: 'ماریانہ کال کر رہی ہے…',
          connecting: 'رابطہ ہو رہا ہے…',
          speaking: 'ماریانہ بول رہی ہے',
          listening: 'سن رہی ہوں… "اوکے" کہیں یا جواب دیں',
          connected: 'کال جاری ہے',
          accept: 'اٹھائیں',
          decline: 'کاٹیں',
          end: 'بند کریں',
          done: 'مکمل',
          snooze: '10 منٹ',
          remindLater: 'بعد میں',
          mute: 'خاموش',
          unmute: 'آواز آن',
          replay: 'دوبارہ',
          alarm: 'الارم',
          micOn: 'بولیں',
          micOff: 'میوٹ',
          missed: 'وقت گزر چکا',
          sayOkHint: '"اوکے" بولیں یا لائیو بات کریں',
          liveTalk: 'لائیو بات کریں',
          closeCall: 'چیٹ پر واپس جائیں',
          earpiece: 'اوپری اسپیکر',
          speaker: 'کھلا اسپیکر',
          earpieceFallbackNote:
            'فون براؤزر اوپری اسپیکر تک رسائی نہیں دیتا — فی الحال کم آواز والی قریبی وضع آن ہے۔',
        }
      : uiLang === 'ps'
      ? {
          incoming: 'ماریانه زنګ وهي…',
          connecting: 'وصلېږي…',
          speaking: 'ماریانه خبرې کوي',
          listening: 'اورم… "ښه" یا خپل ځواب ووایئ',
          connected: 'زنګ روان دی',
          accept: 'پورته کړئ',
          decline: 'رد کړئ',
          end: 'بندول',
          done: 'بشپړ شو',
          snooze: '۱۰ دقیقې',
          remindLater: 'وروسته',
          mute: 'بند غږ',
          unmute: 'غږ خلاص',
          replay: 'بیا اورېدل',
          alarm: 'الارم',
          micOn: 'خبرې',
          micOff: 'بند',
          missed: 'وخت تېر شوی',
          sayOkHint: '"ښه" ووایئ یا ژوندۍ خبرې وکړئ',
          liveTalk: 'ژوندۍ خبرې',
          closeCall: 'چیټ ته بېرته تګ',
          earpiece: 'پورتنی سپیکر',
          speaker: 'خلاص سپیکر',
          earpieceFallbackNote:
            'براوزر پورتني سپیکر ته لاسرسی نه ورکوي — د ټیټ غږ نږدې حالت فعال دی.',
        }
      : {
          incoming: 'Incoming call',
          connecting: 'Connecting…',
          speaking: 'Mariana is speaking',
          listening: 'Listening… say "OK" or reply',
          connected: 'Connected',
          accept: 'Accept',
          decline: 'Decline',
          end: 'End',
          done: 'Done',
          snooze: '10 min',
          remindLater: 'Remind me',
          mute: 'Silence',
          unmute: 'Ring on',
          replay: 'Replay',
          alarm: 'Alarm',
          micOn: 'Speak',
          micOff: 'Muted',
          missed: 'Missed',
          sayOkHint: 'Say "OK" to finish or continue in Live Talk',
          liveTalk: 'Live Talk',
          closeCall: 'Back to chat',
          earpiece: 'Earpiece',
          speaker: 'Speaker',
          earpieceFallbackNote:
            'Mobile browsers limit top earpiece routing — soft close-to-ear mode is active.',
        };

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    if (isMountedRef.current) setIsListening(false);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopListening();
    };
  }, [stopListening]);

  // Ref-bridged listener starter so speaking callbacks can smoothly hand off to mic
  const handleUserSpeechRef = useRef<(transcript: string) => void>(() => undefined);

  const startListening = useCallback(() => {
    if (closingRef.current || !answeredRef.current || micMutedRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    stopListening();

    try {
      const rec = new Ctor();
      const item = activeReminderRef.current;
      const hasPashto = item ? /[ښږځڅڼړټډګېۍ]/.test(item.task) : false;
      const hasUrdu = item ? /[\u0600-\u06FF]/.test(item.task) : false;
      rec.lang =
        hasPashto || uiLang === 'ps'
          ? 'ps-PK'
          : hasUrdu || uiLang === 'ur'
          ? 'ur-PK'
          : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          stopListening();
          handleUserSpeechRef.current(transcript);
        }
      };
      rec.onerror = () => {
        if (isMountedRef.current) setIsListening(false);
        recognitionRef.current = null;
      };
      rec.onend = () => {
        if (isMountedRef.current) setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      rec.start();
      if (isMountedRef.current) setIsListening(true);
    } catch {
      if (isMountedRef.current) setIsListening(false);
    }
  }, [stopListening, uiLang]);

  const speakLineAndThen = useCallback(
    async (item: ReminderItem, text: string, after: () => void) => {
      stopListening();
      if (!isMountedRef.current) return;
      setSpokenLine(text);

      if (!prefs.voiceSpeakEnabled) {
        after();
        return;
      }

      await speakReminderWithBestVoice(item, uiLang, voiceId, {
        customText: text,
        outputMode: outputModeRef.current,
        onScriptResolved: (s) => isMountedRef.current && setSpokenLine(s),
        onOutputApplied: (res) => {
          if (isMountedRef.current) setHardwareRouted(res.routedToHardware);
        },
        onSpeakingChange: (speaking) => {
          if (!isMountedRef.current) return;
          setIsSpeaking(speaking);
          if (!speaking) {
            window.setTimeout(() => {
              if (isMountedRef.current && answeredRef.current && !closingRef.current) {
                after();
              }
            }, 220);
          }
        },
      });
    },
    [prefs.voiceSpeakEnabled, stopListening, uiLang, voiceId]
  );

  // Process what the user just spoke back on the call ("OK" -> warm goodbye -> auto hang up!)
  handleUserSpeechRef.current = (transcript: string) => {
    const item = activeReminderRef.current;
    if (!item || closingRef.current) return;
    setHeardLine(transcript);
    const intent = classifyCallReplyIntent(transcript);

    if (intent === 'ack_done') {
      closingRef.current = true;
      const bye = buildCallGoodbyeReply(item, uiLang, voiceGender);
      void speakLineAndThen(item, bye, () => {
        ringtoneRef.current?.stop();
        stopReminderSpeech();
        stopListening();
        onMarkDone(item.id);
      });
      return;
    }

    if (intent === 'snooze') {
      closingRef.current = true;
      const snoozeMsg = buildCallSnoozeReply(item, uiLang, 10, voiceGender);
      void speakLineAndThen(item, snoozeMsg, () => {
        ringtoneRef.current?.stop();
        stopReminderSpeech();
        stopListening();
        onSnooze(item.id, 10);
      });
      return;
    }

    // Conversational reply (e.g. user asks a quick question on the reminder call!)
    setIsPreparingVoice(true);
    void fetchReminderCallReply(item, transcript, uiLang, voiceGender).then((reply) => {
      if (!isMountedRef.current || closingRef.current) return;
      setIsPreparingVoice(false);
      const line = reply || buildCallGoodbyeReply(item, uiLang, voiceGender);
      void speakLineAndThen(item, line, () => {
        if (!micMutedRef.current) startListening();
      });
    });
  };

  // Instant ring: open call screen immediately on a pure local trigger with zero network delay.
  // Heavy voice synthesis / live connection starts ONLY after the user taps Accept.
  useEffect(() => {
    closingRef.current = false;
    setAnswered(false);
    setMutedRing(false);
    setIsSpeaking(false);
    setIsListening(false);
    setMicMuted(false);
    setCallSeconds(0);
    setHeardLine('');
    setSpokenLine(
      buildSpokenReminderAnnouncement(reminder, uiLang, {
        gender: voiceGender,
        nickname,
      })
    );

    const tone = new ReminderRingtone();
    ringtoneRef.current = tone;
    tone.start(prefs.soundEnabled, prefs.vibrationEnabled);

    return () => {
      tone.stop();
      if (pickupPauseTimerRef.current !== null) {
        window.clearTimeout(pickupPauseTimerRef.current);
        pickupPauseTimerRef.current = null;
      }
      stopReminderSpeech();
      stopListening();
      prepareAbortRef.current?.abort();
      prepareAbortRef.current = null;
      preparedRef.current?.dispose();
      preparedRef.current = null;
      preparePromiseRef.current = null;
      disposePrewarmedVoice(reminder.id);
    };
  }, [
    reminder,
    prefs.soundEnabled,
    prefs.vibrationEnabled,
    uiLang,
    voiceGender,
    nickname,
    stopListening,
  ]);

  // Mute / unmute ringtone while ringing
  useEffect(() => {
    if (!reminder || answered) return;
    if (mutedRing) {
      ringtoneRef.current?.stop();
    } else if (prefs.soundEnabled || prefs.vibrationEnabled) {
      ringtoneRef.current?.start(prefs.soundEnabled, prefs.vibrationEnabled);
    }
  }, [answered, mutedRing, prefs.soundEnabled, prefs.vibrationEnabled, reminder]);

  // Real call duration timer once answered
  useEffect(() => {
    if (!answered) return;
    const id = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [answered]);

  const playInitialVoiceAndListen = useCallback(
    async (item: ReminderItem) => {
      if (!prefs.voiceSpeakEnabled) {
        startListening();
        return;
      }
      stopReminderSpeech();
      stopListening();

      const afterSpeech = () => {
        if (!isMountedRef.current || closingRef.current) return;
        setIsSpeaking(false);
        if (!micMutedRef.current) {
          window.setTimeout(() => startListening(), 260);
        }
      };

      // 1) Already pre-rendered while ringing -> INSTANT zero-lag human voice!
      if (preparedRef.current?.audioBlobUrl) {
        setSpokenLine(preparedRef.current.script);
        setIsPreparingVoice(false);
        setIsSpeaking(true);
        const ok = playPreparedAudioUrl(
          preparedRef.current.audioBlobUrl,
          afterSpeech,
          () => {
            if (!isMountedRef.current) return;
            speakReminderAnnouncement(
              item,
              uiLang,
              preparedRef.current?.script,
              afterSpeech,
              outputModeRef.current
            );
          },
          {
            outputMode: outputModeRef.current,
            onOutputApplied: (res) => {
              if (isMountedRef.current) setHardwareRouted(res.routedToHardware);
            },
          }
        );
        if (ok) return;
      }

      // 2) Pre-render still finishing -> wait cleanly
      if (preparePromiseRef.current) {
        setIsPreparingVoice(true);
        const prepared = await preparePromiseRef.current;
        if (!isMountedRef.current || closingRef.current) return;
        setIsPreparingVoice(false);
        setSpokenLine(prepared.script);
        if (prepared.audioBlobUrl) {
          setIsSpeaking(true);
          const ok = playPreparedAudioUrl(
            prepared.audioBlobUrl,
            afterSpeech,
            () => {
              if (!isMountedRef.current) return;
              speakReminderAnnouncement(
                item,
                uiLang,
                prepared.script,
                afterSpeech,
                outputModeRef.current
              );
            },
            {
              outputMode: outputModeRef.current,
              onOutputApplied: (res) => {
                if (isMountedRef.current) setHardwareRouted(res.routedToHardware);
              },
            }
          );
          if (ok) return;
        }
        setIsSpeaking(true);
        speakReminderAnnouncement(
          item,
          uiLang,
          prepared.script,
          afterSpeech,
          outputModeRef.current
        );
        return;
      }

      // 3) Replay fallback
      setIsPreparingVoice(true);
      await speakReminderWithBestVoice(item, uiLang, voiceId, {
        customText: spokenLine || undefined,
        outputMode: outputModeRef.current,
        onScriptResolved: (s) => isMountedRef.current && setSpokenLine(s),
        onOutputApplied: (res) => {
          if (isMountedRef.current) setHardwareRouted(res.routedToHardware);
        },
        onSpeakingChange: (sp) => {
          if (!isMountedRef.current) return;
          setIsPreparingVoice(false);
          setIsSpeaking(sp);
          if (!sp) afterSpeech();
        },
      });
    },
    [prefs.voiceSpeakEnabled, spokenLine, startListening, stopListening, uiLang, voiceId]
  );

  const handleToggleOutputMode = useCallback(() => {
    const next: AudioOutputMode = outputModeRef.current === 'earpiece' ? 'speaker' : 'earpiece';
    outputModeRef.current = next;
    setOutputMode(next);
    saveAudioOutputMode(next);
    void setActiveReminderOutputMode(next).then((res) => {
      if (isMountedRef.current) {
        setHardwareRouted(res.routedToHardware);
      }
    });
  }, []);

  const teardownCall = useCallback(() => {
    closingRef.current = true;
    if (pickupPauseTimerRef.current !== null) {
      window.clearTimeout(pickupPauseTimerRef.current);
      pickupPauseTimerRef.current = null;
    }
    ringtoneRef.current?.stop();
    stopReminderSpeech();
    stopListening();
    disposePrewarmedVoice(reminder.id);
  }, [reminder.id, stopListening]);

  const handleEnd = useCallback(() => {
    teardownCall();
    onDismiss(reminder.id);
  }, [onDismiss, reminder.id, teardownCall]);

  // Allow closing anytime with Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleEnd();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleEnd]);

  // No early return inside Inner — Rules of Hooks guaranteed 100% deterministic!
  const isOverdue = Date.now() - reminder.dueAt > 2 * 60_000;
  const hasSpeechRec = Boolean(getSpeechRecognitionCtor());

  const handleAccept = () => {
    ringtoneRef.current?.stop();
    setAnswered(true);
    setCallSeconds(0);
    setIsPreparingVoice(prefs.voiceSpeakEnabled);

    // Grab silently pre-warmed audio immediately if ready; otherwise connect lazily right now
    if (prefs.voiceSpeakEnabled && !preparePromiseRef.current) {
      const prewarmed = consumePrewarmedVoice(reminder.id);
      if (prewarmed) {
        preparePromiseRef.current = prewarmed;
        void prewarmed.then((res) => {
          if (isMountedRef.current && !closingRef.current) {
            preparedRef.current = res;
            setSpokenLine(res.script);
          } else {
            res.dispose();
          }
        });
      } else {
        const abort = new AbortController();
        prepareAbortRef.current = abort;
        const freshPromise = prepareReminderVoice(reminder, uiLang, {
          voiceId,
          gender: voiceGender,
          nickname,
          signal: abort.signal,
        });
        preparePromiseRef.current = freshPromise;
        void freshPromise.then((res) => {
          if (isMountedRef.current && !closingRef.current && !abort.signal.aborted) {
            preparedRef.current = res;
            setSpokenLine(res.script);
          } else {
            res.dispose();
          }
        });
      }
    }

    // Subtle natural 450ms phone-pickup pause before speaking — dignified & human
    if (pickupPauseTimerRef.current !== null) {
      window.clearTimeout(pickupPauseTimerRef.current);
    }
    pickupPauseTimerRef.current = window.setTimeout(() => {
      pickupPauseTimerRef.current = null;
      if (isMountedRef.current && !closingRef.current) {
        void playInitialVoiceAndListen(reminder);
      }
    }, 450);
  };

  const handleReplay = () => {
    void playInitialVoiceAndListen(reminder);
  };

  const handleToggleMic = () => {
    if (micMuted) {
      setMicMuted(false);
      if (!isSpeaking && !isPreparingVoice) startListening();
    } else {
      setMicMuted(true);
      stopListening();
    }
  };

  const handleSnooze = () => {
    teardownCall();
    onSnooze(reminder.id, 10);
  };

  const handleDone = () => {
    teardownCall();
    onMarkDone(reminder.id);
  };

  const handleContinueLive = () => {
    teardownCall();
    if (onStartLiveCall) {
      onStartLiveCall(reminder);
    } else {
      onMarkDone(reminder.id);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Mariana"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[70] flex flex-col justify-between text-white overflow-hidden select-none no-print bg-[#070b14]"
    >
      {/* Full-bleed flagship contact poster wallpaper */}
      <img
        src="/assets/mariana-call-wallpaper.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#060a12]/65 via-[#070b14]/35 to-[#05070c]/95 pointer-events-none"
      />

      {/* Top safe-area status line: Alarm (.ics) shortcut + status + ALWAYS-VISIBLE X close button */}
      <div className="relative z-20 flex items-center justify-between px-5 pt-10 sm:pt-12 text-sm font-medium text-white/80">
        <button
          type="button"
          onClick={() => downloadReminderIcs(reminder)}
          aria-label={labels.alarm}
          title={labels.alarm}
          className="h-11 w-11 rounded-full bg-white/12 hover:bg-white/22 active:scale-95 backdrop-blur-md flex items-center justify-center text-white/90 cursor-pointer transition-all"
        >
          <CalendarPlus className="w-4.5 h-4.5" />
        </button>
        {answered ? (
          <span className="tabular-nums tracking-wide text-white/90">
            {isPreparingVoice ? labels.connecting : formatDuration(callSeconds)}
          </span>
        ) : (
          <span className="tracking-wide">{labels.incoming}</span>
        )}
        <button
          type="button"
          onClick={handleEnd}
          aria-label={labels.closeCall}
          title={labels.closeCall}
          className="h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-md flex items-center justify-center text-white cursor-pointer transition-all"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Upper-center caller identity */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 mt-5 mb-auto">
        <div className="relative flex items-center justify-center mb-5">
          {!answered && (
            <>
              <span
                aria-hidden="true"
                className="absolute h-36 w-36 rounded-full border border-white/15 animate-ping [animation-duration:2.6s]"
              />
              <span
                aria-hidden="true"
                className="absolute h-32 w-32 rounded-full border border-white/20 animate-pulse [animation-duration:2s]"
              />
            </>
          )}
          <div
            className={`relative h-24 w-24 sm:h-28 sm:w-28 rounded-full flex items-center justify-center backdrop-blur-md border transition-transform duration-300 ${
              answered && isSpeaking
                ? 'bg-white/15 border-white/45 scale-105'
                : answered && isListening
                ? 'bg-emerald-500/20 border-emerald-300/60 scale-105'
                : 'bg-white/10 border-white/25'
            }`}
          >
            <span className="font-display text-4xl sm:text-5xl font-medium text-white tracking-tight">
              M
            </span>
          </div>
        </div>

        <h2 className="font-display text-[2.6rem] sm:text-5xl font-medium tracking-tight text-white leading-none">
          Mariana
        </h2>

        <p
          dir="auto"
          className="mt-2.5 max-w-xs text-base text-white/80 font-normal leading-snug line-clamp-2"
        >
          {reminder.task}
        </p>

        <div className="mt-1.5 flex items-center gap-2 text-xs text-white/60 tabular-nums">
          <span>{formatReminderTime(reminder.dueAt, uiLang)}</span>
          {isOverdue && (
            <>
              <span aria-hidden="true">·</span>
              <span>{labels.missed}</span>
            </>
          )}
        </div>

        {/* Live speech / listening waveform + clean unboxed captions */}
        {answered && (
          <div className="mt-7 w-full max-w-sm flex flex-col items-center gap-3.5">
            <div className="flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
              {[0.55, 0.9, 1, 0.72, 0.48, 0.85, 0.6].map((scale, idx) => (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-300 ${
                    isListening
                      ? 'bg-emerald-300 animate-pulse'
                      : isSpeaking
                      ? 'bg-white/90 animate-pulse'
                      : 'bg-white/35'
                  }`}
                  style={{
                    height: isSpeaking || isListening ? `${Math.round(scale * 26)}px` : '6px',
                    animationDelay: `${idx * 105}ms`,
                  }}
                />
              ))}
            </div>
            <p
              className={`text-xs font-medium ${
                isListening ? 'text-emerald-300' : 'text-white/70'
              }`}
            >
              {isPreparingVoice
                ? labels.connecting
                : isSpeaking
                ? labels.speaking
                : isListening
                ? labels.listening
                : labels.connected}
            </p>
            {spokenLine && (
              <p
                dir="auto"
                className="text-sm sm:text-[15px] leading-relaxed text-white/90 max-w-xs px-2 font-normal"
              >
                {spokenLine}
              </p>
            )}
            {heardLine && (
              <p
                dir="auto"
                className="text-xs text-emerald-200/85 max-w-xs px-2 italic"
              >
                “{heardLine}”
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom thumb-zone controls */}
      <div className="relative z-10 w-full max-w-sm mx-auto px-8 pb-11 sm:pb-13">
        {answered ? (
          <div className="space-y-7">
            {/* In-call utility row: Mic, Earpiece/Speaker, Replay, Snooze */}
            <div className="grid grid-cols-4 gap-3 justify-items-center">
              <button
                type="button"
                onClick={handleToggleMic}
                className="flex flex-col items-center gap-1.5 cursor-pointer group focus:outline-none"
              >
                <span
                  className={`h-13 w-13 rounded-full backdrop-blur-md flex items-center justify-center transition-all group-active:scale-95 ${
                    isListening
                      ? 'bg-emerald-500/80 text-white'
                      : micMuted
                      ? 'bg-white/90 text-slate-900'
                      : 'bg-white/14 group-hover:bg-white/22 text-white'
                  }`}
                >
                  {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </span>
                <span className="text-[11px] font-medium text-white/85 whitespace-nowrap">
                  {micMuted ? labels.micOff : labels.micOn}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleOutputMode}
                aria-pressed={outputMode === 'speaker'}
                aria-label={outputMode === 'speaker' ? labels.speaker : labels.earpiece}
                className="flex flex-col items-center gap-1.5 cursor-pointer group focus:outline-none"
              >
                <span
                  className={`h-13 w-13 rounded-full backdrop-blur-md flex items-center justify-center transition-all group-active:scale-95 ${
                    outputMode === 'speaker'
                      ? 'bg-white/92 text-slate-900 shadow-lg shadow-white/15'
                      : 'bg-white/14 group-hover:bg-white/22 text-white'
                  }`}
                >
                  {outputMode === 'speaker' ? (
                    <Volume2 className="w-5 h-5" />
                  ) : (
                    <Volume1 className="w-5 h-5" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-white/85 whitespace-nowrap">
                  {outputMode === 'speaker' ? labels.speaker : labels.earpiece}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReplay}
                className="flex flex-col items-center gap-1.5 cursor-pointer group focus:outline-none"
              >
                <span className="h-13 w-13 rounded-full bg-white/14 group-hover:bg-white/22 group-active:scale-95 backdrop-blur-md flex items-center justify-center transition-all">
                  <RotateCcw className="w-5 h-5 text-white" />
                </span>
                <span className="text-[11px] font-medium text-white/85 whitespace-nowrap">
                  {labels.replay}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSnooze}
                className="flex flex-col items-center gap-1.5 cursor-pointer group focus:outline-none"
              >
                <span className="h-13 w-13 rounded-full bg-white/14 group-hover:bg-white/22 group-active:scale-95 backdrop-blur-md flex items-center justify-center transition-all">
                  <Clock className="w-5 h-5 text-white" />
                </span>
                <span className="text-[11px] font-medium text-white/85 whitespace-nowrap">
                  {labels.snooze}
                </span>
              </button>
            </div>

            {outputMode === 'earpiece' && hardwareRouted === false && (
              <p className="text-center text-[11px] text-amber-200/80 leading-snug px-2">
                {labels.earpieceFallbackNote}
              </p>
            )}

            {hasSpeechRec && (
              <p className="text-center text-[11px] text-white/55 leading-snug">
                {labels.sayOkHint}
              </p>
            )}

            {/* Direct Live Voice Conversation handoff (ultra-realistic gemini-4-live native voice!) */}
            {onStartLiveCall && (
              <button
                type="button"
                onClick={handleContinueLive}
                className="w-full h-12 rounded-2xl bg-white/15 hover:bg-white/24 active:scale-[0.98] backdrop-blur-md border border-white/20 text-sm font-medium text-white flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Mic className="w-4 h-4 text-emerald-300" />
                {labels.liveTalk}
              </button>
            )}

            {/* Bottom call termination / completion dock */}
            <div className="flex items-center justify-around pt-1">
              <button
                type="button"
                onClick={handleEnd}
                className="flex flex-col items-center gap-2 cursor-pointer group focus:outline-none"
              >
                <span className="h-[72px] w-[72px] rounded-full bg-[#ff3b30] hover:bg-[#ff5147] group-active:scale-95 flex items-center justify-center shadow-2xl shadow-black/40 transition-all">
                  <PhoneOff className="w-7 h-7 text-white" />
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                  {labels.end}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDone}
                className="flex flex-col items-center gap-2 cursor-pointer group focus:outline-none"
              >
                <span className="h-[72px] w-[72px] rounded-full bg-[#30d158] hover:bg-[#43df68] group-active:scale-95 flex items-center justify-center shadow-2xl shadow-black/40 transition-all">
                  <Check className="w-7 h-7 text-white stroke-[2.5]" />
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                  {labels.done}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-9">
            <div className="flex items-center justify-around px-2">
              <button
                type="button"
                onClick={handleSnooze}
                className="flex flex-col items-center gap-2 cursor-pointer group focus:outline-none min-w-[68px]"
              >
                <Clock className="w-5 h-5 text-white/85 group-hover:text-white transition-colors" />
                <span className="text-xs font-medium text-white/80 whitespace-nowrap">
                  {labels.remindLater}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleOutputMode}
                aria-pressed={outputMode === 'speaker'}
                className="flex flex-col items-center gap-2 cursor-pointer group focus:outline-none min-w-[68px]"
              >
                {outputMode === 'speaker' ? (
                  <Volume2 className="w-5 h-5 text-white transition-colors" />
                ) : (
                  <Volume1 className="w-5 h-5 text-white/85 group-hover:text-white transition-colors" />
                )}
                <span className="text-xs font-medium text-white/80 whitespace-nowrap">
                  {outputMode === 'speaker' ? labels.speaker : labels.earpiece}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMutedRing((v) => !v)}
                className="flex flex-col items-center gap-2 cursor-pointer group focus:outline-none min-w-[68px]"
              >
                <BellOff
                  className={`w-5 h-5 transition-colors ${
                    mutedRing ? 'text-white' : 'text-white/85 group-hover:text-white'
                  }`}
                />
                <span className="text-xs font-medium text-white/80 whitespace-nowrap">
                  {mutedRing ? labels.unmute : labels.mute}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-around">
              <button
                type="button"
                onClick={handleEnd}
                className="flex flex-col items-center gap-2.5 cursor-pointer group focus:outline-none"
              >
                <span className="h-[76px] w-[76px] rounded-full bg-[#ff3b30] hover:bg-[#ff5147] group-active:scale-95 flex items-center justify-center shadow-2xl shadow-black/45 transition-all">
                  <PhoneOff className="w-8 h-8 text-white" />
                </span>
                <span className="text-sm font-medium text-white/95 whitespace-nowrap">
                  {labels.decline}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAccept}
                className="flex flex-col items-center gap-2.5 cursor-pointer group focus:outline-none"
              >
                <span className="relative flex items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#30d158]/35 animate-ping [animation-duration:1.8s]"
                  />
                  <span className="relative h-[76px] w-[76px] rounded-full bg-[#30d158] hover:bg-[#43df68] group-active:scale-95 flex items-center justify-center shadow-2xl shadow-black/45 transition-all">
                    <Phone className="w-8 h-8 text-white" />
                  </span>
                </span>
                <span className="text-sm font-medium text-white/95 whitespace-nowrap">
                  {labels.accept}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ReminderCallModal: React.FC<ReminderCallModalProps> = (props) => {
  if (!props.reminder) return null;
  return (
    <ReminderCallModalInner
      key={props.reminder.id}
      {...props}
      reminder={props.reminder}
    />
  );
};
