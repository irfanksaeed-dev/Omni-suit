import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, Monitor, Copy, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';
import { copyTextToClipboard } from '../utils/links';

interface PWAInstallButtonProps {
  language?: Language;
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}

const LABELS: Record<
  Language,
  {
    installApp: string;
    installShort: string;
    installIos: string;
    iosTitle: string;
    iosStep1: string;
    iosStep2: string;
    guideTitle: string;
    iframeNotice: string;
    androidStep: string;
    desktopStep: string;
    copyLink: string;
    copied: string;
    close: string;
  }
> = {
  en: {
    installApp: 'Install App',
    installShort: 'Install',
    installIos: 'Install on iOS',
    iosTitle: 'Install Bizirfan on iPhone / iPad',
    iosStep1: 'Tap the Share button in the Safari toolbar.',
    iosStep2: 'Scroll down and tap Add to Home Screen.',
    guideTitle: 'Install Bizirfan App (Mobile & PC)',
    iframeNotice: 'You are viewing inside an embedded frame. Open the direct app URL in a standalone Chrome tab to install.',
    androidStep: 'On Android Chrome: Tap the top-right menu (⋮) → "Add to Home screen" → choose "Install" (not Create shortcut).',
    desktopStep: 'On Desktop Chrome/Edge: Click the Install icon in the right side of the address bar, or open Menu → "Install Bizirfan".',
    copyLink: 'Copy App Link',
    copied: 'Link Copied',
    close: 'Close',
  },
  ur: {
    installApp: 'ایپ انسٹال کریں',
    installShort: 'انسٹال',
    installIos: 'iOS پر انسٹال کریں',
    iosTitle: 'iPhone / iPad پر ایپ انسٹال کریں',
    iosStep1: 'Safari ٹول بار میں Share بٹن پر ٹیپ کریں۔',
    iosStep2: 'نیچے اسکرول کر کے Add to Home Screen پر ٹیپ کریں۔',
    guideTitle: 'Bizirfan ایپ انسٹال کریں (موبائل اور کمپیوٹر)',
    iframeNotice: 'یہ لنک ابھی preview frame کے اندر کھلا ہے۔ انسٹال کرنے کے لیے نیچے سے لنک کاپی کر کے Chrome کے نئے ٹیب میں براہِ راست کھولیں۔',
    androidStep: 'موبائل Chrome پر: اوپر دائیں مینو (⋮) → "Add to Home screen" → پھر "Install" پر ٹیپ کریں۔',
    desktopStep: 'کمپیوٹر Chrome/Edge پر: Address bar کے دائیں طرف Install آئیکن پر کلک کریں۔',
    copyLink: 'ایپ لنک کاپی کریں',
    copied: 'لنک کاپی ہو گیا',
    close: 'بند کریں',
  },
  ar: {
    installApp: 'تثبيت التطبيق',
    installShort: 'تثبيت',
    installIos: 'تثبيت على iOS',
    iosTitle: 'تثبيت Bizirfan على iPhone / iPad',
    iosStep1: 'اضغط على زر المشاركة في شريط Safari.',
    iosStep2: 'مرّر للأسفل واختر إضافة إلى الشاشة الرئيسية.',
    guideTitle: 'تثبيت تطبيق Bizirfan (الهاتف والكمبيوتر)',
    iframeNotice: 'أنت تشاهد التطبيق داخل إطار معاينة. افتح رابط التطبيق مباشرة في علامة تبويب Chrome مستقلة للتثبيت.',
    androidStep: 'على Android Chrome: اضغط قائمة (⋮) ← "الإضافة إلى الشاشة الرئيسية" ← "تثبيت".',
    desktopStep: 'على الكمبيوتر Chrome/Edge: اضغط أيقونة التثبيت في شريط العنوان.',
    copyLink: 'نسخ رابط التطبيق',
    copied: 'تم نسخ الرابط',
    close: 'إغلاق',
  },
  hi: {
    installApp: 'ऐप इंस्टॉल करें',
    installShort: 'इंस्टॉल',
    installIos: 'iOS पर इंस्टॉल करें',
    iosTitle: 'iPhone / iPad पर ऐप इंस्टॉल करें',
    iosStep1: 'Safari टूलबार में Share बटन दबाएं।',
    iosStep2: 'नीचे स्क्रॉल करें और Add to Home Screen चुनें।',
    guideTitle: 'Bizirfan ऐप इंस्टॉल करें (मोबाइल और कंप्यूटर)',
    iframeNotice: 'आप अभी प्रीव्यू फ्रेम के अंदर देख रहे हैं। इंस्टॉल करने के लिए ऐप लिंक को अलग Chrome टैब में सीधे खोलें।',
    androidStep: 'Android Chrome पर: ऊपर दाएं मेनू (⋮) → "Add to Home screen" → "Install" चुनें।',
    desktopStep: 'कंप्यूटर Chrome/Edge पर: एड्रेस बार के दाईं ओर Install आइकन पर क्लिक करें।',
    copyLink: 'ऐप लिंक कॉपी करें',
    copied: 'लिंक कॉपी हो गया',
    close: 'बंद करें',
  },
  bn: {
    installApp: 'অ্যাপ ইনস্টল করুন',
    installShort: 'ইনস্টল',
    installIos: 'iOS-এ ইনস্টল করুন',
    iosTitle: 'iPhone / iPad-এ অ্যাপ ইনস্টল করুন',
    iosStep1: 'Safari টুলবারে Share বোতামে ট্যাপ করুন।',
    iosStep2: 'নিচে স্ক্রল করে Add to Home Screen-এ ট্যাপ করুন।',
    guideTitle: 'Bizirfan অ্যাপ ইনস্টল করুন (মোবাইল ও কম্পিউটার)',
    iframeNotice: 'আপনি এখন প্রিভিউ ফ্রেমের ভেতর দেখছেন। ইনস্টল করতে অ্যাপ লিংকটি সরাসরি আলাদা Chrome ট্যাবে খুলুন।',
    androidStep: 'Android Chrome-এ: ডানদিকের মেনু (⋮) → "Add to Home screen" → "Install" নির্বাচন করুন।',
    desktopStep: 'কম্পিউটার Chrome/Edge-এ: অ্যাড্রেস বারের ডানদিকে Install আইকনে ক্লিক করুন।',
    copyLink: 'অ্যাপ লিংক কপি করুন',
    copied: 'লিংক কপি হয়েছে',
    close: 'বন্ধ করুন',
  },
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  language = 'en',
  compact = false,
  fullWidth = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const L = LABELS[language] || LABELS.en;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    setShowManualGuide(true);
  };

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    const ok = await copyTextToClipboard(window.location.origin);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold shadow-md shadow-indigo-950/40 border border-indigo-400/30 transition cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        } ${fullWidth ? 'w-full' : ''} ${className}`}
        title={isIOS ? L.installIos : L.installApp}
      >
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="whitespace-nowrap">
          {compact ? L.installShort : isIOS ? L.installIos : L.installApp}
        </span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-indigo-500/30 p-6 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>{L.iosTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-300 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
              <p className="flex items-start gap-2.5">
                <Share className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>1. {L.iosStep1}</span>
              </p>
              <p className="flex items-start gap-2.5">
                <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>2. {L.iosStep2}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 py-2.5 text-xs font-bold text-white transition cursor-pointer"
            >
              {L.close}
            </button>
          </div>
        </div>
      )}

      {showManualGuide && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowManualGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-indigo-500/30 p-6 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>{L.guideTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-xl bg-amber-950/50 border border-amber-500/30 p-3 text-xs text-amber-200 leading-relaxed">
                {L.iframeNotice}
              </div>
            )}

            <div className="space-y-3 text-xs text-slate-300 bg-slate-950/70 p-4 rounded-xl border border-slate-800 leading-relaxed">
              <p className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{L.androidStep}</span>
              </p>
              <p className="flex items-start gap-2.5">
                <Monitor className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>{L.desktopStep}</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2.5 px-3 text-xs font-bold text-slate-200 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-indigo-400" />}
                <span>{copied ? L.copied : L.copyLink}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 py-2.5 px-3 text-xs font-bold text-white transition cursor-pointer"
              >
                {L.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
