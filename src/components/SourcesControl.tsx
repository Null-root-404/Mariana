import React, { useEffect, useState } from 'react';
import { Globe, X } from 'lucide-react';
import type { WebSource } from '../types/chat';

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSourceDomain(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function getFaviconUrl(rawUrl: string): string | null {
  const domain = getSourceDomain(rawUrl);
  if (!domain) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

interface SiteFaviconProps {
  url: string;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const SiteFavicon: React.FC<SiteFaviconProps> = ({
  url,
  label,
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const favicon = getFaviconUrl(url);
  const domain = getSourceDomain(url);
  const initial = (label || domain || '?').trim().charAt(0).toUpperCase() || '?';

  const dims =
    size === 'xs'
      ? 'h-3.5 w-3.5 text-[8px]'
      : size === 'sm'
      ? 'h-4 w-4 text-[9px]'
      : 'h-6 w-6 text-[11px]';

  if (!favicon || failed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-full shrink-0 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 font-semibold leading-none ${dims} ${className}`}
      >
        {initial === '?' ? <Globe className="w-2.5 h-2.5" /> : initial}
      </span>
    );
  }

  return (
    <img
      src={favicon}
      alt=""
      aria-hidden="true"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-full object-cover shrink-0 bg-white dark:bg-slate-800 ${dims} ${className}`}
    />
  );
};

interface SourcesControlProps {
  sources: WebSource[];
}

export const SourcesControl: React.FC<SourcesControlProps> = ({ sources }) => {
  const [open, setOpen] = useState(false);

  const safeSources = sources
    .filter((s) => s && typeof s.url === 'string' && isSafeHttpUrl(s.url))
    .slice(0, 12);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (safeSources.length === 0) return null;

  // Deduplicate domains for the compact overlapping favicon cluster
  const previewSources: WebSource[] = [];
  const seenHosts = new Set<string>();
  for (const s of safeSources) {
    const host = getSourceDomain(s.url);
    if (!host || seenHosts.has(host)) continue;
    seenHosts.add(host);
    previewSources.push(s);
    if (previewSources.length >= 3) break;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View ${safeSources.length} sources`}
        className="h-7 px-2.5 rounded-full border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#141a24] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <span className="flex items-center -space-x-1.5" aria-hidden="true">
          {previewSources.map((src, i) => (
            <SiteFavicon
              key={`${src.url}-${i}`}
              url={src.url}
              label={src.source || src.title}
              size="sm"
              className="ring-1.5 ring-white dark:ring-[#141a24]"
            />
          ))}
        </span>
        <span>
          {safeSources.length === 1 ? '1 source' : `${safeSources.length} sources`}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Sources"
        >
          <div
            onClick={() => setOpen(false)}
            aria-hidden="true"
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#11161f] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5" />
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-medium text-slate-900 dark:text-slate-100">
                  Sources
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {safeSources.length}{' '}
                  {safeSources.length === 1 ? 'website referenced' : 'websites referenced'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close sources"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 overflow-y-auto chat-scrollbar divide-y divide-slate-100 dark:divide-slate-800/70">
              {safeSources.map((src, idx) => {
                const domain = getSourceDomain(src.url);
                return (
                  <a
                    key={`${src.url}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-3 px-3 py-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/55 transition-colors"
                  >
                    <SiteFavicon
                      url={src.url}
                      label={src.source || src.title}
                      size="md"
                      className="mt-0.5 border border-slate-200/80 dark:border-slate-700/70"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {src.source || domain}
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 mt-0.5">
                        {src.title}
                      </p>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
