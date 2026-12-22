import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { UiLanguage } from '../types/chat';

interface OfflineIndicatorProps {
  uiLang?: UiLanguage;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  uiLang = 'en',
}) => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  const label =
    uiLang === 'ur'
      ? 'آف لائن موڈ — حساب، یاد دہانی اور پچھلی چیٹس کام کر رہی ہیں'
      : uiLang === 'ps'
      ? 'آفلاین حالت — حساب، یادونې او زاړه چیټونه کار کوي'
      : 'Offline — math, reminders & saved chats available';

  return (
    <div
      role="status"
      aria-live="polite"
      dir={uiLang === 'en' ? 'ltr' : 'rtl'}
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full bg-amber-600 text-white text-xs font-medium shadow-lg inline-flex items-center gap-2 whitespace-nowrap max-w-[92vw] truncate no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </div>
  );
};
