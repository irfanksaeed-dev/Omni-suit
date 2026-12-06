import React, { useState, useEffect } from 'react';
import { UserTenant, Invoice, Customer, Product, InvoiceItem, Language } from '../types';
import { translations, currencySymbols } from '../translations';
import { getInvoices, getCustomers, getProducts, addInvoice, editInvoice, deleteInvoice, getNextInvoiceId, getSales, getCustomerPayments, isLegacySeedInvoice, recordInvoicePartialPayment, pushServerSync } from '../db';
import { Plus, Trash2, Calendar, FileText, Printer, CheckCircle, Clock, Filter, AlertCircle, ShoppingCart, Download, Mail, MessageSquare, X, Edit, Eye, Send, Loader2, Check, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import ConfirmModal from './ConfirmModal';
import FullScreenPdfPreview from './FullScreenPdfPreview';
import { buildInvoicePdfDoc, buildSalesPaymentsStatementPdfDoc, createPdfPreviewPayload, PdfPreviewPayload, saveOrPreviewPdf, uploadTempPdf, warmLogoCache } from '../utils/pdfExport';
import { getPdfLabels } from '../utils/pdfI18n';
import { cleanPhoneForWhatsApp, getDefaultPhoneCode } from '../utils/phone';
import { getBaseAppUrl, copyTextToClipboard, openExternalLink } from '../utils/links';

const bilingualTerms = {
  invoiceTitle: {
    en: 'TAX INVOICE',
    ar: 'فاتورة ضريبية مبسطة',
    ur: 'ٹیکس انوائس',
    bn: 'ট্যাক্স চালান (চালানপত্র)',
    hi: 'टैक्स इनवॉइस'
  },
  invoiceTitleNoTax: {
    en: 'INVOICE',
    ar: 'فاتورة',
    ur: 'انوائس',
    bn: 'চালানপত্র',
    hi: 'इनवॉइस'
  },
  invoiceNumber: {
    en: 'Invoice Number',
    ar: 'رقم الفاتورة',
    ur: 'انوائس نمبر',
    bn: 'চালান নম্বর',
    hi: 'इनवॉइस नंबर'
  },
  date: {
    en: 'Date of Issue',
    ar: 'تاريخ الإصدار',
    ur: 'تاریخ اجراء',
    bn: 'ইস্যুর তারিখ',
    hi: 'जारी करने की तिथि'
  },
  dueDate: {
    en: 'Due Date',
    ar: 'تاريخ الاستحقاق',
    ur: 'آخری تاریخ',
    bn: 'পরিশোধের শেষ তারিখ',
    hi: 'देय तिथि'
  },
  billedTo: {
    en: 'Billed To (Buyer)',
    ar: 'الفاتورة إلى (العميل)',
    ur: 'بل بنام (خریدار)',
    bn: 'ক্রেতার বিবরণ',
    hi: 'बिल प्राप्तकर्ता (क्रेता)'
  },
  status: {
    en: 'Payment Status',
    ar: 'حالة السداد',
    ur: 'ادائیگی کی صورتحال',
    bn: 'পরিশোধের অবস্থা',
    hi: 'भुगतान की स्थिति'
  },
  description: {
    en: 'Description / Particulars',
    ar: 'البيان / تفاصيل السلع',
    ur: 'تفصیل / سامان کا نام',
    bn: 'বিবরণ / পণ্যের নাম',
    hi: 'विवरण / विशेष'
  },
  qty: {
    en: 'Qty',
    ar: 'الكمية',
    ur: 'مقدار',
    bn: 'পরিমাণ',
    hi: 'मात्रा'
  },
  price: {
    en: 'Unit Price',
    ar: 'سعر الوحدة',
    ur: 'یونٹ کی قیمت',
    bn: 'একক মূল্য',
    hi: 'इकाई मूल्य'
  },
  total: {
    en: 'Total Amount',
    ar: 'المجموع الإجمالي',
    ur: 'کل رقم',
    bn: 'মোট টাকা',
    hi: 'कुल राशि'
  },
  subtotal: {
    en: 'Subtotal (Excl. VAT)',
    ar: 'المجموع الفرعي (خاضع للضريبة)',
    ur: 'ذیلی کل (ٹیکس کے بغیر)',
    bn: 'উপ-মোট (ভ্যাট ছাড়া)',
    hi: 'उप-योग (बिना टैक्स)'
  },
  subtotalNoTax: {
    en: 'Subtotal',
    ar: 'المجموع الفرعي',
    ur: 'ذیلی کل',
    bn: 'উপ-মোট',
    hi: 'उप-योग'
  },
  tax: {
    en: 'VAT (Tax Amount)',
    ar: 'ضريبة القيمة المضافة',
    ur: 'ٹیکس رقم (واٹ)',
    bn: 'ভ্যাট / কর',
    hi: 'वैट (टैक्स राशि)'
  },
  discount: {
    en: 'Discount',
    ar: 'الخصم الممنوح',
    ur: 'رعایت / ڈسکاؤنٹ',
    bn: 'ছাড় (ডিসকাউন্ট)',
    hi: 'छूट (डिस्काउंट)'
  },
  totalPayable: {
    en: 'Total Payable (Incl. VAT)',
    ar: 'إجمالي المبلغ المستحق',
    ur: 'قابل ادائیگی رقم (ٹیکس سمیت)',
    bn: 'সর্বমোট প্রদেয়',
    hi: 'कुल देय राशि (टैक्स सहित)'
  },
  totalPayableNoTax: {
    en: 'Total Payable',
    ar: 'إجمالي المبلغ المستحق',
    ur: 'قابل ادائیگی رقم',
    bn: 'সর্বমোট প্রদেয়',
    hi: 'कुल देय राशि'
  },
  amountPaid: {
    en: 'Amount Paid',
    ar: 'المبلغ المدفوع',
    ur: 'ادا شدہ رقم',
    bn: 'পরিশোধিত টাকা',
    hi: 'भुगतान की गई राशि'
  },
  balanceDue: {
    en: 'Balance Due',
    ar: 'المتبقي المستحق',
    ur: 'باقی رقم',
    bn: 'বকেয়া টাকা',
    hi: 'शेष राशि'
  },
  notes: {
    en: 'Notes & Payment Terms',
    ar: 'الشروط وملاحظات الدفع',
    ur: 'نوٹ اور شرائط',
    bn: 'শর্তাবলী ও নোট',
    hi: 'नोट और भुगतान की शर्तें'
  },
  trn: {
    en: 'VAT TRN (Seller Tax ID)',
    ar: 'الرقم الضريبي للمنشأة',
    ur: 'سپلائر ٹیکس رجسٹریشن نمبر',
    bn: 'বিক্রেতার ট্যাক্স আইডি (TRN)',
    hi: 'विक्रेता टैक्स आईडी (TRN)'
  },
  buyerTrn: {
    en: 'Buyer Tax ID (TRN)',
    ar: 'الرقم الضريبي للمشتري',
    ur: 'خریدار ٹیکس رجسٹریشن نمبر',
    bn: 'ক্রেতার ট্যাক্স আইডি (TRN)',
    hi: 'क्रेता टैक्स आईडी (TRN)'
  },
  authorizedSign: {
    en: 'Prepared / Authorized Signature',
    ar: 'توقيع الجهة المعتمد',
    ur: 'مجاز دستخط',
    bn: 'অনুমোদিত স্বাক্ষর',
    hi: 'अधिकृत हस्ताक्षर'
  },
  thankYou: {
    en: 'Thank you for your business!',
    ar: 'نشكركم على تعاملكم معنا ونقدر ثقتكم!',
    ur: 'آپ کے تعاون کا شکریہ!',
    bn: 'আমাদের সাথে ব্যবসা করার জন্য ধন্যবাদ!',
    hi: 'आपके व्यवसाय के लिए धन्यवाद!'
  },
  paidStatus: {
    en: 'PAID',
    ar: 'مدفوعة',
    ur: 'ادا شدہ',
    bn: 'পরিশোধিত',
    hi: 'भुगतान किया गया'
  },
  unpaidStatus: {
    en: 'UNPAID',
    ar: 'غير مدفوعة',
    ur: 'غیر ادا شدہ',
    bn: 'অপরিশোধিত',
    hi: 'अवैतनिक'
  },
  via: {
    en: 'Via',
    ar: 'وسيلة الدفع',
    ur: 'بذریعہ',
    bn: 'মাধ্যমে',
    hi: 'के माध्यम से'
  }
};

const getBilingualValueAndForward = (
  key: keyof typeof bilingualTerms,
  lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'bilingual',
  secondaryLang: 'ar' | 'ur' | 'bn' | 'hi' = 'ar'
) => {
  const item = bilingualTerms[key];
  if (lang === 'en') return <span className="font-sans leading-relaxed">{item.en}</span>;
  if (lang === 'ar') return <span className="font-sans font-semibold leading-relaxed text-right block" dir="rtl">{item.ar}</span>;
  if (lang === 'ur') return <span className="font-sans font-semibold leading-relaxed text-right block" dir="rtl">{item.ur}</span>;
  if (lang === 'bn') return <span className="font-sans leading-relaxed">{item.bn}</span>;
  if (lang === 'hi') return <span className="font-sans leading-relaxed">{item.hi}</span>;

  // Bilingual Mode (English + Custom Secondary Language)
  const secondaryText = item[secondaryLang] || item.ar;
  const isRtlSec = secondaryLang === 'ar' || secondaryLang === 'ur';

  return (
    <div className="flex flex-col text-[100%] leading-tight font-sans">
      <span className="font-semibold text-slate-850 tracking-tight">{item.en}</span>
      <span className="text-slate-500 font-bold mt-0.5 text-[80%]" dir={isRtlSec ? "rtl" : "ltr"}>
        {secondaryText}
      </span>
    </div>
  );
};

const getBilingualStringAndForward = (
  key: keyof typeof bilingualTerms,
  lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'bilingual',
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

interface InvoicesModuleProps {
  user: UserTenant;
  onRefreshStats: () => void;
}

export default function InvoicesModule({ user, onRefreshStats }: InvoicesModuleProps) {
  const t = translations[user.language] || translations.en;
  const symbol = currencySymbols[user.currency] || '$';
  const isSandboxed = typeof window !== 'undefined' && window.self !== window.top;
  const isMobileDevice = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  const [invoices, setInvoices] = useState<Invoice[]>(() => getInvoices(user.id));
  const [customers] = useState<Customer[]>(() => getCustomers(user.id));
  const [products] = useState<Product[]>(() => getProducts(user.id));
  const salesList = getSales(user.id);

  // Filters
  const [searchInvoiceNum, setSearchInvoiceNum] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'overdue' | 'normal'>('all');

  // Active Printable Invoice Detail modal
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [manualWhatsApp, setManualWhatsApp] = useState('');
  const [viewMode, setViewMode] = useState<'sheet' | 'pdf'>('sheet');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [fullScreenPdfState, setFullScreenPdfState] = useState<{
    invoice?: Invoice;
    pdfLanguage: Language;
    filterLabel?: string;
    statementSummary?: {
      title: string;
      subtitle: string;
      totalBilled: number;
      totalCollected: number;
      totalDue: number;
    };
    payload: PdfPreviewPayload;
  } | null>(null);

  useEffect(() => {
    if (activeInvoice) {
      const matchingCust = customers.find(c => c.id === activeInvoice.customerId);
      setManualWhatsApp(matchingCust?.phone || '');
      setViewMode('sheet');
    } else {
      setManualWhatsApp('');
    }
  }, [activeInvoice, customers]);

  // New Invoice Form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [custSearchTerm, setCustSearchTerm] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState(() => getNextInvoiceId(user.id));
  const [customerId, setCustomerId] = useState('');
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [issueTime, setIssueTime] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState(user.invoiceNotes || '');
  const [discountInput, setDiscountInput] = useState('0');
  const [isPaidOnCreation, setIsPaidOnCreation] = useState(false);
  const [paymentStatusOption, setPaymentStatusOption] = useState<'paid' | 'unpaid' | 'partial' | 'overdue' | 'normal'>('unpaid');
  const [customAmountPaidInput, setCustomAmountPaidInput] = useState('0');
  const [includeTax, setIncludeTax] = useState((user.taxRate ?? 5) > 0);
  const [taxRateInput, setTaxRateInput] = useState(() => String(user.taxRate ?? 5));
  const [saveToRecord, setSaveToRecord] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'bank' | 'cash' | 'card' | 'credit' | 'other'>('bank');
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(false);
  const [autoSendPhoneInput, setAutoSendPhoneInput] = useState('');
  const [autoSendConfirmState, setAutoSendConfirmState] = useState<{
    invoice: Invoice;
    phone: string;
    payload: PdfPreviewPayload;
    uploadedPdfUrl: string | null;
    isPreparingPdf: boolean;
    errorMsg?: string;
  } | null>(null);
  const [partialPayState, setPartialPayState] = useState<{
    invoice: Invoice;
    amountInput: string;
    method: 'cash' | 'bank' | 'card' | 'other';
    date: string;
    note: string;
    error?: string;
  } | null>(null);

  const openPartialPayModal = (inv: Invoice) => {
    const preferredMethod =
      inv.paymentMethod === 'cash' || inv.paymentMethod === 'bank' || inv.paymentMethod === 'card' || inv.paymentMethod === 'other'
        ? inv.paymentMethod
        : 'cash';
    setPartialPayState({
      invoice: inv,
      amountInput: '',
      method: preferredMethod,
      date: new Date().toISOString().split('T')[0],
      note: '',
    });
  };

  const handleConfirmPartialPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialPayState) return;
    const inv = partialPayState.invoice;
    const total = Math.max(0, Number(inv.total) || 0);
    const prevPaid = inv.status === 'paid' ? total : Math.min(total, Math.max(0, Number(inv.amountPaid) || 0));
    const remaining = Math.max(0, Math.round((total - prevPaid) * 100) / 100);
    const amt = parseFloat(partialPayState.amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPartialPayState(prev => prev ? { ...prev, error: user.language === 'ur' ? 'براہ کرم 0 سے زیادہ درست رقم درج کریں۔' : 'Please enter a valid payment amount greater than 0.' } : null);
      return;
    }
    if (amt > remaining + 0.01) {
      setPartialPayState(prev => prev ? { ...prev, error: user.language === 'ur' ? `رقم بقایا واجبات (${formatMoney(remaining)}) سے زیادہ نہیں ہو سکتی۔` : `Amount cannot exceed remaining balance due (${formatMoney(remaining)}).` } : null);
      return;
    }

    const updated = recordInvoicePartialPayment(
      user.id,
      inv.id,
      amt,
      partialPayState.method,
      partialPayState.date,
      partialPayState.note
    );
    if (updated) {
      pushServerSync().catch(() => {});
      if (activeInvoice && activeInvoice.id === updated.id) {
        setActiveInvoice(updated);
      }
      handleRefresh();
    }
    setPartialPayState(null);
  };

  // Sizing & Language settings for active printing/display
  const [printSize, setPrintSize] = useState<'a4' | '80mm' | '58mm'>('a4');
  const [previewScale, setPreviewScale] = useState<'auto' | '100' | '85' | '75'>('auto');
  const [printLanguage, setPrintLanguage] = useState<'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'bilingual'>(user.language || 'en');
  const [showLogoOnInvoice, setShowLogoOnInvoice] = useState(true);
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(null);
  const [showPrintGuideModal, setShowPrintGuideModal] = useState(false);
  const [showSandboxNotice, setShowSandboxNotice] = useState(false);

  useEffect(() => {
    setPrintLanguage(user.language || 'en');
  }, [user.language]);

  useEffect(() => {
    if (activeInvoice) {
      const qrDataPayload = [
        `Seller: ${user.companyName}`,
        `VAT Ref: ${user.taxNumber || 'N/A'}`,
        `No: ${activeInvoice.invoiceNumber}`,
        `Date: ${activeInvoice.date}`,
        `Total: ${symbol}${activeInvoice.total.toFixed(2)}`,
        `VAT Amount: ${symbol}${activeInvoice.taxAmount.toFixed(2)}`,
        `Verification Ref: TX-${activeInvoice.id.substring(0,8).toUpperCase()}`
      ].join('\n');
      
      const urlTemp = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=10&data=${encodeURIComponent(qrDataPayload)}`;
      
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          try {
            const dataUrl = canvas.toDataURL('image/png');
            setQrCodeBase64(dataUrl);
          } catch (e) {
            console.error("Failed to convert preloaded QR code to data URL:", e);
          }
        }
      };
      img.src = urlTemp;
    } else {
      setQrCodeBase64(null);
    }
  }, [activeInvoice, user.companyName, user.taxNumber, symbol]);

  // Add Item fields
  const [isManualItemMode, setIsManualItemMode] = useState(false);
  const [manualItemName, setManualItemName] = useState('');
  const [manualItemPrice, setManualItemPrice] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedQty, setSelectedQty] = useState('1');
  const [attachedItems, setAttachedItems] = useState<InvoiceItem[]>([]);
  const [validationError, setValidationError] = useState('');

  // PDF Generator Engine
  const generateInvoicePDF = (inv: Invoice, returnUrl = false, langOverride?: Language): string | null | void => {
    try {
      const custMeta = customers.find(c => c.id === inv.customerId);
      const doc = buildInvoicePdfDoc({
        invoice: inv,
        tenant: user,
        customer: custMeta,
        qrCodeBase64,
        showLogo: showLogoOnInvoice,
        language: langOverride || user.language,
      });

      return saveOrPreviewPdf(doc, `Invoice_${inv.invoiceNumber || inv.id}.pdf`, returnUrl);
    } catch (err) {
      console.error('Failed to export high performance invoice PDF format:', err);
      return null;
    }
  };

  const openFullScreenPdfPreview = (inv: Invoice) => {
    try {
      const custMeta = customers.find(c => c.id === inv.customerId);
      const doc = buildInvoicePdfDoc({
        invoice: inv,
        tenant: user,
        customer: custMeta,
        qrCodeBase64: activeInvoice?.id === inv.id ? qrCodeBase64 : null,
        showLogo: showLogoOnInvoice,
        language: user.language,
      });
      const payload = createPdfPreviewPayload(doc, `Invoice_${inv.invoiceNumber || inv.id}.pdf`);
      setFullScreenPdfState(prev => {
        if (prev?.payload.blobUrl) {
          try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
        }
        return { invoice: inv, pdfLanguage: user.language, payload };
      });
    } catch (err) {
      console.error('Failed to open full screen PDF preview:', err);
    }
  };

  const buildInvoicesStatementDoc = (langOverride?: Language, customFilterLabel?: string) => {
    const targetInvoices = (filteredInvoices.length > 0 || searchInvoiceNum || statusFilter !== 'all' ? filteredInvoices : invoices)
      .filter((i) => !isLegacySeedInvoice(i) && i.status !== 'normal');
    const allPayments = getCustomerPayments(user.id);
    const custIds = new Set(targetInvoices.map((i) => i.customerId).filter(Boolean));
    const relevantPayments = (searchInvoiceNum || statusFilter !== 'all')
      ? allPayments.filter((p) => custIds.has(p.customerId))
      : allPayments;

    const scopeParts: string[] = [];
    if (statusFilter !== 'all') scopeParts.push(`Status: ${statusFilter.toUpperCase()}`);
    if (searchInvoiceNum.trim()) scopeParts.push(`Search: "${searchInvoiceNum.trim()}"`);
    const resolvedFilter = customFilterLabel || (scopeParts.length > 0 ? scopeParts.join(' • ') : 'All Invoices & Receivables');

    const doc = buildSalesPaymentsStatementPdfDoc({
      sales: [],
      invoices: targetInvoices,
      customerPayments: relevantPayments,
      customers,
      tenant: user,
      filterLabel: resolvedFilter,
      showLogo: showLogoOnInvoice,
      language: langOverride || user.language,
    });

    return { doc, targetInvoices, filterLabel: resolvedFilter };
  };

  const openInvoicePaymentsStatementPdf = () => {
    try {
      const { doc, targetInvoices, filterLabel } = buildInvoicesStatementDoc(user.language);

      const dateTag = new Date().toISOString().split('T')[0];
      const payload = createPdfPreviewPayload(doc, `Sales_Invoices_Payments_Statement_${dateTag}.pdf`);

      const totalBilled = targetInvoices.reduce((s, i) => s + (Number(i.total) || 0), 0);
      const totalCollected = targetInvoices.reduce(
        (s, i) => s + (i.status === 'paid' ? (Number(i.total) || 0) : Math.min(Number(i.total) || 0, Number(i.amountPaid) || 0)),
        0
      );
      const totalDue = targetInvoices.reduce(
        (s, i) => s + (i.status === 'paid' ? 0 : Math.max(0, Number(i.balanceDue ?? ((Number(i.total) || 0) - (Number(i.amountPaid) || 0))))),
        0
      );

      setFullScreenPdfState((prev) => {
        if (prev?.payload.blobUrl) {
          try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
        }
        return {
          pdfLanguage: user.language,
          filterLabel,
          statementSummary: {
            title: `${getPdfLabels(user.language).salesStatementTitle} PDF`,
            subtitle: `${targetInvoices.length} Invoice(s) • ${filterLabel}`,
            totalBilled,
            totalCollected,
            totalDue,
          },
          payload,
        };
      });
    } catch (err) {
      console.error('Failed to open Invoice Payments Statement PDF:', err);
    }
  };

  const switchFullScreenPdfLanguage = (nextLang: Language) => {
    if (!fullScreenPdfState) return;
    try {
      if (fullScreenPdfState.invoice) {
        const inv = fullScreenPdfState.invoice;
        const custMeta = customers.find(c => c.id === inv.customerId);
        const doc = buildInvoicePdfDoc({
          invoice: inv,
          tenant: user,
          customer: custMeta,
          qrCodeBase64: activeInvoice?.id === inv.id ? qrCodeBase64 : null,
          showLogo: showLogoOnInvoice,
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
        const { doc } = buildInvoicesStatementDoc(nextLang, fullScreenPdfState.filterLabel);
        const nextPayload = createPdfPreviewPayload(doc, fullScreenPdfState.payload.filename);
        setFullScreenPdfState(prev => {
          if (!prev || !prev.statementSummary) return null;
          if (prev.payload.blobUrl) {
            try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
          }
          return {
            ...prev,
            pdfLanguage: nextLang,
            statementSummary: {
              ...prev.statementSummary,
              title: `${getPdfLabels(nextLang).salesStatementTitle} PDF`,
            },
            payload: nextPayload,
          };
        });
      }
    } catch (err) {
      console.error('Failed to switch PDF language:', err);
    }
  };

  const closeFullScreenPdfPreview = () => {
    setFullScreenPdfState(prev => {
      if (prev?.payload.blobUrl) {
        try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
      }
      return null;
    });
    setViewMode('sheet');
  };

  useEffect(() => {
    return () => {
      if (fullScreenPdfState?.payload.blobUrl) {
        try { URL.revokeObjectURL(fullScreenPdfState.payload.blobUrl); } catch {}
      }
    };
  }, [fullScreenPdfState]);

  useEffect(() => {
    if (!showCreateModal) return;
    const matched = customers.find(c => c.id === customerId);
    if (matched?.phone) {
      setAutoSendPhoneInput(matched.phone);
    } else if (!editingInvoice) {
      setAutoSendPhoneInput('');
    }
  }, [customerId, showCreateModal, customers, editingInvoice]);

  const triggerAutoSendConfirmModal = (inv: Invoice, preferredPhone?: string) => {
    try {
      const custMeta = customers.find(c => c.id === inv.customerId);
      const doc = buildInvoicePdfDoc({
        invoice: inv,
        tenant: user,
        customer: custMeta,
        qrCodeBase64: activeInvoice?.id === inv.id ? qrCodeBase64 : null,
        showLogo: showLogoOnInvoice,
        language: user.language,
      });
      const filename = `Invoice_${inv.invoiceNumber || inv.id}.pdf`;
      const payload = createPdfPreviewPayload(doc, filename);
      const initialPhone = (preferredPhone !== undefined ? preferredPhone : (custMeta?.phone || '')).trim();

      setAutoSendConfirmState(prev => {
        if (prev?.payload.blobUrl) {
          try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
        }
        return {
          invoice: inv,
          phone: initialPhone,
          payload,
          uploadedPdfUrl: null,
          isPreparingPdf: true,
        };
      });

      uploadTempPdf(payload.base64, payload.filename).then((uploaded) => {
        setAutoSendConfirmState(prev => {
          if (!prev || prev.invoice.id !== inv.id) return prev;
          return {
            ...prev,
            uploadedPdfUrl: uploaded ? `${getBaseAppUrl()}${uploaded.downloadUrl}` : null,
            isPreparingPdf: false,
          };
        });
      }).catch(() => {
        setAutoSendConfirmState(prev => {
          if (!prev || prev.invoice.id !== inv.id) return prev;
          return { ...prev, isPreparingPdf: false };
        });
      });
    } catch (err) {
      console.error('Failed to prepare auto-send PDF confirmation:', err);
    }
  };

  const closeAutoSendConfirmModal = () => {
    setAutoSendConfirmState(prev => {
      if (prev?.payload.blobUrl) {
        try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
      }
      return null;
    });
  };

  const buildAutoSendWhatsAppUrl = (inv: Invoice, phone: string, uploadedPdfUrl: string | null) => {
    const trimmedPhone = phone.trim();
    const matchingCust = customers.find(c => c.id === inv.customerId);
    const defaultCode = getDefaultPhoneCode(user.currency);
    const cleanPhone = cleanPhoneForWhatsApp(trimmedPhone, defaultCode);
    const portalLink = trimmedPhone
      ? `${getBaseAppUrl()}/?customerPhone=${encodeURIComponent(trimmedPhone)}&invoiceId=${inv.id}`
      : `${getBaseAppUrl()}/?invoiceId=${inv.id}`;
    const totalVal = formatMoney(inv.total);
    const dueVal = formatMoney(inv.balanceDue !== undefined ? inv.balanceDue : (inv.status === 'paid' ? 0 : inv.total));
    const custDisplay = inv.customerName || matchingCust?.name || 'Customer';

    const pdfLine = uploadedPdfUrl ? `\n📄 *Download PDF Invoice:*\n${uploadedPdfUrl}\n` : '';
    const waMsg = inv.status === 'normal'
      ? `Hello *${custDisplay}*!\n\nYour Invoice *${inv.invoiceNumber}* from *${user.companyName}* is ready.\n*Total:* ${totalVal}${pdfLine}\n🔗 *View Invoice Online:*\n${portalLink}\n\nThank you!\n*${user.companyName}*`
      : `Hello *${custDisplay}*!\n\nYour Invoice *${inv.invoiceNumber}* from *${user.companyName}* is ready.\n*Total:* ${totalVal}\n*Balance Due:* ${dueVal}${pdfLine}\n🔗 *View / Pay Invoice Online:*\n${portalLink}\n\nThank you!\n*${user.companyName}*`;

    return {
      cleanPhone,
      waUrl: cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`
        : `https://wa.me/?text=${encodeURIComponent(waMsg)}`,
    };
  };

  const handleConfirmAutoSendNativeFile = async () => {
    if (!autoSendConfirmState || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      const file = new File([autoSendConfirmState.payload.blob], autoSendConfirmState.payload.filename, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Invoice #${autoSendConfirmState.invoice.invoiceNumber}`,
          text: `Invoice #${autoSendConfirmState.invoice.invoiceNumber} from ${user.companyName}`,
          files: [file],
        });
        closeAutoSendConfirmModal();
      }
    } catch (err) {
      console.warn('Native PDF file share dismissed or unsupported:', err);
    }
  };

  const handleRefresh = () => {
    setInvoices(getInvoices(user.id));
    onRefreshStats();
  };

  useEffect(() => {
    setInvoices(getInvoices(user.id));
  }, [user.id]);

  useEffect(() => {
    if (user.logoUrl) {
      void warmLogoCache(user.logoUrl);
    }
  }, [user.logoUrl]);

  useEffect(() => {
    const onDbUpdate = () => {
      setInvoices(getInvoices(user.id));
      onRefreshStats();
    };
    window.addEventListener('db-update', onDbUpdate);
    return () => {
      window.removeEventListener('db-update', onDbUpdate);
    };
  }, [user.id]);

  const handleOpenPDF = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!pdfPreviewUrl) {
      e.preventDefault();
      return;
    }

    if (isSandboxed) {
      e.preventDefault();
      setShowSandboxNotice(true);
      return;
    }

    // Otherwise, we do NOT call e.preventDefault(),
    // letting the native browser <a href={pdfPreviewUrl} target="_blank"> open the PDF in a new tab natively!
    console.log("Opening PDF blob natively via user-initiated anchor link.");
  };

  const handleAddProductItem = () => {
    setValidationError('');
    
    if (isManualItemMode) {
      if (!manualItemName.trim()) {
        setValidationError('Please enter a custom product/item name.');
        return;
      }
      const price = parseFloat(manualItemPrice);
      if (isNaN(price) || price < 0) {
        setValidationError('Please enter a valid unit price (0 or greater).');
        return;
      }
      const qty = parseInt(selectedQty);
      if (isNaN(qty) || qty <= 0) {
        setValidationError('Please enter a valid quantity of 1 or more.');
        return;
      }

      const newItem: InvoiceItem = {
        productId: 'custom-' + Math.random().toString(36).substring(2, 11),
        productName: manualItemName.trim(),
        quantity: qty,
        price: price,
        total: qty * price
      };

      setAttachedItems([...attachedItems, newItem]);
      setManualItemName('');
      setManualItemPrice('');
      setSelectedQty('1');
    } else {
      if (!selectedProductId || parseInt(selectedQty) <= 0) {
        setValidationError(t.addInvoiceItemError);
        return;
      }

      const prod = products.find(p => p.id === selectedProductId);
      if (!prod) return;

      // Check if product already added
      const existingIdx = attachedItems.findIndex(i => i.productId === prod.id);
      if (existingIdx !== -1) {
        const copy = [...attachedItems];
        copy[existingIdx].quantity += parseInt(selectedQty);
        if (copy[existingIdx].quantity > prod.stock) {
          setValidationError(`Only ${prod.stock} units available in stock warehouse catalog.`);
          return;
        }
        copy[existingIdx].total = copy[existingIdx].quantity * copy[existingIdx].price;
        setAttachedItems(copy);
      } else {
        if (parseInt(selectedQty) > prod.stock) {
          setValidationError(`Only ${prod.stock} units in stock currently.`);
          return;
        }
        const newItem: InvoiceItem = {
          productId: prod.id,
          productName: prod.name,
          quantity: parseInt(selectedQty),
          price: prod.price,
          total: parseInt(selectedQty) * prod.price
        };
        setAttachedItems([...attachedItems, newItem]);
      }

      setSelectedProductId('');
      setSelectedQty('1');
    }
  };

  const handleRemoveItem = (idx: number) => {
    setAttachedItems(attachedItems.filter((_, i) => i !== idx));
  };

  const handleUpdateAttachedItem = (
    idx: number,
    field: 'productName' | 'quantity' | 'price',
    rawVal: string
  ) => {
    setAttachedItems(prev =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'productName') {
          return { ...item, productName: rawVal };
        }
        if (field === 'quantity') {
          const qty = Math.max(0, parseFloat(rawVal) || 0);
          return { ...item, quantity: qty, total: qty * (Number(item.price) || 0) };
        }
        const price = Math.max(0, parseFloat(rawVal) || 0);
        return { ...item, price, total: (Number(item.quantity) || 0) * price };
      })
    );
  };

  const openCreateInvoiceModal = () => {
    setValidationError('');
    setCustSearchTerm('');
    setAttachedItems([]);
    setCustomerId('');
    setManualCustomerName('');
    setInvoiceNumber(getNextInvoiceId(user.id));
    setDiscountInput('0');
    setNotes(user.invoiceNotes || '');
    setDueDate('');
    setPaymentStatusOption('unpaid');
    setCustomAmountPaidInput('0');
    setPaymentMethod('bank');
    setIsPaidOnCreation(false);
    setIssueDate(new Date().toISOString().split('T')[0]);
    setIssueTime('');
    const defaultRate = user.taxRate ?? 5;
    setIncludeTax(defaultRate > 0);
    setTaxRateInput(String(defaultRate));
    setSaveToRecord(true);
    setIsManualItemMode(false);
    setManualItemName('');
    setManualItemPrice('');
    setSelectedProductId('');
    setSelectedQty('1');
    setAutoSendWhatsApp(false);
    setAutoSendPhoneInput('');
    setEditingInvoice(null);
    setShowCreateModal(true);
  };

  const openEditInvoiceModal = (inv: Invoice) => {
    setValidationError('');
    setCustSearchTerm('');
    setEditingInvoice(inv);
    setInvoiceNumber(inv.invoiceNumber || '');

    const rawCustId = inv.customerId || '';
    if (rawCustId === 'walk-in') {
      setCustomerId('walk-in');
      setManualCustomerName('');
    } else if (rawCustId === 'manual' || !customers.some(c => c.id === rawCustId)) {
      setCustomerId('manual');
      setManualCustomerName(inv.customerName || '');
    } else {
      setCustomerId(rawCustId);
      setManualCustomerName(inv.customerName || '');
    }

    const normalizedItems: InvoiceItem[] = (Array.isArray(inv.items) ? inv.items : []).map(item => {
      const q = Number(item.quantity) || 1;
      const p = Number(item.price) || 0;
      const tot = item.total !== undefined ? Number(item.total) : q * p;
      return {
        productId: item.productId || 'custom-' + Math.random().toString(36).substring(2, 9),
        productName: item.productName || '',
        quantity: q,
        price: p,
        total: Number.isFinite(tot) ? tot : q * p,
      };
    });
    setAttachedItems(normalizedItems);

    setDiscountInput(String(inv.discount ?? 0));
    setNotes(inv.notes || '');

    const dStr = String(inv.date || '').trim();
    if (dStr.includes(' ')) {
      const spaceIdx = dStr.indexOf(' ');
      setIssueDate(dStr.substring(0, spaceIdx));
      setIssueTime(dStr.substring(spaceIdx + 1));
    } else if (dStr.includes('T')) {
      setIssueDate(dStr.split('T')[0]);
      setIssueTime('');
    } else {
      setIssueDate(dStr || new Date().toISOString().split('T')[0]);
      setIssueTime('');
    }

    const rawDue = String(inv.dueDate || '').trim();
    setDueDate(rawDue.includes('T') ? rawDue.split('T')[0] : rawDue);

    const invTaxRate = Number(inv.taxRate ?? 0);
    setIncludeTax(invTaxRate > 0);
    setTaxRateInput(String(invTaxRate > 0 ? invTaxRate : (user.taxRate ?? 5)));
    setSaveToRecord(true);

    if (inv.status === 'normal') {
      setPaymentStatusOption('normal');
      setCustomAmountPaidInput('0');
      setIsPaidOnCreation(false);
    } else if (inv.status === 'paid') {
      setPaymentStatusOption('paid');
      setCustomAmountPaidInput(String(inv.amountPaid ?? inv.total ?? 0));
      setIsPaidOnCreation(true);
    } else if (inv.status === 'overdue') {
      setPaymentStatusOption('overdue');
      setCustomAmountPaidInput(String(inv.amountPaid ?? 0));
      setIsPaidOnCreation(false);
    } else if (inv.amountPaid !== undefined && inv.amountPaid > 0) {
      setPaymentStatusOption('partial');
      setCustomAmountPaidInput(String(inv.amountPaid));
      setIsPaidOnCreation(false);
    } else {
      setPaymentStatusOption('unpaid');
      setCustomAmountPaidInput('0');
      setIsPaidOnCreation(false);
    }

    setPaymentMethod(inv.paymentMethod || 'bank');
    setIsManualItemMode(false);
    setManualItemName('');
    setManualItemPrice('');
    setSelectedProductId('');
    setSelectedQty('1');
    setAutoSendWhatsApp(false);
    const matchingCust = customers.find(c => c.id === inv.customerId);
    setAutoSendPhoneInput(matchingCust?.phone || '');
    setShowCreateModal(true);
  };

  const handleCreateInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    try {
      if (!customerId) {
        setValidationError('Please choose a customer profile.');
        return;
      }

      let finalAttachedItems = [...attachedItems];

      // If they haven't explicitly added any item yet, try to auto-add whatever is in the input boxes
      if (finalAttachedItems.length === 0) {
        if (isManualItemMode) {
          if (manualItemName.trim() && manualItemPrice.trim()) {
            const price = parseFloat(manualItemPrice);
            const qty = parseInt(selectedQty) || 1;
            if (!isNaN(price) && price >= 0 && qty > 0) {
              const newItem: InvoiceItem = {
                productId: 'custom-' + Math.random().toString(36).substring(2, 11),
                productName: manualItemName.trim(),
                quantity: qty,
                price: price,
                total: qty * price
              };
              finalAttachedItems.push(newItem);
              setAttachedItems([newItem]);
              setManualItemName('');
              setManualItemPrice('');
              setSelectedQty('1');
            }
          }
        } else {
          if (selectedProductId) {
            const prod = products.find(p => p.id === selectedProductId);
            const qty = parseInt(selectedQty) || 1;
            if (prod && qty > 0) {
              const newItem: InvoiceItem = {
                productId: prod.id,
                productName: prod.name,
                quantity: qty,
                price: prod.price,
                total: qty * prod.price
              };
              finalAttachedItems.push(newItem);
              setAttachedItems([newItem]);
              setSelectedProductId('');
              setSelectedQty('1');
            }
          }
        }
      }

      if (finalAttachedItems.length === 0) {
        setValidationError(t.invoiceNoItems);
        return;
      }

      let customerName = '';
      if (customerId === 'walk-in') {
        customerName = 'Walk-In Customer';
      } else if (customerId === 'manual') {
        if (!manualCustomerName.trim()) {
          setValidationError('Please enter customer name manually.');
          return;
        }
        customerName = manualCustomerName.trim();
      } else {
        const customer = customers.find(c => c.id === customerId);
        if (!customer) {
          if (editingInvoice && editingInvoice.customerName) {
            customerName = editingInvoice.customerName;
          } else {
            setValidationError('Selected customer profile is invalid or has been removed.');
            return;
          }
        } else {
          customerName = customer.name;
        }
      }

      const cleanAttachedItems = finalAttachedItems.map(item => {
        const qty = Math.max(0.01, Number(item.quantity) || 1);
        const price = Math.max(0, Number(item.price) || 0);
        return {
          ...item,
          productName: (item.productName || 'Item').trim(),
          quantity: qty,
          price,
          total: qty * price,
        };
      });

      const subtotal = cleanAttachedItems.reduce((sum, item) => sum + item.total, 0);
      const parsedTaxRate = Math.max(0, parseFloat(taxRateInput) || 0);
      const taxRate = includeTax && parsedTaxRate > 0 ? parsedTaxRate : 0;
      const taxAmount = (subtotal * taxRate) / 100;
      const discount = parseFloat(discountInput) || 0;
      const total = Math.max(0, subtotal + taxAmount - discount);

      let calculatedAmountPaid = 0;
      let calculatedBalanceDue = total;
      let computedStatus: 'paid' | 'unpaid' | 'overdue' | 'normal' = 'unpaid';

      if (paymentStatusOption === 'normal') {
        calculatedAmountPaid = 0;
        calculatedBalanceDue = 0;
        computedStatus = 'normal';
      } else if (paymentStatusOption === 'paid') {
        calculatedAmountPaid = total;
        calculatedBalanceDue = 0;
        computedStatus = 'paid';
      } else if (paymentStatusOption === 'partial') {
        calculatedAmountPaid = Math.max(0, parseFloat(customAmountPaidInput) || 0);
        if (calculatedAmountPaid > total) {
          calculatedAmountPaid = total;
        }
        calculatedBalanceDue = Math.max(0, total - calculatedAmountPaid);
        computedStatus = calculatedBalanceDue === 0 ? 'paid' : 'unpaid';
      } else if (paymentStatusOption === 'overdue') {
        calculatedAmountPaid = Math.max(0, Math.min(total, parseFloat(customAmountPaidInput) || 0));
        calculatedBalanceDue = Math.max(0, total - calculatedAmountPaid);
        computedStatus = 'overdue';
      } else {
        calculatedAmountPaid = 0;
        calculatedBalanceDue = total;
        computedStatus = 'unpaid';
      }

      const finalDateStr = issueTime.trim() ? `${issueDate} ${issueTime.trim()}` : issueDate;
      const resolvedInvNumber = invoiceNumber.trim() || (editingInvoice ? editingInvoice.invoiceNumber : getNextInvoiceId(user.id));

      let newInv: Invoice;
      if (editingInvoice) {
        newInv = {
          ...editingInvoice,
          invoiceNumber: resolvedInvNumber,
          customerId,
          customerName,
          date: finalDateStr,
          dueDate,
          items: cleanAttachedItems,
          subtotal,
          taxRate,
          taxAmount,
          discount,
          total,
          amountPaid: calculatedAmountPaid,
          balanceDue: calculatedBalanceDue,
          notes,
          status: computedStatus,
          paymentMethod: (computedStatus === 'paid' || calculatedAmountPaid > 0 || paymentMethod === 'credit') ? paymentMethod : undefined,
        };
        if (saveToRecord) {
          editInvoice(user.id, newInv);
        }
      } else {
        newInv = saveToRecord 
          ? addInvoice(user.id, {
              invoiceNumber: resolvedInvNumber,
              customerId,
              customerName,
              date: finalDateStr,
              dueDate,
              items: cleanAttachedItems,
              subtotal,
              taxRate,
              taxAmount,
              discount,
              total,
              amountPaid: calculatedAmountPaid,
              balanceDue: calculatedBalanceDue,
              notes,
              status: computedStatus,
              paymentMethod: (computedStatus === 'paid' || calculatedAmountPaid > 0 || paymentMethod === 'credit') ? paymentMethod : undefined
            })
          : {
              id: 'temp-' + Math.random().toString(36).substr(2, 9),
              tenantId: user.id,
              invoiceNumber: resolvedInvNumber,
              customerId,
              customerName,
              date: finalDateStr,
              dueDate,
              items: cleanAttachedItems,
              subtotal,
              taxRate,
              taxAmount,
              discount,
              total,
              amountPaid: calculatedAmountPaid,
              balanceDue: calculatedBalanceDue,
              notes,
              status: computedStatus,
              paymentMethod: (computedStatus === 'paid' || calculatedAmountPaid > 0 || paymentMethod === 'credit') ? paymentMethod : undefined,
              createdAt: new Date().toISOString()
            };
      }

      const shouldAutoSendAfterSave = autoSendWhatsApp;
      const preferredAutoSendPhone = autoSendPhoneInput;

      // Show saved invoice without downloading automatically.
      // Return to the previous position: If editing from list (activeInvoice is null), keep it null so we stay on list. If editing from details modal, update activeInvoice.
      if (saveToRecord) {
        if (editingInvoice) {
          if (activeInvoice) {
            setActiveInvoice(newInv);
          }
        } else {
          setActiveInvoice(newInv);
        }
      } else {
        generateInvoicePDF(newInv);
      }

      // Reset fields
      setEditingInvoice(null);
      setCustomerId('');
      setManualCustomerName('');
      setAttachedItems([]);
      setDiscountInput('0');
      setNotes(user.invoiceNotes || '');
      setInvoiceNumber(getNextInvoiceId(user.id));
      const defaultRate = user.taxRate ?? 5;
      setIncludeTax(defaultRate > 0);
      setTaxRateInput(String(defaultRate));
      setSaveToRecord(true);
      setDueDate('');
      setIssueTime('');
      setIsManualItemMode(false);
      setManualItemName('');
      setManualItemPrice('');
      setPaymentMethod('bank');
      setPaymentStatusOption('unpaid');
      setCustomAmountPaidInput('0');
      setIsPaidOnCreation(false);
      setAutoSendWhatsApp(false);
      setAutoSendPhoneInput('');
      setShowCreateModal(false);
      handleRefresh();

      if (shouldAutoSendAfterSave) {
        triggerAutoSendConfirmModal(newInv, preferredAutoSendPhone);
      }
    } catch (err: any) {
      console.error("Invoice Submission Error:", err);
      setValidationError(err?.message || 'Error occurred while saving changes.');
    }
  };

  const handleUpdateStatus = (id: string, newStatus: 'paid' | 'unpaid') => {
    handleUpdateStatusWithMethod(id, newStatus, 'bank');
  };

  const handleUpdateStatusWithMethod = (id: string, newStatus: 'paid' | 'unpaid', method?: 'bank' | 'cash') => {
    const inv = invoices.find(i => i.id === id);
    if (inv) {
      const updated: Invoice = { 
        ...inv, 
        status: newStatus, 
        paymentMethod: newStatus === 'paid' ? method : undefined,
        amountPaid: newStatus === 'paid' ? inv.total : 0,
        balanceDue: newStatus === 'paid' ? 0 : inv.total
      };
      editInvoice(user.id, updated);
      handleRefresh();
      if (activeInvoice && activeInvoice.id === id) {
        setActiveInvoice(updated);
      }
    }
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
  };

  const triggerBrowserPrint = () => {
    if (window.self !== window.top) {
      setShowPrintGuideModal(true);
      return;
    }
    try {
      window.focus();
      window.print();
    } catch (e) {
      console.warn("Failed to invoke browser print:", e);
      setShowPrintGuideModal(true);
    }
  };

  const filteredInvoices = invoices.filter(inv => {
    const cust = customers.find(c => c.id === inv.customerId);
    const matchesPhone = cust && cust.phone ? cust.phone.toLowerCase().includes(searchInvoiceNum.toLowerCase()) : false;
    const matchesEmail = cust && cust.email ? cust.email.toLowerCase().includes(searchInvoiceNum.toLowerCase()) : false;
    const matchesNum = inv.invoiceNumber.toLowerCase().includes(searchInvoiceNum.toLowerCase()) || 
                       inv.customerName.toLowerCase().includes(searchInvoiceNum.toLowerCase()) ||
                       matchesPhone ||
                       matchesEmail;
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesNum && matchesStatus;
  });

  const formatMoney = (val: number) => {
    return `${symbol} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const isRtl = user.language === 'ar' || user.language === 'ur';

  const secondaryLang: 'ar' | 'ur' | 'bn' | 'hi' =
    user.language === 'ur' ? 'ur' : user.language === 'bn' ? 'bn' : user.language === 'hi' ? 'hi' : 'ar';

  const getBilingualValue = (key: keyof typeof bilingualTerms, lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'bilingual') => 
    getBilingualValueAndForward(key, lang, secondaryLang);

  const getBilingualString = (key: keyof typeof bilingualTerms, lang: 'en' | 'ar' | 'ur' | 'bn' | 'hi' | 'bilingual') => 
    getBilingualStringAndForward(key, lang, secondaryLang);

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-400" />
            {t.invoices}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">Author multi-line invoice billing sheets, compute VAT ratios, and print professional copies.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openInvoicePaymentsStatementPdf}
            className="flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 hover:text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition cursor-pointer shadow"
            title={user.language === 'ur' ? 'انوائسز اور وصولیوں کی تفصیلی پیمنٹ اسٹیٹمنٹ PDF' : 'View or Share Invoices & Payments Statement PDF'}
          >
            <FileText className="w-4 h-4 text-indigo-400" />
            <span>{user.language === 'ur' ? 'پیمنٹس اسٹیٹمنٹ PDF' : 'Payments Statement PDF'}</span>
          </button>

          <button
            onClick={openCreateInvoiceModal}
            className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.createInvoice}
          </button>
        </div>
      </div>

      {/* Local filters bar */}
      <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-xl grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Search */}
        <div className="relative">
          <input
            type="text"
            placeholder={
              user.language === 'ur' ? "انوارئس نمبر، گاہک کا نام، فون یا ای میل سے تلاش کریں..." :
              user.language === 'ar' ? "البحث برقم الفاتورة، اسم العميل، الهاتف أو الإيميل..." :
              user.language === 'hi' ? "इनवॉइस नंबर, ग्राहक का नाम, फोन या ईमेल से खोजें..." :
              "Search by invoice, name, phone, or email..."
            }
            value={searchInvoiceNum}
            onChange={(e) => setSearchInvoiceNum(e.target.value)}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white outline-none focus:border-indigo-500"
          />
        </div>

        {/* Status */}
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="normal">{t.normal || 'Normal Invoice'}</option>
            <option value="paid">{t.paid}</option>
            <option value="unpaid">{t.unpaid}</option>
            <option value="overdue">{t.overdue}</option>
          </select>
        </div>

        {/* Summary tag */}
        <div className="bg-slate-950/40 border border-slate-900 px-4 py-2 rounded-xl flex items-center justify-between text-xs">
          <span className="text-slate-400">Due Outstanding:</span>
          <span className="font-extrabold text-amber-500">
            {formatMoney(filteredInvoices.reduce((sum, i) => sum + (i.status === 'normal' ? 0 : (i.balanceDue !== undefined ? i.balanceDue : (i.status === 'paid' ? 0 : i.total))), 0))}
          </span>
        </div>
      </div>

      {/* Invoice Register Grid of Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredInvoices.length === 0 ? (
          <div className="col-span-full bg-slate-900/10 border border-slate-850 py-12 rounded-2xl text-center text-xs italic text-slate-500">
            No matching invoices logged. Tap 'Generate New Invoice' to start billing clients.
          </div>
        ) : (
          filteredInvoices.map((inv) => (
            <div 
              key={inv.id}
              className="bg-slate-900/40 border border-slate-850 p-5 rounded-2xl flex flex-col justify-between shadow-lg relative cursor-pointer hover:border-slate-800 transition"
              onClick={() => setActiveInvoice(inv)}
            >
              <div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-850/60">
                  <span className="font-mono text-white text-[11px] px-2 py-0.5 bg-slate-950 rounded border border-slate-900/80">
                    {inv.invoiceNumber}
                  </span>
                  <span className={`px-2 py-0.5 font-bold rounded text-[9px] uppercase ${
                    inv.status === 'paid' 
                      ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400' 
                      : inv.status === 'unpaid' 
                      ? 'bg-yellow-950/60 border border-yellow-500/30 text-yellow-500' 
                      : inv.status === 'normal'
                      ? 'bg-indigo-950/60 border border-indigo-500/30 text-indigo-300'
                      : 'bg-red-950/60 border border-red-500/30 text-red-500'
                  }`}>
                    {inv.status === 'normal' ? (t.normal || 'Normal') : t[inv.status]} {inv.status === 'paid' && inv.paymentMethod ? `(${t[inv.paymentMethod as keyof typeof t] || inv.paymentMethod})` : ''}
                  </span>
                </div>

                <div className="space-y-1.5 mt-4 text-xs">
                  <h4 className="font-extrabold text-white line-clamp-1">{inv.customerName}</h4>
                  <p className="text-slate-400 text-[10px]">{t.issueDate}: {inv.date}{inv.dueDate ? ` • ${t.dueDate}: ${inv.dueDate}` : ''}</p>
                </div>

                {/* Items summary */}
                <div className="mt-3.5 bg-slate-950/40 p-2 rounded-lg text-[10px] text-slate-400">
                  {inv.items.length} product lines attached ({inv.items.map(i => i.productName).join(', ')})
                </div>

                {(() => {
                  const hasSale = salesList.some(s => s.invoiceId === inv.id);
                  if (hasSale) {
                    return (
                      <div className="mt-2.5 flex items-center gap-1.5 text-[9px] text-indigo-400 font-extrabold bg-indigo-950/20 border border-indigo-900/30 px-2.5 py-1 rounded-xl w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-450 animate-pulse" />
                        <span>🔗 Synced to Sales Ledger</span>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              <div className="mt-4 pt-3.5 border-t border-slate-850/60 flex justify-between items-end" onClick={(e) => e.stopPropagation()}>
                <div>
                  <p className="text-[10px] text-slate-500 font-mono">Total Net bill</p>
                  <p className="font-black text-white text-base leading-none">{formatMoney(inv.total)}</p>
                  {inv.status !== 'normal' && (
                    <div className="flex gap-2 text-[10px] mt-1.5 font-semibold">
                      <span className="text-emerald-400">Paid: {formatMoney(inv.amountPaid !== undefined ? inv.amountPaid : (inv.status === 'paid' ? inv.total : 0))}</span>
                      <span className="text-amber-500">Due: {formatMoney(inv.balanceDue !== undefined ? inv.balanceDue : (inv.status === 'paid' ? 0 : inv.total))}</span>
                    </div>
                  )}
                </div>
                <div className="flex gap-1.5 flex-wrap justify-end shrink-0 ml-2">
                  {(() => {
                    const cardPaid = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : (inv.status === 'paid' ? inv.total : 0);
                    const cardDue = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : (inv.status === 'paid' ? 0 : Math.max(0, inv.total - cardPaid));
                    if (inv.status !== 'normal' && inv.status !== 'paid' && cardDue > 0.005) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openPartialPayModal(inv);
                          }}
                          title="Receive Partial / Additional Payment"
                          className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 px-2.5 py-1.5 rounded-xl cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>+ Partial Pay</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditInvoiceModal(inv);
                    }}
                    title={t.edit}
                    className="bg-slate-800 hover:bg-amber-600 hover:text-white border border-slate-750 text-slate-300 px-2 py-1.5 rounded-xl cursor-pointer transition flex items-center justify-center text-[10px] font-bold gap-1"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(inv.id);
                    }}
                    title={t.delete}
                    className="bg-slate-800 hover:bg-rose-600 hover:text-white border border-slate-750 text-slate-300 p-1.5 rounded-xl cursor-pointer transition flex items-center justify-center text-[10px] font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openFullScreenPdfPreview(inv);
                    }}
                    title="Full Screen PDF Preview"
                    className="bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/35 px-2.5 py-1.5 rounded-xl cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      generateInvoicePDF(inv);
                    }}
                    title="Download PDF"
                    className="bg-slate-800 hover:bg-indigo-650 hover:text-white border border-slate-750 text-slate-300 px-2.5 py-1.5 rounded-xl cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerAutoSendConfirmModal(inv);
                    }}
                    title="Auto-Send PDF Invoice on WhatsApp"
                    className="bg-emerald-650/20 hover:bg-emerald-600 hover:text-white border border-emerald-550/30 text-emerald-300 px-2.5 py-1.5 rounded-xl cursor-pointer transition flex items-center gap-1 text-[10px] font-bold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 1. Large Printable Invoice Details Modal */}
      {activeInvoice && (() => {
        // Calculate QR Code url using public api
        const qrDataPayload = [
          `Seller: ${user.companyName}`,
          `VAT Ref: ${user.taxNumber || 'N/A'}`,
          `No: ${activeInvoice.invoiceNumber}`,
          `Date: ${activeInvoice.date}`,
          `Total: ${symbol}${activeInvoice.total.toFixed(2)}`,
          `VAT Amount: ${symbol}${activeInvoice.taxAmount.toFixed(2)}`,
          `Verification Ref: TX-${activeInvoice.id.substring(0,8).toUpperCase()}`
        ].join('\n');
        
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=10&data=${encodeURIComponent(qrDataPayload)}`;
        const isLayoutRtl = printLanguage === 'ar' || printLanguage === 'ur';
        const alignLeftClass = isLayoutRtl ? 'text-right' : 'text-left';
        const alignRightClass = isLayoutRtl ? 'text-left' : 'text-right';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-2 md:p-4 lg:p-6">
            <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-md" onClick={() => setActiveInvoice(null)} />

            {/* Injected Style Block to handle printer device-specific margins & pagination */}
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                html, body {
                  background: white !important;
                  color: black !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  width: 100% !important;
                }
                /* Paper size constraints overrides */
                @page {
                  size: ${printSize === 'a4' ? 'A4 portrait' : printSize === '80mm' ? '80mm auto' : '58mm auto'};
                  margin: ${printSize === 'a4' ? '8mm 8mm' : '2mm 2mm'};
                }
                /* Hide everything except printable element */
                body * {
                  visibility: hidden !important;
                }
                #printable-area, #printable-area * {
                  visibility: visible !important;
                }
                #printable-area {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: ${printSize === 'a4' ? '100%' : printSize === '80mm' ? '80mm' : '58mm'} !important;
                  max-width: ${printSize === 'a4' ? '100%' : printSize === '80mm' ? '80mm' : '58mm'} !important;
                  font-size: ${printSize === 'a4' ? '11px' : printSize === '80mm' ? '9px' : '7.5px'} !important;
                  color: black !important;
                  background: white !important;
                  padding: ${printSize === 'a4' ? '6mm' : '1.5mm'} !important;
                  margin: 0 auto !important;
                  border: none !important;
                  box-shadow: none !important;
                  box-sizing: border-box !important;
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                #printable-area table {
                  width: 100% !important;
                  page-break-inside: auto !important;
                  break-inside: auto !important;
                }
                #printable-area tr {
                  page-break-inside: avoid !important;
                  break-inside: avoid !important;
                }
                .print\\:hidden, button, select, header, aside, .fixed, [role="dialog"]:not(#printable-area) {
                  display: none !important;
                }
                /* Preserves backgrounds */
                * {
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
              }
            ` }} />

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 border border-slate-800 w-full h-full sm:h-[95vh] sm:max-w-[96vw] md:max-w-7xl flex flex-col relative text-xs text-slate-300 overflow-hidden rounded-none sm:rounded-2xl shadow-2xl"
            >
              {/* Action Bar Header */}
              <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex justify-between items-center shrink-0 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <FileText className="w-4 h-4 text-indigo-400" />
                    <span className="font-bold text-white hidden sm:inline">Invoice Layout</span>
                  </div>
                  
                  {/* View Mode Switching Tabs */}
                  <div className="flex bg-slate-900 border border-slate-800 p-0.5 rounded-lg select-none shrink-0">
                    <button
                      onClick={() => {
                        setViewMode('sheet');
                      }}
                      className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                        viewMode === 'sheet' ? 'bg-indigo-650 text-white font-extrabold shadow-sm' : 'text-slate-400 hover:text-slate-250'
                      }`}
                      style={{ background: viewMode === 'sheet' ? '#4f46e5' : 'transparent' }}
                    >
                      📱 {user.language === 'ur' ? 'شیٹ' : 'Invoice Sheet'}
                    </button>
                    <button
                      onClick={() => {
                        openFullScreenPdfPreview(activeInvoice);
                      }}
                      className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                        fullScreenPdfState ? 'bg-indigo-650 text-white font-extrabold shadow-sm' : 'text-slate-400 hover:text-slate-250'
                      }`}
                      style={{ background: fullScreenPdfState ? '#4f46e5' : 'transparent' }}
                    >
                      📄 {user.language === 'ur' ? 'پی ڈی ایف' : 'PDF Preview'}
                    </button>
                  </div>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {activeInvoice.status !== 'paid' && activeInvoice.status !== 'normal' && (
                    <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-850 flex-wrap">
                      <span className="text-[9px] font-bold text-slate-500 pl-1 uppercase shrink-0">Pay:</span>
                      <button
                        type="button"
                        onClick={() => openPartialPayModal(activeInvoice)}
                        className="bg-amber-600 hover:bg-amber-500 text-white font-bold py-1 px-2.5 rounded cursor-pointer text-[10px] flex items-center gap-1"
                        title="Record Partial / Installment Payment"
                      >
                        <Wallet className="w-3 h-3" />
                        <span>+ Partial</span>
                      </button>
                      <button
                        onClick={() => handleUpdateStatusWithMethod(activeInvoice.id, 'paid', 'bank')}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1 px-2 rounded cursor-pointer text-[10px]"
                        title="Mark 100% Paid via Bank"
                      >
                        🏛️ Bank
                      </button>
                      <button
                        onClick={() => handleUpdateStatusWithMethod(activeInvoice.id, 'paid', 'cash')}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1 px-2 rounded cursor-pointer text-[10px]"
                        title="Mark 100% Paid via Cash"
                      >
                        💵 Cash
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => openEditInvoiceModal(activeInvoice)}
                    className="bg-amber-600 hover:bg-amber-750 text-white font-bold py-1.5 px-3 rounded-lg text-[10px] flex items-center gap-1.5 cursor-pointer h-[34px]"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    onClick={() => {
                      handleDelete(activeInvoice.id);
                    }}
                    className="bg-rose-600/30 hover:bg-rose-650 text-rose-300 hover:text-white font-bold py-1.5 px-3 rounded-lg text-[10px] flex items-center gap-1.5 cursor-pointer h-[34px] border border-rose-500/20 animate-pulse"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.delete}</span>
                  </button>
                  <button
                    onClick={() => generateInvoicePDF(activeInvoice)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3 rounded-lg text-[10px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  <button
                    onClick={triggerBrowserPrint}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-3 rounded-lg text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {t.print}
                  </button>
                  <button
                    onClick={() => setActiveInvoice(null)}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-lg text-[10px] flex items-center gap-1.5 cursor-pointer transition active:scale-95 shadow-lg shadow-rose-950/40"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.close || 'Close'}</span>
                  </button>
                </div>
              </div>

              {/* Sizing & Language & Scaling preferences bar */}
              <div className="bg-slate-950/70 px-4 py-2 border-b border-slate-800 flex flex-wrap gap-3 sm:gap-4 items-center justify-between shrink-0 text-[11px] print:hidden">
                <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="font-bold text-slate-400">Page Sizing:</span>
                    <div className="flex bg-slate-900 border border-slate-800 p-0.5 rounded">
                      {(['a4', '80mm', '58mm'] as const).map((sz) => (
                        <button
                          key={sz}
                          onClick={() => setPrintSize(sz)}
                          className={`px-2 sm:px-2.5 py-1 text-[9px] font-extrabold uppercase rounded transition-all cursor-pointer ${
                            printSize === sz ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {sz === 'a4' ? 'A4 Paper' : sz === '80mm' ? '80mm Thermal' : '58mm Mini'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="font-bold text-slate-400">Scale / Zoom:</span>
                    <div className="flex bg-slate-900 border border-slate-800 p-0.5 rounded">
                      {(['auto', '100', '85', '75'] as const).map((sc) => (
                        <button
                          key={sc}
                          onClick={() => setPreviewScale(sc)}
                          className={`px-2 py-1 text-[9px] font-extrabold uppercase rounded transition-all cursor-pointer ${
                            previewScale === sc ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                          title={sc === 'auto' ? 'Auto-fit to viewport' : `Scale to ${sc}%`}
                        >
                          {sc === 'auto' ? 'Auto' : `${sc}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="font-bold text-slate-400">Language:</span>
                    <div className="flex bg-slate-900 border border-slate-800 p-0.5 rounded">
                      {(['en', 'ar', 'ur', 'bn', 'hi', 'bilingual'] as const).map((lang) => (
                        <button
                          key={lang}
                          onClick={() => setPrintLanguage(lang)}
                          className={`px-2 sm:px-2.5 py-1 text-[9px] font-extrabold uppercase rounded transition-all cursor-pointer ${
                            printLanguage === lang ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {lang === 'en' ? 'EN' : lang === 'ar' ? 'العربية' : lang === 'ur' ? 'اردو' : lang === 'bn' ? 'বাংলা' : lang === 'hi' ? 'हिंदी' : 'Bilingual'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Company Logo Switch Option */}
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-800/85 px-2.5 py-1 rounded-lg">
                  <span className="font-bold text-slate-400">{user.language === 'ur' ? 'کمپنی لوگو:' : 'Company Logo:'}</span>
                  <button
                    onClick={() => setShowLogoOnInvoice(!showLogoOnInvoice)}
                    className={`px-2.5 py-0.5 text-[9px] font-extrabold rounded cursor-pointer transition-all flex items-center gap-1 ${
                      showLogoOnInvoice 
                        ? 'bg-emerald-600 text-white shadow' 
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{showLogoOnInvoice ? '🖼️ Show' : '🚫 Hide'}</span>
                  </button>
                </div>
              </div>

              {/* Share with Customer Section */}
              {(() => {
                const matchingCust = customers.find(c => c.id === activeInvoice.customerId);
                
                // Get customer name or fallback
                const customerNameDisplay = activeInvoice.customerName || matchingCust?.name || 'Customer';
                
                // Determine prefill and values
                const customerEmailStr = matchingCust?.email || '';
                
                // Construct magic links based on state / values
                const magicMailLink = window.location.origin + "/?customerEmail=" + encodeURIComponent(customerEmailStr) + "&invoiceId=" + activeInvoice.id;
                // If there's manualWhatsApp, we use that for the magic phone link
                const magicPhoneLink = window.location.origin + "/?customerPhone=" + encodeURIComponent(manualWhatsApp) + "&invoiceId=" + activeInvoice.id;
                
                const selectedLink = manualWhatsApp ? magicPhoneLink : magicMailLink;
                
                const totalVal = formatMoney(activeInvoice.total);
                const dueVal = formatMoney(activeInvoice.balanceDue !== undefined ? activeInvoice.balanceDue : (activeInvoice.status === 'paid' ? 0 : activeInvoice.total));
                
                const subjectStr = `Invoice ${activeInvoice.invoiceNumber} from ${user.companyName}`;
                const bodyStr = `Dear ${customerNameDisplay},\n\nYour invoice ${activeInvoice.invoiceNumber} is ready. \nTotal Amount: ${totalVal}\nBalance Due: ${dueVal}\n\nYou can click the link below to open your invoice instantly, view details, and manage payments.\n\nLink: ${selectedLink}\n\nThank you,\n${user.companyName}`;
                
                const mailToUrl = `mailto:${encodeURIComponent(customerEmailStr)}?subject=${encodeURIComponent(subjectStr)}&body=${encodeURIComponent(bodyStr)}`;
                
                // Construct WhatsApp Link
                // We'll clean manualWhatsApp number
                const defaultCode = getDefaultPhoneCode(user.currency);
                const cleanPhone = cleanPhoneForWhatsApp(manualWhatsApp, defaultCode);

                const waMsg = `Hello *${customerNameDisplay}*!\n\nYour Invoice *${activeInvoice.invoiceNumber}* from *${user.companyName}* is ready.\n*Total:* ${totalVal}\n*Balance Due:* ${dueVal}\n\nPlease click on the link below to view, verify, or pay your invoice instantly:\n${selectedLink}\n\nThank you!\n*${user.companyName}*`;
                const waUrl = cleanPhone
                  ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`
                  : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

                if (viewMode === 'pdf') {
                  return null;
                }

                return (
                  <div className="mx-4 mt-3 p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl flex flex-col md:flex-row justify-between md:items-center gap-3.5 text-slate-350 select-none shrink-0 print:hidden font-sans">
                    <div className="space-y-1.5 flex-1 max-w-sm">
                      <span className="text-[10px] text-indigo-400 font-extrabold uppercase tracking-widest block">📲 Share & Dispatch Invoice</span>
                      <p className="text-white text-xs font-semibold flex items-center gap-1">
                        <span>Sending to: <strong className="text-indigo-300">{customerNameDisplay}</strong></span>
                      </p>
                      <p className="text-[10px] text-slate-400">Share this invoice directly with the customer. Enter or modify the mobile number manually below to send via WhatsApp instantly.</p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                      {/* Manual WhatsApp input field with Saved contact selectors */}
                      <div className="flex flex-col gap-1.5 flex-1">
                        {customers.length > 0 && (
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-slate-400 font-bold">{user.language === 'ur' ? 'محفوظ کردہ نمبر منتخب کریں:' : 'Select Saved Contact:'}</span>
                            <select
                              onChange={(e) => {
                                if (e.target.value) {
                                  setManualWhatsApp(e.target.value);
                                }
                              }}
                              className="bg-slate-900 border border-slate-850 rounded px-1.5 py-0.5 text-[9px] text-indigo-400 font-bold max-w-[150px] outline-none cursor-pointer"
                            >
                              <option value="">👤 {user.language === 'ur' ? 'کوئی ایک منتخب کریں' : 'Choose contact...'}</option>
                              {customers.filter(c => c.phone).map(c => (
                                <option key={c.id} value={c.phone}>{c.name} ({c.phone})</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="relative flex-1">
                          <span className="absolute left-2.5 top-2.5 text-[11px] text-slate-500 font-bold uppercase select-none">WA NO:</span>
                          <input
                            type="text"
                            placeholder="Type phone with country prefix code... (e.g. 971501234567)"
                            value={manualWhatsApp}
                            onChange={(e) => setManualWhatsApp(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-14 pr-3 py-2 text-xs text-white outline-none focus:border-indigo-500 transition font-mono font-bold"
                          />
                        </div>
                      </div>

                      <div className="flex gap-2 shrink-0 justify-end flex-wrap">
                        <button
                          type="button"
                          onClick={() => triggerAutoSendConfirmModal(activeInvoice, manualWhatsApp)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer flex items-center justify-center gap-1.5 font-bold text-xs px-3.5 py-2 rounded-lg transition-all h-[34px] border border-emerald-400/20 shadow-sm"
                          title="Auto-Send PDF Invoice to WhatsApp with confirmation"
                        >
                          <Send className="w-3.5 h-3.5 shrink-0" />
                          <span>{user.language === 'ur' ? 'آٹو سینڈ PDF' : 'Auto-Send PDF'}</span>
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${
                            cleanPhone 
                              ? 'bg-emerald-700/80 hover:bg-emerald-600 text-white' 
                              : 'bg-slate-800 hover:bg-slate-700 text-emerald-300'
                          } cursor-pointer flex items-center justify-center gap-1.5 font-bold text-xs px-4 py-2 rounded-lg transition-all h-[34px] min-w-[100px] text-center border border-emerald-500/20`}
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>{cleanPhone ? 'WhatsApp' : (user.language === 'ur' ? 'ڈائریکٹری' : 'Directory')}</span>
                        </a>

                        {customerEmailStr && (
                          <a
                            href={mailToUrl}
                            className="flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all h-[34px] border border-indigo-500/10 text-center cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span>Email</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Print Info Notice Banner (Hidden during Media Print) */}
              {viewMode !== 'pdf' && (
                <div className="mx-4 mt-3 p-3 bg-indigo-950/45 border border-indigo-900/35 rounded-xl flex items-start gap-2.5 text-[10px] text-indigo-300 print:hidden leading-relaxed shrink-0">
                  <span className="text-xs shrink-0 select-none">💡</span>
                  <p>
                    <strong>Professional Layout & QR Sizing Active:</strong> Formatted for {printSize === 'a4' ? 'standard A4 binder bills' : 'POS thermal receipt width'}. Scanning QR code displays verified seller VAT TRN credentials and items receipt total.
                  </p>
                </div>
              )}

              {/* Core Invoice Card (Print Optimized Segment ID "printable-area") */}
              <div className={`flex-1 min-h-0 ${
                viewMode === 'pdf' 
                  ? 'p-0 bg-slate-950/40 font-sans overflow-hidden flex flex-col' 
                  : 'overflow-y-auto bg-slate-950/60 p-2 sm:p-4 md:p-6 flex justify-center items-start'
              }`}>
                {viewMode === 'pdf' && (
                  pdfPreviewUrl ? (
                    <div className="w-full h-full relative flex flex-col bg-slate-900 overflow-hidden flex-1">
                      {/* Top Fallback Control Bar */}
                      <div className="p-3 bg-slate-950 border-b border-slate-800 flex justify-between items-center gap-3 flex-wrap text-xs">
                        <div className="flex items-center gap-2 text-white font-bold">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          <span>{user.language === 'ur' ? 'پی ڈی ایف لائیو پیش نظارہ' : 'Live PDF Document Preview'}</span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => generateInvoicePDF(activeInvoice)}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer text-[10px]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{user.language === 'ur' ? 'ڈاؤن لوڈ کریں' : 'Download Document'}</span>
                          </button>
                          <a
                            href={isSandboxed ? `${window.location.origin}/?invoiceId=${activeInvoice.id}` : pdfPreviewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={handleOpenPDF}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer text-[10px]"
                          >
                            <span>↗️ {user.language === 'ur' ? 'نئے ٹیب میں دیکھیں' : 'Full Screen Tab'}</span>
                          </a>
                        </div>
                      </div>

                      {/* PDF Preview Frame */}
                      <iframe
                        key={pdfPreviewUrl || 'idle'}
                        src={`${pdfPreviewUrl}#toolbar=0&navpanes=0&view=FitH`}
                        title={`PDF Preview of Invoice #${activeInvoice.invoiceNumber}`}
                        className="w-full flex-1 min-h-[500px] border-none"
                        style={{ background: '#5d5d5d' }}
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-12 text-slate-500 gap-2 border border-dashed border-slate-800 rounded-2xl w-[90%] mx-auto my-8 h-[50vh]">
                      <AlertCircle className="w-8 h-8 text-indigo-400 animate-bounce" />
                      <p className="font-bold text-slate-400">Rendering PDF layout document...</p>
                      <span className="text-[10px] text-slate-500">Wait a few milliseconds for compiling the print-ready format.</span>
                    </div>
                  )
                )}

                <div className={viewMode === 'pdf' ? 'hidden' : 'w-full flex justify-center items-start'}>
                  {/* Flexible Scaling Wrapper */}
                  <div 
                    className="w-full flex justify-center transition-transform duration-200 origin-top"
                    style={previewScale !== 'auto' ? {
                      transform: `scale(${Number(previewScale) / 100})`,
                      width: `${100 / (Number(previewScale) / 100)}%`,
                      transformOrigin: 'top center'
                    } : undefined}
                  >
                    <div 
                      id="printable-area" 
                      className={`overflow-y-auto bg-white text-slate-800 font-sans select-text shadow-2xl transition-all duration-300 ${
                        printSize === 'a4' 
                          ? 'p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 w-full max-w-full md:max-w-4xl mx-auto rounded-none sm:rounded-xl' 
                          : printSize === '80mm'
                          ? 'p-3 sm:p-4 space-y-3.5 w-full max-w-[80mm] border border-dashed border-slate-300 text-[10px] rounded-sm mx-auto'
                          : 'p-2.5 sm:p-3 space-y-3 w-full max-w-[58mm] border border-dashed border-slate-300 text-[8px] rounded-sm mx-auto'
                      }`}
                      style={{
                        direction: isLayoutRtl ? 'rtl' : 'ltr'
                      }}
                    >
                      {/* Header block logo / info */}
                      <div className={`border-b border-dashed border-slate-200 pb-4 sm:pb-5 ${
                        printSize === 'a4' 
                          ? 'grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-3 sm:gap-4 items-start' 
                          : 'flex flex-col items-center text-center gap-2.5 pb-3'
                      }`}>
                        {/* Company Bio */}
                        <div className={`min-w-0 ${
                          printSize === 'a4' 
                            ? 'sm:col-span-6 md:col-span-6 print:col-span-6 ' + (isLayoutRtl ? 'text-right' : 'text-left') 
                            : 'text-center'
                        }`}>
                          {(showLogoOnInvoice && user.logoUrl) ? (
                            <img src={user.logoUrl} alt="Logo" className="max-h-12 max-w-[180px] object-contain mb-2" referrerPolicy="no-referrer" />
                          ) : (
                            <h1 className="text-base sm:text-lg font-black text-indigo-900 leading-tight uppercase tracking-tight break-words">{user.companyName}</h1>
                          )}
                          <p className="text-[10px] text-slate-500 mt-1 max-w-sm whitespace-pre-line leading-relaxed break-words">
                            {user.address || 'Company Administrative Address'}<br />
                            Phone: {user.phone || 'Phone Contact'} | Email: {user.email}
                          </p>
                          {user.taxNumber && (
                            <p className="text-[9px] font-bold text-indigo-950 mt-1 uppercase break-words">
                              {getBilingualString('trn', printLanguage)}: <span className="font-mono text-xs">{user.taxNumber}</span>
                            </p>
                          )}
                        </div>

                        {/* Top QR code for standard A4 layout */}
                        {printSize === 'a4' && (
                          <div className="sm:col-span-2 md:col-span-2 print:col-span-2 flex justify-start sm:justify-center print:justify-center items-center my-1 sm:my-0">
                            <div className="flex flex-col items-center justify-center border border-slate-200 p-1 bg-white rounded-lg select-none shrink-0 w-20 h-20 sm:w-22 sm:h-22 md:w-24 md:h-24 print:w-24 print:h-24 shadow-xs">
                              <img 
                                src={qrCodeUrl} 
                                alt="ZATCA Verification QR" 
                                className="w-full h-full object-contain"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                          </div>
                        )}

                        {/* Invoice Title & Number Metadata Card */}
                        <div className={`min-w-0 ${
                          printSize === 'a4' 
                            ? 'sm:col-span-4 md:col-span-4 print:col-span-4 flex flex-col ' + (isLayoutRtl ? 'sm:items-start print:items-start text-left' : 'sm:items-end print:items-end text-right')
                            : 'text-center w-full pt-2.5 border-t border-dashed border-slate-200'
                        }`}>
                          <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
                            {getBilingualString(Number(activeInvoice.taxAmount || 0) > 0 ? 'invoiceTitle' : 'invoiceTitleNoTax', printLanguage)}
                          </h2>
                          
                          {/* Metadata box */}
                          <div className={`mt-2 sm:mt-2.5 flex flex-col border border-slate-200/80 rounded-xl p-2 sm:p-2.5 bg-slate-50/70 w-full sm:max-w-xs print:max-w-xs space-y-1.5 ${
                            isLayoutRtl ? 'text-right' : 'text-left'
                          }`} style={{ direction: isLayoutRtl ? 'rtl' : 'ltr' }}>
                            <div className="flex justify-between items-center gap-2 border-b border-slate-200/60 pb-1">
                              <span className="text-slate-500 font-bold font-sans text-[9px] uppercase tracking-wider truncate">
                                {getBilingualString('invoiceNumber', printLanguage)}:
                              </span>
                              <span className="font-extrabold text-indigo-950 font-mono text-[11px] shrink-0">{activeInvoice.invoiceNumber}</span>
                            </div>
                            <div className={`flex justify-between items-center gap-2 pb-1 ${activeInvoice.dueDate ? 'border-b border-slate-200/60' : ''}`}>
                              <span className="text-slate-500 font-bold font-sans text-[9px] uppercase tracking-wider truncate">
                                {getBilingualString('date', printLanguage)}:
                              </span>
                              <span className="font-bold text-slate-800 font-mono text-[10px] shrink-0">{activeInvoice.date}</span>
                            </div>
                            {activeInvoice.dueDate && (
                              <div className="flex justify-between items-center gap-2 text-rose-600 font-bold pt-0.5">
                                <span className="font-bold font-sans text-[9px] uppercase tracking-wider truncate">
                                  {getBilingualString('dueDate', printLanguage)}:
                                </span>
                                <span className="font-extrabold font-mono text-[10px] shrink-0">{activeInvoice.dueDate}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Billed details */}
                      <div className={`p-3 sm:p-3.5 rounded-xl border ${
                        printSize === 'a4' 
                          ? 'bg-slate-50/70 border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-3 sm:gap-4 text-[10px]' 
                          : 'bg-white border-dashed border-slate-250 flex flex-col space-y-2 text-[9px] w-full text-center items-center'
                      }`}>
                        <div className={`min-w-0 ${printSize === 'a4' ? 'sm:col-span-7 print:col-span-7 ' + (isLayoutRtl ? 'text-right' : 'text-left') : 'text-center'}`}>
                          <h3 className="uppercase font-bold text-slate-500 tracking-wider mb-1 text-[9px]">
                            {getBilingualValue('billedTo', printLanguage)}
                          </h3>
                          <p className="font-extrabold text-slate-900 text-xs sm:text-sm break-words">{activeInvoice.customerName}</p>
                          {(() => {
                            const custMeta = customers.find(c => c.id === activeInvoice.customerId);
                            if (custMeta) {
                              return (
                                <p className="text-[9px] text-slate-500 mt-1 max-w-md whitespace-pre-wrap leading-relaxed break-words">
                                  Phone: {custMeta.phone} | Email: {custMeta.email}<br />
                                  Address: {custMeta.address}
                                  {custMeta.vatNumber && (
                                    <span className="block font-bold text-slate-700 mt-1">
                                      {getBilingualString('buyerTrn', printLanguage)}: {custMeta.vatNumber}
                                    </span>
                                  )}
                                </p>
                              );
                            }
                            if (activeInvoice.customerId === 'walk-in') {
                              return (
                                <p className="text-[9px] text-slate-500 mt-1 max-w-md leading-relaxed italic">
                                  Counter Walk-In Customer Account
                                </p>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        <div className={`min-w-0 ${printSize === 'a4' ? 'sm:col-span-5 print:col-span-5 flex flex-col ' + (isLayoutRtl ? 'sm:items-start print:items-start text-left' : 'sm:items-end print:items-end text-right') : 'text-center pt-2 border-t border-dashed border-slate-150 w-full'}`}>
                          {activeInvoice.status !== 'normal' && (
                            <>
                              <h3 className="uppercase font-bold text-slate-400 tracking-wider mb-1 text-[9px]">
                                {getBilingualValue('status', printLanguage)}
                              </h3>
                              <span className={`px-2.5 py-0.5 font-extrabold rounded text-[9px] border inline-block ${
                                activeInvoice.status === 'paid' 
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600' 
                                  : 'bg-rose-50 border-rose-200 text-rose-500'
                              }`}>
                                {activeInvoice.status === 'paid' ? getBilingualString('paidStatus', printLanguage) : getBilingualString('unpaidStatus', printLanguage)}
                              </span>
                              {activeInvoice.status === 'paid' && activeInvoice.paymentMethod && (
                                <p className="text-[9px] text-slate-650 font-bold mt-1.5 uppercase font-mono">
                                  {getBilingualString('via', printLanguage)}: {(translations[(printLanguage === 'bilingual' ? user.language : printLanguage) as keyof typeof translations]?.[activeInvoice.paymentMethod as keyof typeof t] || activeInvoice.paymentMethod)}
                                </p>
                              )}
                            </>
                          )}
                          {(() => {
                            const linkedSale = salesList.find(s => s.invoiceId === activeInvoice.id);
                            if (linkedSale) {
                              return (
                                <div className="mt-2 text-[8px] bg-indigo-50 border border-indigo-100 text-indigo-700 px-2 py-1 rounded-lg w-fit max-w-full font-sans">
                                  <p className="font-extrabold flex items-center gap-1 leading-none text-[8px]">
                                    <span className="w-1 h-1 rounded-full bg-indigo-400 animate-pulse inline-block" />
                                    <span>Sales ledger:</span>
                                  </p>
                                  <span className="font-mono text-indigo-500 font-bold text-[7.5px] mt-0.5 block tracking-tight uppercase select-all truncate">{linkedSale.id}</span>
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>

                      {/* Items listing table list */}
                      <div className="overflow-x-auto print:overflow-visible w-full">
                        <table className="w-full text-left text-[10px] sm:text-xs print:text-[10px] border-collapse table-auto sm:table-fixed">
                          <thead>
                            <tr className="border-b-2 border-slate-300 text-slate-500 font-extrabold uppercase py-2">
                              <th className={`py-2 px-1.5 sm:px-2 pb-1.5 ${alignLeftClass} font-black w-[45%] sm:w-[50%] print:w-[50%]`}>
                                {getBilingualValue('description', printLanguage)}
                              </th>
                              <th className={`py-2 px-1 sm:px-2 pb-1.5 ${alignRightClass} font-black w-[15%] sm:w-[12%] print:w-[12%]`}>
                                {getBilingualValue('qty', printLanguage)}
                              </th>
                              <th className={`py-2 px-1.5 sm:px-2 pb-1.5 ${alignRightClass} font-black w-[20%] sm:w-[18%] print:w-[18%]`}>
                                {getBilingualValue('price', printLanguage)}
                              </th>
                              <th className={`py-2 px-1.5 sm:px-2 pb-1.5 ${alignRightClass} font-black w-[20%] sm:w-[20%] print:w-[20%]`}>
                                {getBilingualValue('total', printLanguage)}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeInvoice.items.map((item, idx) => (
                              <tr key={idx} className="hover:bg-slate-50 font-medium">
                                <td className={`py-2 px-1.5 sm:px-2 border-b border-slate-100 font-extrabold text-slate-800 break-words min-w-0 ${alignLeftClass}`}>{item.productName}</td>
                                <td className={`py-2 px-1 sm:px-2 border-b border-slate-100 font-mono text-slate-600 whitespace-nowrap ${alignRightClass}`}>{item.quantity}</td>
                                <td className={`py-2 px-1.5 sm:px-2 border-b border-slate-100 font-mono text-slate-600 whitespace-nowrap ${alignRightClass}`}>{formatMoney(item.price)}</td>
                                <td className={`py-2 px-1.5 sm:px-2 border-b border-slate-100 font-bold font-mono text-slate-800 whitespace-nowrap ${alignRightClass}`}>{formatMoney(item.total)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Calculations footer */}
                      <div className={`pt-4 border-t border-slate-200 gap-4 sm:gap-6 ${
                        printSize === 'a4' 
                          ? 'grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 items-start' 
                          : 'flex flex-col items-center text-center'
                      }`}>
                        {/* Notes Box Column */}
                        <div className={`min-w-0 text-[9px] sm:text-[10px] text-slate-500 italic leading-relaxed ${
                          printSize === 'a4' 
                            ? 'sm:col-span-6 print:col-span-6 bg-slate-50/70 p-3 sm:p-3.5 rounded-xl border border-slate-100/90 ' + (isLayoutRtl ? 'text-right' : 'text-left') 
                            : 'w-full text-center border-b border-dashed border-slate-150 pb-3'
                        }`} style={{ direction: isLayoutRtl ? 'rtl' : 'ltr' }}>
                          <span className="font-bold text-slate-800 block uppercase tracking-wider mb-1 not-italic text-[9px]">
                            {getBilingualString('notes', printLanguage)}
                          </span>
                          <p className="whitespace-pre-line font-sans break-words">
                            {activeInvoice.notes || 'No custom payment instructions attached.'}
                          </p>
                        </div>

                        {/* Math totals table alignment */}
                        <div className={`w-full min-w-0 ${
                          printSize === 'a4' 
                            ? 'sm:col-span-6 print:col-span-6 flex flex-col ' + (isLayoutRtl ? 'sm:items-start print:items-start' : 'sm:items-end print:items-end') 
                            : 'mx-auto'
                        }`}>
                          <div className="w-full sm:max-w-xs space-y-1.5 sm:space-y-2 text-[10px] sm:text-xs text-slate-700 bg-slate-50/60 p-3 sm:p-3.5 rounded-xl border border-slate-100/90">
                            <div className="flex justify-between border-b border-dashed border-slate-200/80 pb-1 items-center gap-2">
                              <span className="truncate">{getBilingualValue(Number(activeInvoice.taxAmount || 0) > 0 ? 'subtotal' : 'subtotalNoTax', printLanguage)}</span>
                              <span className="font-bold font-mono text-slate-900 shrink-0">{formatMoney(activeInvoice.subtotal)}</span>
                            </div>
                            {Number(activeInvoice.taxAmount || 0) > 0 && (
                              <div className="flex justify-between border-b border-dashed border-slate-200/80 pb-1 items-center gap-2">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="truncate">{getBilingualValue('tax', printLanguage)}</span>
                                  <span className="text-[9px] text-indigo-500 font-mono font-bold shrink-0">({activeInvoice.taxRate}%)</span>
                                </div>
                                <span className="font-bold font-mono text-slate-900 shrink-0">+{formatMoney(activeInvoice.taxAmount)}</span>
                              </div>
                            )}
                            {activeInvoice.discount > 0 && (
                              <div className="flex justify-between border-b border-rose-100 pb-1 text-rose-600 items-center gap-2">
                                <span className="truncate">{getBilingualValue('discount', printLanguage)}</span>
                                <span className="font-bold font-mono shrink-0">-{formatMoney(activeInvoice.discount)}</span>
                              </div>
                            )}
                            <div className="flex justify-between text-indigo-950 border-t-2 border-slate-300 pt-2 font-black text-xs sm:text-sm items-center gap-2">
                              <span className="truncate">{getBilingualValue(Number(activeInvoice.taxAmount || 0) > 0 ? 'totalPayable' : 'totalPayableNoTax', printLanguage)}</span>
                              <span className="font-mono shrink-0">{formatMoney(activeInvoice.total)}</span>
                            </div>
                            {activeInvoice.status !== 'normal' && (
                              <>
                                <div className="flex justify-between border-b border-dashed border-slate-200/80 pb-1 text-slate-500 mt-1 items-center gap-2 text-[10px]">
                                  <span className="truncate">{getBilingualValue('amountPaid', printLanguage)}</span>
                                  <span className="font-semibold font-mono text-slate-800 shrink-0">{formatMoney(activeInvoice.amountPaid !== undefined ? activeInvoice.amountPaid : (activeInvoice.status === 'paid' ? activeInvoice.total : 0))}</span>
                                </div>
                                <div className="flex justify-between text-rose-600 border-b border-rose-100 pb-1 font-bold items-center gap-2 text-[10px]">
                                  <span className="truncate">{getBilingualValue('balanceDue', printLanguage)}</span>
                                  <span className="font-bold font-mono text-rose-700 shrink-0">{formatMoney(activeInvoice.balanceDue !== undefined ? activeInvoice.balanceDue : (activeInvoice.status === 'paid' ? 0 : activeInvoice.total))}</span>
                                </div>
                              </>
                            )}
                            {activeInvoice.status !== 'normal' &&
                              activeInvoice.status !== 'paid' &&
                              (activeInvoice.balanceDue !== undefined ? activeInvoice.balanceDue : activeInvoice.total) > 0.005 &&
                              activeInvoice.paymentHistory &&
                              activeInvoice.paymentHistory.length > 0 && (
                              <div className="pt-2 border-t border-slate-200/80 space-y-1 text-[9px] text-slate-600">
                                <span className="font-extrabold uppercase tracking-wider text-slate-500 block">Payment Installments ({activeInvoice.paymentHistory.length})</span>
                                <div className="space-y-1 max-h-28 overflow-y-auto">
                                  {activeInvoice.paymentHistory.map((inst) => (
                                    <div key={inst.id} className="flex justify-between items-center gap-2 bg-white/80 px-2 py-1 rounded border border-slate-200/60">
                                      <span className="truncate font-medium">
                                        {inst.date} • <span className="uppercase font-bold text-indigo-700">{inst.method}</span>
                                        {inst.note ? ` — ${inst.note}` : ''}
                                      </span>
                                      <span className="font-mono font-bold text-emerald-700 shrink-0">+{formatMoney(inst.amount)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* BOTTOM QR Code for narrow POS receipt rolls */}
                      {printSize !== 'a4' && (
                        <div className="flex flex-col items-center justify-center pt-3 border-t border-dashed border-slate-200 mt-2 space-y-1.5 pb-2">
                          <div className="flex flex-col items-center justify-center border border-slate-200 p-1 bg-white rounded-lg w-20 h-20 sm:w-24 sm:h-24">
                            <img 
                              src={qrCodeUrl} 
                              alt="Verification QR" 
                              className="w-full h-full object-contain"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <span className="text-[8px] text-slate-500 uppercase tracking-widest font-black">
                            {printLanguage === 'ar' 
                              ? 'فاتورة ضريبة مبسطة معتمدة' 
                              : printLanguage === 'en' 
                              ? 'VERIFIED E-INVOICE' 
                              : 'VERIFIED E-INVOICE'}
                          </span>
                        </div>
                      )}

                      {/* Appreciation Note replacing old Signatures block */}
                      {printSize === 'a4' && (
                        <div className="pt-6 sm:pt-8 pb-3 text-center select-none" style={{ direction: isLayoutRtl ? 'rtl' : 'ltr' }}>
                          <div className="inline-block bg-slate-50/50 border border-slate-100 rounded-xl px-4 sm:px-6 py-3 sm:py-4 max-w-xl mx-auto">
                            <p className="text-indigo-950 font-extrabold text-xs tracking-tight font-sans">
                              Thank You for Your Business!
                            </p>
                            <p className="text-slate-500 font-medium text-[10px] mt-1 font-sans">
                              We genuinely appreciate your partnership. Your trust is our greatest motivation, and we look forward to serving you again.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Bottom footer print area */}
                      <div className="text-center border-t border-slate-200 pt-4 sm:pt-5 text-[8px] text-slate-400 uppercase tracking-widest leading-loose shrink-0 break-words">
                        {user.companyName} • {user.email} • {user.phone} <br />
                        {getBilingualString('thankYou', printLanguage)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        );
      })()}

      {/* 2. Create / Edit Invoice Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowCreateModal(false)} />

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full p-5 sm:p-6 relative text-xs text-slate-300 max-h-[92vh] flex flex-col overflow-hidden"
          >
            <h3 className="text-base font-extrabold text-white mb-3 flex items-center gap-1.5 shrink-0">
              <Calendar className="w-5 h-5 text-indigo-400" />
              {editingInvoice ? (user.language === 'ur' ? 'انوائس میں ترمیم کریں' : user.language === 'ar' ? 'تعديل الفاتورة' : user.language === 'hi' ? 'इनवॉइस संपादित करें' : user.language === 'bn' ? 'চালান সম্পাদনা করুন' : 'Edit Invoice') : t.createInvoice}
            </h3>

            {validationError && (
              <div className="mb-3 p-2 bg-red-950/40 border border-red-500/30 text-red-200 text-[11px] rounded flex items-center gap-1.5 shrink-0">
                <AlertCircle className="w-4 h-4 text-red-400" />
                <span>{validationError}</span>
              </div>
            )}

            <form onSubmit={handleCreateInvoiceSubmit} className="space-y-4 flex-1 overflow-y-auto pr-1">
              {/* Core numbers */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="space-y-0.5 opacity-90">
                  <label className="font-bold text-slate-400">{user.language === 'ur' ? 'انوائس نمبر *' : 'Invoice Number *'}</label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-indigo-400 font-mono font-bold focus:outline-none transition-all"
                  />
                  <span className="text-[9px] text-slate-500 block leading-tight">
                    {user.language === 'ur' ? '(خودکار تجویز کردہ، لیکن تبدیل کر سکتے ہیں)' : '(Auto-generated, editable)'}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between items-center mb-0.5 gap-1">
                    <label className="font-bold text-slate-400">{t.selectCustomer} *</label>
                    <input
                      type="text"
                      placeholder="Search name/phone/email..."
                      value={custSearchTerm}
                      onChange={(e) => setCustSearchTerm(e.target.value)}
                      className="bg-slate-950/95 border border-slate-800 rounded-lg px-2 py-0.5 text-[10px] text-white outline-none focus:border-indigo-500 max-w-[125px] transition"
                    />
                  </div>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="">-- Choose Customer --</option>
                    <option value="walk-in">🚶 Walk-In Customer</option>
                    <option value="manual">✍️ {user.language === 'ur' ? 'دستی نام درج کریں...' : 'Enter Name Manually...'}</option>
                    {customers
                      .filter(c => 
                        c.name.toLowerCase().includes(custSearchTerm.toLowerCase()) || 
                        c.phone.toLowerCase().includes(custSearchTerm.toLowerCase()) ||
                        (c.email && c.email.toLowerCase().includes(custSearchTerm.toLowerCase()))
                      )
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))
                    }
                  </select>
                </div>

                {customerId === 'manual' && (
                  <div className="space-y-0.5 animate-fade-in">
                    <label className="font-bold text-slate-400">
                      {user.language === 'ur' ? 'کسٹمر کا دستی نام *' : 'Manual Customer Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={user.language === 'ur' ? 'کسٹمر کا نام لکھیں...' : 'Specify manual name...'}
                      value={manualCustomerName}
                      onChange={(e) => setManualCustomerName(e.target.value)}
                      className="w-full bg-slate-950 border border-indigo-500 rounded-xl px-2.5 py-2 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                )}

                <div className="col-span-2 md:col-span-1 grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <label className="font-bold text-slate-400">Issue Date *</label>
                    <input
                      type="date"
                      required
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-[10px] text-white"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="font-bold text-slate-400">Due Date (Optional)</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-[10px] text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Custom Time & Multiple Times Block */}
              <div className="bg-slate-950/20 p-3 rounded-xl border border-slate-800/40 space-y-2">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-300">
                    {user.language === 'ur' ? 'انوائس کا وقت / ایک سے زائد اوقات (اختیاری)' : 'Issue Time / Multiple Times (Optional)'}
                  </label>
                  <span className="text-[9px] text-slate-500 font-mono">e.g. 10:30 AM, 04:15 PM</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={issueTime}
                    onChange={(e) => setIssueTime(e.target.value)}
                    placeholder={user.language === 'ur' ? 'مثال: 10:30 AM یا صبح، شام، رات' : 'e.g. 10:30 AM, 02:00 PM, or Morning Shift'}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-700 outline-none focus:border-indigo-500 transition-all text-xs"
                  />
                </div>
                {/* Preset suggestions */}
                <div className="flex flex-wrap gap-1.5 text-[9px]">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      let hours = now.getHours();
                      const minutes = now.getMinutes();
                      const ampm = hours >= 12 ? 'PM' : 'AM';
                      hours = hours % 12;
                      hours = hours ? hours : 12;
                      const minStr = minutes < 10 ? '0'+minutes : minutes;
                      const timeStr = `${hours}:${minStr} ${ampm}`;
                      setIssueTime(prev => prev ? `${prev}, ${timeStr}` : timeStr);
                    }}
                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg cursor-pointer transition text-[9px] font-bold"
                  >
                    🕒 {user.language === 'ur' ? 'ابھی کا وقت' : 'Current Time'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueTime(prev => prev ? `${prev}, Morning` : 'Morning')}
                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg cursor-pointer transition text-[9px] font-bold"
                  >
                    ☀️ {user.language === 'ur' ? 'صبح' : 'Morning'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueTime(prev => prev ? `${prev}, Evening` : 'Evening')}
                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg cursor-pointer transition text-[9px] font-bold"
                  >
                    🌙 {user.language === 'ur' ? 'شام' : 'Evening'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueTime(prev => prev ? `${prev}, Night` : 'Night')}
                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-purple-300 rounded-lg cursor-pointer transition text-[9px] font-bold"
                  >
                    🌌 {user.language === 'ur' ? 'رات' : 'Night'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueTime('')}
                    className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-red-400 rounded-lg cursor-pointer transition text-[9px] font-bold"
                  >
                    🗑️ {user.language === 'ur' ? 'صاف کریں' : 'Clear'}
                  </button>
                </div>
              </div>

              {/* Attach Product Block Section */}
              <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-850 space-y-3">
                <div className="flex justify-between items-center bg-slate-900/60 p-1 rounded-lg border border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-1.5 flex items-center gap-1">
                    <ShoppingCart className="w-3.5 h-3.5 text-indigo-400" />
                    Items & Products
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualItemMode(false);
                        setValidationError('');
                      }}
                      className={`text-[9px] font-bold px-2 py-1 rounded transition-colors cursor-pointer ${
                        !isManualItemMode 
                          ? 'bg-indigo-600 text-white' 
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      🗃️ From Catalog
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualItemMode(true);
                        setValidationError('');
                      }}
                      className={`text-[9px] font-bold px-2 py-1 rounded transition-colors cursor-pointer ${
                        isManualItemMode 
                          ? 'bg-indigo-600 text-white' 
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      ✍️ Custom / Manual
                    </button>
                  </div>
                </div>

                {/* Visual Multi-Product Notice Banner (English & Urdu) */}
                <div id="multi-product-notice" className="bg-indigo-950/45 p-3 rounded-xl border border-indigo-900/30 text-left text-[11px] leading-relaxed text-indigo-350 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-indigo-200">
                    <span>💡 Bulk Multi-Item Registry / زیادہ مصنوعات کا آپشن:</span>
                  </p>
                  <p className="opacity-95 text-slate-300">
                    <strong>اردو / Roman Urdu:</strong> آپ ایک انوائس میں جتنے چاہیں مختلف پراڈکٹس ڈال سکتے ہیں۔ بس اوپر سے پراڈکٹ چنیں، مقدار (Qty) لکھیں، اور <span className="bg-indigo-900 text-indigo-200 font-bold px-1.5 py-0.2 rounded">Add Line</span> کا بٹن دبائیں۔ یہ لسٹ میں جڑ جائے گی۔ اسی طرح باری باری اور اشیاء بھی لسٹ میں شامل کریں۔
                  </p>
                  <p className="opacity-80 text-indigo-300">
                    <strong>English:</strong> Add multiple different items to this invoice. Choose a product and quantity, then click <span className="bg-indigo-900 text-indigo-200 font-bold px-1.5 py-0.2 rounded font-mono">Add Line</span>. Repeat this list process as many times as needed to build a comprehensive cart.
                  </p>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  {!isManualItemMode ? (
                    <div className="sm:col-span-8">
                      <select
                        value={selectedProductId}
                        onChange={(e) => setSelectedProductId(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="">-- Choose Product SKU --</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({symbol} {p.price} - Stock: {p.stock})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="col-span-1 sm:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Item Custom Name / Desc *"
                        value={manualItemName}
                        onChange={(e) => setManualItemName(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder={`Unit Price (${symbol}) *`}
                        value={manualItemPrice}
                        onChange={(e) => setManualItemPrice(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      placeholder="Qty"
                      min="1"
                      value={selectedQty}
                      onChange={(e) => setSelectedQty(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddProductItem}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-xl font-bold cursor-pointer text-center"
                    >
                      Add Line
                    </button>
                  </div>
                </div>
              </div>

              {/* Attached items list review & inline editor */}
              {attachedItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-300">
                      {user.language === 'ur' ? 'شامل کردہ اشیاء (یہاں سے براہ راست نام، تعداد یا قیمت تبدیل کریں):' : 'Attached Invoice Items (Edit Name, Qty, or Price inline):'}
                    </span>
                    <span className="text-[10px] text-indigo-400 font-mono font-bold">
                      {attachedItems.length} {attachedItems.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="bg-slate-950/70 rounded-xl border border-slate-800 overflow-hidden divide-y divide-slate-800/80">
                    {attachedItems.map((item, idx) => (
                      <div key={idx} className="p-2.5 grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-12 sm:col-span-5 space-y-0.5">
                          <label className="text-[9px] text-slate-500 uppercase font-bold block">Item / Description</label>
                          <input
                            type="text"
                            value={item.productName}
                            onChange={(e) => handleUpdateAttachedItem(idx, 'productName', e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-white font-semibold outline-none text-xs"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2 space-y-0.5">
                          <label className="text-[9px] text-slate-500 uppercase font-bold block">Qty</label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={item.quantity}
                            onChange={(e) => handleUpdateAttachedItem(idx, 'quantity', e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-lg px-2 py-1.5 text-white font-mono outline-none text-xs"
                          />
                        </div>
                        <div className="col-span-5 sm:col-span-2 space-y-0.5">
                          <label className="text-[9px] text-slate-500 uppercase font-bold block">Unit Price</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.price}
                            onChange={(e) => handleUpdateAttachedItem(idx, 'price', e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-lg px-2 py-1.5 text-white font-mono outline-none text-xs"
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-3 flex items-center justify-end gap-2 pt-3 sm:pt-4">
                          <span className="font-black text-indigo-300 font-mono text-[11px] truncate" title={formatMoney(item.total)}>
                            {formatMoney(item.total)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            title="Remove Line"
                            className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-950/40 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Flat discount & notes footer details */}
              <div className="space-y-1">
                <label className="font-bold text-slate-400">Flat Discount Amount ({symbol})</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="20.00"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white"
                />
              </div>

              {/* Feature toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950/40 p-4 rounded-xl border border-slate-850">
                <div className="space-y-3">
                  <span className="font-bold text-[10px] uppercase text-indigo-400 tracking-wider block font-sans">Calculation & Payment Settings</span>
                  
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/50">
                    <label className="font-semibold text-slate-300 flex items-center gap-2 select-none cursor-pointer text-[11px] hover:text-white transition">
                      <input
                        type="checkbox"
                        checked={includeTax}
                        onChange={(e) => setIncludeTax(e.target.checked)}
                        className="rounded border-slate-800 bg-slate-950 focus:ring-0 text-indigo-500 w-4 h-4 cursor-pointer"
                      />
                      <span>Include Tax / VAT (%)</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        disabled={!includeTax}
                        value={taxRateInput}
                        onChange={(e) => setTaxRateInput(e.target.value)}
                        className={`w-16 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-right font-mono text-[11px] outline-none focus:border-indigo-500 ${
                          includeTax ? 'text-white' : 'text-slate-600 opacity-50'
                        }`}
                      />
                      <span className="text-[11px] text-slate-400 font-bold">%</span>
                    </div>
                  </div>

                  {/* Payment Status selector */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] text-slate-400 font-bold block">Invoice Status:</span>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatusOption('normal');
                          setIsPaidOnCreation(false);
                        }}
                        className={`py-1 px-1 text-[9px] font-bold rounded cursor-pointer text-center transition ${
                          paymentStatusOption === 'normal'
                            ? 'bg-indigo-700 border border-indigo-500 text-white'
                            : 'text-slate-400 hover:text-slate-250 hover:bg-slate-900'
                        }`}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatusOption('unpaid');
                          setIsPaidOnCreation(false);
                        }}
                        className={`py-1 px-1 text-[9px] font-bold rounded cursor-pointer text-center transition ${
                          paymentStatusOption === 'unpaid'
                            ? 'bg-rose-900/80 border border-rose-600 text-rose-100'
                            : 'text-slate-400 hover:text-slate-250 hover:bg-slate-900'
                        }`}
                      >
                        {t.unpaid}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatusOption('paid');
                          setIsPaidOnCreation(true);
                        }}
                        className={`py-1 px-1 text-[9px] font-bold rounded cursor-pointer text-center transition ${
                          paymentStatusOption === 'paid'
                            ? 'bg-emerald-950 border border-emerald-600 text-emerald-100'
                            : 'text-slate-400 hover:text-slate-250 hover:bg-slate-900'
                        }`}
                      >
                        {t.paid}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatusOption('partial');
                          setIsPaidOnCreation(false);
                        }}
                        className={`py-1 px-1 text-[9px] font-bold rounded cursor-pointer text-center transition ${
                          paymentStatusOption === 'partial'
                            ? 'bg-amber-950 border border-amber-600 text-amber-100'
                            : 'text-slate-400 hover:text-slate-250 hover:bg-slate-900'
                        }`}
                      >
                        {user.language === 'ur' ? 'جزوی' : user.language === 'ar' ? 'جزئي' : user.language === 'hi' ? 'आंशिक' : user.language === 'bn' ? 'আংশিক' : 'Partial'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentStatusOption('overdue');
                          setIsPaidOnCreation(false);
                        }}
                        className={`py-1 px-1 text-[9px] font-bold rounded cursor-pointer text-center transition ${
                          paymentStatusOption === 'overdue'
                            ? 'bg-red-950 border border-red-600 text-red-100'
                            : 'text-slate-400 hover:text-slate-250 hover:bg-slate-900'
                        }`}
                      >
                        {t.overdue}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug pt-0.5">
                      {paymentStatusOption === 'paid'
                        ? (user.language === 'ur' ? '✅ پوری رقم ڈیش بورڈ سیلز اور کیش/بینک وصولی میں شامل ہوگی۔' : '✅ Adds full amount to Total Sales & Cash/Bank Collected on Dashboard.')
                        : paymentStatusOption === 'partial'
                        ? (user.language === 'ur' ? '🌗 موصول شدہ رقم کیش/بینک میں اور بقایا رقم واجب الوصول (Due) میں شامل ہوگی۔' : '🌗 Records paid portion in Collected Cash and remaining balance in Pending Receivables.')
                        : paymentStatusOption === 'normal'
                        ? (user.language === 'ur' ? '📄 نارمل بل کے طور پر کل سیلز اور ڈیش بورڈ میں شامل ہوگا۔' : '📄 Recorded as a standard billed invoice in Total Sales & Dashboard.')
                        : paymentStatusOption === 'overdue'
                        ? (user.language === 'ur' ? '⚠️ واجب الادا (Overdue) انوائس کے طور پر ٹوٹل سیلز اور بقایا رقم میں شامل ہوگی۔' : '⚠️ Marked Overdue; included in Total Sales & Pending Receivables until paid.')
                        : (user.language === 'ur' ? '⏳ کل سیلز اور واجب الوصول (Pending Receivables) میں شامل ہوگا جب تک ادائیگی نہ ہو۔' : '⏳ Adds to Total Sales & Pending Receivables until marked Paid.')}
                    </p>
                  </div>

                  {/* Prompt custom amount paid if Partial or Overdue */}
                  {(paymentStatusOption === 'partial' || paymentStatusOption === 'overdue') && (
                    <div className="space-y-1 bg-slate-950 p-2 rounded-lg border border-slate-850">
                      <span className="text-[10px] text-indigo-400 font-semibold block">Enter Amount Received ({symbol}):</span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={customAmountPaidInput}
                        onChange={(e) => setCustomAmountPaidInput(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-850 rounded px-2.5 py-1 text-white font-mono text-[11px] outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}

                  {/* Payment method toggle */}
                  {(paymentStatusOption === 'paid' || paymentStatusOption === 'partial' || paymentStatusOption === 'unpaid' || paymentStatusOption === 'overdue') && (
                    <div className="pt-1.5 space-y-1.5 bg-slate-950/60 p-2 rounded-lg border border-slate-900/50">
                      <span className="text-[9px] text-indigo-400 font-bold block uppercase tracking-wider">{t.paymentMethod}</span>
                      <div className="flex flex-wrap gap-3">
                        {([
                          { id: 'bank', label: `🏛️ ${t.bank}` },
                          { id: 'cash', label: `💵 ${t.cash}` },
                          { id: 'card', label: `💳 ${t.card}` },
                          { id: 'credit', label: `📒 ${t.credit}` },
                          { id: 'other', label: `🔁 ${t.other}` },
                        ] as const).map(pm => (
                          <label key={pm.id} className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white transition text-[11px]">
                            <input
                              type="radio"
                              name="payment_method_creation"
                              value={pm.id}
                              checked={paymentMethod === pm.id}
                              onChange={() => setPaymentMethod(pm.id)}
                              className="text-indigo-500 bg-slate-950 border-slate-800 focus:ring-0 w-3.5 h-3.5"
                            />
                            <span>{pm.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t md:border-t-0 md:border-l border-slate-800/80 pt-2 md:pt-0 md:pl-4">
                  <span className="font-bold text-[10px] uppercase text-emerald-400 tracking-wider block">Database & WhatsApp Auto-Send</span>
                  
                  <label className="font-semibold text-slate-300 flex items-start gap-2 select-none cursor-pointer text-[11px] hover:text-white transition">
                    <input
                      type="checkbox"
                      checked={saveToRecord}
                      onChange={(e) => setSaveToRecord(e.target.checked)}
                      className="rounded border-slate-800 bg-slate-950 focus:ring-0 text-indigo-500 w-4 h-4 cursor-pointer mt-0.5 shrink-0"
                    />
                    <div>
                      <p>Save Invoice to History & Dashboard</p>
                      <p className="text-[9px] text-slate-500 font-normal mt-0.5 leading-tight">If unchecked, generates and downloads PDF offline immediately without updating Dashboard or database history.</p>
                    </div>
                  </label>

                  <div className={`p-2.5 rounded-xl border transition-all ${
                    autoSendWhatsApp
                      ? 'bg-emerald-950/35 border-emerald-500/40'
                      : 'bg-slate-950/50 border-slate-800/80'
                  }`}>
                    <label className="font-semibold text-slate-200 flex items-start gap-2 select-none cursor-pointer text-[11px] hover:text-white transition">
                      <input
                        type="checkbox"
                        checked={autoSendWhatsApp}
                        onChange={(e) => setAutoSendWhatsApp(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-950 focus:ring-0 text-emerald-500 w-4 h-4 cursor-pointer mt-0.5 shrink-0"
                      />
                      <div>
                        <p className="flex items-center gap-1.5 font-bold text-emerald-300">
                          <Send className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {user.language === 'ur'
                              ? 'واٹس ایپ پر پی ڈی ایف انوائس آٹو سینڈ کریں'
                              : user.language === 'ar'
                              ? 'إرسال فاتورة PDF تلقائياً إلى واتساب العميل'
                              : user.language === 'hi'
                              ? 'WhatsApp पर PDF इनवॉइस ऑटो-सेंड करें'
                              : user.language === 'bn'
                              ? 'WhatsApp-এ PDF ইনভয়েস অটো-সেন্ড করুন'
                              : 'Auto-Send PDF Invoice to WhatsApp'}
                          </span>
                        </p>
                        <p className="text-[9px] text-slate-400 font-normal mt-0.5 leading-tight">
                          {user.language === 'ur'
                            ? 'انوائس محفوظ ہونے پر کسٹمر کے واٹس ایپ پر بھیجنے سے پہلے تصدیق پوچھی جائے گی۔'
                            : 'After saving, a confirmation prompt will appear before auto-sending the PDF invoice to the customer WhatsApp.'}
                        </p>
                      </div>
                    </label>

                    {autoSendWhatsApp && (
                      <div className="mt-2.5 pl-6 space-y-1">
                        <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider block">
                          {user.language === 'ur' ? 'کسٹمر واٹس ایپ نمبر:' : 'Customer WhatsApp Number:'}
                        </span>
                        <input
                          type="text"
                          value={autoSendPhoneInput}
                          onChange={(e) => setAutoSendPhoneInput(e.target.value)}
                          placeholder="e.g. 923001234567"
                          dir="ltr"
                          className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none focus:border-emerald-400"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-400">Invoice Memo / Notes</label>
                <textarea
                  placeholder="Record telegraphic swift routing coordinates, default instructions..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full h-16 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 outline-none resize-none"
                />
              </div>

              {/* Grand totals review */}
              {attachedItems.length > 0 && (
                <div className="bg-slate-950 border border-slate-900 p-4 rounded-xl space-y-2.5 text-xs text-slate-300 shrink-0">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-900">
                    {includeTax && (parseFloat(taxRateInput) || 0) > 0 && (
                      <div>
                        <span className="text-slate-500">VAT / Tax ({parseFloat(taxRateInput) || 0}%):</span>
                        <span className="text-slate-300 ml-1">
                          {formatMoney((attachedItems.reduce((sum, item) => sum + item.total, 0) * (parseFloat(taxRateInput) || 0)) / 100)}
                        </span>
                      </div>
                    )}
                    <div className={!(includeTax && (parseFloat(taxRateInput) || 0) > 0) ? 'ml-auto' : ''}>
                      <span className="text-slate-300 font-bold uppercase">Estimated Bill Total:</span>
                      <span className="text-sm font-black text-indigo-400 ml-1">
                        {(() => {
                          const sub = attachedItems.reduce((sum, item) => sum + item.total, 0);
                          const rate = includeTax ? Math.max(0, parseFloat(taxRateInput) || 0) : 0;
                          const tax = (sub * rate) / 100;
                          const disc = parseFloat(discountInput) || 0;
                          return formatMoney(Math.max(0, sub + tax - disc));
                        })()}
                      </span>
                    </div>
                  </div>

                  {paymentStatusOption !== 'normal' && (
                    <div className="flex justify-between items-center text-[10px] sm:text-xs">
                      <div>
                        <span className="text-emerald-500 font-bold">💵 Cash/Bank Paid:</span>
                        <span className="text-emerald-400 font-bold ml-1 font-mono">
                          {(() => {
                            const sub = attachedItems.reduce((sum, item) => sum + item.total, 0);
                            const rate = includeTax ? Math.max(0, parseFloat(taxRateInput) || 0) : 0;
                            const tax = (sub * rate) / 100;
                            const disc = parseFloat(discountInput) || 0;
                            const gTotal = Math.max(0, sub + tax - disc);
                            
                            if (paymentStatusOption === 'paid') return formatMoney(gTotal);
                            if (paymentStatusOption === 'partial' || paymentStatusOption === 'overdue') return formatMoney(Math.min(gTotal, Math.max(0, parseFloat(customAmountPaidInput) || 0)));
                            return formatMoney(0);
                          })()}
                        </span>
                      </div>
                      <div>
                        <span className="text-rose-500 font-bold">🚩 Remaining Due:</span>
                        <span className="text-rose-400 font-bold ml-1 font-mono">
                          {(() => {
                            const sub = attachedItems.reduce((sum, item) => sum + item.total, 0);
                            const rate = includeTax ? Math.max(0, parseFloat(taxRateInput) || 0) : 0;
                            const tax = (sub * rate) / 100;
                            const disc = parseFloat(discountInput) || 0;
                            const gTotal = Math.max(0, sub + tax - disc);
                            
                            let p = 0;
                            if (paymentStatusOption === 'paid') p = gTotal;
                            else if (paymentStatusOption === 'partial' || paymentStatusOption === 'overdue') p = Math.min(gTotal, Math.max(0, parseFloat(customAmountPaidInput) || 0));
                            return formatMoney(Math.max(0, gTotal - p));
                          })()}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Handlers */}
              <div className="flex gap-2.5 justify-end pt-3 bg-slate-900 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingInvoice(null);
                  }}
                  className="px-4 py-2.5 bg-slate-850 hover:bg-slate-800 rounded-xl text-slate-300 font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white rounded-xl font-bold hover:shadow-lg transition cursor-pointer"
                >
                  {editingInvoice ? t.save : t.createInvoice}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showPrintGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm" onClick={() => setShowPrintGuideModal(false)} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md w-full relative z-10 shadow-2xl text-left font-sans"
          >
            <div className="flex items-center gap-2.5 text-amber-400 mb-4 border-b border-slate-800 pb-3">
              <span className="text-xl shrink-0">⚠️</span>
              <div>
                <h3 className="text-sm font-black text-white">Browser Print Restricted in Sandbox</h3>
                <p className="text-[10px] text-slate-400">Security restrictions prevent direct printing here.</p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
              <p>
                Because you are previewing this app inside a sandboxed chat frame, browser security policies prevent accessing your local printers directly.
              </p>

              <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-850 space-y-2">
                <p className="font-extrabold text-indigo-400 uppercase tracking-wider text-[9px]">How to print beautifully:</p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-350">
                  <li>
                    Look at the very top-right of your screen and click the <strong>"Open in new tab"</strong> button (the ↗️ arrow icon).
                  </li>
                  <li>
                    In the fresh full browser window, open your invoice and click <strong>"Print"</strong> to open your physical printer settings perfectly!
                  </li>
                </ol>
              </div>

              <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-850 space-y-2">
                <p className="font-extrabold text-emerald-400 uppercase tracking-wider text-[9px]">Alternative Instant Print Option:</p>
                <p className="text-[11px] text-slate-350">
                  Click below to download the high-resolution, print-ready <strong>PDF document</strong> directly to your computer or phone!
                </p>
                {activeInvoice && (
                  <button
                    onClick={() => {
                      generateInvoicePDF(activeInvoice);
                      setShowPrintGuideModal(false);
                    }}
                    className="w-full mt-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer text-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Invoice PDF Now</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 pt-3.5 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowPrintGuideModal(false)}
                className="bg-slate-800 hover:bg-slate-750 text-white font-bold py-2 px-4 rounded-xl text-xs cursor-pointer"
              >
                Got it, Close
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {showSandboxNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm" onClick={() => setShowSandboxNotice(false)} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md w-full relative z-10 shadow-2xl text-left font-sans"
          >
            <div className="flex items-center gap-2.5 text-indigo-400 mb-4 border-b border-slate-800 pb-3">
              <span className="text-xl shrink-0">ℹ️</span>
              <div>
                <h3 className="text-sm font-black text-white">
                  {user.language === 'ur' ? 'براؤزر سیکیورٹی ورننگ' : 'Browser Security Notification'}
                </h3>
                <p className="text-[10px] text-slate-400">
                  {user.language === 'ur' ? 'محفوظ چیٹ انوائرمنٹ کی وجہ سے نیا ٹیب بلاک ہے' : 'Direct iframe popup tabs are restricted.'}
                </p>
              </div>
            </div>

            <div className="space-y-4 text-xs text-slate-300 leading-relaxed text-right rtl">
              <p className="text-[11px] text-slate-400">
                {user.language === 'ur'
                  ? 'آپ اس وقت ایپ کو جس محفوظ زون (انٹرنل چیٹ پینل دائرہ) میں دیکھ رہے ہیں، وہاں سے براؤزر سیکیورٹی براہِ راست نئے ٹیبز اور پی ڈی ایف ورچوئنز کو سیکیورٹی وجوہات کی وجہ سے بلاک کر دیتی ہے۔'
                  : 'Since you are inside the secure interactive chat workspace console, browser security layers block opening nested local blobs in popup windows.'}
              </p>

              <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-850 space-y-2 text-left">
                <p className="font-extrabold text-emerald-400 uppercase tracking-wider text-[9px]">
                  {user.language === 'ur' ? '١۔ آسان ترین متبادل :' : '1. Easiest Direct Method:'}
                </p>
                <p className="text-[11px] text-slate-350">
                  {user.language === 'ur'
                    ? 'پی ڈی ایف کو دیکھنے، پرنٹ کرنے یا گاہک کو بھیجنے کے لیے نیچے دیے گئے "ڈاؤن لوڈ کریں" بٹن کا استعمال کر کے پی ڈی ایف فائل حاصل کریں!'
                    : 'Click the "Download Document" button to download the high-resolution, completely formatted PDF directly!'}
                </p>
                {activeInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      generateInvoicePDF(activeInvoice);
                      setShowSandboxNotice(false);
                    }}
                    className="w-full mt-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer text-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>{user.language === 'ur' ? 'فائل ڈاؤن لوڈ کریں' : 'Download Document Now'}</span>
                  </button>
                )}
              </div>

              <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-850 space-y-2 text-left">
                <p className="font-extrabold text-indigo-400 uppercase tracking-wider text-[9px]">
                  {user.language === 'ur' ? '٢۔ مکمل سکرین ویو طریقہ :' : '2. Full Screen & Live Printing Method:'}
                </p>
                <p className="text-[11px] text-slate-350">
                  {user.language === 'ur'
                    ? 'اوپر دائیں کونے (Top-Right Header) میں موجود تیر کے نشان والے "Open in new window" (↗️) بٹن پر کلک کریں۔ ایپ نئے براؤزر ٹیب میں مکمل کھل جائے گی جس سے لائیو پرنٹنگ، واٹس ایپ متبادل اور پی ڈی ایف ورچوئنز بغیر کسی رکاوٹ کے چلیں گے!'
                    : 'Look at the top-right corner of the development dashboard panel, and click the "Open in new window" icon (the ↗️ arrow next to the url). In the fresh tab, opening PDFs, external tabs, and direct web printing works 100% natively without blocks!'}
                </p>
              </div>
            </div>

            <div className="mt-5 pt-3.5 border-t border-slate-800 flex justify-end gap-2 text-xs">
              <button
                onClick={() => setShowSandboxNotice(false)}
                className="bg-slate-800 hover:bg-slate-750 text-white font-bold py-2 px-4 rounded-xl cursor-pointer"
              >
                {t.close || 'Close'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) {
            deleteInvoice(user.id, deleteId);
            handleRefresh();
            if (activeInvoice && activeInvoice.id === deleteId) {
              setActiveInvoice(null);
            }
          }
        }}
        message="Are you sure you want to delete this invoice? The record of sales connected with this invoice will be deleted completely. This action stands irreversible."
        language={user.language}
      />

      {fullScreenPdfState && (() => {
        if (fullScreenPdfState.statementSummary && !fullScreenPdfState.invoice) {
          const stmt = fullScreenPdfState.statementSummary;
          return (
            <FullScreenPdfPreview
              pdfPayload={fullScreenPdfState.payload}
              title={stmt.title}
              subtitle={stmt.subtitle}
              language={user.language}
              pdfLanguage={fullScreenPdfState.pdfLanguage}
              onChangePdfLanguage={switchFullScreenPdfLanguage}
              onBack={closeFullScreenPdfPreview}
              onDownload={() => {
                const { doc } = buildInvoicesStatementDoc(fullScreenPdfState.pdfLanguage, fullScreenPdfState.filterLabel);
                saveOrPreviewPdf(doc, fullScreenPdfState.payload.filename);
              }}
              shareContext={{
                documentType: 'sales',
                invoiceNumber: stmt.title,
                customerName: user.companyName,
                companyName: user.companyName,
                currency: user.currency,
                totalFormatted: formatMoney(stmt.totalBilled),
                paidFormatted: formatMoney(stmt.totalCollected),
                balanceFormatted: formatMoney(stmt.totalDue),
                isNormalInvoice: stmt.totalDue <= 0,
              }}
            />
          );
        }

        const previewInv = fullScreenPdfState.invoice!;
        const matchingCust = customers.find(c => c.id === previewInv.customerId);
        const balDue = previewInv.status === 'normal'
          ? 0
          : (previewInv.balanceDue !== undefined ? previewInv.balanceDue : (previewInv.status === 'paid' ? 0 : previewInv.total));
        const sharePhone = matchingCust?.phone || (activeInvoice?.id === previewInv.id ? manualWhatsApp : '') || '';
        const shareUrl = sharePhone
          ? `${getBaseAppUrl()}/?customerPhone=${encodeURIComponent(sharePhone)}&invoiceId=${previewInv.id}`
          : matchingCust?.email
          ? `${getBaseAppUrl()}/?customerEmail=${encodeURIComponent(matchingCust.email)}&invoiceId=${previewInv.id}`
          : `${getBaseAppUrl()}/?invoiceId=${previewInv.id}`;

        return (
          <FullScreenPdfPreview
            pdfPayload={fullScreenPdfState.payload}
            title={`Invoice #${previewInv.invoiceNumber}`}
            subtitle={previewInv.customerName || matchingCust?.name}
            language={user.language}
            pdfLanguage={fullScreenPdfState.pdfLanguage}
            onChangePdfLanguage={switchFullScreenPdfLanguage}
            onBack={closeFullScreenPdfPreview}
            onDownload={() => generateInvoicePDF(previewInv, false, fullScreenPdfState.pdfLanguage)}
            onPrint={activeInvoice?.id === previewInv.id ? triggerBrowserPrint : undefined}
            shareContext={{
              invoiceId: previewInv.id,
              invoiceNumber: previewInv.invoiceNumber,
              customerName: previewInv.customerName || matchingCust?.name || 'Customer',
              customerPhone: sharePhone,
              customerEmail: matchingCust?.email || '',
              companyName: user.companyName,
              currency: user.currency,
              totalFormatted: formatMoney(previewInv.total),
              balanceFormatted: formatMoney(balDue),
              isNormalInvoice: previewInv.status === 'normal',
              shareUrl,
            }}
          />
        );
      })()}

      {/* Auto-Send PDF to WhatsApp Confirmation Modal */}
      {autoSendConfirmState && (() => {
        const confirmInv = autoSendConfirmState.invoice;
        const { cleanPhone: cleanConfirmPhone, waUrl: directConfirmWaUrl } = buildAutoSendWhatsAppUrl(
          confirmInv,
          autoSendConfirmState.phone,
          autoSendConfirmState.uploadedPdfUrl
        );
        const canNativeFileShare = typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          (() => {
            try {
              const f = new File([autoSendConfirmState.payload.blob], autoSendConfirmState.payload.filename, { type: 'application/pdf' });
              return navigator.canShare({ files: [f] });
            } catch {
              return false;
            }
          })();

        const confirmCopy =
          user.language === 'ur'
            ? {
                title: 'واٹس ایپ آٹو سینڈ کی تصدیق',
                question: 'کیا آپ واقعی یہ پی ڈی ایف انوائس کسٹمر کے واٹس ایپ پر آٹو سینڈ کرنا چاہتے ہیں؟',
                phoneLabel: 'کسٹمر کا واٹس ایپ نمبر (ڈائریکٹری کے لیے خالی چھوڑ دیں)',
                preparing: 'پی ڈی ایف لنک تیار ہو رہا ہے...',
                ready: 'پی ڈی ایف فائل اور لنک تیار ہے',
                cancel: 'نہیں، منسوخ کریں',
                confirmDirect: `ہاں، براہ راست بھیجیں (+${cleanConfirmPhone})`,
                selectDirectory: 'فون ڈائریکٹری سے منتخب کریں',
              }
            : user.language === 'ar'
            ? {
                title: 'تأكيد الإرسال التلقائي إلى واتساب',
                question: 'هل تريد حقاً إرسال فاتورة PDF هذه تلقائياً إلى واتساب العميل؟',
                phoneLabel: 'رقم واتساب العميل (اتركه فارغاً للاختيار من الدليل)',
                preparing: 'جاري تجهيز رابط ملف PDF...',
                ready: 'ملف PDF والرابط جاهزان',
                cancel: 'لا، إلغاء',
                confirmDirect: `نعم، إرسال مباشر (+${cleanConfirmPhone})`,
                selectDirectory: 'اختيار من دليل الهاتف',
              }
            : user.language === 'hi'
            ? {
                title: 'WhatsApp ऑटो-सेंड की पुष्टि करें',
                question: 'क्या आप वाकई इस PDF इनवॉइस को ग्राहक के WhatsApp पर ऑटो-सेंड करना चाहते हैं?',
                phoneLabel: 'ग्राहक का WhatsApp नंबर (डायरेक्टरी के लिए खाली छोड़ें)',
                preparing: 'PDF लिंक तैयार हो रहा है...',
                ready: 'PDF फ़ाइल और लिंक तैयार है',
                cancel: 'नहीं, रद्द करें',
                confirmDirect: `हाँ, सीधे भेजें (+${cleanConfirmPhone})`,
                selectDirectory: 'फ़ोन डायरेक्टरी से चुनें',
              }
            : user.language === 'bn'
            ? {
                title: 'WhatsApp অটো-সেন্ড নিশ্চিত করুন',
                question: 'আপনি কি সত্যিই গ্রাহকের WhatsApp-এ এই PDF ইনভয়েসটি অটো-সেন্ড করতে চান?',
                phoneLabel: 'গ্রাহকের WhatsApp নম্বর (ডিরেক্টরির জন্য খালি রাখুন)',
                preparing: 'PDF লিংক তৈরি হচ্ছে...',
                ready: 'PDF ফাইল ও লিংক প্রস্তুত',
                cancel: 'না, বাতিল করুন',
                confirmDirect: `হ্যাঁ, সরাসরি পাঠান (+${cleanConfirmPhone})`,
                selectDirectory: 'ফোন ডিরেক্টরি থেকে বাছুন',
              }
            : {
                title: 'Confirm Auto-Send to WhatsApp',
                question: "Do you really want to auto-send this PDF invoice to the customer's WhatsApp?",
                phoneLabel: 'Customer WhatsApp Number (leave empty to pick from directory)',
                preparing: 'Preparing direct PDF link...',
                ready: 'PDF file & direct link ready',
                cancel: 'No, Cancel',
                confirmDirect: `Yes, Send Direct (+${cleanConfirmPhone})`,
                selectDirectory: 'Select from Phone Directory',
              };

        return (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={closeAutoSendConfirmModal} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="relative z-10 w-full max-w-md bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
              dir={user.language === 'ar' || user.language === 'ur' ? 'rtl' : 'ltr'}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{confirmCopy.title}</h3>
                    <p className="text-[11px] text-slate-400">
                      #{confirmInv.invoiceNumber} • {confirmInv.customerName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeAutoSendConfirmModal}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 font-semibold leading-relaxed">
                {confirmCopy.question}
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Invoice Total:</span>
                  <span className="font-mono font-black text-white">{formatMoney(confirmInv.total)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                  {autoSendConfirmState.isPreparingPdf ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
                      <span className="text-indigo-300">{confirmCopy.preparing}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">{confirmCopy.ready} ({autoSendConfirmState.payload.filename})</span>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-300 block">{confirmCopy.phoneLabel}</label>
                <input
                  type="text"
                  value={autoSendConfirmState.phone}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAutoSendConfirmState(prev => prev ? { ...prev, phone: val, errorMsg: undefined } : null);
                  }}
                  placeholder="e.g. 923001234567"
                  dir="ltr"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                />
                {autoSendConfirmState.errorMsg && (
                  <p className="text-[11px] text-rose-400 font-semibold">{autoSendConfirmState.errorMsg}</p>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={closeAutoSendConfirmModal}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition cursor-pointer"
                  >
                    {confirmCopy.cancel}
                  </button>
                  {cleanConfirmPhone ? (
                    <a
                      href={directConfirmWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={closeAutoSendConfirmModal}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/50 transition cursor-pointer text-center"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      <span>{confirmCopy.confirmDirect}</span>
                    </a>
                  ) : canNativeFileShare ? (
                    <button
                      type="button"
                      onClick={handleConfirmAutoSendNativeFile}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-950/50 transition cursor-pointer"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>{confirmCopy.selectDirectory}</span>
                    </button>
                  ) : (
                    <a
                      href={directConfirmWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={closeAutoSendConfirmModal}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/50 transition cursor-pointer text-center"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      <span>{confirmCopy.selectDirectory}</span>
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        );
      })()}
      {/* Incremental / Additional Partial Payment Modal */}
      {partialPayState && (() => {
        const inv = partialPayState.invoice;
        const total = Math.max(0, Number(inv.total) || 0);
        const prevPaid = inv.status === 'paid' ? total : Math.min(total, Math.max(0, Number(inv.amountPaid) || 0));
        const remaining = Math.max(0, Math.round((total - prevPaid) * 100) / 100);
        const entering = Math.max(0, parseFloat(partialPayState.amountInput) || 0);
        const projectedPaid = Math.min(total, Math.round((prevPaid + entering) * 100) / 100);
        const projectedDue = Math.max(0, Math.round((total - projectedPaid) * 100) / 100);

        return (
          <div className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={() => setPartialPayState(null)} />
            <motion.form
              onSubmit={handleConfirmPartialPay}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="relative z-10 w-full max-w-md bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      {user.language === 'ur' ? 'مزید جزوی رقم وصول کریں' : 'Receive Partial / Additional Payment'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      #{inv.invoiceNumber} • {inv.customerName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPartialPayState(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center">
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Invoice Total</span>
                  <span className="font-mono font-bold text-white text-xs">{formatMoney(total)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Already Paid</span>
                  <span className="font-mono font-bold text-emerald-400 text-xs">{formatMoney(prevPaid)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Remaining Due</span>
                  <span className="font-mono font-black text-amber-400 text-xs">{formatMoney(remaining)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-300">
                    {user.language === 'ur' ? `اب وصول ہونے والی رقم (${symbol}) *` : `Amount Received Now (${symbol}) *`}
                  </label>
                  <div className="flex gap-1">
                    {[
                      { label: '25%', val: Math.round(remaining * 0.25 * 100) / 100 },
                      { label: '50%', val: Math.round(remaining * 0.5 * 100) / 100 },
                      { label: 'Full Due', val: remaining },
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setPartialPayState(prev => prev ? { ...prev, amountInput: String(preset.val), error: undefined } : null)}
                        className="px-2 py-0.5 bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white rounded text-[9px] font-bold transition cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={remaining}
                  required
                  placeholder={`Max ${remaining.toFixed(2)}`}
                  value={partialPayState.amountInput}
                  onChange={(e) => setPartialPayState(prev => prev ? { ...prev, amountInput: e.target.value, error: undefined } : null)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={partialPayState.date}
                    onChange={(e) => setPartialPayState(prev => prev ? { ...prev, date: e.target.value } : null)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Method</label>
                  <select
                    value={partialPayState.method}
                    onChange={(e) => setPartialPayState(prev => prev ? { ...prev, method: e.target.value as any } : null)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="cash">💵 Cash</option>
                    <option value="bank">🏛️ Bank Transfer</option>
                    <option value="card">💳 Card</option>
                    <option value="other">🔄 Other</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-400 text-[11px]">Reference / Note (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 2nd installment via bank transfer"
                  value={partialPayState.note}
                  onChange={(e) => setPartialPayState(prev => prev ? { ...prev, note: e.target.value } : null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="flex justify-between items-center bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-[11px]">
                <span className="text-emerald-400 font-bold">New Paid: <strong className="font-mono">{formatMoney(projectedPaid)}</strong></span>
                <span className="text-amber-400 font-bold">New Due: <strong className="font-mono">{formatMoney(projectedDue)}</strong></span>
              </div>

              {partialPayState.error && (
                <p className="text-[11px] text-rose-400 font-semibold">{partialPayState.error}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPartialPayState(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold transition cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  {user.language === 'ur' ? 'رقم محفوظ کریں' : 'Record Payment'}
                </button>
              </div>
            </motion.form>
          </div>
        );
      })()}
    </div>
  );
}
