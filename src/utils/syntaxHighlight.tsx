import React from 'react';

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'builtin'
  | 'type'
  | 'property';

interface Token {
  kind: TokenKind;
  text: string;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-100',
  comment: 'text-slate-500 italic',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  keyword: 'text-pink-400 font-medium',
  builtin: 'text-sky-300',
  type: 'text-cyan-300',
  property: 'text-violet-300',
};

const COMMON_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new',
  'class', 'extends', 'implements', 'interface', 'type', 'enum', 'import', 'export',
  'from', 'default', 'async', 'await', 'yield', 'of', 'in', 'typeof', 'instanceof',
  'void', 'null', 'undefined', 'true', 'false', 'this', 'super', 'as', 'readonly',
  // Python
  'def', 'elif', 'lambda', 'with', 'pass', 'raise', 'None', 'True', 'False', 'and',
  'or', 'not', 'is', 'global', 'nonlocal', 'assert', 'del', 'self', 'cls', 'match',
  // C / C++ / Java / Go / Rust
  'public', 'private', 'protected', 'static', 'final', 'struct', 'fn', 'mut', 'pub',
  'impl', 'trait', 'use', 'mod', 'package', 'func', 'defer', 'go', 'chan', 'select',
  'include', 'using', 'namespace', 'template', 'typename', 'auto', 'virtual',
  // SQL / Bash
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'CREATE',
  'TABLE', 'ALTER', 'DROP', 'AND', 'OR', 'NOT', 'NULL', 'AS', 'DISTINCT', 'HAVING',
  'echo', 'fi', 'then', 'done', 'export', 'source',
]);

const BUILTINS = new Set([
  'console', 'Math', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Promise',
  'Date', 'JSON', 'Map', 'Set', 'RegExp', 'Error', 'fetch', 'window', 'document',
  'print', 'len', 'range', 'enumerate', 'zip', 'sum', 'min', 'max', 'abs', 'sorted',
  'list', 'dict', 'set', 'tuple', 'int', 'float', 'str', 'bool', 'np', 'pd', 'torch',
  'tf', 'plt', 'nn', 'sklearn', 'cout', 'cin', 'std', 'fmt', 'System', 'println',
]);

function isHashCommentLang(lang: string): boolean {
  return /^(py|python|sh|bash|zsh|shell|yaml|yml|toml|r|ruby|rb|perl)$/i.test(lang);
}

function isSqlLang(lang: string): boolean {
  return /^(sql|postgres|postgresql|mysql|sqlite)$/i.test(lang);
}

export function tokenizeCode(code: string, rawLang?: string): Token[] {
  const lang = (rawLang || '').trim().toLowerCase();
  const hashComments = isHashCommentLang(lang);
  const sqlComments = isSqlLang(lang);
  const tokens: Token[] = [];

  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    // Comments
    if ((ch === '/' && next === '/') || (sqlComments && ch === '-' && next === '-')) {
      const end = code.indexOf('\n', i);
      const sliceEnd = end === -1 ? n : end;
      tokens.push({ kind: 'comment', text: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const sliceEnd = end === -1 ? n : end + 2;
      tokens.push({ kind: 'comment', text: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }
    if (hashComments && ch === '#') {
      const end = code.indexOf('\n', i);
      const sliceEnd = end === -1 ? n : end;
      tokens.push({ kind: 'comment', text: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    // Triple-quoted Python strings
    if (
      (ch === '"' && next === '"' && code[i + 2] === '"') ||
      (ch === "'" && next === "'" && code[i + 2] === "'")
    ) {
      const delim = code.slice(i, i + 3);
      const end = code.indexOf(delim, i + 3);
      const sliceEnd = end === -1 ? n : end + 3;
      tokens.push({ kind: 'string', text: code.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    // Strings ("...", '...', `...`)
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === ch) {
          j += 1;
          break;
        }
        if (ch !== '`' && code[j] === '\n') {
          break;
        }
        j += 1;
      }
      tokens.push({ kind: 'string', text: code.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9._xXbBoOeE]/.test(code[j])) j++;
      tokens.push({ kind: 'number', text: code.slice(i, j) });
      i = j;
      continue;
    }

    // Decorators / @annotations
    if (ch === '@' && /[A-Za-z_]/.test(next || '')) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_.]/.test(code[j])) j++;
      tokens.push({ kind: 'property', text: code.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers / keywords / builtins / types
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(code[j])) j++;
      const word = code.slice(i, j);
      if (COMMON_KEYWORDS.has(word) || (sqlComments && COMMON_KEYWORDS.has(word.toUpperCase()))) {
        tokens.push({ kind: 'keyword', text: word });
      } else if (BUILTINS.has(word)) {
        tokens.push({ kind: 'builtin', text: word });
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length > 1) {
        tokens.push({ kind: 'type', text: word });
      } else if (code[j] === '(') {
        tokens.push({ kind: 'builtin', text: word });
      } else {
        tokens.push({ kind: 'plain', text: word });
      }
      i = j;
      continue;
    }

    // Plain punctuation / whitespace (coalesce consecutive plain chars)
    let j = i + 1;
    while (
      j < n &&
      !/[A-Za-z0-9_$"'`/#@-]/.test(code[j])
    ) {
      j++;
    }
    const plainSlice = code.slice(i, j);
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === 'plain') {
      prev.text += plainSlice;
    } else {
      tokens.push({ kind: 'plain', text: plainSlice });
    }
    i = j;
  }

  return tokens;
}

export const HighlightedCode: React.FC<{ code: string; language?: string }> = ({
  code,
  language,
}) => {
  const tokens = React.useMemo(() => tokenizeCode(code, language), [code, language]);
  return (
    <code>
      {tokens.map((tok, idx) =>
        tok.kind === 'plain' ? (
          <React.Fragment key={idx}>{tok.text}</React.Fragment>
        ) : (
          <span key={idx} className={TOKEN_CLASSES[tok.kind]}>
            {tok.text}
          </span>
        )
      )}
    </code>
  );
};
