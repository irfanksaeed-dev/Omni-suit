import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Language } from '../types';

interface OfflineIndicatorProps {
  language?: Language;
}

const OFFLINE_LABELS: Record<Language, string> = {
  en: 'Offline Mode — Cached local data is active.',
  ur: 'آف لائن موڈ — محفوظ شدہ مقامی ڈیٹا کام کر رہا ہے۔',
  ar: 'وضع عدم الاتصال — يتم استخدام البيانات المحفوظة محليًا.',
  hi: 'ऑफलाइन मोड — सहेजा गया स्थानीय डेटा सक्रिय है।',
  bn: 'অফলাইন মোড — সংরক্ষিত লোকাল ডেটা সক্রিয় আছে।',
};

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ language = 'en' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-[160] flex items-center gap-2 rounded-xl bg-amber-600/95 backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-xs font-bold text-white shadow-2xl print:hidden">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse shrink-0" />
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{OFFLINE_LABELS[language] || OFFLINE_LABELS.en}</span>
    </div>
  );
};
