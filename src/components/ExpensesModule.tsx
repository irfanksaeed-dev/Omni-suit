import React, { useState, useEffect } from 'react';
import { UserTenant, Expense, Language } from '../types';
import { translations, currencySymbols } from '../translations';
import { getExpenses, addExpense, editExpense, deleteExpense, recordExpensePartialPayment, pushServerSync } from '../db';
import {
  buildExpensePdfDoc,
  buildExpensesSummaryPdfDoc,
  createPdfPreviewPayload,
  getExpensePaymentAmounts,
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
  User,
  DollarSign,
  Filter,
  CreditCard,
  FileText,
  Eye,
  Edit3,
  Share2,
  Download,
  CheckCircle2,
  X,
  Phone,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import ConfirmModal from './ConfirmModal';
import FullScreenPdfPreview from './FullScreenPdfPreview';

interface ExpensesModuleProps {
  user: UserTenant;
  onRefreshStats: () => void;
}

export default function ExpensesModule({ user, onRefreshStats }: ExpensesModuleProps) {
  const t = translations[user.language] || translations.en;
  const symbol = currencySymbols[user.currency] || '$';
  const isUr = user.language === 'ur';

  const [expenses, setExpenses] = useState<Expense[]>(() => getExpenses(user.id));
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'partial' | 'unpaid' | 'pending'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [partialPayExpense, setPartialPayExpense] = useState<{
    expense: Expense;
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
    expense?: Expense;
  } | null>(null);

  // Form fields
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [description, setDescription] = useState('');
  const [recipient, setRecipient] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid' | 'pending'>('paid');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'bank' | 'other'>('cash');

  const handleRefresh = () => {
    const list = getExpenses(user.id);
    setExpenses(list);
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

  const anyOverlayOpen = showAddModal || !!detailExpenseId || !!pdfPreviewState || !!partialPayExpense || deleteId !== null;
  useEffect(() => {
    if (!anyOverlayOpen) return;
    return lockBackgroundScroll();
  }, [anyOverlayOpen]);

  const openPartialPayModal = (exp: Expense) => {
    setPartialPayExpense({
      expense: exp,
      amountInput: '',
      method: exp.paymentMethod || 'cash',
      date: new Date().toISOString().split('T')[0],
      note: '',
    });
  };

  const handleSavePartialPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialPayExpense) return;
    const amts = getExpensePaymentAmounts(partialPayExpense.expense);
    const amt = parseFloat(partialPayExpense.amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPartialPayExpense(prev => prev ? { ...prev, error: isUr ? 'براہ کرم 0 سے زیادہ درست رقم درج کریں۔' : 'Enter a valid amount greater than 0.' } : null);
      return;
    }
    if (amt > amts.balanceDue + 0.01) {
      setPartialPayExpense(prev => prev ? { ...prev, error: isUr ? `رقم بقایا واجب الادا (${formatMoney(amts.balanceDue)}) سے زیادہ نہیں ہو سکتی۔` : `Cannot exceed balance due (${formatMoney(amts.balanceDue)}).` } : null);
      return;
    }
    recordExpensePartialPayment(
      user.id,
      partialPayExpense.expense.id,
      amt,
      partialPayExpense.method,
      partialPayExpense.date,
      partialPayExpense.note
    );
    pushServerSync().catch(() => {});
    setPartialPayExpense(null);
    handleRefresh();
  };

  const resetForm = () => {
    setEditingExpense(null);
    setAmount('');
    setRecipient('');
    setRecipientPhone('');
    setDescription('');
    setDate(new Date().toISOString().split('T')[0]);
    setCategory('Operations');
    setPaymentStatus('paid');
    setAmountPaidInput('');
    setPaymentMethod('cash');
  };

  const openAddExpenseModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const openEditExpenseModal = (exp: Expense) => {
    const amts = getExpensePaymentAmounts(exp);
    setEditingExpense(exp);
    setRecipient(exp.recipient || '');
    setRecipientPhone(exp.recipientPhone || '');
    setAmount(String(exp.amount || 0));
    setCategory(exp.category || 'Operations');
    setDescription(exp.description || '');
    setDate(exp.date || new Date().toISOString().split('T')[0]);
    setPaymentStatus(amts.status);
    setAmountPaidInput(amts.status === 'partial' ? String(amts.amountPaid) : '');
    setPaymentMethod(exp.paymentMethod || 'cash');
    setDetailExpenseId(null);
    setShowAddModal(true);
  };

  const computedTotalAmount = Math.max(0, parseFloat(amount) || 0);
  const computedPaidAmount = (() => {
    if (paymentStatus === 'paid') return computedTotalAmount;
    if (paymentStatus === 'partial') {
      const parsed = Math.max(0, parseFloat(amountPaidInput) || 0);
      return Math.min(computedTotalAmount, parsed);
    }
    return 0;
  })();
  const computedBalanceDue = Math.max(0, computedTotalAmount - computedPaidAmount);

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const totalAmt = parseFloat(amount);
    if (!amount || isNaN(totalAmt) || totalAmt <= 0 || !recipient.trim()) return;

    let finalStatus = paymentStatus;
    let finalPaid = 0;
    if (paymentStatus === 'paid') {
      finalPaid = totalAmt;
    } else if (paymentStatus === 'partial') {
      finalPaid = Math.min(totalAmt, Math.max(0, parseFloat(amountPaidInput) || 0));
      if (finalPaid >= totalAmt && totalAmt > 0) {
        finalStatus = 'paid';
      } else if (finalPaid <= 0) {
        finalStatus = 'unpaid';
      }
    }
    const finalDue = Math.max(0, totalAmt - finalPaid);

    if (editingExpense) {
      editExpense(user.id, {
        ...editingExpense,
        amount: totalAmt,
        amountPaid: finalPaid,
        balanceDue: finalDue,
        paymentStatus: finalStatus,
        paymentMethod,
        category,
        description: description.trim(),
        recipient: recipient.trim(),
        recipientPhone: recipientPhone.trim() || undefined,
        date,
      });
    } else {
      addExpense(user.id, {
        amount: totalAmt,
        amountPaid: finalPaid,
        balanceDue: finalDue,
        paymentStatus: finalStatus,
        paymentMethod,
        category,
        description: description.trim(),
        recipient: recipient.trim(),
        recipientPhone: recipientPhone.trim() || undefined,
        date,
      });
    }

    pushServerSync().catch(() => {});
    resetForm();
    setShowAddModal(false);
    handleRefresh();
  };

  const handleMarkFullyPaid = (exp: Expense) => {
    const totalAmt = Math.max(0, Number(exp.amount) || 0);
    editExpense(user.id, {
      ...exp,
      paymentStatus: 'paid',
      amountPaid: totalAmt,
      balanceDue: 0,
      paymentMethod: exp.paymentMethod || 'cash',
    });
    pushServerSync().catch(() => {});
    handleRefresh();
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
  };

  const categories = [
    'Operations',
    'Marketing',
    'Salaries',
    'Rent',
    'Utilities',
    'Inventory Purchase',
    'Other',
  ];

  const getExpenseCode = (exp: Expense) => {
    return `EXP-${(exp.id || '').replace(/^exp-/i, '').substring(0, 6).toUpperCase()}`;
  };

  const formatMoney = (val: number) => {
    return `${symbol} ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const openSingleExpensePdf = (exp: Expense) => {
    try {
      const doc = buildExpensePdfDoc({
        expense: exp,
        tenant: user,
        showLogo: true,
        language: user.language,
      });
      const code = getExpenseCode(exp);
      const payload = createPdfPreviewPayload(doc, `Expense_${code}.pdf`);
      setPdfPreviewState((prev) => {
        if (prev?.payload.blobUrl) {
          try {
            URL.revokeObjectURL(prev.payload.blobUrl);
          } catch {}
        }
        return {
          payload,
          pdfLanguage: user.language,
          title: `${getPdfLabels(user.language).expenseDetailsTitle} #${code}`,
          subtitle: `${exp.recipient} • ${exp.category}`,
          expense: exp,
        };
      });
    } catch (err) {
      console.error('Failed to open Expense PDF preview:', err);
    }
  };

  const downloadSingleExpensePdf = (exp: Expense, langOverride?: Language) => {
    try {
      const doc = buildExpensePdfDoc({
        expense: exp,
        tenant: user,
        showLogo: true,
        language: langOverride || user.language,
      });
      const code = getExpenseCode(exp);
      saveOrPreviewPdf(doc, `Expense_${code}.pdf`);
    } catch (err) {
      console.error('Failed to download Expense PDF:', err);
    }
  };

  const filteredExpenses = expenses.filter((exp) => {
    const q = searchTerm.toLowerCase();
    const amts = getExpensePaymentAmounts(exp);
    const matchesSearch =
      !q ||
      exp.recipient.toLowerCase().includes(q) ||
      (exp.recipientPhone && exp.recipientPhone.toLowerCase().includes(q)) ||
      (exp.description && exp.description.toLowerCase().includes(q)) ||
      exp.category.toLowerCase().includes(q) ||
      exp.id.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === 'all' || exp.category === categoryFilter;
    const matchesStatus = statusFilter === 'all' || amts.status === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const openSummaryExpensesPdf = () => {
    try {
      const targetList = filteredExpenses.length > 0 ? filteredExpenses : expenses;
      const catPart = categoryFilter === 'all' ? 'All Categories' : categoryFilter;
      const statPart =
        statusFilter === 'all'
          ? 'All Statuses'
          : statusFilter === 'partial'
          ? 'Partial Paid'
          : statusFilter.toUpperCase();
      const filterName = `${catPart} • ${statPart}`;
      const doc = buildExpensesSummaryPdfDoc({
        expenses: targetList,
        tenant: user,
        filterLabel: filterName,
        language: user.language,
      });
      const payload = createPdfPreviewPayload(doc, `Expenses_Report_${new Date().toISOString().split('T')[0]}.pdf`);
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
          title: `${getPdfLabels(user.language).expenseStatementTitle} PDF`,
          subtitle: `${targetList.length} Record(s) • ${filterName}`,
        };
      });
    } catch (err) {
      console.error('Failed to open Expenses summary PDF:', err);
    }
  };

  const switchExpensePdfLanguage = (nextLang: Language) => {
    if (!pdfPreviewState) return;
    try {
      if (pdfPreviewState.expense) {
        const exp = pdfPreviewState.expense;
        const code = getExpenseCode(exp);
        const doc = buildExpensePdfDoc({
          expense: exp,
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
            title: `${getPdfLabels(nextLang).expenseDetailsTitle} #${code}`,
          };
        });
      } else {
        const targetList = filteredExpenses.length > 0 ? filteredExpenses : expenses;
        const doc = buildExpensesSummaryPdfDoc({
          expenses: targetList,
          tenant: user,
          filterLabel: pdfPreviewState.filterLabel,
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
            title: `${getPdfLabels(nextLang).expenseStatementTitle} PDF`,
          };
        });
      }
    } catch (err) {
      console.error('Failed to switch Expense PDF language:', err);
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

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'Salaries':
        return 'bg-purple-950/40 text-purple-400 border border-purple-500/30';
      case 'Rent':
        return 'bg-indigo-950/40 text-indigo-400 border border-indigo-500/30';
      case 'Marketing':
        return 'bg-cyan-950/40 text-cyan-400 border border-cyan-500/30';
      case 'Utilities':
        return 'bg-amber-950/40 text-amber-400 border border-amber-500/30';
      case 'Inventory Purchase':
        return 'bg-rose-950/40 text-rose-400 border border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border border-slate-700';
    }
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

  const summaryStats = expenses.reduce(
    (acc, exp) => {
      const amts = getExpensePaymentAmounts(exp);
      acc.totalAmount += amts.totalAmount;
      acc.totalPaid += amts.amountPaid;
      acc.totalDue += amts.balanceDue;
      if (amts.status === 'partial') acc.partialCount += 1;
      return acc;
    },
    { totalAmount: 0, totalPaid: 0, totalDue: 0, partialCount: 0 }
  );

  const filteredSummaryStats = filteredExpenses.reduce(
    (acc, exp) => {
      const amts = getExpensePaymentAmounts(exp);
      acc.totalAmount += amts.totalAmount;
      acc.totalPaid += amts.amountPaid;
      acc.totalDue += amts.balanceDue;
      return acc;
    },
    { totalAmount: 0, totalPaid: 0, totalDue: 0 }
  );

  const detailExpense = detailExpenseId ? expenses.find((e) => e.id === detailExpenseId) || null : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-indigo-400" />
            {t.expenses}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isUr
              ? 'اخراجات، جزوی ادائیگی (Partial Paid) اور تفصیلی PDF واؤچر دیکھیں و شیئر کریں۔'
              : 'Control operational overhead outlays, track partial payments, and view or share PDF expense vouchers.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {expenses.length > 0 && (
            <button
              type="button"
              onClick={openSummaryExpensesPdf}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 hover:text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition cursor-pointer shadow"
              title={isUr ? 'تمام اخراجات PDF میں دیکھیں یا شیئر کریں' : 'View or Share Expenses Statement PDF'}
            >
              <FileText className="w-4 h-4 text-indigo-400" />
              <span>{isUr ? 'PDF دیکھیں / شیئر' : 'Expenses PDF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddExpenseModal}
            className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer shadow-lg"
          >
            <Plus className="w-4 h-4" />
            {t.addExpense}
          </button>
        </div>
      </div>

      {/* Expense Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {isUr ? 'کل اخراجات (Total)' : 'Total Expenses'}
          </span>
          <span className="text-lg font-black text-white font-mono mt-1 block">{formatMoney(summaryStats.totalAmount)}</span>
        </div>
        <div className="bg-slate-900/50 border border-emerald-500/20 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
            {isUr ? 'کل ادا شدہ رقم (Paid)' : 'Amount Paid'}
          </span>
          <span className="text-lg font-black text-emerald-300 font-mono mt-1 block">{formatMoney(summaryStats.totalPaid)}</span>
        </div>
        <div className="bg-slate-900/50 border border-rose-500/20 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block">
            {isUr ? 'بقایا واجب الادا (Due)' : 'Balance Due'}
          </span>
          <span className="text-lg font-black text-rose-300 font-mono mt-1 block">{formatMoney(summaryStats.totalDue)}</span>
        </div>
        <div className="bg-slate-900/50 border border-sky-500/25 rounded-2xl p-4">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 block">
            {isUr ? 'جزوی ادا شدہ (Partial)' : 'Partial Paid Entries'}
          </span>
          <span className="text-lg font-black text-sky-300 font-mono mt-1 block">
            {summaryStats.partialCount} / {expenses.length}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-slate-900/40 border border-slate-850 p-4 rounded-xl grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Search */}
        <div className="md:col-span-5 relative">
          <Search className={`absolute top-3 w-4 h-4 text-slate-400 ${isRtl ? 'left-3' : 'right-3'}`} />
          <input
            type="text"
            placeholder={`${t.search} (recipient, phone, notes...)`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white outline-none focus:border-indigo-500 transition"
          />
        </div>

        {/* Category Filter */}
        <div className="md:col-span-3 flex items-center gap-2">
          <Filter className="w-4 h-4 text-indigo-400 shrink-0" />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none cursor-pointer"
          >
            <option value="all">{t.all} Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {t[`category${cat.replace(/\s+/g, '')}`] || cat}
              </option>
            ))}
          </select>
        </div>

        {/* Payment Status Filter */}
        <div className="md:col-span-4 flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none cursor-pointer"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Settled / Paid</option>
            <option value="partial">Partial Paid (جزوی ادائیگی)</option>
            <option value="unpaid">Unpaid / Due</option>
            <option value="pending">Pending Settlement</option>
          </select>
        </div>
      </div>

      {/* Grid List representation */}
      <div className="bg-slate-900/20 rounded-2xl border border-slate-850 overflow-hidden shadow-xl">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/60 text-slate-400 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-5 py-4">{t.date} / Ref</th>
                <th className="px-5 py-4">{t.recipient}</th>
                <th className="px-5 py-4">{t.category} &amp; Notes</th>
                <th className="px-5 py-4">Total / Paid / Due</th>
                <th className="px-5 py-4">Status &amp; Method</th>
                <th className="px-5 py-4 text-right">Actions &amp; PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 italic text-slate-500">
                    No matching expenses logged yet.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => {
                  const amts = getExpensePaymentAmounts(exp);
                  return (
                    <tr
                      key={exp.id}
                      onClick={() => setDetailExpenseId(exp.id)}
                      className="hover:bg-slate-800/30 transition cursor-pointer"
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="font-mono text-indigo-400 block text-[10px] uppercase tracking-wide font-extrabold">
                          #{getExpenseCode(exp)}
                        </span>
                        <span className="text-slate-400 flex items-center gap-1 mt-0.5 font-mono">
                          <Calendar className="w-3 h-3" /> {exp.date}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-bold text-white whitespace-nowrap flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate max-w-[160px]">{exp.recipient}</span>
                        </div>
                        {exp.recipientPhone && (
                          <span className="text-[10px] text-emerald-400 font-mono block mt-0.5 pl-5">
                            {exp.recipientPhone}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 max-w-xs">
                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold inline-block ${getCategoryColor(exp.category)}`}>
                          {t[`category${exp.category.replace(/\s+/g, '')}`] || exp.category}
                        </span>
                        <p className="text-[11px] text-slate-400 truncate mt-1" title={exp.description}>
                          {exp.description || '-'}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-mono whitespace-nowrap">
                        <span className="font-black text-rose-300 block">{formatMoney(amts.totalAmount)}</span>
                        {(amts.status === 'partial' || amts.balanceDue > 0) && (
                          <div className="text-[10px] space-y-0.5 mt-0.5">
                            <span className="text-emerald-400 block">Paid: {formatMoney(amts.amountPaid)}</span>
                            <span className="text-rose-400 font-bold block">Due: {formatMoney(amts.balanceDue)}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap space-y-1">
                        <span className={`px-2.5 py-0.5 rounded text-[9px] uppercase font-bold inline-block text-center ${getStatusColor(amts.status)}`}>
                          {getStatusLabel(amts.status)}
                        </span>
                        <span className="text-[9px] text-slate-400 capitalize block font-mono text-center max-w-[82px] bg-slate-950 py-0.5 rounded border border-slate-900">
                          {exp.paymentMethod || 'cash'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {amts.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => openPartialPayModal(exp)}
                              className="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                              title="Record Partial / Additional Payment"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>+ Pay</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openSingleExpensePdf(exp)}
                            className="px-2.5 py-1.5 bg-indigo-950/70 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-300 hover:text-white rounded-lg text-[10px] font-bold uppercase transition flex items-center gap-1 cursor-pointer"
                            title="View & Share Expense Detail PDF"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDetailExpenseId(exp.id)}
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
                            title="View Full Expense Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditExpenseModal(exp)}
                            className="p-1.5 bg-slate-900 hover:bg-amber-950/70 border border-slate-800 hover:border-amber-500/40 text-amber-300 rounded-lg transition cursor-pointer"
                            title="Edit Expense / Update Partial Payment"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(exp.id)}
                            className="p-1.5 hover:bg-rose-500/10 hover:text-rose-400 text-rose-400 rounded-lg transition cursor-pointer"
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

        {/* Mobile View card layout */}
        <div className="block md:hidden divide-y divide-slate-800/80">
          {filteredExpenses.length === 0 ? (
            <div className="p-8 text-center italic text-slate-500 text-xs">No matching expenses found.</div>
          ) : (
            filteredExpenses.map((exp) => {
              const amts = getExpensePaymentAmounts(exp);
              return (
                <div
                  key={exp.id}
                  onClick={() => setDetailExpenseId(exp.id)}
                  className="p-4 bg-slate-950/20 hover:bg-slate-900/40 flex flex-col gap-2.5 cursor-pointer transition"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-indigo-400 font-bold">#{getExpenseCode(exp)}</span>
                        <span className="text-[10px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                          {exp.date}
                        </span>
                      </div>
                      <h4 className="font-extrabold text-white text-sm mt-1">{exp.recipient}</h4>
                      {exp.recipientPhone && (
                        <span className="text-[10px] font-mono text-emerald-400 block">{exp.recipientPhone}</span>
                      )}
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="font-black text-rose-300 text-sm block">{formatMoney(amts.totalAmount)}</span>
                      {(amts.status === 'partial' || amts.balanceDue > 0) && (
                        <div className="text-[10px] space-y-0.5 mt-0.5">
                          <span className="text-emerald-400 block">Paid: {formatMoney(amts.amountPaid)}</span>
                          <span className="text-rose-400 font-bold block">Due: {formatMoney(amts.balanceDue)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2">{exp.description || 'No notes field provided'}</p>

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-900">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold ${getCategoryColor(exp.category)}`}>
                        {t[`category${exp.category.replace(/\s+/g, '')}`] || exp.category}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold ${getStatusColor(amts.status)}`}>
                        {getStatusLabel(amts.status)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {amts.balanceDue > 0 && (
                        <button
                          type="button"
                          onClick={() => openPartialPayModal(exp)}
                          className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Wallet className="w-3 h-3" />
                          <span>+ Pay</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openSingleExpensePdf(exp)}
                        className="px-2.5 py-1 bg-indigo-950/70 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-300 hover:text-white rounded-lg text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditExpenseModal(exp)}
                        className="p-1.5 bg-slate-900 border border-slate-800 text-amber-300 rounded-lg cursor-pointer"
                        title="Edit / Pay"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(exp.id)}
                        className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Expense Detail Modal (with View & Share PDF / Download / Edit / Mark Full Paid) */}
      {detailExpense && (() => {
        const amts = getExpensePaymentAmounts(detailExpense);
        const code = getExpenseCode(detailExpense);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 animate-fade-in">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setDetailExpenseId(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-slate-900 border border-indigo-500/35 rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 relative z-10 text-xs text-slate-300 space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div>
                  <span className="text-[10px] font-mono font-bold text-indigo-400 uppercase tracking-wider">
                    Expense Voucher #{code}
                  </span>
                  <h3 className="text-base font-black text-white mt-0.5">{detailExpense.recipient}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Category: <strong className="text-slate-200">{detailExpense.category}</strong> • Date: {detailExpense.date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailExpenseId(null)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Category</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold inline-block mt-1 ${getCategoryColor(detailExpense.category)}`}>
                    {t[`category${detailExpense.category.replace(/\s+/g, '')}`] || detailExpense.category}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Payment Status</span>
                  <span className={`px-2.5 py-0.5 rounded text-[10px] uppercase font-bold inline-block mt-1 ${getStatusColor(amts.status)}`}>
                    {getStatusLabel(amts.status)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Voucher Date</span>
                  <span className="text-slate-200 font-mono">{detailExpense.date}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-slate-500 block font-bold">Method</span>
                  <span className="text-slate-200 uppercase font-mono">{detailExpense.paymentMethod || 'cash'}</span>
                </div>
                {detailExpense.recipientPhone && (
                  <div className="col-span-2 pt-1 border-t border-slate-800/80 flex items-center gap-1.5 text-emerald-400 font-mono">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{detailExpense.recipientPhone}</span>
                  </div>
                )}
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-2 font-mono">
                <div className="flex justify-between text-slate-300">
                  <span>Total Expense Amount</span>
                  <strong className="text-white text-sm">{formatMoney(amts.totalAmount)}</strong>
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

              {detailExpense.description && (
                <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Description / Notes</span>
                  {detailExpense.description}
                </div>
              )}

              {amts.status !== 'paid' && amts.balanceDue > 0.005 && detailExpense.paymentHistory && detailExpense.paymentHistory.length > 0 && (
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Payment Installments ({detailExpense.paymentHistory.length})
                  </span>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {detailExpense.paymentHistory.map((inst) => (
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
                  onClick={() => openSingleExpensePdf(detailExpense)}
                  className="flex-1 min-w-[140px] py-2.5 px-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isUr ? 'PDF دیکھیں اور شیئر کریں' : 'View & Share PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadSingleExpensePdf(detailExpense)}
                  className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-white/10"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>Download</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditExpenseModal(detailExpense)}
                  className="py-2.5 px-3 bg-amber-950/70 hover:bg-amber-900 text-amber-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-amber-500/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {amts.balanceDue > 0 && (
                  <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openPartialPayModal(detailExpense)}
                      className="py-2.5 px-3 bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>{isUr ? 'مزید جزوی ادائیگی کریں' : '+ Pay Partial'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkFullyPaid(detailExpense)}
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

      {/* Add / Edit Expenses Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 animate-fade-in">
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowAddModal(false)} />

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full p-6 relative overflow-hidden text-xs text-slate-300 flex flex-col max-h-[92vh]"
          >
            <div className="flex items-center justify-between mb-4 shrink-0">
              <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                <CreditCard className="w-5 h-5 text-indigo-400" />
                {editingExpense ? 'Edit Expense & Payment' : t.addExpense}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-4 overflow-y-auto pr-1 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 block">{t.recipient} / Vendor *</label>
                  <input
                    type="text"
                    required
                    placeholder="Utility Co. / Supplier / Staff"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400 block">Phone (For WhatsApp PDF)</label>
                  <input
                    type="text"
                    placeholder="+92 300 1234567"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 font-mono outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 block">Amount ({symbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="0.01"
                    placeholder="250.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 font-mono outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400 block">{t.category}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white outline-none cursor-pointer"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {t[`category${cat.replace(/\s+/g, '')}`] || cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-400 block">{t.date} *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2.5 text-white outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide">
                  Payment Settlement
                </span>
                <div className="grid grid-cols-4 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800/85">
                  {(['paid', 'partial', 'unpaid', 'pending'] as const).map((stat) => (
                    <button
                      key={stat}
                      type="button"
                      onClick={() => {
                        setPaymentStatus(stat);
                        if (stat === 'partial' && !amountPaidInput && computedTotalAmount > 0) {
                          setAmountPaidInput(String(Math.round(computedTotalAmount * 50) / 100));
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
                      Max: {formatMoney(computedTotalAmount)}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={computedTotalAmount > 0 ? computedTotalAmount : undefined}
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

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wide mb-0.5">
                  Payment Method
                </span>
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
                <label className="font-bold text-slate-400 block">{t.description}</label>
                <textarea
                  placeholder="Brief justification comments of this payout..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full h-20 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-white placeholder-slate-600 outline-none resize-none"
                />
              </div>

              <div className="flex gap-2.5 justify-end pt-3 border-t border-slate-800/50">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 bg-slate-850 hover:bg-slate-800 rounded-xl text-slate-300 transition font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white rounded-xl font-bold hover:shadow-lg transition cursor-pointer"
                >
                  {editingExpense ? 'Save Expense Updates' : t.addExpense}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Full-Screen Expense PDF Preview & Share */}
      {pdfPreviewState && (() => {
        const previewExp = pdfPreviewState.expense;
        const previewAmts = previewExp ? getExpensePaymentAmounts(previewExp) : null;
        return (
          <FullScreenPdfPreview
            pdfPayload={pdfPreviewState.payload}
            title={pdfPreviewState.title}
            subtitle={pdfPreviewState.subtitle}
            language={user.language}
            pdfLanguage={pdfPreviewState.pdfLanguage}
            onChangePdfLanguage={switchExpensePdfLanguage}
            onBack={closePdfPreview}
            onDownload={
              previewExp
                ? () => downloadSingleExpensePdf(previewExp, pdfPreviewState.pdfLanguage)
                : () => {
                    const targetList = filteredExpenses.length > 0 ? filteredExpenses : expenses;
                    const doc = buildExpensesSummaryPdfDoc({
                      expenses: targetList,
                      tenant: user,
                      filterLabel: pdfPreviewState.filterLabel,
                      language: pdfPreviewState.pdfLanguage,
                    });
                    saveOrPreviewPdf(doc, pdfPreviewState.payload.filename);
                  }
            }
            shareContext={
              previewExp && previewAmts
                ? {
                    documentType: 'expense',
                    invoiceNumber: getExpenseCode(previewExp),
                    customerName: previewExp.recipient,
                    customerPhone: previewExp.recipientPhone || '',
                    companyName: user.companyName,
                    currency: user.currency,
                    totalFormatted: formatMoney(previewAmts.totalAmount),
                    paidFormatted: formatMoney(previewAmts.amountPaid),
                    balanceFormatted: formatMoney(previewAmts.balanceDue),
                    isNormalInvoice: previewAmts.balanceDue <= 0,
                  }
                : {
                    documentType: 'expense',
                    invoiceNumber: 'Expenses Statement',
                    customerName: user.companyName,
                    companyName: user.companyName,
                    currency: user.currency,
                    totalFormatted: formatMoney(filteredSummaryStats.totalAmount),
                    paidFormatted: formatMoney(filteredSummaryStats.totalPaid),
                    balanceFormatted: formatMoney(filteredSummaryStats.totalDue),
                    isNormalInvoice: filteredSummaryStats.totalDue <= 0,
                  }
            }
          />
        );
      })()}

      <ConfirmModal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) {
            deleteExpense(user.id, deleteId);
            setDetailExpenseId((prev) => (prev === deleteId ? null : prev));
            setDeleteId(null);
            pushServerSync().catch(() => {});
            handleRefresh();
          }
        }}
        message="Are you sure you want to delete this expense record? This action is permanent and cannot be undone."
        language={user.language}
      />
      {/* Incremental / Additional Partial Expense Payment Modal */}
      {partialPayExpense && (() => {
        const exp = partialPayExpense.expense;
        const amts = getExpensePaymentAmounts(exp);
        const entering = Math.max(0, parseFloat(partialPayExpense.amountInput) || 0);
        const projectedPaid = Math.min(amts.totalAmount, Math.round((amts.amountPaid + entering) * 100) / 100);
        const projectedDue = Math.max(0, Math.round((amts.totalAmount - projectedPaid) * 100) / 100);

        return (
          <div className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
            <div className="absolute inset-0" onClick={() => setPartialPayExpense(null)} />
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
                      {isUr ? 'خرچ کی مزید جزوی ادائیگی کریں' : 'Record Partial / Additional Payment'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      #{getExpenseCode(exp)} • {exp.recipient}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPartialPayExpense(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-center">
                <div>
                  <span className="text-[9px] uppercase text-slate-500 font-bold block">Total Amount</span>
                  <span className="font-mono font-bold text-white text-xs">{formatMoney(amts.totalAmount)}</span>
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
                        onClick={() => setPartialPayExpense(prev => prev ? { ...prev, amountInput: String(preset.val), error: undefined } : null)}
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
                  value={partialPayExpense.amountInput}
                  onChange={(e) => setPartialPayExpense(prev => prev ? { ...prev, amountInput: e.target.value, error: undefined } : null)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={partialPayExpense.date}
                    onChange={(e) => setPartialPayExpense(prev => prev ? { ...prev, date: e.target.value } : null)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-400 text-[11px]">Method</label>
                  <select
                    value={partialPayExpense.method}
                    onChange={(e) => setPartialPayExpense(prev => prev ? { ...prev, method: e.target.value as any } : null)}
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
                  placeholder="e.g. 2nd installment paid"
                  value={partialPayExpense.note}
                  onChange={(e) => setPartialPayExpense(prev => prev ? { ...prev, note: e.target.value } : null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="flex justify-between items-center bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-[11px]">
                <span className="text-emerald-400 font-bold">New Paid: <strong className="font-mono">{formatMoney(projectedPaid)}</strong></span>
                <span className="text-rose-400 font-bold">New Due: <strong className="font-mono">{formatMoney(projectedDue)}</strong></span>
              </div>

              {partialPayExpense.error && (
                <p className="text-[11px] text-rose-400 font-semibold">{partialPayExpense.error}</p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPartialPayExpense(null)}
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
