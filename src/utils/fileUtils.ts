import { MessageFile } from '../types/chat';

export const MAX_FILES_PER_MESSAGE = 3;
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB raw PDF cap
const MAX_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB raw text file cap
const MAX_TEXT_CHARS = 45_000; // Trim extremely long docs for snappy replies

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'xml',
  'html',
  'css',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'java',
  'c',
  'cpp',
  'h',
  'cs',
  'go',
  'rs',
  'rb',
  'php',
  'sql',
  'sh',
  'yaml',
  'yml',
  'ini',
  'log',
]);

function getExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      if (comma === -1) {
        reject(new Error('Could not read file contents.'));
        return;
      }
      resolve(res.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function isSupportedDocumentFile(file: File): boolean {
  if (file.type === 'application/pdf') return true;
  if (file.type.startsWith('text/')) return true;
  if (file.type === 'application/json' || file.type === 'application/xml') return true;
  return TEXT_EXTENSIONS.has(getExtension(file.name));
}

export async function processDocumentFile(file: File): Promise<MessageFile> {
  const ext = getExtension(file.name);
  const isPdf = file.type === 'application/pdf' || ext === 'pdf';

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`"${file.name}" is larger than 8 MB. Please attach a smaller PDF.`);
    }
    const data = await readAsBase64(file);
    return {
      name: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      data,
    };
  }

  if (!isSupportedDocumentFile(file)) {
    throw new Error(
      `"${file.name}" is not supported yet. Try PDF, TXT, MD, CSV, JSON, or code files.`
    );
  }

  if (file.size > MAX_TEXT_BYTES) {
    throw new Error(`"${file.name}" is larger than 2 MB. Please attach a smaller file.`);
  }

  let textContent = await file.text();
  if (textContent.length > MAX_TEXT_CHARS) {
    textContent = `${textContent.slice(0, MAX_TEXT_CHARS)}\n\n[...truncated for speed...]`;
  }

  return {
    name: file.name,
    mimeType: file.type || 'text/plain',
    sizeBytes: file.size,
    textContent,
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Strip Markdown syntax cleanly so Read Aloud sounds completely natural */
export function markdownToSpeechText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/^-{3,}\s*$/gm, ' ')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/[*_~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
