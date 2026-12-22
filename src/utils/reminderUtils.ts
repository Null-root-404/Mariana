import type { ReminderItem, ReminderRepeat, UiLanguage } from '../types/chat';
import {
  applyAudioOutputToElement,
  AudioOutputMode,
  AudioOutputResult,
  loadAudioOutputMode,
} from './audioOutput';

export const REMINDERS_KEY = 'mariana_reminders_v1';
export const REMINDER_PREFS_KEY = 'mariana_reminder_prefs_v1';

export interface ReminderPrefs {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  voiceSpeakEnabled: boolean;
  notificationsEnabled: boolean;
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  soundEnabled: true,
  vibrationEnabled: true,
  voiceSpeakEnabled: true,
  notificationsEnabled: true,
};

function createReminderId(): string {
  return `rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function loadReminders(): ReminderItem[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is ReminderItem =>
          Boolean(r) &&
          typeof (r as ReminderItem).id === 'string' &&
          typeof (r as ReminderItem).task === 'string' &&
          typeof (r as ReminderItem).dueAt === 'number' &&
          Number.isFinite((r as ReminderItem).dueAt)
      )
      .map((r): ReminderItem => {
        const repeat: ReminderRepeat =
          r.repeat === 'daily' || r.repeat === 'weekdays' || r.repeat === 'weekly'
            ? r.repeat
            : 'none';
        const status: ReminderItem['status'] =
          r.status === 'snoozed' || r.status === 'done' || r.status === 'dismissed'
            ? r.status
            : 'pending';
        return {
          ...r,
          task: r.task.trim().slice(0, 220),
          originalNote:
            typeof r.originalNote === 'string' ? r.originalNote.slice(0, 320) : undefined,
          repeat,
          status,
          createdAt:
            typeof r.createdAt === 'number' && Number.isFinite(r.createdAt)
              ? r.createdAt
              : Date.now(),
        };
      })
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function saveReminders(items: ReminderItem[]): void {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadReminderPrefs(): ReminderPrefs {
  try {
    const raw = localStorage.getItem(REMINDER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_PREFS };
    const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      vibrationEnabled: parsed.vibrationEnabled !== false,
      voiceSpeakEnabled: parsed.voiceSpeakEnabled !== false,
      notificationsEnabled: parsed.notificationsEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_REMINDER_PREFS };
  }
}

export function saveReminderPrefs(prefs: ReminderPrefs): void {
  try {
    localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function computeNextRepeatTime(dueAt: number, repeat: ReminderRepeat): number | null {
  if (repeat === 'none') return null;
  const now = Date.now();
  const next = new Date(dueAt);
  let safety = 0;
  while (next.getTime() <= now && safety < 400) {
    safety += 1;
    if (repeat === 'daily') {
      next.setDate(next.getDate() + 1);
    } else if (repeat === 'weekly') {
      next.setDate(next.getDate() + 7);
    } else if (repeat === 'weekdays') {
      next.setDate(next.getDate() + 1);
      while (next.getDay() === 0 || next.getDay() === 6) {
        next.setDate(next.getDate() + 1);
      }
    }
  }
  return next.getTime();
}

const URDU_WORD_NUMBERS: Record<string, number> = {
  'ایک': 1, 'دو': 2, 'تین': 3, 'چار': 4, 'پانچ': 5, 'چھ': 6, 'سات': 7, 'آٹھ': 8, 'نو': 9, 'دس': 10,
  'گیارہ': 11, 'بارہ': 12, 'پندرہ': 15, 'بیس': 20, 'پچیس': 25, 'تیس': 30, 'چالیس': 40, 'پینتالیس': 45,
  'ساڑھے': 0.5,
  'یو': 1, 'دوه': 2, 'درې': 3, 'څلور': 4, 'پنځه': 5, 'شپږ': 6, 'اووه': 7, 'اوو': 7, 'اته': 8, 'نهه': 9, 'لس': 10,
  'یوولس': 11, 'دولس': 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30,
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, che: 6, cheh: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, no: 9, das: 10,
  gyarah: 11, barah: 12,
};

function normalizeDigits(input: string): string {
  // Convert Arabic-Indic / Extended Arabic-Indic (Urdu/Pashto) digits to ASCII
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function isReminderIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    /\b(remind me|call me (?:in|at|after)|ring me (?:in|at|after)|set (?:a |an )?(?:reminder|alarm)|don'?t let me forget|wake me up|alarm for|yaad dilana|yad dilana|yaad dila|yad dila|yaad karwana|alarm laga|remind kar|reminder laga|call kar(?:na|o| dena))\b/i.test(
      lower
    ) ||
    /(یاد دلانا|یاد دلا|یاد دلائیں|یاد دہانی|الارم لگا|الارم سیٹ|جگا دینا|جگا دیں|کال کرنا|کال کرو|فون کرنا|فون کرو|یاد کړه|یاد راکړه|زنګ ووهه|الارم)/.test(
      text
    )
  );
}

export interface ParsedReminderDraft {
  task: string;
  dueAt: number;
  repeat: ReminderRepeat;
  originalNote: string;
}

function extractClockTime(text: string): { hour: number; minute: number; matched: string } | null {
  const norm = normalizeDigits(text);
  const lower = norm.toLowerCase();

  // Check morning/afternoon/evening/night cues across EN / Roman Urdu / Urdu / Pashto
  // Carefully avoid matching Pashto "راته" ("to me") as Urdu "رات" ("night")!
  const isMorning = /\b(am|a\.m\.|morning|subah|suba|fajr|sahar)\b|(?:^|\s)(صبح|سهار|سحر|فجر)(?:$|\s|[،,.])/.test(lower);
  const isAfternoon = /\b(afternoon|dopahar|dopeher|dophar|zuhar|zuhr)\b|(?:^|\s)(دوپہر|غرمه)(?:$|\s|[،,.])/.test(lower);
  const isEvening = /\b(evening|shaam|sham|maghrib|asr)\b|(?:^|\s)(شام|ماښام|مازیګر)(?:$|\s|[،,.])/.test(lower);
  const isNight = /\b(pm|p\.m\.|night|raat|rat|isha)\b|(?:^|\s)(رات|شپه|شپې)(?:$|\s|[،,.])/.test(lower);
  const hasAm = /\b(am|a\.m\.)\b/.test(lower) || isMorning;
  const hasPm = /\b(pm|p\.m\.)\b/.test(lower) || (!isMorning && (isAfternoon || isEvening || isNight));

  // Pattern 1: HH:MM (optional am/pm)
  const colonMatch = norm.match(/(?:at|په|کو|بجے|بجو)?\s*\b(\d{1,2}):(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (colonMatch) {
    let hour = Number(colonMatch[1]);
    const minute = Number(colonMatch[2]);
    const ampm = (colonMatch[3] || '').toLowerCase();
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      if (ampm.startsWith('p') && hour < 12) hour += 12;
      else if (ampm.startsWith('a') && hour === 12) hour = 0;
      else if (!ampm && hour <= 12) {
        if (hasPm && hour < 12) hour += 12;
        if (hasAm && hour === 12) hour = 0;
      }
      return { hour, minute, matched: colonMatch[0] };
    }
  }

  // Pattern 2: "7 am", "7pm", "at 7", "7 baje", "7 بجے", "7 بجو"
  const numTimeMatch = norm.match(
    /(?:\bat\b\s*)?(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.|baje|bjy|bj|بجے|بجو|بج|o'?clock)/i
  );
  if (numTimeMatch) {
    let hour = Number(numTimeMatch[1]);
    const suffix = numTimeMatch[2].toLowerCase();
    if (hour >= 0 && hour <= 23) {
      if (suffix.startsWith('p') && hour < 12) hour += 12;
      else if (suffix.startsWith('a') && hour === 12) hour = 0;
      else if (hour <= 12) {
        if (hasPm && hour < 12) hour += 12;
        if (hasAm && hour === 12) hour = 0;
      }
      return { hour, minute: 0, matched: numTimeMatch[0] };
    }
  }

  // Pattern 3: Word hour + baje/بجے/بجو/am/pm ("سات بجے", "اوو بجو", "saat baje", "seven am")
  for (const [word, val] of Object.entries(URDU_WORD_NUMBERS)) {
    if (val < 1 || val > 12) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\s)(${escaped})\\s*(am|pm|baje|bjy|بجے|بجو|بج|o'?clock)(?:$|\\s|[،,.])`, 'i');
    const m = norm.match(re);
    if (m) {
      let hour = val;
      const suffix = m[2].toLowerCase();
      if (suffix.startsWith('p') && hour < 12) hour += 12;
      else if (suffix.startsWith('a') && hour === 12) hour = 0;
      else if (hasPm && hour < 12) hour += 12;
      else if (hasAm && hour === 12) hour = 0;
      const hasHalf = /ساڑھے|sadhe|sardhe|half past|نیم/.test(lower);
      return { hour, minute: hasHalf ? 30 : 0, matched: m[0] };
    }
  }

  // Pattern 4: "at 7" (bare hour after 'at')
  const atHour = norm.match(/\bat\s+(\d{1,2})\b/i);
  if (atHour) {
    let hour = Number(atHour[1]);
    if (hour >= 0 && hour <= 23) {
      if (hasPm && hour < 12) hour += 12;
      if (hasAm && hour === 12) hour = 0;
      return { hour, minute: 0, matched: atHour[0] };
    }
  }

  return null;
}

function cleanTaskText(raw: string, uiLang: UiLanguage = 'en'): string {
  let task = raw
    // Remove leading reminder intent phrases
    .replace(
      /^(?:please\s+|can you\s+|hey mariana[,!]?\s+|mariana[,!]?\s+)?(?:remind me|set (?:a |an )?(?:reminder|alarm)(?: for)?|don'?t let me forget|wake me up)\s*/i,
      ''
    )
    // Remove relative time phrases (digits and word numbers)
    .replace(/\b(?:in|after)\s+(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\s*(?:sec(?:ond)?s?|min(?:ute)?s?|hr?s?|hours?|days?)\b/gi, '')
    .replace(/(?:\d{1,3}|ایک|دو|تین|چار|پانچ|دس|پندرہ|بیس|تیس|یو|دوه|درې|څلور|پنځه)\s*(?:سیکنڈ|منٹ|گھنٹے|گھنٹہ|ساعته|ساعت|دقیقې|دقیقه|ثانیې|ثانیه)\s*(?:بعد|کے بعد|وروسته)?/g, '')
    .replace(/(?:^|\s)(?:سیکنڈ|منٹ|گھنٹے|گھنٹہ|دقیقې|دقیقه|ثانیې|ثانیه|بعد|کے بعد|وروسته)(?=$|\s|[،,.])/g, ' ')
    // Remove day & time words with clean Urdu/Pashto word boundaries
    .replace(/\b(?:tomorrow|today|tonight|daily|every\s*day|every\s*weekday|weekly|kal|aaj|subah|suba|dopahar|dopeher|shaam|sham|raat|mujhe|mujhay|mujh|ko|ka|ki|yaad\s+dilana|yad\s+dilana|yaad\s+dila|yad\s+dila|yaad\s+karwana|kar\s+dena|remind\s+kar|reminder\s+laga|alarm\s+laga|at|on|to|that|for|about|am|pm|a\.m\.|p\.m\.|baje|bjy|o'?clock)\b/gi, ' ')
    .replace(/(?:^|\s)(?:کل|آج|صبح|دوپہر|شام|رات|سهار|سبا|نن|غرمه|ماښام|شپه|په|بجے|بجو|روزانہ|ہر روز|مجھے|مجهے|کو|کہ|جو ہے|ہے|راته|یاد دلانا ہے|یاد دلانا|یاد دلا|یاد دلائیں|یاد کړه|یاد راکړه|الارم لگا دیں|الارم لگا|الارم سیٹ کرو|الارم)(?=$|\s|[،,.])/g, ' ')
    .replace(/(?:^|\s)(?:یاد\s+دلانا\s+ہے|یاد\s+دلانا|یاد\s+دلائیں|یاد\s+دلا|یاد\s+کړه|یاد\s+راکړه|الارم\s+لگا\s+دیں|الارم\s+لگا)(?=$|\s|[،,.])/g, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\b/g, ' ')
    .replace(/[۰-۹٠-٩]+(?::[۰-۹٠-٩]+)?/g, ' ')
    .replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|ek|do|teen|char|paanch|panch|che|saat|aath|nau|das)\b/gi, ' ')
    .replace(/(?:^|\s)(?:ایک|دو|تین|چار|پانچ|چھ|سات|آٹھ|نو|دس|گیارہ|بارہ|یو|دوه|درې|څلور|پنځه|شپږ|اووه|اوو|اته|نهه|لس)(?=$|\s|[،,.])/g, ' ')
    .replace(/(?:^|\s)(?:مجھے|کل|آج|صبح|رات|شام|دوپہر|سبا|سهار|په|بجے|بجو|راته|یاد|دلانا|کړه|راکړه|ہے)(?=$|\s|[،,.])/g, ' ')
    .replace(/^[,\-–—:۔،.\s]+|[,\-–—:۔،.\s]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!task || task.length < 2) {
    if (uiLang === 'ur') return 'آپ کا اہم کام (ماریانہ یاد دہانی)';
    if (uiLang === 'ps') return 'ستاسو مهم کار (د ماریانه یادونه)';
    return 'Scheduled reminder';
  }
  return task.slice(0, 180);
}

/**
 * Natural-language reminder parser for English, Urdu, Roman Urdu, and Pashto.
 * Runs 100% locally — works even completely offline!
 */
export function parseReminderFromMessage(
  rawText: string,
  uiLang: UiLanguage = 'en'
): ParsedReminderDraft | null {
  const text = rawText.trim();
  if (!text || text.length > 600 || !isReminderIntent(text)) return null;

  const norm = normalizeDigits(text);
  const lower = norm.toLowerCase();
  const now = new Date();

  let repeat: ReminderRepeat = 'none';
  if (/\b(daily|every\s*day|har roz|rozana)\b|روزانہ|ہر روز|ہر دن|هره ورځ/.test(lower)) {
    repeat = 'daily';
  } else if (/\b(every\s*weekday|weekdays|mon-fri)\b|ہفتے کے دن/.test(lower)) {
    repeat = 'weekdays';
  } else if (/\b(weekly|every\s*week|har hafte)\b|ہر ہفتے|هفته وار/.test(lower)) {
    repeat = 'weekly';
  }

  let dueAt: number | null = null;

  // 1) Relative durations: "in 10 minutes", "دو منٹ بعد", "two minutes", "2 دقیقې وروسته"
  const relEn = norm.match(/\b(?:in|after)\s+(\d{1,3})\s*(sec(?:ond)?s?|min(?:ute)?s?|hr?s?|hours?|days?)\b/i);
  const relLocal = norm.match(/(\d{1,3})\s*(سیکنڈ|منٹ|گھنٹے|گھنٹہ|دن|دقیقې|دقیقه|ساعت|ثانیې|ثانیه)\s*(?:بعد|کے بعد|وروسته)?/);
  const relRoman = norm.match(/\b(\d{1,3})\s*(second|sec|minute|min|ghante|ghanta|hour|hr|din)\s*(?:baad|bad|mein|main|me)\b/i);

  if (relEn || relLocal || relRoman) {
    const qty = Number((relEn || relLocal || relRoman)![1]);
    const unit = (relEn || relLocal || relRoman)![2].toLowerCase();
    if (Number.isFinite(qty) && qty > 0) {
      let mult = 60_000;
      if (/^(sec|سیکنڈ|ثان)/.test(unit)) mult = 1000;
      else if (/^(hr|hour|ghant|گھنٹ|ساعت)/.test(unit)) mult = 3_600_000;
      else if (/^(day|din|دن)/.test(unit)) mult = 86_400_000;
      dueAt = Date.now() + qty * mult;
    }
  } else {
    // Word-number relative durations: "دو منٹ بعد", "ایک منٹ", "two minutes", "دوه دقیقې وروسته"
    for (const [word, qty] of Object.entries(URDU_WORD_NUMBERS)) {
      if (!Number.isInteger(qty) || qty < 1) continue;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(
        `(?:^|\\s)(${escaped})\\s*(sec(?:ond)?s?|min(?:ute)?s?|hr?s?|hours?|days?|سیکنڈ|منٹ|گھنٹے|گھنٹہ|دقیقې|دقیقه|ساعت|ثانیې|ثانیه)(?:$|\\s|[،,.])`,
        'i'
      );
      const wm = norm.match(re);
      if (wm) {
        const unit = wm[2].toLowerCase();
        let mult = 60_000;
        if (/^(sec|سیکنڈ|ثان)/.test(unit)) mult = 1000;
        else if (/^(hr|hour|گھنٹ|ساعت)/.test(unit)) mult = 3_600_000;
        else if (/^(day)/.test(unit)) mult = 86_400_000;
        dueAt = Date.now() + qty * mult;
        break;
      }
    }
  }

  // 2) Absolute clock time (+ today / tomorrow / default next occurrence)
  if (dueAt === null) {
    const clock = extractClockTime(text);
    const isTomorrow = /\b(tomorrow|kal)\b|کل|سبا/.test(lower);
    const isToday = /\b(today|tonight|aaj)\b|آج|نن/.test(lower);

    if (clock) {
      const target = new Date(now);
      target.setSeconds(0, 0);
      target.setHours(clock.hour, clock.minute, 0, 0);
      if (isTomorrow) {
        target.setDate(target.getDate() + 1);
      } else if (!isToday && target.getTime() <= now.getTime() + 15_000) {
        target.setDate(target.getDate() + 1);
      } else if (isToday && target.getTime() <= now.getTime() + 5_000) {
        target.setDate(target.getDate() + 1);
      }
      dueAt = target.getTime();
    } else if (isTomorrow) {
      const target = new Date(now);
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
      dueAt = target.getTime();
    }
  }

  if (dueAt === null) return null;

  // Prefer the task phrase right after "to ..." or "that ..." when present in English
  let candidateTask = '';
  const toMatch = text.match(/\b(?:to|that)\s+(.+?)(?:$|[.!?]|(?:\s+(?:tomorrow|today|tonight|at\s+\d|in\s+\d|every\s+day|daily)))/i);
  if (toMatch && toMatch[1].trim().length >= 3) {
    candidateTask = toMatch[1].trim();
  }
  const task = cleanTaskText(candidateTask || text, uiLang);

  return {
    task,
    dueAt,
    repeat,
    originalNote: text,
  };
}

/**
 * Extracts structured ```reminder JSON blocks emitted by Mariana in AI replies
 * and returns cleaned display text so the user never sees raw JSON clutter.
 */
export function extractReminderBlocks(text: string): {
  cleanText: string;
  reminders: ParsedReminderDraft[];
} {
  const reminders: ParsedReminderDraft[] = [];
  const blockRegex = /```reminder\s*([\s\S]*?)```/gi;
  const cleanText = text.replace(blockRegex, (_match, rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson.trim()) as {
        task?: unknown;
        isoTime?: unknown;
        dueAt?: unknown;
        minutesFromNow?: unknown;
        repeat?: unknown;
      };
      const task = typeof parsed.task === 'string' ? parsed.task.trim().slice(0, 200) : '';
      let dueAt: number | null = null;
      if (typeof parsed.dueAt === 'number' && Number.isFinite(parsed.dueAt)) {
        dueAt = parsed.dueAt;
      } else if (typeof parsed.isoTime === 'string') {
        const ts = Date.parse(parsed.isoTime);
        if (Number.isFinite(ts)) dueAt = ts;
      } else if (typeof parsed.minutesFromNow === 'number' && parsed.minutesFromNow > 0) {
        dueAt = Date.now() + parsed.minutesFromNow * 60_000;
      }
      const repeat: ReminderRepeat =
        parsed.repeat === 'daily' ||
        parsed.repeat === 'weekdays' ||
        parsed.repeat === 'weekly'
          ? parsed.repeat
          : 'none';
      if (task && dueAt && dueAt > Date.now() - 60_000) {
        reminders.push({
          task,
          dueAt,
          repeat,
          originalNote: task,
        });
      }
    } catch {
      // Ignore malformed block while still stripping it
    }
    return '';
  });
  return {
    cleanText: cleanText.replace(/\n{3,}/g, '\n\n').trim(),
    reminders,
  };
}

export function createReminderItem(
  draft: ParsedReminderDraft,
  sourceChatId?: string
): ReminderItem {
  return {
    id: createReminderId(),
    task: draft.task.trim().slice(0, 220),
    originalNote: draft.originalNote.trim().slice(0, 320),
    dueAt: draft.dueAt,
    repeat: draft.repeat,
    status: 'pending',
    createdAt: Date.now(),
    sourceChatId,
  };
}

export function formatReminderTime(dueAt: number, uiLang: UiLanguage = 'en'): string {
  try {
    const date = new Date(dueAt);
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    const tmrw = new Date(now);
    tmrw.setDate(tmrw.getDate() + 1);
    const isTomorrow =
      date.getFullYear() === tmrw.getFullYear() &&
      date.getMonth() === tmrw.getMonth() &&
      date.getDate() === tmrw.getDate();

    const timeStr = date.toLocaleTimeString(uiLang === 'en' ? 'en-US' : 'ur-PK', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    if (sameDay) {
      return uiLang === 'ur'
        ? `آج · ${timeStr}`
        : uiLang === 'ps'
        ? `نن · ${timeStr}`
        : `Today · ${timeStr}`;
    }
    if (isTomorrow) {
      return uiLang === 'ur'
        ? `کل · ${timeStr}`
        : uiLang === 'ps'
        ? `سبا · ${timeStr}`
        : `Tomorrow · ${timeStr}`;
    }
    const dateStr = date.toLocaleDateString(uiLang === 'en' ? 'en-US' : 'ur-PK', {
      month: 'short',
      day: 'numeric',
    });
    return `${dateStr} · ${timeStr}`;
  } catch {
    return new Date(dueAt).toLocaleString();
  }
}

/**
 * Generates an .ics calendar event with a real VALARM trigger so the phone's
 * native Calendar / Clock rings even when the browser or app is completely closed!
 */
export function downloadReminderIcs(item: ReminderItem): void {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toUtcIcs = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  };
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mariana//Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${item.id}@mariana.local`,
    `DTSTAMP:${toUtcIcs(Date.now())}`,
    `DTSTART:${toUtcIcs(item.dueAt)}`,
    `DTEND:${toUtcIcs(item.dueAt + 15 * 60_000)}`,
    `SUMMARY:${esc(item.task)}`,
    `DESCRIPTION:${esc(item.originalNote || item.task)}`,
  ];
  if (item.repeat === 'daily') lines.push('RRULE:FREQ=DAILY');
  else if (item.repeat === 'weekdays') lines.push('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  else if (item.repeat === 'weekly') lines.push('RRULE:FREQ=WEEKLY');
  lines.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(item.task)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mariana-reminder.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

let sharedUnlockCtx: AudioContext | null = null;

/**
 * Unlocks browser audio playback on a user gesture (e.g., sending a reminder message),
 * so incoming reminder calls can ring automatically without requiring a Bell icon tap.
 */
export function unlockReminderAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedUnlockCtx || sharedUnlockCtx.state === 'closed') {
      sharedUnlockCtx = new AudioCtx();
    }
    if (sharedUnlockCtx.state === 'suspended') {
      void sharedUnlockCtx.resume().catch(() => undefined);
    }
    // Tiny silent pulse primes audio hardware cleanly
    const buf = sharedUnlockCtx.createBuffer(1, 1, 22050);
    const src = sharedUnlockCtx.createBufferSource();
    src.buffer = buf;
    src.connect(sharedUnlockCtx.destination);
    src.start(0);
  } catch {
    // Ignore
  }
}

/**
 * Warm, realistic classic-modern telephone ringtone (100% offline Web Audio API).
 * Soft low-passed dual-tone + gentle organic acoustic shimmer with classic phone cadence
 * — zero synthetic harsh synth buzz.
 */
export class ReminderRingtone {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private active = false;

  start(soundEnabled: boolean, vibrationEnabled: boolean): void {
    this.stop();
    this.active = true;

    const playRingBurst = () => {
      if (!this.active) return;

      if (
        vibrationEnabled &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate([450, 200, 450]);
        } catch {
          // Ignore
        }
      }

      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.ctx || this.ctx.state === 'closed') {
          this.ctx =
            sharedUnlockCtx && sharedUnlockCtx.state !== 'closed'
              ? sharedUnlockCtx
              : new AudioCtx();
        }
        const ctx = this.ctx;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
        const now = ctx.currentTime;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1450;
        filter.Q.value = 0.7;

        const master = ctx.createGain();
        master.gain.value = 0.28;
        filter.connect(master);
        master.connect(ctx.destination);

        // Classic subtle real phone double-ring burst (warm 440Hz + 480Hz + soft 880Hz woodiness)
        const playRingPulse = (offset: number, dur: number) => {
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          const env = ctx.createGain();

          oscA.type = 'sine';
          oscB.type = 'sine';
          oscA.frequency.setValueAtTime(440, now + offset);
          oscB.frequency.setValueAtTime(480, now + offset);

          // Gentle natural warble (~16 Hz like a real telephone bell)
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(16, now + offset);
          lfoGain.gain.setValueAtTime(0.18, now + offset);

          env.gain.setValueAtTime(0.0001, now + offset);
          env.gain.linearRampToValueAtTime(0.75, now + offset + 0.04);
          env.gain.setValueAtTime(0.7, now + offset + Math.max(0.05, dur - 0.06));
          env.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

          lfo.connect(lfoGain);
          lfoGain.connect(env.gain);
          oscA.connect(env);
          oscB.connect(env);
          env.connect(filter);

          oscA.start(now + offset);
          oscB.start(now + offset);
          lfo.start(now + offset);
          oscA.stop(now + offset + dur + 0.03);
          oscB.stop(now + offset + dur + 0.03);
          lfo.stop(now + offset + dur + 0.03);
        };

        playRingPulse(0.0, 0.72);
        playRingPulse(0.92, 0.72);
      } catch {
        // Ignore audio autoplay block until user interacts
      }
    };

    playRingBurst();
    this.timer = window.setInterval(playRingBurst, 3400);
  }

  stop(): void {
    this.active = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
    if (this.ctx && this.ctx !== sharedUnlockCtx) {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}

let activeReminderAudio: HTMLAudioElement | null = null;
let activeReminderAbort: AbortController | null = null;
let activeReminderAudioUrl: string | null = null;
let activeOutputMode: AudioOutputMode = loadAudioOutputMode();

export async function setActiveReminderOutputMode(
  mode: AudioOutputMode
): Promise<AudioOutputResult> {
  activeOutputMode = mode;
  if (activeReminderAudio) {
    return applyAudioOutputToElement(activeReminderAudio, mode);
  }
  return { mode, routedToHardware: false, deviceLabel: null };
}

function resolveReminderScriptLang(task: string, uiLang: UiLanguage): UiLanguage {
  if (/[ښږځڅڼړټډګېۍ]/.test(task) || uiLang === 'ps') return 'ps';
  if (/[\u0600-\u06FF]/.test(task) || uiLang === 'ur') return 'ur';
  return 'en';
}

export function buildSpokenReminderAnnouncement(
  item: ReminderItem,
  uiLang: UiLanguage,
  options?: { gender?: 'female' | 'male'; nickname?: string }
): string {
  const lang = resolveReminderScriptLang(item.task, uiLang);
  const nick = options?.nickname?.trim() || '';

  if (lang === 'ps') {
    const who = nick ? `${nick}، ` : '';
    return `سلام ${who}… زه ماریانه یم. تا ویلي وو چې د ${item.task} یادونه درته وکړم.`;
  }
  if (lang === 'ur') {
    const who = nick ? `${nick}، ` : '';
    return `السلام علیکم ${who}… میں ماریانہ ہوں۔ آپ نے کہا تھا کہ ${item.task} کے لیے یاد دلا دوں۔`;
  }
  const greet = nick ? `Hey ${nick}… ` : 'Hey… ';
  return `${greet}it's Mariana. Just calling to remind you about ${item.task}.`;
}

export function buildInstantReminderChatReply(
  item: ReminderItem,
  uiLang: UiLanguage
): string {
  const displayLang = resolveReminderScriptLang(item.task, uiLang);
  const when = formatReminderTime(item.dueAt, displayLang);
  const repeatNote =
    item.repeat === 'daily'
      ? displayLang === 'ur'
        ? ' · روزانہ'
        : displayLang === 'ps'
        ? ' · هره ورځ'
        : ' · Daily'
      : item.repeat === 'weekdays'
      ? displayLang === 'ur'
        ? ' · کام کے دن'
        : displayLang === 'ps'
        ? ' · کاري ورځې'
        : ' · Weekdays'
      : item.repeat === 'weekly'
      ? displayLang === 'ur'
        ? ' · ہفتہ وار'
        : displayLang === 'ps'
        ? ' · هفته وار'
        : ' · Weekly'
      : '';

  if (displayLang === 'ps') {
    return `**یادونه او الارم کال خوندي شوه!**\n\n- **کار:** ${item.task}\n- **وخت:** ${when}${repeatNote}\n\nپه ټاکلي وخت به د ماریانه لخوا زنګ درته راشي — کله چې یې پورته کړې، په طبیعي غږ کې به درته یادونه او هڅوونکې خبره وکړي.`;
  }
  if (displayLang === 'ur') {
    return `**یاد دہانی اور ماریانہ کال سیٹ ہو گئی!**\n\n- **کام:** ${item.task}\n- **وقت:** ${when}${repeatNote}\n\nمقررہ وقت پر ماریانہ کے نام سے رئیل کال آئے گی — اٹھاتے ہی قدرتی انسانی آواز میں یاد دلا کر آپ کا حوصلہ بھی بڑھائے گی۔`;
  }
  return `**Reminder call set!**\n\n- **Task:** ${item.task}\n- **Time:** ${when}${repeatNote}\n\nWhen it's due, you'll receive an incoming call from **Mariana** with a natural, personalized voice reminder and motivation for your task.`;
}

export function stopReminderSpeech(): void {
  if (activeReminderAbort) {
    activeReminderAbort.abort();
    activeReminderAbort = null;
  }
  if (activeReminderAudio) {
    activeReminderAudio.pause();
    activeReminderAudio.currentTime = 0;
    activeReminderAudio = null;
  }
  if (activeReminderAudioUrl) {
    URL.revokeObjectURL(activeReminderAudioUrl);
    activeReminderAudioUrl = null;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

export interface PreparedReminderVoice {
  script: string;
  audioBlobUrl: string | null;
  dispose: () => void;
}

/**
 * Prepares the personalized motivational call script AND pre-renders Mariana's
 * ultra-realistic human voice while the phone is ringing — so Accept plays with zero lag!
 */
export async function prepareReminderVoice(
  item: ReminderItem,
  uiLang: UiLanguage,
  options?: {
    voiceId?: string;
    gender?: 'female' | 'male';
    nickname?: string;
    signal?: AbortSignal;
  }
): Promise<PreparedReminderVoice> {
  const voiceId = options?.voiceId || 'despina';
  const gender = options?.gender || 'female';
  const nickname = options?.nickname || '';
  const script = buildSpokenReminderAnnouncement(item, uiLang, { gender, nickname });

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;
  if (!isOnline) {
    return { script, audioBlobUrl: null, dispose: () => undefined };
  }

  // Synthesize the short 1-sentence reminder directly with flagship human voice (no extra wait!)
  try {
    const ttsCtrl = new AbortController();
    const timer = window.setTimeout(() => ttsCtrl.abort(), 14_000);
    const onOuterAbort = () => ttsCtrl.abort();
    options?.signal?.addEventListener('abort', onOuterAbort, { once: true });
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: script, voice: voiceId, mode: 'call' }),
        signal: ttsCtrl.signal,
      });
      if (!res.ok) throw new Error('TTS failed');
      const data = (await res.json()) as { audio?: string; mimeType?: string };
      if (!data.audio || options?.signal?.aborted) throw new Error('No audio');
      const binary = atob(data.audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const audioBlobUrl = URL.createObjectURL(blob);
      return {
        script,
        audioBlobUrl,
        dispose: () => {
          URL.revokeObjectURL(audioBlobUrl);
        },
      };
    } finally {
      window.clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onOuterAbort);
    }
  } catch {
    return { script, audioBlobUrl: null, dispose: () => undefined };
  }
}

const prewarmedVoiceCache = new Map<string, Promise<PreparedReminderVoice>>();

export function prewarmReminderCall(
  item: ReminderItem,
  uiLang: UiLanguage,
  options?: {
    voiceId?: string;
    gender?: 'female' | 'male';
    nickname?: string;
  }
): void {
  if (prewarmedVoiceCache.has(item.id)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  // Keep server/TLS connection warm even if voice is synthesized lazily later
  void fetch('/api/health', { method: 'GET', cache: 'no-store' }).catch(() => undefined);

  // Cap cache cleanly to avoid holding old audio blobs in memory
  if (prewarmedVoiceCache.size >= 4) {
    const oldestKey = prewarmedVoiceCache.keys().next().value;
    if (oldestKey) {
      const oldPromise = prewarmedVoiceCache.get(oldestKey);
      prewarmedVoiceCache.delete(oldestKey);
      void oldPromise?.then((res) => res.dispose()).catch(() => undefined);
    }
  }

  const taskPromise = prepareReminderVoice(item, uiLang, options);
  prewarmedVoiceCache.set(item.id, taskPromise);
}

export function consumePrewarmedVoice(
  reminderId: string
): Promise<PreparedReminderVoice> | null {
  const existing = prewarmedVoiceCache.get(reminderId);
  if (!existing) return null;
  prewarmedVoiceCache.delete(reminderId);
  return existing;
}

export function disposePrewarmedVoice(reminderId: string): void {
  const existing = prewarmedVoiceCache.get(reminderId);
  if (!existing) return;
  prewarmedVoiceCache.delete(reminderId);
  void existing.then((res) => res.dispose()).catch(() => undefined);
}

export function playPreparedAudioUrl(
  url: string,
  onEnd?: () => void,
  onError?: () => void,
  options?: {
    outputMode?: AudioOutputMode;
    onOutputApplied?: (result: AudioOutputResult) => void;
  }
): boolean {
  try {
    if (activeReminderAudio) {
      activeReminderAudio.pause();
      activeReminderAudio.currentTime = 0;
      activeReminderAudio = null;
    }
    const mode = options?.outputMode || activeOutputMode || loadAudioOutputMode();
    activeOutputMode = mode;
    const audio = new Audio(url);
    activeReminderAudio = audio;
    audio.onended = () => {
      if (activeReminderAudio === audio) activeReminderAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      if (activeReminderAudio === audio) activeReminderAudio = null;
      onError?.();
    };
    void applyAudioOutputToElement(audio, mode)
      .then((result) => {
        if (activeReminderAudio === audio) options?.onOutputApplied?.(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (activeReminderAudio !== audio) return;
        void audio.play().catch(() => {
          if (activeReminderAudio === audio) activeReminderAudio = null;
          onError?.();
        });
      });
    return true;
  } catch {
    onError?.();
    return false;
  }
}

export function speakReminderAnnouncement(
  item: ReminderItem,
  uiLang: UiLanguage,
  customText?: string,
  onEnd?: () => void,
  outputMode?: AudioOutputMode
): void {
  stopReminderSpeech();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    const mode = outputMode || activeOutputMode || loadAudioOutputMode();
    const message = customText?.trim() || buildSpokenReminderAnnouncement(item, uiLang);
    const utt = new SpeechSynthesisUtterance(message);
    const hasPashto = /[ښږځڅڼړټډګېۍ]/.test(message);
    const hasUrdu = /[\u0600-\u06FF]/.test(message);
    utt.lang = hasPashto ? 'ps-PK' : hasUrdu ? 'ur-PK' : 'en-US';
    utt.rate = 0.96;
    utt.volume = mode === 'speaker' ? 1.0 : 0.42;
    utt.onend = () => onEnd?.();
    utt.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utt);
  } catch {
    onEnd?.();
  }
}

/**
 * Plays Mariana's real neural AI voice via /api/tts in call mode when online,
 * and falls back seamlessly to offline device speechSynthesis.
 */
export async function speakReminderWithBestVoice(
  item: ReminderItem,
  uiLang: UiLanguage,
  voiceId = 'despina',
  options?: {
    customText?: string;
    outputMode?: AudioOutputMode;
    onSpeakingChange?: (speaking: boolean) => void;
    onScriptResolved?: (script: string) => void;
    onOutputApplied?: (result: AudioOutputResult) => void;
  }
): Promise<void> {
  stopReminderSpeech();
  const mode = options?.outputMode || activeOutputMode || loadAudioOutputMode();
  activeOutputMode = mode;
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;
  const textToSpeak = options?.customText?.trim() || buildSpokenReminderAnnouncement(item, uiLang);
  options?.onScriptResolved?.(textToSpeak);
  if (!isOnline) {
    options?.onSpeakingChange?.(true);
    speakReminderAnnouncement(
      item,
      uiLang,
      textToSpeak,
      () => {
        options?.onSpeakingChange?.(false);
      },
      mode
    );
    return;
  }

  const controller = new AbortController();
  activeReminderAbort = controller;
  const timeout = window.setTimeout(() => controller.abort(), 13_000);

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: textToSpeak, voice: voiceId, mode: 'call' }),
      signal: controller.signal,
    });
    window.clearTimeout(timeout);
    if (!res.ok) throw new Error('TTS unavailable');
    const data = (await res.json()) as { audio?: string; mimeType?: string };
    if (!data.audio || activeReminderAbort !== controller) throw new Error('Empty audio');

    const binary = atob(data.audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeReminderAudio = audio;
    activeReminderAudioUrl = url;
    audio.onended = () => {
      if (activeReminderAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeReminderAudioUrl = null;
      }
      if (activeReminderAudio === audio) activeReminderAudio = null;
      options?.onSpeakingChange?.(false);
    };
    audio.onerror = () => {
      if (activeReminderAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeReminderAudioUrl = null;
      }
      if (activeReminderAudio === audio) activeReminderAudio = null;
      speakReminderAnnouncement(
        item,
        uiLang,
        textToSpeak,
        () => {
          options?.onSpeakingChange?.(false);
        },
        activeOutputMode
      );
    };
    activeReminderAbort = null;
    const outputResult = await applyAudioOutputToElement(audio, activeOutputMode);
    if (activeReminderAudio !== audio) return;
    options?.onOutputApplied?.(outputResult);
    options?.onSpeakingChange?.(true);
    await audio.play();
  } catch {
    window.clearTimeout(timeout);
    if (activeReminderAbort === controller) activeReminderAbort = null;
    options?.onSpeakingChange?.(true);
    speakReminderAnnouncement(
      item,
      uiLang,
      textToSpeak,
      () => {
        options?.onSpeakingChange?.(false);
      },
      activeOutputMode
    );
  }
}

export type CallReplyIntent = 'ack_done' | 'snooze' | 'continue';

export function classifyCallReplyIntent(transcript: string): CallReplyIntent {
  const clean = transcript.trim().toLowerCase();
  if (!clean) return 'continue';

  // Snooze / later cues across EN, Urdu, Roman Urdu, Pashto
  if (
    /\b(snooze|later|remind me later|10 min|ten min|5 min|five min|baad mein|bad mein|thodi der|das minute|paanch minute)\b|بعد میں|دس منٹ|پانچ منٹ|تھوڑی دیر|وروسته|۱۰ دقیقې/.test(
      clean
    )
  ) {
    return 'snooze';
  }

  // Short acknowledgment / goodbye cues across EN, Urdu, Roman Urdu, Pashto
  const ackPattern =
    /^(?:ok|okay|k|okie|okey|got it|gotcha|thanks|thank you|thank u|thx|done|alright|all right|sure|fine|yes|yeah|yep|yup|bye|goodbye|bye bye|see ya|great|good|perfect|understood|theek hai|thik hai|theek|thik|haan|han|ji|shukriya|achha|acha|samajh gaya|samajh gayi|ok bye|okay bye|اوکے|ٹھیک ہے|ٹھیک|ہاں|جی|شکریہ|اچھا|سمجھ گیا|سمجھ گئی|بائے|خدا حافظ|اللہ حافظ|ښه|سمه ده|مننه|هو|پوه شوم)(?:\s+(?:ok|okay|bye|goodbye|thanks|thank you|shukriya|جی|ہاں|بائے|شکریہ|خدا حافظ|اللہ حافظ|مننه|ښه|ماریا|ماریانہ|mariana|dear|sir))*[.!،۔\s]*$/i;
  if (ackPattern.test(clean)) {
    return 'ack_done';
  }

  // Also catch explicit "okay bye" / "hang up" inside slightly longer phrase
  if (/\b(bye|goodbye|hang up|end call|cut the call|khuda hafiz|allah hafiz)\b|بائے|کال کاٹ|کال بند|خدا حافظ|اللہ حافظ/.test(clean)) {
    return 'ack_done';
  }

  return 'continue';
}

export function buildCallGoodbyeReply(
  item: ReminderItem,
  uiLang: UiLanguage,
  gender: 'female' | 'male' = 'female'
): string {
  const lang = resolveReminderScriptLang(item.task, uiLang);
  if (lang === 'ps') {
    return 'ښه ده، مننه! خپل کار په آرام سره وکړه. ښه ورځ ولرې، خدای پامان!';
  }
  if (lang === 'ur') {
    return gender === 'male'
      ? 'اوکے، بائے! اپنا خیال رکھیں اور اچھا وقت گزاریں۔ اللہ حافظ!'
      : 'اوکے، بائے! اپنا خیال رکھیں، آپ کا دن بہت اچھا گزرے۔ اللہ حافظ!';
  }
  return 'Okay, bye! Have a great one and take care.';
}

export function buildCallSnoozeReply(
  item: ReminderItem,
  uiLang: UiLanguage,
  minutes = 10,
  gender: 'female' | 'male' = 'female'
): string {
  const lang = resolveReminderScriptLang(item.task, uiLang);
  if (lang === 'ps') {
    return `سمه ده، زه به ${minutes} دقیقې وروسته بیا درته زنګ ووهم.`;
  }
  if (lang === 'ur') {
    return gender === 'male'
      ? `ٹھیک ہے، میں ${minutes} منٹ بعد دوبارہ کال کرتا ہوں۔ اللہ حافظ!`
      : `ٹھیک ہے، میں ${minutes} منٹ بعد دوبارہ کال کرتی ہوں۔ اللہ حافظ!`;
  }
  return `Got it! I'll call you back in ${minutes} minutes. Bye for now.`;
}

export async function fetchReminderCallReply(
  item: ReminderItem,
  userText: string,
  uiLang: UiLanguage,
  gender: 'female' | 'male' = 'female'
): Promise<string> {
  const lang = resolveReminderScriptLang(item.task, uiLang);
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;
  if (!isOnline) {
    return buildCallGoodbyeReply(item, uiLang, gender);
  }
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch('/api/reminder/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: item.task, userText, lang, gender }),
        signal: ctrl.signal,
      });
      if (!res.ok) return '';
      const data = (await res.json()) as { reply?: string };
      return data.reply?.trim() || '';
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return '';
  }
}
