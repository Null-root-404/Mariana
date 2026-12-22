import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Eye, Maximize2, Minimize2 } from 'lucide-react';
import type { UiLanguage } from '../types/chat';
import { getUiText } from '../utils/i18n';
import { HighlightedCode } from '../utils/syntaxHighlight';

interface CodePreviewBlockProps {
  language: string;
  code: string;
  uiLang?: UiLanguage;
}

const PREVIEW_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:;";

function buildSandboxedSrcDoc(code: string, lang: string): string {
  const isSvg = lang === 'svg';
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}" />`;
  const trimmed = code.trim();

  if (isSvg) {
    return `<!doctype html><html><head><meta charset="utf-8"/>${cspMeta}<style>html,body{margin:0;padding:16px;min-height:100%;display:flex;align-items:center;justify-content:center;background:#ffffff;font-family:system-ui,-apple-system,sans-serif;}svg{max-width:100%;height:auto;}</style></head><body>${trimmed}</body></html>`;
  }

  if (/<head[\s>]/i.test(trimmed)) {
    return trimmed.replace(/<head([^>]*)>/i, `<head$1>${cspMeta}`);
  }
  if (/<html[\s>]/i.test(trimmed)) {
    return trimmed.replace(/<html([^>]*)>/i, `<html$1><head>${cspMeta}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>${cspMeta}<style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;}</style></head><body>${trimmed}</body></html>`;
}

export const CodePreviewBlock: React.FC<CodePreviewBlockProps> = ({
  language,
  code,
  uiLang = 'en',
}) => {
  const t = getUiText(uiLang);
  const [mode, setMode] = useState<'code' | 'preview'>('code');
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const normalizedLang = language.toLowerCase();
  const srcDoc = useMemo(
    () => (mode === 'preview' ? buildSandboxedSrcDoc(code, normalizedLang) : ''),
    [code, mode, normalizedLang]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-800 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono-tabular text-slate-400">
            {language || 'html'}
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('code')}
              className={`h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                mode === 'code'
                  ? 'bg-slate-950 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3 h-3" />
              {t.code}
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                mode === 'preview'
                  ? 'bg-slate-950 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3 h-3" />
              {t.preview}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'preview' && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              {expanded ? t.collapse : t.expand}
            </button>
          )}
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
      </div>

      {mode === 'preview' ? (
        <div className="bg-white">
          <iframe
            title={`Sandboxed ${normalizedLang} preview`}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={srcDoc}
            className={`w-full border-0 block transition-[height] duration-150 ${
              expanded ? 'h-[480px]' : 'h-[260px]'
            }`}
          />
          <div className="px-3 py-1.5 bg-slate-900 border-t border-slate-800 text-[10px] text-slate-400">
            {t.previewNotice}
          </div>
        </div>
      ) : (
        <pre
          dir="ltr"
          className="p-4 x-scroll-smooth text-[0.84rem] leading-relaxed font-mono-tabular text-left"
        >
          <HighlightedCode code={code} language={language} />
        </pre>
      )}
    </div>
  );
};
