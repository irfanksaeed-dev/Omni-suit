import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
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

export interface FullScreenPdfShareContext {
  invoiceId?: string;
  invoiceNumber?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  companyName?: string;
  currency?: string;
  totalFormatted?: string;
  balanceFormatted?: string;
  isNormalInvoice?: boolean;
  shareUrl?: string;
}

export interface FullScreenPdfPreviewProps {
  pdfPayload: PdfPreviewPayload;
  title?: string;
  subtitle?: string;
  language?: Language;
  onBack: () => void;
  onDownload?: () => void;
  onPrint?: () => void;
  shareContext?: FullScreenPdfShareContext;
}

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
  },
};

export default function FullScreenPdfPreview({
  pdfPayload,
  title,
  subtitle,
  language = 'en',
  onBack,
  onDownload,
  onPrint,
  shareContext,
}: FullScreenPdfPreviewProps) {
  const labels = UI_LABELS[language] || UI_LABELS.en;
  const isRtl = language === 'ar' || language === 'ur';

  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [isRendering, setIsRendering] = useState(true);
  const [renderFailed, setRenderFailed] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number | 'auto'>('auto');
  const viewportRef = useRef<HTMLElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 900
  );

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

  useEffect(() => {
    let cancelled = false;
    setServerUrls(null);
    uploadTempPdf(pdfPayload.base64, pdfPayload.filename).then((res) => {
      if (!cancelled && res) {
        setServerUrls(res);
      }
    });
    return () => {
      cancelled = true;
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
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    setSharePhone(shareContext?.customerPhone || '');
  }, [shareContext?.customerPhone]);

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showShareModal) {
          setShowShareModal(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, showShareModal]);

  // Render every PDF page onto high-DPI offscreen canvases -> crisp PNGs
  useEffect(() => {
    let cancelled = false;

    const renderPdf = async () => {
      setIsRendering(true);
      setRenderFailed(false);
      setPages([]);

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
        const pdfDoc = await loadingTask.promise;

        const rendered: RenderedPdfPage[] = [];
        const renderScale = typeof window !== 'undefined'
          ? Math.min(Math.max(window.devicePixelRatio || 2, 2), 2.75)
          : 2.25;

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale: renderScale });

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvas,
            canvasContext: ctx,
            viewport,
          }).promise;

          if (cancelled) break;
          rendered.push({
            pageNum,
            dataUrl: canvas.toDataURL('image/png'),
            width: viewport.width,
            height: viewport.height,
          });
        }

        if (!cancelled) {
          if (rendered.length === 0) {
            setRenderFailed(true);
          } else {
            setPages(rendered);
          }
          setIsRendering(false);
        }
      } catch (err) {
        console.warn('PDF.js inline preview failed, falling back to iframe:', err);
        if (!cancelled) {
          setRenderFailed(true);
          setIsRendering(false);
        }
      }
    };

    renderPdf();

    return () => {
      cancelled = true;
    };
  }, [pdfPayload]);

  useEffect(() => {
    if (pages.length > 0 && viewportRef.current) {
      viewportRef.current.scrollTo({ top: 0, left: 0 });
    }
  }, [pages.length]);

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

  const handleNativeSharePdf = async () => {
    setShareStatusMsg(null);
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      const pdfFile = new File([pdfPayload.blob], pdfPayload.filename, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: title || pdfPayload.filename,
          text: shareContext?.invoiceNumber
            ? `Invoice ${shareContext.invoiceNumber}${shareContext.companyName ? ` from ${shareContext.companyName}` : ''}`
            : pdfPayload.filename,
          files: [pdfFile],
        });
        setShowShareModal(false);
        return;
      }
      // Fallback: share URL + text via native share sheet
      const shareUrl = shareContext?.shareUrl || (shareContext?.invoiceId ? `${getBaseAppUrl()}/?invoiceId=${shareContext.invoiceId}` : getBaseAppUrl());
      await navigator.share({
        title: title || pdfPayload.filename,
        text: `Invoice ${shareContext?.invoiceNumber || ''}`,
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
    if (shareContext?.invoiceId) {
      const phoneParam = sharePhone.trim()
        ? `customerPhone=${encodeURIComponent(sharePhone.trim())}&`
        : shareContext?.customerEmail
        ? `customerEmail=${encodeURIComponent(shareContext.customerEmail)}&`
        : '';
      return `${getBaseAppUrl()}/?${phoneParam}invoiceId=${shareContext.invoiceId}`;
    }
    if (shareContext?.shareUrl) return shareContext.shareUrl;
    if (serverUrls?.viewUrl) return `${getBaseAppUrl()}${serverUrls.viewUrl}`;
    return getBaseAppUrl();
  }, [shareContext, sharePhone, serverUrls]);

  const directWhatsAppHref = useMemo(() => {
    const custName = shareContext?.customerName || 'Customer';
    const invNum = shareContext?.invoiceNumber || pdfPayload.filename.replace(/\.pdf$/i, '');
    const company = shareContext?.companyName || 'Our Business';
    const totalLine = shareContext?.totalFormatted ? `\n*Total:* ${shareContext.totalFormatted}` : '';
    const balLine =
      !shareContext?.isNormalInvoice && shareContext?.balanceFormatted
        ? `\n*Balance Due:* ${shareContext.balanceFormatted}`
        : '';
    const pdfDownloadUrl = serverUrls?.downloadUrl ? `${getBaseAppUrl()}${serverUrls.downloadUrl}` : '';
    const pdfLine = pdfDownloadUrl ? `\n📄 *Download PDF Invoice:*\n${pdfDownloadUrl}\n` : '';

    const message =
      `Hello *${custName}*!\n\n` +
      `Your Invoice *${invNum}* from *${company}* is ready.${totalLine}${balLine}${pdfLine}\n` +
      `View Invoice Online:\n${syncShareUrl}\n\n` +
      `Thank you!\n*${company}*`;

    return buildWhatsAppLink(sharePhone, message, shareContext?.currency);
  }, [shareContext, pdfPayload.filename, serverUrls, syncShareUrl, sharePhone]);

  const getResolvedShareUrl = async (): Promise<string> => {
    if (shareContext?.invoiceId) {
      const phoneParam = sharePhone.trim()
        ? `customerPhone=${encodeURIComponent(sharePhone.trim())}&`
        : shareContext?.customerEmail
        ? `customerEmail=${encodeURIComponent(shareContext.customerEmail)}&`
        : '';
      return `${getBaseAppUrl()}/?${phoneParam}invoiceId=${shareContext.invoiceId}`;
    }
    if (shareContext?.shareUrl) return shareContext.shareUrl;
    if (serverUrls?.viewUrl) return `${getBaseAppUrl()}${serverUrls.viewUrl}`;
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

    const custName = shareContext?.customerName || 'Customer';
    const invNum = shareContext?.invoiceNumber || pdfPayload.filename.replace(/\.pdf$/i, '');
    const company = shareContext?.companyName || 'Our Business';
    const totalLine = shareContext?.totalFormatted ? `\nTotal Amount: ${shareContext.totalFormatted}` : '';
    const balLine =
      !shareContext?.isNormalInvoice && shareContext?.balanceFormatted
        ? `\nBalance Due: ${shareContext.balanceFormatted}`
        : '';

    const subject = `Invoice ${invNum} from ${company}`;
    const body =
      `Dear ${custName},\n\n` +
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

  const baseFitWidth = useMemo(() => {
    const horizontalPad = containerWidth < 640 ? 16 : 48;
    return Math.min(Math.max(containerWidth - horizontalPad, 220), 860);
  }, [containerWidth]);

  const pageWidthStyle = useMemo(() => {
    if (zoomPercent === 'auto') {
      return { width: `${baseFitWidth}px`, maxWidth: '100%' };
    }
    const pxWidth = Math.max(80, Math.round((baseFitWidth * zoomPercent) / 100));
    return { width: `${pxWidth}px`, maxWidth: 'none' };
  }, [zoomPercent, baseFitWidth]);

  const handleZoomOut = () => {
    setZoomPercent((prev) => {
      const current = prev === 'auto' ? 100 : prev;
      const step = current <= 100 ? 10 : 20;
      return Math.max(10, current - step);
    });
  };

  const handleZoomIn = () => {
    setZoomPercent((prev) => {
      const current = prev === 'auto' ? 100 : prev;
      const step = current < 100 ? 10 : 20;
      return Math.min(250, current + step);
    });
  };

  const handleResetAutoSize = () => {
    setZoomPercent('auto');
  };

  return (
    <>
    <div
      className="fixed inset-0 z-[120] w-full h-[100dvh] bg-slate-950 text-slate-100 flex flex-col overflow-hidden print:hidden"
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
              disabled={zoomPercent !== 'auto' && zoomPercent <= 10}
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
              disabled={zoomPercent !== 'auto' && zoomPercent >= 250}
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
            disabled={zoomPercent !== 'auto' && zoomPercent <= 10}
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
            disabled={zoomPercent !== 'auto' && zoomPercent >= 250}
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

      {/* Full-Screen Scrollable PDF Canvas Viewport */}
      <main
        ref={viewportRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-slate-950 p-2 sm:p-5 md:p-8 flex flex-col gap-4 sm:gap-6"
      >
        {isRendering ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400 py-16">
            <Loader2 className="w-9 h-9 text-indigo-400 animate-spin" />
            <p className="text-xs sm:text-sm font-semibold">{labels.loading}</p>
          </div>
        ) : renderFailed ? (
          <div className="w-full h-full flex-1 flex flex-col items-center justify-center gap-3 max-w-4xl mx-auto">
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
          <div className="min-w-full w-fit flex flex-col items-center gap-4 sm:gap-6 pb-8 mx-auto">
            {pages.map((p) => (
              <div
                key={p.pageNum}
                style={pageWidthStyle}
                className="bg-white rounded-lg sm:rounded-xl shadow-2xl shadow-black/70 ring-1 ring-white/10 overflow-hidden shrink-0 transition-[width] duration-150"
              >
                <img
                  src={p.dataUrl}
                  alt={`${title || 'Invoice'} - Page ${p.pageNum}`}
                  className="w-full h-auto block select-none"
                  draggable={false}
                />
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Share Sheet Overlay inside Full-Screen PDF Preview */}
      {showShareModal && (
        <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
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
                  <h3 className="text-sm font-extrabold text-white">{labels.shareTitle}</h3>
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

            {/* 1. Customer WhatsApp Number — Direct send when number is provided, directory only when empty */}
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
              <label className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{labels.whatsapp}</span>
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
                    <span className="truncate">{labels.copyLink}</span>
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
