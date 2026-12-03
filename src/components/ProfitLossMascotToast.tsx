import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowUpRight } from 'lucide-react';
import { DashboardStats, Language, UserTenant } from '../types';
import { currencySymbols } from '../translations';

const MASCOT_TEXT: Record<Language, {
  lossBadge: string;
  profitBadge: string;
  breakEvenBadge: string;
  inLoss: string;
  inProfit: string;
  atBreakEven: string;
  details: string;
  tapTitle: string;
}> = {
  en: {
    lossBadge: '⚠ LOSS ALERT',
    profitBadge: '★ IN PROFIT',
    breakEvenBadge: '⚖ BREAK-EVEN',
    inLoss: 'You are in LOSS',
    inProfit: 'You are in PROFIT!',
    atBreakEven: 'You are at Break-Even',
    details: 'Details',
    tapTitle: 'Tap to view Profit & Loss Advice',
  },
  ur: {
    lossBadge: '⚠ نقصان الرٹ',
    profitBadge: '★ منافع میں',
    breakEvenBadge: '⚖ برابر',
    inLoss: 'آپ نقصان میں ہیں',
    inProfit: 'آپ منافع میں ہیں!',
    atBreakEven: 'آپ کا حساب برابر ہے',
    details: 'تفصیلات',
    tapTitle: 'نفع و نقصان کی تفصیل دیکھیں',
  },
  ar: {
    lossBadge: '⚠ تنبيه خسارة',
    profitBadge: '★ في ربح',
    breakEvenBadge: '⚖ نقطة التعادل',
    inLoss: 'أنت في خسارة',
    inProfit: 'أنت في ربح!',
    atBreakEven: 'أنت عند نقطة التعادل',
    details: 'التفاصيل',
    tapTitle: 'اضغط لعرض تقرير الأرباح والخسائر',
  },
  bn: {
    lossBadge: '⚠ ক্ষতির সতর্কতা',
    profitBadge: '★ লাভে আছেন',
    breakEvenBadge: '⚖ সমতা',
    inLoss: 'আপনি ক্ষতিতে আছেন',
    inProfit: 'আপনি লাভে আছেন!',
    atBreakEven: 'আয়-ব্যয় সমান',
    details: 'বিস্তারিত',
    tapTitle: 'লাভ ও ক্ষতির পরামর্শ দেখুন',
  },
  hi: {
    lossBadge: '⚠ नुकसान अलर्ट',
    profitBadge: '★ मुनाफे में',
    breakEvenBadge: '⚖ बराबरी',
    inLoss: 'आप नुकसान में हैं',
    inProfit: 'आप मुनाफे में हैं!',
    atBreakEven: 'आप बराबरी पर हैं',
    details: 'विवरण',
    tapTitle: 'लाभ-हानि विवरण देखें',
  },
};

interface ProfitLossMascotToastProps {
  user: UserTenant;
  stats: DashboardStats;
  isVisible: boolean;
  durationMs?: number;
  language?: Language;
  onDismiss: () => void;
  onOpenAdvisor: () => void;
}

export default function ProfitLossMascotToast({
  user,
  stats,
  isVisible,
  durationMs = 6500,
  language,
  onDismiss,
  onOpenAdvisor,
}: ProfitLossMascotToastProps) {
  const activeLang = language || user.language || 'en';
  const mt = MASCOT_TEXT[activeLang] || MASCOT_TEXT.en;
  const isRtl = activeLang === 'ur' || activeLang === 'ar';
  const [isPaused, setIsPaused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const remainingMsRef = useRef(durationMs);
  const runStartRef = useRef<number | null>(null);

  const netProfit = Number(stats.profit) || 0;
  const isProfit = netProfit > 0.01;
  const isLoss = netProfit < -0.01;
  const symbol = currencySymbols[user.currency] || '$';

  const formattedAmount = `${isLoss ? '-' : isProfit ? '+' : ''}${symbol} ${Math.abs(
    netProfit
  ).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  // Reset remaining duration & pause state whenever the mascot becomes visible
  useEffect(() => {
    if (isVisible) {
      remainingMsRef.current = durationMs;
      setIsPaused(false);
    } else {
      runStartRef.current = null;
      setIsPaused(false);
    }
  }, [isVisible, durationMs]);

  // Countdown that never resets on parent re-renders and respects remaining time across mouse pauses
  useEffect(() => {
    if (!isVisible || isPaused) {
      if (runStartRef.current !== null) {
        const elapsed = Date.now() - runStartRef.current;
        remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
        runStartRef.current = null;
      }
      return;
    }

    const waitMs = Math.max(50, remainingMsRef.current);
    runStartRef.current = Date.now();

    const timer = window.setTimeout(() => {
      runStartRef.current = null;
      remainingMsRef.current = 0;
      onDismissRef.current();
    }, waitMs);

    return () => {
      window.clearTimeout(timer);
      if (runStartRef.current !== null) {
        const elapsed = Date.now() - runStartRef.current;
        remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
        runStartRef.current = null;
      }
    };
  }, [isVisible, isPaused]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="pl-mascot-toast"
          initial={{ opacity: 0, y: 40, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.85, transition: { duration: 0.25, ease: 'easeIn' } }}
          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setIsPaused(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setIsPaused(false);
          }}
          dir="ltr"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 sm:left-6 sm:translate-x-0 z-[72] w-[calc(100vw-24px)] max-w-[350px] select-none pointer-events-auto"
        >
          <div className="relative flex items-end gap-2">
            {/* Cute Animated Cartoon Character Holding Banner */}
            <motion.div
              animate={{
                y: [0, -5, 0],
                rotate: isProfit ? [-2, 3, -2] : isLoss ? [-3, 2, -3] : [0, 1.5, 0],
              }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              onClick={() => {
                onDismiss();
                onOpenAdvisor();
              }}
              className="shrink-0 cursor-pointer drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)]"
              title={mt.tapTitle}
            >
              <svg
                width="82"
                height="94"
                viewBox="0 0 82 94"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                {/* Soft shadow under character */}
                <ellipse cx="41" cy="89" rx="22" ry="4" fill="rgba(0,0,0,0.35)" />

                {/* Banner Pole Held in Right Hand */}
                <rect
                  x="67"
                  y="14"
                  width="4.5"
                  height="64"
                  rx="2.25"
                  fill="#F59E0B"
                  stroke="#78350F"
                  strokeWidth="1.2"
                />
                <circle cx="69.25" cy="13" r="4" fill="#FDE047" stroke="#92400E" strokeWidth="1.2" />

                {/* Little Feet */}
                <ellipse cx="31" cy="83" rx="7.5" ry="4.5" fill="#1E293B" stroke="#0F172A" strokeWidth="1.5" />
                <ellipse cx="50" cy="83" rx="7.5" ry="4.5" fill="#1E293B" stroke="#0F172A" strokeWidth="1.5" />

                {/* Cartoon Body / Little Suit */}
                <rect
                  x="21"
                  y="48"
                  width="39"
                  height="34"
                  rx="16"
                  fill={isLoss ? '#E11D48' : isProfit ? '#059669' : '#4F46E5'}
                  stroke="#0F172A"
                  strokeWidth="2"
                />
                {/* White Shirt Collar & Tie */}
                <path d="M34 49L40.5 58L47 49H34Z" fill="#F8FAFC" />
                <path
                  d="M40.5 54L38 67L40.5 71L43 67L40.5 54Z"
                  fill={isLoss ? '#FB7185' : isProfit ? '#FBBF24' : '#818CF8'}
                />

                {/* Left Arm Waving */}
                <motion.g
                  animate={{ rotate: isProfit ? [-10, 16, -10] : [-4, 8, -4] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ originX: '22px', originY: '56px' }}
                >
                  <path
                    d="M22 56C14 51 10 43 13 37"
                    stroke={isLoss ? '#E11D48' : isProfit ? '#059669' : '#4F46E5'}
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <circle cx="13" cy="36" r="5" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.5" />
                </motion.g>

                {/* Right Arm Holding Banner Pole */}
                <path
                  d="M58 56C63 54 67 51 69 48"
                  stroke={isLoss ? '#E11D48' : isProfit ? '#059669' : '#4F46E5'}
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <circle cx="69" cy="48" r="5" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.5" />

                {/* Cartoon Head */}
                <circle
                  cx="40.5"
                  cy="31"
                  r="20.5"
                  fill="#FEF3C7"
                  stroke="#0F172A"
                  strokeWidth="2"
                />

                {/* Hair Tuft / Cap */}
                <path
                  d="M24 22C27 12 37 8 47 11C53 13 57 18 58 23C50 18 33 17 24 22Z"
                  fill="#1E293B"
                  stroke="#0F172A"
                  strokeWidth="1.5"
                />

                {/* Cute Blush Cheeks */}
                <circle cx="28" cy="35" r="3.2" fill="#FDA4AF" opacity="0.65" />
                <circle cx="53" cy="35" r="3.2" fill="#FDA4AF" opacity="0.65" />

                {/* Eyes */}
                <circle cx="33" cy="30" r="3.6" fill="#0F172A" />
                <circle cx="48" cy="30" r="3.6" fill="#0F172A" />
                <circle cx="34.2" cy="28.7" r="1.3" fill="#FFFFFF" />
                <circle cx="49.2" cy="28.7" r="1.3" fill="#FFFFFF" />

                {/* Eyebrows & Mouth Expression */}
                {isLoss ? (
                  <>
                    {/* Worried eyebrows */}
                    <path d="M28 25L36 22.5" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                    <path d="M53 25L45 22.5" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                    {/* Concerned mouth */}
                    <path
                      d="M35 41C37.5 38 43.5 38 46 41"
                      stroke="#0F172A"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    {/* Cute sweat drop */}
                    <path
                      d="M57 24C59.5 27.5 59.5 30 57 31C54.5 30 54.5 27.5 57 24Z"
                      fill="#38BDF8"
                      stroke="#0284C7"
                      strokeWidth="1"
                    />
                  </>
                ) : isProfit ? (
                  <>
                    {/* Happy eyebrows */}
                    <path d="M28 23.5C30.5 21.5 34.5 21.5 36.5 23.5" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                    <path d="M44.5 23.5C46.5 21.5 50.5 21.5 53 23.5" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                    {/* Big cheerful smile */}
                    <path
                      d="M33.5 38.5C36.5 43.5 44.5 43.5 47.5 38.5"
                      stroke="#0F172A"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    {/* Sparkles */}
                    <path d="M12 16L14 11L16 16L21 18L16 20L14 25L12 20L7 18L12 16Z" fill="#FDE047" />
                  </>
                ) : (
                  <>
                    <path d="M35 39.5H46" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </motion.div>

            {/* Small Banner Held by the Cartoon Character */}
            <div
              onClick={() => {
                onDismiss();
                onOpenAdvisor();
              }}
              className={`flex-1 mb-3 rounded-2xl border-2 shadow-2xl overflow-hidden cursor-pointer transition-transform hover:scale-[1.02] relative ${
                isLoss
                  ? 'bg-gradient-to-br from-rose-950 via-slate-900 to-rose-950/90 border-rose-400/70'
                  : isProfit
                  ? 'bg-gradient-to-br from-emerald-950 via-slate-900 to-emerald-950/90 border-emerald-400/70'
                  : 'bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-950/90 border-indigo-400/70'
              }`}
            >
              {/* Banner Top Ribbon */}
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`px-3 py-1.5 flex items-center justify-between gap-2 ${
                  isLoss
                    ? 'bg-rose-500 text-white'
                    : isProfit
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-indigo-500 text-white'
                }`}
              >
                <span className="text-[10px] font-black uppercase tracking-widest">
                  {isLoss ? mt.lossBadge : isProfit ? mt.profitBadge : mt.breakEvenBadge}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                  }}
                  aria-label="Close banner"
                  className={`p-0.5 rounded-full transition cursor-pointer ${
                    isProfit
                      ? 'hover:bg-slate-950/15 text-slate-950'
                      : 'hover:bg-white/20 text-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Banner Body Text */}
              <div className="px-3.5 py-2.5 space-y-1" dir={isRtl ? 'rtl' : 'ltr'}>
                <p className="text-xs font-black text-white leading-snug">
                  {isLoss
                    ? mt.inLoss
                    : isProfit
                    ? mt.inProfit
                    : mt.atBreakEven}
                </p>
                <div className="flex items-center justify-between gap-2" dir="ltr">
                  <span
                    className={`text-sm font-black font-mono ${
                      isLoss
                        ? 'text-rose-300'
                        : isProfit
                        ? 'text-emerald-300'
                        : 'text-indigo-200'
                    }`}
                  >
                    {formattedAmount}
                  </span>
                  <span className="text-[10px] font-bold text-slate-300 flex items-center gap-0.5 shrink-0">
                    {mt.details} <ArrowUpRight className="w-3 h-3" />
                  </span>
                </div>
              </div>

              {/* Auto-hide countdown bar */}
              {!isPaused && (
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: durationMs / 1000, ease: 'linear' }}
                  style={{ originX: 0 }}
                  className={`h-1 w-full ${
                    isLoss
                      ? 'bg-rose-400'
                      : isProfit
                      ? 'bg-emerald-400'
                      : 'bg-indigo-400'
                  }`}
                />
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
