import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, X, Send, Bot, Loader2, ArrowRight, MessageSquare, Compass } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Language, UserTenant } from '../types';
import {
  getInvoices,
  getCustomers,
  getProducts,
  getSales,
  getExpenses,
  getPurchases,
  getCustomerReturns,
  getDashboardStats,
} from '../db';
import { currencySymbols } from '../translations';
import { getBaseAppUrl, openExternalLink } from '../utils/links';
import { useDraggablePosition } from '../utils/useDraggablePosition';
import { lockBackgroundScroll } from '../utils/scrollLock';

interface AIAgentWidgetProps {
  user: UserTenant;
  language?: Language;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  isError?: boolean;
  retryPrompt?: string;
}

function getChatApiUrl(path: string): string {
  try {
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
      return `${window.location.origin}${path}`;
    }
  } catch {}
  return path;
}

// Simple Helper to Render Markdown-like patterns (strong blocks, line breaks, list elements, custom block triggers)
function renderMarkdown(rawText: string) {
  const text = typeof rawText === 'string' ? rawText : String(rawText ?? '');
  const lines = text.split('\n');
  return lines.map((line, i) => {
    // Check for custom WA action button inline
    const actionRegex = /\[WA_ACTION:([^:]*):([^:]*):([^\]]*)\]/;
    const actionMatch = line.match(actionRegex);
    if (actionMatch) {
      const phone = actionMatch[1].trim();
      const msgEncoded = actionMatch[2].trim();
      const label = actionMatch[3].trim();
      
      const cleanPhone = phone.replace(/\D/g, '');
      let cleanMsg = '';
      try {
        cleanMsg = decodeURIComponent(msgEncoded);
      } catch (e) {
        cleanMsg = msgEncoded;
      }
      
      const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(cleanMsg)}`;
      
      return (
        <div key={i} className="my-3 flex justify-center">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-black tracking-tight px-4 py-2.5 rounded-xl shadow-lg shadow-emerald-950/40 transition-all cursor-pointer border border-emerald-500/30"
          >
            <MessageSquare className="w-4 h-4 text-white" />
            <span className="font-bold">{label}</span>
          </a>
        </div>
      );
    }

    // Check if list item
    const isListItem = line.trim().startsWith('* ') || line.trim().startsWith('- ');
    let cleanLine = line;
    if (isListItem) {
      cleanLine = line.trim().substring(2);
    }

    // Replace bold formatting (**text**)
    const boldRegex = /\*\*(.*?)\*\*/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = boldRegex.exec(cleanLine)) !== null) {
      if (match.index > lastIndex) {
        parts.push(cleanLine.substring(lastIndex, match.index));
      }
      parts.push(<strong key={match.index} className="font-bold text-white tracking-tight">{match[1]}</strong>);
      lastIndex = boldRegex.lastIndex;
    }

    if (lastIndex < cleanLine.length) {
      parts.push(cleanLine.substring(lastIndex));
    }

    if (isListItem) {
      return (
        <li key={i} className="list-disc ml-5 mb-1.5 text-xs text-slate-200 leading-relaxed">
          {parts.length > 0 ? parts : cleanLine}
        </li>
      );
    }

    if (line.trim() === '') {
      return <div key={i} className="h-2" />;
    }

    return (
      <p key={i} className="text-xs text-slate-200 leading-relaxed mb-2">
        {parts.length > 0 ? parts : cleanLine}
      </p>
    );
  });
}

export default function AIAgentWidget({ user, language }: AIAgentWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'reminders'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Outstanding Reminders filter & edit states
  const [reminderSearch, setReminderSearch] = useState('');
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null);
  const [customDraftText, setCustomDraftText] = useState('');
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const lang: Language = language || user.language || 'en';
  const isRtl = lang === 'ar' || lang === 'ur';
  const symbol = currencySymbols[user.currency] || '$';

  const {
    pos: dragPos,
    isDragging,
    onPointerDown: handleDragPointerDown,
    shouldSuppressClick,
    panelOffsetX,
    panelOffsetY,
  } = useDraggablePosition({
    storageKey: 'biz_suite_ai_widget_pos',
    buttonSize: 56,
    panelWidth: 420,
    panelHeight: 530,
    getDefaultPos: () => ({
      x: typeof window !== 'undefined' ? (isRtl ? 24 : window.innerWidth - 80) : 24,
      y: typeof window !== 'undefined' ? window.innerHeight - 152 : 24,
    }),
  });

  // Fetch real-time unpaid dues and group them by customer
  const invoices = getInvoices(user.id);
  const customers = getCustomers(user.id);
  const unpaidInvoices = invoices.filter(inv => inv.status === 'unpaid' || inv.status === 'overdue');

  const customersWithDues = customers.map(cust => {
    const custInvoices = unpaidInvoices.filter(inv => inv.customerId === cust.id);
    const totalDues = custInvoices.reduce((sum, inv) => sum + (inv.balanceDue !== undefined ? inv.balanceDue : inv.total), 0);
    return {
      customer: cust,
      invoices: custInvoices,
      totalDues
    };
  }).filter(item => item.totalDues > 0);

  const filteredReminders = customersWithDues.filter(item => {
    const term = reminderSearch.toLowerCase();
    return item.customer.name.toLowerCase().includes(term) ||
           (item.customer.phone && item.customer.phone.includes(term)) ||
           item.invoices.some(inv => inv.invoiceNumber.toLowerCase().includes(term));
  });

  const totalOutstandingSum = customersWithDues.reduce((sum, item) => sum + item.totalDues, 0);

  // Auto Scroll
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, activeTab]);

  // Prevent background page scrolling/moving when AI Chat is open (especially on mobile touch drag)
  useEffect(() => {
    if (!isOpen) return;
    return lockBackgroundScroll();
  }, [isOpen]);

  // Expand customer reminder draft text builder
  const handleToggleExpandCustomer = (customerId: string, item: typeof customersWithDues[0]) => {
    if (expandedCustomerId === customerId) {
      setExpandedCustomerId(null);
      setCustomDraftText('');
    } else {
      setExpandedCustomerId(customerId);
      const totalVal = `${symbol} ${item.totalDues.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
      const invoicesStr = item.invoices.map(inv => inv.invoiceNumber).join(', ');
      
      // Portal link for directly viewing statement / settling online
      const magicClientLink = `${getBaseAppUrl()}/?customerEmail=${encodeURIComponent(item.customer.email)}`;
      const template = activeText.waGreeting(item.customer.name, user.companyName, totalVal, invoicesStr, magicClientLink);
      
      setCustomDraftText(template);
    }
  };

  // Launch prefilled WhatsApp url
  const handleLaunchWhatsApp = (phone: string, text: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    openExternalLink(waUrl, '_blank');
  };

  // Multilingual configurations
  const textConfig: Record<Language, {
    agentTitle: string;
    agentStatus: string;
    welcome: string;
    placeholder: string;
    btnAnalyze: string;
    btnStock: string;
    btnSuggestions: string;
    btnEmail: string;
    btnNextSteps: string;
    nextStepsPill: string;
    nextStepsDetailPrompt: string;
    networkError: string;
    quotaExceededError: string;
    retry: string;
    timedOutMsg: string;
    connErrorMsg: string;
    noResponseMsg: string;
    tabAiChat: string;
    tabReminders: string;
    sandboxBadge: string;
    youLabel: string;
    aiPartnerLabel: string;
    aiThinkingLabel: string;
    analyzingText: string;
    quickGuidesLabel: string;
    duesDashboardTitle: string;
    searchPlaceholder: string;
    noSearchResults: string;
    noDues: string;
    invoiceSingular: string;
    invoicePlural: string;
    collapseBtn: string;
    reviewDraftBtn: string;
    unpaidSheetsLabel: string;
    customizeDraftLabel: string;
    markdownSupported: string;
    sendWaBtn: string;
    waTrackerTitle: string;
    waTrackerDesc: string;
    launcherTitle: string;
    waGreeting: (custName: string, companyName: string, totalVal: string, invoicesStr: string, link: string) => string;
  }> = {
    en: {
      agentTitle: 'OmniAI Business Counselor',
      agentStatus: 'ERP Advisor Active',
      welcome: 'Greetings! I am OmniAI, your virtual ERP supervisor bound securely to your business data. How can I analyze your financial records, sales transactions, active margins, or stock positions today?',
      placeholder: 'Ask OmniAI about your business health...',
      btnAnalyze: '📊 Financial Summary',
      btnStock: '🚩 Stock Positions Alert',
      btnSuggestions: '💡 Suggest Margin Improvements',
      btnEmail: '✉️ Draft Customer Reminder',
      btnNextSteps: '🧭 Full Business Audit: What Should I Do Next?',
      nextStepsPill: '🧭 Next Steps Advice',
      nextStepsDetailPrompt: 'Please review my entire business (sales, cash collections, pending receivables, expenses, purchases, customer returns, inventory levels, and product margins) and advise me clearly on what I should do next to grow profit and fix weak spots.',
      networkError: 'Unable to reach the AI assistant right now. Please try again in a moment.',
      quotaExceededError: 'Daily AI request quota has been reached for this API key. Please try again later or select a billing-enabled API key in Settings > Secrets.',
      retry: 'Retry Question',
      timedOutMsg: 'Request timed out. Please retry.',
      connErrorMsg: 'Connection error',
      noResponseMsg: 'No response generated.',
      tabAiChat: 'AI CHAT ADVISOR',
      tabReminders: 'WHATSAPP REMINDERS',
      sandboxBadge: 'Real-Time Data Sandbox Enabled',
      youLabel: 'You',
      aiPartnerLabel: 'OmniAI Partner',
      aiThinkingLabel: 'OmniAI Consulting',
      analyzingText: 'Analyzing records & drafting response...',
      quickGuidesLabel: 'Consult Quick-Analysis Guides',
      duesDashboardTitle: 'Outstanding Dues Dashboard',
      searchPlaceholder: 'Search by customer name, phone, or invoice...',
      noSearchResults: 'No matching outstanding balances found.',
      noDues: 'Excellent! No customers currently have outstanding balances.',
      invoiceSingular: 'invoice',
      invoicePlural: 'invoices',
      collapseBtn: 'Collapse ✕',
      reviewDraftBtn: 'Review Draft 📲',
      unpaidSheetsLabel: 'Unpaid invoices breakdown',
      customizeDraftLabel: 'Customize WhatsApp Message Draft',
      markdownSupported: 'Markdown supported',
      sendWaBtn: '🚀 Send reminder on WhatsApp now',
      waTrackerTitle: 'WhatsApp instant dispatch tracker:',
      waTrackerDesc: 'Select any customer with due balances above, review and customize the automated reminder draft, and launch the message! We auto-generate direct client-dashboard access links for quick verification and settlement.',
      launcherTitle: 'Open / Drag OmniAI Business Assistant',
      waGreeting: (custName, companyName, totalVal, invoicesStr, link) =>
        `Hello *${custName}*!\n\nThis is a friendly sales account reminder from *${companyName}* regarding your outstanding dues.\n\n*Total Balance:* ${totalVal}\n*Pending Invoices:* ${invoicesStr}\n\nYou can click on the secure direct statement link below to view details and pay online inside your portal:\n${link}\n\nThank you for your valued business!\n*${companyName}*`,
    },
    ur: {
      agentTitle: 'OmniAI بزنس مشیر',
      agentStatus: 'ERP اسسٹنٹ فعال ہے',
      welcome: 'خوش آمدید! میں OmniAI ہوں، آپ کا کاروباری مشیر جو آپ کے سیلز، اخراجات، انوائسز اور اسٹاک کے ریکارڈ سے منسلک ہے۔ آج میں آپ کی کیا مدد کر سکتا ہوں؟',
      placeholder: 'اپنے کاروبار کے بارے میں کوئی بھی سوال پوچھیں...',
      btnAnalyze: '📊 مالی خلاصہ',
      btnStock: '🚩 کم اسٹاک الرٹ',
      btnSuggestions: '💡 منافع بڑھانے کے مشورے',
      btnEmail: '✉️ کسٹمر یاددہانی میسج',
      btnNextSteps: '🧭 پورے بزنس کا جائزہ: آگے کیا کرنا چاہیے؟',
      nextStepsPill: '🧭 آگے کیا کریں؟ (مشورہ)',
      nextStepsDetailPrompt: 'براہِ کرم میرے پورے کاروبار (سیلز، نقد وصولی، بقایا جات، اخراجات، خریداری، واپسی، اسٹاک اور منافع کے مارجن) کا مکمل جائزہ لیں اور واضح مشورہ دیں کہ منافع بڑھانے اور کمزوریاں دور کرنے کے لیے مجھے آگے کیا کرنا چاہیے۔',
      networkError: 'چیٹ سروس سے رابطہ کرنے میں عارضی مسئلہ آیا۔ براہِ کرم دوبارہ کوشش کریں۔',
      quotaExceededError: 'اس API key کی آج کی AI درخواستوں کی حد مکمل ہو چکی ہے۔ براہِ کرم کچھ دیر بعد کوشش کریں یا Settings > Secrets میں billing فعال API key منتخب کریں۔',
      retry: 'دوبارہ کوشش کریں',
      timedOutMsg: 'درخواست کا وقت ختم ہو گیا۔ براہِ کرم دوبارہ کوشش کریں۔',
      connErrorMsg: 'کنکشن میں خرابی',
      noResponseMsg: 'کوئی جواب موصول نہیں ہوا۔',
      tabAiChat: 'AI چیٹ مشیر',
      tabReminders: 'واٹس ایپ یاددہانی',
      sandboxBadge: 'ریئل ٹائم بزنس ڈیٹا منسلک ہے',
      youLabel: 'آپ',
      aiPartnerLabel: 'OmniAI مشیر',
      aiThinkingLabel: 'OmniAI غور کر رہا ہے',
      analyzingText: 'ریکارڈ چیک اور جواب تیار کیا جا رہا ہے...',
      quickGuidesLabel: 'فوری تجزیے کے سوالات',
      duesDashboardTitle: 'بقایا جات کا ڈیش بورڈ',
      searchPlaceholder: 'کسٹمر کا نام، فون یا انوائس تلاش کریں...',
      noSearchResults: 'کوئی مماثل بقایا رقم نہیں ملی۔',
      noDues: 'بہترین! اس وقت کسی کسٹمر کے ذمے کوئی بقایا نہیں ہے۔',
      invoiceSingular: 'انوائس',
      invoicePlural: 'انوائسز',
      collapseBtn: 'بند کریں ✕',
      reviewDraftBtn: 'میسج دیکھیں 📲',
      unpaidSheetsLabel: 'غیر ادا شدہ انوائسز کی تفصیل',
      customizeDraftLabel: 'واٹس ایپ میسج میں ترمیم کریں',
      markdownSupported: 'فارمیٹنگ دستیاب ہے',
      sendWaBtn: '🚀 ابھی واٹس ایپ پر یاددہانی بھیجیں',
      waTrackerTitle: 'واٹس ایپ فوری یاددہانی ٹریکر:',
      waTrackerDesc: 'اوپر بقایا والے کسی بھی کسٹمر کو منتخب کریں، خودکار میسج چیک یا تبدیل کریں اور واٹس ایپ پر بھیجیں! کسٹمر پورٹل کا براہِ راست لنک خودکار شامل ہو جاتا ہے۔',
      launcherTitle: 'OmniAI بزنس اسسٹنٹ کھولیں / منتقل کریں',
      waGreeting: (custName, companyName, totalVal, invoicesStr, link) =>
        `السلام علیکم *${custName}*!\n\n*${companyName}* کی جانب سے آپ کے بقایا جات کے حوالے سے دوستانہ یاددہانی۔\n\n*کل بقایا رقم:* ${totalVal}\n*زیر التواء انوائسز:* ${invoicesStr}\n\nتفصیلات دیکھنے اور آن لائن ادائیگی کے لیے نیچے دیے گئے محفوظ لنک پر کلک کریں:\n${link}\n\nآپ کے اعتماد کا شکریہ!\n*${companyName}*`,
    },
    ar: {
      agentTitle: 'OmniAI المستشار المالي',
      agentStatus: 'متتبع الـ ERP نشط',
      welcome: 'مرحباً بك! أنا OmniAI، مستشارك المالي والمهني الافتراضي المرتبط ببيانات مؤسستك بشكل آمن ومغلق. كيف يمكنني مساعدتك برؤية وتلخيص أرباح مبيعاتك، المصروفات، أو حالة السلع اليوم لقراءة أداء عملك التجاري؟',
      placeholder: 'اسأل OmniAI حول أداء وتفاصيل عملك...',
      btnAnalyze: '📊 ملخص الأداء المالي والربح',
      btnStock: '🚩 تنبيهات نقص كمية المخزون',
      btnSuggestions: '💡 نصائح للتنويع وزيادة الأرباح',
      btnEmail: '✉️ صياغة بريد ومتابعة دفع العميل',
      btnNextSteps: '🧭 مراجعة العمل الكاملة: ما الخطوة التالية؟',
      nextStepsPill: '🧭 نصيحة الخطوة التالية',
      nextStepsDetailPrompt: 'يرجى مراجعة عملي بالكامل (المبيعات، التحصيل النقدي، المستحقات المعلقة، المصروفات، المشتريات، المرتجعات، المخزون، وهوامش الربح) وإعطائي نصيحة واضحة حول الخطوات التالية التي يجب أن أتخذها لزيادة الأرباح ومعالجة نقاط الضعف.',
      networkError: 'عذراً، خدمة الذكاء الاصطناعي مشغولة حالياً أو غير متصلة بالشبكة. يرجى تكرار المحاولة لاحقاً.',
      quotaExceededError: 'تم بلوغ الحد اليومي لطلبات الذكاء الاصطناعي لهذا المفتاح. يرجى المحاولة لاحقاً أو اختيار مفتاح API مفعّل عليه الفوترة من Settings > Secrets.',
      retry: 'إعادة المحاولة',
      timedOutMsg: 'انتهت مهلة الطلب. يرجى المحاولة مرة أخرى.',
      connErrorMsg: 'خطأ في الاتصال',
      noResponseMsg: 'لم يتم إنشاء رد.',
      tabAiChat: 'مستشار الدردشة الذكي',
      tabReminders: 'تذكيرات واتساب',
      sandboxBadge: 'البيانات المباشرة مفعلة',
      youLabel: 'أنت',
      aiPartnerLabel: 'شريك OmniAI',
      aiThinkingLabel: 'OmniAI يراجع البيانات',
      analyzingText: 'جاري تحليل السجلات وإعداد الرد...',
      quickGuidesLabel: 'أسئلة التحليل السريع',
      duesDashboardTitle: 'لوحة المستحقات المتبقية',
      searchPlaceholder: 'ابحث باسم العميل أو الهاتف أو الفاتورة...',
      noSearchResults: 'لم يتم العثور على أرصدة مستحقة مطابقة.',
      noDues: 'ممتاز! لا توجد مبالغ مستحقة على العملاء حالياً.',
      invoiceSingular: 'فاتورة',
      invoicePlural: 'فواتير',
      collapseBtn: 'إغلاق ✕',
      reviewDraftBtn: 'مراجعة الرسالة 📲',
      unpaidSheetsLabel: 'تفاصيل الفواتير غير المدفوعة',
      customizeDraftLabel: 'تخصيص مسودة رسالة واتساب',
      markdownSupported: 'التنسيق مدعوم',
      sendWaBtn: '🚀 إرسال التذكير عبر واتساب الآن',
      waTrackerTitle: 'متتبع الإرسال الفوري عبر واتساب:',
      waTrackerDesc: 'اختر أي عميل لديه رصيد مستحق أعلاه، وراجع أو عدّل الرسالة ثم أرسلها فوراً مع رابط البوابة المباشر للعميل.',
      launcherTitle: 'فتح / سحب مساعد OmniAI التجاري',
      waGreeting: (custName, companyName, totalVal, invoicesStr, link) =>
        `مرحباً *${custName}*!\n\nهذا تذكير ودي من *${companyName}* بخصوص المستحقات المالية.\n\n*إجمالي الرصيد:* ${totalVal}\n*الفواتير المعلقة:* ${invoicesStr}\n\nيمكنك النقر على الرابط المباشر الآمن أدناه لعرض التفاصيل والدفع عبر بوابتك:\n${link}\n\nشكراً لتعاملكم معنا!\n*${companyName}*`,
    },
    bn: {
      agentTitle: 'OmniAI বিজনেস অ্যাডভাইজর',
      agentStatus: 'ERP সহায়ক সক্রিয়',
      welcome: 'স্বাগতম! আমি OmniAI, আপনার ব্যবসার বিক্রয়, খরচ, চালান এবং স্টক ডেটার সাথে যুক্ত ভার্চুয়াল সহায়ক। আজ কীভাবে সাহায্য করতে পারি?',
      placeholder: 'আপনার ব্যবসা সম্পর্কে যেকোনো প্রশ্ন করুন...',
      btnAnalyze: '📊 আর্থিক সারসংক্ষেপ',
      btnStock: '🚩 স্টক সতর্কতা',
      btnSuggestions: '💡 লাভ বৃদ্ধির পরামর্শ',
      btnEmail: '✉️ গ্রাহক রিমাইন্ডার খসড়া',
      btnNextSteps: '🧭 সম্পূর্ণ ব্যবসা বিশ্লেষণ: এরপর কী করব?',
      nextStepsPill: '🧭 পরবর্তী পদক্ষেপের পরামর্শ',
      nextStepsDetailPrompt: 'অনুগ্রহ করে আমার সম্পূর্ণ ব্যবসা (বিক্রয়, নগদ আদায়, বকেয়া পাওনা, খরচ, ক্রয়, রিটার্ন, স্টক এবং লাভের মার্জিন) পর্যালোচনা করুন এবং লাভ বাড়াতে ও দুর্বলতা কাটাতে এরপর কী করা উচিত সে বিষয়ে স্পষ্ট পরামর্শ দিন।',
      networkError: 'এখন এআই সহায়কের সাথে সংযোগ করা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।',
      quotaExceededError: 'এই API key-এর দৈনিক AI অনুরোধের সীমা শেষ হয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন অথবা Settings > Secrets থেকে বিলিং-সক্ষম API key নির্বাচন করুন।',
      retry: 'আবার চেষ্টা করুন',
      timedOutMsg: 'অনুরোধের সময় শেষ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      connErrorMsg: 'সংযোগ ত্রুটি',
      noResponseMsg: 'কোনো উত্তর পাওয়া যায়নি।',
      tabAiChat: 'AI চ্যাট উপদেষ্টা',
      tabReminders: 'হোয়াটসঅ্যাপ রিমাইন্ডার',
      sandboxBadge: 'রিয়েল-টাইম ডেটা সংযুক্ত',
      youLabel: 'আপনি',
      aiPartnerLabel: 'OmniAI সহায়ক',
      aiThinkingLabel: 'OmniAI বিশ্লেষণ করছে',
      analyzingText: 'তথ্য বিশ্লেষণ ও উত্তর তৈরি হচ্ছে...',
      quickGuidesLabel: 'দ্রুত বিশ্লেষণ প্রশ্ন',
      duesDashboardTitle: 'বকেয়া হিসাব ড্যাশবোর্ড',
      searchPlaceholder: 'গ্রাহকের নাম, ফোন বা চালান খুঁজুন...',
      noSearchResults: 'কোনো বকেয়া হিসাব পাওয়া যায়নি।',
      noDues: 'চমৎকার! বর্তমানে কোনো গ্রাহকের বকেয়া নেই।',
      invoiceSingular: 'চালান',
      invoicePlural: 'চালানসমূহ',
      collapseBtn: 'বন্ধ করুন ✕',
      reviewDraftBtn: 'খসড়া দেখুন 📲',
      unpaidSheetsLabel: 'অপরিশোধিত চালানের তালিকা',
      customizeDraftLabel: 'হোয়াটসঅ্যাপ বার্তা সম্পাদনা করুন',
      markdownSupported: 'মার্কডাউন সমর্থিত',
      sendWaBtn: '🚀 এখনই হোয়াটসঅ্যাপে রিমাইন্ডার পাঠান',
      waTrackerTitle: 'হোয়াটসঅ্যাপ তাৎক্ষণিক রিমাইন্ডার:',
      waTrackerDesc: 'বকেয়া থাকা গ্রাহক নির্বাচন করুন, স্বয়ংক্রিয় বার্তাটি যাচাই বা সম্পাদনা করে সরাসরি হোয়াটসঅ্যাপে পাঠান।',
      launcherTitle: 'OmniAI বিজনেস সহায়ক খুলুন / সরান',
      waGreeting: (custName, companyName, totalVal, invoicesStr, link) =>
        `নমস্কার/সালাম *${custName}*!\n\n*${companyName}* এর পক্ষ থেকে আপনার বকেয়া হিসাবের একটি বিনীত রিমাইন্ডার।\n\n*মোট বকেয়া:* ${totalVal}\n*বাকি চালান:* ${invoicesStr}\n\nবিস্তারিত দেখতে ও অনলাইনে পরিশোধ করতে নিচের নিরাপদ লিংকে ক্লিক করুন:\n${link}\n\nআপনার ব্যবসার জন্য ধন্যবাদ!\n*${companyName}*`,
    },
    hi: {
      agentTitle: 'OmniAI बिजनेस काउंसलर',
      agentStatus: 'ERP सलाहकार सक्रिय',
      welcome: 'नमस्ते! मैं OmniAI हूं, आपका वर्चुअल व्यावसायिक सलाहकार। आपके उद्यम डेटा के साथ सुरक्षित रूप से जुड़ा हुआ हूं। आज मैं आपके वित्तीय विवरण, स्टॉक संख्या, या बिक्री प्रदर्शन को जानने में कैसे मदद कर सकता हूं?',
      placeholder: 'OmniAI से अपने व्यवसाय के स्वास्थ्य के बारे में पूछें...',
      btnAnalyze: '📊 वित्तीय प्रदर्शन रिपोर्ट',
      btnStock: '🚩 स्टॉक कम संख्या चेतावनी',
      btnSuggestions: '💡 लाभ वृद्धि रणनीतियाँ',
      btnEmail: '✉️ भुगतान याद दिलाने वाला पत्र',
      btnNextSteps: '🧭 पूरे बिजनेस की समीक्षा: आगे क्या करें?',
      nextStepsPill: '🧭 आगे क्या करें? (सलाह)',
      nextStepsDetailPrompt: 'कृपया मेरे पूरे व्यवसाय (बिक्री, नकद संग्रह, बकाया राशि, खर्च, खरीद, रिटर्न, स्टॉक और लाभ मार्जिन) की समीक्षा करें और स्पष्ट सलाह दें कि मुनाफा बढ़ाने और कमजोरियों को दूर करने के लिए मुझे आगे क्या करना चाहिए।',
      networkError: 'क्षमा करें, AI सेवा वर्तमान में व्यस्त है या ऑफ़लाइन है। कृपया पुनः प्रयास करें।',
      quotaExceededError: 'इस API key के लिए दैनिक AI अनुरोध सीमा पूरी हो चुकी है। कृपया बाद में पुनः प्रयास करें या Settings > Secrets में बिलिंग-सक्षम API key चुनें।',
      retry: 'पुनः प्रयास करें',
      timedOutMsg: 'अनुरोध का समय समाप्त हो गया। कृपया पुनः प्रयास करें।',
      connErrorMsg: 'कनेक्शन त्रुटि',
      noResponseMsg: 'कोई उत्तर प्राप्त नहीं हुआ।',
      tabAiChat: 'AI चैट सलाहकार',
      tabReminders: 'व्हाट्सएप रिमाइंडर',
      sandboxBadge: 'रियल-टाइम बिजनेस डेटा सक्रिय',
      youLabel: 'आप',
      aiPartnerLabel: 'OmniAI पार्टनर',
      aiThinkingLabel: 'OmniAI जांच कर रहा है',
      analyzingText: 'रिकॉर्ड की जांच और उत्तर तैयार किया जा रहा है...',
      quickGuidesLabel: 'त्वरित विश्लेषण प्रश्न',
      duesDashboardTitle: 'बकाया राशि डैशबोर्ड',
      searchPlaceholder: 'ग्राहक नाम, फोन या इनवॉइस खोजें...',
      noSearchResults: 'कोई मिलान बकाया राशि नहीं मिली।',
      noDues: 'बढ़िया! अभी किसी ग्राहक पर कोई बकाया नहीं है।',
      invoiceSingular: 'इनवॉइस',
      invoicePlural: 'इनवॉइस',
      collapseBtn: 'बंद करें ✕',
      reviewDraftBtn: 'मैसेज देखें 📲',
      unpaidSheetsLabel: 'बकाया इनवॉइस का विवरण',
      customizeDraftLabel: 'व्हाट्सएप संदेश संपादित करें',
      markdownSupported: 'मार्कडाउन समर्थित',
      sendWaBtn: '🚀 अभी व्हाट्सएप पर रिमाइंडर भेजें',
      waTrackerTitle: 'व्हाट्सएप तुरंत रिमाइंडर ट्रैकर:',
      waTrackerDesc: 'ऊपर बकाया वाले किसी भी ग्राहक को चुनें, संदेश देखें या बदलें और तुरंत व्हाट्सएप पर भेजें! क्लाइंट पोर्टल लिंक अपने आप जुड़ जाता है।',
      launcherTitle: 'OmniAI बिजनेस सहायक खोलें / ड्रैग करें',
      waGreeting: (custName, companyName, totalVal, invoicesStr, link) =>
        `नमस्ते *${custName}*!\n\n*${companyName}* की ओर से आपके बकाया खाते के संबंध में एक विनम्र अनुस्मारक।\n\n*कुल बकाया:* ${totalVal}\n*बकाया इनवॉइस:* ${invoicesStr}\n\nविवरण देखने और ऑनलाइन भुगतान करने के लिए नीचे दिए गए सुरक्षित लिंक पर क्लिक करें:\n${link}\n\nआपके व्यवसाय के लिए धन्यवाद!\n*${companyName}*`,
    }
  };

  const activeText = textConfig[lang] || textConfig.en;

  const quickPrompts = [
    activeText.btnAnalyze,
    activeText.btnStock,
    activeText.btnSuggestions,
    activeText.btnEmail,
  ];

  const buildBusinessSnapshot = () => {
    const tenantId = user?.id || 'default';
    const stats = getDashboardStats(tenantId);
    const allCustomers = getCustomers(tenantId);
    const allProducts = getProducts(tenantId);
    const allInvoices = getInvoices(tenantId);
    const allSales = getSales(tenantId);
    const allExpenses = getExpenses(tenantId);
    const allPurchases = getPurchases(tenantId);
    const allReturns = getCustomerReturns(tenantId);

    const customerById = new Map(allCustomers.map((c) => [c.id, c]));
    const overdueInvoiceCount = allInvoices.filter((inv) => inv.status === 'overdue').length;

    const customerDuesMap = new Map<
      string,
      { customerName: string; phone: string; email: string; totalDue: number; invoices: string[]; hasOverdue: boolean }
    >();
    allInvoices.forEach((inv) => {
      const total = Number(inv.total) || 0;
      if (inv.status === 'paid' || inv.status === 'normal') return;
      const paidVal = inv.amountPaid !== undefined ? Math.min(total, Math.max(0, Number(inv.amountPaid) || 0)) : 0;
      const dueVal = inv.balanceDue !== undefined ? Math.max(0, Number(inv.balanceDue) || 0) : Math.max(0, total - paidVal);
      if (dueVal > 0 || inv.status === 'unpaid' || inv.status === 'overdue') {
        const cust = customerById.get(inv.customerId);
        const key = String(inv.customerId || inv.customerName || 'unknown');
        const existing = customerDuesMap.get(key) || {
          customerName: cust?.name || inv.customerName || 'Customer',
          phone: cust?.phone || '',
          email: cust?.email || '',
          totalDue: 0,
          invoices: [],
          hasOverdue: false,
        };
        existing.totalDue += dueVal;
        if (inv.invoiceNumber) existing.invoices.push(inv.invoiceNumber);
        if (inv.status === 'overdue') existing.hasOverdue = true;
        customerDuesMap.set(key, existing);
      }
    });

    const outOfStockProducts = allProducts
      .filter((p) => (Number(p.stock) || 0) <= 0)
      .map((p) => ({ name: p.name, sku: p.sku, cost: Number(p.cost) || 0, price: Number(p.price) || 0 }));
    const lowStockProducts = allProducts
      .filter((p) => (Number(p.stock) || 0) > 0 && (Number(p.stock) || 0) <= (Number(p.minStockAlert) || 0))
      .map((p) => ({ name: p.name, sku: p.sku, stock: Number(p.stock) || 0, minStockAlert: Number(p.minStockAlert) || 0 }));
    const lowMarginProducts = allProducts
      .filter((p) => {
        const price = Number(p.price) || 0;
        const cost = Number(p.cost) || 0;
        if (price <= 0) return false;
        return cost >= price || (price - cost) / price < 0.15;
      })
      .map((p) => {
        const price = Number(p.price) || 0;
        const cost = Number(p.cost) || 0;
        return {
          name: p.name,
          cost,
          price,
          marginPct: price > 0 ? Number((((price - cost) / price) * 100).toFixed(1)) : 0,
          stock: Number(p.stock) || 0,
        };
      });

    const expenseCategoryTotals: Record<string, number> = {};
    allExpenses.forEach((e) => {
      const cat = String(e.category || 'General').trim() || 'General';
      expenseCategoryTotals[cat] = (expenseCategoryTotals[cat] || 0) + (Number(e.amount) || 0);
    });
    const expenseByCategory = Object.entries(expenseCategoryTotals)
      .map(([category, amount]) => ({
        category,
        amount,
        sharePct: stats.totalExpenses > 0 ? Number(((amount / stats.totalExpenses) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const productPerfMap = new Map<string, { name: string; qtySold: number; revenue: number }>();
    allInvoices.forEach((inv) => {
      (inv.items || []).forEach((item) => {
        const name = String(item.productName || '').trim();
        if (!name) return;
        const cur = productPerfMap.get(name) || { name, qtySold: 0, revenue: 0 };
        cur.qtySold += Number(item.quantity) || 0;
        cur.revenue += Number(item.total) || (Number(item.quantity) || 0) * (Number(item.price) || 0);
        productPerfMap.set(name, cur);
      });
    });

    const totalPurchases = allPurchases.reduce((sum, p) => sum + (Number(p.totalCost) || 0), 0);
    const totalReturns = allReturns.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);
    const inventoryCostValue = allProducts.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.cost) || 0),
      0
    );
    const inventoryRetailValue = allProducts.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.price) || 0),
      0
    );
    const profitMarginPct = stats.totalSales > 0 ? Number(((stats.profit / stats.totalSales) * 100).toFixed(1)) : 0;

    return {
      companyName: user?.companyName || 'Our Enterprise',
      currency: user?.currency || 'USD',
      totalSales: stats.totalSales,
      totalExpenses: stats.totalExpenses,
      profit: stats.profit,
      profitMarginPct,
      totalInvoiced: stats.totalInvoiced ?? 0,
      collectedSales: stats.collectedSales ?? 0,
      pendingReceivables: stats.pendingReceivables ?? 0,
      unpaidInvoiceCount: stats.unpaidInvoiceCount ?? 0,
      overdueInvoiceCount,
      totalPurchases,
      purchaseCount: allPurchases.length,
      totalReturns,
      returnsCount: allReturns.length,
      customerCount: allCustomers.length,
      productCount: allProducts.length,
      lowStockCount: stats.lowStockCount,
      outOfStockCount: outOfStockProducts.length,
      inventoryCostValue,
      inventoryRetailValue,
      outOfStockProducts: outOfStockProducts.slice(0, 15),
      lowStockProducts: lowStockProducts.slice(0, 15),
      lowMarginProducts: lowMarginProducts.slice(0, 15),
      expenseByCategory: expenseByCategory.slice(0, 10),
      topOwingCustomers: Array.from(customerDuesMap.values())
        .sort((a, b) => b.totalDue - a.totalDue)
        .slice(0, 10),
      topSellingProducts: Array.from(productPerfMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8),
      products: allProducts.slice(0, 40).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        cost: Number(p.cost) || 0,
        price: Number(p.price) || 0,
        stock: Number(p.stock) || 0,
        minStockAlert: Number(p.minStockAlert) || 0,
      })),
      sales: allSales.slice(-15).map((s) => ({
        date: s.date,
        amount: Number(s.amount) || 0,
        category: s.category,
        customerName: s.customerName,
        description: s.description,
      })),
      expenses: allExpenses.slice(-15).map((e) => ({
        date: e.date,
        amount: Number(e.amount) || 0,
        category: e.category,
        recipient: e.recipient,
        description: e.description,
      })),
      invoices: allInvoices.slice(-15).map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        customerName: inv.customerName,
        total: Number(inv.total) || 0,
        balanceDue: Number(inv.balanceDue ?? 0),
        status: inv.status,
        date: inv.date,
        dueDate: inv.dueDate,
      })),
      purchases: allPurchases.slice(-10).map((p) => ({
        date: p.date,
        supplierName: p.supplierName,
        productName: p.itemName,
        totalCost: Number(p.totalCost) || 0,
        quantity: Number(p.quantity) || 0,
      })),
      returns: allReturns.slice(-10).map((r) => ({
        date: r.date,
        customerName: customerById.get(r.customerId)?.name || '',
        amount: Number(r.totalAmount) || 0,
        notes: r.notes || '',
      })),
    };
  };

  const handleSendMessage = async (text: string) => {
    const cleanText = text.trim();
    if (!cleanText || loading) return;

    const userMsg: ChatMessage = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      role: 'user',
      text: cleanText,
      timestamp: new Date().toISOString()
    };

    // Capture valid prior history BEFORE appending new turn, excluding failed/error turns
    const apiHistory = messages
      .filter(m => !m.isError && !m.id.startsWith('msg-err-') && m.text.trim().length > 0)
      .slice(-14)
      .map(m => ({
        role: m.role,
        text: m.text
      }));

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setLoading(true);

    const requestReplyOnce = async (timeoutMs: number): Promise<string> => {
      const controller = new AbortController();
      let didTimeout = false;
      const timeoutId = setTimeout(() => {
        didTimeout = true;
        try {
          controller.abort(new Error('AI request timed out'));
        } catch {
          controller.abort();
        }
      }, timeoutMs);

      try {
        const res = await fetch(getChatApiUrl('/api/ai/chat'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          signal: controller.signal,
          body: JSON.stringify({
            message: cleanText,
            history: apiHistory,
            tenantId: user?.id || 'default',
            language: lang,
            businessSnapshot: buildBusinessSnapshot()
          })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const err: any = new Error(errData?.error || `Request failed (${res.status})`);
          err.status = res.status;
          err.isQuotaExceeded = Boolean(errData?.isQuotaExceeded || res.status === 429);
          throw err;
        }

        const data = await res.json();
        return typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply
          : activeText.noResponseMsg;
      } catch (err: any) {
        if (didTimeout || err?.name === 'AbortError') {
          const timeoutErr: any = new Error(activeText.timedOutMsg);
          timeoutErr.isTimeout = true;
          throw timeoutErr;
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      let replyText = '';
      try {
        replyText = await requestReplyOnce(65000);
      } catch (firstErr: any) {
        const status = Number(firstErr?.status || 0);
        const msgStr = String(firstErr?.message || '').toLowerCase();
        const isDailyQuota = Boolean(
          firstErr?.isQuotaExceeded ||
          (status === 429 && (msgStr.includes('quota') || msgStr.includes('per day')))
        );
        const shouldRetry = !isDailyQuota && Boolean(
          firstErr?.isTimeout ||
          status === 429 ||
          status === 502 ||
          status === 503 ||
          status === 504 ||
          firstErr?.name === 'TypeError'
        );
        if (!shouldRetry) throw firstErr;
        await new Promise((resolve) => setTimeout(resolve, 600));
        replyText = await requestReplyOnce(65000);
      }

      const aiMsg: ChatMessage = {
        id: 'msg-' + Math.random().toString(36).substring(2, 9),
        role: 'model',
        text: replyText,
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err: any) {
      console.warn('AI chat request did not complete:', err?.message || err);
      const isQuota = Boolean(
        err?.isQuotaExceeded ||
        err?.status === 429 ||
        /quota|resource_exhausted/i.test(String(err?.message || ''))
      );
      const detail = isQuota
        ? activeText.quotaExceededError
        : err?.isTimeout
        ? activeText.timedOutMsg
        : (err?.message || activeText.connErrorMsg);
      const errorMsg: ChatMessage = {
        id: 'msg-err-' + Math.random().toString(36).substring(2, 9),
        role: 'model',
        text: isQuota ? `⚠️ ${detail}` : `⚠️ ${activeText.networkError}\n\n${detail}`,
        timestamp: new Date().toISOString(),
        isError: true,
        retryPrompt: cleanText,
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-[61] bg-slate-950/40 backdrop-blur-[1px] touch-none select-none"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={{ x: dragPos.x, y: dragPos.y }}
        transition={{ duration: 0 }}
        className={`fixed top-0 left-0 ${isOpen ? 'z-[62]' : 'z-[58]'}`}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, x: panelOffsetX, y: panelOffsetY }}
              animate={{ opacity: 1, scale: 1, x: panelOffsetX, y: panelOffsetY }}
              exit={{ opacity: 0, scale: 0.92, x: panelOffsetX, y: panelOffsetY }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              onClick={(e) => e.stopPropagation()}
              dir={isRtl ? 'rtl' : 'ltr'}
              className="fixed top-0 left-0 w-85 md:w-105 max-w-[calc(100vw-20px)] h-[530px] max-h-[calc(100dvh-90px)] bg-slate-900 border border-indigo-500/20 rounded-3xl shadow-2xl flex flex-col overflow-hidden select-text overscroll-contain"
            >
              {/* High-Tech Cosmic Top Header */}
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 p-4 border-b border-indigo-500/10 flex items-center justify-between touch-none select-none shrink-0">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-inner">
                      <Sparkles className="w-4 h-4 text-indigo-400 animate-pulse animate-spin-slow" />
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-indigo-400 border-2 border-slate-900 rounded-full animate-ping" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-white tracking-tight leading-none">
                      {activeText.agentTitle}
                    </h4>
                    <p className="text-[10px] text-indigo-300/80 font-mono tracking-wider mt-1.5 flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-400" />
                      {activeText.agentStatus}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Interactive Control Tabs Selector */}
              <div className="bg-slate-950/60 p-1 border-b border-indigo-500/10 flex text-[10px] select-none touch-none shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`flex-1 py-2 text-center font-bold tracking-tight transition-all rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'chat' 
                      ? 'bg-indigo-600 text-white shadow' 
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{activeText.tabAiChat}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reminders')}
                  className={`flex-1 py-2 text-center font-bold tracking-tight transition-all rounded-lg flex items-center justify-center gap-1.5 cursor-pointer relative ${
                    activeTab === 'reminders' 
                      ? 'bg-indigo-600 text-white shadow' 
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{activeText.tabReminders}</span>
                  {customersWithDues.length > 0 && (
                    <span className="px-1.5 py-0.5 bg-emerald-500 text-white font-mono text-[8px] font-black rounded-full leading-none scale-90">
                      {customersWithDues.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Render Active Tab Body */}
              {activeTab === 'chat' ? (
                <>
                  {/* Persistent 1-Tap Full-Business Strategic Advice Bar */}
                  <div className="px-3 py-2 bg-slate-900/90 border-b border-indigo-500/15 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSendMessage(activeText.nextStepsDetailPrompt)}
                      className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600/25 via-violet-600/25 to-emerald-600/20 hover:from-indigo-600/40 hover:to-emerald-600/35 border border-indigo-400/30 hover:border-indigo-400/60 text-indigo-100 text-[11px] font-bold flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-50"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">{activeText.nextStepsPill}</span>
                      </span>
                      <ArrowRight className={`w-3.5 h-3.5 text-indigo-300 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                  </div>

                  {/* Chat Messages Log */}
                  <div className="flex-1 p-4 overflow-y-auto overscroll-contain touch-pan-y space-y-4 flex flex-col bg-slate-950/30">
                  {/* Grounding Welcome Card */}
                  <div className="bg-gradient-to-br from-slate-900 via-indigo-950/20 to-slate-900 border border-indigo-500/10 p-4 rounded-2xl flex flex-col space-y-3 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-br from-indigo-500/10 to-transparent blur-xl" />
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="text-[9px] uppercase font-bold tracking-wider text-indigo-300 font-mono">{activeText.sandboxBadge}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed font-normal">
                      {activeText.welcome}
                    </p>
                  </div>

                  {/* Chat Thread Messages */}
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[88%] ${isUser ? 'self-end items-end' : 'self-start items-start'}`}
                      >
                        <span className="text-[8px] text-slate-500 mb-0.5 font-bold font-mono uppercase tracking-wider">
                          {isUser ? activeText.youLabel : activeText.aiPartnerLabel}
                        </span>
                        <div
                          className={`px-4 py-2.5 rounded-2xl ${
                            isUser
                              ? 'bg-indigo-600 text-white rounded-tr-none shadow-md shadow-indigo-950/20'
                              : msg.isError
                              ? 'bg-rose-950/70 text-rose-100 rounded-tl-none border border-rose-500/35 shadow-lg'
                              : 'bg-slate-800 text-slate-200 rounded-tl-none border border-indigo-500/15 shadow-lg'
                          }`}
                        >
                          {renderMarkdown(msg.text)}
                          {msg.isError && msg.retryPrompt && (
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => handleSendMessage(msg.retryPrompt!)}
                              className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
                            >
                              <span>🔄</span>
                              <span>{activeText.retry}</span>
                            </button>
                          )}
                        </div>
                        <span className="text-[8px] text-slate-500 mt-0.5 font-mono">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    );
                  })}

                  {/* Loader Typing Simulation */}
                  {loading && (
                    <div className="self-start flex flex-col items-start max-w-[80%]">
                      <span className="text-[8px] text-slate-500 mb-0.5 font-bold font-mono uppercase tracking-wider">
                        {activeText.aiThinkingLabel}
                      </span>
                      <div className="px-4 py-3 bg-slate-800 text-indigo-400 rounded-2xl rounded-tl-none border border-indigo-500/15 flex items-center gap-2 shadow-lg">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="text-[10px] text-slate-300 tracking-tight font-medium">{activeText.analyzingText}</span>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Suggested Prompts Shelf */}
                {messages.length === 0 && !loading && (
                  <div className="p-3 border-t border-indigo-500/5 bg-slate-900/40 space-y-1.5 shrink-0">
                    <p className="text-[9px] font-bold text-slate-400 px-2 uppercase tracking-widest font-mono">{activeText.quickGuidesLabel}</p>
                    <div className="px-1">
                      <button
                        type="button"
                        onClick={() => handleSendMessage(activeText.nextStepsDetailPrompt)}
                        className={`w-full text-[11px] font-bold ${isRtl ? 'text-right' : 'text-left'} text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 border border-indigo-400/40 p-2.5 rounded-xl transition-all duration-150 flex items-center justify-between cursor-pointer group shadow-md shadow-indigo-950/40`}
                      >
                        <span className="truncate mr-1">{activeText.btnNextSteps}</span>
                        <ArrowRight className={`w-3.5 h-3.5 text-indigo-100 shrink-0 transition ${isRtl ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1">
                      {quickPrompts.map((p, index) => (
                        <button
                          key={index}
                          onClick={() => handleSendMessage(p)}
                          className={`text-[10px] ${isRtl ? 'text-right' : 'text-left'} text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 border border-white/10 hover:border-indigo-500/40 p-2 rounded-xl transition-all duration-150 flex items-center justify-between cursor-pointer group`}
                        >
                          <span className="truncate mr-1">{p}</span>
                          <ArrowRight className={`w-3 h-3 text-slate-400 shrink-0 group-hover:text-indigo-400 transition ${isRtl ? 'rotate-180' : ''}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Chat Footer Form input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage(inputText);
                  }}
                  className="p-3 bg-slate-900 border-t border-indigo-500/10 flex items-center gap-2 touch-none shrink-0"
                >
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={activeText.placeholder}
                    className="flex-1 bg-slate-950 border border-indigo-500/10 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/30 transition shadow-inner font-normal"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || loading}
                    className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-xl transition cursor-pointer shrink-0 shadow-lg"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            ) : (
              /* Automated WhatsApp Reminders Tab */
              <div className="flex-1 flex flex-col overflow-hidden bg-slate-950/40">
                {/* Search & outstanding summary */}
                <div className="p-3 bg-slate-900/60 border-b border-indigo-500/5 space-y-2.5 touch-none shrink-0">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-400 font-bold uppercase tracking-widest text-[9px]">{activeText.duesDashboardTitle}</span>
                    <span dir="ltr" className="font-extrabold text-amber-500 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/20 font-mono">
                      {symbol} {totalOutstandingSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder={activeText.searchPlaceholder}
                    value={reminderSearch}
                    onChange={(e) => setReminderSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-indigo-500/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400/30 transition"
                  />
                </div>

                {/* Reminders List */}
                <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 space-y-3">
                  {filteredReminders.length === 0 ? (
                    <div className="text-center py-12 text-slate-500 text-xs italic">
                      {reminderSearch ? activeText.noSearchResults : activeText.noDues}
                    </div>
                  ) : (
                    filteredReminders.map((item) => {
                      const isExpanded = expandedCustomerId === item.customer.id;
                      return (
                        <div 
                          key={item.customer.id}
                          className={`bg-slate-900 border transition-all rounded-2xl overflow-hidden ${
                            isExpanded ? 'border-indigo-500/30 shadow-lg' : 'border-indigo-500/10 hover:border-indigo-500/20'
                          }`}
                        >
                          {/* Card Header row click to expand/customize */}
                          <div 
                            onClick={() => handleToggleExpandCustomer(item.customer.id, item)}
                            className="p-3 flex justify-between items-center cursor-pointer select-none"
                          >
                            <div className="space-y-1">
                              <h5 className="font-bold text-white text-xs">{item.customer.name}</h5>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                <span className="font-mono bg-slate-950 px-1.5 py-0.5 rounded text-[9px] border border-slate-900">
                                  {item.invoices.length} {item.invoices.length === 1 ? activeText.invoiceSingular : activeText.invoicePlural}
                                </span>
                                {item.customer.phone && <span dir="ltr" className="font-mono truncate max-w-[120px]">{item.customer.phone}</span>}
                              </div>
                            </div>
                            <div className={`${isRtl ? 'text-left' : 'text-right'} shrink-0`}>
                              <div dir="ltr" className="font-black text-xs text-amber-500 font-mono">
                                {symbol} {item.totalDues.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                              <span className="text-[8px] text-indigo-400 font-bold uppercase tracking-wider block mt-0.5">
                                {isExpanded ? activeText.collapseBtn : activeText.reviewDraftBtn}
                              </span>
                            </div>
                          </div>

                          {/* Extra Invoice Details & Template editor */}
                          {isExpanded && (
                            <div className="bg-slate-950/80 border-t border-indigo-500/10 p-3 space-y-3 text-[11px] animate-fade-in">
                              
                              {/* Invoice sub-pills */}
                              <div className="space-y-1">
                                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">{activeText.unpaidSheetsLabel}</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {item.invoices.map(inv => (
                                    <div key={inv.id} className="bg-slate-900 border border-slate-800 p-1.5 rounded-lg flex items-center gap-1.5 text-[10px]">
                                      <span className="font-mono text-white text-[9px]">{inv.invoiceNumber}</span>
                                      <span dir="ltr" className="text-rose-400 font-mono font-bold">
                                        {symbol} {(inv.balanceDue !== undefined ? inv.balanceDue : inv.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              {/* Message Customization Frame */}
                              <div className="space-y-1.5">
                                <div className="flex justify-between items-center">
                                  <span className="text-[9px] uppercase font-bold text-indigo-400 tracking-wider">{activeText.customizeDraftLabel}</span>
                                  <span className="text-[8px] text-slate-500 font-mono">{activeText.markdownSupported}</span>
                                </div>
                                <textarea
                                  value={customDraftText}
                                  onChange={(e) => setCustomDraftText(e.target.value)}
                                  rows={5}
                                  className="w-full bg-slate-900 border border-indigo-500/15 rounded-xl p-2 text-[10px] text-slate-200 focus:outline-none focus:border-indigo-400/40 leading-relaxed font-mono resize-none"
                                />
                              </div>

                              {/* Send Button Trigger */}
                              <div className="flex justify-end pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleLaunchWhatsApp(item.customer.phone || '', customDraftText)}
                                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] py-2 px-3 rounded-xl transition duration-150 flex items-center justify-center gap-1.5 shadow-md active:scale-98 cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>{activeText.sendWaBtn}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Helpful explanatory notification bar */}
                <div className="p-3 bg-indigo-950/40 border-t border-indigo-500/10 text-[10px] text-slate-300 leading-relaxed flex items-start gap-2 shrink-0">
                  <span className="select-none text-xs">💡</span>
                  <p>
                    <strong>{activeText.waTrackerTitle}</strong> {activeText.waTrackerDesc}
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Launcher Button widget (Draggable anywhere on screen) */}
      <motion.button
        whileHover={isDragging ? undefined : { scale: 1.05 }}
        whileTap={isDragging ? undefined : { scale: 0.95 }}
        onPointerDown={handleDragPointerDown}
        onClick={() => {
          if (shouldSuppressClick()) return;
          setIsOpen(!isOpen);
        }}
        className={`w-14 h-14 rounded-full bg-gradient-to-tr from-indigo-700 to-violet-600 hover:from-indigo-600 hover:to-violet-500 text-white flex items-center justify-center shadow-2xl relative border border-indigo-400/20 touch-none select-none ${
          isDragging ? 'cursor-grabbing scale-105 ring-2 ring-indigo-300/60' : 'cursor-grab'
        }`}
        title={activeText.launcherTitle}
      >
        {isOpen ? (
          <X className="w-5 h-5 text-white" />
        ) : (
          <div className="relative pointer-events-none">
            <Sparkles className="w-5 h-5 text-white animate-spin-slow" />
            {customersWithDues.length > 0 && (
              <span className="absolute -top-3.5 -right-3.5 w-5 h-5 bg-rose-500 text-white font-mono font-black text-[9px] rounded-full flex items-center justify-center border border-slate-900 animate-pulse">
                {customersWithDues.length}
              </span>
            )}
          </div>
        )}
      </motion.button>
      </motion.div>
    </>
  );
}
