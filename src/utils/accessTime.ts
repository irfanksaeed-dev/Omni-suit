import { Customer, Language, UserTenant } from '../types';

export interface AccessTimeSummary {
  status: 'permanent' | 'limited' | 'expired';
  tone: 'emerald' | 'amber' | 'rose' | 'indigo';
  badgeLabel: string;
  remainingText: string;
  compactText: string;
  validUntilText: string;
  dailyHoursText: string | null;
  hasSpecificExpiry: boolean;
}

function formatExpiryTarget(rawExpiry: string, expMs: number): string {
  if (rawExpiry.includes('T')) {
    try {
      return new Date(expMs).toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return rawExpiry.replace('T', ' ').slice(0, 16);
    }
  }
  return rawExpiry;
}

const ACCESS_LABELS: Record<Language, {
  superAdminBadge: string;
  unlimitedAccess: string;
  unlimitedCompact: string;
  noExpiry: string;
  expiredBadge: string;
  expiredWord: string;
  expiredCompact: string;
  permanentBadge: string;
  permanentRemaining: string;
  permanentCompact: string;
  lifetime: string;
  limitedBadge: string;
  validUntil: string;
  guestPassBadge: string;
  portalPermanentBadge: string;
  portalPermanentRemaining: string;
  portalLimitedBadge: string;
  leftWord: string;
  daysWord: string;
}> = {
  en: {
    superAdminBadge: 'Super Admin • Lifetime',
    unlimitedAccess: 'Unlimited / Permanent Access',
    unlimitedCompact: '♾️ Unlimited',
    noExpiry: 'No Expiry',
    expiredBadge: 'Access Expired',
    expiredWord: 'Expired',
    expiredCompact: '❌ Expired',
    permanentBadge: 'Permanent Access',
    permanentRemaining: 'Permanent / Lifetime (No Expiry)',
    permanentCompact: '♾️ Permanent',
    lifetime: 'Lifetime',
    limitedBadge: 'Allotted Access Time',
    validUntil: 'Valid until',
    guestPassBadge: '24-Hour Visit Pass',
    portalPermanentBadge: 'Permanent Portal Access',
    portalPermanentRemaining: 'Permanent / Lifetime Access',
    portalLimitedBadge: 'Allotted Portal Time',
    leftWord: 'left',
    daysWord: 'Days',
  },
  ur: {
    superAdminBadge: 'سپر ایڈمن • لائف ٹائم',
    unlimitedAccess: 'لامحدود / مستقل رسائی',
    unlimitedCompact: '♾️ لامحدود',
    noExpiry: 'کوئی میعاد نہیں',
    expiredBadge: 'مدت ختم',
    expiredWord: 'ختم شدہ',
    expiredCompact: '❌ ختم شدہ',
    permanentBadge: 'مستقل رسائی',
    permanentRemaining: 'مستقل / ہمیشہ کے لیے',
    permanentCompact: '♾️ مستقل',
    lifetime: 'ہمیشہ کے لیے',
    limitedBadge: 'مقررہ وقت / لائسنس',
    validUntil: 'میعاد',
    guestPassBadge: '24 گھنٹے وزٹ پاس',
    portalPermanentBadge: 'مستقل پورٹل رسائی',
    portalPermanentRemaining: 'مستقل / ہمیشہ کے لیے',
    portalLimitedBadge: 'مقررہ پورٹل وقت',
    leftWord: 'باقی',
    daysWord: 'دن',
  },
  ar: {
    superAdminBadge: 'المشرف العام • مدى الحياة',
    unlimitedAccess: 'وصول دائم / غير محدود',
    unlimitedCompact: '♾️ غير محدود',
    noExpiry: 'بلا انتهاء',
    expiredBadge: 'انتهت الصلاحية',
    expiredWord: 'منتهي',
    expiredCompact: '❌ منتهي',
    permanentBadge: 'وصول دائم',
    permanentRemaining: 'دائم / مدى الحياة',
    permanentCompact: '♾️ دائم',
    lifetime: 'مدى الحياة',
    limitedBadge: 'الوقت المحدد',
    validUntil: 'صالح حتى',
    guestPassBadge: 'تصريح زيارة 24 ساعة',
    portalPermanentBadge: 'وصول دائم للبوابة',
    portalPermanentRemaining: 'وصول دائم / مدى الحياة',
    portalLimitedBadge: 'وقت البوابة المحدد',
    leftWord: 'متبقي',
    daysWord: 'أيام',
  },
  bn: {
    superAdminBadge: 'সুপার অ্যাডমিন • আজীবন',
    unlimitedAccess: 'সীমাহীন / স্থায়ী অ্যাক্সেস',
    unlimitedCompact: '♾️ সীমাহীন',
    noExpiry: 'মেয়াদহীন',
    expiredBadge: 'মেয়াদ শেষ',
    expiredWord: 'মেয়াদোত্তীর্ণ',
    expiredCompact: '❌ মেয়াদ শেষ',
    permanentBadge: 'স্থায়ী অ্যাক্সেস',
    permanentRemaining: 'স্থায়ী / আজীবন মেয়াদ',
    permanentCompact: '♾️ স্থায়ী',
    lifetime: 'আজীবন',
    limitedBadge: 'নির্ধারিত সময়',
    validUntil: 'মেয়াদ',
    guestPassBadge: '২৪ ঘণ্টার ভিজিট পাস',
    portalPermanentBadge: 'স্থায়ী পোর্টাল অ্যাক্সেস',
    portalPermanentRemaining: 'স্থায়ী / আজীবন অ্যাক্সেস',
    portalLimitedBadge: 'নির্ধারিত পোর্টাল সময়',
    leftWord: 'বাকি',
    daysWord: 'দিন',
  },
  hi: {
    superAdminBadge: 'सुपर एडमिन • आजीवन',
    unlimitedAccess: 'असीमित / स्थायी एक्सेस',
    unlimitedCompact: '♾️ असीमित',
    noExpiry: 'कोई समाप्ति नहीं',
    expiredBadge: 'अवधि समाप्त',
    expiredWord: 'समाप्त',
    expiredCompact: '❌ समाप्त',
    permanentBadge: 'स्थायी एक्सेस',
    permanentRemaining: 'स्थायी / आजीवन',
    permanentCompact: '♾️ स्थायी',
    lifetime: 'आजीवन',
    limitedBadge: 'निर्धारित समय',
    validUntil: 'वैध तिथि',
    guestPassBadge: '24 घंटे का विजिट पास',
    portalPermanentBadge: 'स्थायी पोर्टल एक्सेस',
    portalPermanentRemaining: 'स्थायी / आजीवन एक्सेस',
    portalLimitedBadge: 'निर्धारित पोर्टल समय',
    leftWord: 'शेष',
    daysWord: 'दिन',
  },
};

function computeCountdown(diffMs: number, lang: Language): { remainingText: string; compactText: string; days: number; hours: number } {
  const L = ACCESS_LABELS[lang] || ACCESS_LABELS.en;
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days === 0) {
    return {
      days,
      hours,
      remainingText: `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s ${L.leftWord}`,
      compactText: `${hours}h ${String(minutes).padStart(2, '0')}m`,
    };
  }
  if (days < 7) {
    return {
      days,
      hours,
      remainingText: `${days}d ${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s ${L.leftWord}`,
      compactText: `${days}d ${hours}h`,
    };
  }
  return {
    days,
    hours,
    remainingText: `${days} ${L.daysWord}, ${hours}h ${String(minutes).padStart(2, '0')}m ${L.leftWord}`,
    compactText: `${days}d ${hours}h`,
  };
}

export function getTenantAccessTimeSummary(
  tenant: UserTenant,
  nowMs: number = Date.now(),
  lang: Language = 'en'
): AccessTimeSummary {
  const L = ACCESS_LABELS[lang] || ACCESS_LABELS.en;
  const dailyHoursText =
    tenant.allowedHoursStart && tenant.allowedHoursEnd
      ? `${tenant.allowedHoursStart} - ${tenant.allowedHoursEnd}`
      : null;

  if (tenant.role === 'admin' || tenant.email.toLowerCase() === 'irfanksaeed@gmail.com') {
    return {
      status: 'permanent',
      tone: 'indigo',
      badgeLabel: L.superAdminBadge,
      remainingText: L.unlimitedAccess,
      compactText: L.unlimitedCompact,
      validUntilText: L.noExpiry,
      dailyHoursText,
      hasSpecificExpiry: false,
    };
  }

  const rawExpiry = tenant.isGuestPass
    ? tenant.guestExpiresAt || tenant.subscriptionExpiry
    : tenant.subscriptionExpiry;

  if (!rawExpiry) {
    if (tenant.subscriptionStatus === 'expired') {
      return {
        status: 'expired',
        tone: 'rose',
        badgeLabel: L.expiredBadge,
        remainingText: '0h 00m 00s',
        compactText: L.expiredCompact,
        validUntilText: L.expiredWord,
        dailyHoursText,
        hasSpecificExpiry: true,
      };
    }

    return {
      status: 'permanent',
      tone: 'emerald',
      badgeLabel: L.permanentBadge,
      remainingText: L.permanentRemaining,
      compactText: L.permanentCompact,
      validUntilText: L.lifetime,
      dailyHoursText,
      hasSpecificExpiry: false,
    };
  }

  const expMs = rawExpiry.includes('T')
    ? new Date(rawExpiry).getTime()
    : new Date(rawExpiry + 'T23:59:59').getTime();

  if (Number.isNaN(expMs)) {
    return {
      status: 'limited',
      tone: 'emerald',
      badgeLabel: L.limitedBadge,
      remainingText: `${L.validUntil}: ${rawExpiry}`,
      compactText: rawExpiry,
      validUntilText: rawExpiry,
      dailyHoursText,
      hasSpecificExpiry: true,
    };
  }

  const validUntilText = formatExpiryTarget(rawExpiry, expMs);
  const diffMs = expMs - nowMs;

  if (diffMs <= 0 || tenant.subscriptionStatus === 'expired') {
    return {
      status: 'expired',
      tone: 'rose',
      badgeLabel: L.expiredBadge,
      remainingText: `0h 00m 00s (${L.expiredWord})`,
      compactText: L.expiredCompact,
      validUntilText,
      dailyHoursText,
      hasSpecificExpiry: true,
    };
  }

  const { remainingText, compactText, days, hours } = computeCountdown(diffMs, lang);
  const tone: 'emerald' | 'amber' | 'rose' =
    days === 0 && hours < 3 ? 'rose' : days < 7 ? 'amber' : 'emerald';

  return {
    status: 'limited',
    tone,
    badgeLabel: tenant.isGuestPass ? L.guestPassBadge : L.limitedBadge,
    remainingText,
    compactText: `⏱️ ${compactText}`,
    validUntilText,
    dailyHoursText,
    hasSpecificExpiry: true,
  };
}

export function getCustomerAccessTimeSummary(
  customer: Customer,
  nowMs: number = Date.now(),
  lang: Language = 'en'
): AccessTimeSummary {
  const L = ACCESS_LABELS[lang] || ACCESS_LABELS.en;
  if (!customer.accessExpiresAt) {
    return {
      status: 'permanent',
      tone: 'emerald',
      badgeLabel: L.portalPermanentBadge,
      remainingText: L.portalPermanentRemaining,
      compactText: L.permanentCompact,
      validUntilText: L.lifetime,
      dailyHoursText: null,
      hasSpecificExpiry: false,
    };
  }

  const rawExpiry = customer.accessExpiresAt;
  const expMs = rawExpiry.includes('T')
    ? new Date(rawExpiry).getTime()
    : new Date(rawExpiry + 'T23:59:59').getTime();

  if (Number.isNaN(expMs)) {
    return {
      status: 'limited',
      tone: 'emerald',
      badgeLabel: L.portalLimitedBadge,
      remainingText: `${L.validUntil}: ${rawExpiry}`,
      compactText: rawExpiry,
      validUntilText: rawExpiry,
      dailyHoursText: null,
      hasSpecificExpiry: true,
    };
  }

  const validUntilText = formatExpiryTarget(rawExpiry, expMs);
  const diffMs = expMs - nowMs;

  if (diffMs <= 0) {
    return {
      status: 'expired',
      tone: 'rose',
      badgeLabel: L.expiredBadge,
      remainingText: L.expiredWord,
      compactText: L.expiredCompact,
      validUntilText,
      dailyHoursText: null,
      hasSpecificExpiry: true,
    };
  }

  const { remainingText, compactText, days, hours } = computeCountdown(diffMs, lang);
  const tone: 'emerald' | 'amber' | 'rose' =
    days === 0 && hours < 3 ? 'rose' : days < 7 ? 'amber' : 'emerald';

  return {
    status: 'limited',
    tone,
    badgeLabel: L.portalLimitedBadge,
    remainingText,
    compactText: `⏱️ ${compactText}`,
    validUntilText,
    dailyHoursText: null,
    hasSpecificExpiry: true,
  };
}
