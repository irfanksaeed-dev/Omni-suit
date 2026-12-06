import React, { useState, useEffect } from 'react';
import { UserTenant, PurchaseRecord, Language } from '../types';
import { translations, currencySymbols } from '../translations';
import { getPurchases, addPurchase, deletePurchase, editPurchase, getProducts, recordPurchasePartialPayment, pushServerSync } from '../db';
import {
  buildPurchasePdfDoc,
  buildPurchasePaymentsStatementPdfDoc,
  createPdfPreviewPayload,
  getPurchasePaymentAmounts,
  PdfPreviewPayload,
  saveOrPreviewPdf,
  warmLogoCache,
} from '../utils/pdfExport';
import { getPdfLabels } from '../utils/pdfI18n';
import { lockBackgroundScroll } from '../utils/scrollLock';
import {
  Plus,
  Search,
  Trash2,
  Calendar,
  Filter,
  ShoppingCart,
  FileText,
  Eye,
  Edit3,
  Share2,
  Download,
  CheckCircle2,
  X,
  Phone,
  DollarSign,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import ConfirmModal from './ConfirmModal';
import FullScreenPdfPreview from './FullScreenPdfPreview';

interface PurchasesModuleProps {
  user: UserTenant;
  onRefreshStats: () => void;
}

export default function PurchasesModule({ user, onRefreshStats }: PurchasesModuleProps) {
  const t = translations[user.language] || translations.en;
  const symbol = currencySymbols[user.currency] || '$';
  const isUr = user.language === 'ur';

  const [purchases, setPurchases] = useState<PurchaseRecord[]>(() => getPurchases(user.id));
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'partial' | 'unpaid' | 'pending'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseRecord | null>(null);
  const [detailPurchaseId, setDetailPurchaseId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [partialPayPurchase, setPartialPayPurchase] = useState<{
    purchase: PurchaseRecord;
    amountInput: string;
    method: 'cash' | 'card' | 'bank' | 'other';
    date: string;
    note: string;
    error?: string;
  } | null>(null);

  // Full-screen PDF Preview & Share state
  const [pdfPreviewState, setPdfPreviewState] = useState<{
    payload: PdfPreviewPayload;
    pdfLanguage: Language;
    filterLabel?: string;
    title: string;
    subtitle: string;
    purchase?: PurchaseRecord;
  } | null>(null);

  // Form states for creating/editing
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [sku, setSku] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid' | 'pending'>('paid');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'bank' | 'other'>('cash');
  const [notes, setNotes] = useState('');

  const products = getProducts(user.id);

  const handleRefresh = () => {
    const list = getPurchases(user.id);
    setPurchases(list);
    onRefreshStats();
  };

  useEffect(() => {
    if (user.logoUrl) {
      void warmLogoCache(user.logoUrl);
    }
    window.addEventListener('db-update', handleRefresh);
    return () => {
      window.removeEventListener('db-update', handleRefresh);
    };
  }, [user.id, user.logoUrl]);

  useEffect(() => {
    return () => {
      if (pdfPreviewState?.payload.blobUrl) {
        try {
          URL.revokeObjectURL(pdfPreviewState.payload.blobUrl);
        } catch {}
      }
    };
  }, [pdfPreviewState]);

  const anyOverlayOpen = showAddModal || !!detailPurchaseId || !!pdfPreviewState || !!partialPayPurchase || deleteId !== null;
  useEffect(() => {
    if (!anyOverlayOpen) return;
    return lockBackgroundScroll();
  }, [anyOverlayOpen]);

  const openPartialPayModal = (pur: PurchaseRecord) => {
    setPartialPayPurchase({
      purchase: pur,
      amountInput: '',
      method: pur.paymentMethod || 'cash',
      date: new Date().toISOString().split('T')[0],
      note: '',
    });
  };

  const handleSavePartialPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialPayPurchase) return;
    const amts = getPurchasePaymentAmounts(partialPayPurchase.purchase);
    const amt = parseFloat(partialPayPurchase.amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPartialPayPurchase(prev => prev ? { ...prev, error: isUr ? 'براہ کرم 0 سے زیادہ درست رقم درج کریں۔' : 'Enter a valid amount greater than 0.' } : null);
      return;
    }
    if (amt > amts.balanceDue + 0.01) {
      setPartialPayPurchase(prev => prev ? { ...prev, error: isUr ? `رقم بقایا واجب الادا (${formatMoney(amts.balanceDue)}) سے زیادہ نہیں ہو سکتی۔` : `Cannot exceed balance due (${formatMoney(amts.balanceDue)}).` } : null);
      return;
    }
    recordPurchasePartialPayment(
      user.id,
      partialPayPurchase.purchase.id,
      amt,
      partialPayPurchase.method,
      partialPayPurchase.date,
      partialPayPurchase.note
    );
    pushServerSync().catch(() => {});
    setPartialPayPurchase(null);
    handleRefresh();
  };

  const resetForm = () => {
    setEditingPurchase(null);
    setSupplierName('');
    setSupplierPhone('');
    setItemName('');
    setSku('');
    setQuantity('');
    setUnitCost('');
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentStatus('paid');
    setAmountPaidInput('');
    setPaymentMethod('cash');
    setNotes('');
  };

  const openAddPurchaseModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const openEditPurchaseModal = (pur: PurchaseRecord) => {
    const amts = getPurchasePaymentAmounts(pur);
    setEditingPurchase(pur);
    setSupplierName(pur.supplierName || '');
    setSupplierPhone(pur.supplierPhone || '');
    setItemName(pur.itemName || '');
    setSku(pur.sku || '');
    setQuantity(String(pur.quantity || 1));
    setUnitCost(String(pur.unitCost || 0));
    setDate(pur.date || new Date().toISOString().split('T')[0]);
    setPaymentStatus(pur.paymentStatus || 'paid');
    setAmountPaidInput(pur.paymentStatus === 'partial' ? String(amts.amountPaid) : '');
    setPaymentMethod(pur.paymentMethod || 'cash');
    setNotes(pur.notes || '');
    setDetailPurchaseId(null);
    setShowAddModal(true);
  };

  const computedTotalCost = Math.max(0, (parseInt(quantity, 10) || 0) * (parseFloat(unitCost) || 0));
  const computedPaidAmount = (() => {
    if (paymentStatus === 'paid') return computedTotalCost;
    if (paymentStatus === 'partial') {
      const parsed = Math.max(0, parseFloat(amountPaidInput) || 0);
      return Math.min(computedTotalCost, parsed);
    }
    return 0;
  })();
  const computedBalanceDue = Math.max(0, computedTotalCost - computedPaidAmount);

  const handleSavePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierName.trim() || !itemName.trim() || !quantity || !unitCost) return;

    const qtyVal = Math.max(1, parseInt(quantity, 10) || 0);
    const costVal = Math.max(0, parseFloat(unitCost) || 0);
    const totalCost = qtyVal * costVal;

    let finalStatus = paymentStatus;
    let finalPaid = 0;
    if (paymentStatus === 'paid') {
      finalPaid = totalCost;
    } else if (paymentStatus === 'partial') {
      finalPaid = Math.min(totalCost, Math.max(0, parseFloat(amountPaidInput) || 0));
      if (finalPaid >= totalCost && totalCost > 0) {
        finalStatus = 'paid';
      } else if (finalPaid <= 0) {
        finalStatus = 'unpaid';
      }
    }
    const finalDue = Math.max(0, totalCost - finalPaid);

    if (editingPurchase) {
      editPurchase(user.id, {
        ...editingPurchase,
        supplierName: supplierName.trim(),
        supplierPhone: supplierPhone.trim() || undefined,
        itemName: itemName.trim(),
        sku,
        quantity: qtyVal,
        unitCost: costVal,
        totalCost,
        amountPaid: finalPaid,
        balanceDue: finalDue,
        notes: notes.trim() || undefined,
        date,
        paymentStatus: finalStatus,
        paymentMethod,
      });
    } else {
      addPurchase(user.id, {
        supplierName: supplierName.trim(),
        supplierPhone: supplierPhone.trim() || undefined,
        itemName: itemName.trim(),
        sku,
        quantity: qtyVal,
        unitCost: costVal,
        totalCost,
        amountPaid: finalPaid,
        balanceDue: finalDue,
        notes: notes.trim() || undefined,
        date,
        paymentStatus: finalStatus,
        paymentMethod,
      });
    }

    pushServerSync().catch(() => {});
    resetForm();
    setShowAddModal(false);
    handleRefresh();
  };

  const handleMarkFullyPaid = (pur: PurchaseRecord) => {
    const totalCost = Math.max(0, Number(pur.totalCost) || pur.quantity * pur.unitCost);
    editPurchase(user.id, {
      ...pur,
      paymentStatus: 'paid',
      amountPaid: totalCost,
      balanceDue: 0,
    });
    pushServerSync().catch(() => {});
    handleRefresh();
  };

  const formatMoney = (val: number) => {
    return `${symbol} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getPurchaseCode = (pur: PurchaseRecord) => {
    return `PUR-${(pur.id || '').replace(/^pur-/i, '').substring(0, 6).toUpperCase()}`;
  };

  const openSinglePurchasePdf = (pur: PurchaseRecord) => {
    try {
      const doc = buildPurchasePdfDoc({
        purchase: pur,
        tenant: user,
        showLogo: true,
        language: user.language,
      });
      const code = getPurchaseCode(pur);
      const payload = createPdfPreviewPayload(doc, `Purchase_${code}.pdf`);
      setPdfPreviewState((prev) => {
        if (prev?.payload.blobUrl) {
          try {
            URL.revokeObjectURL(prev.payload.blobUrl);
          } catch {}
        }
        return {
          payload,
          pdfLanguage: user.language,
          title: `${getPdfLabels(user.language).purchaseDetailsTitle} #${code}`,
          subtitle: `${pur.supplierName} • ${pur.itemName}`,
          purchase: pur,
        };
      });
    } catch (err) {
      console.error('Failed to open Purchase PDF preview:', err);
    }
  };

  const downloadSinglePurchasePdf = (pur: PurchaseRecord, langOverride?: Language) => {
    try {
      const doc = buildPurchasePdfDoc({
        purchase: pur,
        tenant: user,
        showLogo: true,
        language: langOverride || user.language,
      });
      const code = getPurchaseCode(pur);
      saveOrPreviewPdf(doc, `Purchase_${code}.pdf`);
    } catch (err) {
      console.error('Failed to download Purchase PDF:', err);
    }
  };

  const filteredPurchases = purchases.filter((pur) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      pur.supplierName.toLowerCase().includes(q) ||
      (pur.supplierPhone && pur.supplierPhone.toLowerCase().includes(q)) ||
      pur.itemName.toLowerCase().includes(q) ||
      (pur.sku && pur.sku.toLowerCase().includes(q)) ||
      pur.id.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || pur.paymentStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const openSummaryPurchasesPdf = () => {
    try {
      const targetList = filteredPurchases.length > 0 ? filteredPurchases : purchases;
      const filterName =
        statusFilter === 'all'
          ? 'All Purchases'
          : statusFilter === 'partial'
          ? 'Partial Paid'
          : statusFilter.toUpperCase();
      const doc = buildPurchasePaymentsStatementPdfDoc({
        purchases: targetList,
        tenant: user,
        filterLabel: filterName,
        showLogo: true,
        language: user.language,
      });
      const payload = createPdfPreviewPayload(doc, `Purchase_Payments_Statement_${new Date().toISOString().split('T')[0]}.pdf`);
      setPdfPreviewState((prev) => {
        if (prev?.payload.blobUrl) {
          try {
            URL.revokeObjectURL(prev.payload.blobUrl);
          } catch {}
        }
        return {
          payload,
          pdfLanguage: user.language,
          filterLabel: filterName,
          title: `${getPdfLabels(user.language).purchaseStatementTitle} PDF`,
          subtitle: `${targetList.length} Record(s) • ${filterName}`,
        };
      });
    } catch (err) {
      console.error('Failed to open Purchases summary PDF:', err);
    }
  };

  const switchPurchasePdfLanguage = (nextLang: Language) => {
    if (!pdfPreviewState) return;
    try {
      if (pdfPreviewState.purchase) {
        const pur = pdfPreviewState.purchase;
        const code = getPurchaseCode(pur);
        const doc = buildPurchasePdfDoc({
          purchase: pur,
          tenant: user,
          showLogo: true,
          language: nextLang,
        });
        const nextPayload = createPdfPreviewPayload(doc, pdfPreviewState.payload.filename);
        setPdfPreviewState((prev) => {
          if (!prev) return null;
          if (prev.payload.blobUrl) {
            try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
          }
          return {
            ...prev,
            payload: nextPayload,
            pdfLanguage: nextLang,
            title: `${getPdfLabels(nextLang).purchaseDetailsTitle} #${code}`,
          };
        });
      } else {
        const targetList = filteredPurchases.length > 0 ? filteredPurchases : purchases;
        const doc = buildPurchasePaymentsStatementPdfDoc({
          purchases: targetList,
          tenant: user,
          filterLabel: pdfPreviewState.filterLabel,
          showLogo: true,
          language: nextLang,
        });
        const nextPayload = createPdfPreviewPayload(doc, pdfPreviewState.payload.filename);
        setPdfPreviewState((prev) => {
          if (!prev) return null;
          if (prev.payload.blobUrl) {
            try { URL.revokeObjectURL(prev.payload.blobUrl); } catch {}
          }
          return {
            ...prev,
            payload: nextPayload,
            pdfLanguage: nextLang,
            title: `${getPdfLabels(nextLang).purchaseStatementTitle} PDF`,
          };
        });
      }
    } catch (err) {
      console.error('Failed to switch Purchase PDF language:', err);
    }
  };

  const closePdfPreview = () => {
    setPdfPreviewState((prev) => {
      if (prev?.payload.blobUrl) {
        try {
          URL.revokeObjectURL(prev.payload.blobUrl);
        } catch {}
      }
      return null;
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30';
      case 'partial':
        return 'bg-sky-950/50 text-sky-300 border border-sky-500/40';
      case 'unpaid':
        return 'bg-rose-950/40 text-rose-400 border border-rose-500/30';
      default:
        return 'bg-amber-950/40 text-amber-400 border border-amber-500/30';
    }
  };

  const getStatusLabel = (status: string) => {
    if (status === 'partial') return 'Partial Paid';
    if (status === 'paid') return 'Paid';
    if (status === 'unpaid') return 'Unpaid';
    return 'Pending';
  };

  const isRtl = user.language === 'ar' || user.language === 'ur';

  const summaryStats = purchases.reduce(
    (acc, pur) => {
      const amts = getPurchasePaymentAmounts(pur);
      acc.totalCost += amts.totalCost;
      acc.totalPaid += amts.amountPaid;
      acc.totalDue += amts.balanceDue;
      if (pur.paymentStatus === 'partial') acc.partialCount += 1;
      return acc;
    },
    { totalCost: 0, totalPaid: 0, totalDue: 0, partialCount: 0 }
  );

  const detailPurchase = detailPurchaseId ? purchases.find((p) => p.id === detailPurchaseId) || null : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-indigo-400" />
            {t.purchases || 'Purchase Records'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {user.language === 'ur'
              ? 'سپلائرز سے مال کی خریداری، جزوی ادائیگی (Partial Paid) اور PDF ریکارڈ / شیئر مینج کریں۔'
              : user.language === 'ar'
              ? 'تسجيل مشتريات المخزون من الموردين وتتبع الدفع الجزئي ومشاركة تقارير PDF.'
              : user.language === 'bn'
              ? 'সরবরাহকারীদের থেকে ক্রয়, আংশিক পরিশোধ এবং PDF রিপোর্ট দেখুন ও শেয়ার করুন।'
              : user.language === 'hi'
              ? 'आपूर्तिकर्ताओं से खरीद, आंशिक भुगतान और PDF विवरण देखें व शेयर करें।'
              : 'Record supplier inventory purchases, track partial payments, and view or share PDF vouchers.'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {purchases.length > 0 && (
            <button
              type="button"
              onClick={openSummaryPurchasesPdf}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 hover:text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition cursor-pointer shadow"
              title={isUr ? 'پرچیز پیمنٹس اسٹیٹمنٹ PDF میں دیکھیں یا شیئر کریں' : 'View or Share Purchase Payments Statement PDF'}
            >
              <FileText className="w-4 h-4 text-indigo-400" />
              <span>{isUr ? 'پیمنٹس اسٹیٹمنٹ PDF' : 'Payments Statement PDF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddPurchaseModal}
            className="flex items-center gap-1.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer shadow-lg"
          >
            <Plus className="w-4 h-4" />
            {user.language === 'ur'
              ? 'سپلائر خریداری درج کریں'
              : user.language === 'ar'
              ? 'إضافة مشتريات مورد'
              : user.language === 'bn'
              ? 'নতুন ক্রয় যোগ করুন'
              : user.language === 'hi'
              ? 'सप्लायर खरीद जोड़ें'
              : 'Add Supplier Purchase'}
          </button>
        </div>
      </div>

      {/* Purchase Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {isUr ? 'کل خریداری (Total)' : 'Total Purchases'}
          </span>
          <span className="text-lg font-black text-white font-mono mt-1 block">{formatMoney(summaryStats.totalCost)}</span>
        </div>
        <div className="bg-slate-900/50 border border-emerald-500/20 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
            {isUr ? 'کل ادا شدہ رقم (Paid)' : 'Amount Paid'}
          </span>
          <span className="text-lg font-black text-emerald-300 font-mono mt-1 block">{formatMoney(summaryStats.totalPaid)}</span>
        </div>
        <div className="bg-slate-900/50 border border-rose-500/20 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block">
            {isUr ? 'بقایا واجب الادا (Due)' : 'Payable Balance Due'}
          </span>
          <span className="text-lg font-black text-rose-300 font-mono mt-1 block">{formatMoney(summaryStats.totalDue)}</span>
        </div>
        <div className="bg-slate-900/50 border border-sky-500/25 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 block">
            {isUr ? 'جزوی ادا شدہ (Partial)' : 'Partial Paid Orders'}
          </span>
          <span className="text-lg font-black text-sky-300 font-mono mt-1 block">
            {summaryStats.partialCount} / {purchases.length}
          </span>
        </div>
      </div>

      {/* Filters Area */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-8 relative">
          <Search className={`absolute top-3 w-4 h-4 text-slate-400 ${isRtl ? 'left-3' : 'right-3'}`} />
          <input
            type="text"
            placeholder="Search by supplier, phone, item description, sku code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white outline-none focus:border-indigo-500 transition"
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-indigo-500 transition cursor-pointer"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Settled / Paid</option>
            <option value="partial">Partial Paid (جزوی ادائیگی)</option>
            <option value="unpaid">Unpaid / Due</option>
            <option value="pending">Pending Settlement</option>
          </select>
        </div>
      </div>

      {/* Purchases Grid Display */}
      <div className="bg-slate-900/20 border border-slate-850 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-350">
            <thead className="bg-slate-950/40 text-slate-400 font-bold uppercase text-[10px] tracking-wider border-b border-slate-850">
              <tr>
                <th className="px-5 py-4">Transaction / Date</th>
                <th className="px-5 py-4">Supplier Profile</th>
                <th className="px-5 py-4">Merchandise Item / SKU</th>
                <th className="px-5 py-4">Qty & Cost</th>
                <th className="px-5 py-4">Total / Paid / Due</th>
                <th className="px-5 py-4">Status & Method</th>
                <th className="px-5 py-4 text-right">Actions & PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 italic text-slate-500 text-xs">
                    No purchase history registered. Click "Add Supplier Purchase" to enter logs.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((pur) => {
                  const amts = getPurchasePaymentAmounts(pur);
                  return (
                    <tr
                      key={pur.id}
                      onClick={() => setDetailPurchaseId(pur.id)}
                      className="hover:bg-slate-800/30 transition cursor-pointer"
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-mono text-indigo-400 block text-[10px] uppercase tracking-wide font-extrabold">
                          #{getPurchaseCode(pur)}
                        </span>
                        <span className="text-slate-350 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" /> {pur.date}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-extrabold text-white block truncate max-w-[160px]">{pur.supplierName}</span>
                        {pur.supplierPhone && (
                          <span className="text-[10px] text-emerald-400 font-mono block mt-0.5">{pur.supplierPhone}</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-bold text-slate-200 block truncate max-w-[160px]">{pur.itemName}</span>
                        {pur.sku ? (
                          <span className="text-[10px] text-indigo-400 font-mono tracking-tight block">SKU: {pur.sku}</span>
                        ) : (
                          <span className="text-[9px] text-slate-600 block italic">No Catalog Link</span>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono">
                        <span className="text-slate-300 font-bold block">{pur.quantity} Pcs</span>
                        <span className="text-[10px] text-slate-500 font-medium">x {formatMoney(pur.unitCost)} Unit</span>
                      </td>
                      <td className="px-5 py-4 font-mono shrink-0">
                        <span className="font-black text-white block">{formatMoney(amts.totalCost)}</span>
                        {(pur.paymentStatus === 'partial' || amts.balanceDue > 0) && (
                          <div className="text-[10px] space-y-0.5 mt-0.5">
                            <span className="text-emerald-400 block">Paid: {formatMoney(amts.amountPaid)}</span>
                            <span className="text-rose-400 font-bold block">Due: {formatMoney(amts.balanceDue)}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap space-y-1">
                        <span className={`px-2.5 py-0.5 rounded text-[9px] uppercase font-bold inline-block text-center ${getStatusColor(pur.paymentStatus)}`}>
                          {getStatusLabel(pur.paymentStatus)}
                        </span>
                        <span className="text-[9px] text-slate-400 capitalize block font-mono text-center max-w-[82px] bg-slate-950 py-0.5 rounded border border-slate-900">
                          {pur.paymentMethod}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {amts.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => openPartialPayModal(pur)}
                              className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                              title="Record Partial / Additional Payment"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>+ Pay</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openSinglePurchasePdf(pur)}
                            className="px-2.5 py-1.5 bg-indigo-950/70 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-300 hover:text-white rounded-lg text-[10px] font-bold uppercase transition flex items-center gap-1 cursor-pointer"
                            title="View & Share Purchase Detail PDF"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDetailPurchaseId(pur.id)}
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
                            title="View Full Purchase Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditPurchaseModal(pur)}
                            className="p-1.5 bg-slate-900 hover:bg-amber-950/70 border border-slate-800 hover:border-amber-500/40 text-amber-300 rounded-lg transition cursor-pointer"
                            title="Edit Purchase / Update Partial Payment"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteId(pur.id)}
                            className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4 inline-block" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase Detail Modal (with View PDF / Download PDF / Share PDF / Update Payment) */}
      {detailPurchase && (() => {
        const amts = getPurchasePaymentAmounts(detailPurchase);
        const code = getPurchaseCode(detailPurchase);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 animate-fade-in">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setDetailPurchaseId(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 border border-indigo-500/35 rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 relative z-10 text-xs text-slate-300 space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div>
                  <span className="text-[10px] font-mono font-bold text-indigo-400 uppercase tracking-wider">
                    Purchase Voucher #{code}
                  </span>
                  <h3 className="text-base font-black text-white mt-0.5">{detailPurchase.itemName}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Supplier: <strong className="text-slate-200">{detailPurchase.supplierName}</strong> • Date: {detailPurchase.date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailPurchaseId(null)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Quantity & Unit Cost</span>
                  <span className="text-sm font-black text-white font-mono">
                    {detailPurchase.quantity} × {formatMoney(detailPurchase.unitCost)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Payment Status</span>
                  <span className={`px-2.5 py-0.5 rounded text-[10px] uppercase font-bold inline-block mt-0.5 ${getStatusColor(detailPurchase.paymentStatus)}`}>
                    {getStatusLabel(detailPurchase.paymentStatus)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">SKU / Catalog</span>
                  <span className="text-indigo-300 font-mono">{detailPurchase.sku || 'No SKU'}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Method</span>
                  <span className="text-slate-200 uppercase font-mono">{detailPurchase.paymentMethod}</span>
                </div>
                {detailPurchase.supplierPhone && (
                  <div className="col-span-2 pt-1 border-t border-slate-800/80 flex items-center gap-1.5 text-emerald-400 font-mono">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{detailPurchase.supplierPhone}</span>
                  </div>
                )}
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-2 font-mono">
                <div className="flex justify-between text-slate-300">
                  <span>Total Purchase Cost</span>
                  <strong className="text-white text-sm">{formatMoney(amts.totalCost)}</strong>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Amount Paid</span>
                  <strong>{formatMoney(amts.amountPaid)}</strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-800 text-sm">
                  <span className={amts.balanceDue > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                    Balance Due
                  </span>
                  <strong className={amts.balanceDue > 0 ? 'text-rose-400 font-black' : 'text-emerald-400 font-black'}>
                    {formatMoney(amts.balanceDue)}
                  </strong>
                </div>
              </div>

              {detailPurchase.notes && (
                <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Notes</span>
                  {detailPurchase.notes}
                </div>
              )}

              {detailPurchase.paymentStatus !== 'paid' && amts.balanceDue > 0.005 && detailPurchase.paymentHistory && detailPurchase.paymentHistory.length > 0 && (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Payment Installments ({detailPurchase.paymentHistory.length})
                  </span>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {detailPurchase.paymentHistory.map((inst) => (
                      <div key={inst.id} className="flex justify-between items-center bg-slate-900/70 border border-slate-850 rounded-lg px-2.5 py-1.5 text-[11px]">
                        <span className="text-slate-300">
                          {inst.date} • <span className="uppercase font-bold text-indigo-400">{inst.method}</span>
                          {inst.note ? ` — ${inst.note}` : ''}
                        </span>
                        <span className="font-mono font-bold text-emerald-400">+{formatMoney(inst.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PDF & Settlement Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => openSinglePurchasePdf(detailPurchase)}
                  className="flex-1 min-w-[140px] py-2.5 px-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isUr ? 'PDF دیکھیں اور شیئر کریں' : 'View & Share PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadSinglePurchasePdf(detailPurchase)}
                  className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-white/10"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>Download</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditPurchaseModal(detailPurchase)}
                  className="py-2.5 px-3 bg-amber-950/70 hover:bg-amber-900 text-amber-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-amber-500/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {amts.balanceDue > 0 && (
                  <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openPartialPayModal(detailPurchase)}
                      className="py-2.5 px-3 bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>{isUr ? 'مزید جزوی ادائیگی کریں' : '+ Pay Partial'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkFullyPaid(detailPurchase)}
                      className="py-2.5 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>✓ Mark Full Paid ({formatMoney(amts.balanceDue)})</span>
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        );
      })()}

      {/* Add / Edit Supplier Purchase Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 animate-fade-in">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowAddModal(false)} />

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full p-6 relative overflow-hidden text-xs text-slate-300 flex flex-col max-h-[92vh]"
          >
            <div className="flex items-center justify-between mb-3 shrink-0">
              <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                <ShoppingCart className="w-5 h-5 text-indigo-400" />
                {editingPurchase ? 'Edit Supplier Purchase & Payment' : 'Add Supplier Purchase Log'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-400 mb-4 shrink-0">
              Track warehouse merchandise acquisitions and partial payments. Selecting a product SKU automatically updates Live Inventory stock.
            </p>

            <form onSubmit={handleSavePurchase} className="space-y-4 overflow-y-auto pr-1 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Supplier Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Wholesale Supply Co."
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white"
                  />
                </div>

                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Supplier Phone (For WhatsApp PDF)</label>
                  <input
                    type="text"
                    placeholder="+92 300 1234567"
                    value={supplierPhone}
                    onChange={(e) => setSupplierPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Item Name / Desc *</label>
                  <input
                    type="text"
                    required
                    placeholder="Premium Aluminum Chairs"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white"
                  />
                </div>

                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Product Link (by Product SKU)</label>
                  <select
                    value={sku}
                    onChange={(e) => {
                      setSku(e.target.value);
                      const selectedProd = products.find((p) => p.sku === e.target.value);
                      if (selectedProd) {
                        setItemName(selectedProd.name);
                        setUnitCost(selectedProd.cost.toString());
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-white transition cursor-pointer"
                  >
                    <option value="">-- Choose Catalog SKU to Sync Inventory --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.sku}>
                        {p.name} (SKU: {p.sku})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Acquisition Qty *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="100"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono text-sm"
                  />
                </div>

                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Unit Cost ({symbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="25.50"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white font-mono text-sm"
                  />
                </div>

                <div className="space-y-0.5">
                  <label className="font-bold text-slate-450 block mb-0.5">Purchase Date *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-white"
                  />
                </div>
              </div>

              {quantity && unitCost && (
                <div className="bg-indigo-950/30 border border-indigo-900/50 p-3 rounded-xl flex justify-between items-center text-[11px] text-indigo-300 font-mono">
                  <span>Aggregate Total Supplier Cost:</span>
                  <span className="font-black text-sm text-indigo-400">{formatMoney(computedTotalCost)}</span>
                </div>
              )}

              <div className="space-y-2">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">Payment Settlement</span>
                <div className="grid grid-cols-4 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800/85">
                  {(['paid', 'partial', 'unpaid', 'pending'] as const).map((stat) => (
                    <button
                      key={stat}
                      type="button"
                      onClick={() => {
                        setPaymentStatus(stat);
                        if (stat === 'partial' && !amountPaidInput && computedTotalCost > 0) {
                          setAmountPaidInput(String(Math.round(computedTotalCost * 50) / 100));
                        }
                      }}
                      className={`py-1.5 rounded text-[9.5px] uppercase font-bold cursor-pointer transition text-center ${
                        paymentStatus === stat
                          ? stat === 'paid'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-700/60'
                            : stat === 'partial'
                            ? 'bg-sky-950 text-sky-300 border border-sky-500/60'
                            : stat === 'unpaid'
                            ? 'bg-rose-950 text-rose-400 border border-rose-700/60'
                            : 'bg-amber-950 text-amber-400 border border-amber-700/60'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {stat === 'partial' ? 'Partial Paid' : stat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Partial Payment Input Box */}
              {paymentStatus === 'partial' && (
                <div className="bg-sky-950/25 border border-sky-500/35 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Amount Paid Now ({symbol}) *</span>
                    </label>
                    <span className="text-[10px] font-mono text-slate-400">
                      Max: {formatMoney(computedTotalCost)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={computedTotalCost > 0 ? computedTotalCost : undefined}
                    required
                    placeholder="Enter partial paid amount..."
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    className="w-full bg-slate-950 border border-sky-500/40 focus:border-sky-400 rounded-xl px-3 py-2 text-white font-mono text-sm outline-none"
                  />
                  <div className="flex justify-between items-center text-[11px] font-mono pt-1 border-t border-sky-900/40">
                    <span className="text-emerald-400">Paid: {formatMoney(computedPaidAmount)}</span>
                    <span className="text-rose-400 font-bold">Remaining Due: {formatMoney(computedBalanceDue)}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide mb-0.5">Settlement Method</span>
                  <div className="grid grid-cols-4 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800/85">
                    {(['cash', 'card', 'bank', 'other'] as const).map((meth) => (
                      <button
                        key={meth}
                        type="button"
                        onClick={() => setPaymentMethod(meth)}
                        className={`py-1.5 rounded text-[9px] uppercase font-bold cursor-pointer transition text-center ${
                          paymentMethod === meth
                            ? 'bg-indigo-950 text-indigo-400 border border-indigo-700/60'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {meth}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide mb-0.5">Notes / Remarks</span>
                  <input
                    type="text"
                    placeholder="Bill ref or delivery notes..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              {/* Action Handlers */}
              <div className="flex gap-2.5 justify-end pt-4 border-t border-slate-800/50">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 bg-slate-850 hover:bg-slate-800 rounded-xl text-slate-350 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white rounded-xl font-bold hover:shadow-lg transition cursor-pointer"
                >
                  {editingPurchase ? 'Save Purchase Updates' : 'Log Purchase & Sync Stock'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Full-Screen Purchase PDF Preview & Share */}
      {pdfPreviewState && (() => {
        const previewPur = pdfPreviewState.purchase;
        const previewAmts = previewPur ? getPurchasePaymentAmounts(previewPur) : null;
        return (
          <FullScreenPdfPreview
            pdfPayload={pdfPreviewState.payload}
            title={pdfPreviewState.title}
            subtitle={pdfPreviewState.subtitle}
            language={user.language}
            pdfLanguage={pdfPreviewState.pdfLanguage}
            onChangePdfLanguage={switchPurchasePdfLanguage}
            onBack={closePdfPreview}
            onDownload={
              previewPur
                ? () => downloadSinglePurchasePdf(previewPur, pdfPreviewState.pdfLanguage)
                : () => {
                    const targetList = filteredPurchases.length > 0 ? filteredPurchases : purchases;
                    const doc = buildPurchasePaymentsStatementPdfDoc({
                      purchases: targetList,
                      tenant: user,
                      filterLabel: pdfPreviewState.filterLabel,
                      showLogo: true,
                      language: pdfPreviewState.pdfLanguage,
                    });
                    saveOrPreviewPdf(doc, pdfPreviewState.payload.filename);
                  }
            }
            shareContext={
              previewPur && previewAmts
                ? {
                    documentType: 'purchase',
                    invoiceNumber: getPurchaseCode(previewPur),
                    customerName: previewPur.supplierName,
                    customerPhone: previewPur.supplierPhone || '',
                    companyName: user.companyName,
                    currency: user.currency,
                    totalFormatted: formatMoney(previewAmts.totalCost),
                    paidFormatted: formatMoney(previewAmts.amountPaid),
                    balanceFormatted: formatMoney(previewAmts.balanceDue),
                    isNormalInvoice: previewAmts.balanceDue <= 0,
                  }
                : {
                    documentType: 'purchase',
                    invoiceNumber: pdfPreviewState.title,
                    customerName: user.companyName,
                    companyName: user.companyName,
                    currency: user.currency,
                    totalFormatted: formatMoney(summaryStats.totalCost),
                    paidFormatted: formatMoney(summaryStats.totalPaid),
                    balanceFormatted: formatMoney(summaryStats.totalDue),
                    isNormalInvoice: summaryStats.totalDue <= 0,
                  }
            }
          />
        );
      })()}

      {/* Delete Confirmation Portal */}
      <ConfirmModal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) {
            deletePurchase(user.id, deleteId);
            setDetailPurchaseId((prev) => (prev === deleteId ? null : prev));
            setDeleteId(null);
            pushServerSync().catch(() => {});
            handleRefresh();
          }
        }}
        message="Are you sure you want to delete this purchase record? Note that this will also roll back the quantity additions from the Product warehouse inventory stock tracking automatically. This action is permanent."
        language={user.language}
      />
      {/* Incremental / Additional Partial Purchase Payment Modal */}
      {partialPayPurchase && (() => {
        const pur = partialPayPurchase.purchase;
        const amts = getPurchasePaymentAmounts(pur);
        const entering = Math.max(0, parseFloat(partialPayPurchase.amountInput) || 0);
        const projectedPaid = Math.min(amts.totalCost, Math.round((amts.amountPaid + entering) * 100) / 100);
        const projectedDue = Math.max(0, Math.round((amts.totalCost - projectedPaid) * 100) / 100);

        return (
          <div className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={() => setPartialPayPurchase(null)} />
            <motion.form
              onSubmit={handleSavePartialPay}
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
                      {isUr ? 'خریداری کی مزید جزوی ادائیگی کریں' : 'Record Partial / Additional Payment'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      #{getPurchaseCode(pur)} • {pur.supplierName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPartialPayPurchase(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center">
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Total Cost</span>
                  <span className="font-mono font-bold text-white text-xs">{formatMoney(amts.totalCost)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Already Paid</span>
                  <span className="font-mono font-bold text-emerald-400 text-xs">{formatMoney(amts.amountPaid)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Remaining Due</span>
                  <span className="font-mono font-black text-rose-400 text-xs">{formatMoney(amts.balanceDue)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-300">
                    {isUr ? `اب ادا کی جانے والی رقم (${symbol}) *` : `Amount Paying Now (${symbol}) *`}
                  </label>
                  <div className="flex gap-1">
                    {[
                      { label: '25%', val: Math.round(amts.balanceDue * 0.25 * 100) / 100 },
                      { label: '50%', val: Math.round(amts.balanceDue * 0.5 * 100) / 100 },
                      { label: 'Full Due', val: Math.round(amts.balanceDue * 100) / 100 },
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setPartialPayPurchase(prev => prev ? { ...prev, amountInput: String(preset.val), error: undefined } : null)}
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
                  max={amts.balanceDue}
                  required
                  placeholder={`Max ${amts.balanceDue.toFixed(2)}`}
                  value={partialPayPurchase.amountInput}
                  onChange={(e) => setPartialPayPurchase(prev => prev ? { ...prev, amountInput: e.target.value, error: undefined } : null)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={partialPayPurchase.date}
                    onChange={(e) => setPartialPayPurchase(prev => prev ? { ...prev, date: e.target.value } : null)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Method</label>
                  <select
                    value={partialPayPurchase.method}
                    onChange={(e) => setPartialPayPurchase(prev => prev ? { ...prev, method: e.target.value as any } : null)}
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
                <label className="font-bold text-slate-400 text-[11px]">Note (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 2nd supplier installment"
                  value={partialPayPurchase.note}
                  onChange={(e) => setPartialPayPurchase(prev => prev ? { ...prev, note: e.target.value } : null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="flex justify-between items-center bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-[11px]">
                <span className="text-emerald-400 font-bold">New Paid: <strong className="font-mono">{formatMoney(projectedPaid)}</strong></span>
                <span className="text-rose-400 font-bold">New Due: <strong className="font-mono">{formatMoney(projectedDue)}</strong></span>
              </div>

              {partialPayPurchase.error && (
                <p className="text-[11px] text-rose-400 font-semibold">{partialPayPurchase.error}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPartialPayPurchase(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold transition cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  {isUr ? 'ادائیگی محفوظ کریں' : 'Save Payment'}
                </button>
              </div>
            </motion.form>
          </div>
        );
      })()}
    </div>
  );
}
