import { MessageImage } from '../types/chat';

export const ACCEPTED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_PHOTOS_PER_MESSAGE = 4;
export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_DIMENSION = 1440;
const JPEG_QUALITY = 0.84;

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

/**
 * Compresses & resizes large phone photos client-side before base64 upload
 * so multi-photo requests upload fast and stay well under payload limits.
 */
export async function compressImageFile(file: File): Promise<MessageImage> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please attach PNG, JPEG, WebP, or GIF photos.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Each photo must be 12 MB or smaller.');
  }

  const rawDataUrl = await fileToDataUrl(file);

  // Preserve animated GIFs and already-small images without re-encoding
  if (file.type === 'image/gif' || file.size <= 350 * 1024) {
    const comma = rawDataUrl.indexOf(',');
    return {
      mimeType: file.type,
      data: comma >= 0 ? rawDataUrl.slice(comma + 1) : '',
      previewUrl: rawDataUrl,
      name: file.name || 'photo',
      sizeBytes: file.size,
    };
  }

  try {
    const img = await loadHtmlImage(rawDataUrl);
    let { naturalWidth: w, naturalHeight: h } = img;
    if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
      const scale = MAX_DIMENSION / Math.max(w, h);
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);

    const outMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const compressedUrl = canvas.toDataURL(outMime, JPEG_QUALITY);
    const comma = compressedUrl.indexOf(',');
    const base64 = comma >= 0 ? compressedUrl.slice(comma + 1) : '';
    const estimatedBytes = Math.round((base64.length * 3) / 4);

    if (estimatedBytes < file.size) {
      return {
        mimeType: outMime,
        data: base64,
        previewUrl: compressedUrl,
        name: file.name || 'photo',
        sizeBytes: estimatedBytes,
      };
    }
  } catch {
    // Fall back to original bytes if canvas decode/encode fails
  }

  const comma = rawDataUrl.indexOf(',');
  return {
    mimeType: file.type,
    data: comma >= 0 ? rawDataUrl.slice(comma + 1) : '',
    previewUrl: rawDataUrl,
    name: file.name || 'photo',
    sizeBytes: file.size,
  };
}
