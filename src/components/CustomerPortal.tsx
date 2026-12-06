import React, { useState, useEffect, useRef } from 'react';
import { Customer, UserTenant, Invoice, Language } from '../types';
import { getInvoices, getCustomerPayments, getCustomerReturns } from '../db';
import { translations } from '../translations';
import { FileText, LogOut, CheckCircle, Clock, DollarSign, Printer, Download, Globe, Coins, ShieldAlert, Award, MessageSquare, X, Share2, Link, Mail, Eye } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import FullScreenPdfPreview from './FullScreenPdfPreview';
import { buildCustomerAccountStatementPdfDoc, buildInvoicePdfDoc, createPdfPreviewPayload, PdfPreviewPayload, safeStr, saveOrPreviewPdf, warmLogoCache } from '../utils/pdfExport';
import { getPdfLabels } from '../utils/pdfI18n';
import { cleanPhoneForWhatsApp, getDefaultPhoneCode } from '../utils/phone';
import { getBaseAppUrl, copyTextToClipboard, openExternalLink } from '../utils/links';
import { getCustomerAccessTimeSummary } from '../utils/accessTime';
import { PWAInstallButton } from './PWAInstallButton';

const bilingualTerms = {
  invoiceTitle: { en: 'TAX INVOICE', ar: 'فاتورة ضريبية مبسطة', ur: 'ٹیکس انوائس', bn: 'ট্যাক্স চালান (চালানপত্র)', hi: 'टैक्स इनवॉइस' },
  invoiceTitleNoTax: { en: 'INVOICE', ar: 'فاتورة', ur: 'انوائس', bn: 'চালানপত্র', hi: 'इनवॉइस' },
  invoiceNumber: { en: 'Invoice Number', ar: 'رقم الفاتورة', ur: 'انوائس نمبر', bn: 'চালান নম্বর', hi: 'इनवॉइस नंबर' },
  date: { en: 'Date of Issue', ar: 'تاريخ الإصدار', ur: 'تاریخ اجراء', bn: 'ইস্যুর তারিখ', hi: 'जारी करने की तिथि' },
  dueDate: { en: 'Due Date', ar: 'تاريخ الاستحقاق', ur: 'آخری تاریخ', bn: 'পরিশোধের শেষ তারিখ', hi: 'देय तिथि' },
  billedTo: { en: 'Billed To (Buyer)', ar: 'الفاتورة إلى (العميل)', ur: 'بل بنام (خریدار)', bn: 'ক্রেতার বিবরণ', hi: 'बिल प्राप्तकर्ता (क्रेता)' },
  status: { en: 'Payment Status', ar: 'حالة السداد', ur: 'ادائیگی کی صورتحال', bn: 'পরিশোধের অবস্থা', hi: 'भुगतान की स्थिति' },
  description: { en: 'Description / Particulars', ar: 'البيان / تفاصيل السلع', ur: 'تفصیل / سامان کا نام', bn: 'বিবরণ / পণ্যের নাম', hi: 'विवरण / विशेष' },
  qty: { en: 'Qty', ar: 'الكمية', ur: 'مقدار', bn: 'পরিমাণ', hi: 'मात्रा' },
  price: { en: 'Unit Price', ar: 'سعر الوحدة', ur: 'یونٹ کی قیمت', bn: 'একক মূল্য', hi: 'इकाई मूल्य' },
  total: { en: 'Total Amount', ar: 'المجموع الإجمالي', ur: 'کل رقم', bn: 'মোট টাকা', hi: 'कुल राशि' },
  subtotal: { en: 'Subtotal (Excl. VAT)', ar: 'المجموع الفرعي (خاضع للضريبة)', ur: 'ذیلی کل (ٹیکس کے بغیر)', bn: 'উপ-মোট (ভ্যাট ছাড়া)', hi: 'उप-योग (बिना टैक्स)' },
  subtotalNoTax: { en: 'Subtotal', ar: 'المجموع الفرعي', ur: 'ذیلی کل', bn: 'উপ-মোট', hi: 'उप-योग' },
  tax: { en: 'VAT (Tax Amount)', ar: 'ضريبة القيمة المضافة', ur: 'ٹیکس رقم (واٹ)', bn: 'ভ্যাট / কর', hi: 'वैट (टैक्स राशि)' },
  discount: { en: 'Discount', ar: 'الخصم الممنوح', ur: 'رعایت / ڈسکاؤنٹ', bn: 'ছাড় (ডিসকাউন্ট)', hi: 'छूट (डिस्काउंट)' },
  totalPayable: { en: 'Total Payable (Incl. VAT)', ar: 'إجمالي المبلغ المستحق', ur: 'قابل ادائیگی رقم (ٹیکس سمیت)', bn: 'সর্বমোট প্রদেয়', hi: 'कुल देय राशि (टैक्स सहित)' },
  totalPayableNoTax: { en: 'Total Payable', ar: 'إجمالي المبلغ المستحق', ur: 'قابل ادائیگی رقم', bn: 'সর্বমোট প্রদেয়', hi: 'कुल देय राशि' },
  amountPaid: { en: 'Amount Paid', ar: 'المبلغ المدفوع', ur: 'ادا شدہ رقم', bn: 'পরিশোধিত টাকা', hi: 'भुगतान की गई राशि' },
  balanceDue: { en: 'Balance Due', ar: 'المتبقي المستحق', ur: 'باقی رقم', bn: 'বকেয়া টাকা', hi: 'शेष राशि' },
  notes: { en: 'Notes & Payment Terms', ar: 'الشروط وملاحظات الدفع', ur: 'نوٹ اور شرائط', bn: 'শর্তাবলী ও নোট', hi: 'नोट और भुगतान की शर्तें' },
  trn: { en: 'VAT TRN (Seller Tax ID)', ar: 'الرقم الضريبي للمنشأة', ur: 'سپلائر ٹیکس رجسٹریشن نمبر', bn: 'বিক্রেতার ট্যাক্স আইডি (TRN)', hi: 'विक्रेता टैक्स आईडी (TRN)' },
  buyerTrn: { en: 'Buyer Tax ID (TRN)', ar: 'الرقم الضريبي للمشتري', ur: 'خریدار ٹیکس رجسٹریشن نمبر', bn: 'ক্রেতার ট্যাক্স আইডি (TRN)', hi: 'क्रेता टैक्स आईडी (TRN)' },
  authorizedSign: { en: 'Prepared / Authorized Signature', ar: 'توقيع الجهة المعتمد', ur: 'مجاز دستخط', bn: 'অনুমোদিত স্বাক্ষর', hi: 'अधिकृत हस्ताक्षर' },
  thankYou: { en: 'Thank you for your business!', ar: 'نشكركم على تعاملكم معنا ونقدر ثقتكم!', ur: 'آپ کے تعاون کا شکریہ!', bn: 'আমাদের সাথে ব্যবসা করার জন্য ধন্যবাদ!', hi: 'आपके व्यवसाय के लिए धन्यवाद!' },
  paidStatus: { en: 'PAID', ar: 'مدفوعة', ur: 'ادا شدہ', bn: 'পরিশোধিত', hi: 'भुगतान किया गया' },
  unpaidStatus: { en: 'UNPAID', ar: 'غير مدفوعة', ur: 'غیر ادا شدہ', bn: 'অপরিশোধিত', hi: 'अवैतनिक' },
  via: { en: 'Via', ar: 'وسيلة الدفع', ur: 'بذریعہ', bn: 'মাধ্যমে', hi: 'के माध्यम से' }
};

const getBilingualValueAndForward = (
  key: keyof typeof bilingualTerms,
  lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'both',
  secondaryLang: 'ar' | 'ur' | 'bn' | 'hi' = 'ar'
) => {
  const item = bilingualTerms[key];
  if (lang === 'en') return <span className="font-sans leading-relaxed">{item.en}</span>;
  if (lang === 'ar') return <span className="font-sans font-semibold leading-relaxed text-right block" dir="rtl">{item.ar}</span>;
  if (lang === 'ur') return <span className="font-sans font-semibold leading-relaxed text-right block" dir="rtl">{item.ur}</span>;
  if (lang === 'bn') return <span className="font-sans leading-relaxed">{item.bn}</span>;
  if (lang === 'hi') return <span className="font-sans leading-relaxed">{item.hi}</span>;

  // Bilingual / Both Mode
  const secondaryText = item[secondaryLang] || item.ar;
  const isRtlSec = secondaryLang === 'ar' || secondaryLang === 'ur';

  return (
    <div className="flex flex-col text-[100%] leading-tight font-sans">
      <span className="font-semibold text-slate-800 tracking-tight">{item.en}</span>
      <span className="text-slate-600 font-bold mt-0.5 text-[80%]" dir={isRtlSec ? "rtl" : "ltr"}>
        {secondaryText}
      </span>
    </div>
  );
};

const getBilingualStringAndForward = (
  key: keyof typeof bilingualTerms,
  lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'both',
  secondaryLang: 'ar' | 'ur' | 'bn' | 'hi' = 'ar',
  separator: string = ' / '
) => {
  const item = bilingualTerms[key];
  if (lang === 'en') return item.en;
  if (lang === 'ar') return item.ar;
  if (lang === 'ur') return item.ur;
  if (lang === 'bn') return item.bn;
  if (lang === 'hi') return item.hi;

  const secondaryText = item[secondaryLang] || item.ar;
  return `${item.en}${separator}${secondaryText}`;
};

interface CustomerPortalProps {
  customer: Customer;
  merchant: UserTenant;
  onSignOut: () => void;
  initialInvoiceId?: string | null;
}

export default function CustomerPortal({ customer, merchant, onSignOut, initialInvoiceId }: CustomerPortalProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (merchant?.logoUrl) {
      void warmLogoCache(merchant.logoUrl);
    }
  }, [merchant?.logoUrl]);
  const customerAccessSummary = getCustomerAccessTimeSummary(customer, nowMs, merchant.language);

  // Pull all invoices matching this customer profile
  const invoices = customer.id.startsWith('guest-')
    ? getInvoices(merchant.id).filter(inv => inv.id === customer.id.replace('guest-', ''))
    : getInvoices(merchant.id).filter(inv => inv.customerId === customer.id);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(() => {
    if (initialInvoiceId) {
      const match = invoices.find(inv => inv.id === initialInvoiceId);
      if (match) return match;
    }
    return null;
  });
  const [filter, setFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [receiptLang, setReceiptLang] = useState<'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'both'>('both');
  const [sharingPhone, setSharingPhone] = useState(() => customer.phone && !customer.phone.includes('unregistered') ? customer.phone : '');
  const [countryCode, setCountryCode] = useState(() => {
    if (merchant.currency === 'AED') return '971';
    if (merchant.currency === 'PKR') return '92';
    if (merchant.currency === 'SAR') return '966';
    if (merchant.phone) {
      const clean = merchant.phone.replace(/\D/g, '');
      if (clean.startsWith('971')) return '971';
      if (clean.startsWith('92')) return '92';
      if (clean.startsWith('966')) return '966';
    }
    return '971';
  });

  const [copiedInvoiceId, setCopiedInvoiceId] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);
  const invoicePaperRef = useRef<HTMLDivElement | null>(null);

  const isGuestLinkVisit = customer.id.startsWith('guest-');
  const isDirectLinkVisit = isGuestLinkVisit || Boolean(initialInvoiceId);

  useEffect(() => {
    if (initialInvoiceId) {
      const match = invoices.find(inv => inv.id === initialInvoiceId);
      if (match) {
        setSelectedInvoice(match);
      }
    }
  }, [initialInvoiceId, invoices.length]);

  useEffect(() => {
    setShowSharePanel(false);
    if (invoicePaperRef.current) {
      invoicePaperRef.current.scrollTop = 0;
    }
  }, [selectedInvoice?.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedInvoice && !fullScreenPdfState) {
        setSelectedInvoice(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleCopyLink = (inv: Invoice) => {
    const portalUrl = `${getBaseAppUrl()}/?invoiceId=${inv.id}`;
    copyTextToClipboard(portalUrl).then(() => {
      setCopiedInvoiceId(inv.id);
      setTimeout(() => setCopiedInvoiceId(null), 3000);
    }).catch(err => {
      console.error('Failed to copy text: ', err);
    });
  };

  const handleNativeShare = (inv: Invoice) => {
    const portalUrl = `${getBaseAppUrl()}/?invoiceId=${inv.id}`;
    const shareData = {
      title: `Invoice ${inv.invoiceNumber} - ${merchant.companyName}`,
      text: `Hello! View and download my tax invoice of amount ${currencySymbol}${Number(inv.total || 0).toFixed(2)} from ${merchant.companyName} dynamically.`,
      url: portalUrl,
    };
    if (navigator.share) {
      navigator.share(shareData).then(() => {
        setShareSuccess(true);
        setTimeout(() => setShareSuccess(false), 2000);
      }).catch(err => {
        console.warn('Native share error or dismissed:', err);
      });
    } else {
      handleCopyLink(inv);
    }
  };

  const shareViaEmail = (inv: Invoice) => {
    const portalUrl = `${getBaseAppUrl()}/?invoiceId=${inv.id}`;
    const subject = encodeURIComponent(`Invoice ${inv.invoiceNumber} from ${merchant.companyName}`);
    const body = encodeURIComponent(
      `Dear customer,\n\nPlease click on the link below to view, download, or share your tax invoice (${inv.invoiceNumber}) of amount ${currencySymbol}${Number(inv.total || 0).toFixed(2)} from ${merchant.companyName} without needing to log in:\n\n${portalUrl}\n\nThank you for choosing ${merchant.companyName}!\nBest regards,\n${merchant.companyName}`
    );
    openExternalLink(`mailto:?subject=${subject}&body=${body}`, '_self');
  };

  // Ledger stats calculation
  const totalInvoiced = invoices.reduce((sum, inv) => sum + inv.total, 0);
  const totalPaid = invoices.filter(inv => inv.status === 'paid').reduce((sum, inv) => sum + inv.total, 0);
  const balanceDue = totalInvoiced - totalPaid;

  const filteredInvoices = invoices.filter(inv => {
    if (filter === 'paid') return inv.status === 'paid';
    if (filter === 'unpaid') return inv.status === 'unpaid';
    return true;
  });

  const currencySymbol = merchant.currency === 'USD' ? '$' : merchant.currency === 'AED' ? 'AED ' : merchant.currency === 'PKR' ? 'Rs ' : merchant.currency === 'SAR' ? 'SAR ' : merchant.currency === 'EUR' ? '€' : '';

  const secondaryLang: 'ar' | 'ur' | 'hi' = merchant.language === 'ur' ? 'ur' : merchant.language === 'hi' ? 'hi' : 'ar';

  const getBilingualValue = (key: keyof typeof bilingualTerms, lang: 'en' | 'ar' | 'ur' | 'hi' | 'both') => 
    getBilingualValueAndForward(key, lang, secondaryLang);

  const getBilingualString = (key: keyof typeof bilingualTerms, lang: 'en' | 'ar' | 'ur' | 'hi' | 'both') => 
    getBilingualStringAndForward(key, lang, secondaryLang);

  const handlePrint = () => {
    window.print();
  };

  const [fullScreenPdfState, setFullScreenPdfState] = useState<{
    invoice?: Invoice;
    pdfLanguage: Language;
    payload: PdfPreviewPayload;
    statementSummary?: {
      title: string;
      subtitle: string;
      docRef: string;
      totalBilled: number;
      totalCredits: number;
      netBalance: number;
      onDownload: (langOverride?: Language) => void;
    };
  } | null>(null);

  const openFullScreenPdfPreview = (inv: Invoice) => {
    try {
      const initialLang: Language = receiptLang === 'both' ? (merchant.language || 'en') : receiptLang;
      const doc = buildInvoicePdfDoc({
        invoice: inv,
        tenant: merchant,
        customer,
        showLogo: true,
        language: initialLang,
      });
      const payload = createPdfPreviewPayload(doc, `Invoice_${inv.invoiceNumber || inv.id || 'Document'}.pdf`);
      setFullScreenPdfState(prev => {
        if (prev?.payload.blobUrl) {
          try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
        }
        return { invoice: inv, pdfLanguage: initialLang, payload };
      });
    } catch (err) {
      console.error('Failed to open full screen PDF preview:', err);
    }
  };

  const closeFullScreenPdfPreview = () => {
    setFullScreenPdfState(prev => {
      if (prev?.payload.blobUrl) {
        try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
      }
      return null;
    });
  };

  const generateInvoicePDF = (inv: Invoice, langOverride?: Language) => {
    try {
      const resolvedLang: Language = langOverride || (receiptLang === 'both' ? (merchant.language || 'en') : receiptLang);
      const doc = buildInvoicePdfDoc({
        invoice: inv,
        tenant: merchant,
        customer,
        showLogo: true,
        language: resolvedLang,
      });
      saveOrPreviewPdf(doc, `Invoice_${inv.invoiceNumber || inv.id || 'Document'}.pdf`);
    } catch (err) {
      console.error('Failed to export invoice PDF format:', err);
    }
  };

  const openCustomerStatementPdf = () => {
    try {
      const initialLang: Language = receiptLang === 'both' ? (merchant.language || 'en') : receiptLang;
      const today = new Date().toISOString().split('T')[0];
      const safeName = safeStr(customer.name, 'Customer').replace(/\s+/g, '_');
      const filename = `Account_Statement_${safeName}_${today}.pdf`;
      const custPays = getCustomerPayments(merchant.id, customer.id);
      const custRets = getCustomerReturns(merchant.id, customer.id);
      const doc = buildCustomerAccountStatementPdfDoc({
        customer,
        invoices,
        customerPayments: custPays,
        customerReturns: custRets,
        tenant: merchant,
        showLogo: true,
        language: initialLang,
      });
      const payload = createPdfPreviewPayload(doc, filename);

      const consumedInvIds = new Set<string>();
      let stmtBilled = 0;
      let stmtCredits = 0;
      invoices
        .filter(inv => inv.status !== 'normal')
        .forEach(inv => {
          consumedInvIds.add(inv.id);
          const tot = Math.max(0, Number(inv.total) || 0);
          stmtBilled += tot;
          const hist = Array.isArray(inv.paymentHistory) ? inv.paymentHistory : [];
          if (hist.length > 0) {
            hist.forEach(inst => {
              stmtCredits += Math.max(0, Number(inst.amount) || 0);
            });
          } else {
            const paid = inv.amountPaid !== undefined ? Math.max(0, Number(inv.amountPaid) || 0) : inv.status === 'paid' ? tot : 0;
            stmtCredits += paid;
          }
        });
      custPays
        .filter(p => !p.invoiceId || !consumedInvIds.has(p.invoiceId))
        .forEach(p => {
          stmtCredits += Math.max(0, Number(p.amount) || 0);
        });
      custRets.forEach(r => {
        stmtCredits += Math.max(0, Number(r.totalAmount) || 0);
      });

      setFullScreenPdfState(prev => {
        if (prev?.payload.blobUrl) {
          try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
        }
        return {
          pdfLanguage: initialLang,
          payload,
          statementSummary: {
            title: `${getPdfLabels(initialLang).customerStmtTitle} — ${customer.name}`,
            subtitle: `${merchant.companyName || 'Account Statement'} • ${customer.id}`,
            docRef: `${customer.id} (${today})`,
            totalBilled: Math.round(stmtBilled * 100) / 100,
            totalCredits: Math.round(stmtCredits * 100) / 100,
            netBalance: Math.round((stmtBilled - stmtCredits) * 100) / 100,
            onDownload: (langOverride?: Language) => {
              const dlDoc = buildCustomerAccountStatementPdfDoc({
                customer,
                invoices,
                customerPayments: getCustomerPayments(merchant.id, customer.id),
                customerReturns: getCustomerReturns(merchant.id, customer.id),
                tenant: merchant,
                showLogo: true,
                language: langOverride || initialLang,
              });
              saveOrPreviewPdf(dlDoc, filename);
            },
          },
        };
      });
    } catch (err) {
      console.error('Failed to open customer account statement PDF:', err);
    }
  };

  const switchPortalPdfLanguage = (nextLang: Language) => {
    if (!fullScreenPdfState) return;
    try {
      if (fullScreenPdfState.invoice) {
        const doc = buildInvoicePdfDoc({
          invoice: fullScreenPdfState.invoice,
          tenant: merchant,
          customer,
          showLogo: true,
          language: nextLang,
        });
        const nextPayload = createPdfPreviewPayload(doc, fullScreenPdfState.payload.filename);
        setFullScreenPdfState(prev => {
          if (!prev) return null;
          if (prev.payload.blobUrl) {
            try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
          }
          return { ...prev, pdfLanguage: nextLang, payload: nextPayload };
        });
      } else if (fullScreenPdfState.statementSummary) {
        const custPays = getCustomerPayments(merchant.id, customer.id);
        const custRets = getCustomerReturns(merchant.id, customer.id);
        const doc = buildCustomerAccountStatementPdfDoc({
          customer,
          invoices,
          customerPayments: custPays,
          customerReturns: custRets,
          tenant: merchant,
          showLogo: true,
          language: nextLang,
        });
        const nextPayload = createPdfPreviewPayload(doc, fullScreenPdfState.payload.filename);
        setFullScreenPdfState(prev => {
          if (!prev || !prev.statementSummary) return null;
          if (prev.payload.blobUrl) {
            try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
          }
          return {
            ...prev,
            pdfLanguage: nextLang,
            payload: nextPayload,
            statementSummary: {
              ...prev.statementSummary,
              title: `${getPdfLabels(nextLang).customerStmtTitle} — ${customer.name}`,
            },
          };
        });
      }
    } catch (err) {
      console.error('Failed to switch Portal PDF language:', err);
    }
  };

  const shareOnWhatsApp = (inv: Invoice, overridePhone?: string) => {
    const isNormal = inv.status === 'normal';
    const statusStr = inv.status === 'paid' ? 'PAID' : 'UNPAID';
    const amtPaid = inv.amountPaid !== undefined ? inv.amountPaid : (inv.status === 'paid' ? inv.total : 0);
    const balDue = inv.balanceDue !== undefined ? inv.balanceDue : (inv.status === 'paid' ? 0 : inv.total);
    const company = merchant.companyName || 'Our Business';
    
    const activePhone = overridePhone !== undefined ? overridePhone : (customer.phone && !customer.phone.includes('unregistered') ? customer.phone : '');
    
    // Process phone number dynamically with or without country code
    const defaultCode = getDefaultPhoneCode(merchant.currency);
    const cleanedNum = cleanPhoneForWhatsApp(activePhone, defaultCode);
    
    const portalUrl = `${getBaseAppUrl()}/?invoiceId=${inv.id}`;

    const text = `Hello! Here is your invoice from *${company}*:\n\n` +
                 `*Invoice Number*: ${inv.invoiceNumber}\n` +
                 `*Date*: ${inv.date}\n` +
                 `*Due Date*: ${inv.dueDate || 'N/A'}\n` +
                 `*Total Amount*: ${currencySymbol}${inv.total.toFixed(2)}\n` +
                 (isNormal ? `\n` :
                   `*Amount Paid*: ${currencySymbol}${amtPaid.toFixed(2)}\n` +
                   `*Remaining Balance*: ${currencySymbol}${balDue.toFixed(2)}\n` +
                   `*Status*: *${statusStr}*\n\n`) +
                 `You can view the full secure invoice online here:\n${portalUrl}`;

    const waUrl = cleanedNum 
      ? `https://api.whatsapp.com/send?phone=${cleanedNum}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    
    openExternalLink(waUrl, '_blank');
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col font-sans antialiased">
      {/* Printable Area Target block for Standard CSS Prints */}
      <div id="printable-area" className="hidden print:block text-black p-8 bg-white min-h-screen">
        {selectedInvoice && (
          <div className="space-y-6 text-xs font-sans leading-relaxed text-slate-800" dir={receiptLang === 'ar' || receiptLang === 'ur' ? 'rtl' : 'ltr'}>
            <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-4 items-start border-b pb-6 border-slate-200">
              <div className="sm:col-span-7 print:col-span-7 min-w-0">
                {merchant.logoUrl ? (
                  <img src={merchant.logoUrl} alt="Logo" className="max-h-12 max-w-xs object-contain mb-3" referrerPolicy="no-referrer" />
                ) : (
                  <div className="font-extrabold text-lg text-indigo-900 tracking-tight">{merchant.companyName}</div>
                )}
                <p className="font-bold text-slate-800 break-words">{merchant.companyName}</p>
                <p className="text-slate-500 break-words">{merchant.address || 'Headquarters Office'}</p>
                <p className="text-slate-500">Phone: {merchant.phone || '-'}</p>
                {merchant.taxNumber && <p className="text-slate-900 font-bold font-mono break-words">TRN VAT ID: {merchant.taxNumber}</p>}
              </div>
              <div className="sm:col-span-5 print:col-span-5 sm:text-right print:text-right min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-indigo-900 uppercase">
                  {getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'invoiceTitle' : 'invoiceTitleNoTax', receiptLang)}
                </h1>
                <p className="font-mono font-black text-base text-slate-900 mt-2">{selectedInvoice.invoiceNumber}</p>
                <div className="mt-3 sm:mt-4 space-y-1 text-slate-500">
                  <p>{getBilingualString('date', receiptLang)}: <strong className="text-slate-800 font-mono">{selectedInvoice.date}</strong></p>
                  {selectedInvoice.dueDate && <p>{getBilingualString('dueDate', receiptLang)}: <strong className="text-slate-800 font-mono">{selectedInvoice.dueDate}</strong></p>}
                  {selectedInvoice.status !== 'normal' && (
                    <p>{getBilingualString('status', receiptLang)}: <strong className="uppercase font-bold text-emerald-600">{selectedInvoice.status === 'paid' ? getBilingualString('paidStatus', receiptLang) : getBilingualString('unpaidStatus', receiptLang)}</strong></p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 sm:gap-6 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="min-w-0">
                <span className="font-extrabold text-[10px] uppercase text-slate-400 block tracking-wider">
                  {getBilingualString('billedTo', receiptLang)}:
                </span>
                <p className="font-black text-slate-900 text-sm mt-1 break-words">{customer.name}</p>
                <p className="text-slate-500 mt-1 break-words">{customer.email}</p>
                <p className="text-slate-500">{customer.phone}</p>
                <p className="text-slate-500 text-[10px] break-words">{customer.address}</p>
              </div>
              <div className="sm:text-right print:text-right flex flex-col justify-between min-w-0">
                <div>
                  <span className="font-extrabold text-[10px] uppercase text-slate-400 block tracking-wider">Default Currency / العملة:</span>
                  <span className="font-mono font-black text-sm text-indigo-950">{merchant.currency}</span>
                </div>
                {selectedInvoice.notes && (
                  <div className="text-slate-500 text-[10px] italic mt-2 break-words">
                    Note: {selectedInvoice.notes}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto print:overflow-visible w-full">
              <table className="w-full text-left border-collapse mt-4 text-xs table-auto sm:table-fixed">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-400 font-black tracking-wider uppercase text-[9px] bg-slate-50">
                    <th className="py-2 px-2 sm:px-3 w-[45%] sm:w-[45%] print:w-[45%]">{getBilingualString('description', receiptLang)}</th>
                    <th className="py-2 px-2 sm:px-3 text-right w-[18%] sm:w-[18%] print:w-[18%]">{getBilingualString('price', receiptLang)}</th>
                    <th className="py-2 px-1.5 sm:px-3 text-center w-[12%] sm:w-[12%] print:w-[12%]">{getBilingualString('qty', receiptLang)}</th>
                    {Number(selectedInvoice.taxAmount || 0) > 0 && (
                      <th className="py-2 px-1.5 sm:px-2 text-right w-[10%] sm:w-[10%] print:w-[10%]">Tax (%)</th>
                    )}
                    <th className="py-2 px-2 sm:px-3 text-right w-[18%] sm:w-[18%] print:w-[18%]">{getBilingualString('total', receiptLang)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-2 sm:px-3 break-words min-w-0">
                        <p className="font-bold text-slate-900">{item.productName}</p>
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-right font-mono whitespace-nowrap">{currencySymbol}{item.price.toFixed(2)}</td>
                      <td className="py-2.5 px-1.5 sm:px-3 text-center font-mono whitespace-nowrap">{item.quantity}</td>
                      {Number(selectedInvoice.taxAmount || 0) > 0 && (
                        <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono whitespace-nowrap">{selectedInvoice.taxRate ?? merchant.taxRate ?? 0}%</td>
                      )}
                      <td className="py-2.5 px-2 sm:px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        {currencySymbol}{item.total.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row justify-end pt-5 text-xs text-slate-900">
              <div className="w-full sm:max-w-xs space-y-2 border-t pt-4 border-slate-200">
                <div className="flex justify-between items-center gap-2">
                  <span className="truncate">{getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'subtotal' : 'subtotalNoTax', receiptLang)}:</span>
                  <span className="font-mono font-bold shrink-0">{currencySymbol}{selectedInvoice.subtotal.toFixed(2)}</span>
                </div>
                {Number(selectedInvoice.taxAmount || 0) > 0 && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="truncate">{getBilingualString('tax', receiptLang)} ({selectedInvoice.taxRate ?? merchant.taxRate ?? 0}%):</span>
                    <span className="font-mono text-slate-700 shrink-0">{currencySymbol}{selectedInvoice.taxAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center gap-2 border-t border-dashed pt-2 text-sm font-black text-indigo-950">
                  <span className="truncate">{getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'totalPayable' : 'totalPayableNoTax', receiptLang)}:</span>
                  <span className="font-mono shrink-0">{currencySymbol}{selectedInvoice.total.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {merchant.invoiceNotes && (
              <div className="border-t border-slate-200 pt-6 mt-12 text-[10px] text-slate-500 leading-relaxed font-sans bg-slate-50 p-4 rounded-xl">
                <strong className="block text-slate-700 mb-1 uppercase tracking-wider">Ref wire or swift coordinates:</strong>
                {merchant.invoiceNotes}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Screen View Container */}
      <div className="flex-1 flex flex-col h-[100dvh] min-h-0 overflow-hidden print:hidden">
        {/* Top Header navbar */}
        <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            {merchant.logoUrl ? (
              <img src={merchant.logoUrl} alt="Logo" className="max-h-10 max-w-[120px] sm:max-w-[140px] object-contain shrink-0" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center font-black text-sm text-white shadow-md shrink-0">
                OM
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-black tracking-tight text-white uppercase truncate">{merchant.companyName}</h1>
              <p className="text-[10px] text-slate-300 font-medium font-mono truncate">BILLING & INVOICES PORTAL</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-[10px] rounded-full font-bold border ${
                customerAccessSummary.tone === 'rose'
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                  : customerAccessSummary.tone === 'amber'
                  ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                  : 'bg-emerald-950/50 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono">{customerAccessSummary.remainingText}</span>
            </span>
            {/* Quick badges */}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 bg-violet-950/40 border border-violet-800/40 text-[10px] text-violet-200 rounded-full font-bold">
              <Award className="w-3.5 h-3.5 text-violet-400" />
              {isDirectLinkVisit ? 'Direct Invoice Access' : 'Verified Client Profile'}
            </span>
            <PWAInstallButton language={merchant.language} compact />
            <button 
              onClick={onSignOut}
              className="flex items-center gap-1.5 text-[11px] font-bold bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-100 py-2 px-3.5 rounded-xl border border-slate-700 hover:border-rose-500 transition duration-200 cursor-pointer shrink-0"
            >
              {isDirectLinkVisit ? <X className="w-3.5 h-3.5" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>{isDirectLinkVisit ? 'CLOSE' : 'LOGOUT / مخرج'}</span>
            </button>
          </div>
        </header>

        {/* Workspace core grid split */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto space-y-6 animate-fade-in">
          {/* Welcome greeting card with stats */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/45 p-5 sm:p-6 rounded-2xl border border-slate-800 shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <span className="text-[10px] text-indigo-300 font-extrabold uppercase tracking-widest bg-indigo-950/70 py-1 px-3 rounded-full border border-indigo-800/60">CUSTOMER DASHBOARD</span>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-3 flex flex-wrap items-center gap-2">
                <span>Welcome,</span>
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-white bg-clip-text text-transparent">{customer.name}!</span>
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {isDirectLinkVisit ? 'Viewing direct invoice link for:' : 'Logged in using:'}{' '}
                <strong className="font-mono text-white">{customer.email || customer.phone}</strong>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full md:w-auto shrink-0 font-mono">
              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 flex flex-col">
                <span className="text-[9px] text-slate-400 uppercase font-black tracking-wider flex items-center gap-1">
                  <Coins className="w-3 h-3 text-slate-400" /> Total Invoiced
                </span>
                <span className="text-xs sm:text-sm font-black text-white mt-1.5">{currencySymbol}{totalInvoiced.toFixed(2)}</span>
              </div>
              <div className="bg-emerald-950/20 p-3.5 rounded-xl border border-emerald-900/30 flex flex-col">
                <span className="text-[9px] text-emerald-400 uppercase font-black tracking-wider flex items-center gap-1">
                  <CheckCircle className="w-3 h-3 text-emerald-400" /> Total Paid
                </span>
                <span className="text-xs sm:text-sm font-black text-emerald-400 mt-1.5">{currencySymbol}{totalPaid.toFixed(2)}</span>
              </div>
              <div className="bg-amber-950/20 p-3.5 rounded-xl border border-amber-900/30 flex flex-col">
                <span className="text-[9px] text-amber-400 uppercase font-black tracking-wider flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-400" /> Balance Due
                </span>
                <span className="text-xs sm:text-sm font-black text-amber-400 mt-1.5">{currencySymbol}{balanceDue.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Table index container */}
          <div className="bg-slate-900/50 border border-slate-800 p-4 sm:p-6 rounded-2xl shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-400" />
                  YOUR VALUED STATEMENTS & TAX INVOICES
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">Below is a log of all transactions and legal invoices matching your customer domain profile database.</p>
              </div>

              {/* Statement PDF + Status query quick filters */}
              <div className="flex flex-wrap items-center gap-2">
                {!isDirectLinkVisit && (
                  <button
                    type="button"
                    onClick={openCustomerStatementPdf}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] transition shadow-lg shadow-indigo-950/40 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{merchant.language === 'ur' ? 'اکاؤنٹ اسٹیٹمنٹ PDF' : 'Account Statement PDF'}</span>
                  </button>
                )}
                <div className="bg-slate-950 p-1.5 rounded-xl border border-slate-800 flex gap-1">
                  {(['all', 'paid', 'unpaid'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase transition cursor-pointer ${
                        filter === f 
                          ? 'bg-indigo-600 text-white shadow-md' 
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* List Table Grid layout */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead>
                  <tr className="text-slate-400 font-extrabold text-[10px] uppercase border-b border-slate-800">
                    <th className="py-3 px-4">Invoice ID</th>
                    <th className="py-3 px-4">Invoice Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Grand Total</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 italic">
                        No invoices matches this query criteria currently.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono font-black text-white text-xs">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4 font-mono">{inv.date}</td>
                        <td className="py-3 px-4 font-mono">{inv.dueDate}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-white">
                          {currencySymbol}{Number(inv.total || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                            inv.status === 'paid' 
                              ? 'bg-emerald-950/50 border border-emerald-500/30 text-emerald-400' 
                              : inv.status === 'normal'
                              ? 'bg-indigo-950/50 border border-indigo-500/30 text-indigo-300'
                              : 'bg-amber-950/50 border border-amber-500/30 text-amber-400'
                          }`}>
                            {inv.status === 'paid' ? 'Paid' : inv.status === 'normal' ? 'Normal' : 'Unpaid'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <button
                              onClick={() => setSelectedInvoice(inv)}
                              className="bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/35 hover:border-indigo-500 text-indigo-200 hover:text-white font-bold px-2.5 py-1.5 rounded-lg transition duration-200 cursor-pointer text-[10px]"
                            >
                              View
                            </button>
                            <button
                              onClick={() => openFullScreenPdfPreview(inv)}
                              className="p-1.5 px-2.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/35 rounded-lg cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                              title="Full Screen PDF Preview"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              onClick={() => generateInvoicePDF(inv)}
                              className="p-1.5 px-2.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/35 rounded-lg cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                              title="Download PDF Invoice"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                            <button
                              onClick={() => shareOnWhatsApp(inv)}
                              className="p-1.5 px-2.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/35 rounded-lg cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                              title="Send on WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Detail PDF / Print Preview Modal backdrop popup */}
      <AnimatePresence>
        {selectedInvoice && (
          <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-0 sm:p-4 overflow-hidden print:hidden">
            <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm" onClick={() => setSelectedInvoice(null)} />

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-slate-900 border-0 sm:border sm:border-slate-700 rounded-none sm:rounded-2xl shadow-2xl max-w-3xl w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] min-h-0 flex flex-col relative overflow-hidden"
            >
              {/* Modal controls bar - Compact, high-contrast & pinned so invoice top + Close button are always completely visible */}
              <div className="px-3 sm:px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-col gap-2 shrink-0 text-xs">
                {/* Row 1: Title + Invoice # on left, Compact Mobile Lang Select + Prominent Close button pinned on right */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="font-extrabold text-white tracking-wide uppercase truncate text-[11px] sm:text-xs">
                      TAX RECEIPT
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-indigo-300 font-mono text-[10px] font-bold shrink-0">
                      #{selectedInvoice.invoiceNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Receipt language"
                      value={receiptLang}
                      onChange={(e) => setReceiptLang(e.target.value as 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'both')}
                      className="sm:hidden bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-100 outline-none cursor-pointer"
                    >
                      <option value="both">Dual</option>
                      <option value="en">EN</option>
                      <option value="ar">عربى</option>
                      <option value="ur">اردو</option>
                      <option value="bn">বাংলা</option>
                      <option value="hi">हिंदी</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(null)}
                      aria-label="Close invoice preview"
                      className="flex items-center gap-1 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-black py-1.5 px-2.5 sm:px-3 rounded-lg text-[11px] transition shadow-md shadow-rose-950/40 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span>CLOSE</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Desktop language pills + compact Action buttons */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                  <div className="hidden sm:flex bg-slate-900 p-0.5 rounded-lg border border-slate-700 flex-wrap items-center gap-0.5">
                    {(['en', 'ar', 'ur', 'bn', 'hi', 'both'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setReceiptLang(lang)}
                        className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                          receiptLang === lang ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        {lang === 'en' ? 'EN' : lang === 'ar' ? 'عربى' : lang === 'ur' ? 'اردو' : lang === 'bn' ? 'বাংলা' : lang === 'hi' ? 'हिंदी' : 'Dual'}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openFullScreenPdfPreview(selectedInvoice)}
                      className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black py-1 px-2 sm:px-2.5 rounded-lg text-[10px] transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>PDF PREVIEW</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => generateInvoicePDF(selectedInvoice)}
                      className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-black py-1 px-2 sm:px-2.5 rounded-lg text-[10px] transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => shareOnWhatsApp(selectedInvoice)}
                      className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-1 px-2 sm:px-2.5 rounded-lg text-[10px] transition cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WHATSAPP</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-black py-1 px-2 sm:px-2.5 rounded-lg text-[10px] transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PRINT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSharePanel(prev => !prev)}
                      className={`flex items-center gap-1 border font-black py-1 px-2 sm:px-2.5 rounded-lg text-[10px] transition cursor-pointer ${
                        showSharePanel
                          ? 'bg-violet-600 border-violet-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{merchant.language === 'ur' ? 'شیئر' : 'SHARE'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Collapsible Universal Sharing & Quick Copy Hub */}
              {showSharePanel && (
                <div className="bg-slate-950 border-b border-slate-800 p-3.5 sm:p-4 flex flex-col gap-3 font-sans shrink-0 max-h-[40dvh] overflow-y-auto">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-indigo-400 shrink-0" />
                      <div>
                        <h4 className="text-[11px] font-black text-white uppercase tracking-wider">
                          {merchant.language === 'ur' ? 'آسان شیئرنگ اور ورچوئل لنک' : 'Universal Document Sharing & Actions'}
                        </h4>
                        <p className="text-[10px] text-slate-300">
                          {merchant.language === 'ur' ? 'کسٹمر بغیر لاگ آن کیے بِل براہ راست دیکھ اور ڈاؤن لوڈ کر سکتا ہے' : 'Access link has zero friction — no sign-in or login barrier for clients.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(selectedInvoice)}
                        className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-[10px] font-bold transition duration-200 border cursor-pointer ${
                          copiedInvoiceId === selectedInvoice.id
                            ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                            : 'bg-indigo-600/15 hover:bg-indigo-600/30 border-indigo-500/35 text-indigo-200'
                        }`}
                      >
                        <Link className="w-3.5 h-3.5" />
                        <span>{copiedInvoiceId === selectedInvoice.id ? (merchant.language === 'ur' ? 'لنک کاپی ہو گیا! ✓' : 'Link Copied! ✓') : (merchant.language === 'ur' ? 'لنک کاپی کریں' : 'Copy Direct Link')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareViaEmail(selectedInvoice)}
                        className="flex items-center gap-1.5 py-1.5 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-slate-100 rounded-lg text-[10px] font-bold transition duration-200 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{merchant.language === 'ur' ? 'ای میل شیئر' : 'Email Invoice Link'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNativeShare(selectedInvoice)}
                        className="flex items-center gap-1.5 py-1.5 px-3 bg-violet-600 hover:bg-violet-500 text-white border border-violet-500 rounded-lg text-[10px] font-bold transition duration-200 cursor-pointer shadow-md shadow-violet-950/35"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>{shareSuccess ? 'Shared ✓' : (merchant.language === 'ur' ? 'موبائل شیئر' : 'Phone Share Sheet')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct WhatsApp Message Forward Panel */}
                  <div className="pt-2.5 border-t border-slate-800 flex flex-col md:flex-row items-start md:items-center gap-2.5 justify-between">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black text-slate-200 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                        {merchant.language === 'ur' ? 'واٹس ایپ پر بل بھیجیں:' : 'Send Invoice via WhatsApp Direct:'}
                      </span>
                      <span className="text-[9px] text-slate-400">
                        {merchant.language === 'ur' ? 'کنٹری کوڈ منتخب کر کے نمبر ٹائپ کریں' : 'Direct WhatsApp API integration — opens immediately on any device.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 w-full md:w-auto font-sans">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-emerald-400 outline-none transition font-sans cursor-pointer focus:border-emerald-500/60"
                      >
                        <option value="971">🇦🇪 +971 (UAE)</option>
                        <option value="92">🇵🇰 +92 (PK)</option>
                        <option value="966">🇸🇦 +966 (KSA)</option>
                        <option value="91">🇮🇳 +91 (IND)</option>
                        <option value="974">🇶🇦 +974 (QA)</option>
                        <option value="968">🇴🇲 +968 (OM)</option>
                        <option value="973">🇧🇭 +973 (BH)</option>
                        <option value="965">🇰🇼 +965 (KW)</option>
                        <option value="1">🇺🇸 +1 (US)</option>
                        <option value="44">🇬🇧 +44 (UK)</option>
                      </select>
                      <input 
                        type="text" 
                        placeholder="E.g., 0501234567 or 300123456" 
                        value={sharingPhone}
                        onChange={(e) => setSharingPhone(e.target.value)}
                        className="bg-slate-900 border border-slate-700 focus:border-emerald-500/60 rounded-lg px-3 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none transition w-full md:w-44 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => shareOnWhatsApp(selectedInvoice, sharingPhone)}
                        className="py-1.5 px-3.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-bold text-[10px] uppercase transition cursor-pointer flex items-center justify-center gap-1 shrink-0 shadow-md shadow-emerald-950/25"
                        title="Send PDF access via WhatsApp link"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{merchant.language === 'ur' ? 'میسج بھیجیں' : 'Send WhatsApp'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Invoice layout paper view */}
              <div
                ref={invoicePaperRef}
                className="flex-1 min-h-0 p-4 sm:p-7 overflow-y-auto overscroll-contain bg-white text-slate-800 font-sans border-t-4 border-indigo-600"
                dir={receiptLang === 'ar' || receiptLang === 'ur' ? 'rtl' : 'ltr'}
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start border-b pb-5 border-slate-200">
                  <div className="sm:col-span-7 min-w-0">
                    {merchant.logoUrl ? (
                      <img src={merchant.logoUrl} alt="Logo" className="max-h-14 max-w-[180px] w-auto object-contain mb-2.5" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="font-extrabold text-lg text-indigo-900 tracking-tight mb-1">{merchant.companyName}</div>
                    )}
                    <h2 className="font-bold text-slate-900 text-sm sm:text-base leading-tight break-words">{merchant.companyName}</h2>
                    <p className="text-slate-600 text-[11px] leading-relaxed mt-1 max-w-xs break-words">{merchant.address || 'Operations HQ'}</p>
                    <p className="text-slate-600 text-[11px]">Contact: {merchant.phone || '-'}</p>
                    {merchant.taxNumber && <p className="text-indigo-950 font-black text-xs font-mono mt-1 break-words">VAT/TRN: {merchant.taxNumber}</p>}
                  </div>
                  <div className="sm:col-span-5 sm:text-right min-w-0">
                    <h2 className="text-lg sm:text-xl font-black text-indigo-950 leading-snug break-words">
                      {getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'invoiceTitle' : 'invoiceTitleNoTax', receiptLang)}
                    </h2>
                    <span className="inline-block bg-slate-100 border border-slate-200 text-slate-900 font-mono font-bold text-xs px-2.5 py-1 rounded mt-1.5">
                      {selectedInvoice.invoiceNumber}
                    </span>
                    <div className="mt-2.5 sm:mt-3 space-y-1 text-slate-600 text-[11px]">
                      <p>{getBilingualString('date', receiptLang)}: <strong className="text-slate-900 font-mono">{selectedInvoice.date}</strong></p>
                      {selectedInvoice.dueDate && <p>{getBilingualString('dueDate', receiptLang)}: <strong className="text-slate-900 font-mono">{selectedInvoice.dueDate}</strong></p>}
                      {selectedInvoice.status !== 'normal' && (
                        <p>
                          {getBilingualString('status', receiptLang)}:{' '}
                          <strong className={`inline-block px-2 py-0.5 rounded uppercase font-black text-[10px] border ${
                            selectedInvoice.status === 'paid'
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                              : 'text-amber-700 bg-amber-50 border-amber-200'
                          }`}>
                            {selectedInvoice.status === 'paid' ? getBilingualString('paidStatus', receiptLang) : getBilingualString('unpaidStatus', receiptLang)}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 mt-4 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-500 text-[9px] uppercase block">
                      {getBilingualString('billedTo', receiptLang)}:
                    </span>
                    <p className="font-black text-slate-900 text-sm mt-1 break-words">{customer.name}</p>
                    {customer.email && <p className="text-slate-600 break-words">{customer.email}</p>}
                    {customer.phone && <p className="text-slate-600">{customer.phone}</p>}
                    {customer.address && <p className="text-slate-600 leading-relaxed text-[10px] mt-1 max-w-xs break-words">{customer.address}</p>}
                  </div>
                  <div className="sm:text-right flex flex-col justify-between min-w-0">
                    <div>
                      <span className="font-bold text-slate-500 text-[9px] uppercase block">Primary Account Currency / العملة:</span>
                      <strong className="font-mono text-indigo-950 font-black text-sm">{merchant.currency}</strong>
                    </div>
                    {selectedInvoice.notes && (
                      <p className="text-slate-600 text-[10px] italic mt-2 break-words">Comments: {selectedInvoice.notes}</p>
                    )}
                  </div>
                </div>

                 {/* Items loop */}
                <div className="overflow-x-auto mt-6">
                  <table className="w-full text-left border-collapse text-xs font-sans">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-600 font-black uppercase text-[9px] bg-slate-50">
                        <th className="py-2.5 px-3">{getBilingualString('description', receiptLang)}</th>
                        <th className="py-2.5 px-2 text-right">{getBilingualString('price', receiptLang)}</th>
                        <th className="py-2.5 px-2 text-center">{getBilingualString('qty', receiptLang)}</th>
                        {Number(selectedInvoice.taxAmount || 0) > 0 && (
                          <th className="py-2.5 px-2 text-right">Tax (%)</th>
                        )}
                        <th className="py-2.5 px-3 text-right">{getBilingualString('total', receiptLang)}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {(selectedInvoice.items || []).map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-3 px-3">
                            <p className="font-bold text-slate-900">{item.productName}</p>
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-slate-900 whitespace-nowrap">{currencySymbol}{Number(item.price || 0).toFixed(2)}</td>
                          <td className="py-3 px-2 text-center font-mono text-slate-900 whitespace-nowrap">{Number(item.quantity || 0)}</td>
                          {Number(selectedInvoice.taxAmount || 0) > 0 && (
                            <td className="py-3 px-2 text-right font-mono text-slate-600 whitespace-nowrap">{selectedInvoice.taxRate ?? merchant.taxRate ?? 0}%</td>
                          )}
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            {currencySymbol}{Number(item.total || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Total Summaries */}
                <div className="flex justify-end pt-5 text-xs text-slate-900 font-sans">
                  <div className="w-full sm:w-72 space-y-2 border-t pt-4 border-slate-200">
                    <div className="flex justify-between">
                      <span className="text-slate-600">{getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'subtotal' : 'subtotalNoTax', receiptLang)}:</span>
                      <span className="font-mono font-bold">{currencySymbol}{Number(selectedInvoice.subtotal || 0).toFixed(2)}</span>
                    </div>
                    {Number(selectedInvoice.taxAmount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">{getBilingualString('tax', receiptLang)} ({selectedInvoice.taxRate ?? merchant.taxRate ?? 0}%):</span>
                        <span className="font-mono text-slate-700">{currencySymbol}{Number(selectedInvoice.taxAmount || 0).toFixed(2)}</span>
                      </div>
                    )}
                    {Number(selectedInvoice.discount || 0) > 0 && (
                      <div className="flex justify-between text-rose-600">
                        <span>{getBilingualString('discount', receiptLang)}:</span>
                        <span className="font-mono font-bold">-{currencySymbol}{Number(selectedInvoice.discount || 0).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-dashed pt-2 text-xs font-black text-indigo-950">
                      <span>{getBilingualString(Number(selectedInvoice.taxAmount || 0) > 0 ? 'totalPayable' : 'totalPayableNoTax', receiptLang)}:</span>
                      <strong className="font-mono text-base">{currencySymbol}{Number(selectedInvoice.total || 0).toFixed(2)}</strong>
                    </div>
                    {selectedInvoice.status !== 'normal' && (
                      <>
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>{getBilingualString('amountPaid', receiptLang)}:</span>
                          <span className="font-mono">{currencySymbol}{Number(selectedInvoice.amountPaid !== undefined ? selectedInvoice.amountPaid : (selectedInvoice.status === 'paid' ? selectedInvoice.total : 0)).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-rose-700 font-extrabold border-t border-slate-100 pt-1">
                          <span>{getBilingualString('balanceDue', receiptLang)}:</span>
                          <span className="font-mono text-sm">{currencySymbol}{Number(selectedInvoice.balanceDue !== undefined ? selectedInvoice.balanceDue : (selectedInvoice.status === 'paid' ? 0 : selectedInvoice.total)).toFixed(2)}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Remittance coordinates */}
                {merchant.invoiceNotes && (
                  <div className="border-t border-slate-200 pt-6 mt-10 text-[9px] text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl">
                    <strong className="block text-slate-700 font-bold mb-1 uppercase tracking-wider">Payment / Routing wire instructions:</strong>
                    {merchant.invoiceNotes}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {fullScreenPdfState && (() => {
        if (fullScreenPdfState.statementSummary) {
          const summary = fullScreenPdfState.statementSummary;
          return (
            <FullScreenPdfPreview
              pdfPayload={fullScreenPdfState.payload}
              title={summary.title}
              subtitle={summary.subtitle}
              language={merchant.language}
              pdfLanguage={fullScreenPdfState.pdfLanguage}
              onChangePdfLanguage={switchPortalPdfLanguage}
              onBack={closeFullScreenPdfPreview}
              onDownload={() => summary.onDownload(fullScreenPdfState.pdfLanguage)}
              shareContext={{
                documentType: 'customer',
                invoiceNumber: summary.docRef,
                customerName: customer.name || 'Customer',
                customerPhone: customer.phone && !customer.phone.includes('unregistered') ? customer.phone : '',
                customerEmail: customer.email || '',
                companyName: merchant.companyName,
                currency: merchant.currency,
                totalFormatted: `${currencySymbol}${summary.totalBilled.toFixed(2)}`,
                paidFormatted: `${currencySymbol}${summary.totalCredits.toFixed(2)}`,
                balanceFormatted: `${currencySymbol}${Math.max(0, summary.netBalance).toFixed(2)}`,
              }}
            />
          );
        }

        const previewInv = fullScreenPdfState.invoice;
        if (!previewInv) return null;
        const balDue = previewInv.status === 'normal'
          ? 0
          : (previewInv.balanceDue !== undefined ? previewInv.balanceDue : (previewInv.status === 'paid' ? 0 : previewInv.total));
        const shareUrl = `${getBaseAppUrl()}/?invoiceId=${previewInv.id}`;

        return (
          <FullScreenPdfPreview
            pdfPayload={fullScreenPdfState.payload}
            title={`Invoice #${previewInv.invoiceNumber}`}
            subtitle={merchant.companyName}
            language={merchant.language}
            pdfLanguage={fullScreenPdfState.pdfLanguage}
            onChangePdfLanguage={switchPortalPdfLanguage}
            onBack={closeFullScreenPdfPreview}
            onDownload={() => generateInvoicePDF(previewInv, fullScreenPdfState.pdfLanguage)}
            onPrint={selectedInvoice?.id === previewInv.id ? handlePrint : undefined}
            shareContext={{
              invoiceId: previewInv.id,
              invoiceNumber: previewInv.invoiceNumber,
              customerName: customer.name || previewInv.customerName || 'Customer',
              customerPhone: customer.phone && !customer.phone.includes('unregistered') ? customer.phone : '',
              customerEmail: customer.email || '',
              companyName: merchant.companyName,
              currency: merchant.currency,
              totalFormatted: `${currencySymbol}${previewInv.total.toFixed(2)}`,
              balanceFormatted: `${currencySymbol}${balDue.toFixed(2)}`,
              isNormalInvoice: previewInv.status === 'normal',
              shareUrl,
            }}
          />
        );
      })()}
    </div>
  );
}
