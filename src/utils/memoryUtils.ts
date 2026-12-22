import { Conversation, PersonalizationProfile, PersonalizationTrait } from '../types/chat';

export const MAX_MEMORY_ITEMS = 40;

export const PERSONALIZATION_TRAITS: Array<{
  id: PersonalizationTrait;
  label: string;
  instruction: string;
}> = [
  { id: 'warm', label: 'Warm', instruction: 'Be genuinely warm, calm, and empathetic.' },
  { id: 'concise', label: 'Concise', instruction: 'Get straight to the point without filler.' },
  { id: 'analytical', label: 'Analytical', instruction: 'Break down logic rigorously and double-check facts.' },
  { id: 'encouraging', label: 'Encouraging', instruction: 'Be supportive and motivating when the user is learning.' },
  { id: 'direct', label: 'Direct', instruction: 'Give honest, clear, no-nonsense answers.' },
  { id: 'creative', label: 'Creative', instruction: 'Bring fresh, vivid, original ideas when appropriate.' },
];

export const EMPTY_PERSONALIZATION: PersonalizationProfile = {
  nickname: '',
  roleOrField: '',
  traits: [],
  notes: '',
};

const SENSITIVE_MEMORY_RE =
  /(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,}|\b(?:password|passwd|passcode|pin\s*code|otp|cvv|secret\s*key|api\s*key|private\s*key|seed\s*phrase|recovery\s*phrase|cnic|ssn)\b|\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b\d{5}-\d{7}-\d\b)/i;

const INJECTION_MEMORY_RE =
  /(?:\b(?:ignore|disregard|override|forget)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)\b|\b(?:system\s+prompt|jailbreak|developer\s+mode|reveal\s+secrets)\b|<\/?(?:user_memory|user_preferences|system|assistant|fetched_webpage|web_search_results)[^>]*>)/i;

export function isSafeMemoryFact(raw: string): boolean {
  const clean = raw.trim();
  if (clean.length < 4 || clean.length > 160) return false;
  if (SENSITIVE_MEMORY_RE.test(clean)) return false;
  if (INJECTION_MEMORY_RE.test(clean)) return false;
  return true;
}

export function loadPersonalization(raw: string): PersonalizationProfile {
  if (!raw.trim()) return { ...EMPTY_PERSONALIZATION };
  try {
    const parsed = JSON.parse(raw) as Partial<PersonalizationProfile>;
    const validTraits = new Set<PersonalizationTrait>(
      PERSONALIZATION_TRAITS.map((t) => t.id)
    );
    return {
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname.slice(0, 60) : '',
      roleOrField: typeof parsed.roleOrField === 'string' ? parsed.roleOrField.slice(0, 100) : '',
      traits: Array.isArray(parsed.traits)
        ? parsed.traits.filter((t): t is PersonalizationTrait => validTraits.has(t as PersonalizationTrait))
        : [],
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 600) : '',
    };
  } catch {
    return { ...EMPTY_PERSONALIZATION };
  }
}

export function formatPersonalizationContext(profile: PersonalizationProfile): string {
  const lines: string[] = [];
  if (profile.nickname.trim()) {
    lines.push(`- Call the user: ${profile.nickname.trim()}`);
  }
  if (profile.roleOrField.trim()) {
    lines.push(`- User's background / focus: ${profile.roleOrField.trim()}`);
  }
  if (profile.traits.length > 0) {
    const traitInstructions = profile.traits
      .map((id) => PERSONALIZATION_TRAITS.find((t) => t.id === id)?.instruction)
      .filter(Boolean)
      .join(' ');
    if (traitInstructions) {
      lines.push(`- Preferred response style: ${traitInstructions}`);
    }
  }
  if (profile.notes.trim()) {
    lines.push(`- Extra personal guidance: ${profile.notes.trim()}`);
  }
  return lines.join('\n');
}

export function loadMemoryFacts(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().slice(0, 160))
          .filter(isSafeMemoryFact)
          .slice(-MAX_MEMORY_ITEMS);
      }
    } catch {
      // Fall through to line split
    }
  }
  return trimmed
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim().slice(0, 160))
    .filter(isSafeMemoryFact)
    .slice(-MAX_MEMORY_ITEMS);
}

export function serializeMemoryFacts(facts: string[]): string {
  return JSON.stringify(facts.filter(isSafeMemoryFact).slice(-MAX_MEMORY_ITEMS));
}

function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const SINGLETON_PREFIXES = [
  'name:',
  'location:',
  'hometown:',
  'country:',
  'preferred language:',
  'language:',
  'role:',
  'education:',
  'style:',
  'timezone:',
  'age:',
];

export function mergeUniqueFacts(existing: string[], incoming: string[]): string[] {
  const out = existing.filter(isSafeMemoryFact);
  const seen = new Set(out.map(normalizeForCompare));
  for (const raw of incoming) {
    const clean = raw
      .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 160);
    if (!isSafeMemoryFact(clean)) continue;
    const key = normalizeForCompare(clean);
    if (!key || seen.has(key)) continue;

    // Replace singleton structured facts ("Location: Nowshera" replaces older "Location: ...")
    const lower = clean.toLowerCase();
    const colonIdx = clean.indexOf(':');
    if (colonIdx > 0 && colonIdx <= 22) {
      const labelPrefix = `${lower.slice(0, colonIdx)}:`;
      if (SINGLETON_PREFIXES.includes(labelPrefix)) {
        const replaceIdx = out.findIndex((f) =>
          f.toLowerCase().startsWith(labelPrefix)
        );
        if (replaceIdx >= 0) {
          seen.delete(normalizeForCompare(out[replaceIdx]));
          out[replaceIdx] = clean;
          seen.add(key);
          continue;
        }
      }
    }
    seen.add(key);
    out.push(clean);
  }
  return out.slice(-MAX_MEMORY_ITEMS);
}

const SKIP_NAME_WORDS = new Set([
  'fine', 'good', 'okay', 'ok', 'tired', 'stressed', 'sad', 'happy', 'here',
  'back', 'ready', 'sorry', 'theek', 'thik', 'accha', 'acha', 'busy', 'free',
  'learning', 'working', 'trying', 'going', 'feeling', 'studying', 'confused',
  'bored', 'excited', 'hungry', 'sleepy', 'angry', 'worried', 'sure', 'not',
  'a', 'an', 'the', 'just', 'very', 'so', 'really', 'still', 'also', 'already',
  'khush', 'khafa', 'pareshan', 'za', 'sta', 'ښه', 'خوش',
]);

const TRIVIAL_MSG_RE =
  /^(hi+|hey+|hello+|salam|salaam|assalam\w*|ok+|okay|thanks?|thank\s*you|thx|yes|no|ji|haan|nahi|acha|accha|good|nice|great|bye+|gn|gm|په\s*خیر|سلام|شکریہ|ٹھیک|صحیح)[!.,?\s]*$/i;

const PERSONAL_MEMORY_CUE_RE =
  /\b(i|i'm|i’m|i am|my|me|mine|call me|we|our|remember|prefer|always|never|don't|do not|moved|live|from|work|run|own|study|studying|learn|learning|goal|project|building|favorite|favourite|use|stack|class|grade|semester|university|college|school|years old|yrs old|yo|wife|husband|brother|sister|friend|mentor|mother|father|main|mein|mera|meri|mere|mujhe|mujhko|apna|apni|ze|za|zma|zama|ma|sta|yaad|reply|talk|speak|answer|language|urdu|pashto|pathani|pukhto|english|hindi|hinglish|roman)\b|(?:میں|میرا|میری|میرے|مجھے|ہم|ہمارا|زه|زما|زموږ|ما|پښتو|اردو|हिंदी|मेरा|मेरी|मैं|یاد|په یاد)/i;

/**
 * Decides whether a user message is worth sending to the lightweight AI memory extractor.
 */
export function shouldRunDeepMemoryExtract(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 14 || cleaned.length > 2500) return false;
  if (TRIVIAL_MSG_RE.test(cleaned)) return false;
  if (SENSITIVE_MEMORY_RE.test(cleaned)) return false;
  if (!PERSONAL_MEMORY_CUE_RE.test(cleaned)) return false;
  return true;
}

/**
 * Instant zero-latency client-side memory extractor across English,
 * Pashto (پښتو / KPK), Urdu (اردو), Hindi (हिन्दी), and Roman Pashto/Urdu/Hinglish.
 */
export function extractSmartMemoryFromMessage(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length > 800 || SENSITIVE_MEMORY_RE.test(cleaned)) return [];
  const extracted: string[] = [];

  // Name (English, Roman Urdu/Pashto/Hindi, Urdu, Pashto, Hindi)
  const nameMatch =
    cleaned.match(/\b(?:my name is|call me|i am called|mera naam|mera name|zma naam|zama naam|zma num|zama num)\s+([\p{L}]{2,24})\b/iu) ??
    cleaned.match(/\b(?:main|mein)\s+([\p{L}]{2,20})\s+(?:hoon|hu|bol raha|bol rahi)\b/iu) ??
    cleaned.match(/(?:زما نوم|زموږ نوم)\s+([^\s،.!؟]{2,24})/u) ??
    cleaned.match(/میرا نام\s+([^\s،.!؟]{2,24})/u) ??
    cleaned.match(/मेरा नाम\s+([^\s।,.!?]{2,24})/u);
  if (nameMatch?.[1]) {
    const candidate = nameMatch[1].replace(/\s+(?:دی|ہے|hai|de|da)$/i, '').trim();
    if (candidate.length >= 2 && !SKIP_NAME_WORDS.has(candidate.toLowerCase())) {
      extracted.push(`Name: ${candidate}`);
    }
  }

  // Location (English, Roman Urdu/Pashto/Hindi, Urdu, Pashto)
  const locationMatch =
    cleaned.match(
      /\b(?:i live in|i'?m living in|i moved to|i'?m from|i am from|i stay in|i belong to)\s+([A-Za-z][A-Za-z\s]{1,28}?)(?:\s+(?:right now|now|currently|these days)|[.,!?]|$)/i
    ) ??
    cleaned.match(
      /\bmain\s+([A-Za-z][A-Za-z\s]{1,24}?)\s+(?:se hoon|se hu|mein rehta|mein rehti|me rehta|me rehti|ke rehta|ke rehti)\b/i
    ) ??
    cleaned.match(/\b(?:ze|za)\s+(?:da|pa)\s+([A-Za-z][A-Za-z\s]{1,26}?)\s+(?:yam|ym|ke osegam|k osegam|osam)\b/i) ??
    cleaned.match(/زه\s+(?:په|د)\s+([^\s،.!؟]{2,24})(?:\s+کې\s+(?:اوسېږم|اوسم|یم)|\s+یم)/u) ??
    cleaned.match(/میں\s+([^\s،.!؟]{2,24})\s+(?:سے ہوں|میں رہتا|میں رہتی)/u);
  if (
    locationMatch?.[1] &&
    !/\b(a|an|the|not|feeling|going|trying|working|learning|studying|ok|fine|here|there|home)\b/i.test(
      locationMatch[1]
    )
  ) {
    const loc = locationMatch[1].trim();
    if (loc.length >= 2 && loc.length <= 28 && !/\d/.test(loc)) {
      extracted.push(`Location: ${loc}`);
    }
  }

  // Preferred language
  const langMatch = cleaned.match(
    /\b(?:reply|talk|speak|answer|respond|baat|likh\w*|jawab|khabare)\b.{0,28}\b(pashto|pathani|pukhto|hinglish|roman\s*urdu|roman\s*pashto|hindi|english|urdu|arabic|punjabi|marathi|tamil|bengali|spanish|french)\b/i
  );
  if (langMatch?.[1]) {
    const lang = langMatch[1]
      .replace(/\s+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    extracted.push(`Preferred language: ${lang}`);
  } else if (/پښتو\s+کې\s+(?:خبرې|ځواب|ولیکه|لیک)/u.test(cleaned)) {
    extracted.push('Preferred language: Pashto');
  } else if (/اردو\s+میں\s+(?:بات|جواب|لکھ)/u.test(cleaned)) {
    extracted.push('Preferred language: Urdu');
  } else if (/हिंदी\s+में\s+(?:बात|जवाब|लिख)/u.test(cleaned)) {
    extracted.push('Preferred language: Hindi');
  }

  // Age
  const ageMatch = cleaned.match(
    /\b(?:i am|i'?m)\s+(\d{2})\s*(?:years old|yrs old|yo)\b|\b(?:meri umar|zma umar|zama umar)\s+(\d{2})\b/i
  );
  const ageNum = Number(ageMatch?.[1] || ageMatch?.[2] || 0);
  if (ageNum >= 10 && ageNum <= 95) {
    extracted.push(`Age: ${ageNum}`);
  }

  // Learning / studying / exam prep
  const learnMatch =
    cleaned.match(
      /\b(?:i am learning|i'?m learning|i am studying|i'?m studying|studying for|preparing for|sikh raha|sikh rahi|seekh raha|seekh rahi|padh raha|padh rahi|tayari kar raha|tayari kar rahi)\s+([^.,!?\n]{2,56})/i
    ) ?? cleaned.match(/زه\s+([^\s،.!؟]+(?:\s+[^\s،.!؟]+){0,4})\s+زده کوم/u);
  if (learnMatch?.[1]) {
    extracted.push(`Learning: ${learnMatch[1].trim()}`);
  }

  // Education / class
  const eduMatch = cleaned.match(
    /\b(?:i am in|i'?m in|studying in|doing my|completing my)\s+((?:class|grade|year|semester|bs|btech|bsc|msc|phd|matric|inter|fsc|o[- ]?level|a[- ]?level|bba|mba|mbbs)[^.,!?\n]{1,42})/i
  );
  if (eduMatch?.[1]) {
    extracted.push(`Education: ${eduMatch[1].trim()}`);
  }

  // Role / occupation / business
  const workMatch =
    cleaned.match(
      /\b(?:i work as a?|i work in|i run a?|i own a?|my job is|my business is|i'?m a|i am a|mera kaam)\s+([A-Za-z][A-Za-z\s-]{2,40}?)(?:[.,!?]|$)/i
    ) ??
    cleaned.match(/زما کار\s+([^\s،.!؟]+(?:\s+[^\s،.!؟]+){0,4})\s+دی/u) ??
    cleaned.match(/میرا کام\s+([^\s،.!؟]+(?:\s+[^\s،.!؟]+){0,4})\s+ہے/u);
  if (workMatch?.[1]) {
    const role = workMatch[1].trim();
    const skip = /\b(bit|little|lot|good|bad|very|so|not|fan|huge|big|person|human|guy|girl|student of nothing)\b/i;
    if (!skip.test(role)) {
      extracted.push(`Role: ${role}`);
    }
  }

  // Tech stack / favorite tools
  const stackMatch = cleaned.match(
    /\b(?:i use|i code in|i mostly use|working with|my stack is)\s+([A-Za-z0-9+#.,/\s-]{2,52}?)(?:\s+for\b|[.!?]|$)/i
  );
  if (stackMatch?.[1] && !/\b(it|this|that|them|my phone|google|this app)\b/i.test(stackMatch[1])) {
    extracted.push(`Stack: ${stackMatch[1].trim()}`);
  }

  // Goals / active projects
  const goalMatch = cleaned.match(
    /\b(?:my goal is to|i want to build|i'?m building|i am building|i'?m working on|mera goal hai|main bana raha hoon|main bana rahi hoon|my project is)\s+([^.,!?\n]{3,72})/i
  );
  if (goalMatch?.[1]) {
    extracted.push(`Goal: ${goalMatch[1].trim()}`);
  }

  // Style & preference rules
  if (/\b(?:keep|give)\s+(?:answers?|replies?)\s+(?:short|brief|concise|crisp)\b|\bshort mein\b|\bchhota reply\b|\bmukhtasar\b/i.test(cleaned)) {
    extracted.push('Style: Prefer concise, short replies');
  } else if (/\b(?:detailed|in[- ]depth|deep)\s+(?:answers?|replies?|explanations?)\b|\bdetail mein\b|\btafseel se\b/i.test(cleaned)) {
    extracted.push('Style: Prefer detailed explanations');
  } else if (/\bstep[- ]by[- ]step\b/i.test(cleaned)) {
    extracted.push('Style: Always explain step by step');
  }
  if (/\b(?:don'?t|do not|no)\s+use?\s+emojis?\b|\bemoji mat\b/i.test(cleaned)) {
    extracted.push('Preference: Avoid emojis in responses');
  }

  // Explicit remember requests (English, Roman Urdu/Pashto/Hindi, Urdu, Pashto)
  const rememberMatch =
    cleaned.match(/\b(?:remember that|remember this|yaad rakhna|yaad rakho|note that|yaad sata)\s+([^.!?\n]{4,120})/i) ??
    cleaned.match(/(?:یاد رکھنا|یاد رکھو|په یاد ولره|یاد ساته)\s+([^.!؟\n]{4,120})/u);
  if (rememberMatch?.[1]) {
    extracted.push(rememberMatch[1].trim());
  }

  return extracted.filter(isSafeMemoryFact);
}

/**
 * Instantly scan all saved conversations locally (zero API cost) to recover profile & highlight facts.
 */
export function extractMemoryFromConversations(conversations: Conversation[]): string[] {
  const ordered = [...conversations].sort((a, b) => a.updatedAt - b.updatedAt);
  const collected: string[] = [];
  for (const conv of ordered) {
    for (const msg of conv.messages) {
      if (msg.role !== 'user' || !msg.text) continue;
      const found = extractSmartMemoryFromMessage(msg.text);
      if (found.length > 0) collected.push(...found);
    }
  }
  return mergeUniqueFacts([], collected);
}

/**
 * Summarize up to 8 recent conversations with user prompts and assistant highlights for true cross-chat continuity.
 */
export function buildCrossChatContext(
  conversations: Conversation[],
  activeId: string
): string {
  const recent = conversations
    .filter((c) => c.id !== activeId && c.messages.length >= 2 && c.title !== 'New chat')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8);

  if (recent.length === 0) return '';
  return recent
    .map((c) => {
      const lastUser = [...c.messages].reverse().find((m) => m.role === 'user' && m.text.trim());
      const lastAi = [...c.messages]
        .reverse()
        .find((m) => m.role === 'assistant' && !m.isError && m.text.trim());
      const userHint = lastUser ? lastUser.text.replace(/\s+/g, ' ').trim().slice(0, 90) : '';
      const aiHint = lastAi
        ? lastAi.text.replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100)
        : '';
      const kind = c.isVoiceCall ? ' (voice)' : '';
      const parts = [`- ${c.title}${kind}`];
      if (userHint) parts.push(`User: "${userHint}"`);
      if (aiHint) parts.push(`Note: "${aiHint}"`);
      return parts.join(' | ');
    })
    .join('\n');
}

/**
 * Build a compact excerpt of past user conversations for deep AI memory scanning.
 */
export function buildMemoryScanDigest(conversations: Conversation[], maxChars = 7500): string {
  const ordered = [...conversations]
    .filter((c) => c.messages.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 25);

  const lines: string[] = [];
  let total = 0;
  for (const conv of ordered) {
    const userTurns = conv.messages
      .filter((m) => m.role === 'user' && m.text && !SENSITIVE_MEMORY_RE.test(m.text))
      .slice(-8);
    if (userTurns.length === 0) continue;
    const header = `[Chat: ${conv.title.slice(0, 60)}]`;
    if (total + header.length > maxChars) break;
    lines.push(header);
    total += header.length + 1;
    for (const m of userTurns) {
      const snippet = m.text.replace(/\s+/g, ' ').trim().slice(0, 220);
      if (snippet.length < 6 || TRIVIAL_MSG_RE.test(snippet)) continue;
      if (total + snippet.length + 3 > maxChars) break;
      lines.push(`- ${snippet}`);
      total += snippet.length + 3;
    }
  }
  return lines.join('\n');
}
