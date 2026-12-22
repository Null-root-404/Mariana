import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Captions,
  CaptionsOff,
  Check,
  ChevronDown,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneOff,
  RotateCw,
  Volume1,
  Volume2,
  X,
} from 'lucide-react';
import {
  getLiveVoiceOption,
  LIVE_VOICE_CATEGORIES,
} from '../data/liveVoices';
import { LiveVoiceId, UiLanguage, VoiceTranscriptTurn } from '../types/chat';
import {
  applyAudioOutputToContext,
  AudioOutputMode,
  loadAudioOutputMode,
  saveAudioOutputMode,
} from '../utils/audioOutput';
import { getUiText } from '../utils/i18n';

type CallPhase = 'connecting' | 'switching' | 'listening' | 'speaking' | 'error';

interface LiveVoiceModalProps {
  open: boolean;
  voice: LiveVoiceId;
  uiLang?: UiLanguage;
  memoryText: string;
  personalizationText?: string;
  resumeContext?: string;
  onVoiceChange: (voice: LiveVoiceId) => void;
  onSaveVoiceChat: (
    turns: VoiceTranscriptTurn[],
    durationSec: number,
    voiceId: LiveVoiceId
  ) => void;
  onClose: () => void;
  finishRef?: React.MutableRefObject<(() => void) | null>;
}

const TARGET_INPUT_RATE = 16_000;
const OUTPUT_SAMPLE_RATE = 24_000;
const BAR_COUNT = 56;

function resampleTo16kHz(input: Float32Array, sourceRate: number): Float32Array {
  if (Math.abs(sourceRate - TARGET_INPUT_RATE) < 1) {
    return input;
  }
  const ratio = sourceRate / TARGET_INPUT_RATE;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    if (end <= start) {
      result[i] = input[Math.min(start, input.length - 1)] ?? 0;
    } else {
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
      }
      result[i] = sum / (end - start);
    }
  }
  return result;
}

function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function decodeBase64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const bytes = new Uint8Array(sampleCount * 2);
  for (let i = 0; i < sampleCount * 2; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const floats = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floats;
}

function computeRms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / Math.max(1, samples.length));
}

function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  open,
  voice,
  uiLang = 'en',
  memoryText,
  personalizationText = '',
  resumeContext = '',
  onVoiceChange,
  onSaveVoiceChat,
  onClose,
  finishRef,
}) => {
  const t = getUiText(uiLang);
  const [phase, setPhase] = useState<CallPhase>('connecting');
  const [muted, setMuted] = useState(false);
  const [outputMode, setOutputMode] = useState<AudioOutputMode>(() =>
    loadAudioOutputMode()
  );
  const [showCaptions, setShowCaptions] = useState(true);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [turnsSnapshot, setTurnsSnapshot] = useState<VoiceTranscriptTurn[]>([]);
  const [captionRole, setCaptionRole] = useState<'user' | 'assistant' | null>(null);
  const [captionText, setCaptionText] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const outputModeRef = useRef<AudioOutputMode>(outputMode);
  outputModeRef.current = outputMode;
  const phaseRef = useRef<CallPhase>('connecting');
  phaseRef.current = phase;
  const inputLevelRef = useRef(0);
  const smoothLevelRef = useRef(0);
  const smoothBarsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const sessionTokenRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const callStartedAtRef = useRef<number>(0);
  const elapsedSecRef = useRef<number>(0);
  const intentionalCloseRef = useRef(false);
  const wasOpenRef = useRef(false);
  const memoryRef = useRef(memoryText);
  memoryRef.current = memoryText;
  const personalizationRef = useRef(personalizationText);
  personalizationRef.current = personalizationText;
  const resumeContextRef = useRef(resumeContext);
  resumeContextRef.current = resumeContext;
  const voiceRef = useRef<LiveVoiceId>(voice);
  voiceRef.current = voice;

  // Full call transcript tracking across turns and mid-call voice switches
  const turnsRef = useRef<VoiceTranscriptTurn[]>([]);
  const activeTurnRoleRef = useRef<'user' | 'assistant' | null>(null);
  const activeTurnTextRef = useRef<string>('');
  const activeTurnStartedAtRef = useRef<number>(0);
  const savedForSessionRef = useRef(false);

  const flushActiveTurn = useCallback(() => {
    const role = activeTurnRoleRef.current;
    const text = activeTurnTextRef.current.replace(/\s+/g, ' ').trim();
    if (role && text) {
      const list = turnsRef.current;
      const last = list[list.length - 1];
      if (last && last.role === role) {
        last.text = `${last.text} ${text}`.replace(/\s+/g, ' ').trim();
      } else {
        list.push({
          role,
          text,
          createdAt: activeTurnStartedAtRef.current || Date.now(),
        });
      }
      setTurnsSnapshot([...list]);
    }
    activeTurnRoleRef.current = null;
    activeTurnTextRef.current = '';
    activeTurnStartedAtRef.current = 0;
  }, []);

  const appendTranscriptDelta = useCallback(
    (role: 'user' | 'assistant', delta: string) => {
      if (!delta) return;
      if (activeTurnRoleRef.current !== role) {
        flushActiveTurn();
        activeTurnRoleRef.current = role;
        activeTurnStartedAtRef.current = Date.now();
        activeTurnTextRef.current = '';
      }
      activeTurnTextRef.current += delta;
      const display = activeTurnTextRef.current.replace(/\s+/g, ' ').trim();
      setCaptionRole(role);
      setCaptionText(display);
    },
    [flushActiveTurn]
  );

  const buildHistoryContextForReconnect = useCallback((): string => {
    flushActiveTurn();
    return turnsRef.current
      .slice(-8)
      .map((t) => `${t.role === 'user' ? 'User' : 'Mariana'}: ${t.text.slice(0, 260)}`)
      .join('\n');
  }, [flushActiveTurn]);

  const stopQueuedPlayback = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const cleanupAudioAndSocket = useCallback(
    (stopCallTimer: boolean) => {
      sessionTokenRef.current += 1;

      if (stopCallTimer && callTimerRef.current !== null) {
        window.clearInterval(callTimerRef.current);
        callTimerRef.current = null;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      stopQueuedPlayback();

      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'stop' }));
          }
          ws.close();
        } catch {
          // Ignore
        }
      }

      if (workletNodeRef.current) {
        try {
          workletNodeRef.current.port.onmessage = null;
          workletNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        workletNodeRef.current = null;
      }

      if (processorRef.current) {
        try {
          processorRef.current.onaudioprocess = null;
          processorRef.current.disconnect();
        } catch {
          // Ignore
        }
        processorRef.current = null;
      }

      if (inputAnalyserRef.current) {
        try {
          inputAnalyserRef.current.disconnect();
        } catch {
          // Ignore
        }
        inputAnalyserRef.current = null;
      }

      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        sourceNodeRef.current = null;
      }

      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
        mediaStreamRef.current = null;
      }

      if (inputCtxRef.current) {
        void inputCtxRef.current.close().catch(() => undefined);
        inputCtxRef.current = null;
      }

      if (outputCtxRef.current) {
        void outputCtxRef.current.close().catch(() => undefined);
        outputCtxRef.current = null;
      }

      outputAnalyserRef.current = null;
      outputGainRef.current = null;
      inputLevelRef.current = 0;
      smoothLevelRef.current = 0;
      smoothBarsRef.current.fill(0);
    },
    [stopQueuedPlayback]
  );

  const enqueueAudioChunk = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    const analyser = outputAnalyserRef.current;
    if (!outCtx || !analyser) return;

    try {
      if (outCtx.state === 'suspended') {
        void outCtx.resume().catch(() => undefined);
      }
      const floats = decodeBase64Pcm16ToFloat32(base64Pcm);
      if (floats.length === 0) return;

      const audioBuffer = outCtx.createBuffer(1, floats.length, OUTPUT_SAMPLE_RATE);
      audioBuffer.copyToChannel(floats, 0);

      const src = outCtx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(analyser);

      const now = outCtx.currentTime;
      if (nextStartTimeRef.current < now + 0.015) {
        nextStartTimeRef.current = now + 0.03;
      }
      src.start(nextStartTimeRef.current);
      nextStartTimeRef.current += audioBuffer.duration;

      activeSourcesRef.current.add(src);
      setPhase('speaking');

      src.onended = () => {
        activeSourcesRef.current.delete(src);
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
        if (
          activeSourcesRef.current.size === 0 &&
          phaseRef.current === 'speaking'
        ) {
          setPhase('listening');
        }
      };
    } catch {
      // Ignore malformed chunk gracefully
    }
  }, []);

  const connectLiveVoice = useCallback(
    async (selectedVoice: LiveVoiceId, isVoiceSwitch: boolean) => {
      cleanupAudioAndSocket(!isVoiceSwitch);
      const myToken = sessionTokenRef.current;
      intentionalCloseRef.current = false;

      setPhase(isVoiceSwitch ? 'switching' : 'connecting');
      setErrorMsg(null);
      if (!isVoiceSwitch) {
        setCaptionRole(null);
        setCaptionText('');
        setElapsedSec(0);
        elapsedSecRef.current = 0;
        callStartedAtRef.current = 0;
        setMuted(false);
        setTranscriptOpen(false);
        setVoicePickerOpen(false);
        turnsRef.current = [];
        setTurnsSnapshot([]);
        activeTurnRoleRef.current = null;
        activeTurnTextRef.current = '';
        activeTurnStartedAtRef.current = 0;
        savedForSessionRef.current = false;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setPhase('error');
        setErrorMsg('Live voice is not supported in this browser.');
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        setPhase('error');
        setErrorMsg('Web Audio is not available in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        if (myToken !== sessionTokenRef.current) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        mediaStreamRef.current = stream;

        let inputCtx: AudioContext;
        try {
          inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_RATE });
        } catch {
          inputCtx = new AudioCtx();
        }
        const outputCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        await Promise.all([
          inputCtx.resume().catch(() => undefined),
          outputCtx.resume().catch(() => undefined),
        ]);
        if (myToken !== sessionTokenRef.current) return;

        const outputAnalyser = outputCtx.createAnalyser();
        outputAnalyser.fftSize = 128;
        outputAnalyser.smoothingTimeConstant = 0.72;
        const outputGain = outputCtx.createGain();
        outputGain.gain.value = outputModeRef.current === 'speaker' ? 1.0 : 0.45;
        outputAnalyser.connect(outputGain);
        outputGain.connect(outputCtx.destination);
        outputAnalyserRef.current = outputAnalyser;
        outputGainRef.current = outputGain;

        void applyAudioOutputToContext(outputCtx, outputModeRef.current).then((res) => {
          if (outputGainRef.current === outputGain) {
            outputGain.gain.value =
              outputModeRef.current === 'speaker'
                ? 1.0
                : res.routedToHardware
                ? 0.92
                : 0.42;
          }
        });

        // 60fps studio-grade canvas acoustic visualizer (dual input/output FFT)
        const outBins = new Uint8Array(outputAnalyser.frequencyBinCount);
        const inBins = new Uint8Array(64);
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        let lastTime = performance.now();
        let clock = 0;

        const renderVisualizer = (now: number) => {
          if (myToken !== sessionTokenRef.current) return;
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          clock += dt;

          const canvas = canvasRef.current;
          if (canvas) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const rect = canvas.getBoundingClientRect();
            const w = Math.max(1, Math.round(rect.width));
            const h = Math.max(1, Math.round(rect.height));
            if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
              canvas.width = w * dpr;
              canvas.height = h * dpr;
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.clearRect(0, 0, w, h);

              const cx = w / 2;
              const cy = h / 2;
              const baseR = Math.min(w, h) * 0.28;
              const currentPhase = phaseRef.current;
              const isMutedNow = mutedRef.current;
              const isFemaleVoice = getLiveVoiceOption(voiceRef.current).gender === 'female';

              // Subtle hardware-inspired accent palette (zero neon)
              const accentRgb = isFemaleVoice ? '226, 184, 168' : '147, 197, 253';
              const neutralRgb = '203, 213, 225';

              let activeEnergy = 0;
              let freqSource: Uint8Array | null = null;

              if (currentPhase === 'speaking') {
                outputAnalyser.getByteFrequencyData(outBins);
                freqSource = outBins;
                let sum = 0;
                const count = Math.min(28, outBins.length);
                for (let i = 0; i < count; i++) sum += outBins[i];
                activeEnergy = Math.min(1, (sum / (count * 255)) * 1.9);
              } else if (currentPhase === 'listening' && !isMutedNow) {
                const inAnalyser = inputAnalyserRef.current;
                if (inAnalyser) {
                  inAnalyser.getByteFrequencyData(inBins);
                  freqSource = inBins;
                  let sum = 0;
                  const count = Math.min(28, inBins.length);
                  for (let i = 0; i < count; i++) sum += inBins[i];
                  activeEnergy = Math.min(
                    1,
                    Math.max(inputLevelRef.current * 4.5, (sum / (count * 255)) * 2.2)
                  );
                } else {
                  activeEnergy = Math.min(1, inputLevelRef.current * 4.5);
                }
              }

              smoothLevelRef.current +=
                (activeEnergy - smoothLevelRef.current) * 0.2;
              const level = smoothLevelRef.current;

              // Outer architectural reference ring
              const outerR = baseR * 1.48;
              ctx.beginPath();
              ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
              ctx.strokeStyle =
                currentPhase === 'error'
                  ? 'rgba(248, 113, 113, 0.2)'
                  : `rgba(${neutralRgb}, ${0.08 + level * 0.08})`;
              ctx.lineWidth = 1;
              ctx.stroke();

              // Precision inner hairline track
              const trackR = baseR * 1.04;
              ctx.beginPath();
              ctx.arc(cx, cy, trackR, 0, Math.PI * 2);
              ctx.strokeStyle =
                currentPhase === 'speaking'
                  ? `rgba(${accentRgb}, 0.34)`
                  : `rgba(${neutralRgb}, 0.14)`;
              ctx.lineWidth = 1;
              ctx.stroke();

              // Rotating arc indicator while connecting / switching
              if (
                (currentPhase === 'connecting' || currentPhase === 'switching') &&
                !prefersReducedMotion
              ) {
                const start = clock * 2.4;
                ctx.beginPath();
                ctx.arc(cx, cy, outerR, start, start + Math.PI * 0.48);
                ctx.strokeStyle = `rgba(${accentRgb}, 0.65)`;
                ctx.lineWidth = 1.5;
                ctx.lineCap = 'round';
                ctx.stroke();
              }

              // Soft internal acoustic disc
              const coreR = baseR * (0.86 + level * 0.09);
              const coreGrad = ctx.createRadialGradient(
                cx - coreR * 0.2,
                cy - coreR * 0.25,
                coreR * 0.08,
                cx,
                cy,
                coreR
              );
              if (currentPhase === 'error') {
                coreGrad.addColorStop(0, 'rgba(239, 68, 68, 0.22)');
                coreGrad.addColorStop(1, 'rgba(15, 23, 42, 0.55)');
              } else if (currentPhase === 'speaking') {
                coreGrad.addColorStop(0, `rgba(${accentRgb}, 0.36)`);
                coreGrad.addColorStop(0.55, `rgba(${accentRgb}, 0.12)`);
                coreGrad.addColorStop(1, 'rgba(15, 20, 28, 0.85)');
              } else if (isMutedNow) {
                coreGrad.addColorStop(0, 'rgba(100, 116, 139, 0.16)');
                coreGrad.addColorStop(1, 'rgba(15, 20, 28, 0.9)');
              } else {
                coreGrad.addColorStop(0, `rgba(${neutralRgb}, ${0.14 + level * 0.16})`);
                coreGrad.addColorStop(0.65, `rgba(${accentRgb}, ${0.05 + level * 0.14})`);
                coreGrad.addColorStop(1, 'rgba(15, 20, 28, 0.92)');
              }
              ctx.beginPath();
              ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
              ctx.fillStyle = coreGrad;
              ctx.fill();
              ctx.strokeStyle =
                currentPhase === 'speaking'
                  ? `rgba(${accentRgb}, 0.42)`
                  : isMutedNow
                  ? 'rgba(148, 163, 184, 0.18)'
                  : `rgba(${neutralRgb}, ${0.16 + level * 0.18})`;
              ctx.lineWidth = 1;
              ctx.stroke();

              // 56 precision radial equalizer bars driven by live FFT
              const bars = smoothBarsRef.current;
              const maxBarLen = baseR * 0.34;
              const minBarLen = 3.5;
              const barStartR = baseR * 1.12;

              for (let i = 0; i < BAR_COUNT; i++) {
                // Symmetric mirrored mapping around the vertical axis
                const mirrorIdx = i < BAR_COUNT / 2 ? i : BAR_COUNT - 1 - i;
                const ratio = mirrorIdx / (BAR_COUNT / 2 - 1);
                let targetVal = 0;

                if (currentPhase === 'error' || isMutedNow) {
                  targetVal = 0.04;
                } else if (freqSource && (currentPhase === 'speaking' || activeEnergy > 0.02)) {
                  const binIdx = Math.min(
                    freqSource.length - 1,
                    Math.floor(ratio * 24)
                  );
                  const rawFreq = (freqSource[binIdx] ?? 0) / 255;
                  targetVal = Math.min(1, rawFreq * 1.25);
                } else if (
                  (currentPhase === 'connecting' || currentPhase === 'switching') &&
                  !prefersReducedMotion
                ) {
                  targetVal = 0.14 + 0.1 * Math.sin(clock * 3.2 - i * 0.28);
                } else if (!prefersReducedMotion) {
                  // Gentle idle studio pulse while listening silently
                  targetVal = 0.08 + 0.045 * Math.sin(clock * 1.7 + i * 0.35);
                } else {
                  targetVal = 0.08;
                }

                bars[i] += (targetVal - bars[i]) * 0.26;
                const barLen = minBarLen + bars[i] * maxBarLen;
                const angle = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
                const cos = Math.cos(angle);
                const sin = Math.sin(angle);

                ctx.beginPath();
                ctx.moveTo(cx + cos * barStartR, cy + sin * barStartR);
                ctx.lineTo(
                  cx + cos * (barStartR + barLen),
                  cy + sin * (barStartR + barLen)
                );
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                const alpha =
                  currentPhase === 'error'
                    ? 0.22
                    : isMutedNow
                    ? 0.16
                    : currentPhase === 'speaking'
                    ? 0.35 + bars[i] * 0.6
                    : 0.22 + bars[i] * 0.55;
                ctx.strokeStyle =
                  currentPhase === 'speaking'
                    ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
                    : `rgba(${neutralRgb}, ${alpha.toFixed(3)})`;
                ctx.stroke();
              }

              // Center subtle live waveform line inside the disc
              if (currentPhase !== 'error') {
                const waveW = coreR * 1.1;
                const segments = 24;
                ctx.beginPath();
                for (let s = 0; s <= segments; s++) {
                  const t = s / segments;
                  const x = cx - waveW / 2 + t * waveW;
                  const envelope = Math.sin(t * Math.PI);
                  const amp = isMutedNow
                    ? 0
                    : (currentPhase === 'speaking'
                        ? 3 + level * 16
                        : 1.5 + level * 12) * envelope;
                  const y =
                    cy +
                    (prefersReducedMotion
                      ? 0
                      : Math.sin(t * Math.PI * 4 + clock * 6.5) * amp);
                  if (s === 0) ctx.moveTo(x, y);
                  else ctx.lineTo(x, y);
                }
                ctx.strokeStyle =
                  currentPhase === 'speaking'
                    ? `rgba(${accentRgb}, 0.85)`
                    : isMutedNow
                    ? 'rgba(148, 163, 184, 0.35)'
                    : `rgba(${neutralRgb}, ${0.42 + level * 0.45})`;
                ctx.lineWidth = 1.6;
                ctx.lineCap = 'round';
                ctx.stroke();
              }
            }
          }

          rafRef.current = requestAnimationFrame(renderVisualizer);
        };
        rafRef.current = requestAnimationFrame(renderVisualizer);

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
        wsRef.current = ws;

        const priorContext = isVoiceSwitch
          ? buildHistoryContextForReconnect()
          : resumeContextRef.current;

        const attachMicPipeline = async () => {
          if (myToken !== sessionTokenRef.current || !inputCtxRef.current) return;
          const ctx = inputCtxRef.current;
          const srcNode = ctx.createMediaStreamSource(stream);
          sourceNodeRef.current = srcNode;

          // Real microphone frequency analyser for accurate user speech bars
          try {
            const inAnalyser = ctx.createAnalyser();
            inAnalyser.fftSize = 128;
            inAnalyser.smoothingTimeConstant = 0.72;
            srcNode.connect(inAnalyser);
            inputAnalyserRef.current = inAnalyser;
          } catch {
            inputAnalyserRef.current = null;
          }

          const sendPcmFrame = (raw: Float32Array) => {
            if (myToken !== sessionTokenRef.current) return;
            if (mutedRef.current) {
              inputLevelRef.current = 0;
              return;
            }
            inputLevelRef.current = computeRms(raw);

            const socket = wsRef.current;
            if (!socket || socket.readyState !== WebSocket.OPEN) return;

            const pcm16k = resampleTo16kHz(raw, ctx.sampleRate);
            const b64 = float32ToPcm16Base64(pcm16k);
            try {
              socket.send(JSON.stringify({ type: 'audio', data: b64 }));
            } catch {
              // Ignore send failures during close
            }
          };

          if (typeof ctx.audioWorklet !== 'undefined' && typeof AudioWorkletNode !== 'undefined') {
            try {
              await ctx.audioWorklet.addModule('/pcm-worklet.js');
              if (myToken !== sessionTokenRef.current) return;
              const worklet = new AudioWorkletNode(ctx, 'pcm-capture-processor');
              workletNodeRef.current = worklet;
              worklet.port.onmessage = (ev: MessageEvent<Float32Array>) => {
                if (ev.data) sendPcmFrame(ev.data);
              };
              const silentGain = ctx.createGain();
              silentGain.gain.value = 0;
              srcNode.connect(worklet);
              worklet.connect(silentGain);
              silentGain.connect(ctx.destination);
              return;
            } catch {
              // Fallback cleanly to ScriptProcessorNode below
            }
          }

          if (myToken !== sessionTokenRef.current) return;
          const processor = ctx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;

          srcNode.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(ctx.destination);

          processor.onaudioprocess = (ev: AudioProcessingEvent) => {
            sendPcmFrame(ev.inputBuffer.getChannelData(0));
          };
        };

        ws.onopen = () => {
          if (myToken !== sessionTokenRef.current) {
            ws.close();
            return;
          }
          ws.send(
            JSON.stringify({
              type: 'start',
              voice: selectedVoice,
              memory: memoryRef.current,
              personalization: personalizationRef.current,
              recentContext: priorContext,
            })
          );
        };

        let readyHandled = false;
        ws.onmessage = (event) => {
          if (myToken !== sessionTokenRef.current) return;
          let msg: {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };
          try {
            msg = JSON.parse(String(event.data));
          } catch {
            return;
          }

          if (msg.type === 'ready' && !readyHandled) {
            readyHandled = true;
            setPhase('listening');
            void attachMicPipeline();
            if (callTimerRef.current === null) {
              callStartedAtRef.current = Date.now();
              callTimerRef.current = window.setInterval(() => {
                const secs = Math.floor(
                  (Date.now() - callStartedAtRef.current) / 1000
                );
                elapsedSecRef.current = secs;
                setElapsedSec(secs);
              }, 500);
            }
            return;
          }

          if (msg.type === 'audio' && msg.data) {
            enqueueAudioChunk(msg.data);
            return;
          }

          if (msg.type === 'interrupted') {
            stopQueuedPlayback();
            flushActiveTurn();
            setPhase('listening');
            return;
          }

          if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscriptDelta('user', msg.text);
            return;
          }

          if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscriptDelta('assistant', msg.text);
            return;
          }

          if (msg.type === 'turnComplete') {
            flushActiveTurn();
            if (activeSourcesRef.current.size === 0) {
              setPhase('listening');
            }
            return;
          }

          if (msg.type === 'error') {
            stopQueuedPlayback();
            flushActiveTurn();
            setPhase('error');
            setErrorMsg(
              msg.message || 'Live voice connection encountered an error.'
            );
            return;
          }

          if (
            msg.type === 'closed' &&
            !intentionalCloseRef.current &&
            phaseRef.current !== 'error'
          ) {
            flushActiveTurn();
            setPhase('error');
            setErrorMsg('Live voice session ended. Tap Retry to reconnect.');
          }
        };

        ws.onerror = () => {
          if (myToken !== sessionTokenRef.current || intentionalCloseRef.current) return;
          setPhase('error');
          setErrorMsg('Could not connect to live voice. Please try again.');
        };

        ws.onclose = () => {
          if (myToken !== sessionTokenRef.current || intentionalCloseRef.current) return;
          if (phaseRef.current === 'error') return;
          stopQueuedPlayback();
          flushActiveTurn();
          if (phaseRef.current === 'connecting' || phaseRef.current === 'switching') {
            setPhase('error');
            setErrorMsg('Connection closed before live voice started.');
          } else {
            setPhase('error');
            setErrorMsg('Connection dropped. Tap Reconnect to continue the call.');
          }
        };
      } catch (err) {
        if (myToken !== sessionTokenRef.current) return;
        const name = err instanceof Error ? err.name : '';
        setPhase('error');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg(
            'Microphone access was denied. Please allow microphone permission.'
          );
        } else {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Could not start live voice. Please try again.'
          );
        }
      }
    },
    [
      appendTranscriptDelta,
      buildHistoryContextForReconnect,
      cleanupAudioAndSocket,
      enqueueAudioChunk,
      flushActiveTurn,
      stopQueuedPlayback,
    ]
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      void connectLiveVoice(voiceRef.current, false);
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      intentionalCloseRef.current = true;
      cleanupAudioAndSocket(true);
    }
  }, [open, connectLiveVoice, cleanupAudioAndSocket]);

  useEffect(() => {
    return () => {
      intentionalCloseRef.current = true;
      cleanupAudioAndSocket(true);
    };
  }, [cleanupAudioAndSocket]);

  useEffect(() => {
    if (transcriptOpen) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcriptOpen, turnsSnapshot, captionText]);

  const finishAndSaveCall = useCallback(() => {
    intentionalCloseRef.current = true;
    flushActiveTurn();
    const collected = [...turnsRef.current];
    const duration = elapsedSecRef.current;
    const usedVoice = voiceRef.current;
    cleanupAudioAndSocket(true);

    if (!savedForSessionRef.current && collected.length > 0) {
      savedForSessionRef.current = true;
      onSaveVoiceChat(collected, duration, usedVoice);
    }
    turnsRef.current = [];
    setTurnsSnapshot([]);
    setTranscriptOpen(false);
    setVoicePickerOpen(false);
    onClose();
  }, [cleanupAudioAndSocket, flushActiveTurn, onClose, onSaveVoiceChat]);

  useEffect(() => {
    if (!finishRef) return;
    finishRef.current = finishAndSaveCall;
    return () => {
      finishRef.current = null;
    };
  }, [finishRef, finishAndSaveCall]);

  const handleSelectVoice = (nextVoice: LiveVoiceId) => {
    setVoicePickerOpen(false);
    if (nextVoice === voice) return;
    onVoiceChange(nextVoice);
    if (open) {
      void connectLiveVoice(nextVoice, true);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (voicePickerOpen) {
          setVoicePickerOpen(false);
        } else if (transcriptOpen) {
          setTranscriptOpen(false);
        } else {
          finishAndSaveCall();
        }
      } else if (e.key === ' ' && !voicePickerOpen && !transcriptOpen) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') {
          return;
        }
        e.preventDefault();
        setMuted((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, voicePickerOpen, transcriptOpen, finishAndSaveCall]);

  if (!open) return null;

  const activeVoice = getLiveVoiceOption(voice);
  const isFemale = activeVoice.gender === 'female';
  const isConnected =
    phase === 'listening' || phase === 'speaking' || phase === 'switching';

  const statusLabel =
    phase === 'connecting'
      ? t.connecting
      : phase === 'switching'
      ? t.switchingTo(activeVoice.name)
      : phase === 'speaking'
      ? t.speaking
      : phase === 'error'
      ? t.disconnected
      : muted
      ? t.micMuted
      : t.listening;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mariana Live Voice"
      className="fixed inset-0 z-50 flex flex-col bg-[#0c0f14] text-slate-100 select-none no-print"
    >
      {/* Subtle Architectural Radial Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{
          background: isFemale
            ? 'radial-gradient(60% 45% at 50% 44%, rgba(226,184,168,0.08) 0%, rgba(12,15,20,0) 72%)'
            : 'radial-gradient(60% 45% at 50% 44%, rgba(147,197,253,0.08) 0%, rgba(12,15,20,0) 72%)',
        }}
      />

      {/* Minimal 3-Zone Top Bar */}
      <header className="relative z-20 h-16 px-4 sm:px-7 flex items-center justify-between gap-4 border-b border-white/[0.06]">
        {/* Left: Wordmark + Call Timer */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <span className="font-display text-[17px] font-medium tracking-[-0.01em] text-slate-100 whitespace-nowrap">
            Mariana
          </span>
          {isConnected && (
            <>
              <span aria-hidden="true" className="text-slate-600 text-xs">
                ·
              </span>
              <span className="text-xs font-mono-tabular text-slate-400">
                {formatCallDuration(elapsedSec)}
              </span>
            </>
          )}
        </div>

        {/* Center: Direct 1-Tap Voice Selector */}
        <button
          type="button"
          onClick={() => setVoicePickerOpen(true)}
          aria-label={`Change voice. Current voice ${activeVoice.name}`}
          className="h-9 px-3 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <AudioLines
            className={`w-3.5 h-3.5 shrink-0 ${
              isFemale ? 'text-[#e2b8a8]' : 'text-[#93c5fd]'
            }`}
          />
          <span>{activeVoice.name}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>

        {/* Right: Transcript Drawer Trigger */}
        <div className="flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={() => setTranscriptOpen(true)}
            aria-label="Open call transcript"
            className="h-9 px-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.07] inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquareText className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{t.transcript}</span>
            {turnsSnapshot.length > 0 && (
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {turnsSnapshot.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Acoustic Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 min-h-0">
        <div className="relative w-64 h-64 sm:w-76 sm:h-76 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="w-full h-full block"
          />
        </div>

        {/* Calm Status Typography */}
        <div className="mt-4 text-center space-y-1">
          <p
            aria-live="polite"
            className="font-display text-xl sm:text-[22px] font-normal tracking-[-0.015em] text-slate-100"
          >
            {statusLabel}
          </p>
          <p className="text-xs text-slate-400">
            {activeVoice.name} · {activeVoice.tagline}
          </p>
        </div>

        {/* Error Recovery */}
        {phase === 'error' && errorMsg && (
          <div className="mt-6 max-w-sm text-center space-y-3">
            <p className="text-sm text-red-300/95 leading-relaxed">{errorMsg}</p>
            <button
              type="button"
              onClick={() =>
                void connectLiveVoice(voice, turnsRef.current.length > 0)
              }
              className="h-10 px-5 rounded-xl bg-slate-100 text-slate-900 text-xs font-semibold inline-flex items-center gap-2 hover:bg-white transition-colors cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {t.reconnect}
            </button>
          </div>
        )}

        {/* Crisp Live Caption Stage (RTL-safe for Pashto / Urdu / Arabic) */}
        {showCaptions && phase !== 'error' && (
          <div className="mt-8 w-full max-w-xl min-h-[58px] px-4 py-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] text-center flex flex-col items-center justify-center">
            {captionText ? (
              <>
                <span className="text-[11px] font-medium text-slate-500 mb-1">
                  {captionRole === 'user' ? 'You' : activeVoice.name}
                </span>
                <p
                  dir="auto"
                  className={`text-sm leading-relaxed max-h-24 overflow-y-auto chat-scrollbar w-full ${
                    captionRole === 'user' ? 'text-slate-300' : 'text-slate-100'
                  }`}
                >
                  {captionText}
                </p>
              </>
            ) : (
              <p dir="auto" className="text-xs text-slate-500">
                {t.speakNaturallyHint}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Refined Studio Bottom Control Dock */}
      <footer className="relative z-10 pb-8 sm:pb-10 pt-4 px-5 flex flex-col items-center gap-2.5">
        <div
          role="toolbar"
          aria-label="Call controls"
          className="flex items-center gap-2 p-2 rounded-2xl bg-white/[0.05] border border-white/[0.09] backdrop-blur-xl"
        >
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={muted}
            aria-keyshortcuts="Space"
            className={`h-12 w-12 sm:w-auto sm:px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              muted
                ? 'bg-slate-100 text-slate-900 hover:bg-white'
                : 'bg-white/[0.06] text-slate-100 hover:bg-white/[0.12]'
            }`}
          >
            {muted ? (
              <MicOff className="w-4 h-4 shrink-0" />
            ) : (
              <Mic className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">{muted ? t.unmute : t.mute}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            aria-label={showCaptions ? 'Hide captions' : 'Show captions'}
            aria-pressed={showCaptions}
            className={`h-12 w-12 sm:w-auto sm:px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              showCaptions
                ? 'bg-white/[0.1] text-white'
                : 'bg-transparent text-slate-400 hover:bg-white/[0.08] hover:text-slate-100'
            }`}
          >
            {showCaptions ? (
              <Captions className="w-4 h-4 shrink-0" />
            ) : (
              <CaptionsOff className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">{t.captions}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next: AudioOutputMode =
                outputModeRef.current === 'earpiece' ? 'speaker' : 'earpiece';
              outputModeRef.current = next;
              setOutputMode(next);
              saveAudioOutputMode(next);
              const outCtx = outputCtxRef.current;
              const outGain = outputGainRef.current;
              if (outGain) {
                outGain.gain.value = next === 'speaker' ? 1.0 : 0.42;
              }
              if (outCtx) {
                void applyAudioOutputToContext(outCtx, next).then((res) => {
                  if (outputGainRef.current === outGain && outGain) {
                    outGain.gain.value =
                      next === 'speaker' ? 1.0 : res.routedToHardware ? 0.92 : 0.42;
                  }
                });
              }
            }}
            aria-label={outputMode === 'speaker' ? 'Speaker' : 'Earpiece'}
            aria-pressed={outputMode === 'speaker'}
            className={`h-12 w-12 sm:w-auto sm:px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              outputMode === 'speaker'
                ? 'bg-white/[0.14] text-white'
                : 'bg-transparent text-slate-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {outputMode === 'speaker' ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <Volume1 className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {outputMode === 'speaker'
                ? uiLang === 'ur'
                  ? 'کھلا اسپیکر'
                  : uiLang === 'ps'
                  ? 'خلاص سپیکر'
                  : 'Speaker'
                : uiLang === 'ur'
                ? 'اوپری اسپیکر'
                : uiLang === 'ps'
                ? 'پورتنی سپیکر'
                : 'Earpiece'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setVoicePickerOpen(true)}
            aria-label="Choose voice"
            className="h-12 w-12 sm:w-auto sm:px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium bg-transparent text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
          >
            <AudioLines className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{t.voice}</span>
          </button>

          <div aria-hidden="true" className="h-6 w-px bg-white/[0.1] mx-0.5" />

          <button
            type="button"
            onClick={finishAndSaveCall}
            aria-label="End live voice call"
            className="h-12 px-4 sm:px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4 shrink-0" />
            <span>{t.end}</span>
          </button>
        </div>
        <p dir="auto" className="text-[11px] text-slate-500">
          {t.autoSaveCallHint}
        </p>
      </footer>

      {/* Scrollable Live Transcript Sheet */}
      {transcriptOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Live call transcript"
        >
          <div
            onClick={() => setTranscriptOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#11151d] border border-white/[0.1] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5" />
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-medium text-white">
                  {t.callTranscript}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                  {turnsSnapshot.length}{' '}
                  {turnsSnapshot.length === 1 ? 'message' : 'messages'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTranscriptOpen(false)}
                aria-label="Close transcript"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto chat-scrollbar space-y-4 flex-1 select-text">
              {turnsSnapshot.length === 0 && !captionText ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  Your live conversation will appear here as you speak.
                </p>
              ) : (
                <>
                  {turnsSnapshot.map((turn, idx) => (
                    <div
                      key={`${turn.createdAt}-${idx}`}
                      className="pb-4 border-b border-white/[0.06] last:border-b-0 last:pb-0"
                    >
                      <p className="text-[11px] font-medium text-slate-500 mb-1">
                        {turn.role === 'user' ? 'You' : activeVoice.name}
                      </p>
                      <p
                        dir="auto"
                        className={`text-sm leading-relaxed ${
                          turn.role === 'user' ? 'text-slate-300' : 'text-slate-100'
                        }`}
                      >
                        {turn.text}
                      </p>
                    </div>
                  ))}
                  {captionText && (
                    <div className="pt-2 border-t border-white/[0.06]">
                      <p className="text-[11px] font-medium text-slate-500 mb-1">
                        {captionRole === 'user' ? 'You' : activeVoice.name}
                      </p>
                      <p
                        dir="auto"
                        className="text-sm leading-relaxed text-slate-200/90"
                      >
                        {captionText}
                      </p>
                    </div>
                  )}
                </>
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>
      )}

      {/* Refined Choose Voice Sheet */}
      {voicePickerOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Choose voice"
        >
          <div
            onClick={() => setVoicePickerOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#11151d] border border-white/[0.1] shadow-2xl overflow-hidden">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5" />
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-medium text-white">
                  Voice
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Switch seamlessly without losing context
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoicePickerOpen(false)}
                aria-label="Close voice picker"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-5 max-h-[70vh] overflow-y-auto chat-scrollbar">
              {LIVE_VOICE_CATEGORIES.map((category) => (
                <div key={category.gender}>
                  <p className="text-xs font-medium text-slate-400 mb-2 px-2">
                    {category.label}
                  </p>
                  <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
                    {category.voices.map((option) => {
                      const selected = voice === option.id;
                      const accentClass =
                        category.gender === 'female'
                          ? 'text-[#e2b8a8]'
                          : 'text-[#93c5fd]';
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleSelectVoice(option.id)}
                          className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-white/[0.07]'
                              : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm">
                              <span className="font-medium text-white">
                                {option.name}
                              </span>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="text-xs text-slate-400">
                                {option.tagline}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {option.description}
                            </p>
                          </div>
                          {selected && (
                            <Check className={`w-4 h-4 shrink-0 ${accentClass}`} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
