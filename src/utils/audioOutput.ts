export type AudioOutputMode = 'earpiece' | 'speaker';

export const AUDIO_OUTPUT_MODE_KEY = 'mariana_audio_output_mode_v1';

export interface AudioOutputResult {
  mode: AudioOutputMode;
  routedToHardware: boolean;
  deviceLabel: string | null;
}

type SinkCapableElement = HTMLMediaElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

type SinkCapableContext = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

type NavigatorWithAudioSession = Navigator & {
  audioSession?: {
    type?: string;
  };
};

export function loadAudioOutputMode(): AudioOutputMode {
  try {
    const raw = localStorage.getItem(AUDIO_OUTPUT_MODE_KEY);
    if (raw === 'speaker' || raw === 'earpiece') return raw;
  } catch {
    // Ignore storage errors
  }
  // Default to top earpiece / quiet handset mode as requested
  return 'earpiece';
}

export function saveAudioOutputMode(mode: AudioOutputMode): void {
  try {
    localStorage.setItem(AUDIO_OUTPUT_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function supportsHardwareSinkRouting(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaOk =
    typeof HTMLMediaElement !== 'undefined' &&
    'setSinkId' in HTMLMediaElement.prototype;
  const ctxOk =
    typeof AudioContext !== 'undefined' &&
    'setSinkId' in AudioContext.prototype;
  return mediaOk || ctxOk;
}

function setBrowserAudioSessionType(mode: AudioOutputMode): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as NavigatorWithAudioSession;
  if (!nav.audioSession) return;
  try {
    // 'play-and-record' hints iOS Safari / WebKit to use the call receiver/earpiece
    // while 'playback' prefers the loud open speaker.
    nav.audioSession.type = mode === 'earpiece' ? 'play-and-record' : 'playback';
  } catch {
    // Ignore unsupported session modes
  }
}

async function pickPreferredOutputDevice(
  mode: AudioOutputMode
): Promise<{ deviceId: string; label: string } | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return null;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter(
      (d) => d.kind === 'audiooutput' && Boolean(d.deviceId)
    );
    if (outputs.length === 0) return null;

    if (mode === 'earpiece') {
      const earpieceMatch = outputs.find((d) =>
        /(earpiece|handset|receiver|built-?in receiver|communications|phone)/i.test(
          `${d.deviceId} ${d.label}`
        )
      );
      if (earpieceMatch) {
        return { deviceId: earpieceMatch.deviceId, label: earpieceMatch.label || 'Earpiece' };
      }

      const commMatch = outputs.find((d) => d.deviceId === 'communications');
      if (commMatch) {
        return { deviceId: commMatch.deviceId, label: commMatch.label || 'Handset' };
      }

      // Check for wired/bluetooth headset before assuming loudspeaker
      const headsetMatch = outputs.find((d) =>
        /(headset|headphone|earbud|airpod|bluetooth)/i.test(d.label)
      );
      if (headsetMatch) {
        return { deviceId: headsetMatch.deviceId, label: headsetMatch.label || 'Headset' };
      }
      return null;
    }

    // Speaker mode: explicitly prefer loudspeaker / speaker / default
    const speakerMatch = outputs.find((d) =>
      /(loudspeaker|speakerphone|speaker|external)/i.test(d.label) &&
      !/headphone|headset|earpiece|receiver/i.test(d.label)
    );
    if (speakerMatch) {
      return { deviceId: speakerMatch.deviceId, label: speakerMatch.label || 'Speaker' };
    }

    const defaultOut = outputs.find((d) => d.deviceId === 'default') || outputs[0];
    if (defaultOut) {
      return { deviceId: defaultOut.deviceId, label: defaultOut.label || 'Speaker' };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Applies earpiece vs. open-speaker routing to an HTMLAudioElement.
 * Uses hardware setSinkId + audioSession hints where supported, and applies
 * a soft private handset volume fallback when mobile browsers block earpiece selection.
 */
export async function applyAudioOutputToElement(
  audio: HTMLMediaElement,
  mode: AudioOutputMode
): Promise<AudioOutputResult> {
  setBrowserAudioSessionType(mode);
  const el = audio as SinkCapableElement;
  let routedToHardware = false;
  let deviceLabel: string | null = null;

  if (typeof el.setSinkId === 'function') {
    const target = await pickPreferredOutputDevice(mode);
    if (target) {
      try {
        await el.setSinkId(target.deviceId);
        routedToHardware = true;
        deviceLabel = target.label;
      } catch {
        // Browser refused sink switch — fall through to acoustic volume profile
      }
    }
  }

  // Acoustic fallback & level balancing:
  // If hardware earpiece wasn't explicitly exposed by the browser, use a softer
  // close-to-ear volume in earpiece mode vs. crisp full volume in open speaker mode.
  try {
    if (mode === 'speaker') {
      audio.volume = 1.0;
    } else {
      audio.volume = routedToHardware ? 0.92 : 0.42;
    }
  } catch {
    // Some mobile browsers treat element.volume as read-only
  }

  return { mode, routedToHardware, deviceLabel };
}

/**
 * Applies earpiece vs. open-speaker routing to a Web Audio AudioContext
 * (used by LiveVoiceModal real-time calls).
 */
export async function applyAudioOutputToContext(
  ctx: AudioContext,
  mode: AudioOutputMode
): Promise<AudioOutputResult> {
  setBrowserAudioSessionType(mode);
  const sinkCtx = ctx as SinkCapableContext;
  let routedToHardware = false;
  let deviceLabel: string | null = null;

  if (typeof sinkCtx.setSinkId === 'function') {
    const target = await pickPreferredOutputDevice(mode);
    if (target) {
      try {
        await sinkCtx.setSinkId(target.deviceId);
        routedToHardware = true;
        deviceLabel = target.label;
      } catch {
        // Ignore refusal; gain/EQ chain still adapts nicely
      }
    }
  }

  return { mode, routedToHardware, deviceLabel };
}
