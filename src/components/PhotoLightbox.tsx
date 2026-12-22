import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { MessageImage } from '../types/chat';

interface PhotoLightboxProps {
  photo: MessageImage | null;
  onClose: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  photo,
  onClose,
}) => {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo, onClose]);

  const safeUrl =
    photo?.previewUrl &&
    (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(photo.previewUrl.trim()) ||
      /^(?:blob:|https?:\/\/)/i.test(photo.previewUrl.trim()))
      ? photo.previewUrl.trim()
      : null;

  if (!photo || !safeUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing photo ${photo.name}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo viewer"
        className="absolute top-4 right-4 z-10 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        onClick={(e) => {
          e.stopPropagation();
          setZoomed((z) => !z);
        }}
        className="max-w-full max-h-full overflow-auto flex flex-col items-center gap-3 cursor-zoom-in"
      >
        <img
          src={safeUrl}
          alt={photo.name}
          referrerPolicy="no-referrer"
          className={`rounded-lg object-contain transition-transform duration-200 ${
            zoomed
              ? 'max-w-none max-h-none scale-150 origin-center cursor-zoom-out'
              : 'max-w-[92vw] max-h-[82vh]'
          }`}
        />
        <span className="text-xs text-slate-300 font-mono-tabular">
          {photo.name} · Click photo to {zoomed ? 'fit' : 'zoom'}
        </span>
      </div>
    </div>
  );
};
