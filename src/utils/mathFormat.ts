// Lightweight zero-dependency LaTeX-to-readable-math formatter for inline & display equations

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  x: 'ˣ',
  y: 'ʸ',
  a: 'ᵃ',
  b: 'ᵇ',
  c: 'ᶜ',
  d: 'ᵈ',
  e: 'ᵉ',
  k: 'ᵏ',
  m: 'ᵐ',
  t: 'ᵗ',
  r: 'ʳ',
  s: 'ˢ',
  T: 'ᵀ',
};

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

const SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\(?:left|right|big|Big|bigg|Bigg|bigl|bigr|Bigl|Bigr|biggl|biggr)\s*/g, ''],
  [/\\(?:quad|qquad|,|;|!)\s*/g, ' '],
  [/\\(?:boxed|cancel|bcancel|xcancel)\s*\{([^{}]*)\}/g, '$1'],
  [/\\underbrace\s*\{([^{}]*)\}\s*_\{([^{}]*)\}/g, '($1) [$2]'],
  [/\\overbrace\s*\{([^{}]*)\}\s*\^\{([^{}]*)\}/g, '($1) [$2]'],
  [/\\(?:text|mathrm|operatorname|mathit|mathbf|boldsymbol|mathcal|mathbb|mathsf)\s*\{([^{}]*)\}/g, '$1'],
  [/\\(?:hat|vec|bar|tilde|dot|ddot|overline|underline)\s*\{([^{}]*)\}/g, '$1'],
  [/\\(?:displaystyle|textstyle)\s*/g, ''],
  [/\\top\b/g, 'ᵀ'],
  [/\\cdot\b/g, '·'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\neq?\b/g, '≠'],
  [/\\leq?\b/g, '≤'],
  [/\\geq?\b/g, '≥'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\propto\b/g, '∝'],
  [/\\sim\b/g, '∼'],
  [/\\infty\b/g, '∞'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\int\b/g, '∫'],
  [/\\iint\b/g, '∬'],
  [/\\oint\b/g, '∮'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\lim\b/g, 'lim'],
  [/\\log\b/g, 'log'],
  [/\\ln\b/g, 'ln'],
  [/\\exp\b/g, 'exp'],
  [/\\sin\b/g, 'sin'],
  [/\\cos\b/g, 'cos'],
  [/\\tan\b/g, 'tan'],
  [/\\cot\b/g, 'cot'],
  [/\\sec\b/g, 'sec'],
  [/\\csc\b/g, 'csc'],
  [/\\arcsin\b/g, 'arcsin'],
  [/\\arccos\b/g, 'arccos'],
  [/\\arctan\b/g, 'arctan'],
  [/\\sinh\b/g, 'sinh'],
  [/\\cosh\b/g, 'cosh'],
  [/\\tanh\b/g, 'tanh'],
  [/\\max\b/g, 'max'],
  [/\\min\b/g, 'min'],
  [/\\arg\s*\\min/g, 'argmin'],
  [/\\arg\s*\\max/g, 'argmax'],
  [/\\argmin\b/g, 'argmin'],
  [/\\argmax\b/g, 'argmax'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\Leftarrow\b/g, '⇐'],
  [/\\Leftrightarrow\b/g, '⇔'],
  [/\\iff\b/g, '⇔'],
  [/\\implies\b/g, '⇒'],
  [/\\to\b/g, '→'],
  [/\\rightarrow\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\\leftrightarrow\b/g, '↔'],
  [/\\mapsto\b/g, '↦'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\subset\b/g, '⊂'],
  [/\\subseteq\b/g, '⊆'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\emptyset\b/g, '∅'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\angle\b/g, '∠'],
  [/\\degree\b|\\circ\b/g, '°'],
  [/\\hbar\b/g, 'ℏ'],
  [/\\ell\b/g, 'ℓ'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\varepsilon\b|\\epsilon\b/g, 'ε'],
  [/\\zeta\b/g, 'ζ'],
  [/\\eta\b/g, 'η'],
  [/\\theta\b/g, 'θ'],
  [/\\iota\b/g, 'ι'],
  [/\\kappa\b/g, 'κ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\nu\b/g, 'ν'],
  [/\\xi\b/g, 'ξ'],
  [/\\pi\b/g, 'π'],
  [/\\rho\b/g, 'ρ'],
  [/\\sigma\b/g, 'σ'],
  [/\\tau\b/g, 'τ'],
  [/\\upsilon\b/g, 'υ'],
  [/\\varphi\b|\\phi\b/g, 'φ'],
  [/\\chi\b/g, 'χ'],
  [/\\psi\b/g, 'ψ'],
  [/\\omega\b/g, 'ω'],
  [/\\Gamma\b/g, 'Γ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\Theta\b/g, 'Θ'],
  [/\\Lambda\b/g, 'Λ'],
  [/\\Xi\b/g, 'Ξ'],
  [/\\Pi\b/g, 'Π'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\Phi\b/g, 'Φ'],
  [/\\Psi\b/g, 'Ψ'],
  [/\\Omega\b/g, 'Ω'],
  [/\\ldots\b|\\cdots\b|\\dots\b/g, '…'],
  [/\\\{/g, '{'],
  [/\\\}/g, '}'],
  [/\\%/g, '%'],
  [/\\_/g, '_'],
  [/\\#/g, '#'],
];

function mapScript(str: string, table: Record<string, string>, fallbackPrefix: string): string {
  const chars = Array.from(str);
  if (chars.every((ch) => ch in table)) {
    return chars.map((ch) => table[ch]).join('');
  }
  return `${fallbackPrefix}(${str})`;
}

export function formatLatexToUnicode(raw: string): string {
  let s = raw.trim();
  if (!s) return '';

  // Repeat nested \frac and \sqrt passes (up to 3 levels deep)
  for (let i = 0; i < 3; i++) {
    s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_m, a: string, b: string) => {
      const num = a.trim();
      const den = b.trim();
      const numWrapped = /[+\-\s]/.test(num) && num.length > 2 ? `(${num})` : num;
      const denWrapped = /[+\-\s]/.test(den) && den.length > 2 ? `(${den})` : den;
      return `${numWrapped} / ${denWrapped}`;
    });
    s = s.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^{}]*)\}/g, '$1√($2)');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  }

  // Handle common symbol macros twice in case nested inside \text{...}
  for (let i = 0; i < 2; i++) {
    for (const [re, replacement] of SYMBOL_MAP) {
      s = s.replace(re, replacement);
    }
  }

  // Handle superscripts and subscripts cleanly
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, g: string) => mapScript(g.trim(), SUPERSCRIPTS, '^'));
  s = s.replace(/\^([0-9a-zA-Z+\-])/g, (_m, g: string) => SUPERSCRIPTS[g] ?? `^${g}`);
  s = s.replace(/_\{([^{}]+)\}/g, (_m, g: string) => mapScript(g.trim(), SUBSCRIPTS, '_'));
  s = s.replace(/_([0-9a-zA-Z+\-])/g, (_m, g: string) => SUBSCRIPTS[g] ?? `_${g}`);

  // Clean stray braces & normalize whitespace
  s = s.replace(/\\\\/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
  return s;
}

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'blockMath'; value: string }
  | { type: 'inlineMath'; value: string };

/**
 * Splits markdown into text / block math ($$...$$) / inline math ($...$) while
 * strictly ignoring fenced code blocks, inline code spans, and plain currency ($50).
 */
export function splitMarkdownMath(markdown: string): MathSegment[] {
  const segments: MathSegment[] = [];
  const tokenRe =
    /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?!\s)(?:\\.|[^$\\\n])+(?<!\s)\$)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(markdown)) !== null) {
    const start = match.index;
    const token = match[0];

    if (start > lastIndex) {
      segments.push({ type: 'text', value: markdown.slice(lastIndex, start) });
    }

    if (token.startsWith('```') || token.startsWith('`')) {
      segments.push({ type: 'text', value: token });
    } else if (
      (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) ||
      (token.startsWith('\\[') && token.endsWith('\\]') && token.length > 4)
    ) {
      segments.push({
        type: 'blockMath',
        value: formatLatexToUnicode(token.slice(2, -2)),
      });
    } else if (token.startsWith('\\(') && token.endsWith('\\)') && token.length > 4) {
      segments.push({
        type: 'inlineMath',
        value: formatLatexToUnicode(token.slice(2, -2)),
      });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1);
      // Skip Markdown table separators (e.g. "$900 | +1.2% | $911") so currency columns never break tables
      const crossesTableCell = /\s\|\s|\|\s|\s\|/.test(inner);
      // Skip plain currency values like "$50" or "$1,200.00" or "$50 to $100"
      const looksLikeCurrency = /^\d[\d,.]*(\s*(?:k|K|M|B|million|billion|thousand|USD|EUR|INR|PKR)?)?$/.test(
        inner.trim()
      );
      const looksLikeMath =
        /[\\^_=+\-*/<>(){}]/.test(inner) || /^[a-zA-Z]{1,3}$/.test(inner.trim());
      if (crossesTableCell || looksLikeCurrency || !looksLikeMath) {
        segments.push({ type: 'text', value: token });
      } else {
        segments.push({
          type: 'inlineMath',
          value: formatLatexToUnicode(inner),
        });
      }
    } else {
      segments.push({ type: 'text', value: token });
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < markdown.length) {
    segments.push({ type: 'text', value: markdown.slice(lastIndex) });
  }

  return segments;
}
