import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Languages,
  Loader2,
  Mail,
  Maximize2,
  MessageSquare,
  Printer,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Language } from '../types';
import { PdfPreviewPayload, triggerBlobAnchorDownload, uploadTempPdf } from '../utils/pdfExport';
import {
  buildMailtoLink,
  buildWhatsAppLink,
  copyTextToClipboard,
  getBaseAppUrl,
  openExternalLink,
} from '../utils/links';
import { cleanPhoneForWhatsApp, getDefaultPhoneCode } from '../utils/phone';
import { lockBackgroundScroll } from '../utils/scrollLock';

export interface FullScreenPdfShareContext {
  documentType?: 'invoice' | 'purchase' | 'expense' | 'sales' | 'customer' | 'dashboard';
  invoiceId?: string;
  invoiceNumber?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  companyName?: string;
  currency?: string;
  totalFormatted?: string;
  paidFormatted?: string;
  balanceFormatted?: string;
  isNormalInvoice?: boolean;
  shareUrl?: string;
}

export interface FullScreenPdfPreviewProps {
  pdfPayload: PdfPreviewPayload;
  title?: string;
  subtitle?: string;
  language?: Language;
  pdfLanguage?: Language;
  onChangePdfLanguage?: (lang: Language) => void;
  onBack: () => void;
  onDownload?: () => void;
  onPrint?: () => void;
  shareContext?: FullScreenPdfShareContext;
}

const PDF_LANGUAGE_OPTIONS: Array<{ code: Language; shortLabel: string; nativeLabel: string }> = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English' },
  { code: 'ar', shortLabel: 'AR', nativeLabel: 'العربية' },
  { code: 'ur', shortLabel: 'UR', nativeLabel: 'اردو' },
  { code: 'hi', shortLabel: 'HI', nativeLabel: 'हिन्दी' },
  { code: 'bn', shortLabel: 'BN', nativeLabel: 'বাংলা' },
];

interface RenderedPdfPage {
  pageNum: number;
  dataUrl: string;
  width: number;
  height: number;
}

const UI_LABELS: Record<
  Language,
  {
    back: string;
    share: string;
    download: string;
    print: string;
    fit: string;
    autoSize: string;
    loading: string;
    page: string;
    of: string;
    shareTitle: string;
    shareFile: string;
    shareFileHint: string;
    whatsapp: string;
    phonePlaceholder: string;
    sendWhatsapp: string;
    sendDirectWhatsapp: string;
    selectDirectory: string;
    directoryHint: string;
    email: string;
    copyLink: string;
    copied: string;
    openTab: string;
    fallbackNote: string;
    pdfLangLabel: string;
  }
> = {
  en: {
    back: 'Back',
    share: 'Share',
    download: 'Download',
    print: 'Print',
    fit: 'Auto',
    autoSize: 'Auto Size (Default)',
    loading: 'Rendering full-screen PDF preview...',
    page: 'Page',
    of: 'of',
    shareTitle: 'Share Invoice PDF',
    shareFile: 'Select from Phone Directory / Share PDF',
    shareFileHint: 'No number entered — choose a recipient from your phone apps or directory',
    whatsapp: 'Customer WhatsApp Number',
    phonePlaceholder: 'Enter customer number (e.g. 923001234567)',
    sendWhatsapp: 'Choose Contact on WhatsApp',
    sendDirectWhatsapp: 'Send Direct on WhatsApp',
    selectDirectory: 'Pick Contact from Phone Directory',
    directoryHint: 'Leave number empty to select a contact from phone directory',
    email: 'Send via Email',
    copyLink: 'Copy Invoice Link',
    copied: 'Link Copied!',
    openTab: 'Open in New Tab',
    fallbackNote: 'Unable to render inline preview. Use Download or Open in New Tab.',
    pdfLangLabel: 'PDF Language',
  },
  ur: {
    back: 'واپس',
    share: 'شیئر',
    download: 'ڈاؤن لوڈ',
    print: 'پرنٹ',
    fit: 'آٹو',
    autoSize: 'آٹو سائز (ڈیفالٹ)',
    loading: 'مکمل اسکرین پی ڈی ایف لوڈ ہو رہی ہے...',
    page: 'صفحہ',
    of: 'از',
    shareTitle: 'انوائس پی ڈی ایف شیئر کریں',
    shareFile: 'فون ڈائریکٹری سے منتخب کریں / شیئر کریں',
    shareFileHint: 'نمبر درج نہیں ہے — فون کی ڈائریکٹری یا ایپس سے کسٹمر منتخب کریں',
    whatsapp: 'کسٹمر کا واٹس ایپ نمبر',
    phonePlaceholder: 'کسٹمر کا نمبر درج کریں (مثال: 923001234567)',
    sendWhatsapp: 'ڈائریکٹری سے نمبر منتخب کریں',
    sendDirectWhatsapp: 'براہ راست اس نمبر پر بھیجیں',
    selectDirectory: 'فون ڈائریکٹری سے منتخب کریں',
    directoryHint: 'فون ڈائریکٹری سے منتخب کرنے کے لیے نمبر خالی چھوڑ دیں',
    email: 'ای میل کے ذریعے بھیجیں',
    copyLink: 'لنک کاپی کریں',
    copied: 'لنک کاپی ہو گیا!',
    openTab: 'نئی ٹیب میں کھولیں',
    fallbackNote: 'پریویو لوڈ نہیں ہو سکا، براہ کرم ڈاؤن لوڈ یا نئی ٹیب استعمال کریں۔',
    pdfLangLabel: 'PDF زبان',
  },
  ar: {
    back: 'رجوع',
    share: 'مشاركة',
    download: 'تنزيل',
    print: 'طباعة',
    fit: 'تلقائي',
    autoSize: 'الحجم التلقائي (الافتراضي)',
    loading: 'جاري عرض معاينة PDF بملء الشاشة...',
    page: 'صفحة',
    of: 'من',
    shareTitle: 'مشاركة فاتورة PDF',
    shareFile: 'اختيار من دليل الهاتف / مشاركة PDF',
    shareFileHint: 'لم يتم إدخال رقم — اختر جهة اتصال من دليل الهاتف',
    whatsapp: 'رقم واتساب العميل',
    phonePlaceholder: 'أدخل رقم الهاتف مع رمز الدولة',
    sendWhatsapp: 'اختيار من دليل واتساب',
    sendDirectWhatsapp: 'إرسال مباشر على واتساب',
    selectDirectory: 'اختيار من دليل الهاتف',
    directoryHint: 'اترك الحقل فارغاً للاختيار من دليل الهاتف',
    email: 'إرسال عبر البريد',
    copyLink: 'نسخ رابط الفاتورة',
    copied: 'تم نسخ الرابط!',
    openTab: 'فتح في نافذة جديدة',
    fallbackNote: 'تعذر العرض المباشر. يرجى استخدام التنزيل أو الفتح في علامة تبويب جديدة.',
    pdfLangLabel: 'لغة PDF',
  },
  hi: {
    back: 'वापस',
    share: 'शेयर',
    download: 'डाउनलोड',
    print: 'प्रिंट',
    fit: 'ऑटो',
    autoSize: 'ऑटो साइज (डिफ़ॉल्ट)',
    loading: 'फ़ुल-स्क्रीन PDF प्रीव्यू लोड हो रहा है...',
    page: 'पेज',
    of: 'का',
    shareTitle: 'इनवॉइस PDF शेयर करें',
    shareFile: 'फ़ोन डायरेक्टरी से चुनें / PDF शेयर करें',
    shareFileHint: 'नंबर दर्ज नहीं है — फ़ोन डायरेक्टरी या ऐप्स से संपर्क चुनें',
    whatsapp: 'ग्राहक का WhatsApp नंबर',
    phonePlaceholder: 'कंट्री कोड के साथ नंबर दर्ज करें',
    sendWhatsapp: 'WhatsApp डायरेक्टरी से चुनें',
    sendDirectWhatsapp: 'सीधे इस नंबर पर भेजें',
    selectDirectory: 'फ़ोन डायरेक्टरी से चुनें',
    directoryHint: 'डायरेक्टरी से चुनने के लिए नंबर खाली छोड़ें',
    email: 'ईमेल से भेजें',
    copyLink: 'लिंक कॉपी करें',
    copied: 'लिंक कॉपी हो गया!',
    openTab: 'नए टैब में खोलें',
    fallbackNote: 'प्रीव्यू लोड नहीं हो सका। कृपया डाउनलोड या नया टैब उपयोग करें।',
    pdfLangLabel: 'PDF भाषा',
  },
  bn: {
    back: 'ফিরে যান',
    share: 'শেয়ার',
    download: 'ডাউনলোড',
    print: 'প্রিন্ট',
    fit: 'অটো',
    autoSize: 'অটো সাইজ (ডিফল্ট)',
    loading: 'ফুল-স্ক্রিন PDF প্রিভিউ লোড হচ্ছে...',
    page: 'পৃষ্ঠা',
    of: 'এর',
    shareTitle: 'ইনভয়েস PDF শেয়ার করুন',
    shareFile: 'ফোন ডিরেক্টরি থেকে বাছুন / PDF শেয়ার করুন',
    shareFileHint: 'নম্বর দেওয়া নেই — ফোন ডিরেক্টরি বা অ্যাপ থেকে নির্বাচন করুন',
    whatsapp: 'গ্রাহকের WhatsApp নম্বর',
    phonePlaceholder: 'কান্ট্রি কোডসহ ফোন নম্বর লিখুন',
    sendWhatsapp: 'WhatsApp ডিরেক্টরি থেকে বাছুন',
    sendDirectWhatsapp: 'সরাসরি এই নম্বরে পাঠান',
    selectDirectory: 'ফোন ডিরেক্টরি থেকে বাছুন',
    directoryHint: 'ডিরেক্টরি থেকে বাছতে নম্বরটি খালি রাখুন',
    email: 'ইমেইলে পাঠান',
    copyLink: 'লিংক কপি করুন',
    copied: 'লিংক কপি হয়েছে!',
    openTab: 'নতুন ট্যাবে খুলুন',
    fallbackNote: 'প্রিভিউ লোড করা যায়নি। অনুগ্রহ করে ডাউনলোড বা নতুন ট্যাব ব্যবহার করুন।',
    pdfLangLabel: 'PDF ভাষা',
  },
};

export default function FullScreenPdfPreview({
  pdfPayload,
  title,
  subtitle,
  language = 'en',
  pdfLanguage,
  onChangePdfLanguage,
  onBack,
  onDownload,
  onPrint,
  shareContext,
}: FullScreenPdfPreviewProps) {
  const labels = UI_LABELS[language] || UI_LABELS.en;
  const activePdfLang = pdfLanguage || language;
  const [selectedPdfLangUi, setSelectedPdfLangUi] = useState<Language>(activePdfLang);
  const isRtl = language === 'ar' || language === 'ur';

  useEffect(() => {
    setSelectedPdfLangUi(activePdfLang);
  }, [activePdfLang]);

  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [isRendering, setIsRendering] = useState(true);
  const [isUpdatingPages, setIsUpdatingPages] = useState(false);
  const [renderFailed, setRenderFailed] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number | 'auto'>('auto');
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const viewportRef = useRef<HTMLElement | null>(null);
  const dragPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
  });
  const pendingZoomFocusRef = useRef<{
    ratioX: number;
    ratioY: number;
    offsetX?: number;
    offsetY?: number;
  } | null>(null);
  const hasInitializedScrollRef = useRef(false);
  const zoomPercentRef = useRef<number | 'auto'>('auto');
  zoomPercentRef.current = zoomPercent;
  const momentumRafRef = useRef<number | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 900,
    height: typeof window !== 'undefined' ? Math.max(400, window.innerHeight - 64) : 700,
  }));

  // Share drawer / menu state
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePhone, setSharePhone] = useState(shareContext?.customerPhone || '');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isUploadingShareLink, setIsUploadingShareLink] = useState(false);
  const [shareStatusMsg, setShareStatusMsg] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [serverUrls, setServerUrls] = useState<{ viewUrl: string; downloadUrl: string } | null>(null);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  // Lock background page scroll cleanly while full-screen PDF preview is open
  useEffect(() => {
    return lockBackgroundScroll();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setServerUrls(null);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      uploadTempPdf(pdfPayload.base64, pdfPayload.filename).then((res) => {
        if (!cancelled && res) {
          setServerUrls(res);
        }
      });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pdfPayload]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!onPrint && pages.length > 0) {
      document.body.classList.add('has-pdf-preview-print');
    } else {
      document.body.classList.remove('has-pdf-preview-print');
    }
    return () => {
      document.body.classList.remove('has-pdf-preview-print');
    };
  }, [onPrint, pages.length]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const nextWidth = el.clientWidth || window.innerWidth;
      const nextHeight = el.clientHeight || Math.max(400, window.innerHeight - 64);
      if (nextWidth > 0 && nextHeight > 0) {
        setViewportSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight }
        );
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    setSharePhone(shareContext?.customerPhone || '');
  }, [shareContext?.customerPhone]);

  // Close on Escape key & pan/zoom on keyboard arrows / +/-/0
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showShareModal) {
          setShowShareModal(false);
        } else {
          onBack();
        }
        return;
      }
      if (showShareModal) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const el = viewportRef.current;
      if (!el) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        el.scrollBy({ top: -100, behavior: 'smooth' });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        el.scrollBy({ top: 100, behavior: 'smooth' });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        el.scrollBy({ left: -100, behavior: 'smooth' });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        el.scrollBy({ left: 100, behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, showShareModal]);

  // Render every PDF page onto high-DPI offscreen canvas -> crisp WebP/PNG preview images
  useEffect(() => {
    let cancelled = false;
    let activeLoadingTask: { destroy?: () => Promise<void> | void } | null = null;

    const renderPdf = async () => {
      const hadExistingPages = pages.length > 0;
      if (hadExistingPages) {
        setIsUpdatingPages(true);
      } else {
        setIsRendering(true);
      }
      setRenderFailed(false);

      try {
        const pdfjsLib = await import('pdfjs-dist');
        if (typeof window !== 'undefined' && pdfjsLib?.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
        // Clone bytes because PDF.js transfers the underlying ArrayBuffer to its worker
        const bytesCopy = new Uint8Array(pdfPayload.dataBytes);
        const loadingTask = pdfjsLib.getDocument({ data: bytesCopy });
        activeLoadingTask = loadingTask;
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          try { await loadingTask.destroy?.(); } catch {}
          return;
        }

        const rendered: RenderedPdfPage[] = [];
        const renderScale = typeof window !== 'undefined'
          ? Math.min(Math.max(window.devicePixelRatio || 1.75, 1.5), 2.0)
          : 1.75;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale: renderScale });

          if (!ctx) {
            try { page.cleanup?.(); } catch {}
            continue;
          }

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvas,
            canvasContext: ctx,
            viewport,
          }).promise;

          try { page.cleanup?.(); } catch {}
          if (cancelled) break;

          rendered.push({
            pageNum,
            dataUrl: canvas.toDataURL('image/webp', 0.92),
            width: viewport.width,
            height: viewport.height,
          });

          // Show page 1 immediately so large multi-page statements/P&L appear right away
          if (pageNum === 1 && !cancelled) {
            setPages([...rendered]);
            setIsRendering(false);
          }
        }

        if (!cancelled) {
          if (rendered.length === 0) {
            setRenderFailed(true);
          } else {
            setPages(rendered);
          }
          setIsRendering(false);
          setIsUpdatingPages(false);
        }
      } catch (err) {
        console.warn('PDF.js inline preview failed, falling back to iframe:', err);
        if (!cancelled) {
          setRenderFailed(true);
          setIsRendering(false);
          setIsUpdatingPages(false);
        }
      }
    };

    renderPdf();

    return () => {
      cancelled = true;
      try { activeLoadingTask?.destroy?.(); } catch {}
    };
  }, [pdfPayload]);

  const canSharePdfFile = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    try {
      const testFile = new File([pdfPayload.blob], pdfPayload.filename, { type: 'application/pdf' });
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [testFile] });
    } catch {
      return false;
    }
  }, [pdfPayload.blob, pdfPayload.filename]);

  const handleDownloadClick = () => {
    try {
      setIsDownloading(true);
      setDownloadDone(false);
      const url = triggerBlobAnchorDownload(pdfPayload.blob, pdfPayload.filename);
      if (!url && onDownload) {
        onDownload();
      }
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 2500);
    } catch (err) {
      console.error('PDF preview download failed:', err);
      if (onDownload) {
        onDownload();
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenInTab = () => {
    if (serverUrls?.viewUrl) {
      openExternalLink(serverUrls.viewUrl, '_blank');
      return;
    }
    openExternalLink(pdfPayload.blobUrl, '_blank');
  };

  const handlePrintClick = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  const isPurchaseDoc = shareContext?.documentType === 'purchase';
  const isExpenseDoc = shareContext?.documentType === 'expense';
  const isSalesDoc = shareContext?.documentType === 'sales';
  const isCustomerDoc = shareContext?.documentType === 'customer';
  const isDashboardDoc = shareContext?.documentType === 'dashboard';
  const isCustomVoucher = isPurchaseDoc || isExpenseDoc || isSalesDoc || isCustomerDoc || isDashboardDoc;

  const handleNativeSharePdf = async () => {
    setShareStatusMsg(null);
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      const pdfFile = new File([pdfPayload.blob], pdfPayload.filename, { type: 'application/pdf' });
      const docRefText = isPurchaseDoc
        ? `Purchase ${shareContext?.invoiceNumber || ''}${shareContext?.companyName ? ` - ${shareContext.companyName}` : ''}`
        : isExpenseDoc
        ? `Expense ${shareContext?.invoiceNumber || ''}${shareContext?.companyName ? ` - ${shareContext.companyName}` : ''}`
        : isSalesDoc
        ? `Sales Payments Statement ${shareContext?.invoiceNumber || ''}${shareContext?.companyName ? ` - ${shareContext.companyName}` : ''}`
        : isCustomerDoc
        ? `Customer Account Statement ${shareContext?.customerName || shareContext?.invoiceNumber || ''}${shareContext?.companyName ? ` - ${shareContext.companyName}` : ''}`
        : isDashboardDoc
        ? `Profit & Loss Statement${shareContext?.companyName ? ` - ${shareContext.companyName}` : ''}`
        : shareContext?.invoiceNumber
        ? `Invoice ${shareContext.invoiceNumber}${shareContext.companyName ? ` from ${shareContext.companyName}` : ''}`
        : pdfPayload.filename;
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: title || pdfPayload.filename,
          text: docRefText,
          files: [pdfFile],
        });
        setShowShareModal(false);
        return;
      }
      // Fallback: share URL + text via native share sheet
      const shareUrl =
        shareContext?.shareUrl ||
        (shareContext?.invoiceId && !isCustomVoucher ? `${getBaseAppUrl()}/?invoiceId=${shareContext.invoiceId}` : undefined) ||
        (serverUrls?.viewUrl ? `${getBaseAppUrl()}${serverUrls.viewUrl}` : getBaseAppUrl());
      await navigator.share({
        title: title || pdfPayload.filename,
        text: docRefText,
        url: shareUrl,
      });
      setShowShareModal(false);
    } catch (err) {
      console.warn('Native share cancelled or unsupported:', err);
    }
  };

  const cleanSharePhone = useMemo(
    () => cleanPhoneForWhatsApp(sharePhone || '', getDefaultPhoneCode(shareContext?.currency)),
    [sharePhone, shareContext?.currency]
  );

  const syncShareUrl = useMemo(() => {
    if (shareContext?.invoiceId && !isCustomVoucher) {
      const phoneParam = sharePhone.trim()
        ? `customerPhone=${encodeURIComponent(sharePhone.trim())}&`
        : shareContext?.customerEmail
        ? `customerEmail=${encodeURIComponent(shareContext.customerEmail)}&`
        : '';
      return `${getBaseAppUrl()}/?${phoneParam}invoiceId=${shareContext.invoiceId}`;
    }
    if (serverUrls?.viewUrl) return `${getBaseAppUrl()}${serverUrls.viewUrl}`;
    if (shareContext?.shareUrl) return shareContext.shareUrl;
    return getBaseAppUrl();
  }, [shareContext, sharePhone, serverUrls, isCustomVoucher]);

  const directWhatsAppHref = useMemo(() => {
    const custName =
      shareContext?.customerName ||
      (isPurchaseDoc ? 'Supplier' : isExpenseDoc ? 'Recipient' : 'Customer');
    const invNum = shareContext?.invoiceNumber || pdfPayload.filename.replace(/\.pdf$/i, '');
    const company = shareContext?.companyName || 'Our Business';
    const totalLine = shareContext?.totalFormatted
      ? `\n*${isDashboardDoc ? 'Total Sales' : 'Total'}:* ${shareContext.totalFormatted}`
      : '';
    const paidLine = isCustomVoucher && shareContext?.paidFormatted
      ? `\n*${isDashboardDoc ? 'Total Expenses' : 'Paid'}:* ${shareContext.paidFormatted}`
      : '';
    const balLine =
      !shareContext?.isNormalInvoice && shareContext?.balanceFormatted
        ? `\n*${isDashboardDoc ? 'Net Profit / Loss' : 'Balance Due'}:* ${shareContext.balanceFormatted}`
        : '';
    const pdfDownloadUrl = serverUrls?.downloadUrl ? `${getBaseAppUrl()}${serverUrls.downloadUrl}` : '';
    const pdfLine = pdfDownloadUrl
      ? `\n📄 *Download PDF ${isPurchaseDoc ? 'Purchase Statement' : isExpenseDoc ? 'Expense Voucher' : isSalesDoc ? 'Sales Payments Statement' : isCustomerDoc ? 'Customer Statement' : isDashboardDoc ? 'Profit & Loss Statement' : 'Invoice'}:*\n${pdfDownloadUrl}\n`
      : '';

    const message = isPurchaseDoc
      ? `Hello *${custName}*!\n\n` +
        `Purchase Record *${invNum}* from *${company}* is ready.${totalLine}${paidLine}${balLine}${pdfLine}\n` +
        `View Purchase PDF Online:\n${syncShareUrl}\n\n` +
        `Thank you!\n*${company}*`
      : isExpenseDoc
      ? `Hello *${custName}*!\n\n` +
        `Expense Record *${invNum}* from *${company}* is ready.${totalLine}${paidLine}${balLine}${pdfLine}\n` +
        `View Expense PDF Online:\n${syncShareUrl}\n\n` +
        `Thank you!\n*${company}*`
      : isSalesDoc
      ? `Hello *${custName}*!\n\n` +
        `Sales & Payments Statement (*${invNum}*) from *${company}* is ready.${totalLine}${paidLine}${balLine}${pdfLine}\n` +
        `View Statement PDF Online:\n${syncShareUrl}\n\n` +
        `Thank you!\n*${company}*`
      : isCustomerDoc
      ? `Hello *${custName}*!\n\n` +
        `Customer Account Statement (*${invNum}*) from *${company}* is ready.${totalLine}${paidLine}${balLine}${pdfLine}\n` +
        `View Customer Statement PDF Online:\n${syncShareUrl}\n\n` +
        `Thank you!\n*${company}*`
      : isDashboardDoc
      ? `Hello!\n\n` +
        `Dashboard Profit & Loss Statement (*${invNum}*) for *${company}* is ready.${totalLine}${paidLine}${balLine}${pdfLine}\n` +
        `View Statement PDF Online:\n${syncShareUrl}\n\n` +
        `Regards,\n*${company}*`
      : `Hello *${custName}*!\n\n` +
        `Your Invoice *${invNum}* from *${company}* is ready.${totalLine}${balLine}${pdfLine}\n` +
        `View Invoice Online:\n${syncShareUrl}\n\n` +
        `Thank you!\n*${company}*`;

    return buildWhatsAppLink(sharePhone, message, shareContext?.currency);
  }, [shareContext, pdfPayload.filename, serverUrls, syncShareUrl, sharePhone, isPurchaseDoc, isExpenseDoc, isSalesDoc, isCustomerDoc, isDashboardDoc, isCustomVoucher]);

  const getResolvedShareUrl = async (): Promise<string> => {
    if (shareContext?.invoiceId && !isCustomVoucher) {
      const phoneParam = sharePhone.trim()
        ? `customerPhone=${encodeURIComponent(sharePhone.trim())}&`
        : shareContext?.customerEmail
        ? `customerEmail=${encodeURIComponent(shareContext.customerEmail)}&`
        : '';
      return `${getBaseAppUrl()}/?${phoneParam}invoiceId=${shareContext.invoiceId}`;
    }
    if (serverUrls?.viewUrl) return `${getBaseAppUrl()}${serverUrls.viewUrl}`;
    if (shareContext?.shareUrl) return shareContext.shareUrl;
    // Otherwise create temporary hosted PDF link
    const uploaded = await uploadTempPdf(pdfPayload.base64, pdfPayload.filename);
    if (uploaded) {
      return `${getBaseAppUrl()}${uploaded.viewUrl}`;
    }
    return getBaseAppUrl();
  };

  const handleShareWhatsApp = () => {
    openExternalLink(directWhatsAppHref, '_blank');
  };

  const handleShareEmail = async () => {
    setIsUploadingShareLink(true);
    const linkUrl = await getResolvedShareUrl();
    setIsUploadingShareLink(false);

    const custName =
      shareContext?.customerName ||
      (isPurchaseDoc ? 'Supplier' : isExpenseDoc ? 'Recipient' : 'Customer');
    const invNum = shareContext?.invoiceNumber || pdfPayload.filename.replace(/\.pdf$/i, '');
    const company = shareContext?.companyName || 'Our Business';
    const totalLine = shareContext?.totalFormatted
      ? `\n${isDashboardDoc ? 'Total Sales' : 'Total Amount'}: ${shareContext.totalFormatted}`
      : '';
    const paidLine = isCustomVoucher && shareContext?.paidFormatted
      ? `\n${isDashboardDoc ? 'Total Expenses' : 'Amount Paid'}: ${shareContext.paidFormatted}`
      : '';
    const balLine =
      !shareContext?.isNormalInvoice && shareContext?.balanceFormatted
        ? `\n${isDashboardDoc ? 'Net Profit / Loss' : 'Balance Due'}: ${shareContext.balanceFormatted}`
        : '';

    const subject = isPurchaseDoc
      ? `Purchase Details ${invNum} - ${company}`
      : isExpenseDoc
      ? `Expense Details ${invNum} - ${company}`
      : isSalesDoc
      ? `Sales Payments Statement ${invNum} - ${company}`
      : isCustomerDoc
      ? `Customer Account Statement ${invNum} - ${company}`
      : isDashboardDoc
      ? `Dashboard Profit & Loss Statement ${invNum} - ${company}`
      : `Invoice ${invNum} from ${company}`;
    const body = isPurchaseDoc
      ? `Dear ${custName},\n\n` +
        `Please find purchase details ${invNum}.${totalLine}${paidLine}${balLine}\n\n` +
        `View / Download Purchase PDF:\n${linkUrl}\n\n` +
        `Regards,\n${company}`
      : isExpenseDoc
      ? `Dear ${custName},\n\n` +
        `Please find expense details ${invNum}.${totalLine}${paidLine}${balLine}\n\n` +
        `View / Download Expense PDF:\n${linkUrl}\n\n` +
        `Regards,\n${company}`
      : isSalesDoc
      ? `Dear ${custName},\n\n` +
        `Please find the Sales & Payments Statement (${invNum}).${totalLine}${paidLine}${balLine}\n\n` +
        `View / Download Statement PDF:\n${linkUrl}\n\n` +
        `Regards,\n${company}`
      : isCustomerDoc
      ? `Dear ${custName},\n\n` +
        `Please find the Customer Account Statement (${invNum}).${totalLine}${paidLine}${balLine}\n\n` +
        `View / Download Customer Statement PDF:\n${linkUrl}\n\n` +
        `Regards,\n${company}`
      : isDashboardDoc
      ? `Hello,\n\n` +
        `Please find the Dashboard Profit & Loss Statement (${invNum}) for ${company}.${totalLine}${paidLine}${balLine}\n\n` +
        `View / Download P&L Statement PDF:\n${linkUrl}\n\n` +
        `Regards,\n${company}`
      : `Dear ${custName},\n\n` +
        `Your invoice ${invNum} is ready.${totalLine}${balLine}\n\n` +
        `View / Download Invoice:\n${linkUrl}\n\n` +
        `Thank you,\n${company}`;

    const mailUrl = buildMailtoLink(shareContext?.customerEmail || '', subject, body);
    openExternalLink(mailUrl, '_self');
  };

  const handleCopyShareLink = async () => {
    setIsUploadingShareLink(true);
    const linkUrl = await getResolvedShareUrl();
    setIsUploadingShareLink(false);
    const ok = await copyTextToClipboard(linkUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      setShareStatusMsg('Copy not supported in this browser.');
    }
  };

  const containerWidth = viewportSize.width;
  const containerHeight = viewportSize.height;

  const baseFitWidth = useMemo(() => {
    const horizontalPad = containerWidth < 640 ? 16 : 48;
    return Math.min(Math.max(containerWidth - horizontalPad, 220), 860);
  }, [containerWidth]);

  const pagePxWidth = useMemo(() => {
    if (zoomPercent === 'auto') {
      return baseFitWidth;
    }
    return Math.max(80, Math.round((baseFitWidth * zoomPercent) / 100));
  }, [zoomPercent, baseFitWidth]);

  const isCustomZoom = zoomPercent !== 'auto';
  // Generous pan margins ensure 4-way (up/down/left/right) movement works freely on every screen & zoom level
  const panPadX = isCustomZoom
    ? Math.max(160, Math.round(containerWidth * 0.45))
    : Math.max(80, Math.round(containerWidth * 0.14));
  const panPadY = isCustomZoom
    ? Math.max(140, Math.round(containerHeight * 0.35))
    : Math.max(80, Math.round(containerHeight * 0.12));

  const zoomedContentWidth = useMemo(() => {
    return Math.max(containerWidth, pagePxWidth) + panPadX * 2;
  }, [containerWidth, pagePxWidth, panPadX]);

  const minStageHeight = useMemo(() => {
    return containerHeight + panPadY * 2;
  }, [containerHeight, panPadY]);

  const cancelMomentum = () => {
    if (momentumRafRef.current !== null) {
      cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }
  };

  const captureZoomCenter = (clientX?: number, clientY?: number) => {
    const el = viewportRef.current;
    if (!el || el.scrollWidth <= 0 || el.scrollHeight <= 0) return;
    const rect = el.getBoundingClientRect();
    const offsetX = clientX !== undefined ? Math.max(0, Math.min(el.clientWidth, clientX - rect.left)) : el.clientWidth / 2;
    const offsetY = clientY !== undefined ? Math.max(0, Math.min(el.clientHeight, clientY - rect.top)) : el.clientHeight / 2;
    pendingZoomFocusRef.current = {
      ratioX: (el.scrollLeft + offsetX) / el.scrollWidth,
      ratioY: (el.scrollTop + offsetY) / el.scrollHeight,
      offsetX,
      offsetY,
    };
  };

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el || pages.length === 0) return;

    if (!hasInitializedScrollRef.current) {
      hasInitializedScrollRef.current = true;
      el.scrollLeft = Math.max(0, Math.round((el.scrollWidth - el.clientWidth) / 2));
      el.scrollTop = Math.max(0, Math.round(panPadY - 20));
      return;
    }

    const pending = pendingZoomFocusRef.current;
    if (!pending) return;
    pendingZoomFocusRef.current = null;

    if (zoomPercent === 'auto') {
      el.scrollLeft = Math.max(0, Math.round((el.scrollWidth - el.clientWidth) / 2));
      const targetTop = Math.max(0, pending.ratioY * el.scrollHeight - (pending.offsetY ?? el.clientHeight / 2));
      el.scrollTop = targetTop;
      return;
    }

    const offsetX = pending.offsetX ?? el.clientWidth / 2;
    const offsetY = pending.offsetY ?? el.clientHeight / 2;
    const nextLeft = Math.max(0, pending.ratioX * el.scrollWidth - offsetX);
    const nextTop = Math.max(0, pending.ratioY * el.scrollHeight - offsetY);
    el.scrollLeft = nextLeft;
    el.scrollTop = nextTop;
  }, [zoomPercent, pagePxWidth, pages.length, zoomedContentWidth, panPadY]);

  // Mouse drag-to-pan (desktop)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const state = dragPanRef.current;
      const el = viewportRef.current;
      if (!state.active || !el) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      el.scrollLeft = state.startScrollLeft - dx;
      el.scrollTop = state.startScrollTop - dy;
    };

    const handleMouseUp = () => {
      if (!dragPanRef.current.active) return;
      dragPanRef.current.active = false;
      setIsDraggingPan(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, []);

  // Native non-passive touch (1-finger pan + inertia, 2-finger pinch zoom, double-tap) & Ctrl+wheel zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || isRendering || renderFailed || pages.length === 0) return;

    let mode: 'none' | 'pan' | 'pinch' = 'none';
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let lastX = 0;
    let lastY = 0;
    let lastMoveTime = 0;
    let vx = 0;
    let vy = 0;
    let totalTouchTravel = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    let pinchStartDist = 0;
    let pinchStartZoom = 100;
    let pinchRatioX = 0.5;
    let pinchRatioY = 0.5;

    const getTouchDistAndMid = (t1: Touch, t2: Touch) => {
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const rect = el.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      return { dist: Math.max(10, dist), midX, midY };
    };

    const onTouchStart = (e: TouchEvent) => {
      cancelMomentum();
      if (e.touches.length === 1) {
        const t = e.touches[0];
        mode = 'pan';
        startX = t.clientX;
        startY = t.clientY;
        lastX = t.clientX;
        lastY = t.clientY;
        lastMoveTime = performance.now();
        vx = 0;
        vy = 0;
        totalTouchTravel = 0;
        startScrollLeft = el.scrollLeft;
        startScrollTop = el.scrollTop;
        setIsDraggingPan(true);
      } else if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        mode = 'pinch';
        setIsDraggingPan(false);
        const { dist, midX, midY } = getTouchDistAndMid(e.touches[0], e.touches[1]);
        pinchStartDist = dist;
        pinchStartZoom = typeof zoomPercentRef.current === 'number' ? zoomPercentRef.current : 100;
        pinchRatioX = (el.scrollLeft + midX) / Math.max(1, el.scrollWidth);
        pinchRatioY = (el.scrollTop + midY) / Math.max(1, el.scrollHeight);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'pan' && e.touches.length === 1) {
        if (e.cancelable) e.preventDefault();
        const t = e.touches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        totalTouchTravel = Math.max(totalTouchTravel, Math.hypot(dx, dy));

        const now = performance.now();
        const dt = Math.max(8, now - lastMoveTime);
        vx = (lastX - t.clientX) / dt;
        vy = (lastY - t.clientY) / dt;
        lastX = t.clientX;
        lastY = t.clientY;
        lastMoveTime = now;

        el.scrollLeft = startScrollLeft - dx;
        el.scrollTop = startScrollTop - dy;
      } else if (mode === 'pinch' && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const { dist, midX, midY } = getTouchDistAndMid(e.touches[0], e.touches[1]);
        const nextZoom = Math.min(400, Math.max(25, Math.round(pinchStartZoom * (dist / pinchStartDist))));
        pendingZoomFocusRef.current = {
          ratioX: pinchRatioX,
          ratioY: pinchRatioY,
          offsetX: midX,
          offsetY: midY,
        };
        setZoomPercent(nextZoom);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 1 && mode === 'pinch') {
        const t = e.touches[0];
        mode = 'pan';
        startX = t.clientX;
        startY = t.clientY;
        lastX = t.clientX;
        lastY = t.clientY;
        lastMoveTime = performance.now();
        startScrollLeft = el.scrollLeft;
        startScrollTop = el.scrollTop;
        vx = 0;
        vy = 0;
        return;
      }

      if (e.touches.length === 0) {
        const prevMode = mode;
        mode = 'none';
        setIsDraggingPan(false);

        // Double-tap quick zoom toggle
        if (prevMode === 'pan' && totalTouchTravel < 10 && e.changedTouches.length > 0) {
          const ct = e.changedTouches[0];
          const now = performance.now();
          if (now - lastTapTime < 280 && Math.hypot(ct.clientX - lastTapX, ct.clientY - lastTapY) < 28) {
            lastTapTime = 0;
            captureZoomCenter(ct.clientX, ct.clientY);
            setZoomPercent((prev) => (prev === 'auto' ? 180 : 'auto'));
            return;
          }
          lastTapTime = now;
          lastTapX = ct.clientX;
          lastTapY = ct.clientY;
        }

        // Smooth inertial coasting after fast finger swipe
        if (prevMode === 'pan' && (Math.abs(vx) > 0.12 || Math.abs(vy) > 0.12)) {
          let curVx = vx * 16;
          let curVy = vy * 16;
          const step = () => {
            curVx *= 0.92;
            curVy *= 0.92;
            el.scrollLeft += curVx;
            el.scrollTop += curVy;
            if (Math.abs(curVx) > 0.35 || Math.abs(curVy) > 0.35) {
              momentumRafRef.current = requestAnimationFrame(step);
            } else {
              momentumRafRef.current = null;
            }
          };
          momentumRafRef.current = requestAnimationFrame(step);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        cancelMomentum();
        captureZoomCenter(e.clientX, e.clientY);
        const delta = e.deltaY < 0 ? 15 : -15;
        setZoomPercent((prev) => {
          const current = prev === 'auto' ? 100 : prev;
          return Math.min(400, Math.max(25, current + delta));
        });
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelMomentum();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [isRendering, renderFailed, pages.length]);

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || isRendering || renderFailed) return;
    const el = viewportRef.current;
    if (!el) return;
    // Do not hijack clicks on native scrollbars
    const rect = el.getBoundingClientRect();
    if (e.clientX - rect.left >= el.clientWidth || e.clientY - rect.top >= el.clientHeight) {
      return;
    }
    cancelMomentum();
    e.preventDefault();
    dragPanRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
    };
    setIsDraggingPan(true);
  };

  const handleViewportDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (isRendering || renderFailed) return;
    captureZoomCenter(e.clientX, e.clientY);
    setZoomPercent((prev) => (prev === 'auto' ? 180 : 'auto'));
  };

  const handleZoomOut = () => {
    captureZoomCenter();
    setZoomPercent((prev) => {
      const current = prev === 'auto' ? 100 : prev;
      const step = current <= 100 ? 15 : 25;
      return Math.max(25, current - step);
    });
  };

  const handleZoomIn = () => {
    captureZoomCenter();
    setZoomPercent((prev) => {
      const current = prev === 'auto' ? 100 : prev;
      const step = current < 100 ? 15 : 25;
      return Math.min(400, current + step);
    });
  };

  const handleResetAutoSize = () => {
    captureZoomCenter();
    setZoomPercent('auto');
  };

  const handleCenterView = () => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollTo({
      left: Math.max(0, Math.round((el.scrollWidth - el.clientWidth) / 2)),
      top: Math.max(0, Math.round(panPadY - 20)),
      behavior: 'smooth',
    });
  };

  const handleNudgePan = (dx: number, dy: number) => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
  };

  const overlayNode = (
    <div
      data-no-pull-refresh="true"
      className="fixed inset-0 z-[200] w-full h-[100dvh] bg-slate-950 text-slate-100 flex flex-col overflow-hidden print:hidden"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Top Full-Screen Header Bar with Back + Share + Download + Print */}
      <header className="shrink-0 bg-slate-900/95 backdrop-blur-xl border-b border-slate-800 px-3 sm:px-5 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 z-20 shadow-lg">
        {/* Left: Back Button + Document Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-white/10 transition active:scale-95 cursor-pointer shadow-sm"
          >
            <ArrowLeft className={`w-4 h-4 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
            <span>{labels.back}</span>
          </button>

          <div className="min-w-0 flex items-center gap-2">
            <div className="hidden sm:flex w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 items-center justify-center text-indigo-400 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
                {title || pdfPayload.filename}
              </h2>
              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                {subtitle && <span className="truncate max-w-[160px] sm:max-w-[260px]">{subtitle}</span>}
                {pages.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold shrink-0">
                    {labels.page} 1 {labels.of} {pages.length}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Zoom + Share + Download + Print */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Zoom Controls */}
          <div className="hidden md:flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomPercent !== 'auto' && zoomPercent <= 25}
              className="p-1.5 text-slate-300 hover:text-white disabled:opacity-35 rounded-lg hover:bg-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono font-bold text-slate-200 min-w-[44px] text-center select-none">
              {zoomPercent === 'auto' ? '100%' : `${zoomPercent}%`}
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomPercent !== 'auto' && zoomPercent >= 400}
              className="p-1.5 text-slate-300 hover:text-white disabled:opacity-35 rounded-lg hover:bg-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetAutoSize}
              className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition cursor-pointer ${
                zoomPercent === 'auto'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700'
              }`}
              title={labels.autoSize}
            >
              {labels.fit}
            </button>
          </div>

          {/* Convert PDF Language Selector */}
          {onChangePdfLanguage && (
            <div
              className="flex items-center gap-1.5 bg-slate-800/95 hover:bg-slate-700/95 border border-indigo-400/35 rounded-xl px-2 sm:px-2.5 py-1.5 shadow-sm transition"
              title={labels.pdfLangLabel}
            >
              {isUpdatingPages ? (
                <Loader2 className="w-3.5 h-3.5 text-indigo-300 animate-spin shrink-0" />
              ) : (
                <Languages className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              )}
              <select
                aria-label={labels.pdfLangLabel}
                value={selectedPdfLangUi}
                onChange={(e) => {
                  const next = e.target.value as Language;
                  setSelectedPdfLangUi(next);
                  setIsUpdatingPages(true);
                  requestAnimationFrame(() => {
                    onChangePdfLanguage(next);
                  });
                }}
                dir="ltr"
                className="bg-transparent text-white font-bold text-xs outline-none cursor-pointer pr-0.5 max-w-[92px] sm:max-w-none"
              >
                {PDF_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                    {opt.nativeLabel} ({opt.shortLabel})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Share Button */}
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-950/40 transition active:scale-95 cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>{labels.share}</span>
          </button>

          {/* Download Button — native top-level attachment link when in iframe so sandbox never blocks download */}
          {isInIframe && serverUrls?.downloadUrl ? (
            <a
              href={serverUrls.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setDownloadDone(true);
                setTimeout(() => setDownloadDone(false), 2500);
              }}
              className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-white font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer ${
                downloadDone
                  ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950/40'
                  : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-950/40'
              }`}
            >
              {downloadDone ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">{downloadDone ? 'Saved' : labels.download}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleDownloadClick}
              disabled={isDownloading}
              className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl disabled:opacity-60 text-white font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer ${
                downloadDone
                  ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950/40'
                  : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-950/40'
              }`}
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : downloadDone ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">{downloadDone ? 'Saved' : labels.download}</span>
            </button>
          )}

          {/* Print Button */}
          <button
            type="button"
            onClick={handlePrintClick}
            className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs border border-white/10 transition active:scale-95 cursor-pointer"
            title={labels.print}
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">{labels.print}</span>
          </button>
        </div>
      </header>

      {/* Mobile Compact Zoom Bar */}
      <div className="md:hidden shrink-0 bg-slate-900/70 border-b border-slate-800/80 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400 font-medium truncate">{pdfPayload.filename}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoomPercent !== 'auto' && zoomPercent <= 25}
            className="p-1.5 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 rounded-lg cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 font-mono font-bold text-slate-200 min-w-[38px] text-center select-none">
            {zoomPercent === 'auto' ? '100%' : `${zoomPercent}%`}
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoomPercent !== 'auto' && zoomPercent >= 400}
            className="p-1.5 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 rounded-lg cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetAutoSize}
            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
              zoomPercent === 'auto'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
            title={labels.autoSize}
          >
            {labels.fit}
          </button>
        </div>
      </div>

      {/* Full-Screen Scrollable & 4-Way Draggable PDF Canvas Viewport */}
      <main
        ref={viewportRef}
        dir="ltr"
        tabIndex={0}
        onMouseDown={handleViewportMouseDown}
        onDoubleClick={handleViewportDoubleClick}
        style={{
          touchAction: !isRendering && !renderFailed ? 'none' : 'auto',
          WebkitOverflowScrolling: 'touch',
        }}
        className={`flex-1 min-h-0 block overflow-auto overscroll-contain bg-slate-950 outline-none ${
          !isRendering && !renderFailed
            ? isDraggingPan
              ? 'cursor-grabbing select-none'
              : 'cursor-grab select-none'
            : ''
        }`}
      >
        {isRendering ? (
          <div className="min-h-full w-full flex flex-col items-center justify-center gap-3 text-slate-400 py-16 px-4">
            <Loader2 className="w-9 h-9 text-indigo-400 animate-spin" />
            <p className="text-xs sm:text-sm font-semibold">{labels.loading}</p>
          </div>
        ) : renderFailed ? (
          <div className="min-h-full w-full flex flex-col items-center justify-center gap-3 max-w-4xl mx-auto p-4 sm:p-6">
            <div className="w-full p-3 bg-slate-900 border border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">{labels.fallbackNote}</span>
              <div className="flex gap-2">
                {serverUrls?.viewUrl ? (
                  <a
                    href={serverUrls.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{labels.openTab}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenInTab}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{labels.openTab}</span>
                  </button>
                )}
              </div>
            </div>
            <iframe
              src={`${pdfPayload.blobUrl}#toolbar=0&navpanes=0&view=FitH`}
              title={title || pdfPayload.filename}
              className="w-full flex-1 min-h-[70vh] rounded-xl bg-white border border-slate-800"
            />
          </div>
        ) : (
          <div
            style={{
              width: `${zoomedContentWidth}px`,
              minHeight: `${minStageHeight}px`,
              paddingTop: `${panPadY}px`,
              paddingBottom: `${panPadY}px`,
              paddingLeft: `${panPadX}px`,
              paddingRight: `${panPadX}px`,
            }}
            className="flex flex-col items-center justify-start gap-4 sm:gap-6 box-border"
          >
            {pages.map((p) => (
              <div
                key={p.pageNum}
                style={{ width: `${pagePxWidth}px` }}
                className="bg-white rounded-lg sm:rounded-xl shadow-2xl shadow-black/70 ring-1 ring-white/10 overflow-hidden shrink-0"
              >
                <img
                  src={p.dataUrl}
                  alt={`${title || 'Document'} - Page ${p.pageNum}`}
                  className="w-full h-auto block select-none pointer-events-none"
                  draggable={false}
                />
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Floating Quick Pan & Center HUD when rendered */}
      {!isRendering && !renderFailed && pages.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[205] flex items-center gap-1 bg-slate-900/90 backdrop-blur-md border border-white/15 rounded-xl p-1 shadow-2xl pointer-events-auto">
          <button
            type="button"
            onClick={() => handleNudgePan(-120, 0)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Move Left"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleNudgePan(0, -140)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Move Up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleNudgePan(0, 140)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Move Down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleNudgePan(120, 0)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Move Right"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={handleCenterView}
            className="p-1.5 text-indigo-300 hover:text-white hover:bg-indigo-600/40 rounded-lg transition cursor-pointer"
            title="Center PDF"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Share Sheet Overlay inside Full-Screen PDF Preview */}
      {showShareModal && (
        <div className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
          <div
            className="absolute inset-0"
            onClick={() => setShowShareModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    {isPurchaseDoc
                      ? (language === 'ur' ? 'پرچیز پی ڈی ایف شیئر کریں' : 'Share Purchase PDF')
                      : isExpenseDoc
                      ? (language === 'ur' ? 'ایکسپینس پی ڈی ایف شیئر کریں' : 'Share Expense PDF')
                      : isSalesDoc
                      ? (language === 'ur' ? 'سیلز پیمنٹس اسٹیٹمنٹ شیئر کریں' : 'Share Sales Payments PDF')
                      : isCustomerDoc
                      ? (language === 'ur' ? 'کسٹمر اسٹیٹمنٹ پی ڈی ایف شیئر کریں' : 'Share Customer Statement PDF')
                      : isDashboardDoc
                      ? (language === 'ur' ? 'ڈیش بورڈ منافع و نقصان PDF شیئر کریں' : 'Share Profit & Loss Statement PDF')
                      : labels.shareTitle}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400 truncate max-w-[230px]">
                    {pdfPayload.filename}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Recipient WhatsApp Number — Direct send when number is provided, directory only when empty */}
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
              <label className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>
                  {isPurchaseDoc
                    ? (language === 'ur' ? 'سپلائر / ریسیپینٹ واٹس ایپ نمبر' : 'Supplier / Recipient WhatsApp Number')
                    : isExpenseDoc
                    ? (language === 'ur' ? 'ریسیپینٹ / وینڈر واٹس ایپ نمبر' : 'Recipient / Vendor WhatsApp Number')
                    : labels.whatsapp}
                </span>
              </label>
              <input
                type="text"
                value={sharePhone}
                onChange={(e) => setSharePhone(e.target.value)}
                placeholder={labels.phonePlaceholder}
                dir="ltr"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-500 transition"
              />
              {cleanSharePhone ? (
                <a
                  href={directWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowShareModal(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>{labels.sendDirectWhatsapp} (+{cleanSharePhone})</span>
                </a>
              ) : canSharePdfFile ? (
                <button
                  type="button"
                  onClick={handleNativeSharePdf}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-indigo-950/40"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>{labels.selectDirectory}</span>
                </button>
              ) : (
                <a
                  href={directWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowShareModal(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>{labels.sendWhatsapp}</span>
                </a>
              )}
              <p className="text-[10px] text-slate-400">
                {cleanSharePhone ? `${labels.directoryHint}` : labels.shareFileHint}
              </p>
            </div>

            {/* 2. Phone directory fallback link for WhatsApp when no number is entered */}
            {!cleanSharePhone && canSharePdfFile && (
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{labels.sendWhatsapp}</span>
              </button>
            )}

            {/* 3. Email & Copy Link Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShareEmail}
                disabled={isUploadingShareLink}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
              >
                <Mail className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="truncate">{labels.email}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyShareLink}
                disabled={isUploadingShareLink}
                className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                  copiedLink
                    ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-white/10 text-slate-100'
                }`}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span className="truncate">{labels.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-300 shrink-0" />
                    <span className="truncate">
                      {isCustomVoucher
                        ? (language === 'ur' ? 'PDF لنک کاپی کریں' : 'Copy PDF Link')
                        : labels.copyLink}
                    </span>
                  </>
                )}
              </button>
            </div>

            {shareStatusMsg && (
              <p className="text-[11px] text-amber-400 text-center">{shareStatusMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(overlayNode, document.body) : overlayNode}
      {!onPrint && pages.length > 0 && typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print:block w-full bg-white m-0 p-0">
            {pages.map((p) => (
              <img
                key={`print-${p.pageNum}`}
                src={p.dataUrl}
                alt={`${title || 'Invoice'} - Page ${p.pageNum}`}
                className="w-full h-auto block m-0 p-0"
              />
            ))}
          </div>,
          document.body
        )
      }
    </>
  );
}
