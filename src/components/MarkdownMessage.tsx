import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import { splitMarkdownMath } from '../utils/mathFormat';
import { HighlightedCode } from '../utils/syntaxHighlight';
import type { UiLanguage, WebSource } from '../types/chat';
import { getUiText } from '../utils/i18n';
import { ChartBlock } from './ChartBlock';
import { CodePreviewBlock } from './CodePreviewBlock';
import { getSourceDomain, SiteFavicon } from './SourcesControl';

const RTL_CHAR_RE = /[\u0591-\u07FF\u200F\u202B\u202E\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u024F\u0900-\u097F]/;

function extractTextSample(node: React.ReactNode, limit = 180): string {
  let out = '';
  const walk = (n: React.ReactNode) => {
    if (out.length >= limit || n === null || n === undefined || typeof n === 'boolean') return;
    if (typeof n === 'string' || typeof n === 'number') {
      out += String(n);
      return;
    }
    if (Array.isArray(n)) {
      for (const child of n) {
        walk(child);
        if (out.length >= limit) return;
      }
      return;
    }
    if (React.isValidElement<{ children?: React.ReactNode }>(n)) {
      // Ignore inline code/pre spans when deciding natural paragraph/list direction
      if (n.type === 'code' || n.type === 'pre') return;
      walk(n.props?.children);
    }
  };
  walk(node);
  return out;
}

function detectTextDir(node: React.ReactNode): 'rtl' | 'ltr' {
  const sample = extractTextSample(node);
  let rtlCount = 0;
  let ltrCount = 0;
  for (const ch of sample) {
    if (RTL_CHAR_RE.test(ch)) rtlCount += 1;
    else if (LTR_CHAR_RE.test(ch)) ltrCount += 1;
  }
  if (rtlCount === 0) return 'ltr';
  if (ltrCount === 0) return 'rtl';
  return rtlCount >= ltrCount * 0.55 ? 'rtl' : 'ltr';
}

interface CodeBlockProps {
  language?: string;
  code: string;
  uiLang?: UiLanguage;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code, uiLang = 'en' }) => {
  const [copied, setCopied] = useState(false);
  const t = getUiText(uiLang);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800">
        <span className="text-xs font-mono-tabular text-slate-400">
          {language || t.code.toLowerCase()}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              {t.copied}
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              {t.copy}
            </>
          )}
        </button>
      </div>
      <pre
        dir="ltr"
        className="p-4 x-scroll-smooth text-[0.84rem] leading-relaxed font-mono-tabular text-left"
      >
        <HighlightedCode code={code} language={language} />
      </pre>
    </div>
  );
};

interface MarkdownMessageProps {
  content: string;
  sources?: WebSource[];
  uiLang?: UiLanguage;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  sources,
  uiLang = 'en',
}) => {
  const sourceByUrl = useMemo(() => {
    const map = new Map<string, WebSource>();
    for (const s of sources ?? []) {
      if (s?.url) map.set(s.url, s);
    }
    return map;
  }, [sources]);

  const processed = useMemo(() => {
    const segments = splitMarkdownMath(content);
    const hasBlockMath = segments.some((s) => s.type === 'blockMath');
    if (!hasBlockMath) {
      return {
        isSimple: true as const,
        markdown: segments
          .map((s) => (s.type === 'inlineMath' ? `\`${s.value}\`` : s.value))
          .join(''),
      };
    }

    // Group inline math seamlessly into neighboring markdown chunks, separating block math cards
    const blocks: Array<{ kind: 'md' | 'math'; value: string }> = [];
    for (const seg of segments) {
      if (seg.type === 'blockMath') {
        blocks.push({ kind: 'math', value: seg.value });
      } else {
        const text = seg.type === 'inlineMath' ? `\`${seg.value}\`` : seg.value;
        const prev = blocks[blocks.length - 1];
        if (prev && prev.kind === 'md') {
          prev.value += text;
        } else {
          blocks.push({ kind: 'md', value: text });
        }
      }
    }
    return { isSimple: false as const, blocks };
  }, [content]);

  const markdownComponents = useMemo(
    () => ({
      p: ({ children }: { children?: React.ReactNode }) => (
        <p dir={detectTextDir(children)}>{children}</p>
      ),
      ul: ({
        className,
        children,
      }: {
        className?: string;
        children?: React.ReactNode;
      }) => (
        <ul className={className} dir={detectTextDir(children)}>
          {children}
        </ul>
      ),
      ol: ({
        className,
        children,
        start,
      }: {
        className?: string;
        children?: React.ReactNode;
        start?: number;
      }) => (
        <ol className={className} start={start} dir={detectTextDir(children)}>
          {children}
        </ol>
      ),
      li: ({
        className,
        children,
      }: {
        className?: string;
        children?: React.ReactNode;
      }) => (
        <li className={className} dir={detectTextDir(children)}>
          {children}
        </li>
      ),
      h1: ({ children }: { children?: React.ReactNode }) => (
        <h1 dir={detectTextDir(children)}>{children}</h1>
      ),
      h2: ({ children }: { children?: React.ReactNode }) => (
        <h2 dir={detectTextDir(children)}>{children}</h2>
      ),
      h3: ({ children }: { children?: React.ReactNode }) => (
        <h3 dir={detectTextDir(children)}>{children}</h3>
      ),
      h4: ({ children }: { children?: React.ReactNode }) => (
        <h4 dir={detectTextDir(children)}>{children}</h4>
      ),
      blockquote: ({ children }: { children?: React.ReactNode }) => (
        <blockquote dir={detectTextDir(children)}>{children}</blockquote>
      ),
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
        let safeHref: string | null = null;
        let isHttp = false;
        if (typeof href === 'string' && href.trim()) {
          try {
            const parsed = new URL(href.trim(), 'https://example.invalid');
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              safeHref = href.trim();
              isHttp = true;
            } else if (parsed.protocol === 'mailto:') {
              safeHref = href.trim();
            }
          } catch {
            safeHref = null;
          }
        }
        if (!safeHref) {
          return <span className="underline decoration-dotted">{children}</span>;
        }

        // Render compact inline website citation chips (favicon + short site name)
        const matchedSource = sourceByUrl.get(safeHref);
        const rawLabel =
          typeof children === 'string'
            ? children.trim()
            : Array.isArray(children)
            ? children.map((c) => (typeof c === 'string' ? c : '')).join('').trim()
            : '';
        const isShortCitation =
          isHttp &&
          (Boolean(matchedSource) || (rawLabel.length > 0 && rawLabel.length <= 24));

        if (isShortCitation) {
          const domain = getSourceDomain(safeHref);
          const displayLabel =
            matchedSource?.source ||
            (rawLabel && rawLabel.length <= 22 ? rawLabel : domain.split('.')[0] || domain);
          return (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              title={matchedSource?.title || safeHref}
              className="inline-flex items-center gap-1 align-middle px-1.5 py-0.5 mx-0.5 rounded-full bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200/90 dark:hover:bg-slate-700 border border-slate-200/70 dark:border-slate-700/70 text-[11px] font-medium leading-none !text-slate-600 dark:!text-slate-300 !no-underline transition-colors whitespace-nowrap"
            >
              <SiteFavicon url={safeHref} label={displayLabel} size="xs" />
              <span className="max-w-[110px] truncate">{displayLabel}</span>
            </a>
          );
        }

        return (
          <a href={safeHref} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      },
      table: ({ children }: { children?: React.ReactNode }) => {
        const dir = detectTextDir(children);
        return (
          <div
            dir={dir}
            className="x-scroll-smooth my-3 rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-white dark:bg-[#11161f]"
          >
            <table dir={dir}>{children}</table>
          </div>
        );
      },
      th: ({ children }: { children?: React.ReactNode }) => (
        <th dir={detectTextDir(children)}>{children}</th>
      ),
      td: ({ children }: { children?: React.ReactNode }) => (
        <td dir={detectTextDir(children)}>{children}</td>
      ),
      code: ({
        className,
        children,
        ...props
      }: React.HTMLAttributes<HTMLElement> & {
        className?: string;
        children?: React.ReactNode;
      }) => {
        const match = /language-([\w-]+)/.exec(className || '');
        const text = String(children).replace(/\n$/, '');
        const isBlock = Boolean(match) || text.includes('\n');
        if (isBlock) {
          const lang = match?.[1]?.toLowerCase() ?? '';
          if (lang === 'chart') {
            return (
              <ChartBlock
                rawJson={text}
                uiLang={uiLang}
                fallback={<CodeBlock language="json" code={text} uiLang={uiLang} />}
              />
            );
          }
          if (
            (lang === 'html' || lang === 'htm' || lang === 'svg') &&
            text.length <= 40_000
          ) {
            return <CodePreviewBlock language={lang} code={text} uiLang={uiLang} />;
          }
          return <CodeBlock language={match?.[1]} code={text} uiLang={uiLang} />;
        }
        return (
          <code
            {...props}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[0.85em] font-mono-tabular text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/70"
          >
            {children}
          </code>
        );
      },
    }),
    [sourceByUrl, uiLang]
  );

  if (processed.isSimple) {
    return (
      <div className="md-prose text-slate-800 dark:text-slate-100">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {processed.markdown}
        </ReactMarkdown>
      </div>
    );
  }

  return (
    <div className="md-prose text-slate-800 dark:text-slate-100 space-y-2">
      {processed.blocks.map((block, idx) =>
        block.kind === 'math' ? (
          <div
            key={idx}
            dir="ltr"
            className="my-2.5 px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#141a24] border border-slate-200/80 dark:border-slate-700/75 x-scroll-smooth text-center"
          >
            <span className="font-serif text-[1.06rem] tracking-wide text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
              {block.value}
            </span>
          </div>
        ) : (
          <ReactMarkdown
            key={idx}
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {block.value}
          </ReactMarkdown>
        )
      )}
    </div>
  );
};
