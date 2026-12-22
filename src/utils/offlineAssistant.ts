import type {
  Conversation,
  PersonalizationProfile,
  ReminderItem,
  UiLanguage,
} from '../types/chat';
import { formatReminderTime } from './reminderUtils';

const OFFLINE_NOTES_KEY = 'mariana_offline_notes_v1';

interface OfflineNote {
  id: string;
  text: string;
  createdAt: number;
}

function loadOfflineNotes(): OfflineNote[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(OFFLINE_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n) => n && typeof n.text === 'string' && typeof n.createdAt === 'number')
      : [];
  } catch {
    return [];
  }
}

function saveOfflineNotes(notes: OfflineNote[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(OFFLINE_NOTES_KEY, JSON.stringify(notes.slice(0, 100)));
  } catch {
    // Storage quota full — ignore cleanly
  }
}

/**
 * Safe recursive-descent arithmetic evaluator (ZERO eval / new Function).
 * Supports +, -, *, /, %, ^, parentheses, decimals, unary minus, and
 * math helpers: sqrt(), sin(), cos(), tan(), log(), ln(), abs(), round().
 * Trig functions use degrees for everyday convenience.
 */
function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr
    .toLowerCase()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)')
    .replace(/π|\bpi\b/g, String(Math.PI))
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  if (!cleaned || !/^[0-9a-z+\-*/().%^]+$/.test(cleaned)) return null;
  if (cleaned.length > 140) return null;

  let pos = 0;

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (
      pos < cleaned.length &&
      (cleaned[pos] === '*' || cleaned[pos] === '/' || cleaned[pos] === '%')
    ) {
      const op = cleaned[pos++];
      const right = parsePower();
      if (right === null) return null;
      if ((op === '/' || op === '%') && right === 0) return null;
      left = op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return left;
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;
    if (pos < cleaned.length && cleaned[pos] === '^') {
      pos++;
      const exp = parsePower();
      if (exp === null) return null;
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number | null => {
    if (cleaned[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (cleaned[pos] === '-') {
      pos++;
      const v = parseUnary();
      return v === null ? null : -v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    if (cleaned[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (val === null || cleaned[pos] !== ')') return null;
      pos++;
      return val;
    }

    // Supported safe function calls
    const fnMatch = cleaned.slice(pos).match(/^(sqrt|sin|cos|tan|log|ln|abs|round)\(/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length + 1;
      const arg = parseExpr();
      if (arg === null || cleaned[pos] !== ')') return null;
      pos++;
      if (fn === 'sqrt') return arg < 0 ? null : Math.sqrt(arg);
      if (fn === 'sin') return Math.sin((arg * Math.PI) / 180);
      if (fn === 'cos') return Math.cos((arg * Math.PI) / 180);
      if (fn === 'tan') return Math.tan((arg * Math.PI) / 180);
      if (fn === 'log') return arg <= 0 ? null : Math.log10(arg);
      if (fn === 'ln') return arg <= 0 ? null : Math.log(arg);
      if (fn === 'abs') return Math.abs(arg);
      if (fn === 'round') return Math.round(arg);
      return null;
    }

    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
    if (pos === start) return null;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpr();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function formatNum(n: number): string {
  if (Math.abs(n) < 1e-12) return '0';
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return Number(n.toFixed(6)).toString();
}

function normalizeUnit(u: string): string {
  const s = u.toLowerCase().replace(/°/g, '').replace(/\s+/g, '');
  if (/^(miles?|mi)$/.test(s)) return 'mi';
  if (/^(feet|foot|ft)$/.test(s)) return 'ft';
  if (/^(inches|inch|in)$/.test(s)) return 'in';
  if (/^(yards?|yd)$/.test(s)) return 'yd';
  if (/^(lbs?|pounds?)$/.test(s)) return 'lb';
  if (/^(ounces?|oz)$/.test(s)) return 'oz';
  if (/^(liters?|litres?|l)$/.test(s)) return 'l';
  if (/^(milliliters?|millilitres?|ml)$/.test(s)) return 'ml';
  if (/^(gallons?|gal)$/.test(s)) return 'gal';
  if (/^(km\/h|kmh|kph)$/.test(s)) return 'km/h';
  if (/^(mph|mi\/h)$/.test(s)) return 'mph';
  if (/^(secs?|seconds?|s)$/.test(s)) return 'sec';
  if (/^(mins?|minutes?)$/.test(s)) return 'min';
  if (/^(hrs?|hours?|h)$/.test(s)) return 'hr';
  if (/^(days?|d)$/.test(s)) return 'day';
  if (/^(bytes?|b)$/.test(s)) return 'b';
  if (/^(celsius|c)$/.test(s)) return 'c';
  if (/^(fahrenheit|f)$/.test(s)) return 'f';
  if (/^(kelvin|k)$/.test(s)) return 'k';
  return s;
}

function tryUnitConvert(text: string): string | null {
  const unitPat =
    '(?:mm|cm|m|km|in|inch|inches|ft|foot|feet|yd|yard|yards|mi|mile|miles|mg|g|kg|lb|lbs|pound|pounds|oz|ounce|ounces|ml|l|liter|liters|litre|litres|gal|gallon|gallons|km\\/h|kmh|kph|mph|mi\\/h|sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours|day|days|b|byte|bytes|kb|mb|gb|tb|°?c|celsius|°?f|fahrenheit|k|kelvin)';
  const re = new RegExp(
    `(-?\\d+(?:\\.\\d+)?)\\s*(${unitPat})\\s*(?:to|in|into|=|کو)\\s*(${unitPat})\\b`,
    'i'
  );
  const m = text.match(re);
  if (!m) return null;

  const val = Number(m[1]);
  const from = normalizeUnit(m[2]);
  const to = normalizeUnit(m[3]);

  const length: Record<string, number> = {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
  };
  const weight: Record<string, number> = {
    mg: 0.000001,
    g: 0.001,
    kg: 1,
    oz: 0.028349523125,
    lb: 0.45359237,
  };
  const volume: Record<string, number> = {
    ml: 0.001,
    l: 1,
    gal: 3.785411784,
  };
  const speed: Record<string, number> = {
    'km/h': 1,
    mph: 1.609344,
  };
  const time: Record<string, number> = {
    sec: 1,
    min: 60,
    hr: 3600,
    day: 86400,
  };
  const data: Record<string, number> = {
    b: 1,
    kb: 1024,
    mb: 1024 ** 2,
    gb: 1024 ** 3,
    tb: 1024 ** 4,
  };

  let out: number | null = null;
  if (from in length && to in length) out = (val * length[from]) / length[to];
  else if (from in weight && to in weight) out = (val * weight[from]) / weight[to];
  else if (from in volume && to in volume) out = (val * volume[from]) / volume[to];
  else if (from in speed && to in speed) out = (val * speed[from]) / speed[to];
  else if (from in time && to in time) out = (val * time[from]) / time[to];
  else if (from in data && to in data) out = (val * data[from]) / data[to];
  else if (from === 'c' && to === 'f') out = (val * 9) / 5 + 32;
  else if (from === 'f' && to === 'c') out = ((val - 32) * 5) / 9;
  else if (from === 'c' && to === 'k') out = val + 273.15;
  else if (from === 'k' && to === 'c') out = val - 273.15;
  else if (from === 'f' && to === 'k') out = ((val - 32) * 5) / 9 + 273.15;
  else if (from === 'k' && to === 'f') out = ((val - 273.15) * 9) / 5 + 32;

  if (out === null || !Number.isFinite(out)) return null;
  return `**${formatNum(val)} ${from.toUpperCase()} = ${formatNum(out)} ${to.toUpperCase()}**`;
}

function generateSecurePassword(length = 16): string {
  const safeLen = Math.min(32, Math.max(8, length));
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const arr = new Uint32Array(safeLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < safeLen; i += 1) arr[i] = Math.floor(Math.random() * 0xffffffff);
  }
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

function tryOfflineTemplate(lower: string, isPs: boolean, isUr: boolean): string | null {
  if (/leave (app|application|email|letter)|چھٹی کی درخواست|رخصت غوښتنلیک/.test(lower)) {
    if (isPs) {
      return (
        '**د رخصتۍ غوښتنلیک (آفلاین ټیمپلیټ):**\n\n' +
        'محترم مدیر صاحب،\n\n' +
        'سلامونه! زما یو اړین شخصي کار (یا روغتیايي ستونزه) دی، له همدې امله زه سبا دفتر/ښوونځي ته نشم راتلای. مهرباني وکړئ ماته د یوې ورځې رخصتي راکړئ.\n\n' +
        'په درنښت،\nستاسو نوم'
      );
    }
    if (isUr) {
      return (
        '**چھٹی کی درخواست (آف لائن ٹیمپلیٹ):**\n\n' +
        'بخدمت جناب مینیجر / پرنسپل صاحب،\n\n' +
        'السلام علیکم! گزارش ہے کہ مجھے ایک ضروری کام (یا طبیعت ناساز ہونے) کی وجہ سے کل حاضر ہونے میں دشواری ہے۔ برائے مہربانی مجھے ایک دن کی رخصت عنایت فرمائیں۔\n\n' +
        'شکریہ،\nآپ کا نام'
      );
    }
    return (
      '**Leave Request Template (Offline):**\n\n' +
      '**Subject:** Leave Request for [Date]\n\n' +
      'Hi [Manager Name],\n\n' +
      'I am writing to request leave on [Date] due to [personal matter / illness]. I will ensure my urgent tasks are handled and will reply promptly upon my return.\n\n' +
      'Thank you for understanding.\nBest regards,\n[Your Name]'
    );
  }

  if (/\b(apology|sorry message|sorry email)\b|معذرت|معافی/.test(lower)) {
    if (isUr) {
      return (
        '**معذرت کا پیغام (آف لائن ٹیمپلیٹ):**\n\n' +
        'السلام علیکم! میری طرف سے ہونے والی تاخیر / غلطی کے لیے معذرت خواہ ہوں۔ میں اسے فوراً درست کرنے کی پوری کوشش کر رہا ہوں۔ آپ کے صبر اور تعاون کا شکریہ۔'
      );
    }
    if (isPs) {
      return (
        '**د بښنې پیغام (آفلاین ټیمپلیټ):**\n\n' +
        'سلام! د شوې تېروتنې یا ځنډ لپاره بښنه غواړم. زه هڅه کوم چې دا سمدلاسه سمه کړم. ستاسو د زغم او همکارۍ مننه.'
      );
    }
    return (
      '**Polite Apology Template (Offline):**\n\n' +
      'Hi [Name],\n\n' +
      'I sincerely apologize for [the delay / mistake]. I take full responsibility and am already working to resolve this quickly. Thank you for your patience and understanding.\n\n' +
      'Best,\n[Your Name]'
    );
  }

  return null;
}

export interface OfflineReplyInput {
  query: string;
  uiLang: UiLanguage;
  conversations: Conversation[];
  memoryFacts: string[];
  personalization: PersonalizationProfile;
  reminders: ReminderItem[];
  reminderJustCreated?: ReminderItem | null;
}

/**
 * Generates an honest, genuinely capable on-device response when internet is offline.
 */
export function buildOfflineReply(input: OfflineReplyInput): string {
  const { query, uiLang, conversations, memoryFacts, personalization, reminders, reminderJustCreated } = input;
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  const isPs = /[ښږځڅڼړټډګېۍ]/.test(trimmed) || uiLang === 'ps';
  const isUr = (!isPs && /[\u0600-\u06FF]/.test(trimmed)) || uiLang === 'ur';

  // 1) Reminder just scheduled
  if (reminderJustCreated) {
    const when = formatReminderTime(reminderJustCreated.dueAt, isPs ? 'ps' : isUr ? 'ur' : uiLang);
    if (isPs) {
      return `**یادونه خوندي شوه (آفلاین)!**\n\n- **کار:** ${reminderJustCreated.task}\n- **وخت:** ${when}\n\nپه ټاکلي وخت به درته الارم زنګ ووهي او غږیزه یادونه به وکړم.`;
    }
    if (isUr) {
      return `**یاد دہانی محفوظ ہو گئی (آف لائن)!**\n\n- **کام:** ${reminderJustCreated.task}\n- **وقت:** ${when}\n\nمقررہ وقت پر الارم کال آئے گی اور میں بول کر یاد دلاؤں گی۔`;
    }
    return `**Reminder saved offline!**\n\n- **Task:** ${reminderJustCreated.task}\n- **Time:** ${when}\n\nI will ring your alarm call and announce it when it is due.`;
  }

  // 2) Offline Scratchpad Notes: save, list, clear
  const noteMatch = trimmed.match(/^(?:note|save note|remember note|نوٹ|یادداشت)\s*[:\-]\s*(.+)$/is);
  if (noteMatch) {
    const noteText = noteMatch[1].trim().slice(0, 500);
    const notes = loadOfflineNotes();
    notes.unshift({ id: `n_${Date.now()}`, text: noteText, createdAt: Date.now() });
    saveOfflineNotes(notes);
    return isPs
      ? `**نوټ په فون کې خوندي شو:**\n\n> ${noteText}`
      : isUr
      ? `**نوٹ آپ کے فون میں محفوظ ہو گیا:**\n\n> ${noteText}`
      : `**Saved to your offline notes:**\n\n> ${noteText}`;
  }
  if (/^(?:clear notes|delete all notes|نوٹس صاف کرو|ټول نوټونه پاک کړه)$/i.test(trimmed)) {
    saveOfflineNotes([]);
    return isPs
      ? 'ټول آفلاین نوټونه پاک شول.'
      : isUr
      ? 'تمام آف لائن نوٹس صاف کر دیے گئے ہیں۔'
      : 'All offline notes have been cleared.';
  }
  if (/\b(my notes|show notes|list notes)\b|میرے نوٹس|زما نوټونه/.test(lower)) {
    const notes = loadOfflineNotes();
    if (notes.length === 0) {
      return isPs
        ? 'لا تر اوسه کوم آفلاین نوټ نشته. ولیکئ: `note: زما مهم کار`'
        : isUr
        ? 'ابھی کوئی آف لائن نوٹ محفوظ نہیں ہے۔ لکھیں: `note: میرا ضروری کام`'
        : 'No offline notes saved yet. Save one anytime by typing `note: Buy milk tomorrow`.';
    }
    const list = notes.slice(0, 15).map((n) => `- ${n.text}`).join('\n');
    return (isPs ? '**ستاسو آفلاین نوټونه:**\n\n' : isUr ? '**آپ کے آف لائن نوٹس:**\n\n' : '**Your offline notes:**\n\n') + list;
  }

  // 3) List reminders
  if (/\b(reminder|reminders|alarm|alarms|tasks|schedule)\b|یاد دہانی|یادونه|الارم/.test(lower)) {
    const active = reminders
      .filter((r) => r.status === 'pending' || r.status === 'snoozed')
      .sort((a, b) => a.dueAt - b.dueAt);
    if (active.length === 0) {
      if (isPs) return 'اوسمهال کومه راتلونکې یادونه نشته. مثال ولیکئ: *"سبا سهار په ۷ بجو راته یاد کړه"*';
      if (isUr) return 'اس وقت کوئی آنے والی یاد دہانی محفوظ نہیں ہے۔ مثال کے طور پر لکھیں: *"کل صبح 7 بجے مجھے یاد دلانا"*';
      return 'You have no upcoming reminders saved right now. Try: *"Remind me tomorrow at 7 am to drink water"*';
    }
    const list = active
      .slice(0, 12)
      .map((r) => `- **${r.task}** — ${formatReminderTime(r.dueAt, isPs ? 'ps' : isUr ? 'ur' : uiLang)}`)
      .join('\n');
    const heading = isPs ? '**ستاسو خوندي یادونې:**' : isUr ? '**آپ کی محفوظ یاد دہانیاں:**' : '**Your upcoming reminders:**';
    return `${heading}\n\n${list}`;
  }

  // 4) Strong Offline Password Generator
  if (/\b(password|passcode|generate password|strong password)\b|پاس ورڈ|پټنوم/.test(lower)) {
    const lenMatch = lower.match(/\b(\d{1,2})\b/);
    const len = lenMatch ? Number(lenMatch[1]) : 16;
    const pwd = generateSecurePassword(len);
    const label = isPs ? '**مضبوط آفلاین پټنوم (Password):**' : isUr ? '**مضبوط آف لائن پاس ورڈ:**' : '**Generated strong password (on-device):**';
    return `${label}\n\n\`${pwd}\``;
  }

  // 5) Word / Character / Reading Time Counter
  const countMatch = trimmed.match(/^(?:count words|word count|count|الفاظ گنو|توري وشمېره)\s*[:\-]\s*([\s\S]+)$/i);
  if (countMatch) {
    const sample = countMatch[1].trim();
    const words = sample ? sample.split(/\s+/).length : 0;
    const chars = sample.length;
    const sentences = sample.split(/[.!?۔]+/).filter((s) => s.trim().length > 0).length || 1;
    const readMin = Math.max(1, Math.ceil(words / 200));
    if (isUr) {
      return `**ٹیکسٹ تجزیہ:**\n\n- **الفاظ:** ${words}\n- **حروف:** ${chars}\n- **جملے:** ${sentences}\n- **پڑھنے کا وقت:** تقریباً ${readMin} منٹ`;
    }
    if (isPs) {
      return `**د متن شمېر:**\n\n- **توري / کلمې:** ${words}\n- **حروف:** ${chars}\n- **جملې:** ${sentences}\n- **د لوستلو وخت:** شاوخوا ${readMin} دقیقه`;
    }
    return `**Text count:**\n\n- **Words:** ${words}\n- **Characters:** ${chars}\n- **Sentences:** ${sentences}\n- **Est. read time:** ~${readMin} min`;
  }

  // 6) Offline JSON Formatter & Validator
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const parsed = JSON.parse(trimmed);
      return `**Valid JSON (formatted):**\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid syntax';
      return isUr
        ? `**JSON میں خرابی ہے:** ${msg}`
        : isPs
        ? `**په JSON کې تېروتنه ده:** ${msg}`
        : `**Invalid JSON:** ${msg}`;
    }
  }

  // 7) Discount / Percentage Off: "20% off 4500"
  const disc = lower.match(/(\d+(?:\.\d+)?)\s*%\s*(?:off|discount(?:\s+on)?|ڈسکاؤنٹ)\s*(\d+(?:\.\d+)?)/);
  if (disc) {
    const pct = Number(disc[1]);
    const orig = Number(disc[2]);
    const saving = (pct / 100) * orig;
    const finalPrice = orig - saving;
    return isUr
      ? `**${pct}% ڈسکاؤنٹ (${formatNum(orig)} پر):**\n\n- **بچت:** ${formatNum(saving)}\n- **فائنل قیمت:** **${formatNum(finalPrice)}**`
      : `**${pct}% off ${formatNum(orig)}:**\n\n- **You save:** ${formatNum(saving)}\n- **Final price:** **${formatNum(finalPrice)}**`;
  }

  // 8) Percentage calculation: "15% of 8500"
  const pct = lower.match(/(\d+(?:\.\d+)?)\s*%\s*(?:of|کا|کی|د)\s*(\d+(?:\.\d+)?)/);
  if (pct) {
    const p = Number(pct[1]);
    const base = Number(pct[2]);
    return `**${p}% of ${formatNum(base)} = ${formatNum((p / 100) * base)}**`;
  }

  // 9) Average / Sum list: "avg of 10, 20, 30" or "sum of 5 10 15"
  const listMatch = lower.match(/^(avg|average|mean|sum|total|اوسط|جمع)\s*(?:of|[:\-])?\s*([0-9.,\s\-]+)$/);
  if (listMatch) {
    const nums = (listMatch[2].match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
    if (nums.length >= 2) {
      const total = nums.reduce((a, b) => a + b, 0);
      const isAvg = /^(avg|average|mean|اوسط)$/.test(listMatch[1]);
      if (isAvg) {
        return `**Average (${nums.length} numbers) = ${formatNum(total / nums.length)}** *(Sum: ${formatNum(total)})*`;
      }
      return `**Sum (${nums.length} numbers) = ${formatNum(total)}** *(Average: ${formatNum(total / nums.length)})*`;
    }
  }

  // 10) Expanded Unit Conversion
  const converted = tryUnitConvert(trimmed);
  if (converted) return converted;

  // 11) Scientific & Arithmetic Math Evaluator
  const mathCandidate = trimmed
    .replace(/^(?:what is|calculate|solve|eval|حساب|کتنا|څومره)\s+/i, '')
    .replace(/[=?؟]+$/g, '')
    .trim();
  const mathVal = safeEvaluateMath(mathCandidate);
  if (mathVal !== null && /[+\-*/%^()]|(sqrt|sin|cos|tan|log|ln|abs|round|√)/i.test(mathCandidate)) {
    return `**${mathCandidate} = ${formatNum(mathVal)}**`;
  }

  // 12) Offline Writing Templates
  const template = tryOfflineTemplate(lower, isPs, isUr);
  if (template) return template;

  // 13) Date / Time
  if (/\b(time|date|today|day)\b|وقت|تاریخ|آج کیا دن|نن|وخت|نېټه/.test(lower) && trimmed.length < 40) {
    const now = new Date();
    const formatted = now.toLocaleString(isUr || isPs ? 'ur-PK' : 'en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return isPs
      ? `**اوسنی وخت او نېټه:** ${formatted}`
      : isUr
      ? `**موجودہ وقت اور تاریخ:** ${formatted}`
      : `**Current date & time:** ${formatted}`;
  }

  // 14) Smart Memory / Profile lookup
  if (/\b(my name|about me|remember|memory|who am i)\b|میرا نام|میرے بارے|میموری|زما نوم|حافظه/.test(lower)) {
    const lines: string[] = [];
    if (personalization.nickname.trim()) lines.push(`- **Name:** ${personalization.nickname.trim()}`);
    if (personalization.roleOrField.trim()) lines.push(`- **Role:** ${personalization.roleOrField.trim()}`);
    for (const f of memoryFacts.slice(0, 15)) lines.push(`- ${f}`);
    if (lines.length === 0) {
      return isPs
        ? 'په حافظه کې لا کوم معلومات خوندي نه دي.'
        : isUr
        ? 'میموری میں ابھی تک کوئی ذاتی تفصیل محفوظ نہیں ہے۔'
        : 'No personal memory details are saved on this device yet.';
    }
    const header = isPs
      ? '**ستاسو په اړه خوندي معلومات:**'
      : isUr
      ? '**آپ کے بارے میں محفوظ معلومات:**'
      : '**Saved on this device about you:**';
    return `${header}\n\n${lines.join('\n')}`;
  }

  // 15) Scored search across saved chats offline
  const searchClean = trimmed
    .replace(/^(?:search|find|lookup|look up|تلاش|ڈھونڈو|لټون)\s+/i, '')
    .trim();
  if (searchClean.length >= 3) {
    const tokens = searchClean
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (tokens.length > 0) {
      const scored: { score: number; line: string }[] = [];
      for (const c of conversations) {
        let bestScore = 0;
        let bestSnippet = '';
        for (const m of c.messages) {
          const mt = m.text.toLowerCase();
          let score = 0;
          for (const tok of tokens) {
            if (mt.includes(tok)) score += 1;
          }
          if (score > bestScore) {
            bestScore = score;
            bestSnippet = m.text.replace(/\s+/g, ' ').trim().slice(0, 120);
          }
        }
        if (bestScore > 0) {
          scored.push({
            score: bestScore,
            line: `- **${c.title}:** "${bestSnippet}${bestSnippet.length >= 120 ? '…' : ''}"`,
          });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      if (scored.length > 0) {
        const heading = isPs
          ? '**انټرنېټ نشته — ستاسو په پخوانیو چیټونو کې دا وموندل شول:**'
          : isUr
          ? '**انٹرنیٹ بند ہے — آپ کی پچھلی چیٹس میں یہ ملا:**'
          : '**You are offline — top matches in your saved chats:**';
        return `${heading}\n\n${scored.slice(0, 5).map((s) => s.line).join('\n')}`;
      }
    }
  }

  // 16) Helpful offline capability guide
  if (isPs) {
    return (
      '**آفلاین حالت فعال دی** — پرته له انټرنېټ هم دا ټول کارونه کولای شئ:\n\n' +
      '- **حساب او ساینسي فارمولې:** `sqrt(144)`, `sin(30)`, `20% off 4500`, `avg of 10, 20, 30`\n' +
      '- **یونټ کنورټر:** `12 km to miles`, `5 gb to mb`, `37 c to f`, `100 km/h to mph`, `2 gal to l`\n' +
      '- **یادونې او الارم زنګ:** *"سبا سهار په ۷ بجو راته یاد کړه"*\n' +
      '- **آفلاین نوټونه:** `note: زما مهم کار` او `my notes`\n' +
      '- **پټنوم، ټیمپلیټ، او متن شمېر:** `generate password`, `leave application`, `count words: ...`\n' +
      '- **JSON سمول او پخوانۍ چیټ لټول:** JSON پیسټ کړئ یا موضوع ولیکئ\n\n' +
      'د مکمل اے آی ځواب او ویب سرچ لپاره انټرنېټ بیا وصل کړئ.'
    );
  }
  if (isUr) {
    return (
      '**آف لائن موڈ فعال ہے** — انٹرنیٹ بند ہونے پر بھی یہ تمام سہولیات چلتی ہیں:\n\n' +
      '- **مکمل حساب اور فیصد:** `sqrt(144)`، `sin(30)`، `20% off 4500`، `avg of 10, 20, 30`\n' +
      '- **بڑا یونٹ کنورٹر:** `12 km to miles`، `5 gb to mb`، `37 c to f`، `100 km/h to mph`، `2 gal to l`\n' +
      '- **یاد دہانی اور الارم کال:** *"کل صبح 7 بجے مجھے یاد دلانا"*\n' +
      '- **آف لائن نوٹس:** `note: میرا ضروری کام` اور `my notes`\n' +
      '- **پاس ورڈ، درخواستیں، اور الفاظ گننا:** `generate password`، `چھٹی کی درخواست`، `count words: ...`\n' +
      '- **JSON درست کرنا اور پچھلی چیٹس تلاش:** JSON پیسٹ کریں یا کوئی لفظ لکھیں\n\n' +
      'مکمل اے آئی جواب اور ویب سرچ کے لیے انٹرنیٹ آتے ہی دوبارہ پوچھیں۔'
    );
  }
  return (
    '**Offline mode is active** — even without internet, these tools work right on your device:\n\n' +
    '- **Math & statistics:** `sqrt(144)`, `sin(30)`, `20% off 4500`, `avg of 10, 20, 30`\n' +
    '- **Unit converter:** `12 km to miles`, `5 gb to mb`, `37 c to f`, `100 km/h to mph`, `2 gal to l`\n' +
    '- **Reminders & alarm calls:** *"Remind me tomorrow at 7 am to exercise"*\n' +
    '- **Scratchpad notes:** `note: Buy groceries` and `my notes`\n' +
    '- **Passwords, templates & text count:** `generate password`, `leave application`, `count words: ...`\n' +
    '- **JSON formatter & saved chat search:** paste JSON or type any keyword\n\n' +
    'Reconnect anytime for full AI answers, voice calls, and live web search.'
  );
}
