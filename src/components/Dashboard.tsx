import React, { useState, useEffect } from 'react';
import { UserTenant, DashboardStats, Language, Invoice } from '../types';
import { translations, currencySymbols } from '../translations';
import { 
  TrendingUp, TrendingDown, DollarSign, Users, AlertTriangle, FileText, PlusCircle, 
  ShoppingBag, Share2, Copy, Check, ExternalLink, ShieldCheck, RefreshCw,
  X, Search, Calendar, Briefcase, Award, Eye, Clock, Wallet
} from 'lucide-react';
import { 
  getDashboardStats, getSales, getInvoices, getProducts, resetTenantDataAsync,
  getExpenses, getCustomers, getPurchases, getCustomerReturns, isLegacySeedInvoice,
  recordInvoicePartialPayment, pushServerSync
} from '../db';
import { motion } from 'motion/react';
import ConfirmModal from './ConfirmModal';
import FullScreenPdfPreview from './FullScreenPdfPreview';
import { getTenantAccessTimeSummary } from '../utils/accessTime';
import {
  buildDashboardProfitLossPdfDoc,
  createPdfPreviewPayload,
  PdfPreviewPayload,
  saveOrPreviewPdf,
  warmLogoCache,
} from '../utils/pdfExport';
import { getPdfLabels } from '../utils/pdfI18n';

interface DashboardProps {
  user: UserTenant;
  stats: DashboardStats;
  onNavigate: (module: string) => void;
  onRefreshStats?: () => void;
  language?: Language;
  onOpenProfitLossAdvisor?: () => void;
  isPlAdvisorDisabled?: boolean;
}

export default function Dashboard({
  user,
  stats,
  onNavigate,
  onRefreshStats,
  language,
  onOpenProfitLossAdvisor,
  isPlAdvisorDisabled = false,
}: DashboardProps) {
  const activeLang: Language = language || user.language || 'en';
  const t = translations[activeLang] || translations.en;
  const symbol = currencySymbols[user.currency];
  
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetBanner, setResetBanner] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const accessSummary = getTenantAccessTimeSummary(user, nowMs, activeLang);
  
  // Interactive KPI and row detailed selection state
  const [detailModal, setDetailModal] = useState<{
    type: 'sale' | 'invoice' | 'product' | 'kpi_sales' | 'kpi_expenses' | 'kpi_profit' | 'kpi_customers' | 'kpi_receivables' | 'best_seller';
    data: any;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [, setLocalRefreshTick] = useState(0);
  const [quickPayState, setQuickPayState] = useState<{
    invoice: Invoice;
    amountInput: string;
    method: 'cash' | 'bank' | 'card' | 'other';
    date: string;
    note: string;
    error?: string;
  } | null>(null);
  const [dashboardPdfState, setDashboardPdfState] = useState<{
    payload: PdfPreviewPayload;
    pdfLanguage: Language;
    title: string;
    subtitle: string;
    totalSalesFormatted: string;
    totalExpensesFormatted: string;
    netProfitFormatted: string;
  } | null>(null);

  useEffect(() => {
    if (user.logoUrl) {
      void warmLogoCache(user.logoUrl);
    }
  }, [user.logoUrl]);

  useEffect(() => {
    return () => {
      if (dashboardPdfState?.payload.blobUrl) {
        try {
          URL.revokeObjectURL(dashboardPdfState.payload.blobUrl);
        } catch {}
      }
    };
  }, [dashboardPdfState]);

  const buildFreshDashboardPdfDoc = (langOverride?: Language) => {
    const latestStats = getDashboardStats(user.id);
    const latestSales = getSales(user.id);
    const latestInvoices = getInvoices(user.id);
    const latestExpenses = getExpenses(user.id);
    const latestPurchases = getPurchases(user.id);
    const latestProducts = getProducts(user.id);
    const latestCustomers = getCustomers(user.id);
    const latestReturns = getCustomerReturns(user.id);
    const resolvedLang = langOverride || activeLang;

    const doc = buildDashboardProfitLossPdfDoc({
      tenant: user,
      stats: latestStats,
      sales: latestSales,
      invoices: latestInvoices,
      expenses: latestExpenses,
      purchases: latestPurchases,
      products: latestProducts,
      customers: latestCustomers,
      customerReturns: latestReturns,
      showLogo: true,
      language: resolvedLang,
    });

    return { doc, latestStats };
  };

  const openDashboardProfitLossPdf = () => {
    try {
      const { doc, latestStats } = buildFreshDashboardPdfDoc(activeLang);
      const dateTag = new Date().toISOString().split('T')[0];
      const payload = createPdfPreviewPayload(doc, `Dashboard_Profit_Loss_${dateTag}.pdf`);
      const netProfit = Number(latestStats.profit) || 0;
      const profitSign = netProfit < -0.01 ? '-' : netProfit > 0.01 ? '+' : '';
      const profitLabel = netProfit < -0.01 ? 'Loss' : netProfit > 0.01 ? 'Profit' : 'Break-Even';

      setDashboardPdfState((prev) => {
        if (prev?.payload.blobUrl) {
          try {
            URL.revokeObjectURL(prev.payload.blobUrl);
          } catch {}
        }
        return {
          payload,
          pdfLanguage: activeLang,
          title: `${getPdfLabels(activeLang).pnlTitle} PDF`,
          subtitle: `${user.companyName} • Net ${profitLabel}: ${profitSign}${formatMoney(Math.abs(netProfit))}`,
          totalSalesFormatted: formatMoney(Number(latestStats.totalSales) || 0),
          totalExpensesFormatted: formatMoney(Number(latestStats.totalExpenses) || 0),
          netProfitFormatted: `${profitSign}${formatMoney(Math.abs(netProfit))}`,
        };
      });
    } catch (err) {
      console.error('Failed to generate Dashboard Profit & Loss PDF:', err);
    }
  };

  const switchDashboardPdfLanguage = (nextLang: Language) => {
    if (!dashboardPdfState) return;
    try {
      const { doc } = buildFreshDashboardPdfDoc(nextLang);
      const nextPayload = createPdfPreviewPayload(doc, dashboardPdfState.payload.filename);
      setDashboardPdfState((prev) => {
        if (!prev) return null;
        if (prev.payload.blobUrl) {
          try {
            URL.revokeObjectURL(prev.payload.blobUrl);
          } catch {}
        }
        return {
          ...prev,
          payload: nextPayload,
          pdfLanguage: nextLang,
          title: `${getPdfLabels(nextLang).pnlTitle} PDF`,
        };
      });
    } catch (err) {
      console.error('Failed to switch Dashboard PDF language:', err);
    }
  };

  const closeDashboardProfitLossPdf = () => {
    setDashboardPdfState((prev) => {
      if (prev?.payload.blobUrl) {
        try {
          URL.revokeObjectURL(prev.payload.blobUrl);
        } catch {}
      }
      return null;
    });
  };

  const openDetailModal = (type: 'sale' | 'invoice' | 'product' | 'kpi_sales' | 'kpi_expenses' | 'kpi_profit' | 'kpi_customers' | 'kpi_receivables' | 'best_seller', data: any) => {
    setSearchQuery('');
    setDetailModal({ type, data });
  };

  const openQuickPay = (inv: Invoice) => {
    const preferredMethod =
      inv.paymentMethod === 'cash' || inv.paymentMethod === 'bank' || inv.paymentMethod === 'card' || inv.paymentMethod === 'other'
        ? inv.paymentMethod
        : 'cash';
    setQuickPayState({
      invoice: inv,
      amountInput: '',
      method: preferredMethod,
      date: new Date().toISOString().split('T')[0],
      note: '',
    });
  };

  const handleQuickPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPayState) return;
    const inv = quickPayState.invoice;
    const total = Math.max(0, Number(inv.total) || 0);
    const prevPaid = inv.status === 'paid' ? total : Math.min(total, Math.max(0, Number(inv.amountPaid) || 0));
    const remaining = Math.max(0, Math.round((total - prevPaid) * 100) / 100);
    const amt = parseFloat(quickPayState.amountInput);

    if (!Number.isFinite(amt) || amt <= 0) {
      setQuickPayState(prev => prev ? { ...prev, error: activeLang === 'ur' ? 'براہ کرم 0 سے زیادہ درست رقم درج کریں۔' : 'Enter a valid amount greater than 0.' } : null);
      return;
    }
    if (amt > remaining + 0.01) {
      setQuickPayState(prev => prev ? { ...prev, error: activeLang === 'ur' ? `رقم بقایا واجبات (${formatMoney(remaining)}) سے زیادہ نہیں ہو سکتی۔` : `Cannot exceed remaining balance (${formatMoney(remaining)}).` } : null);
      return;
    }

    const updated = recordInvoicePartialPayment(
      user.id,
      inv.id,
      amt,
      quickPayState.method,
      quickPayState.date,
      quickPayState.note
    );
    if (updated) {
      pushServerSync().catch(() => {});
      if (detailModal?.type === 'invoice' && detailModal.data?.id === updated.id) {
        setDetailModal({ type: 'invoice', data: updated });
      }
      setLocalRefreshTick(prev => prev + 1);
      onRefreshStats?.();
    }
    setQuickPayState(null);
  };

  const handleResetConfirm = async () => {
    await resetTenantDataAsync(user.id);
    setShowResetModal(false);
    setDetailModal(null);
    setResetBanner(
      activeLang === 'ur'
        ? `صرف آپ کے ٹیننٹ (${user.companyName} / ${user.id}) کا ڈیٹا ری سیٹ کیا گیا ہے۔ باقی تمام ٹیننٹس کا ڈیٹا محفوظ ہے۔`
        : `Reset complete for "${user.companyName}" (${user.id}) only. All other tenants remain unaffected.`
    );
    setTimeout(() => setResetBanner(''), 5000);
  };

  // Dynamically derive short code from Tenant ID suffix
  const shortCodePart = user.id.startsWith('tenant-') ? user.id.replace('tenant-', '') : user.id;
  const rawShortCode = `OMNI-${shortCodePart.toUpperCase()}`;

  const copyToClipboard = (text: string): boolean => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      console.warn("Navigator clipboard blocked, using fallback", err);
    }

    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      return successful;
    } catch (err) {
      console.error("Fallback copy failed:", err);
      return false;
    }
  };

  const handleCopyLink = () => {
    const magicLinkUrl = `${window.location.origin}/?tenantId=${user.id}`;
    copyToClipboard(magicLinkUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    copyToClipboard(rawShortCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const allSalesRaw = getSales(user.id);
  const allInvoicesRaw = getInvoices(user.id);
  const linkedInvIds = new Set(allSalesRaw.map(s => s.invoiceId).filter(Boolean) as string[]);
  const unlinkedInvoiceSales = allInvoicesRaw
    .filter(inv => !linkedInvIds.has(inv.id) && !isLegacySeedInvoice(inv))
    .map(inv => ({
      id: `inv-sale-${inv.id}`,
      tenantId: inv.tenantId,
      invoiceId: inv.id,
      customerId: inv.customerId,
      customerName: inv.customerName,
      date: inv.date,
      amount: Number(inv.total) || 0,
      category: inv.status === 'paid' ? 'Invoice Payment' : inv.status === 'normal' ? 'Invoice Sale' : 'Credit Invoice',
      description: `Invoice #${inv.invoiceNumber}`,
      paymentMethod: (inv.paymentMethod || (inv.status === 'unpaid' || inv.status === 'overdue' ? 'credit' : 'bank')) as 'cash' | 'card' | 'bank' | 'credit' | 'other',
      createdAt: inv.createdAt,
      isCredit: inv.status === 'unpaid' || inv.status === 'overdue',
    }));

  const combinedSalesList = [...allSalesRaw, ...unlinkedInvoiceSales];
  const recentSales = combinedSalesList.slice(-4).reverse();
  const recentInvoices = allInvoicesRaw.slice(-4).reverse();
  const criticalProducts = getProducts(user.id).filter(p => p.stock <= p.minStockAlert);

  // Dynamic Best Selling Products derivation
  const bestSellers = React.useMemo(() => {
    const allInvoices = getInvoices(user.id);
    const productSalesMap: Record<string, { id: string; name: string; quantity: number; revenue: number }> = {};
    
    allInvoices.forEach(inv => {
      inv.items.forEach(item => {
        if (!productSalesMap[item.productId]) {
          productSalesMap[item.productId] = {
            id: item.productId,
            name: item.productName,
            quantity: 0,
            revenue: 0
          };
        }
        productSalesMap[item.productId].quantity += item.quantity;
        productSalesMap[item.productId].revenue += item.total;
      });
    });
    
    // Sort by quantity sold descending
    return Object.values(productSalesMap)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5); // top 5 best sellers
  }, [user.id, stats]);

  const formatMoney = (val: number) => {
    return `${symbol} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const isRtl = activeLang === 'ar' || activeLang === 'ur';

  // Container configuration for animation
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Top Welcome Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center glass p-5 rounded-2xl border-indigo-500/15 gap-4">
        <div className="space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            {t.welcomeUser}, {user.companyName}!
          </h2>
          <p className="text-xs text-indigo-300">
            Running isolated Multi-tenant Space ID: <span className="font-mono text-indigo-400 bg-indigo-950/50 px-2 py-0.5 rounded border border-indigo-500/10">{user.id}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                accessSummary.tone === 'rose'
                  ? 'bg-rose-950/60 border-rose-500/35 text-rose-200'
                  : accessSummary.tone === 'amber'
                  ? 'bg-amber-950/60 border-amber-500/35 text-amber-200'
                  : accessSummary.tone === 'indigo'
                  ? 'bg-indigo-950/60 border-indigo-500/35 text-indigo-200'
                  : 'bg-emerald-950/60 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{activeLang === 'ur' ? 'مقررہ وقت:' : 'Allotted Time:'}</span>
              <span className="font-mono font-black text-white">{accessSummary.remainingText}</span>
            </span>
            {accessSummary.hasSpecificExpiry && (
              <span className="text-[10px] font-mono text-slate-300 bg-slate-900/70 border border-white/10 px-2 py-1 rounded-lg">
                {activeLang === 'ur' ? 'میعاد:' : 'Valid until:'} {accessSummary.validUntilText}
              </span>
            )}
            {accessSummary.dailyHoursText && (
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/40 border border-cyan-500/25 px-2 py-1 rounded-lg">
                🕒 {accessSummary.dailyHoursText}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {onOpenProfitLossAdvisor && (
            <button
              type="button"
              onClick={onOpenProfitLossAdvisor}
              className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-2.5 rounded-xl cursor-pointer shadow-lg transition border ${
                isPlAdvisorDisabled
                  ? 'bg-slate-800/80 hover:bg-indigo-600 border-slate-700 text-slate-200 hover:text-white'
                  : stats.profit < 0
                  ? 'bg-rose-950/60 hover:bg-rose-900/80 border-rose-500/40 text-rose-200'
                  : 'bg-emerald-950/60 hover:bg-emerald-900/80 border-emerald-500/40 text-emerald-200'
              }`}
              title={isPlAdvisorDisabled ? 'Activate Profit / Loss Popup Alert' : 'View Profit / Loss Status & Action Plan'}
            >
              {stats.profit < 0 ? (
                <TrendingDown className="w-4 h-4 text-rose-400" />
              ) : (
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              )}
              <span>{isPlAdvisorDisabled ? 'Activate P&L Alert' : 'Profit / Loss Advisor'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openDashboardProfitLossPdf}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 hover:text-white text-xs font-bold px-3.5 py-2.5 rounded-xl cursor-pointer shadow-lg transition"
            title={activeLang === 'ur' ? 'ڈیش بورڈ منافع و نقصان کی مکمل اسٹیٹمنٹ PDF میں دیکھیں یا شیئر کریں' : 'View, Download or Share Dashboard Profit & Loss PDF Statement'}
          >
            <FileText className="w-4 h-4 text-indigo-400" />
            <span>{activeLang === 'ur' ? 'منافع و نقصان PDF' : 'Profit & Loss PDF'}</span>
          </button>

          <button
            onClick={() => setShowResetModal(true)}
            className="flex items-center gap-1.5 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-550/25 hover:border-rose-500 text-rose-300 hover:text-white text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer shadow-lg transition"
            title="Wipe sales, purchases, cost listings, expenses and invoice records"
            type="button"
          >
            <RefreshCw className="w-4 h-4 text-rose-400" />
            {t.resetLedger || 'Reset Ledger'}
          </button>

          <button 
            onClick={() => onNavigate('invoices')}
            className="flex items-center gap-1.5 accent-gradient hover:opacity-90 text-white text-xs font-semibold px-4 py-2.5 rounded-xl cursor-pointer shadow-lg transition"
          >
            <PlusCircle className="w-4 h-4" />
            {t.createInvoice}
          </button>
        </div>
      </div>

      {resetBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{resetBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setResetBanner('')}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Stats Block Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Sales KPI */}
        <motion.div 
          variants={itemVariants} 
          onClick={() => openDetailModal('kpi_sales', null)}
          className="glass p-5 rounded-2xl border-l-4 border-l-indigo-500 flex items-center justify-between shadow-xl relative overflow-hidden group hover:scale-[1.03] hover:border-indigo-500/40 transition-all duration-300 cursor-pointer"
          title="Click to view full sales details & records"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl" />
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-xs text-indigo-200/60 font-semibold uppercase tracking-wider">{t.totalSales}</span>
              <span className="text-[9px] text-indigo-400 bg-indigo-950/60 px-1 py-0.2 rounded border border-indigo-900 border-dashed group-hover:bg-indigo-900 group-hover:text-white transition-colors">{t.details || 'Details'}</span>
            </div>
            <div className="text-2xl font-black text-white">{formatMoney(stats.totalSales)}</div>
            <p className="text-[10px] font-mono text-slate-400 truncate">
              <span className="text-emerald-400">{activeLang === 'ur' ? 'وصول' : 'Paid'}: {formatMoney(stats.collectedSales ?? stats.totalSales)}</span>
              {' • '}
              <span className={(stats.pendingReceivables ?? 0) > 0 ? 'text-amber-400' : 'text-slate-500'}>
                {activeLang === 'ur' ? 'باقی' : 'Due'}: {formatMoney(stats.pendingReceivables ?? 0)}
              </span>
            </p>
          </div>
          <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 group-hover:bg-indigo-500/20 transition-all shrink-0">
            <TrendingUp className="w-5 h-5 group-hover:scale-110 transition-transform" />
          </div>
        </motion.div>

        {/* Total Expenses KPI */}
        <motion.div 
          variants={itemVariants} 
          onClick={() => openDetailModal('kpi_expenses', null)}
          className="glass p-5 rounded-2xl border-l-4 border-l-rose-500 flex items-center justify-between shadow-xl relative overflow-hidden group hover:scale-[1.03] hover:border-rose-500/40 transition-all duration-300 cursor-pointer"
          title="Click to view full expense logs & details"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 rounded-full blur-2xl" />
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <span className="text-xs text-indigo-200/60 font-semibold uppercase tracking-wider">{t.totalExpenses}</span>
              <span className="text-[9px] text-rose-450 bg-rose-950/60 px-1 py-0.2 rounded border border-rose-900 border-dashed group-hover:bg-rose-900 group-hover:text-white transition-colors">{t.details || 'Details'}</span>
            </div>
            <div className="text-2xl font-black text-white">{formatMoney(stats.totalExpenses)}</div>
          </div>
          <div className="p-3 bg-rose-500/10 rounded-xl text-rose-400 group-hover:bg-rose-500/20 transition-all">
            <TrendingDown className="w-5 h-5 group-hover:scale-110 transition-transform" />
          </div>
        </motion.div>

        {/* Net Profit KPI */}
        <motion.div 
          variants={itemVariants} 
          onClick={() => openDetailModal('kpi_profit', null)}
          className={`glass p-5 rounded-2xl border-l-4 flex items-center justify-between gap-3 shadow-xl relative overflow-hidden group hover:scale-[1.03] transition-all duration-300 cursor-pointer ${
            stats.profit >= 0 ? 'border-l-emerald-500' : 'border-l-rose-500'
          }`}
          title="Click to view full Profit & Loss ledger summary statement"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-2xl" />
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-xs text-indigo-200/60 font-semibold uppercase tracking-wider">{t.netProfit}</span>
              <span className={`text-[9px] px-1.5 py-0.2 rounded border border-dashed transition-colors ${
                stats.profit >= 0 
                  ? 'text-emerald-400 bg-emerald-950/60 border-emerald-800 group-hover:bg-emerald-900 group-hover:text-white' 
                  : 'text-rose-400 bg-rose-950/60 border-rose-800 group-hover:bg-rose-900 group-hover:text-white'
              }`}>{t.details || 'Details'}</span>
            </div>
            <div className={`text-xl sm:text-2xl font-black break-words ${stats.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {stats.profit < 0 ? `-${formatMoney(Math.abs(stats.profit))}` : formatMoney(stats.profit)}
            </div>
            <p className="text-[10px] font-mono text-slate-400">
              <span className={stats.profit >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                {stats.profit > 0.01 ? 'IN PROFIT' : stats.profit < -0.01 ? 'IN LOSS' : 'BREAK-EVEN'}
              </span>
              {' • '}
              <span>
                {stats.totalSales > 0 ? ((stats.profit / stats.totalSales) * 100).toFixed(1) : (stats.totalExpenses > 0 ? '-100.0' : '0.0')}% margin
              </span>
            </p>
          </div>
          <div className={`p-3 rounded-xl transition-all shrink-0 ${
            stats.profit >= 0 
              ? 'bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500/20' 
              : 'bg-rose-500/10 text-rose-400 group-hover:bg-rose-500/20'
          }`}>
            <DollarSign className="w-5 h-5 group-hover:scale-110 transition-transform" />
          </div>
        </motion.div>

        {/* Total Customers KPI */}
        <motion.div 
          variants={itemVariants} 
          onClick={() => openDetailModal('kpi_customers', null)}
          className="glass p-5 rounded-2xl border-l-4 border-l-blue-500 flex items-center justify-between shadow-xl relative overflow-hidden group hover:scale-[1.03] hover:border-blue-500/40 transition-all duration-300 cursor-pointer"
          title="Click to view Active Customer profiles directory"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl" />
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <span className="text-xs text-indigo-200/60 font-semibold uppercase tracking-wider">{t.customersCount}</span>
              <span className="text-[9px] text-blue-400 bg-blue-950/60 px-1 py-0.2 rounded border border-blue-900 border-dashed group-hover:bg-blue-900 group-hover:text-white transition-colors">{t.details || 'Details'}</span>
            </div>
            <div className="text-2xl font-black text-white">{stats.customerCount}</div>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-xl text-blue-400 group-hover:bg-blue-500/20 transition-all">
            <Users className="w-5 h-5 group-hover:scale-110 transition-transform" />
          </div>
        </motion.div>
      </div>

      {/* Invoicing & Receivables Live Sync Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          variants={itemVariants}
          onClick={() => onNavigate('invoices')}
          className="glass px-4 py-3.5 rounded-2xl border border-indigo-500/15 hover:border-indigo-400/40 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
              {activeLang === 'ur' ? 'کل انوائس بلنگ' : 'Total Invoiced Billed'}
            </span>
            <span className="text-base font-black text-white font-mono">
              {formatMoney(stats.totalInvoiced ?? 0)}
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-500/30 text-indigo-300">
            {stats.invoiceCount ?? allInvoicesRaw.length} {activeLang === 'ur' ? 'انوائسز' : 'Invoices'}
          </span>
        </motion.div>

        <motion.div
          variants={itemVariants}
          onClick={() => openDetailModal('kpi_sales', null)}
          className="glass px-4 py-3.5 rounded-2xl border border-emerald-500/20 hover:border-emerald-400/40 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
              {activeLang === 'ur' ? 'وصول شدہ رقم (کیش / بینک)' : 'Collected (Cash & Bank)'}
            </span>
            <span className="text-base font-black text-emerald-400 font-mono">
              {formatMoney(stats.collectedSales ?? stats.totalSales)}
            </span>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-300">
            {activeLang === 'ur' ? 'نقد / بینک' : 'Settled'}
          </span>
        </motion.div>

        <motion.div
          variants={itemVariants}
          onClick={() => openDetailModal('kpi_receivables', null)}
          className="glass px-4 py-3.5 rounded-2xl border border-amber-500/25 hover:border-amber-400/50 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
              {activeLang === 'ur' ? 'واجب الوصول / ادھار (Due)' : 'Pending Receivables (Unpaid)'}
            </span>
            <span className={`text-base font-black font-mono ${(stats.pendingReceivables ?? 0) > 0 ? 'text-amber-400' : 'text-slate-300'}`}>
              {formatMoney(stats.pendingReceivables ?? 0)}
            </span>
          </div>
          <span className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border ${
            (stats.unpaidInvoiceCount ?? 0) > 0
              ? 'bg-amber-950/70 border-amber-500/40 text-amber-300'
              : 'bg-slate-900 border-white/10 text-slate-400'
          }`}>
            {stats.unpaidInvoiceCount ?? 0} {activeLang === 'ur' ? 'بقایا' : 'Unpaid'}
          </span>
        </motion.div>
      </div>

      {/* Low Stock Warnings widget if present */}
      {stats.lowStockCount > 0 && (
        <motion.div 
          variants={itemVariants}
          className="bg-orange-950/30 border border-orange-500/30 p-4 rounded-xl flex items-center gap-3 shadow-md"
        >
          <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0" />
          <div className="flex-1 text-xs text-orange-200 font-medium">
            🚩 <strong>{t.lowStockStockAlert}:</strong> You have <strong>{stats.lowStockCount}</strong> product items running critically low on stock level! Click Warehouse on the sidebar to adjust counts immediately.
          </div>
          <button 
            onClick={() => onNavigate('inventory')}
            className="text-xs font-bold text-orange-400 hover:underline cursor-pointer"
          >
            {t.adjustStock}
          </button>
        </motion.div>
      )}

      {/* Feed Layout columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Sales block */}
        <motion.div 
          variants={itemVariants}
          className="glass p-5 rounded-2xl shadow-lg space-y-4 border-indigo-500/10"
        >
          <div className="flex justify-between items-center pb-2 border-b border-indigo-500/10">
            <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-400" />
              {t.recentSales || 'Recent Income & Sales'}
            </h3>
            <button 
              onClick={() => onNavigate('sales')} 
              className="text-xs text-indigo-400 hover:text-indigo-300 hover:underline font-semibold cursor-pointer"
            >
              {t.view}
            </button>
          </div>

          <div className="space-y-3">
            {recentSales.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center italic font-sans">{t.noTransactions || 'No transactions recorded yet.'}</p>
            ) : (
              recentSales.map((sale) => (
                <div 
                  key={sale.id} 
                  onClick={() => openDetailModal('sale', sale)}
                  className="bg-white/3 p-3 rounded-xl border border-white/5 flex justify-between items-center text-xs hover:bg-white/5 hover:border-indigo-400/40 cursor-pointer transition-all duration-200"
                  title="Click to inspect this transaction's ledger detail receipt"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-white max-w-[180px] truncate flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      {sale.customerName}
                    </p>
                    <p className="text-[10px] text-indigo-200/60">{sale.date} • <span className="text-indigo-300 capitalize text-[9px] font-mono bg-indigo-950/55 border border-indigo-500/10 px-1 py-0.2 rounded">{sale.paymentMethod}</span></p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-emerald-400">+{formatMoney(sale.amount)}</p>
                    <p className="text-[9px] text-slate-400 truncate max-w-[100px]">{sale.description || sale.category}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>

        {/* Recent Invoices block */}
        <motion.div 
          variants={itemVariants}
          className="glass p-5 rounded-2xl shadow-lg space-y-4 border-indigo-500/10"
        >
          <div className="flex justify-between items-center pb-2 border-b border-indigo-500/10">
            <h3 className="font-extrabold text-white text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" />
              {t.pendingInvoices || 'Pending & Settled Invoices'}
            </h3>
            <button 
              onClick={() => onNavigate('invoices')} 
              className="text-xs text-indigo-400 hover:text-indigo-300 hover:underline font-semibold cursor-pointer"
            >
              {t.view}
            </button>
          </div>

          <div className="space-y-3">
            {recentInvoices.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center italic font-sans font-medium">{t.noInvoicesDrafted || 'No invoices drafted yet.'}</p>
            ) : (
              recentInvoices.map((inv) => (
                <div 
                  key={inv.id} 
                  onClick={() => openDetailModal('invoice', inv)}
                  className="bg-white/3 p-3 rounded-xl border border-white/5 flex justify-between items-center text-xs hover:bg-white/5 hover:border-indigo-400/40 cursor-pointer transition-all duration-200"
                  title="Click to inspect this invoice's details, tax statement and items list"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-white text-[10px] px-1.5 py-0.5 bg-white/5 border border-white/10 rounded">{inv.invoiceNumber}</span>
                      <p className="font-bold text-slate-300 truncate max-w-[140px]">{inv.customerName}</p>
                    </div>
                    <p className="text-[9px] text-slate-400">{t.dueDate}: {inv.dueDate}</p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <div>
                      <p className="font-extrabold text-white">{formatMoney(inv.total)}</p>
                      <p className="text-[9px] text-slate-500">{inv.items.length} items</p>
                    </div>
                    <span className={`px-2 py-0.5 font-bold rounded text-[9px] uppercase ${
                      inv.status === 'paid' 
                        ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400' 
                        : inv.status === 'unpaid' 
                        ? 'bg-yellow-950/60 border border-yellow-500/30 text-yellow-500' 
                        : inv.status === 'normal'
                        ? 'bg-indigo-950/60 border border-indigo-500/30 text-indigo-300'
                        : 'bg-red-950/60 border border-red-500/30 text-red-500'
                    }`}>
                      {inv.status === 'normal' ? (t.normal || 'Normal') : t[inv.status]}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {/* Critical Stock list if warnings exist */}
      {stats.lowStockCount > 0 && (
        <motion.div 
          variants={itemVariants}
          className="bg-slate-900/40 border border-slate-850 p-5 rounded-2xl shadow-lg space-y-3"
        >
          <h3 className="font-extrabold text-white text-xs uppercase text-orange-400 flex items-center gap-1">
            <AlertTriangle className="w-4 h-4 text-orange-400" />
            {t.lowStockList || 'Stock Replenishment Required List'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {criticalProducts.map(prod => (
              <div 
                key={prod.id} 
                onClick={() => openDetailModal('product', prod)}
                className="bg-slate-950/60 border border-slate-900/80 p-3 rounded-xl flex items-center justify-between text-xs hover:border-orange-500/45 cursor-pointer hover:bg-slate-950 transition-all duration-200"
                title="Click to inspect low stock alert for this product item"
              >
                <div>
                  <p className="font-bold text-white">{prod.name}</p>
                  <p className="text-[10px] font-mono text-slate-400">SKU: {prod.sku}</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-rose-400">{prod.stock} / {prod.minStockAlert}</p>
                  <p className="text-[9px] text-slate-500">{t.inHand || 'In Hand'}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Best Selling Products performance widget */}
      <motion.div 
        variants={itemVariants}
        className="glass p-5 rounded-2xl border border-indigo-500/10 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-indigo-500/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-yellow-500/10 rounded-xl text-yellow-500">
              <span className="text-sm font-sans">🏆</span>
            </div>
            <div>
              <h3 className="font-extrabold text-white text-sm flex items-center gap-1.5 flex-wrap">
                {t.bestSellingProducts || 'Best Selling Products Performance'}
              </h3>
              <p className="text-[10px] text-slate-400">Displays live ranking of top-performing items based on quantity sold in invoice logs.</p>
            </div>
          </div>
          <span className="text-[9px] font-mono text-slate-550 font-semibold bg-slate-950 px-2 py-0.5 rounded border border-slate-800 uppercase">Top Sales Rank</span>
        </div>

        {bestSellers.length === 0 ? (
          <div className="bg-slate-950/40 p-6 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500 italic">
            No product sales record details to analyze best sellers. Log invoice sales to view trends.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Progression Meters List */}
            <div className="space-y-3.5">
              {bestSellers.map((item, index) => {
                const maxQty = bestSellers[0]?.quantity || 1;
                const percentage = Math.round((item.quantity / maxQty) * 100);
                const prodRef = getProducts(user.id).find(p => p.id === item.id);
                
                return (
                  <div 
                    key={item.id} 
                    onClick={() => openDetailModal('best_seller', { item, product: prodRef })}
                    className="space-y-1 cursor-pointer p-1.5 rounded-lg hover:bg-slate-900/30 border border-transparent hover:border-indigo-500/10 transition-all duration-200 group"
                    title="Click to view analytical breakdown, sales margins, and trends for this product"
                  >
                    <div className="flex justify-between items-center text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`w-5 h-5 rounded-md flex items-center justify-center font-black text-[10px] ${
                          index === 0 ? 'bg-yellow-500/15 text-yellow-500 border border-yellow-500/30' :
                          index === 1 ? 'bg-slate-400/15 text-slate-300 border border-slate-400/30' :
                          'bg-indigo-950/50 text-indigo-400 border border-indigo-900/40'
                        }`}>
                          #{index + 1}
                        </span>
                        <span className="text-white font-bold group-hover:text-indigo-400">{item.name}</span>
                      </div>
                      <span className="text-indigo-400 font-mono font-bold text-[11px]">{item.quantity} {t.sold || 'sold'}</span>
                    </div>

                    <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-900">
                      <div 
                        className={`h-full rounded-full transition-all duration-500 ${
                          index === 0 ? 'bg-gradient-to-r from-amber-500 to-yellow-400' :
                          index === 1 ? 'bg-gradient-to-r from-indigo-500 to-sky-400' :
                          'bg-indigo-605'
                        }`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Total Performance Analytics Highlight Box */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-850/80 flex flex-col justify-between">
              <div className="space-y-2">
                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">🥇 HIGHEST PERFORMER STATS</span>
                <div className="text-white text-sm font-black truncate">{bestSellers[0]?.name}</div>
                <div className="text-slate-400 text-[11px] leading-relaxed">
                  This item is currently driving the majority of customer demand with <strong className="text-white">{bestSellers[0]?.quantity} units sold</strong>, generating an aggregate revenue of <strong className="text-emerald-400 font-mono">{formatMoney(bestSellers[0]?.revenue || 0)}</strong>.
                </div>
              </div>

              <div className="pt-3 border-t border-slate-950 text-[10px] text-indigo-350 font-semibold flex items-center gap-1 mt-3">
                <span>⚡ Monitor warehouse inventory counts to ensure continuous availability.</span>
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {/* Dynamic 1-Click Secure Sharing Desk */}
      <motion.div 
        variants={itemVariants}
        className="glass p-5 rounded-2xl border border-indigo-500/10 shadow-xl space-y-4"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-indigo-500/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/10 rounded-xl text-indigo-400">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-sm flex items-center gap-1.5 flex-wrap">
                {t.shareWorkspace || 'Share Secure Workspace Access Desk'}
              </h3>
              <p className="text-[10px] text-slate-400">Distribute secure access links or short codes directly to your managers or staff terminals.</p>
            </div>
          </div>
          <span className="text-[8px] font-mono bg-indigo-950/40 text-indigo-400 px-2 py-0.5 rounded border border-indigo-900/30 uppercase font-black tracking-widest flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-400" /> Isolated
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Unique Short Code */}
          <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-850 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[10px] uppercase font-bold tracking-wider text-slate-400">
                <span>ERP Tenant Short Code</span>
              </div>
              <p className="text-[10px] text-slate-500">A clean code for quick manual sign-in on any terminal.</p>
            </div>
            
            <div className="mt-3 flex items-center gap-2">
              <span className="flex-1 bg-slate-900 border border-slate-800 text-sm font-black text-white font-mono px-3.5 py-2 rounded-lg text-center tracking-widest bg-gradient-to-r from-slate-950 to-slate-900">
                {rawShortCode}
              </span>
              <button
                onClick={handleCopyCode}
                className="p-2.5 bg-indigo-650 hover:bg-indigo-500 hover:text-white rounded-lg text-indigo-300 transition cursor-pointer shrink-0 border border-indigo-500/10 flex items-center justify-center"
                title="Copy Code"
                type="button"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Card 2: 1-Click Direct Magic URL Link */}
          <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-850 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[10px] uppercase font-bold tracking-wider text-slate-400">
                <span>Direct Magic Access Link</span>
              </div>
              <p className="text-[10px] text-slate-500">By-passes credential fields to load workspace immediately.</p>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={`${window.location.origin}/?tenantId=${user.id}`}
                className="flex-1 bg-slate-900 border border-slate-800 text-xs font-mono text-slate-400 px-3.5 py-2 rounded-lg truncate text-center"
              />
              <button
                onClick={handleCopyLink}
                className="p-2.5 bg-indigo-650 hover:bg-indigo-500 hover:text-white rounded-lg text-indigo-300 transition cursor-pointer shrink-0 border border-indigo-500/10 flex items-center justify-center"
                title="Copy Link"
                type="button"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic usage instructions footer alerts */}
        <div className="pt-2 bg-slate-950/30 p-3.5 rounded-xl border border-slate-900/40 text-[10px] text-slate-400 space-y-1 leading-relaxed">
          <p className="font-semibold text-slate-350 flex items-center gap-1">
            💡 How to use:
          </p>
          <ul className="list-disc leading-relaxed pl-4 space-y-0.5 mt-1 font-medium text-slate-400">
            <li>Your employees, partners or branch devices can enter the Short Code <strong className="text-indigo-300 font-mono tracking-wider">{rawShortCode}</strong> directly in the <strong>"Magic Share Code" login tab</strong> on the main sign-in screen securely.</li>
          </ul>
        </div>
      </motion.div>

      {/* Interactive Detail Popup Cards Overlay Modal (Dashboard me Kisi bhi cheez par click krny se uski details Ani chahye) */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl w-full max-w-2xl text-slate-200 shadow-2xl relative overflow-hidden flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-250">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center px-4 sm:px-6 py-4 bg-slate-900 border-b border-slate-850 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-indigo-400 font-semibold p-1.5 bg-indigo-950/50 border border-indigo-900/30 rounded-xl">
                  {detailModal.type === 'sale' && <ShoppingBag className="w-4 h-4 text-emerald-400" />}
                  {detailModal.type === 'invoice' && <FileText className="w-4 h-4 text-indigo-400" />}
                  {detailModal.type === 'product' && <PlusCircle className="w-4 h-4 text-orange-400" />}
                  {detailModal.type === 'kpi_sales' && <TrendingUp className="w-4 h-4 text-emerald-400" />}
                  {detailModal.type === 'kpi_expenses' && <TrendingDown className="w-4 h-4 text-rose-400" />}
                  {detailModal.type === 'kpi_profit' && <DollarSign className="w-4 h-4 text-yellow-400" />}
                  {detailModal.type === 'kpi_customers' && <Users className="w-4 h-4 text-blue-400" />}
                  {detailModal.type === 'kpi_receivables' && <FileText className="w-4 h-4 text-amber-400" />}
                  {detailModal.type === 'best_seller' && <Award className="w-4 h-4 text-yellow-500" />}
                </span>
                <h3 className="font-extrabold text-white text-xs sm:text-sm uppercase tracking-wide">
                  {detailModal.type === 'sale' && "Sale Transaction Receipt"}
                  {detailModal.type === 'invoice' && "Invoice Document Details"}
                  {detailModal.type === 'product' && "Product Profile Sheet"}
                  {detailModal.type === 'kpi_sales' && "Total Sales List"}
                  {detailModal.type === 'kpi_expenses' && "Total Expense Listing"}
                  {detailModal.type === 'kpi_profit' && "P&L Statement Summary"}
                  {detailModal.type === 'kpi_customers' && "Active Customers Register"}
                  {detailModal.type === 'kpi_receivables' && "Pending Receivables & Unpaid Invoices"}
                  {detailModal.type === 'best_seller' && "Best Seller Performance Analytics"}
                </h3>
              </div>
              <button 
                onClick={() => setDetailModal(null)}
                className="p-1 px-2.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition duration-150 cursor-pointer text-[11px] flex items-center gap-1 bg-white/5 border border-white/15"
              >
                <X className="w-4 h-4 text-rose-400" /> Close
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs text-slate-300 leading-relaxed font-sans flex-1">
              
              {/* Type 1: Sale Details */}
              {detailModal.type === 'sale' && (() => {
                const sale = detailModal.data;
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
                      <div className="flex justify-between items-center border-b border-slate-800 pb-2 flex-wrap gap-2">
                        <div>
                          <p className="text-[10px] text-slate-500 uppercase tracking-widest">Transaction ID</p>
                          <p className="font-mono text-white text-[11px] font-bold">{sale.id}</p>
                        </div>
                        <span className="text-[9px] font-mono px-2 py-0.5 font-bold uppercase rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-400">
                          Income Logged
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-slate-500 text-[10px] uppercase">Customer Partner/Name</p>
                          <p className="text-white font-bold text-sm mt-0.5">{sale.customerName}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px] uppercase">Amount Received</p>
                          <p className="text-emerald-400 font-black text-lg mt-0.5">{formatMoney(sale.amount)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px] uppercase">Billing Date</p>
                          <p className="text-slate-300 font-semibold mt-0.5 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                            {sale.date}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-[10px] uppercase">Payment Method</p>
                          <p className="text-slate-200 font-bold mt-0.5 capitalize">{sale.paymentMethod}</p>
                        </div>
                      </div>

                      <div className="border-t border-slate-800 pt-3">
                        <p className="text-slate-500 text-[10px] uppercase">Description / Category</p>
                        <div className="text-slate-300 mt-1 font-medium italic bg-slate-950/50 p-2.5 rounded border border-slate-850">
                          {sale.description || "No description provided."} 
                          <span className="text-indigo-400 text-[10px] block font-mono not-italic mt-1.5 font-bold">Category: {sale.category}</span>
                        </div>
                      </div>
                    </div>

                    {sale.invoiceId && (
                      <div className="flex items-center justify-between bg-indigo-950/30 border border-indigo-900/30 p-3.5 rounded-xl">
                        <div className="text-indigo-300 text-[11px]">
                          💡 This transaction is linked with Invoice <strong className="font-mono text-white">{sale.invoiceId}</strong>.
                        </div>
                        <button 
                          onClick={() => {
                            const foundInvoice = getInvoices(user.id).find(i => i.id === sale.invoiceId);
                            if (foundInvoice) {
                              openDetailModal('invoice', foundInvoice);
                            }
                          }}
                          className="px-3 py-1.5 bg-indigo-650 hover:bg-indigo-500 hover:text-white rounded-lg text-white font-bold cursor-pointer transition text-[10.5px]"
                        >
                          View Invoice
                        </button>
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('sales');
                        }} 
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-850 text-indigo-400 hover:text-indigo-300 rounded-xl font-bold cursor-pointer transition border border-slate-800 text-xs flex items-center gap-1.5"
                      >
                        Go to Sales Module <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 2: Invoice Details */}
              {detailModal.type === 'invoice' && (() => {
                const inv = detailModal.data;
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4 font-sans">
                      {/* Top Header Mock Invoice UI */}
                      <div className="flex justify-between items-start border-b border-slate-800 pb-3 flex-wrap gap-2">
                        <div>
                          <p className="text-indigo-405 font-mono text-[11px] font-black underline decoration-indigo-500/30">{inv.invoiceNumber}</p>
                          <p className="text-white text-base font-extrabold mt-1">{user.companyName}</p>
                          <p className="text-slate-400 text-[10px]">{user.address || "Main Branch Office"}</p>
                        </div>
                        <div className="text-right">
                          {inv.status !== 'normal' && (
                            <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold border ${
                              inv.status === 'paid' 
                                ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-400' 
                                : inv.status === 'unpaid' 
                                ? 'bg-yellow-950/60 border-yellow-500/30 text-yellow-500' 
                                : 'bg-red-950/60 border-red-500/30 text-red-500'
                            }`}>
                              {inv.status}
                            </span>
                          )}
                          <p className="text-slate-400 text-[10px] mt-2">Placed: {inv.date}</p>
                          <p className="text-rose-450 text-[10.5px] font-semibold">Due: {inv.dueDate}</p>
                        </div>
                      </div>

                      {/* Customer Bill To */}
                      <div className="bg-slate-950/40 border border-slate-850 p-3 rounded-xl">
                        <p className="text-slate-500 text-[9px] uppercase tracking-wider">
                          {activeLang === 'ur' ? 'بل بنام کسٹمر:' : activeLang === 'ar' ? 'الفاتورة إلى العميل:' : 'BILLED TO CUSTOMER:'}
                        </p>
                        <p className="text-slate-200 font-extrabold text-[12px] mt-0.5">{inv.customerName}</p>
                        <p className="text-slate-400 text-[10px] mt-1">Customer ID Ref: {inv.customerId}</p>
                      </div>

                      {/* Items table */}
                      <div className="space-y-2">
                        <p className="text-slate-500 text-[10px] uppercase">PRODUCT ITEMS DETAIL:</p>
                        <div className="bg-slate-950/60 rounded-xl border border-slate-850 overflow-hidden">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-900 border-b border-slate-850 text-slate-400">
                              <tr>
                                <th className="p-2 py-1.5">Product Name</th>
                                <th className="p-2 py-1.5 text-center">Qty</th>
                                <th className="p-2 py-1.5 text-right font-mono">Price</th>
                                <th className="p-2 py-1.5 text-right font-mono">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-850 text-slate-300">
                              {inv.items && inv.items.length > 0 ? (
                                inv.items.map((item: any, i: number) => (
                                  <tr key={i}>
                                    <td className="p-2 py-2 font-bold text-white">{item.productName}</td>
                                    <td className="p-2 py-2 text-center font-bold text-indigo-300">{item.quantity}</td>
                                    <td className="p-2 py-2 text-right font-mono">{formatMoney(item.price)}</td>
                                    <td className="p-2 py-2 text-right font-mono text-emerald-400 font-bold">{formatMoney(item.total)}</td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={4} className="p-4 text-center text-slate-500 italic">No products attached to invoice ledger.</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Invoice Totals calculation details */}
                      <div className="flex justify-end pt-1">
                        <div className="w-56 space-y-1.5 text-right border-t border-slate-800 pt-3">
                          <div className="flex justify-between text-slate-400 items-center">
                            <span>Subtotal:</span>
                            <span className="font-mono text-white text-[11.5px]">{formatMoney(inv.subtotal)}</span>
                          </div>
                          <div className="flex justify-between text-slate-400 items-center">
                            <span>Sales Tax ({inv.taxRate}%):</span>
                            <span className="font-mono text-white text-[11.5px]">{formatMoney(inv.taxAmount)}</span>
                          </div>
                          {inv.discount > 0 && (
                            <div className="flex justify-between text-rose-300 items-center">
                              <span>{t.discount}:</span>
                              <span className="font-mono text-rose-400">-{formatMoney(inv.discount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between items-center text-base border-t border-slate-800 pt-2 font-extrabold text-white">
                            <span className="text-xs">GRAND TOTAL:</span>
                            <span className="font-mono text-emerald-400 text-lg">{formatMoney(inv.total)}</span>
                          </div>
                          {inv.status !== 'normal' && (() => {
                            const paidAmt = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : (inv.status === 'paid' ? Number(inv.total) || 0 : 0);
                            const dueAmt = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : (inv.status === 'paid' ? 0 : Math.max(0, (Number(inv.total) || 0) - paidAmt));
                            return (
                              <>
                                <div className="flex justify-between text-emerald-400 items-center text-[11px] pt-1">
                                  <span>Amount Paid:</span>
                                  <span className="font-mono font-bold">{formatMoney(paidAmt)}</span>
                                </div>
                                <div className="flex justify-between text-amber-400 items-center text-[11px] font-bold">
                                  <span>Balance Due:</span>
                                  <span className="font-mono">{formatMoney(dueAmt)}</span>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {inv.status !== 'normal' &&
                        inv.status !== 'paid' &&
                        (inv.balanceDue !== undefined ? inv.balanceDue : inv.total) > 0.005 &&
                        inv.paymentHistory &&
                        inv.paymentHistory.length > 0 && (
                        <div className="border-t border-slate-800 pt-3 space-y-1.5">
                          <p className="text-slate-500 text-[10px] uppercase font-bold">Payment Installments ({inv.paymentHistory.length}):</p>
                          <div className="space-y-1 max-h-32 overflow-y-auto">
                            {inv.paymentHistory.map((inst: any) => (
                              <div key={inst.id} className="flex justify-between items-center bg-slate-950/60 border border-slate-850 rounded-lg px-3 py-1.5 text-[11px]">
                                <span className="text-slate-300">
                                  {inst.date} • <span className="uppercase font-bold text-indigo-400">{inst.method}</span>
                                  {inst.note ? ` — ${inst.note}` : ''}
                                </span>
                                <span className="font-mono font-bold text-emerald-400">+{formatMoney(Number(inst.amount) || 0)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {inv.notes && (
                        <div className="border-t border-slate-800 pt-3">
                          <p className="text-slate-500 text-[10px] uppercase">
                            {activeLang === 'ur' ? 'نوٹس اور شرائط:' : activeLang === 'ar' ? 'الشروط والملاحظات:' : 'Notes & Terms:'}
                          </p>
                          <div className="text-slate-400 mt-1 italic leading-normal bg-slate-950/40 p-2.5 rounded border border-slate-850">{inv.notes}</div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      {(() => {
                        const paidAmt = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : (inv.status === 'paid' ? Number(inv.total) || 0 : 0);
                        const dueAmt = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : (inv.status === 'paid' ? 0 : Math.max(0, (Number(inv.total) || 0) - paidAmt));
                        if (inv.status !== 'normal' && inv.status !== 'paid' && dueAmt > 0.005) {
                          return (
                            <button
                              type="button"
                              onClick={() => openQuickPay(inv)}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-950/30"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              {activeLang === 'ur' ? 'مزید جزوی ادائیگی وصول کریں' : '+ Receive Partial / Pay'}
                            </button>
                          );
                        }
                        return null;
                      })()}
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('invoices');
                        }} 
                        className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-indigo-400 hover:text-indigo-300 rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1.5"
                      >
                        Navigate to Invoices Module <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 3: Product Details */}
              {detailModal.type === 'product' && (() => {
                const prod = detailModal.data;
                const profitMarginValue = prod.price - prod.cost;
                const markupPercent = prod.cost > 0 ? Math.round((profitMarginValue / prod.cost) * 100) : 0;
                const stockHealth = prod.stock <= prod.minStockAlert;
                
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-4">
                      
                      <div className="flex justify-between items-start border-b border-slate-800 pb-3 flex-wrap gap-2">
                        <div>
                          <p className="text-indigo-400 font-mono text-[10.5px] font-bold">SKU CODE: {prod.sku}</p>
                          <h4 className="text-white text-lg font-black mt-1">{prod.name}</h4>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] uppercase font-bold border flex items-center gap-1 ${
                          stockHealth 
                            ? 'bg-rose-950/80 border-rose-500/30 text-rose-450 animate-pulse' 
                            : 'bg-emerald-950/80 border-emerald-500/30 text-emerald-450'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${stockHealth ? 'bg-rose-400 animate-ping' : 'bg-emerald-400'}`} />
                          {stockHealth ? 'CRITICAL LOW STOCK LEVEL' : 'STOCK HEALTHY'}
                        </span>
                      </div>

                      {/* Stock Level meter */}
                      <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-850 space-y-2">
                        <div className="flex justify-between items-center text-[11px] mb-1">
                          <span className="text-slate-400 font-bold">In-Hand Store Units:</span>
                          <span className="text-white font-mono font-black text-sm">{prod.stock} Units</span>
                        </div>
                        <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                          <div 
                            className={`h-full rounded-full transition-all duration-300 ${stockHealth ? 'bg-gradient-to-r from-rose-600 to-orange-450' : 'bg-gradient-to-r from-emerald-650 to-green-400'}`}
                            style={{ width: `${Math.min(100, Math.max(12, (prod.stock / (prod.minStockAlert * 3 || 10)) * 100))}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 flex justify-between pt-1">
                          <span>Replenish Alert Mark: <strong>{prod.minStockAlert} Units</strong></span>
                          <span>{stockHealth ? '⚠️ Under minimum benchmark' : '✓ Normal abundance'}</span>
                        </div>
                      </div>

                      {/* Pricing block */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-slate-950/45 p-3 rounded-xl border border-slate-850">
                          <p className="text-[9.5px] uppercase text-slate-450">Purchased Average Cost</p>
                          <p className="text-white font-mono font-black text-sm mt-0.5">{formatMoney(prod.cost)}</p>
                        </div>
                        <div className="bg-slate-950/45 p-3 rounded-xl border border-slate-850">
                          <p className="text-[9.5px] uppercase text-[#73A5C6]">Store Selling Price</p>
                          <p className="text-white font-mono font-black text-sm mt-0.5">{formatMoney(prod.price)}</p>
                        </div>
                        <div className="bg-slate-950/45 p-3 rounded-xl border border-slate-850">
                          <p className="text-[9.5px] uppercase text-emerald-450">Profit Margin Mark</p>
                          <div className="text-emerald-450 font-mono font-black text-sm mt-0.5 flex items-center justify-between">
                            <span>+{formatMoney(profitMarginValue)}</span>
                            <span className="text-[9.5px] text-emerald-500 font-bold">({markupPercent}%)</span>
                          </div>
                        </div>
                      </div>

                      {/* Description and metadata */}
                      <div className="space-y-1">
                        <p className="text-slate-500 text-[10px] uppercase">PRODUCT SPECIFICATION / NOTES:</p>
                        <p className="text-slate-350 bg-slate-950/40 border border-slate-850 rounded-xl p-3 leading-relaxed italic">
                          {prod.description || "No supplemental details or warranty instructions logged for this product."}
                        </p>
                        <span className="text-[9px] font-mono text-slate-550 block pt-1">Added: {prod.createdAt ? prod.createdAt.split('T')[0] : "Legacy catalog"}</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center gap-2 pt-2 border-t border-slate-850/40">
                      <div className="text-[10px] text-slate-500">
                        Need to restock inventory counts?
                      </div>
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('inventory');
                        }} 
                        className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-orange-450 hover:text-orange-400 rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1.5"
                      >
                        Adjust Stock in Warehouse <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 4: Total Sales KPI detailing list */}
              {detailModal.type === 'kpi_sales' && (() => {
                const rawSalesList = combinedSalesList;
                const filteredSales = rawSalesList.filter(s => 
                  s.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (s.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                  s.paymentMethod.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  s.category.toLowerCase().includes(searchQuery.toLowerCase())
                ).reverse();

                return (
                  <div className="space-y-4">
                    {/* Filter card summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-900 border border-slate-800 p-3.5 rounded-xl text-center">
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">All Inflow</p>
                        <p className="text-white text-sm font-extrabold">{rawSalesList.length} Sales</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Volume Total</p>
                        <p className="text-emerald-400 text-sm font-black">{formatMoney(stats.totalSales)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Average Sale</p>
                        <p className="text-indigo-400 text-sm font-bold">
                          {rawSalesList.length ? formatMoney(stats.totalSales / rawSalesList.length) : formatMoney(0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Latest</p>
                        <p className="text-slate-350 text-[10px] font-mono leading-tight truncate">{rawSalesList[rawSalesList.length - 1]?.date || 'N/A'}</p>
                      </div>
                    </div>

                    {/* Search bar inside modal */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input 
                        type="text" 
                        placeholder="Search sales by Customer name, category, payment type..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2 pl-9 pr-4 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Search results list */}
                    <div className="space-y-2 max-h-[35vh] overflow-y-auto pr-1">
                      {filteredSales.length === 0 ? (
                        <p className="text-center py-6 text-slate-500 italic">No matching sales records found.</p>
                      ) : (
                        filteredSales.map(sale => (
                          <div 
                            key={sale.id}
                            onClick={() => openDetailModal('sale', sale)}
                            className="bg-slate-900/50 hover:bg-slate-950 border border-slate-850/60 rounded-xl p-3 flex justify-between items-center hover:border-indigo-500/40 cursor-pointer transition"
                            title="Click for full sale receipt details"
                          >
                            <div className="space-y-1">
                              <p className="font-extrabold text-slate-200 flex items-center gap-1.5 text-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                                {sale.customerName}
                              </p>
                              <p className="text-[10px] text-slate-450">{sale.date} • <span className="uppercase text-[9px] text-indigo-400 tracking-wider font-semibold font-mono">{sale.paymentMethod}</span></p>
                            </div>
                            <div className="text-right">
                              <p className="text-emerald-400 font-extrabold text-xs">+{formatMoney(sale.amount)}</p>
                              <p className="text-[9.5px] text-slate-505 font-medium">{sale.category}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-850/40">
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('sales');
                        }} 
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-850 text-indigo-400 hover:text-indigo-300 rounded-xl border border-slate-800 font-bold cursor-pointer transition text-xs"
                      >
                        Open Sales Entry Module
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 5: Total Expenses KPI details list */}
              {detailModal.type === 'kpi_expenses' && (() => {
                const rawExpensesList = getExpenses(user.id);
                const filteredExpenses = rawExpensesList.filter(e => 
                  e.recipient.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  e.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (e.description || '').toLowerCase().includes(searchQuery.toLowerCase())
                ).reverse();

                return (
                  <div className="space-y-4">
                    {/* Summary statistics bar */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-900 border border-slate-800 p-3.5 rounded-xl text-center">
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black font-semibold">Outflow Items</p>
                        <p className="text-white text-sm font-extrabold">{rawExpensesList.length} Logged</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Total Cost Output</p>
                        <p className="text-rose-450 text-sm font-black">{formatMoney(stats.totalExpenses)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Average Expense</p>
                        <p className="text-indigo-400 text-sm font-bold">
                          {rawExpensesList.length ? formatMoney(stats.totalExpenses / rawExpensesList.length) : formatMoney(0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Status</p>
                        <p className="text-emerald-400 text-[10.5px] uppercase font-mono tracking-wider font-extrabold leading-tight">✓ Audited</p>
                      </div>
                    </div>

                    {/* Search bar inside modal */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input 
                        type="text" 
                        placeholder="Search expenses by Category, Vendor recipient, or details..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2 pl-9 pr-4 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-rose-500"
                      />
                    </div>

                    {/* Expense lists scrolling area */}
                    <div className="space-y-2 max-h-[35vh] overflow-y-auto pr-1">
                      {filteredExpenses.length === 0 ? (
                        <p className="text-center py-6 text-slate-500 italic">No matching expense logs found.</p>
                      ) : (
                        filteredExpenses.map(exp => (
                          <div 
                            key={exp.id}
                            className="bg-slate-900/40 border border-slate-850 rounded-xl p-3 flex justify-between items-center"
                          >
                            <div className="space-y-1">
                              <p className="font-extrabold text-slate-200 text-xs">
                                {exp.recipient}
                              </p>
                              <p className="text-[10px] text-slate-450">{exp.date} • <span className="text-[9.5px] text-slate-400 bg-slate-950 px-1.5 py-0.2 rounded border border-slate-850">{exp.category}</span></p>
                            </div>
                            <div className="text-right">
                              <p className="text-rose-450 font-black text-xs">-{formatMoney(exp.amount)}</p>
                              <p className="text-[9.5px] text-slate-500 truncate max-w-[150px] italic">{exp.description || 'No description'}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-850/40">
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('expenses');
                        }} 
                        className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-300 hover:text-white rounded-xl font-bold cursor-pointer transition text-xs"
                      >
                        Log Expense Entry Module
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 6: KPI Net Profit statement */}
              {detailModal.type === 'kpi_profit' && (() => {
                const totalIncome = Number(stats.totalSales) || 0;
                const totalCost = Number(stats.totalExpenses) || 0;
                const netProfitVal = Number(stats.profit) || 0;
                const collectedSalesVal = Number(stats.collectedSales ?? stats.totalSales) || 0;
                const pendingDueVal = Number(stats.pendingReceivables) || 0;
                const totalInvoicedVal = Number(stats.totalInvoiced) || 0;
                const isLoss = netProfitVal < -0.01;
                const isProfit = netProfitVal > 0.01;
                const marginPercentage =
                  totalIncome > 0
                    ? ((netProfitVal / totalIncome) * 100).toFixed(1)
                    : totalCost > 0
                    ? '-100.0'
                    : '0.0';

                const expensesList = getExpenses(user.id);
                const purchasesList = getPurchases(user.id);
                const productsList = getProducts(user.id);
                const totalPurchasesCost = purchasesList.reduce(
                  (sum, p) => sum + (Number(p.totalCost) || 0),
                  0
                );
                const stockCostValue = productsList.reduce(
                  (sum, p) =>
                    sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.cost) || 0),
                  0
                );

                const expenseCategories: Record<string, { amount: number; count: number }> = {};
                expensesList.forEach((exp) => {
                  const cat = (exp.category || 'General Expenses').trim();
                  if (!expenseCategories[cat]) {
                    expenseCategories[cat] = { amount: 0, count: 0 };
                  }
                  expenseCategories[cat].amount += Number(exp.amount) || 0;
                  expenseCategories[cat].count += 1;
                });
                const sortedCategories = Object.entries(expenseCategories).sort(
                  (a, b) => b[1].amount - a[1].amount
                );

                const incomeEntries = [...combinedSalesList].reverse();
                const expenseEntries = [...expensesList].reverse();

                return (
                  <div className="space-y-4">
                    {/* Top 3 Untruncated Highlight Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Total Sales / Revenue
                        </span>
                        <span className="text-base font-black text-white font-mono mt-1 block break-words">
                          {formatMoney(totalIncome)}
                        </span>
                        <span className="text-[10px] text-slate-500 mt-0.5 block">
                          {combinedSalesList.length} income records
                        </span>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Total Expenses
                        </span>
                        <span className="text-base font-black text-rose-400 font-mono mt-1 block break-words">
                          -{formatMoney(totalCost)}
                        </span>
                        <span className="text-[10px] text-slate-500 mt-0.5 block">
                          {expensesList.length} logged expenses
                        </span>
                      </div>

                      <div
                        className={`p-3.5 rounded-xl border ${
                          isLoss
                            ? 'bg-rose-950/40 border-rose-500/40'
                            : isProfit
                            ? 'bg-emerald-950/40 border-emerald-500/40'
                            : 'bg-indigo-950/40 border-indigo-500/40'
                        }`}
                      >
                        <span className="text-[10px] uppercase font-bold text-slate-300 block">
                          {isLoss ? 'Net Loss' : isProfit ? 'Net Profit' : 'Break-Even'} ({marginPercentage}%)
                        </span>
                        <span
                          className={`text-base font-black font-mono mt-1 block break-words ${
                            isLoss
                              ? 'text-rose-400'
                              : isProfit
                              ? 'text-emerald-400'
                              : 'text-indigo-300'
                          }`}
                        >
                          {isLoss ? '-' : isProfit ? '+' : ''}
                          {formatMoney(Math.abs(netProfitVal))}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5 block">
                          Sales minus Expenses
                        </span>
                      </div>
                    </div>

                    {/* Complete Ledger Balance Sheet */}
                    <div className="bg-slate-900 border border-slate-850 p-4 rounded-xl space-y-3">
                      <div className="flex justify-between items-center gap-2 flex-wrap">
                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-300">
                          Ledger P&amp;L Complete Breakdown
                        </h4>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                            isLoss
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : isProfit
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                          }`}
                        >
                          {isLoss ? 'IN LOSS' : isProfit ? 'IN PROFIT' : 'BREAK-EVEN'}
                        </span>
                      </div>

                      <div className="space-y-1.5 divide-y divide-slate-850">
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Total Revenue (Gross Sales + Invoices):
                          </span>
                          <span className="text-white font-mono font-black text-sm">
                            {formatMoney(totalIncome)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Cash / Bank Collected:
                          </span>
                          <span className="text-emerald-400 font-mono font-bold text-xs">
                            {formatMoney(collectedSalesVal)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Pending Receivables ({stats.unpaidInvoiceCount ?? 0} unpaid bills):
                          </span>
                          <span
                            className={`font-mono font-bold text-xs ${
                              pendingDueVal > 0 ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            {formatMoney(pendingDueVal)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Total Invoiced Billed ({stats.invoiceCount ?? allInvoicesRaw.length} invoices):
                          </span>
                          <span className="text-slate-200 font-mono font-bold text-xs">
                            {formatMoney(totalInvoicedVal)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Minus Total Operating Expenses ({expensesList.length} entries):
                          </span>
                          <span className="text-rose-400 font-mono font-bold text-sm">
                            -{formatMoney(totalCost)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-2">
                          <span className="text-slate-400 font-medium">
                            Purchases Logged ({purchasesList.length} orders) • Stock Value:
                          </span>
                          <span className="text-indigo-300 font-mono font-bold text-xs">
                            {formatMoney(totalPurchasesCost)} • {formatMoney(stockCostValue)}
                          </span>
                        </div>
                        <div className="flex justify-between items-baseline gap-3 flex-wrap py-3">
                          <span className="text-white font-extrabold text-sm">
                            {isLoss ? 'Net Operating Loss:' : 'Net Operating Profit:'}
                          </span>
                          <span
                            className={`font-mono font-black text-lg ${
                              isLoss
                                ? 'text-rose-400'
                                : isProfit
                                ? 'text-emerald-400'
                                : 'text-indigo-300'
                            }`}
                          >
                            {isLoss ? '-' : isProfit ? '+' : ''}
                            {formatMoney(Math.abs(netProfitVal))}
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 text-slate-400">
                        <p className="text-[10px] uppercase font-bold text-indigo-400">
                          Aggregate Operating Margin Value:
                        </p>
                        <p className="text-[11.5px] leading-relaxed mt-1">
                          Your business currently has a net {isLoss ? 'loss' : 'profit'} margin of{' '}
                          <strong className="text-white font-mono text-xs">{marginPercentage}%</strong>
                          {pendingDueVal > 0
                            ? ` with ${formatMoney(pendingDueVal)} still pending in customer receivables.`
                            : '.'}
                        </p>
                      </div>
                    </div>

                    {/* Expense Breakdown by Category */}
                    {sortedCategories.length > 0 && (
                      <div className="bg-slate-900 border border-slate-850 p-4 rounded-xl space-y-2">
                        <h5 className="text-[10px] uppercase tracking-wider font-black text-rose-300">
                          Expense Breakdown by Category
                        </h5>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {sortedCategories.map(([cat, info]) => {
                            const pct =
                              totalCost > 0 ? ((info.amount / totalCost) * 100).toFixed(1) : '0.0';
                            return (
                              <div
                                key={cat}
                                className="flex justify-between items-baseline gap-3 text-[11px] py-1 border-b border-white/5 last:border-b-0"
                              >
                                <span className="text-slate-200 break-words">
                                  {cat}{' '}
                                  <span className="text-slate-500 font-mono">
                                    ({info.count} • {pct}%)
                                  </span>
                                </span>
                                <span className="text-rose-400 font-mono font-bold shrink-0">
                                  -{formatMoney(info.amount)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Detailed Income & Expense Streams (Full Names & Full Figures) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-[#0b101c]/90 border border-slate-900 p-3.5 rounded-xl space-y-2">
                        <span className="text-[9.5px] uppercase tracking-wider font-bold text-emerald-400 block pb-1.5 border-b border-white/5">
                          🏆 Income Stream ({incomeEntries.length})
                        </span>
                        {incomeEntries.length === 0 ? (
                          <p className="text-[10.5px] text-slate-500 italic py-2">
                            No income entries recorded yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                            {incomeEntries.slice(0, 15).map((s, i) => (
                              <div
                                key={s.id || i}
                                className="flex justify-between items-start gap-2 text-[10.5px] py-1 border-b border-white/5 last:border-b-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <span className="text-slate-200 font-semibold block break-words">
                                    {s.customerName}
                                  </span>
                                  <span className="text-[9.5px] text-slate-500 block">
                                    {s.date} • {s.description || s.category}
                                  </span>
                                </div>
                                <span className="text-emerald-400 font-mono font-bold shrink-0 whitespace-nowrap">
                                  +{formatMoney(s.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="bg-[#0b101c]/90 border border-slate-900 p-3.5 rounded-xl space-y-2">
                        <span className="text-[9.5px] uppercase tracking-wider font-bold text-rose-400 block pb-1.5 border-b border-white/5">
                          💸 Expense Outflows ({expenseEntries.length})
                        </span>
                        {expenseEntries.length === 0 ? (
                          <p className="text-[10.5px] text-slate-500 italic py-2">
                            No expense entries recorded yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                            {expenseEntries.slice(0, 15).map((e, i) => (
                              <div
                                key={e.id || i}
                                className="flex justify-between items-start gap-2 text-[10.5px] py-1 border-b border-white/5 last:border-b-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <span className="text-slate-200 font-semibold block break-words">
                                    {e.recipient}
                                  </span>
                                  <span className="text-[9.5px] text-slate-500 block">
                                    {e.date} • {e.category}
                                  </span>
                                </div>
                                <span className="text-rose-400 font-mono font-bold shrink-0 whitespace-nowrap">
                                  -{formatMoney(e.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={openDashboardProfitLossPdf}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 hover:text-white rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{activeLang === 'ur' ? 'P&L اسٹیٹمنٹ PDF' : 'P&L Statement PDF'}</span>
                      </button>
                      {onOpenProfitLossAdvisor && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailModal(null);
                            onOpenProfitLossAdvisor();
                          }}
                          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl font-bold cursor-pointer transition text-xs"
                        >
                          Profit / Loss Advisor
                        </button>
                      )}
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('reports');
                        }} 
                        className="px-4 py-2 bg-indigo-650 hover:bg-indigo-500 hover:text-white text-white rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1.5"
                      >
                        Open Full Profit Reports <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 7: Customer Profiles Directory list */}
              {detailModal.type === 'kpi_customers' && (() => {
                const rawCustomersList = getCustomers(user.id);
                const filteredCustomers = rawCustomersList.filter(c => 
                  c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (c.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (c.phone || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                  (c.address || '').toLowerCase().includes(searchQuery.toLowerCase())
                );

                return (
                  <div className="space-y-4">
                    {/* Summary metrics header */}
                    <div className="bg-slate-900 border border-slate-850 p-4 rounded-xl flex justify-around text-center">
                      <div>
                        <p className="text-[9.5px] text-slate-500 uppercase font-black">Registered Customers</p>
                        <p className="text-white text-base font-extrabold mt-0.5">{rawCustomersList.length} Profiles</p>
                      </div>
                      <span className="w-px bg-slate-850 self-stretch" />
                      <div>
                        <p className="text-[9.5px] text-slate-500 uppercase font-black">Security status</p>
                        <p className="text-emerald-400 text-sm font-bold mt-1">Multi-tenant Clean</p>
                      </div>
                    </div>

                    {/* Search query field */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input 
                        type="text" 
                        placeholder="Search customers by Name, Email, Phone number, or billing town..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-850 rounded-xl py-2 pl-9 pr-4 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Customer directory dynamic lists scrolling area */}
                    <div className="space-y-2 max-h-[35vh] overflow-y-auto pr-1">
                      {filteredCustomers.length === 0 ? (
                        <p className="text-center py-6 text-slate-500 italic">No customer profiles found matching filters.</p>
                      ) : (
                        filteredCustomers.map(customer => {
                          const customerInvoiceLogs = getInvoices(user.id).filter(i => i.customerId === customer.id);
                          const isBlocked = customer.isBlocked === true;
                          return (
                            <div 
                              key={customer.id}
                              className="bg-slate-900/40 border border-slate-850 rounded-xl p-3 space-y-2 hover:border-blue-500/20 hover:bg-slate-900 transition duration-150"
                            >
                              <div className="flex justify-between items-center">
                                <div>
                                  <p className="font-extrabold text-[#74A3CE] text-sm">{customer.name}</p>
                                  <p className="text-[10px] text-slate-450 font-mono">IDRef: {customer.id}</p>
                                </div>
                                <span className={`px-2 py-0.5 rounded text-[8px] tracking-wider uppercase font-black ${
                                  isBlocked 
                                    ? 'bg-rose-950/60 border border-rose-500/20 text-rose-450' 
                                    : 'bg-emerald-950/60 border border-emerald-500/20 text-emerald-400'
                                }`}>
                                  {isBlocked ? (activeLang === 'ur' ? 'معطل' : activeLang === 'ar' ? 'محظور' : 'Blocked') : (activeLang === 'ur' ? 'سرگرم' : activeLang === 'ar' ? 'نشط' : 'Active')}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px] text-slate-350 border-t border-slate-950 pt-2 leading-relaxed">
                                <div>📞 Phone: <strong className="text-white font-mono">{customer.phone || 'N/A'}</strong></div>
                                <div>✉ Email: <strong className="text-white font-semibold">{customer.email || 'No email registered'}</strong></div>
                                <div className="sm:col-span-2">🏠 Billing Address: <strong className="text-white">{customer.address || 'Address undefined'}</strong></div>
                              </div>

                              <div className="flex justify-between items-center text-[10px] bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-850">
                                <span className="text-slate-400">Invoices on Ledger: <strong>{customerInvoiceLogs.length} bills</strong></span>
                                <span className="text-slate-400 font-medium">Registered: <strong>{customer.createdAt ? customer.createdAt.split('T')[0] : 'Legend list'}</strong></span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-850/40">
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('customers');
                        }} 
                        className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-indigo-400 rounded-xl font-bold cursor-pointer transition text-xs"
                      >
                        Adjust Customer Accounts
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 7b: Pending Receivables & Unpaid Invoices */}
              {detailModal.type === 'kpi_receivables' && (() => {
                const unpaidList = allInvoicesRaw.filter(inv => {
                  if (inv.status === 'paid' || inv.status === 'normal') return false;
                  const paid = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : 0;
                  const due = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : Math.max(0, (Number(inv.total) || 0) - paid);
                  return due > 0 || inv.status === 'unpaid' || inv.status === 'overdue';
                }).reverse();

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2.5 bg-slate-900 border border-slate-800 p-3.5 rounded-xl text-center">
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Unpaid Invoices</p>
                        <p className="text-white text-sm font-extrabold">{unpaidList.length}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Pending Due</p>
                        <p className="text-amber-400 text-sm font-black">{formatMoney(stats.pendingReceivables ?? 0)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-slate-500 uppercase font-black">Collected Total</p>
                        <p className="text-emerald-400 text-sm font-black">{formatMoney(stats.collectedSales ?? stats.totalSales)}</p>
                      </div>
                    </div>

                    <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-1">
                      {unpaidList.length === 0 ? (
                        <p className="text-center py-6 text-slate-500 italic">No unpaid or pending receivables found.</p>
                      ) : (
                        unpaidList.map(inv => {
                          const paid = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : 0;
                          const due = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : Math.max(0, inv.total - paid);
                          return (
                            <div
                              key={inv.id}
                              onClick={() => openDetailModal('invoice', inv)}
                              className="bg-slate-900/50 hover:bg-slate-950 border border-slate-850 rounded-xl p-3 flex justify-between items-center gap-3 hover:border-amber-500/40 cursor-pointer transition"
                            >
                              <div className="space-y-0.5 min-w-0 flex-1">
                                <p className="font-extrabold text-white text-xs flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950 border border-white/10 text-indigo-300">{inv.invoiceNumber}</span>
                                  <span className="truncate">{inv.customerName}</span>
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  Total: {formatMoney(inv.total)} • Paid: {formatMoney(paid)} • Due: {inv.dueDate || inv.date}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openQuickPay(inv);
                                  }}
                                  className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1"
                                  title="Receive partial or full dues on this invoice"
                                >
                                  <Wallet className="w-3 h-3" />
                                  <span>+ Partial Pay</span>
                                </button>
                                <div className="text-right">
                                  <p className="text-amber-400 font-black font-mono text-xs">{formatMoney(due)}</p>
                                  <span className="text-[9px] uppercase font-bold text-amber-300">{inv.status}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-slate-850/40">
                      <button
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('invoices');
                        }}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer transition text-xs"
                      >
                        Manage & Collect Invoices
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Type 8: Best Seller individual analytics details */}
              {detailModal.type === 'best_seller' && (() => {
                const { item, product } = detailModal.data;
                const totalIncome = item.revenue;
                const estMargin = product ? (product.price - product.cost) * item.quantity : 0;
                
                return (
                  <div className="space-y-4">
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl space-y-4 font-sans">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">🏆</span>
                        <div>
                          <p className="text-yellow-500 font-mono text-[9px] uppercase tracking-wider font-extrabold bg-yellow-950/40 px-2 py-0.5 rounded border border-yellow-900 w-max">TOP PRODUCT</p>
                          <h4 className="text-white text-base font-black mt-1">{item.name}</h4>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="bg-slate-950/50 p-3 rounded-lg border border-slate-850">
                          <p className="text-[10px] text-slate-500 uppercase font-black">Units Sold on Ledger</p>
                          <p className="text-indigo-400 font-black text-xl mt-1">{item.quantity} Units</p>
                        </div>
                        <div className="bg-slate-950/50 p-3 rounded-lg border border-slate-850">
                          <p className="text-[10px] text-slate-500 uppercase font-black font-semibold">Grand Income Contribution</p>
                          <p className="text-[#10b981] font-black text-xl mt-1">{formatMoney(totalIncome)}</p>
                        </div>
                      </div>

                      {product ? (
                        <div className="border-t border-slate-800 pt-3 space-y-3">
                          <p className="text-slate-500 text-[9.5px] uppercase font-bold text-slate-400">PRODUCT UNIT ATTRIBUTES:</p>
                          <div className="grid grid-cols-3 gap-2.5 text-center text-[11px] text-slate-300">
                            <div className="bg-slate-950 p-2 rounded border border-slate-900">
                              <span>Unit Cost: <strong>{formatMoney(product.cost)}</strong></span>
                            </div>
                            <div className="bg-slate-950 p-2 rounded border border-slate-900">
                              <span>Retail Price: <strong>{formatMoney(product.price)}</strong></span>
                            </div>
                            <div className="bg-slate-950 p-2 rounded border border-slate-900">
                              <span>Margin: <strong className="text-emerald-400">+{formatMoney(product.price - product.cost)}</strong></span>
                            </div>
                          </div>

                          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-850 space-y-1 text-slate-400">
                            <p className="text-[10px] uppercase font-bold text-yellow-505">🏆 Net Cash Inflow Contribution:</p>
                            <p className="text-[11.5px] leading-relaxed">
                              This top-selling list item contributed an estimated total gross profit surplus surplus of <strong className="text-white font-mono">{formatMoney(estMargin)}</strong> towards your active multi-tenant space ledger statement balance!
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-yellow-950/20 border border-yellow-900/30 p-3 rounded-xl text-yellow-450 text-[11px]">
                          ⚠️ Note: Core catalog attributes have evolved since invoice logs were completed. Unit cost parameters are unavailable.
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button 
                        onClick={() => {
                          setDetailModal(null);
                          onNavigate('inventory');
                        }} 
                        className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-indigo-400 rounded-xl font-bold cursor-pointer transition text-xs flex items-center gap-1"
                      >
                        Warehouse Management desk <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-900 border-t border-slate-850 text-right flex justify-between items-center text-[10.5px] text-slate-500">
              <span className="font-mono text-slate-550 font-semibold uppercase">OMNI-SUITE Isolated Multi-tenant system</span>
              <button 
                onClick={() => setDetailModal(null)} 
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-lg hover:text-white transition duration-150 cursor-pointer font-bold border border-slate-700"
              >
                {t.close || 'Close'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Quick Partial Receivable Payment Modal */}
      {quickPayState && (() => {
        const inv = quickPayState.invoice;
        const total = Math.max(0, Number(inv.total) || 0);
        const prevPaid = inv.status === 'paid' ? total : Math.min(total, Math.max(0, Number(inv.amountPaid) || 0));
        const remaining = Math.max(0, Math.round((total - prevPaid) * 100) / 100);
        const entering = Math.max(0, parseFloat(quickPayState.amountInput) || 0);
        const projectedPaid = Math.min(total, Math.round((prevPaid + entering) * 100) / 100);
        const projectedDue = Math.max(0, Math.round((total - projectedPaid) * 100) / 100);

        return (
          <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={() => setQuickPayState(null)} />
            <form
              onSubmit={handleQuickPaySubmit}
              className="relative z-10 w-full max-w-md bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      {activeLang === 'ur' ? 'مزید جزوی رقم وصول کریں' : 'Receive Partial / Additional Receivable'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      #{inv.invoiceNumber} • {inv.customerName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickPayState(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center">
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Total</span>
                  <span className="font-mono font-bold text-white text-xs">{formatMoney(total)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Paid</span>
                  <span className="font-mono font-bold text-emerald-400 text-xs">{formatMoney(prevPaid)}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Due</span>
                  <span className="font-mono font-black text-amber-400 text-xs">{formatMoney(remaining)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-300">
                    {activeLang === 'ur' ? `وصول شدہ رقم (${symbol}) *` : `Amount Received (${symbol}) *`}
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
                        onClick={() => setQuickPayState(prev => prev ? { ...prev, amountInput: String(preset.val), error: undefined } : null)}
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
                  value={quickPayState.amountInput}
                  onChange={(e) => setQuickPayState(prev => prev ? { ...prev, amountInput: e.target.value, error: undefined } : null)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Date</label>
                  <input
                    type="date"
                    required
                    value={quickPayState.date}
                    onChange={(e) => setQuickPayState(prev => prev ? { ...prev, date: e.target.value } : null)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Method</label>
                  <select
                    value={quickPayState.method}
                    onChange={(e) => setQuickPayState(prev => prev ? { ...prev, method: e.target.value as any } : null)}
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
                  placeholder="e.g. Partial installment received"
                  value={quickPayState.note}
                  onChange={(e) => setQuickPayState(prev => prev ? { ...prev, note: e.target.value } : null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="flex justify-between items-center bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-[11px]">
                <span className="text-emerald-400 font-bold">New Paid: <strong className="font-mono">{formatMoney(projectedPaid)}</strong></span>
                <span className="text-amber-400 font-bold">New Due: <strong className="font-mono">{formatMoney(projectedDue)}</strong></span>
              </div>

              {quickPayState.error && (
                <p className="text-[11px] text-rose-400 font-semibold">{quickPayState.error}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setQuickPayState(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold transition cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  {activeLang === 'ur' ? 'وصولی محفوظ کریں' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Wipe Data Safety Check Portal */}
      <ConfirmModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onConfirm={handleResetConfirm}
        title={activeLang === 'ur' ? `صرف "${user.companyName}" کا ڈیٹا ری سیٹ کریں؟` : `Reset Only "${user.companyName}"?`}
        message={
          activeLang === 'ur'
            ? `یہ عمل صرف آپ کے ٹیننٹ (${user.companyName} - ID: ${user.id}) کے کسٹمرز، پروڈکٹس، سیلز، خریداری، اخراجات اور انوائسز کو صاف کرے گا۔ کسی دوسرے ٹیننٹ یا اکاؤنٹ کا ڈیٹا حذف نہیں ہوگا۔`
            : `This will permanently delete customers, products, sales, purchases, expenses, and invoices ONLY for your tenant "${user.companyName}" (${user.id}). All other tenants remain completely safe and untouched.`
        }
        confirmText={t.resetLedger || 'Reset Ledger'}
        language={activeLang}
      />

      {dashboardPdfState && (
        <FullScreenPdfPreview
          pdfPayload={dashboardPdfState.payload}
          title={dashboardPdfState.title}
          subtitle={dashboardPdfState.subtitle}
          language={activeLang}
          pdfLanguage={dashboardPdfState.pdfLanguage}
          onChangePdfLanguage={switchDashboardPdfLanguage}
          onBack={closeDashboardProfitLossPdf}
          onDownload={() => {
            const { doc } = buildFreshDashboardPdfDoc(dashboardPdfState.pdfLanguage);
            saveOrPreviewPdf(doc, dashboardPdfState.payload.filename);
          }}
          shareContext={{
            documentType: 'dashboard',
            invoiceNumber: dashboardPdfState.title,
            customerName: user.companyName,
            companyName: user.companyName,
            currency: user.currency,
            totalFormatted: dashboardPdfState.totalSalesFormatted,
            paidFormatted: dashboardPdfState.totalExpensesFormatted,
            balanceFormatted: dashboardPdfState.netProfitFormatted,
            isNormalInvoice: false,
          }}
        />
      )}
    </motion.div>
  );
}
