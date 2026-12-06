import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  initializeDatabase, 
  getActiveUser, 
  getDashboardStats, 
  setActiveUser, 
  getTenants, 
  customerLoginLookup, 
  logAccess,
  updateActiveSession,
  removeActiveSession,
  pullServerSync,
  mergeCloudStateIntoLocal,
  pushServerSync,
  getSupportChats,
  addChatMessage,
  markChatAsRead,
  getInvoices,
  resolveTenantByCode,
  provisionGuestPassTenant,
  isGuestPassExpired,
  getGuestPassRemainingHours,
  requestGuestUpgradeToPermanent,
  isTenantAccessExpired,
  isCustomerAccessExpired,
  getCustomersGlobal,
  updateTenantSettings,
  isSuperAdminEmail
} from './db';
import { UserTenant, Customer, DashboardStats, Language } from './types';
import { translations } from './translations';
import AuthScreen from './components/AuthScreen';
import CustomerPortal from './components/CustomerPortal';
import Dashboard from './components/Dashboard';
import SalesModule from './components/SalesModule';
import ExpensesModule from './components/ExpensesModule';
import CustomersModule from './components/CustomersModule';
import ProductsModule from './components/ProductsModule';
import InvoicesModule from './components/InvoicesModule';
import InventoryModule from './components/InventoryModule';
import ReportsModule from './components/ReportsModule';
import SettingsModule from './components/SettingsModule';
import AdminModule from './components/AdminModule';
import PurchasesModule from './components/PurchasesModule';
import AIAgentWidget from './components/AIAgentWidget';
import ProfitLossAdvisor, {
  isProfitLossAdvisorDisabled,
  setProfitLossAdvisorDisabled,
} from './components/ProfitLossAdvisor';
import ProfitLossMascotToast from './components/ProfitLossMascotToast';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { warmLogoCache } from './utils/pdfExport';
import { 
  LayoutDashboard, 
  Receipt, 
  CreditCard, 
  Users, 
  Package, 
  FileText, 
  Layers, 
  BarChart2, 
  Settings, 
  LogOut, 
  Menu, 
  X, 
  Building2,
  Globe,
  Shield,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  AlertTriangle,
  Clock,
  MessageCircle,
  ShieldAlert,
  RefreshCw,
  ShoppingCart,
  Mail,
  Home,
  Check,
  Download,
  ExternalLink,
  Share2,
  FileCheck2,
  Eye
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import FullScreenPdfPreview from './components/FullScreenPdfPreview';
import { getBaseAppUrl, copyTextToClipboard, openExternalLink, buildWhatsAppLink } from './utils/links';
import { PdfPreviewPayload, PdfReadyEventDetail, triggerBlobAnchorDownload, uploadTempPdf } from './utils/pdfExport';
import { useDraggablePosition } from './utils/useDraggablePosition';
import { getTenantAccessTimeSummary } from './utils/accessTime';
import { lockBackgroundScroll } from './utils/scrollLock';
import { usePullToRefresh } from './utils/usePullToRefresh';

function getApiUrl(path: string): string {
  let origin = '';
  try {
    if (typeof window !== 'undefined' && window.location) {
      origin = window.location.origin;
      if (origin === 'null' || !origin) {
        const url = new URL(window.location.href);
        if (url.origin && url.origin !== 'null') {
          origin = url.origin;
        }
      }
    }
  } catch (e) {
    // ignore
  }
  return (origin && origin !== 'null') ? `${origin}${path}` : path;
}

const VALID_LANGUAGES: Language[] = ['en', 'ar', 'ur', 'bn', 'hi'];

function normalizeLang(value: unknown): Language {
  return typeof value === 'string' && VALID_LANGUAGES.includes(value as Language)
    ? (value as Language)
    : 'en';
}

const APP_LANGUAGES: { id: Language; label: string; flag: string; nativeName: string }[] = [
  { id: 'en', label: 'English', flag: '🇬🇧', nativeName: 'English' },
  { id: 'ar', label: 'العربية', flag: '🇸🇦', nativeName: 'Arabic' },
  { id: 'ur', label: 'اردو', flag: '🇵🇰', nativeName: 'Urdu' },
  { id: 'bn', label: 'বাংলা', flag: '🇧🇩', nativeName: 'Bangla' },
  { id: 'hi', label: 'हिन्दी', flag: '🇮🇳', nativeName: 'Hindi' },
];

type AppTextPack = {
  accessTimeLabel: string;
  validUntilLabel: string;
  dailyWindowLabel: string;
  dailyHoursLabel: string;
  pendingUpgradeBadge: string;
  checkApprovalBtn: string;
  requestPermanentBtn: string;
  newWorkspaceBtn: string;
  newWorkspaceTitle: string;
  tenantLabel: string;
  extendTimeBtn: string;
  extendChatPrefill: (company: string, email: string) => string;
  activatePlBtn: string;
  lossAlertBtn: string;
  profitAlertBtn: string;
  activatePlTitle: string;
  viewPlTitle: string;
  syncBtn: string;
  syncTitle: string;
  pendingCountBadge: (count: number) => string;
  pendingApprovalsTitle: string;
  alertsStockBadge: (count: number) => string;
  healthyStockBadge: string;
  switchLanguageTitle: string;
  refreshAppTitle: string;
  refreshingText: string;
  refreshEntireApp: string;
  pullToRefresh: string;
  releaseToRefresh: string;
  refreshedText: string;
  moreLabel: string;
  welcomeAccessPrefix: (company: string) => string;
  workspaceLabel: string;
  dismissNotice: string;
  supportDeskTitle: string;
  supportDeskSubtitle: string;
  noMessagesTitle: string;
  noMessagesDesc: string;
  senderYou: string;
  senderAdmin: string;
  typeMessagePlaceholder: string;
  supportChatTooltip: string;
  upgradeNeedCompany: string;
  upgradeNeedEmail: string;
  upgradeSuccess: string;
  upgradeFailed: string;
  approvedToast: string;
  pendingToast: string;
  expiredStillToast: string;
};

const APP_UI_TEXT: Record<Language, AppTextPack> = {
  en: {
    accessTimeLabel: 'Access Time:',
    validUntilLabel: 'Valid until:',
    dailyWindowLabel: 'Daily Window:',
    dailyHoursLabel: 'Daily Hours:',
    pendingUpgradeBadge: 'Permanent Upgrade Request Pending Super Admin Approval',
    checkApprovalBtn: '🔄 Check Approval Status',
    requestPermanentBtn: 'Request Permanent Access',
    newWorkspaceBtn: '🚀 New Workspace',
    newWorkspaceTitle: 'Create a brand new empty workspace',
    tenantLabel: 'Tenant:',
    extendTimeBtn: 'Extend Time',
    extendChatPrefill: (company, email) => `Hello Admin, please extend access time for ${company} (${email}).`,
    activatePlBtn: '🔔 Activate P&L',
    lossAlertBtn: '📉 Loss Alert',
    profitAlertBtn: '📈 Profit Alert',
    activatePlTitle: 'Activate Profit / Loss Popup Alert',
    viewPlTitle: 'View Profit / Loss Status & Advice',
    syncBtn: 'Sync',
    syncTitle: 'Sync latest access duration from server',
    pendingCountBadge: (count) => `${count} Pending`,
    pendingApprovalsTitle: 'View Pending Registration Approvals',
    alertsStockBadge: (count) => `🚩 Alerts: ${count}`,
    healthyStockBadge: 'Healthy Stock',
    switchLanguageTitle: 'Switch Language',
    refreshAppTitle: 'Refresh entire app',
    refreshingText: 'Refreshing...',
    refreshEntireApp: 'Refresh Entire App',
    pullToRefresh: 'Pull down to refresh',
    releaseToRefresh: 'Release to refresh',
    refreshedText: 'Dashboard updated',
    moreLabel: 'More',
    welcomeAccessPrefix: (company) => `Welcome, ${company}! Your Designated Access Time:`,
    workspaceLabel: 'Workspace:',
    dismissNotice: 'Dismiss notice',
    supportDeskTitle: 'OmniSuite Live Support Desk',
    supportDeskSubtitle: 'Chat is active with Irfan',
    noMessagesTitle: 'No Messages Yet',
    noMessagesDesc: 'Send a support appeal or query directly to Super Admin Irfan. Message history is fully persistent.',
    senderYou: 'You',
    senderAdmin: 'Super Admin (Irfan)',
    typeMessagePlaceholder: 'Type a message...',
    supportChatTooltip: 'Open / Drag Support Chat',
    upgradeNeedCompany: 'Please provide your business or company name.',
    upgradeNeedEmail: 'Please provide your email address for permanent login.',
    upgradeSuccess: '🎉 Your permanent access request was sent to Super Admin (Irfan Saeed). Once approved, your account and all data will become permanent.',
    upgradeFailed: 'Failed to submit upgrade request.',
    approvedToast: '🎉 Super Admin has approved your permanent workspace!',
    pendingToast: '⏳ Your request is currently pending Super Admin approval.',
    expiredStillToast: '⏳ Access license is still marked as expired. Please confirm with Super Admin Irfan Saeed.',
  },
  ur: {
    accessTimeLabel: 'مقررہ وقت:',
    validUntilLabel: 'میعاد:',
    dailyWindowLabel: 'روزانہ اوقات:',
    dailyHoursLabel: 'روزانہ گھنٹے:',
    pendingUpgradeBadge: 'مستقل رسائی کی درخواست سپر ایڈمن کی منظوری کی منتظر ہے',
    checkApprovalBtn: '🔄 منظوری کا اسٹیٹس چیک کریں',
    requestPermanentBtn: 'مستقل رسائی کی درخواست دیں',
    newWorkspaceBtn: '🚀 نیا ورک اسپیس',
    newWorkspaceTitle: 'بالکل نیا خالی ورک اسپیس بنائیں',
    tenantLabel: 'کاروبار:',
    extendTimeBtn: 'وقت بڑھائیں',
    extendChatPrefill: (company, email) => `السلام علیکم ایڈمن، براہِ کرم ${company} (${email}) کے لیے رسائی کا وقت بڑھا دیں۔`,
    activatePlBtn: '🔔 نفع و نقصان الرٹ آن کریں',
    lossAlertBtn: '📉 نقصان الرٹ',
    profitAlertBtn: '📈 منافع الرٹ',
    activatePlTitle: 'نفع و نقصان کا پاپ اپ الرٹ فعال کریں',
    viewPlTitle: 'نفع و نقصان کی صورتحال اور مشورے دیکھیں',
    syncBtn: 'مطابقت',
    syncTitle: 'سرور سے تازہ ترین رسائی کا وقت حاصل کریں',
    pendingCountBadge: (count) => `${count} زیرِ التواء`,
    pendingApprovalsTitle: 'زیرِ التواء رجسٹریشن درخواستیں دیکھیں',
    alertsStockBadge: (count) => `🚩 الرٹس: ${count}`,
    healthyStockBadge: 'اسٹاک مکمل ہے',
    switchLanguageTitle: 'زبان تبدیل کریں',
    refreshAppTitle: 'پوری ایپ ریفریش کریں',
    refreshingText: 'ریفریش ہو رہا ہے...',
    refreshEntireApp: 'پوری ایپ ریفریش کریں',
    pullToRefresh: 'ریفریش کرنے کے لیے نیچے کھینچیں',
    releaseToRefresh: 'ریفریش کرنے کے لیے چھوڑ دیں',
    refreshedText: 'ڈیٹا تازہ ہو گیا',
    moreLabel: 'مزید',
    welcomeAccessPrefix: (company) => `خوش آمدید، ${company}! آپ کا مقررہ وقت:`,
    workspaceLabel: 'ورک اسپیس:',
    dismissNotice: 'اطلاع بند کریں',
    supportDeskTitle: 'OmniSuite لائیو سپورٹ ڈیسک',
    supportDeskSubtitle: 'سپر ایڈمن عرفان کے ساتھ لائیو چیٹ فعال ہے',
    noMessagesTitle: 'ابھی تک کوئی پیغام نہیں',
    noMessagesDesc: 'سپر ایڈمن عرفان کو براہِ راست سپورٹ پیغام یا سوال بھیجیں۔ چیٹ کی تاریخ محفوظ رہتی ہے۔',
    senderYou: 'آپ',
    senderAdmin: 'سپر ایڈمن (عرفان)',
    typeMessagePlaceholder: 'اپنا پیغام لکھیں...',
    supportChatTooltip: 'سپورٹ چیٹ کھولیں / منتقل کریں',
    upgradeNeedCompany: 'براہِ کرم اپنے کاروبار یا کمپنی کا نام درج کریں۔',
    upgradeNeedEmail: 'مستقل لاگ ان کے لیے براہِ کرم اپنا ای میل ایڈریس درج کریں۔',
    upgradeSuccess: '🎉 آپ کی مستقل رسائی کی درخواست سپر ایڈمن (عرفان سعید) کو کامیابی سے بھیج دی گئی ہے۔ منظوری ملتے ہی آپ کا اکاؤنٹ اور سارا ڈیٹا مستقل ہو جائے گا۔',
    upgradeFailed: 'درخواست جمع کرانے میں مسئلہ آیا۔',
    approvedToast: '🎉 سپر ایڈمن نے آپ کا مستقل ورک اسپیس منظور کر لیا ہے!',
    pendingToast: '⏳ آپ کی درخواست فی الحال سپر ایڈمن کی منظوری کی منتظر ہے۔',
    expiredStillToast: '⏳ لائسنس کی مدت ابھی تک ختم شدہ ہے۔ براہِ کرم سپر ایڈمن عرفان سعید سے رابطہ کریں۔',
  },
  ar: {
    accessTimeLabel: 'الوقت المحدد:',
    validUntilLabel: 'صالح حتى:',
    dailyWindowLabel: 'الساعات اليومية:',
    dailyHoursLabel: 'ساعات العمل:',
    pendingUpgradeBadge: 'طلب الترقية الدائمة بانتظار موافقة المشرف العام',
    checkApprovalBtn: '🔄 التحقق من حالة الموافقة',
    requestPermanentBtn: 'طلب وصول دائم',
    newWorkspaceBtn: '🚀 مساحة عمل جديدة',
    newWorkspaceTitle: 'إنشاء مساحة عمل جديدة فارغة',
    tenantLabel: 'الشركة:',
    extendTimeBtn: 'تمديد الوقت',
    extendChatPrefill: (company, email) => `مرحباً أيها المشرف، يرجى تمديد وقت الوصول لحساب ${company} (${email}).`,
    activatePlBtn: '🔔 تفعيل تنبيه الأرباح',
    lossAlertBtn: '📉 تنبيه خسارة',
    profitAlertBtn: '📈 تنبيه ربح',
    activatePlTitle: 'تفعيل نافذة تنبيه الأرباح والخسائر',
    viewPlTitle: 'عرض حالة الأرباح والخسائر والنصائح',
    syncBtn: 'مزامنة',
    syncTitle: 'مزامنة أحدث مدة وصول من الخادم',
    pendingCountBadge: (count) => `${count} قيد الانتظار`,
    pendingApprovalsTitle: 'عرض طلبات التسجيل المعلقة',
    alertsStockBadge: (count) => `🚩 تنبيهات: ${count}`,
    healthyStockBadge: 'المخزون سليم',
    switchLanguageTitle: 'تغيير اللغة',
    refreshAppTitle: 'تحديث التطبيق بالكامل',
    refreshingText: 'جاري التحديث...',
    refreshEntireApp: 'تحديث التطبيق بالكامل',
    pullToRefresh: 'اسحب للأسفل للتحديث',
    releaseToRefresh: 'اتركه للتحديث',
    refreshedText: 'تم تحديث البيانات',
    moreLabel: 'المزيد',
    welcomeAccessPrefix: (company) => `مرحباً، ${company}! وقت الوصول المخصص لك:`,
    workspaceLabel: 'مساحة العمل:',
    dismissNotice: 'إغلاق الإشعار',
    supportDeskTitle: 'مكتب الدعم المباشر OmniSuite',
    supportDeskSubtitle: 'الدردشة نشطة مع عرفان',
    noMessagesTitle: 'لا توجد رسائل بعد',
    noMessagesDesc: 'أرسل استفسارك أو طلب الدعم مباشرة إلى المشرف العام عرفان. سجل الرسائل محفوظ بالكامل.',
    senderYou: 'أنت',
    senderAdmin: 'المشرف العام (عرفان)',
    typeMessagePlaceholder: 'اكتب رسالتك هنا...',
    supportChatTooltip: 'فتح / سحب دردشة الدعم',
    upgradeNeedCompany: 'يرجى إدخال اسم عملك أو شركتك.',
    upgradeNeedEmail: 'يرجى إدخال بريدك الإلكتروني لتسجيل الدخول الدائم.',
    upgradeSuccess: '🎉 تم إرسال طلب الوصول الدائم إلى المشرف العام (عرفان سعيد). بمجرد الموافقة سيصبح حسابك وبياناتك دائمة.',
    upgradeFailed: 'تعذر إرسال طلب الترقية.',
    approvedToast: '🎉 وافق المشرف العام على تفعيل مساحة العمل الدائمة!',
    pendingToast: '⏳ طلبك لا يزال قيد انتظار موافقة المشرف العام.',
    expiredStillToast: '⏳ لا تزال الرخصة منتهية الصلاحية. يرجى التواصل مع المشرف العام عرفان سعيد.',
  },
  bn: {
    accessTimeLabel: 'নির্ধারিত সময়:',
    validUntilLabel: 'মেয়াদ:',
    dailyWindowLabel: 'দৈনিক সময়সীমা:',
    dailyHoursLabel: 'দৈনিক ঘণ্টা:',
    pendingUpgradeBadge: 'স্থায়ী অনুমোদনের অনুরোধ সুপার অ্যাডমিনের অপেক্ষায়',
    checkApprovalBtn: '🔄 অনুমোদন যাচাই করুন',
    requestPermanentBtn: 'স্থায়ী অ্যাক্সেস চান',
    newWorkspaceBtn: '🚀 নতুন ওয়ার্কস্পেস',
    newWorkspaceTitle: 'একটি সম্পূর্ণ নতুন ওয়ার্কস্পেস তৈরি করুন',
    tenantLabel: 'ব্যবসা:',
    extendTimeBtn: 'সময় বাড়ান',
    extendChatPrefill: (company, email) => `সালাম/নমস্কার অ্যাডমিন, অনুগ্রহ করে ${company} (${email}) এর অ্যাক্সেস সময় বাড়িয়ে দিন।`,
    activatePlBtn: '🔔 লাভ-ক্ষতি সতর্কতা চালু',
    lossAlertBtn: '📉 ক্ষতির সতর্কতা',
    profitAlertBtn: '📈 লাভের বার্তা',
    activatePlTitle: 'লাভ-ক্ষতি পপআপ সতর্কতা চালু করুন',
    viewPlTitle: 'লাভ-ক্ষতি অবস্থা ও পরামর্শ দেখুন',
    syncBtn: 'সিঙ্ক',
    syncTitle: 'সার্ভার থেকে সর্বশেষ অ্যাক্সেস সময় সিঙ্ক করুন',
    pendingCountBadge: (count) => `${count} অপেক্ষমাণ`,
    pendingApprovalsTitle: 'অপেক্ষমাণ নিবন্ধন অনুমোদন দেখুন',
    alertsStockBadge: (count) => `🚩 সতর্কতা: ${count}`,
    healthyStockBadge: 'স্টক ভালো',
    switchLanguageTitle: 'ভাষা পরিবর্তন করুন',
    refreshAppTitle: 'সম্পূর্ণ অ্যাপ রিফ্রেশ করুন',
    refreshingText: 'রিফ্রেশ হচ্ছে...',
    refreshEntireApp: 'অ্যাপ রিফ্রেশ করুন',
    pullToRefresh: 'রিফ্রেশ করতে নিচে টানুন',
    releaseToRefresh: 'রিফ্রেশ করতে ছেড়ে দিন',
    refreshedText: 'ডেটা আপডেট হয়েছে',
    moreLabel: 'আরও',
    welcomeAccessPrefix: (company) => `স্বাগতম, ${company}! আপনার নির্ধারিত অ্যাক্সেস সময়:`,
    workspaceLabel: 'ওয়ার্কস্পেস:',
    dismissNotice: 'বিজ্ঞপ্তি বন্ধ করুন',
    supportDeskTitle: 'OmniSuite লাইভ সাপোর্ট ডেস্ক',
    supportDeskSubtitle: 'ইরফানের সাথে চ্যাট সক্রিয়',
    noMessagesTitle: 'এখনো কোনো বার্তা নেই',
    noMessagesDesc: 'সুপার অ্যাডমিন ইরফানের কাছে সরাসরি সাপোর্ট বার্তা বা প্রশ্ন পাঠান। বার্তার ইতিহাস সংরক্ষিত থাকে।',
    senderYou: 'আপনি',
    senderAdmin: 'সুপার অ্যাডমিন (ইরফান)',
    typeMessagePlaceholder: 'বার্তা লিখুন...',
    supportChatTooltip: 'সাপোর্ট চ্যাট খুলুন / সরান',
    upgradeNeedCompany: 'অনুগ্রহ করে আপনার ব্যবসা বা কোম্পানির নাম দিন।',
    upgradeNeedEmail: 'স্থায়ী লগইনের জন্য অনুগ্রহ করে আপনার ইমেইল দিন।',
    upgradeSuccess: '🎉 আপনার স্থায়ী অ্যাক্সেসের অনুরোধ সুপার অ্যাডমিন (ইরফান সাঈদ)-এর কাছে পাঠানো হয়েছে। অনুমোদিত হলে আপনার অ্যাকাউন্ট ও ডেটা স্থায়ী হবে।',
    upgradeFailed: 'অনুরোধ জমা দিতে ব্যর্থ হয়েছে।',
    approvedToast: '🎉 সুপার অ্যাডমিন আপনার স্থায়ী ওয়ার্কস্পেস অনুমোদন করেছেন!',
    pendingToast: '⏳ আপনার অনুরোধটি বর্তমানে সুপার অ্যাডমিনের অনুমোদনের অপেক্ষায় রয়েছে।',
    expiredStillToast: '⏳ লাইসেন্সের মেয়াদ এখনো শেষ অবস্থায় রয়েছে। অনুগ্রহ করে সুপার অ্যাডমিন ইরফান সাঈদের সাথে যোগাযোগ করুন।',
  },
  hi: {
    accessTimeLabel: 'निर्धारित समय:',
    validUntilLabel: 'वैध तिथि:',
    dailyWindowLabel: 'दैनिक समय:',
    dailyHoursLabel: 'दैनिक घंटे:',
    pendingUpgradeBadge: 'स्थायी अपग्रेड अनुरोध सुपर एडमिन की मंजूरी के लिए लंबित है',
    checkApprovalBtn: '🔄 मंजूरी स्थिति जांचें',
    requestPermanentBtn: 'स्थायी एक्सेस का अनुरोध करें',
    newWorkspaceBtn: '🚀 नया वर्कस्पेस',
    newWorkspaceTitle: 'एक नया खाली वर्कस्पेस बनाएं',
    tenantLabel: 'व्यवसाय:',
    extendTimeBtn: 'समय बढ़ाएं',
    extendChatPrefill: (company, email) => `नमस्ते एडमिन, कृपया ${company} (${email}) के लिए एक्सेस समय बढ़ा दें।`,
    activatePlBtn: '🔔 लाभ-हानि अलर्ट चालू',
    lossAlertBtn: '📉 नुकसान अलर्ट',
    profitAlertBtn: '📈 मुनाफा अलर्ट',
    activatePlTitle: 'लाभ-हानि पॉपअप अलर्ट सक्रिय करें',
    viewPlTitle: 'लाभ-हानि स्थिति और सलाह देखें',
    syncBtn: 'सिंक',
    syncTitle: 'सर्वर से नवीनतम एक्सेस अवधि सिंक करें',
    pendingCountBadge: (count) => `${count} लंबित`,
    pendingApprovalsTitle: 'लंबित पंजीकरण अनुरोध देखें',
    alertsStockBadge: (count) => `🚩 अलर्ट: ${count}`,
    healthyStockBadge: 'स्टॉक पर्याप्त',
    switchLanguageTitle: 'भाषा बदलें',
    refreshAppTitle: 'पूरा ऐप रिफ्रेश करें',
    refreshingText: 'रिफ्रेश हो रहा है...',
    refreshEntireApp: 'पूरा ऐप रिफ्रेश करें',
    pullToRefresh: 'रिफ्रेश करने के लिए नीचे खींचें',
    releaseToRefresh: 'रिफ्रेश करने के लिए छोड़ें',
    refreshedText: 'डेटा अपडेट हो गया',
    moreLabel: 'अधिक',
    welcomeAccessPrefix: (company) => `स्वागत है, ${company}! आपका निर्धारित एक्सेस समय:`,
    workspaceLabel: 'वर्कस्पेस:',
    dismissNotice: 'सूचना बंद करें',
    supportDeskTitle: 'OmniSuite लाइव सपोर्ट डेस्क',
    supportDeskSubtitle: 'इरफ़ान के साथ चैट सक्रिय है',
    noMessagesTitle: 'अभी तक कोई संदेश नहीं',
    noMessagesDesc: 'सुपर एडमिन इरफ़ान को सीधे सहायता संदेश या प्रश्न भेजें। चैट इतिहास पूरी तरह सुरक्षित रहता है।',
    senderYou: 'आप',
    senderAdmin: 'सुपर एडमिन (इरफ़ान)',
    typeMessagePlaceholder: 'संदेश लिखें...',
    supportChatTooltip: 'सपोर्ट चैट खोलें / ड्रैग करें',
    upgradeNeedCompany: 'कृपया अपने व्यवसाय या कंपनी का नाम दर्ज करें।',
    upgradeNeedEmail: 'स्थायी लॉगिन के लिए कृपया अपना ईमेल पता दर्ज करें।',
    upgradeSuccess: '🎉 आपका स्थायी एक्सेस अनुरोध सुपर एडमिन (इरफ़ान सईद) को भेज दिया गया है। मंजूरी मिलते ही आपका खाता और सारा डेटा स्थायी हो जाएगा।',
    upgradeFailed: 'अपग्रेड अनुरोध सबमिट करने में विफल।',
    approvedToast: '🎉 सुपर एडमिन ने आपका स्थायी वर्कस्पेस मंजूर कर दिया है!',
    pendingToast: '⏳ आपका अनुरोध अभी सुपर एडमिन की मंजूरी की प्रतीक्षा में है।',
    expiredStillToast: '⏳ एक्सेस लाइसेंस अभी भी समाप्त दिखा रहा है। कृपया सुपर एडमिन इरफ़ान सईद से संपर्क करें।',
  },
};

export default function App() {
  const [user, setUser] = useState<UserTenant | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [activeModule, setActiveModule] = useState<string>('dashboard');
  
  // App-wide data pulling/refresh status
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isRefreshingRef = useRef(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  
  // Mobile drawer state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Interface Language with localStorage persistence
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('biz_suite_language');
      if (saved && VALID_LANGUAGES.includes(saved as Language)) {
        return saved as Language;
      }
    } catch (e) {
      // ignore
    }
    return 'en';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const activeIsRtl = lang === 'ar' || lang === 'ur';
    document.documentElement.setAttribute('dir', activeIsRtl ? 'rtl' : 'ltr');
    document.documentElement.className = activeIsRtl ? 'rtl-layout' : '';
  }, [lang]);

  const handleLanguageChange = (newLang: Language) => {
    const safeLang = normalizeLang(newLang);
    setLang(safeLang);
    try {
      localStorage.setItem('biz_suite_language', safeLang);
    } catch (e) {
      // ignore
    }
    if (user) {
      const updatedUser: UserTenant = { ...user, language: safeLang };
      setUser(updatedUser);
      setActiveUser(updatedUser);
      updateTenantSettings({ language: safeLang });
    }
  };

  // Customer session states
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [customerTenant, setCustomerTenant] = useState<UserTenant | null>(null);
  const [initialInvoiceId, setInitialInvoiceId] = useState<string | null>(null);

  // Admin original credentials backup for impersonation mode
  const [impersonatingFrom, setImpersonatingFrom] = useState<UserTenant | null>(null);

  // Loading sync state for first mount
  const [loadingSync, setLoadingSync] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loginAccessBanner, setLoginAccessBanner] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'info' | 'success' | 'warning'; text: string } | null>(null);
  const [blockedCheckMsg, setBlockedCheckMsg] = useState<string>('');
  const [isCheckingAccessStatus, setIsCheckingAccessStatus] = useState<boolean>(false);

  const uiText = APP_UI_TEXT[normalizeLang(lang)] || APP_UI_TEXT.en;

  // 24-Hour Guest Upgrade Request Modal States
  const [showGuestUpgradeModal, setShowGuestUpgradeModal] = useState(false);
  const [upgradeCompanyName, setUpgradeCompanyName] = useState('');
  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [upgradePhone, setUpgradePhone] = useState('');
  const [upgradePassword, setUpgradePassword] = useState('');
  const [upgradeNotes, setUpgradeNotes] = useState('');
  const [upgradeSubmitting, setUpgradeSubmitting] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleOpenGuestUpgradeModal = () => {
    if (user) {
      setUpgradeCompanyName(user.companyName === 'Guest Explorer (24h Pass)' ? '' : user.companyName);
      setUpgradeEmail(user.email.startsWith('guest-') ? '' : user.email);
      setUpgradePhone(user.phone || '');
      setUpgradePassword('');
      setUpgradeNotes('');
      setUpgradeMsg(null);
    }
    setShowGuestUpgradeModal(true);
  };

  const handleSubmitGuestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!upgradeCompanyName.trim()) {
      setUpgradeMsg({ type: 'error', text: uiText.upgradeNeedCompany });
      return;
    }
    if (!upgradeEmail.trim()) {
      setUpgradeMsg({ type: 'error', text: uiText.upgradeNeedEmail });
      return;
    }

    setUpgradeSubmitting(true);
    const res = requestGuestUpgradeToPermanent(user.id, {
      companyName: upgradeCompanyName.trim(),
      email: upgradeEmail.trim().toLowerCase(),
      phone: upgradePhone.trim(),
      password: upgradePassword.trim() || undefined,
      notes: upgradeNotes.trim()
    });

    if (res.success && res.updatedUser) {
      await pushServerSync().catch(() => {});
      setUser(res.updatedUser);
      setActiveUser(res.updatedUser);
      setUpgradeMsg({ 
        type: 'success', 
        text: uiText.upgradeSuccess
      });
      setTimeout(() => {
        setShowGuestUpgradeModal(false);
        setUpgradeMsg(null);
      }, 3500);
    } else {
      setUpgradeMsg({ type: 'error', text: res.message || uiText.upgradeFailed });
    }
    setUpgradeSubmitting(false);
  };

  function processUrlAndSessionParams() {
    // Check for Magic direct login links
    const params = new URLSearchParams(window.location.search);
    const paramTenantId = params.get('tenantId');
    const paramCode = params.get('code') || params.get('shortcode') || params.get('shortCode') || params.get('sharecode') || params.get('shareCode');
    const paramAutologin = params.get('autologin');
    const paramCustEmail = params.get('customerEmail');
    const paramCustPhone = params.get('customerPhone');
    const paramInvoiceId = params.get('invoiceId');
    const paramMode = params.get('mode');
    const paramAction = params.get('action');

    if (paramInvoiceId) {
      setInitialInvoiceId(paramInvoiceId);
    }

    // Support pathname-based auto-login (e.g. /OMNI-T7TYFJF or /t7tyfjf)
    let pathCode = '';
    if (typeof window !== 'undefined' && window.location) {
      const pathname = (window.location.pathname || '').replace(/^\//, '').trim();
      // Only process as direct shortcode if it has a length of 5+ and doesn't match a known system module route name
      if (pathname && pathname.length >= 5 && !['dashboard', 'admin', 'customers', 'products', 'invoices', 'sales', 'expenses', 'purchases'].includes(pathname.toLowerCase())) {
        pathCode = pathname;
      }
    }

    // Support query keys that are direct short codes themselves (e.g. ?OMNI-T7TYFJF or ?t7tyfjf)
    let queryKeyCode = '';
    for (const key of params.keys()) {
      const val = params.get(key);
      if (key && (key.toUpperCase().startsWith('OMNI-') || key.toLowerCase().startsWith('tenant-') || (key.length === 7 && val === ''))) {
        queryKeyCode = key;
        break;
      }
    }

    let actionDone = false;

    const isRegisterInvite = paramMode === 'register' || 
      paramMode === 'signup' || 
      paramAction === 'signup' || 
      paramAction === 'register' || 
      params.get('register') === 'true' || 
      params.get('signup') === 'true' || 
      params.has('invite') ||
      params.has('inviteToken') ||
      params.has('token') ||
      params.has('inv');

    const isVisitMode = paramMode === 'visit' || 
      paramMode === 'guest' || 
      paramMode === 'trial' || 
      paramMode === 'visitor' ||
      params.get('visit') === 'true' || 
      params.get('guest') === 'true' || 
      params.get('trial') === 'true' || 
      params.has('visitor_pass') || 
      params.has('pass') ||
      params.has('visitPass') ||
      params.has('guestPass');

    if (isVisitMode) {
      // Direct 24-Hour Visitor Trial Pass — no approval wait required
      const currentActive = getActiveUser();
      if (!currentActive || !currentActive.isGuestPass || isGuestPassExpired(currentActive)) {
        setActiveUser(null);
      }
      const passCodeParam =
        params.get('visitor_pass') ||
        params.get('pass') ||
        params.get('visitPass') ||
        params.get('guestPass') ||
        undefined;
      const guestTenant = provisionGuestPassTenant(passCodeParam || undefined);
      logAccess('merchant', guestTenant.id, guestTenant.companyName, guestTenant.email, 'Opened 24-hour trial link directly (no approval required)');
      setActiveUser(guestTenant);
      setUser(guestTenant);
      setLang(normalizeLang(guestTenant.language));
      setStats(getDashboardStats(guestTenant.id));
      setActiveModule('dashboard');
      setLoginAccessBanner(true);
      pushServerSync().catch(() => {});
      try {
        window.history.replaceState({}, document.title, '/');
      } catch {}
      actionDone = true;
    } else if (isRegisterInvite) {
      // Registration / invite links open the authentication screen (standard open registration still requires Super Admin approval)
      setActiveUser(null);
      setUser(null);
      actionDone = true;
    }

    // Check if there is any tenant identifier provided (via tenantId / code parameters, path code, or search key code)
    const rawSearchCode = (paramTenantId || paramCode || pathCode || queryKeyCode || '').trim();
    if (!actionDone && rawSearchCode) {
      const matched = resolveTenantByCode(rawSearchCode, getTenants());
      if (matched && !isSuperAdminEmail(matched.email) && matched.isActive !== false && matched.isApproved !== false) {
        logAccess('merchant', matched.id, matched.companyName, matched.email, 'Accessed ERP workspace via magic direct link/shortcode');
        setActiveUser(matched);
        setUser(matched);
        setLang(normalizeLang(matched.language));
        setStats(getDashboardStats(matched.id));
        setLoginAccessBanner(true);
        
        // Clean URL to home root for clean aesthetic and prevention of stale login loops
        try {
          window.history.replaceState({}, document.title, '/');
        } catch {}
        actionDone = true;
      }
    }

    if (!actionDone && paramAutologin) {
      const matched = getTenants().find(t => (t.email || '').toLowerCase() === paramAutologin.toLowerCase() && t.isActive !== false);
      if (matched && !isSuperAdminEmail(matched.email)) {
        logAccess('merchant', matched.id, matched.companyName, matched.email, 'Accessed ERP workspace via login email signature link');
        setActiveUser(matched);
        setUser(matched);
        setLang(normalizeLang(matched.language));
        setStats(getDashboardStats(matched.id));
        setLoginAccessBanner(true);
        try {
          window.history.replaceState({}, document.title, window.location.pathname || '/');
        } catch {}
        actionDone = true;
      }
    } else if (paramInvoiceId || paramCustEmail || paramCustPhone) {
      if (paramInvoiceId) {
        // Direct public access to specific invoice! Anyone can open it.
        const tenants = getTenants();
        let foundInv: any = null;
        let foundTenant: any = null;
        for (const t of tenants) {
          const invs = getInvoices(t.id);
          const i = invs.find(inv => inv.id === paramInvoiceId);
          if (i) {
            foundInv = i;
            foundTenant = t;
            break;
          }
        }
        if (foundInv && foundTenant) {
          // Attempt to find actual registered customer matching the invoice to load their full portal if possible
          let matchedCustomer: Customer | undefined;
          if (foundInv.customerId) {
            matchedCustomer = getCustomersGlobal().find(c => c.id === foundInv.customerId && c.tenantId === foundTenant.id);
          }

          const guestCustomer: Customer = matchedCustomer || {
            id: 'guest-' + foundInv.id,
            tenantId: foundTenant.id,
            name: foundInv.customerName || 'Customer',
            email: paramCustEmail || 'guest@portal.guest',
            phone: paramCustPhone || '',
            address: 'Direct Link Access',
            createdAt: foundInv.createdAt,
            isApproved: true,
          };
          logAccess('customer', guestCustomer.id, guestCustomer.name, guestCustomer.email || 'None', `Accessed Invoice ${foundInv.invoiceNumber} via direct public link`);
          setActiveCustomer(guestCustomer);
          setCustomerTenant(foundTenant);
          setLang(normalizeLang(foundTenant.language));
          try {
            window.history.replaceState({}, document.title, window.location.pathname || '/');
          } catch {}
          actionDone = true;
        }
      }

      if (!actionDone && (paramCustEmail || paramCustPhone)) {
        const searchVal = paramCustEmail || paramCustPhone || '';
        const matches = searchVal ? customerLoginLookup(searchVal) : [];
        const activeMatches = matches.filter(m => !m.customer.isBlocked);
        if (activeMatches.length > 0) {
          const first = activeMatches[0];
          logAccess('customer', first.customer.id, first.customer.name, first.customer.email, `Accessed customer portal via magic identifier link (${first.tenant.companyName})`);
          setActiveCustomer(first.customer);
          setCustomerTenant(first.tenant);
          setLang(normalizeLang(first.tenant.language));
          try {
            window.history.replaceState({}, document.title, window.location.pathname || '/');
          } catch {}
          actionDone = true;
        }
      }
    }

    if (!actionDone) {
      const active = getActiveUser();
      if (active) {
        logAccess('merchant', active.id, active.companyName, active.email, 'Opened/Resumed persistent cloud ERP session');
        setUser(active);
        setLang(normalizeLang(active.language));
        setStats(getDashboardStats(active.id));
      }
    }

    // Restore impersonation backup context on full reload
    try {
      const storedBackup = localStorage.getItem('biz_suite_original_admin');
      if (storedBackup) {
        setImpersonatingFrom(JSON.parse(storedBackup));
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function initAndSync(forceOffline = false) {
    if (forceOffline) {
      initializeDatabase();
      processUrlAndSessionParams();
      setSyncError(null);
      setLoadingSync(false);
      return;
    }

    setSyncError(null);
    setIsRetrying(true);

    try {
      // Set up simple 3-second abort signal
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, 3000);

      const params = typeof window !== 'undefined' && window.location ? new URLSearchParams(window.location.search) : null;
      const shouldForceSync = !!(
        params &&
        (params.get('inviteToken') || params.get('token') || params.get('invite') || params.get('inv') || params.get('autologin') || params.get('mode') === 'visit')
      );
      const res = await fetch(getApiUrl(shouldForceSync ? '/api/db?force=1' : '/api/db'), { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const cloudDb = await res.json();
        mergeCloudStateIntoLocal(cloudDb);
      } else {
        throw new Error(`Server returned error status ${res.status}`);
      }

      initializeDatabase();

      // Non-blocking POST sync so any local-only records or deletions upload safely
      pushServerSync().catch(() => {});

      processUrlAndSessionParams();
      setLoadingSync(false);
    } catch (err: any) {
      console.warn('Unable to pull cloud database. Continuing with offline local storage fallback:', err.message || err);
      
      // Auto-fallback to local DB storage so direct links still work flawlessly even offline
      try {
        initializeDatabase();
        processUrlAndSessionParams();
      } catch (innerErr) {
        console.error("Critical inner local database initialisation failure:", innerErr);
      }
      
      // Stop the loader and proceed
      setLoadingSync(false);
    } finally {
      setIsRetrying(false);
    }
  }

  // Load and initialize database & parse URL magic login parameters
  useEffect(() => {
    initAndSync();
  }, []);

  // Live 1-second clock for real-time tenant access time / muqarara waqt display
  useEffect(() => {
    if (!user && !activeCustomer) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [user?.id, activeCustomer?.id]);

  // Auto-dismiss post-login allotted time highlight banner after 15s
  useEffect(() => {
    if (!loginAccessBanner) return;
    const tId = setTimeout(() => setLoginAccessBanner(false), 15000);
    return () => clearTimeout(tId);
  }, [loginAccessBanner]);

  // Auto-dismiss inline status notification banner after 5.5s
  useEffect(() => {
    if (!statusNotice) return;
    const tId = setTimeout(() => setStatusNotice(null), 5500);
    return () => clearTimeout(tId);
  }, [statusNotice]);

  const renderStatusNotice = () => {
    if (!statusNotice) return null;
    const isRtlNotice = lang === 'ar' || lang === 'ur';
    return (
      <div
        dir={isRtlNotice ? 'rtl' : 'ltr'}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[160] w-[calc(100vw-24px)] max-w-md print:hidden"
      >
        <div
          className={`px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 text-xs font-bold ${
            statusNotice.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-100'
              : statusNotice.type === 'warning'
              ? 'bg-amber-950/95 border-amber-400/50 text-amber-100'
              : 'bg-slate-900/95 border-indigo-400/50 text-slate-100'
          }`}
        >
          <span className="leading-relaxed">{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label={uiText.dismissNotice}
            className="p-1 rounded-lg hover:bg-white/10 text-current shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // Live Chat support states for standard merchants and customers
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const lastSessionPingRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  // Profit / Loss temporary screen advisor & cartoon mascot state (per-tenant mute until reactivated)
  const [showPlAdvisor, setShowPlAdvisor] = useState(false);
  const [showPlMascot, setShowPlMascot] = useState(false);
  const [plAdvisorDisabled, setPlAdvisorDisabled] = useState(false);
  const plTriggeredUserRef = useRef<string | null>(null);
  const lastPlMascotStatusRef = useRef<'profit' | 'loss' | 'breakeven' | null>(null);

  useEffect(() => {
    if (!user) {
      setShowPlAdvisor(false);
      setShowPlMascot(false);
      setPlAdvisorDisabled(false);
      plTriggeredUserRef.current = null;
      lastPlMascotStatusRef.current = null;
      return;
    }
    const disabled = isProfitLossAdvisorDisabled(user.id);
    setPlAdvisorDisabled(disabled);
    if (plTriggeredUserRef.current !== user.id) {
      plTriggeredUserRef.current = user.id;
      const latestStats = getDashboardStats(user.id);
      const net = Number(latestStats.profit) || 0;
      lastPlMascotStatusRef.current = net > 0.01 ? 'profit' : net < -0.01 ? 'loss' : 'breakeven';
      setShowPlAdvisor(false);
      setShowPlMascot(!disabled);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.logoUrl) {
      void warmLogoCache(user.logoUrl);
    }
  }, [user?.logoUrl]);

  // Also show cartoon mascot briefly if P&L flips between profit and loss during live edits
  useEffect(() => {
    if (!user || !stats || plAdvisorDisabled) return;
    if (plTriggeredUserRef.current !== user.id) return;
    const net = Number(stats.profit) || 0;
    const nextStatus: 'profit' | 'loss' | 'breakeven' =
      net > 0.01 ? 'profit' : net < -0.01 ? 'loss' : 'breakeven';
    if (
      lastPlMascotStatusRef.current &&
      lastPlMascotStatusRef.current !== nextStatus &&
      !showPlAdvisor
    ) {
      setShowPlMascot(true);
    }
    lastPlMascotStatusRef.current = nextStatus;
  }, [stats?.profit, user?.id, plAdvisorDisabled, showPlAdvisor]);

  const handleDismissPlMascot = useCallback(() => {
    setShowPlMascot(false);
  }, []);

  const handleDismissPlAdvisorSession = () => {
    setShowPlAdvisor(false);
  };

  const handleDisablePlAdvisorUntilActivated = () => {
    if (user) {
      setProfitLossAdvisorDisabled(user.id, true);
      setPlAdvisorDisabled(true);
    }
    setShowPlAdvisor(false);
    setShowPlMascot(false);
  };

  const handleActivateAndOpenPlAdvisor = () => {
    if (user) {
      setProfitLossAdvisorDisabled(user.id, false);
      setPlAdvisorDisabled(false);
      setStats(getDashboardStats(user.id));
    }
    setShowPlMascot(false);
    setShowPlAdvisor(true);
  };

  // Periodically check sessions, pull database, and update active state
  useEffect(() => {
    if (!user) {
      setChatMessages([]);
      setUnreadChatCount(0);
      return;
    }

    const pingKey = `${user.id}:${activeModule}`;
    if (lastSessionPingRef.current.key !== pingKey || Date.now() - lastSessionPingRef.current.ts > 20000) {
      lastSessionPingRef.current = { key: pingKey, ts: Date.now() };
      updateActiveSession(user.id, user.email, user.companyName, activeModule, undefined, undefined, undefined, true);
    }
    setChatMessages(getSupportChats());

    let ticksSinceLastActiveSessionPing = 0;

    const interval = setInterval(async () => {
      // 1. Fetch fresh JSON DB from server to capture live chat and block changes
      await pullServerSync();

      // 2. Ping active session online status every 40 seconds so Admin sees live usage
      ticksSinceLastActiveSessionPing++;
      if (ticksSinceLastActiveSessionPing >= 10) {
        lastSessionPingRef.current = { key: pingKey, ts: Date.now() };
        updateActiveSession(user.id, user.email, user.companyName, activeModule);
        ticksSinceLastActiveSessionPing = 0;
      }

      // 3. Keep tenants list synchronized (including Admin expiry/time adjustments)
      const tenantsList = getTenants();
      const freshMe = tenantsList.find(t => t.id === user.id);
      if (freshMe && JSON.stringify(user) !== JSON.stringify(freshMe)) {
        setActiveUser(freshMe);
        setUser(freshMe);
      }

      // 4. Update Chat message histories for Live support
      const allChats = getSupportChats();
      setChatMessages(allChats);

      // Count unread incoming messages (sender is NOT me and receiver is me and isRead is false)
      const myLower = user.email.trim().toLowerCase();
      const unread = allChats.filter(msg => 
        msg.receiverEmail.trim().toLowerCase() === myLower && !msg.isRead
      ).length;
      setUnreadChatCount(unread);

    }, 4000); // 4-second precise intervals for responsive multi-user experiences

    return () => clearInterval(interval);
  }, [user?.id, activeModule]);

  // Update customer active session online status & sync live block/unblock changes periodically
  useEffect(() => {
    if (!activeCustomer || !customerTenant) return;

    // Direct initial call
    updateActiveSession(
      activeCustomer.id,
      activeCustomer.email,
      activeCustomer.name,
      'Customer Portal',
      undefined,
      undefined,
      undefined,
      true
    );

    let ticksSinceLastActiveSessionPing = 0;
    const interval = setInterval(async () => {
      // Pull fresh data to capture any block/unblock updates or messaging updates
      await pullServerSync();

      if (!activeCustomer.id.startsWith('guest-')) {
        const freshCust = getCustomersGlobal().find(c => c.id === activeCustomer.id);
        if (freshCust && JSON.stringify(freshCust) !== JSON.stringify(activeCustomer)) {
          setActiveCustomer(freshCust);
        }
      }
      const freshTenant = getTenants().find(t => t.id === customerTenant.id);
      if (freshTenant && JSON.stringify(freshTenant) !== JSON.stringify(customerTenant)) {
        setCustomerTenant(freshTenant);
      }

      ticksSinceLastActiveSessionPing++;
      if (ticksSinceLastActiveSessionPing >= 10) {
        updateActiveSession(
          activeCustomer.id,
          activeCustomer.email,
          activeCustomer.name,
          'Customer Portal'
        );
        ticksSinceLastActiveSessionPing = 0;
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeCustomer, customerTenant]);

  // Read message handler upon expanding chat panel
  useEffect(() => {
    if (user && isChatOpen) {
      if (user.email === 'irfanksaeed@gmail.com') {
        // Super admin read occurs when selecting a tenant thread inside AdminModule
      } else {
        markChatAsRead('irfanksaeed@gmail.com', user.email);
        setChatMessages(getSupportChats());
        setUnreadChatCount(0);
      }
    }
  }, [isChatOpen, user]);

  // Prevent background page scrolling/moving when Support Chat is open (especially on mobile touch drag)
  useEffect(() => {
    if (!isChatOpen) return;
    return lockBackgroundScroll();
  }, [isChatOpen]);

  // Restrict and Log attempted accesses to blocked modules
  useEffect(() => {
    if (!user) return;
    const isSpecialAdmin = user.email.toLowerCase() === 'irfanksaeed@gmail.com';
    if (!isSpecialAdmin && user.bannedModules?.includes(activeModule)) {
      // Log as potential evasion/suspicious activity immediately
      logAccess(
        'merchant',
        user.id,
        user.companyName,
        user.email,
        `⚠️ Suspicious Evasion Alert: Tried to bypass security limits & enter banned section: [${activeModule.toUpperCase()}]`
      );
    }
  }, [activeModule, user]);

  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !chatText.trim()) return;

    // Normal merchant user sends to Irfan
    const adminEmail = 'irfanksaeed@gmail.com';
    addChatMessage(user.email, user.companyName || 'Merchant', adminEmail, chatText.trim());
    
    setChatText('');
    setChatMessages(getSupportChats());
  };

  const handleStopImpersonating = () => {
    try {
      const backup = localStorage.getItem('biz_suite_original_admin');
      if (backup) {
        const parsedAdmin = JSON.parse(backup) as UserTenant;
        const freshAdmin = getTenants().find(t => t.id === parsedAdmin.id) || parsedAdmin;
        const safeLang = normalizeLang(freshAdmin.language);
        setActiveUser(freshAdmin);
        setUser(freshAdmin);
        setLang(safeLang);
        try {
          localStorage.setItem('biz_suite_language', safeLang);
        } catch {
          // ignore
        }
        setStats(getDashboardStats(freshAdmin.id));
        setImpersonatingFrom(null);
        try {
          localStorage.removeItem('biz_suite_original_admin');
        } catch {}
        setActiveModule('admin'); // Instantly navigate back to SysAdmin
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Update Stats when transactions change or returning to Dashboard
  const handleRefreshStats = () => {
    if (user) {
      setTimeout(() => {
        setStats(getDashboardStats(user.id));
      }, 0);
    }
  };

  useEffect(() => {
    if (user && activeModule === 'dashboard') {
      setStats(getDashboardStats(user.id));
    }
  }, [activeModule, user?.id]);

  useEffect(() => {
    const handleDbUpdate = () => {
      if (user) {
        const freshUser = getTenants().find(t => t.id === user.id);
        if (freshUser && JSON.stringify(freshUser) !== JSON.stringify(user)) {
          setUser(freshUser);
          setActiveUser(freshUser);
        }
        setTimeout(() => {
          setStats(getDashboardStats(user.id));
        }, 0);
      }
      if (activeCustomer && !activeCustomer.id.startsWith('guest-')) {
        const freshCust = getCustomersGlobal().find(c => c.id === activeCustomer.id);
        if (freshCust && JSON.stringify(freshCust) !== JSON.stringify(activeCustomer)) {
          setActiveCustomer(freshCust);
        }
      }
    };
    window.addEventListener('db-update', handleDbUpdate);
    return () => {
      window.removeEventListener('db-update', handleDbUpdate);
    };
  }, [user, activeCustomer]);

  // Global PDF ready confirmation & iframe/mobile fallback toast
  const [pdfReadyToast, setPdfReadyToast] = useState<PdfReadyEventDetail | null>(null);
  const [toastServerUrls, setToastServerUrls] = useState<{ viewUrl: string; downloadUrl: string } | null>(null);
  const [toastFullScreenPdf, setToastFullScreenPdf] = useState<PdfPreviewPayload | null>(null);

  const supportChatDrag = useDraggablePosition({
    storageKey: 'biz_suite_support_chat_pos',
    buttonSize: 56,
    panelWidth: 384,
    panelHeight: 480,
    getDefaultPos: () => ({
      x: typeof window !== 'undefined' ? (lang === 'ar' || lang === 'ur' ? 24 : window.innerWidth - 80) : 24,
      y: typeof window !== 'undefined' ? window.innerHeight - 80 : 24,
    }),
  });

  useEffect(() => {
    let dismissTimer: ReturnType<typeof setTimeout> | null = null;
    const handlePdfReady = (e: Event) => {
      const custom = e as CustomEvent<PdfReadyEventDetail>;
      if (!custom.detail) return;
      setPdfReadyToast(custom.detail);
      if (dismissTimer) clearTimeout(dismissTimer);
      dismissTimer = setTimeout(() => {
        setPdfReadyToast(null);
      }, 20000);
    };
    window.addEventListener('pdf-export-ready', handlePdfReady);
    return () => {
      window.removeEventListener('pdf-export-ready', handlePdfReady);
      if (dismissTimer) clearTimeout(dismissTimer);
    };
  }, []);

  useEffect(() => {
    if (!pdfReadyToast) {
      setToastServerUrls(null);
      return;
    }
    let cancelled = false;
    setToastServerUrls(null);
    uploadTempPdf(pdfReadyToast.base64, pdfReadyToast.filename).then((res) => {
      if (!cancelled && res) {
        setToastServerUrls(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfReadyToast]);

  const handleFallbackDownloadPdf = () => {
    if (!pdfReadyToast) return;
    triggerBlobAnchorDownload(pdfReadyToast.blob, pdfReadyToast.filename);
  };

  const handleFallbackOpenPdf = () => {
    if (!pdfReadyToast) return;
    if (toastServerUrls?.viewUrl) {
      openExternalLink(toastServerUrls.viewUrl, '_blank');
      return;
    }
    openExternalLink(pdfReadyToast.blobUrl, '_blank');
  };

  const handleFallbackSharePdf = async () => {
    if (!pdfReadyToast || typeof navigator === 'undefined' || !navigator.share) return;
    try {
      const file = new File([pdfReadyToast.blob], pdfReadyToast.filename, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: pdfReadyToast.filename,
          files: [file],
        });
      }
    } catch (err) {
      console.warn('PDF share dismissed or unsupported:', err);
    }
  };

  const handleOpenToastFullScreenPreview = async () => {
    if (!pdfReadyToast) return;
    try {
      const ab = await pdfReadyToast.blob.arrayBuffer();
      setToastFullScreenPdf({
        filename: pdfReadyToast.filename,
        blob: pdfReadyToast.blob,
        blobUrl: pdfReadyToast.blobUrl,
        base64: pdfReadyToast.base64,
        dataBytes: new Uint8Array(ab),
      });
    } catch (err) {
      console.error('Failed to open full screen preview from toast:', err);
    }
  };

  const canSharePdfFile = Boolean(
    pdfReadyToast &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  );

  const renderPdfReadyToast = () => {
    if (!pdfReadyToast && !toastFullScreenPdf) return null;
    const labels =
      lang === 'ur'
        ? { ready: 'پی ڈی ایف تیار ہے', preview: 'فل اسکرین', download: 'ڈاؤن لوڈ', open: 'نئی ٹیب میں کھولیں', share: 'شیئر' }
        : lang === 'ar'
        ? { ready: 'ملف PDF جاهز', preview: 'معاينة', download: 'تنزيل', open: 'فتح', share: 'مشاركة' }
        : lang === 'hi'
        ? { ready: 'PDF तैयार है', preview: 'प्रीव्यू', download: 'डाउनलोड', open: 'खोलें', share: 'शेयर' }
        : lang === 'bn'
        ? { ready: 'PDF প্রস্তুত', preview: 'প্রিভিউ', download: 'ডাউনলোড', open: 'খুলুন', share: 'শেয়ার' }
        : { ready: 'PDF Ready', preview: 'Preview', download: 'Download PDF', open: 'Open Tab', share: 'Share' };

    return (
      <>
        {pdfReadyToast && (
          <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-[150] print:hidden">
            <div className="bg-slate-900/95 backdrop-blur-xl border border-emerald-500/40 rounded-2xl p-3.5 shadow-2xl shadow-slate-950/80 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <FileCheck2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-emerald-300 tracking-tight">{labels.ready}</p>
                    <p className="text-[11px] font-mono text-slate-300 truncate">{pdfReadyToast.filename}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfReadyToast(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleOpenToastFullScreenPreview}
                  className="py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{labels.preview}</span>
                </button>
                {toastServerUrls?.downloadUrl ? (
                  <a
                    href={toastServerUrls.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[110px] py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{labels.download}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleFallbackDownloadPdf}
                    className="flex-1 min-w-[110px] py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{labels.download}</span>
                  </button>
                )}
                {toastServerUrls?.viewUrl ? (
                  <a
                    href={toastServerUrls.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{labels.open}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleFallbackOpenPdf}
                    className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{labels.open}</span>
                  </button>
                )}
                {canSharePdfFile && (
                  <button
                    type="button"
                    onClick={handleFallbackSharePdf}
                    className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{labels.share}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {toastFullScreenPdf && (
          <FullScreenPdfPreview
            pdfPayload={toastFullScreenPdf}
            title={toastFullScreenPdf.filename}
            subtitle={user?.companyName || customerTenant?.companyName}
            language={lang}
            onBack={() => setToastFullScreenPdf(null)}
            shareContext={{
              companyName: user?.companyName || customerTenant?.companyName,
              currency: user?.currency || customerTenant?.currency,
            }}
          />
        )}
      </>
    );
  };

  const handleAuthSuccess = (authenticatedUser: UserTenant) => {
    setUser(authenticatedUser);
    handleLanguageChange(authenticatedUser.language);
    setStats(getDashboardStats(authenticatedUser.id));
    setActiveModule('dashboard');
    setLoginAccessBanner(true);
  };

  const handleUpdateUser = (updatedUser: UserTenant) => {
    setUser(updatedUser);
    handleLanguageChange(updatedUser.language);
    setStats(getDashboardStats(updatedUser.id));
  };

  const handleSignOut = () => {
    if (user) {
      removeActiveSession(user.id, user.email);
    }
    setActiveUser(null);
    setUser(null);
    setStats(null);
    setLoginAccessBanner(false);
  };

  const handleAppRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      // 1. Force-refresh global and tenant isolations from cloud database
      await pullServerSync(true);
      initializeDatabase();

      // 2. Query fresh database stats, user profile, and chats
      if (user) {
        const tenantsList = getTenants();
        const freshUser = tenantsList.find(t => t.id === user.id);
        if (freshUser) {
          setUser(freshUser);
          setActiveUser(freshUser);
          setLang(normalizeLang(freshUser.language));
        }
        setStats(getDashboardStats(user.id));

        const allChats = getSupportChats();
        setChatMessages(allChats);
        const myLower = (freshUser?.email || user.email || '').trim().toLowerCase();
        setUnreadChatCount(
          allChats.filter(msg => (msg.receiverEmail || '').trim().toLowerCase() === myLower && !msg.isRead).length
        );
        updateActiveSession(user.id, user.email, user.companyName, activeModule, undefined, undefined, undefined, true);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('db-update'));
      }
    } catch (err) {
      console.error("App pull/refresh error:", err);
    } finally {
      // Small tactile delay to let the animation spin nicely
      setTimeout(() => {
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      }, 650);
    }
  }, [user, activeModule]);

  const pullRefreshEnabled = Boolean(
    !loadingSync &&
    user &&
    stats &&
    !showGuestUpgradeModal &&
    !isChatOpen &&
    !showPlAdvisor &&
    !isSidebarOpen &&
    !toastFullScreenPdf &&
    !(user.isApproved === false && (user.email || '').toLowerCase() !== 'irfanksaeed@gmail.com')
  );

  const {
    pullDistance,
    isPulling,
    isReadyToRefresh,
    justCompleted: pullRefreshJustCompleted,
  } = usePullToRefresh({
    enabled: pullRefreshEnabled,
    isRefreshing,
    onRefresh: handleAppRefresh,
    scrollContainerRef: mainScrollRef,
    threshold: 56,
    maxPull: 92,
  });

  // Never allow non-Super-Admin users to stay on the admin module
  useEffect(() => {
    if (activeModule === 'admin' && (!user || !isSuperAdminEmail(user.email))) {
      setActiveModule('dashboard');
    }
  }, [activeModule, user?.email]);

  // Loading overlay while completing negotiation with central store
  if (loadingSync) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center font-sans tracking-tight text-slate-100 p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="text-center space-y-6 max-w-md w-full px-6 py-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl relative overflow-hidden"
        >
          {syncError && (
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500 animate-pulse" />
          )}

          <div className="relative flex justify-center">
            {syncError ? (
              <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-amber-400" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="font-extrabold text-lg text-white">
              {syncError ? "Secure Cloud Sync Interrupted" : "Connecting Secure Cloud"}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {syncError 
                ? "The secure network link timed out or is temporarily unavailable. Your local work is safely cached and fully operational."
                : "Negotiating ERP records and merchant isolation..."
              }
            </p>
            {syncError && (
              <p className="text-[11px] font-mono text-amber-500 bg-amber-500/5 py-1 px-3 rounded-md inline-block max-w-full truncate mt-1">
                {syncError}
              </p>
            )}
          </div>

          {syncError ? (
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => initAndSync(true)}
                className="flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-750 active:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold font-sans transition-all duration-150 border border-slate-700/50 shadow-sm cursor-pointer"
              >
                Proceed Offline (Local Cache)
              </button>
              <button
                onClick={() => initAndSync(false)}
                disabled={isRetrying}
                className="flex-1 py-2.5 px-4 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white disabled:opacity-50 rounded-xl text-xs font-bold font-sans shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20 active:scale-[0.98] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isRetrying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                Retry Connection
              </button>
            </div>
          ) : null}
        </motion.div>
      </div>
    );
  }

  // If a customer is logged in, verify live approval, block, & expiration state before rendering Portal
  if (activeCustomer && customerTenant) {
    const liveCust = activeCustomer.id.startsWith('guest-')
      ? activeCustomer
      : getCustomersGlobal().find(c => c.id === activeCustomer.id) || activeCustomer;

    if (liveCust.isBlocked || liveCust.isApproved === false || isCustomerAccessExpired(liveCust)) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full glass p-8 rounded-3xl border border-rose-500/30 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto text-3xl border border-rose-500/30">
              {liveCust.isApproved === false ? '⏳' : isCustomerAccessExpired(liveCust) ? '⏰' : '🚫'}
            </div>
            <h2 className="text-xl font-black text-white">
              {liveCust.isApproved === false
                ? 'Customer Registration Pending Approval'
                : isCustomerAccessExpired(liveCust)
                ? 'Customer Access Duration Expired'
                : 'Customer Account Blocked'}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {liveCust.isApproved === false
                ? 'Your account is waiting for administrator/merchant approval before portal access is enabled.'
                : isCustomerAccessExpired(liveCust)
                ? `Your granted portal access expired (${liveCust.accessExpiresAt}). Please contact the administrator to extend your time.`
                : 'Your customer portal access has been blocked by the administrator.'}
            </p>
            {blockedCheckMsg && (
              <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-3 py-2 rounded-xl text-xs font-bold">
                {blockedCheckMsg}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={isCheckingAccessStatus}
                onClick={async () => {
                  setIsCheckingAccessStatus(true);
                  setBlockedCheckMsg('');
                  await pullServerSync();
                  const refreshed = getCustomersGlobal().find(c => c.id === activeCustomer.id);
                  setIsCheckingAccessStatus(false);
                  if (refreshed && !refreshed.isBlocked && refreshed.isApproved !== false && !isCustomerAccessExpired(refreshed)) {
                    setBlockedCheckMsg('');
                    setActiveCustomer(refreshed);
                  } else {
                    if (refreshed) setActiveCustomer(refreshed);
                    setBlockedCheckMsg('🚫 Portal access is still blocked/restricted.');
                  }
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 disabled:opacity-60 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                {isCheckingAccessStatus ? 'Checking...' : '🔄 Re-check Status'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBlockedCheckMsg('');
                  setActiveCustomer(null);
                  setCustomerTenant(null);
                  setInitialInvoiceId(null);
                }}
                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                ← Return to Login
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        <CustomerPortal 
          customer={liveCust} 
          merchant={customerTenant} 
          initialInvoiceId={initialInvoiceId}
          onSignOut={() => {
            removeActiveSession(liveCust.id, liveCust.email);
            setActiveCustomer(null);
            setCustomerTenant(null);
            setInitialInvoiceId(null);
          }} 
        />
        {renderPdfReadyToast()}
        <OfflineIndicator language={lang} />
      </>
    );
  }

  if (!user || !stats) {
    return (
      <AuthScreen 
        onAuthSuccess={handleAuthSuccess} 
        onCustomerAuthSuccess={(customer, tenant) => {
          setActiveCustomer(customer);
          setCustomerTenant(tenant);
          handleLanguageChange(tenant.language);
        }}
        initialLanguage={lang}
        onLanguageChange={handleLanguageChange}
      />
    );
  }

  const checkTimeRestriction = () => {
    if (user.allowedHoursStart && user.allowedHoursEnd) {
      try {
        const now = new Date();
        const currentMin = now.getHours() * 60 + now.getMinutes();
        
        const [sh, sm] = user.allowedHoursStart.split(':').map(Number);
        const [eh, em] = user.allowedHoursEnd.split(':').map(Number);
        
        const startMin = sh * 60 + sm;
        const endMin = eh * 60 + em;
        
        if (startMin <= endMin) {
          return currentMin < startMin || currentMin > endMin;
        } else {
          // Overnight window support
          return currentMin > endMin && currentMin < startMin;
        }
      } catch (e) {
        console.error('Time parsing error:', e);
      }
    }
    return false;
  };

  // Super Admin Approval Pending Screen for regular tenants
  if (user && user.isApproved === false && user.email.toLowerCase() !== 'irfanksaeed@gmail.com') {
    const waApprovalMsg = encodeURIComponent(
      `Salam Super Admin Irfan Saeed!\n\nI have registered my business on Biz Suite ERP and require account approval for entry.\n\n🏢 Business: ${user.companyName}\n✉️ Email: ${user.email}\n📱 Phone: ${user.phone || 'N/A'}\n🆔 Account ID: ${user.id}\n\nPlease review and approve my account in the Admin Console. Thank you!`
    );

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="max-w-lg w-full glass p-6 sm:p-8 rounded-3xl border border-amber-500/40 text-center space-y-6 shadow-2xl relative overflow-hidden"
        >
          {/* Top highlight bar */}
          <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 animate-pulse" />

          <div className="w-18 h-18 rounded-3xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-4xl border border-amber-500/40 shadow-inner">
            ⏳
          </div>

          <div className="space-y-2">
            <span className="px-3 py-1 bg-amber-500/10 text-amber-300 border border-amber-500/30 rounded-full text-xs font-mono font-black uppercase tracking-wider">
              🔒 Super Admin Review Required
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Business Registration Pending Approval
            </h2>
            <p className="text-sm text-amber-300 font-bold font-urdu leading-relaxed">
              آپ کی بزنس رجسٹریشن سپر ایڈمن (عرفان سعید) کی منظوری کے لیے زیر التواء ہے
            </p>
          </div>

          <div className="bg-slate-950/80 p-4 sm:p-5 rounded-2xl border border-white/10 text-xs text-slate-300 space-y-2.5 text-left font-mono">
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <span className="text-slate-400 font-sans">Business Name:</span>
              <span className="text-white font-bold">{user.companyName}</span>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <span className="text-slate-400 font-sans">Registered Email:</span>
              <span className="text-indigo-300 font-bold select-all">{user.email}</span>
            </div>
            {user.phone && (
              <div className="flex justify-between border-b border-white/5 pb-1.5">
                <span className="text-slate-400 font-sans">Contact Phone:</span>
                <span className="text-emerald-400 font-bold">{user.phone}</span>
              </div>
            )}
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <span className="text-slate-400 font-sans">Access Status:</span>
              <span className="text-amber-400 font-black uppercase">Pending Approval Gate</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-sans">Allotted Time / مقررہ وقت:</span>
              <span className="text-indigo-300 font-bold">
                {user.subscriptionExpiry ? `Valid until ${user.subscriptionExpiry.split('T')[0]}` : 'Pending Admin Allocation'}
              </span>
            </div>
            
            <p className="text-[11.5px] text-slate-400 font-sans leading-relaxed pt-2 border-t border-white/5">
              Security Protocol Notice: Every new business registration is reviewed by Super Admin Irfan Saeed. Once approved in the Admin Console, your account will be immediately active.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <button
              onClick={async () => {
                try {
                  await pullServerSync();
                } catch (e) {}
                const refreshed = getTenants().find(t => t.id === user.id);
                if (refreshed && refreshed.isApproved) {
                  setActiveUser(refreshed);
                  setUser(refreshed);
                  setLang(normalizeLang(refreshed.language));
                  setStats(getDashboardStats(refreshed.id));
                  setActiveModule('dashboard');
                } else {
                  setStatusNotice({ type: 'warning', text: uiText.pendingToast });
                }
              }}
              className="w-full py-3.5 bg-gradient-to-r from-indigo-600 via-indigo-500 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-black rounded-xl text-xs uppercase tracking-wider transition shadow-xl shadow-indigo-950/50 cursor-pointer flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4 text-indigo-200" />
              <span>🔄 Check Approval Status / منظوری کا اسٹیٹس چیک کریں</span>
            </button>

            <a
              href={`https://wa.me/?text=${waApprovalMsg}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-emerald-950/40 flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4 text-emerald-100" />
              <span>💬 Message Super Admin on WhatsApp</span>
            </a>

            <a
              href={`mailto:irfanksaeed@gmail.com?subject=${encodeURIComponent(`Biz Suite Registration Approval - ${user.companyName}`)}&body=${encodeURIComponent(`Salam Irfan Saeed,\n\nPlease approve my business registration on Biz Suite ERP:\n\nBusiness: ${user.companyName}\nEmail: ${user.email}\nPhone: ${user.phone || 'N/A'}\nID: ${user.id}\n\nThank you!`)}`}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-850 text-indigo-300 hover:text-white font-bold rounded-xl text-xs uppercase tracking-wider transition border border-indigo-500/20 flex items-center justify-center gap-2"
            >
              <Mail className="w-4 h-4 text-indigo-400" />
              <span>✉️ Email Super Admin (irfanksaeed@gmail.com)</span>
            </a>

            <button
              onClick={handleSignOut}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white font-bold rounded-xl text-xs transition cursor-pointer border border-white/5"
            >
              ← Log Out / واپس لاگ ان پر جائیں
            </button>
          </div>
        </motion.div>
        {renderStatusNotice()}
      </div>
    );
  }

  const isBanned = user.isActive === false;
  const suspendEndMs = user.tempSuspendedUntil
    ? (user.tempSuspendedUntil.includes('T')
        ? new Date(user.tempSuspendedUntil).getTime()
        : new Date(user.tempSuspendedUntil + 'T23:59:59').getTime())
    : 0;
  const isSuspended = !!(user.tempSuspendedUntil && !Number.isNaN(suspendEndMs) && suspendEndMs > Date.now());
  const isTimeRestricted = checkTimeRestriction();
  
  const isCurrentlyBlocked = user.email.toLowerCase() !== 'irfanksaeed@gmail.com' && (isBanned || isSuspended || isTimeRestricted);

  if (isCurrentlyBlocked) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center font-sans tracking-tight text-slate-100 p-6 selection:bg-rose-500 selection:text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(244,63,94,0.06),transparent_60%)] pointer-events-none" />
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="w-full max-w-lg bg-slate-900 border border-rose-500/30 rounded-3xl p-8 shadow-2xl space-y-8 relative overflow-hidden"
        >
          {/* Neon Alert Border Ring */}
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500" />
          
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shadow-inner">
              <ShieldAlert className="w-8 h-8 animate-pulse" />
            </div>
            
            <div className="space-y-2">
              <h2 className="font-extrabold text-xl text-white tracking-tight">
                {isBanned && "Account Blocked / اکاؤنٹ بلاک ہے"}
                {isSuspended && "Account Temporarily Suspended"}
                {isTimeRestricted && "Access Hours Restricted"}
              </h2>
              <p className="text-xs text-rose-400 font-medium">
                آپ کا اکاؤنٹ سپر ایڈمن کی جانب سے بلاک یا معطل کر دیا گیا ہے
              </p>
            </div>
          </div>

          <div className="bg-slate-950/60 p-5 rounded-2xl border border-rose-500/10 space-y-4">
            <h3 className="text-[10px] font-bold text-rose-300 uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> Rule Enforcement Details / تفصیلات
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isBanned && "Your business subscription has been blocked by Super Admin. All read/write privileges are locked until unlocked by administration."}
              {isSuspended && `Your account accessibility has been suspended temporarily. Access will automatically restore after the suspension period ends on: ${user.tempSuspendedUntil!.split('T')[0]}.`}
              {isTimeRestricted && `Security rules permit active terminal operations strictly between daily window: ${user.allowedHoursStart} and ${user.allowedHoursEnd}. Your device terminal is currently outside permitted hours.`}
            </p>
          </div>

          {blockedCheckMsg && (
            <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-4 py-2.5 rounded-xl text-xs font-bold text-center">
              {blockedCheckMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              disabled={isCheckingAccessStatus}
              onClick={async () => {
                setIsCheckingAccessStatus(true);
                setBlockedCheckMsg('');
                await pullServerSync();
                const refreshed = getTenants().find(t => t.id === user.id);
                setIsCheckingAccessStatus(false);
                if (refreshed) {
                  setActiveUser(refreshed);
                  setUser(refreshed);
                  const stillSusp = !!(
                    refreshed.tempSuspendedUntil &&
                    (refreshed.tempSuspendedUntil.includes('T')
                      ? new Date(refreshed.tempSuspendedUntil).getTime()
                      : new Date(refreshed.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
                  );
                  if (refreshed.isActive === false || stillSusp) {
                    setBlockedCheckMsg('🚫 Account is still blocked/suspended by Super Admin.');
                  }
                } else {
                  setBlockedCheckMsg('🚫 Account record could not be verified.');
                }
              }}
              className="flex-1 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 disabled:opacity-60 font-extrabold text-xs text-white uppercase tracking-wider text-center rounded-xl transition shadow-lg cursor-pointer"
            >
              {isCheckingAccessStatus ? 'Checking...' : '🔄 Re-check Status / اسٹیٹس چیک کریں'}
            </button>
            <button
              type="button"
              onClick={() => {
                setBlockedCheckMsg('');
                handleSignOut();
              }}
              className="px-6 py-3 bg-slate-800 hover:bg-slate-700 font-bold text-xs text-slate-300 rounded-xl transition border border-white/5 uppercase tracking-wider cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // 24-Hour Guest Pass Expiration Screen
  if (user && isGuestPassExpired(user)) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full glass p-8 rounded-3xl border border-amber-500/30 text-center space-y-5 shadow-2xl relative overflow-hidden"
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-3xl border border-amber-500/30">
            ⏱️
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black text-white tracking-tight">
              24-Hour Guest Pass Expired
            </h2>
            <p className="text-xs text-amber-300 font-medium">
              آپ کا 24 گھنٹے کا وزٹ ٹرائل پاس ختم ہو چکا ہے
            </p>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            This temporary 24-hour sandbox trial has concluded. To keep all your created invoices, items, and sales records and get permanent access, submit an upgrade request for Super Admin permission.
          </p>

          {user.guestUpgradeRequested ? (
            <div className="bg-amber-950/60 border border-amber-500/40 p-4 rounded-2xl text-left space-y-2">
              <div className="text-xs font-black text-amber-300 flex items-center gap-2">
                <span className="animate-spin">⏳</span> Upgrade Request Pending Approval
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                آپ کی درخواست سپر ایڈمن (عرفان سعید) کو موصول ہو چکی ہے۔ جیسے ہی ایڈمن منظور کریں گے، آپ کا اکاؤنٹ فوراً مستقل ہو جائے گا۔
              </p>
              <button
                onClick={() => {
                  const refreshed = getTenants().find(t => t.id === user.id);
                  if (refreshed && (!refreshed.isGuestPass || (refreshed.guestExpiresAt && new Date(refreshed.guestExpiresAt).getTime() > Date.now()))) {
                    setActiveUser(refreshed);
                    setUser(refreshed);
                    setStatusNotice({ type: 'success', text: uiText.approvedToast });
                  } else {
                    setStatusNotice({ type: 'warning', text: uiText.pendingToast });
                  }
                }}
                className="w-full mt-2 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
              >
                🔄 Check Approval Status / اسٹیٹس چیک کریں
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 pt-2">
              <button
                onClick={handleOpenGuestUpgradeModal}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-amber-950/40 cursor-pointer"
              >
                🌟 Request Permanent Access (مستقل رسائی کی اجازت لیں)
              </button>
              <button
                onClick={() => {
                  setActiveUser(null);
                  setUser(null);
                  window.location.href = '/?mode=register';
                }}
                className="w-full py-3 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/30 font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
              >
                🚀 Register New Workspace (نیا مستقل اکاؤنٹ بنائیں)
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setActiveUser(null);
              setUser(null);
              window.location.href = '/';
            }}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white font-bold rounded-xl text-xs transition cursor-pointer border border-white/5"
          >
            ← Return to Login Screen (لاگ اِن اسکرین پر جائیں)
          </button>
        </motion.div>
        {renderStatusNotice()}
      </div>
    );
  }

  // Tenant Subscription / Access Validity Expiration Screen
  if (user && !user.isGuestPass && isTenantAccessExpired(user)) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full glass p-8 rounded-3xl border border-rose-500/30 text-center space-y-5 shadow-2xl relative overflow-hidden"
        >
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto text-3xl border border-rose-500/30">
            ⏳
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-black text-white tracking-tight">
              Access License Period Expired
            </h2>
            <p className="text-xs text-rose-300 font-medium font-mono">
              آپ کے بزنس اکاؤنٹ کی رسائی کی مدت ختم ہو چکی ہے
            </p>
          </div>

          <div className="bg-rose-950/40 border border-rose-900/50 p-4 rounded-2xl text-left space-y-2 text-xs">
            <div className="flex justify-between items-center text-slate-300">
              <span>🏢 Business:</span>
              <strong className="text-white">{user.companyName}</strong>
            </div>
            <div className="flex justify-between items-center text-slate-300">
              <span>📧 Account:</span>
              <span className="font-mono text-slate-300">{user.email}</span>
            </div>
            <div className="flex justify-between items-center text-slate-300">
              <span>⏰ Expiry Date:</span>
              <span className="font-mono text-rose-300 font-bold">{user.subscriptionExpiry || 'Expired'}</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Your workspace access permission period granted by Super Admin has concluded. All your business records, invoices, and customers are safely preserved.
          </p>

          <div className="bg-slate-900/80 border border-slate-800 p-3.5 rounded-xl text-[11px] text-slate-400 space-y-1">
            <p className="font-bold text-indigo-300">📞 Contact Super Admin for Renewal / Extension:</p>
            <p className="text-white font-mono font-bold">irfanksaeed@gmail.com</p>
            <p className="text-[10px] text-slate-500">Irfan Saeed • Global Platform Administrator</p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              onClick={async () => {
                await pullServerSync();
                const fresh = getTenants().find(t => t.id === user.id);
                if (fresh && !isTenantAccessExpired(fresh)) {
                  setActiveUser(fresh);
                  setUser(fresh);
                } else {
                  setStatusNotice({ type: 'warning', text: uiText.expiredStillToast });
                }
              }}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40"
            >
              <RefreshCw className="w-4 h-4" />
              🔄 Refresh & Check License Status / اسٹیٹس چیک کریں
            </button>

            <button
              onClick={() => {
                setActiveUser(null);
                setUser(null);
                window.location.href = '/';
              }}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white font-bold rounded-xl text-xs transition cursor-pointer border border-white/5"
            >
              ← Return to Login Screen (لاگ اِن اسکرین پر جائیں)
            </button>
          </div>
        </motion.div>
        {renderStatusNotice()}
      </div>
    );
  }

  const safeLang = normalizeLang(lang);
  const t = translations[safeLang] || translations.en;
  const isRtl = safeLang === 'ar' || safeLang === 'ur';
  const activeUser: UserTenant = { ...user, language: safeLang };
  const accessSummary = getTenantAccessTimeSummary(activeUser, nowMs, safeLang);

  // Master menu items specification - strictly ONLY Super Admin has access to Admin Control Panel
  const isSuperAdmin = isSuperAdminEmail(user.email);
  const isAdmin = isSuperAdmin;

  // Calculate total pending registrations awaiting Super Admin decision
  const pendingApprovalsCount = isAdmin
    ? getTenants().filter(t => t.isApproved === false && !isSuperAdminEmail(t.email)).length +
      getCustomersGlobal().filter(c => c.isApproved === false).length
    : 0;

  const menuItems = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'sales', label: t.sales, icon: Receipt },
    { id: 'expenses', label: t.expenses, icon: CreditCard },
    { id: 'customers', label: t.customers, icon: Users },
    { id: 'products', label: t.products, icon: Package },
    { id: 'invoices', label: t.invoices, icon: FileText },
    { id: 'inventory', label: t.inventory, icon: Layers },
    { id: 'purchases', label: t.purchases || 'Purchases', icon: ShoppingCart },
    { id: 'reports', label: t.reports, icon: BarChart2 },
    ...(isAdmin ? [{ 
      id: 'admin', 
      label: pendingApprovalsCount > 0 ? `${t.adminPanel || 'Admin'} (${pendingApprovalsCount})` : (t.adminPanel || 'Admin Console'), 
      icon: Shield 
    }] : []),
    { id: 'settings', label: t.companySettings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none antialiased">
      {/* Pull-to-Refresh Floating Indicator */}
      {((isPulling && pullDistance > 6) || isRefreshing || pullRefreshJustCompleted) && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{
            transform: `translate(-50%, ${
              isPulling && !isRefreshing ? Math.min(72, Math.max(8, pullDistance - 6)) : 14
            }px)`,
            transition: isPulling ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
          }}
          className="fixed top-2 left-1/2 z-[155] pointer-events-none print:hidden"
        >
          <div
            className={`px-4 py-2 rounded-full border backdrop-blur-xl shadow-2xl flex items-center gap-2.5 text-xs font-extrabold ${
              pullRefreshJustCompleted
                ? 'bg-emerald-950/95 border-emerald-400/50 text-emerald-200'
                : isReadyToRefresh || isRefreshing
                ? 'bg-indigo-950/95 border-indigo-400/50 text-indigo-100'
                : 'bg-slate-900/95 border-white/15 text-slate-200'
            }`}
          >
            {pullRefreshJustCompleted ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <RefreshCw
                style={
                  !isRefreshing
                    ? { transform: `rotate(${Math.min(360, pullDistance * 4.5)}deg)` }
                    : undefined
                }
                className={`w-4 h-4 shrink-0 ${
                  isRefreshing
                    ? 'animate-spin text-indigo-300'
                    : isReadyToRefresh
                    ? 'text-indigo-300'
                    : 'text-slate-300'
                }`}
              />
            )}
            <span className="whitespace-nowrap">
              {pullRefreshJustCompleted
                ? uiText.refreshedText
                : isRefreshing
                ? uiText.refreshingText
                : isReadyToRefresh
                ? uiText.releaseToRefresh
                : uiText.pullToRefresh}
            </span>
          </div>
        </div>
      )}

      {/* Full-width administrative master impersonation banner */}
      {impersonatingFrom && (
        <div className="bg-gradient-to-r from-amber-600 to-amber-700 text-slate-950 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-[11px] font-black shadow-xl select-text sticky top-0 z-30 animate-pulse border-b border-amber-500/20">
          <div className="flex items-center gap-1.5 leading-none">
            <span className="text-[13px] shrink-0">⚠️</span>
            <span>
              IMPERSONATOR MODE: Viewing workspace of <span className="underline font-black">{user.companyName}</span> ({user.email}). Standard isolations apply.
            </span>
          </div>
          <button
            onClick={handleStopImpersonating}
            className="px-3 py-1 bg-slate-950 hover:bg-slate-900 text-amber-300 font-extrabold rounded-md text-[9px] uppercase tracking-wider transition cursor-pointer"
          >
            ← Close & Safe Return
          </button>
        </div>
      )}

      {/* Universal Multi-Tenant Access Validity & Countdown Bar (Visible for ALL tenants) */}
      {!impersonatingFrom && (
        <div
          className={`border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 text-[11px] font-bold select-text sticky top-0 z-30 shadow-lg ${
            user.isGuestPass
              ? 'bg-gradient-to-r from-amber-950 via-slate-900 to-indigo-950 border-amber-500/30'
              : accessSummary.tone === 'rose'
              ? 'bg-gradient-to-r from-rose-950/90 via-slate-900 to-slate-950 border-rose-500/35'
              : accessSummary.tone === 'amber'
              ? 'bg-gradient-to-r from-amber-950/80 via-slate-900 to-slate-950 border-amber-500/30'
              : 'bg-gradient-to-r from-slate-900 via-indigo-950/70 to-slate-900 border-indigo-500/25'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider shrink-0 ${
                user.isGuestPass
                  ? 'bg-amber-500 text-slate-950'
                  : accessSummary.status === 'permanent'
                  ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                  : accessSummary.tone === 'rose'
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                  : accessSummary.tone === 'amber'
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
              }`}
            >
              {accessSummary.badgeLabel}
            </span>

            <span className="text-xs flex items-center gap-1.5 text-slate-200">
              <Clock className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span className="text-slate-300">
                {uiText.accessTimeLabel}
              </span>
              <span className="text-white font-mono font-black">{accessSummary.remainingText}</span>
            </span>

            {accessSummary.hasSpecificExpiry && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-indigo-200 bg-slate-950/60 border border-white/10 px-2 py-0.5 rounded-md">
                {uiText.validUntilLabel} {accessSummary.validUntilText}
              </span>
            )}

            {accessSummary.dailyHoursText && (
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-mono text-cyan-300 bg-cyan-950/40 border border-cyan-500/25 px-2 py-0.5 rounded-md">
                🕒 {uiText.dailyWindowLabel} {accessSummary.dailyHoursText}
              </span>
            )}

            {user.isGuestPass && user.guestUpgradeRequested && (
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1.5 animate-pulse">
                <span>⏳</span> {uiText.pendingUpgradeBadge}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user.isGuestPass ? (
              <>
                {user.guestUpgradeRequested ? (
                  <button
                    onClick={() => {
                      const refreshed = getTenants().find(t => t.id === user.id);
                      if (refreshed && !refreshed.isGuestPass) {
                        setActiveUser(refreshed);
                        setUser(refreshed);
                        setStatusNotice({ type: 'success', text: uiText.approvedToast });
                      } else {
                        setStatusNotice({ type: 'warning', text: uiText.pendingToast });
                      }
                    }}
                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-lg text-[10px] uppercase tracking-wider transition shadow-md cursor-pointer"
                  >
                    {uiText.checkApprovalBtn}
                  </button>
                ) : (
                  <button
                    onClick={handleOpenGuestUpgradeModal}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-lg text-[10px] uppercase tracking-wider transition shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🌟</span> {uiText.requestPermanentBtn}
                  </button>
                )}

                <button
                  onClick={() => {
                    setActiveUser(null);
                    setUser(null);
                    window.location.href = '/?mode=register';
                  }}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold rounded-lg text-[10px] uppercase tracking-wider transition cursor-pointer border border-white/5"
                  title={uiText.newWorkspaceTitle}
                >
                  {uiText.newWorkspaceBtn}
                </button>
              </>
            ) : (
              <>
                <span className="hidden md:inline-block text-[10px] font-mono text-slate-400">
                  {uiText.tenantLabel} <strong className="text-slate-200">{user.companyName}</strong>
                </span>
                {!isAdmin && accessSummary.status === 'limited' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsChatOpen(true);
                      if (!chatText.trim()) {
                        setChatText(uiText.extendChatPrefill(user.companyName, user.email));
                      }
                    }}
                    className="px-2.5 py-1 bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold rounded-lg text-[10px] uppercase tracking-wider transition cursor-pointer flex items-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>{uiText.extendTimeBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleActivateAndOpenPlAdvisor}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                    plAdvisorDisabled
                      ? 'bg-slate-800/80 hover:bg-indigo-600 text-slate-300 hover:text-white border-white/10'
                      : stats && stats.profit < 0
                      ? 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border-rose-400/35'
                      : 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 border-emerald-400/35'
                  }`}
                  title={plAdvisorDisabled ? uiText.activatePlTitle : uiText.viewPlTitle}
                >
                  <span>{plAdvisorDisabled ? uiText.activatePlBtn : stats && stats.profit < 0 ? uiText.lossAlertBtn : uiText.profitAlertBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAppRefresh}
                  disabled={isRefreshing}
                  className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold border border-white/10 transition cursor-pointer flex items-center gap-1 disabled:opacity-50"
                  title={uiText.syncTitle}
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{uiText.syncBtn}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 1. Mobile top header bar */}
      <header className="lg:hidden bg-slate-900/95 border-b border-slate-800 px-4 py-3 flex items-center justify-between sticky top-0 z-30 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          <Building2 className="w-5 h-5 text-indigo-400 shrink-0" />
          <span className="font-extrabold tracking-tight text-white text-sm truncate max-w-[120px]">
            {user.companyName}
          </span>
          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-950/70 border border-indigo-500/30 text-indigo-200 shrink-0">
            {accessSummary.compactText}
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Super Admin Pending Approvals Notification Badge on Mobile Header */}
          {isAdmin && pendingApprovalsCount > 0 && (
            <button
              onClick={() => setActiveModule('admin')}
              className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[10px] font-black uppercase tracking-wider animate-bounce flex items-center gap-1 cursor-pointer shadow-lg"
              title={uiText.pendingApprovalsTitle}
            >
              <span>⏳</span>
              <span>{uiText.pendingCountBadge(pendingApprovalsCount)}</span>
            </button>
          )}

          {/* Quick Stats Summary on Header */}
          <span className="hidden sm:inline-block text-[10px] text-indigo-300 font-mono px-2 py-0.5 bg-indigo-950/50 rounded border border-indigo-900/40">
            {stats.lowStockCount > 0 ? uiText.alertsStockBadge(stats.lowStockCount) : uiText.healthyStockBadge}
          </span>
          
          {/* Mobile Language Switcher */}
          <select
            value={lang}
            onChange={(e) => handleLanguageChange(e.target.value as Language)}
            className="bg-slate-800 text-slate-200 border border-slate-700/80 rounded-lg px-1.5 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-sm"
            title={uiText.switchLanguageTitle}
          >
            {APP_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.flag} {l.label}
              </option>
            ))}
          </select>

          <PWAInstallButton language={safeLang} compact />

          <button
            onClick={handleAppRefresh}
            disabled={isRefreshing}
            className="p-2 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/25 text-indigo-300 rounded-lg cursor-pointer disabled:opacity-50 transition-all flex items-center justify-center shrink-0"
            title={uiText.refreshAppTitle}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
          </button>

          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg cursor-pointer"
          >
            {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main split viewport layout */}
      <div className="flex-1 flex flex-row relative">
        
        {/* 2. Sidebar Layout panel (Collapsible on mobile via drawer, fixed on desktop) */}
        <aside 
          className={`
            fixed lg:static inset-y-0 ${isRtl ? 'right-0' : 'left-0'} lg:translate-x-0 w-64 sidebar-gradient flex flex-col justify-between z-50 duration-300 transform
            ${isSidebarOpen ? 'translate-x-0' : isRtl ? 'translate-x-[260px]' : '-translate-x-[260px]'}
          `}
        >
          {/* Brand area */}
          <div>
            <div className="p-5 border-b border-indigo-500/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl accent-gradient flex items-center justify-center shadow-lg shrink-0">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <div className="truncate">
                  <h1 className="font-bold text-base text-white tracking-tight leading-none">OmniSuite</h1>
                  <span className="text-[9px] text-slate-350/60 font-mono tracking-wider">PRO ERP TENANT</span>
                </div>
              </div>
              <button 
                onClick={() => setIsSidebarOpen(false)}
                className="lg:hidden p-1.5 bg-white/5 hover:bg-white/15 text-slate-300 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Menu List */}
            <nav className="p-4 space-y-1.5 overflow-y-auto max-h-[70vh]">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveModule(item.id);
                      setIsSidebarOpen(false);
                    }}
                    className={`
                      w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 cursor-pointer
                      ${isActive 
                        ? 'active-nav text-white' 
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }
                      ${isRtl ? 'flex-row-reverse text-right border-l-0 border-r-4' : 'text-left'}
                    `}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-300' : 'text-slate-400'}`} />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.id === 'admin' && pendingApprovalsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] animate-pulse">
                        ⏳ {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quick 5-Language Switcher */}
          <div className="px-4 py-2 border-t border-indigo-500/10">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                <Globe className="w-3 h-3 text-indigo-400" />
                <span>
                  {lang === 'ar' ? 'اللغة' : lang === 'ur' ? 'زبان منتخب کریں' : lang === 'bn' ? 'ভাষা নির্বাচন' : lang === 'hi' ? 'भाषा चुनें' : 'Language'}
                </span>
              </span>
              <span className="text-[9px] font-mono font-bold text-indigo-300 uppercase">{lang}</span>
            </div>
            <div className="grid grid-cols-5 gap-1 bg-slate-950/60 p-1 rounded-xl border border-white/5">
              {APP_LANGUAGES.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => handleLanguageChange(opt.id)}
                  title={`${opt.flag} ${opt.label} (${opt.nativeName})`}
                  className={`flex flex-col items-center justify-center py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    lang === opt.id
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="text-sm leading-none">{opt.flag}</span>
                  <span className="text-[8px] font-bold mt-0.5 uppercase tracking-tighter">{opt.id}</span>
                </button>
              ))}
            </div>
          </div>

          {/* User profile & Sign out */}
          <div className="p-4 border-t border-indigo-500/10 space-y-3 bg-white/3">
            <div className="glass rounded-xl p-3 flex items-center gap-3 border-indigo-500/20">
              <div className="w-8 h-8 rounded-full bg-indigo-500/30 border border-indigo-400/30 text-white flex items-center justify-center font-bold text-xs uppercase shadow-sm shrink-0">
                {(user.email || 'US').substring(0, 2).toUpperCase()}
              </div>
              <div className="truncate text-xs flex-1 min-w-0">
                <p className="font-bold text-white leading-none truncate">{user.companyName || 'Workspace'}</p>
                <p className="text-[9px] text-indigo-300/80 uppercase tracking-tighter mt-1 font-mono">TENANT ID: #{(user.id || '').substring(0, 6)}</p>
                <p className="text-[10px] text-emerald-300 font-mono font-bold mt-1 truncate">
                  {accessSummary.compactText}{accessSummary.hasSpecificExpiry ? ` • ${accessSummary.validUntilText.split(' ')[0]}` : ''}
                </p>
              </div>
            </div>

            <PWAInstallButton language={safeLang} fullWidth />

            <button
              onClick={handleAppRefresh}
              disabled={isRefreshing}
              className={`
                w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-950/30 hover:bg-indigo-900/40 text-indigo-300 hover:text-white block text-xs font-bold rounded-xl border border-indigo-500/20 shadow-md shadow-indigo-950/25 transition-all cursor-pointer disabled:opacity-50
                ${isRtl ? 'flex-row-reverse' : ''}
              `}
              title={uiText.refreshAppTitle}
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 text-indigo-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? uiText.refreshingText : uiText.refreshEntireApp}</span>
            </button>

            <button
              onClick={handleSignOut}
              className={`
                w-full flex items-center justify-center gap-2 px-3 py-2 bg-white/5 hover:bg-rose-950/20 hover:text-rose-400 text-slate-300 block text-xs font-bold rounded-xl border border-white/5 transition cursor-pointer
                ${isRtl ? 'flex-row-reverse' : ''}
              `}
            >
              <LogOut className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </aside>

        {/* Modal Backdrop overlay for mobile sidebar */}
        {isSidebarOpen && (
          <div 
            className="lg:hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-35"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* 3. Main Workspace content display area */}
        <main
          ref={mainScrollRef}
          style={
            pullDistance > 0
              ? {
                  transform: `translateY(${Math.round(pullDistance * 0.45)}px)`,
                  transition: isPulling ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }
              : undefined
          }
          className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto w-full overflow-y-auto pb-24 lg:pb-8"
        >
          {loginAccessBanner && (
            <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-emerald-950/70 border border-indigo-500/40 shadow-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-white">
                    {uiText.welcomeAccessPrefix(user.companyName)}{' '}
                    <span className="text-emerald-300 font-mono">{accessSummary.remainingText}</span>
                  </p>
                  <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                    {accessSummary.badgeLabel}
                    {accessSummary.hasSpecificExpiry ? ` • ${uiText.validUntilLabel} ${accessSummary.validUntilText}` : ''}
                    {accessSummary.dailyHoursText ? ` • ${uiText.dailyHoursLabel} ${accessSummary.dailyHoursText}` : ''}
                    {` • ${uiText.workspaceLabel} ${user.id}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoginAccessBanner(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
                aria-label={uiText.dismissNotice}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.15 }}
            >
              {user.bannedModules?.includes(activeModule) && !isSuperAdmin ? (
                <div className="bg-slate-900 border border-amber-500/20 rounded-3xl p-10 flex flex-col items-center text-center space-y-6 max-w-2xl mx-auto shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-amber-500 to-yellow-500" />
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shadow-inner">
                    <Lock className="w-8 h-8 animate-pulse" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-extrabold text-lg text-white tracking-tight">Access Restricted</h2>
                    <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
                      Your business subscription plan has restricted access to this module. Please contact your system administrator (Irfan) to revise billing parameters and permissions.
                    </p>
                  </div>
                  <button 
                    onClick={() => setActiveModule('dashboard')}
                    className="px-6 py-2 bg-slate-800 hover:bg-slate-755 text-xs font-bold text-slate-200 rounded-xl transition border border-white/5 cursor-pointer"
                  >
                    Return to Dashboard
                  </button>
                </div>
              ) : (
                <>
                  {activeModule !== 'dashboard' && (
                    <div className={`mb-5 flex ${isRtl ? 'justify-end animate-fade-in' : 'justify-start animate-fade-in'}`}>
                      <button
                        onClick={() => setActiveModule('dashboard')}
                        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/30 text-xs font-semibold text-slate-300 hover:text-indigo-400 hover:bg-slate-800/50 transition-all cursor-pointer shadow-md shadow-slate-950/30 ${isRtl ? 'flex-row-reverse' : ''}`}
                        type="button"
                      >
                        <span className="text-sm font-semibold">←</span>
                        <span>{lang === 'ur' ? 'ڈیش بورڈ پر واپس جائیں' : lang === 'ar' ? 'العودة للوحة التحكم' : lang === 'bn' ? 'ড্যাশবোর্ডে ফিরে যান' : lang === 'hi' ? 'डैशबोर्ड पर वापस जाएं' : 'Back to Dashboard'}</span>
                      </button>
                    </div>
                  )}
                  {activeModule === 'dashboard' && (
                    <Dashboard
                      user={activeUser}
                      stats={stats}
                      onNavigate={setActiveModule}
                      onRefreshStats={handleRefreshStats}
                      language={lang}
                      onOpenProfitLossAdvisor={handleActivateAndOpenPlAdvisor}
                      isPlAdvisorDisabled={plAdvisorDisabled}
                    />
                  )}
                  {activeModule === 'sales' && (
                    <SalesModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'expenses' && (
                    <ExpensesModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'customers' && (
                    <CustomersModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'products' && (
                    <ProductsModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'invoices' && (
                    <InvoicesModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'inventory' && (
                    <InventoryModule user={activeUser} onRefreshStats={handleRefreshStats} onNavigate={setActiveModule} />
                  )}
                  {activeModule === 'purchases' && (
                    <PurchasesModule user={activeUser} onRefreshStats={handleRefreshStats} />
                  )}
                  {activeModule === 'reports' && (
                    <ReportsModule user={activeUser} />
                  )}
                  {activeModule === 'admin' && isAdmin && (
                    <AdminModule 
                      currentUser={activeUser} 
                      onRefreshStats={handleRefreshStats} 
                      onImpersonate={(tenant) => {
                        try {
                          localStorage.setItem('biz_suite_original_admin', JSON.stringify(activeUser));
                        } catch {}
                        const targetLang = normalizeLang(tenant.language);
                        setActiveUser(tenant);
                        setUser(tenant);
                        setLang(targetLang);
                        try {
                          localStorage.setItem('biz_suite_language', targetLang);
                        } catch {
                          // ignore
                        }
                        setStats(getDashboardStats(tenant.id));
                        setImpersonatingFrom(activeUser);
                        setActiveModule('dashboard');
                      }}
                    />
                  )}
                  {activeModule === 'settings' && (
                    <SettingsModule user={activeUser} onUpdateUser={handleUpdateUser} />
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* 4. Responsive Mobile Bottom Navigation Bar (Ultra-responsive 1-tap links for Mobile) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-slate-900/95 backdrop-blur-lg border-t border-indigo-900/50 z-40 px-2 py-1.5 flex items-center justify-around shadow-2xl safe-area-bottom">
        <button
          type="button"
          onClick={() => {
            setActiveModule('dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
            activeModule === 'dashboard'
              ? 'text-indigo-400 font-bold bg-indigo-950/70 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t.dashboard}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('sales');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
            activeModule === 'sales'
              ? 'text-indigo-400 font-bold bg-indigo-950/70 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Receipt className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t.sales}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('inventory');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
            activeModule === 'inventory'
              ? 'text-indigo-400 font-bold bg-indigo-950/70 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t.inventory}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('invoices');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
            activeModule === 'invoices'
              ? 'text-indigo-400 font-bold bg-indigo-950/70 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t.invoices}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('customers');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] ${
            activeModule === 'customers'
              ? 'text-indigo-400 font-bold bg-indigo-950/70 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] tracking-tight">{t.customers}</span>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => {
              setActiveModule('admin');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all cursor-pointer min-w-[50px] relative ${
              activeModule === 'admin'
                ? 'text-amber-400 font-bold bg-amber-950/70 border border-amber-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4 mb-0.5" />
            <span className="text-[10px] tracking-tight">{t.adminPanel || 'Admin'}</span>
            {pendingApprovalsCount > 0 && (
              <span className="absolute -top-1 right-1 w-2.5 h-2.5 rounded-full bg-amber-500 animate-bounce" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-2 rounded-xl text-slate-400 hover:text-white transition-all cursor-pointer min-w-[50px]"
          >
            <Menu className="w-4 h-4 mb-0.5" />
            <span className="text-[10px] tracking-tight">{uiText.moreLabel}</span>
          </button>
        )}
      </nav>

      {/* 4. Live Floating Chat Widget (Draggable anywhere on screen; disabled inside Super Admin's own terminal interface) */}
      {!isSuperAdmin && (
        <>
          <AnimatePresence>
            {isChatOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onClick={() => setIsChatOpen(false)}
                className="fixed inset-0 z-[61] bg-slate-950/40 backdrop-blur-[1px] touch-none select-none"
                aria-hidden="true"
              />
            )}
          </AnimatePresence>

          <motion.div
            animate={{ x: supportChatDrag.pos.x, y: supportChatDrag.pos.y }}
            transition={{ duration: 0 }}
            className={`fixed top-0 left-0 ${isChatOpen ? 'z-[62]' : 'z-[58]'}`}
          >
            <AnimatePresence>
              {isChatOpen && (() => {
                const userLower = user.email.trim().toLowerCase();
                const threadMessages = chatMessages.filter(msg => {
                  const s = (msg.senderEmail || '').trim().toLowerCase();
                  const r = (msg.receiverEmail || '').trim().toLowerCase();
                  return (s === userLower && r === 'irfanksaeed@gmail.com') ||
                         (s === 'irfanksaeed@gmail.com' && r === userLower);
                });

                return (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, x: supportChatDrag.panelOffsetX, y: supportChatDrag.panelOffsetY }}
                    animate={{ opacity: 1, scale: 1, x: supportChatDrag.panelOffsetX, y: supportChatDrag.panelOffsetY }}
                    exit={{ opacity: 0, scale: 0.92, x: supportChatDrag.panelOffsetX, y: supportChatDrag.panelOffsetY }}
                    onClick={(e) => e.stopPropagation()}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className="fixed top-0 left-0 w-80 md:w-96 max-w-[calc(100vw-20px)] h-[480px] max-h-[calc(100dvh-90px)] bg-slate-900 border border-indigo-500/20 rounded-3xl shadow-2xl flex flex-col overflow-hidden select-text overscroll-contain"
                  >
                    {/* Header */}
                    <div className="bg-slate-800 p-4 border-b border-indigo-500/10 flex items-center justify-between touch-none select-none shrink-0">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                            <MessageSquare className="w-4 h-4" />
                          </div>
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-slate-900 rounded-full animate-pulse" />
                        </div>
                        <div>
                          <h4 className="font-bold text-xs text-white">{uiText.supportDeskTitle}</h4>
                          <p className="text-[10px] text-indigo-300 font-medium">{uiText.supportDeskSubtitle}</p>
                        </div>
                      </div>
                      <button 
                        type="button"
                        onClick={() => setIsChatOpen(false)}
                        className="p-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Chat History Container */}
                    <div
                      className={`flex-1 p-4 space-y-3 flex flex-col bg-slate-950/40 overscroll-contain ${
                        threadMessages.length === 0 ? 'overflow-hidden touch-none' : 'overflow-y-auto touch-pan-y'
                      }`}
                    >
                      {threadMessages.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4 touch-none select-none">
                          <MessageSquare className="w-10 h-10 text-slate-600 stroke-[1.5]" />
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-slate-300">{uiText.noMessagesTitle}</p>
                            <p className="text-[10px] text-slate-500 leading-normal max-w-[200px] mx-auto">
                              {uiText.noMessagesDesc}
                            </p>
                          </div>
                        </div>
                      ) : (
                        threadMessages.map((msg) => {
                          const isMe = msg.senderEmail.trim().toLowerCase() === user.email.trim().toLowerCase();
                          return (
                            <div 
                              key={msg.id}
                              className={`flex flex-col max-w-[85%] ${isMe ? 'self-end items-end' : 'self-start items-start'}`}
                            >
                              <span className="text-[8px] text-slate-500 mb-0.5 font-bold font-mono uppercase tracking-wider">
                                {isMe ? uiText.senderYou : uiText.senderAdmin}
                              </span>
                              <div 
                                className={`px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                                  isMe 
                                    ? 'bg-indigo-600 text-white rounded-tr-none shadow-md shadow-indigo-950/20' 
                                    : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'
                                }`}
                              >
                                {msg.text}
                              </div>
                              <span className="text-[8px] text-slate-600 mt-0.5 font-mono">
                                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Chat Footer */}
                    <form 
                      onSubmit={handleSendChatMessage}
                      className="p-3 bg-slate-800 border-t border-indigo-500/10 flex items-center gap-2 touch-none shrink-0"
                    >
                      <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder={uiText.typeMessagePlaceholder}
                        className="flex-1 bg-slate-900 border border-indigo-500/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/30 transition shadow-inner font-normal"
                      />
                      <button
                        type="submit"
                        className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition cursor-pointer shrink-0 shadow-lg"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </motion.div>
                );
              })()}
            </AnimatePresence>

          <motion.button
            whileHover={supportChatDrag.isDragging ? undefined : { scale: 1.05 }}
            whileTap={supportChatDrag.isDragging ? undefined : { scale: 0.95 }}
            onPointerDown={supportChatDrag.onPointerDown}
            onClick={() => {
              if (supportChatDrag.shouldSuppressClick()) return;
              setIsChatOpen(!isChatOpen);
            }}
            className={`w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center shadow-2xl relative border border-indigo-400/20 touch-none select-none ${
              supportChatDrag.isDragging ? 'cursor-grabbing scale-105 ring-2 ring-indigo-300/60' : 'cursor-grab'
            }`}
            title={uiText.supportChatTooltip}
          >
            {isChatOpen ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5 pointer-events-none" />}
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1.5 bg-rose-500 rounded-full text-[9px] font-black text-white flex items-center justify-center border-2 border-slate-950 shadow-md pointer-events-none">
                {unreadChatCount}
              </span>
            )}
          </motion.button>
          </motion.div>
        </>
      )}

      {/* 24-Hour Guest Upgrade Request Modal */}
      {showGuestUpgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-lg bg-slate-900 border border-amber-500/40 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 relative overflow-hidden max-h-[90vh] overflow-y-auto"
          >
            {/* Top golden accent line */}
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 via-indigo-500 to-amber-500" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-2xl border border-amber-500/30 shrink-0">
                  🌟
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                    Request Permanent Access Permission
                  </h3>
                  <p className="text-xs text-amber-300 font-medium">
                    سپر ایڈمن (عرفان سعید) سے مستقل اکاؤنٹ کی منظوری حاصل کریں
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuestUpgradeModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-2xl border border-white/5">
              💡 <strong>تمام ڈیٹا محفوظ رہے گا:</strong> مستقل رسائی کی منظوری کے بعد آپ کی ٹرائل کے دوران بنائی گئی تمام انوائسز، پراڈکٹس، سیلز اور کسٹمرز مستقل اکاؤنٹ میں منتقل ہو جائیں گی۔
            </p>

            {upgradeMsg && (
              <div
                className={`p-3.5 rounded-xl text-xs font-medium ${
                  upgradeMsg.type === 'success'
                    ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-950/70 border border-rose-500/40 text-rose-300'
                }`}
              >
                {upgradeMsg.text}
              </div>
            )}

            <form onSubmit={handleSubmitGuestUpgrade} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Business / Company Name (کاروبار یا دکان کا نام) *
                </label>
                <input
                  type="text"
                  required
                  value={upgradeCompanyName}
                  onChange={(e) => setUpgradeCompanyName(e.target.value)}
                  placeholder="e.g. Al-Madina Traders / Saeed Electronics"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    Permanent Login Email (ای میل) *
                  </label>
                  <input
                    type="email"
                    required
                    value={upgradeEmail}
                    onChange={(e) => setUpgradeEmail(e.target.value)}
                    placeholder="your-email@company.com"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                    WhatsApp / Phone (فون یا واٹس ایپ)
                  </label>
                  <input
                    type="text"
                    value={upgradePhone}
                    onChange={(e) => setUpgradePhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Custom Password (نیا پاس ورڈ سیٹ کریں)
                </label>
                <input
                  type="password"
                  value={upgradePassword}
                  onChange={(e) => setUpgradePassword(e.target.value)}
                  placeholder="Set your account password (optional)"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Message / Notes for Super Admin (عرفان سعید کے نام پیغام)
                </label>
                <textarea
                  rows={2}
                  value={upgradeNotes}
                  onChange={(e) => setUpgradeNotes(e.target.value)}
                  placeholder="Explain your business type or requested subscription duration..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner font-medium"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="submit"
                  disabled={upgradeSubmitting}
                  className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-amber-950/40 cursor-pointer disabled:opacity-50"
                >
                  {upgradeSubmitting ? 'Submitting Request...' : '🚀 Submit Request to Super Admin (درخواست بھیجیں)'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuestUpgradeModal(false)}
                  className="px-5 py-3 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer border border-white/5"
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* 5. Embedded Grounded AI Assistant Agent */}
      <AIAgentWidget user={activeUser} language={safeLang} />

      {/* 5b. Brief Animated Cartoon Mascot Holding Profit / Loss Status Banner */}
      <ProfitLossMascotToast
        user={activeUser}
        stats={stats}
        isVisible={showPlMascot && !showPlAdvisor}
        durationMs={6500}
        language={safeLang}
        onDismiss={handleDismissPlMascot}
        onOpenAdvisor={handleActivateAndOpenPlAdvisor}
      />

      {/* 5c. Temporary Profit / Loss & Action Plan Screen Overlay */}
      <ProfitLossAdvisor
        user={activeUser}
        stats={stats}
        isOpen={showPlAdvisor}
        language={safeLang}
        onDismissSession={handleDismissPlAdvisorSession}
        onDisableUntilActivated={handleDisablePlAdvisorUntilActivated}
        onNavigate={setActiveModule}
      />

      {/* 6. Global PDF Ready / Download / Open Fallback Toast & Status Notifications */}
      {renderPdfReadyToast()}
      {renderStatusNotice()}
      <OfflineIndicator language={safeLang} />

      {/* Embedded CSS rules for printable invoices */}
      <style>{`
        @media print {
          /* Hide standard elements during browser prints */
          body * {
            visibility: hidden;
          }
          header, aside, main > div > *:not(#printable-area), #printable-area button, .fixed {
            display: none !important;
          }
          #printable-area, #printable-area * {
            visibility: visible !important;
          }
          #printable-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            margin: 0 auto !important;
            background: white !important;
            color: black !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
}
