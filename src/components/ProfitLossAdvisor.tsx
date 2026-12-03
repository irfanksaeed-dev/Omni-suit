import React, { useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Scale,
  X,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Lightbulb,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DashboardStats, Language, UserTenant } from '../types';
import { currencySymbols } from '../translations';
import { getExpenses, getInvoices, getProducts, getPurchases, getSales } from '../db';

interface ProfitLossAdvisorProps {
  user: UserTenant;
  stats: DashboardStats;
  isOpen: boolean;
  language?: Language;
  onDismissSession: () => void;
  onDisableUntilActivated: () => void;
  onNavigate: (module: string) => void;
}

interface ActionRecommendation {
  title: string;
  detail: string;
  targetModule: string;
  ctaLabel: string;
  tone: 'rose' | 'amber' | 'emerald' | 'indigo';
}

export function getProfitLossAdvisorDisabledKey(tenantId: string): string {
  return `biz_suite_pl_advisor_disabled_${tenantId}`;
}

export function isProfitLossAdvisorDisabled(tenantId: string): boolean {
  if (typeof window === 'undefined' || !tenantId) return false;
  try {
    return localStorage.getItem(getProfitLossAdvisorDisabledKey(tenantId)) === '1';
  } catch {
    return false;
  }
}

export function setProfitLossAdvisorDisabled(tenantId: string, disabled: boolean): void {
  if (typeof window === 'undefined' || !tenantId) return;
  try {
    const key = getProfitLossAdvisorDisabledKey(tenantId);
    if (disabled) {
      localStorage.setItem(key, '1');
    } else {
      localStorage.removeItem(key);
    }
  } catch {}
}

type PlTextPack = {
  lossBadge: string;
  profitBadge: string;
  breakEvenBadge: string;
  inLossTitle: (amt: string) => string;
  inProfitTitle: (amt: string) => string;
  atBreakEvenTitle: string;
  closeForNow: string;
  totalSalesLabel: string;
  invoicesAndEntries: (invs: number, direct: number) => string;
  totalExpensesLabel: string;
  expenseEntries: (cnt: number) => string;
  netLoss: string;
  netProfit: string;
  salesMinusExpenses: string;
  completeBreakdown: string;
  marginLabel: string;
  cashCollected: string;
  pendingReceivables: (unpaid: number) => string;
  totalInvoiced: string;
  purchasesLogged: (orders: number) => string;
  stockCostValue: string;
  netLossFormula: string;
  netProfitFormula: string;
  expenseByCategory: string;
  whatNext: string;
  disableUntilActivated: string;
  gotItClose: string;
  recNoDataTitle: string;
  recNoDataDetail: string;
  recCreateInvoice: string;
  recCutCostsTitle: (cat: string) => string;
  recCutCostsDetail: (exp: string, sales: string, cat: string, share: number, catAmt: string) => string;
  recReviewExpenses: string;
  recReduceExpTitle: string;
  recReduceExpDetail: (net: string) => string;
  recOpenExpenses: string;
  recThinMarginTitle: (pct: string) => string;
  recThinMarginDetail: (cat: string, share: number) => string;
  recOptimizeCosts: string;
  recCollectTitle: (amt: string) => string;
  recCollectOverdueDetail: (overdue: number, unpaid: number) => string;
  recCollectUnpaidDetail: (unpaid: number) => string;
  recCollectPayments: string;
  recRestockTitle: (cnt: number) => string;
  recOutOfStockDetail: (cnt: number, names: string) => string;
  recLowStockDetail: (names: string, hasMore: boolean) => string;
  recCheckInventory: string;
  recLowMarginTitle: (cnt: number) => string;
  recLowMarginDetail: (names: string) => string;
  recUpdatePricing: string;
  recScaleTitle: (pct: string) => string;
  recScaleDetail: string;
  recViewReports: string;
};

const PL_TEXT: Record<Language, PlTextPack> = {
  en: {
    lossBadge: 'LOSS ALERT',
    profitBadge: 'IN PROFIT',
    breakEvenBadge: 'BREAK-EVEN',
    inLossTitle: (amt) => `You are currently IN LOSS (-${amt})`,
    inProfitTitle: (amt) => `You are currently IN PROFIT (+${amt})`,
    atBreakEvenTitle: 'You are currently at BREAK-EVEN',
    closeForNow: 'Close for now',
    totalSalesLabel: 'Total Sales / Revenue',
    invoicesAndEntries: (invs, direct) => `${invs} invoices • ${direct} direct entries`,
    totalExpensesLabel: 'Total Expenses',
    expenseEntries: (cnt) => `${cnt} expense entries`,
    netLoss: 'Net Loss',
    netProfit: 'Net Profit',
    salesMinusExpenses: 'Sales minus Expenses',
    completeBreakdown: 'Complete Loss & Profit Figures',
    marginLabel: 'Margin',
    cashCollected: 'Cash / Bank Collected:',
    pendingReceivables: (unpaid) => `Pending Customer Receivables (${unpaid} unpaid):`,
    totalInvoiced: 'Total Invoiced Billed:',
    purchasesLogged: (orders) => `Purchases Logged (${orders} orders):`,
    stockCostValue: 'Current Stock Cost Value:',
    netLossFormula: 'Net Loss (Sales - Expenses):',
    netProfitFormula: 'Net Profit (Sales - Expenses):',
    expenseByCategory: 'Expense Breakdown by Category',
    whatNext: 'What You Should Work On Next',
    disableUntilActivated: "Close & Don't Show Until Re-Activated",
    gotItClose: 'Got It (Close for Now)',
    recNoDataTitle: 'Start Recording Sales & Invoices',
    recNoDataDetail: 'You have no sales or expenses logged yet. Create your first invoice or sale to calculate real-time profit and margins.',
    recCreateInvoice: 'Create Invoice',
    recCutCostsTitle: (cat) => `Cut High Costs in "${cat}"`,
    recCutCostsDetail: (exp, sales, cat, share, catAmt) => `Your expenses (${exp}) exceed your sales (${sales}). "${cat}" makes up ${share}% (${catAmt}) of total costs — review and trim this category first.`,
    recReviewExpenses: 'Review Expenses',
    recReduceExpTitle: 'Reduce Operating Expenses Immediately',
    recReduceExpDetail: (net) => `Your costs currently exceed revenue by ${net}. Audit recurring overheads and prioritize higher-margin sales.`,
    recOpenExpenses: 'Open Expenses',
    recThinMarginTitle: (pct) => `Improve Thin Net Margin (${pct}%)`,
    recThinMarginDetail: (cat, share) => `Your business is profitable, but margins are tight. Controlling "${cat}" (${share}% of expenses) will directly boost your take-home profit.`,
    recOptimizeCosts: 'Optimize Costs',
    recCollectTitle: (amt) => `Collect ${amt} in Pending Dues`,
    recCollectOverdueDetail: (overdue, unpaid) => `${overdue} overdue and ${unpaid} total unpaid invoice(s) are waiting for payment. Follow up with customers to improve cash flow.`,
    recCollectUnpaidDetail: (unpaid) => `You have ${unpaid} unpaid/partial invoice(s). Sending WhatsApp payment reminders will turn billed revenue into real cash.`,
    recCollectPayments: 'Collect Payments',
    recRestockTitle: (cnt) => `Restock ${cnt} Low/Empty Inventory Item${cnt > 1 ? 's' : ''}`,
    recOutOfStockDetail: (cnt, names) => `${cnt} item(s) are completely out of stock (${names}). Restocking prevents lost customer orders and protects revenue.`,
    recLowStockDetail: (names, hasMore) => `${names}${hasMore ? ' and others' : ''} reached minimum stock alert. Replenish soon to avoid shortages.`,
    recCheckInventory: 'Check Inventory',
    recLowMarginTitle: (cnt) => `Review Pricing on ${cnt} Low-Margin Product${cnt > 1 ? 's' : ''}`,
    recLowMarginDetail: (names) => `${names} have a profit margin below 15% (or below cost). Adjust selling prices or lower purchase cost.`,
    recUpdatePricing: 'Update Pricing',
    recScaleTitle: (pct) => `Scale Your Profitable Operations (${pct}% Margin)`,
    recScaleDetail: 'Your cash collections, expenses, and stock levels look healthy! Focus on repeat customer orders, bundle upsells, and tracking monthly P&L reports.',
    recViewReports: 'View Reports',
  },
  ur: {
    lossBadge: 'نقصان الرٹ',
    profitBadge: 'منافع میں',
    breakEvenBadge: 'برابر',
    inLossTitle: (amt) => `آپ اس وقت نقصان میں ہیں (-${amt})`,
    inProfitTitle: (amt) => `آپ اس وقت منافع میں ہیں (+${amt})`,
    atBreakEvenTitle: 'آپ کا نفع و نقصان اس وقت برابر ہے',
    closeForNow: 'ابھی بند کریں',
    totalSalesLabel: 'کل سیلز / آمدنی',
    invoicesAndEntries: (invs, direct) => `${invs} انوائسز • ${direct} براہِ راست انٹریز`,
    totalExpensesLabel: 'کل اخراجات',
    expenseEntries: (cnt) => `${cnt} اخراجات کی انٹریز`,
    netLoss: 'خالص نقصان',
    netProfit: 'خالص منافع',
    salesMinusExpenses: 'سیلز منفی اخراجات',
    completeBreakdown: 'نفع و نقصان کے مکمل اعداد و شمار',
    marginLabel: 'مارجن',
    cashCollected: 'وصول شدہ کیش / بینک:',
    pendingReceivables: (unpaid) => `کسٹمرز کے ذمے بقایا (${unpaid} غیر ادا شدہ):`,
    totalInvoiced: 'کل انوائس بلنگ:',
    purchasesLogged: (orders) => `درج شدہ خریداریاں (${orders} آرڈرز):`,
    stockCostValue: 'موجودہ اسٹاک کی لاگت:',
    netLossFormula: 'خالص نقصان (سیلز - اخراجات):',
    netProfitFormula: 'خالص منافع (سیلز - اخراجات):',
    expenseByCategory: 'کیٹیگری کے لحاظ سے اخراجات کی تفصیل',
    whatNext: 'آپ کو آگے کن چیزوں پر توجہ دینی چاہیے',
    disableUntilActivated: 'بند کریں (دوبارہ فعال کرنے تک نہ دکھائیں)',
    gotItClose: 'سمجھ گیا (بند کریں)',
    recNoDataTitle: 'سیلز اور انوائسز ریکارڈ کرنا شروع کریں',
    recNoDataDetail: 'ابھی کوئی سیلز یا اخراجات درج نہیں ہیں۔ ریئل ٹائم منافع اور مارجن دیکھنے کے لیے پہلی انوائس یا سیل بنائیں۔',
    recCreateInvoice: 'انوائس بنائیں',
    recCutCostsTitle: (cat) => `"${cat}" کے زیادہ اخراجات کم کریں`,
    recCutCostsDetail: (exp, sales, cat, share, catAmt) => `آپ کے اخراجات (${exp}) سیلز (${sales}) سے زیادہ ہیں۔ کل اخراجات کا ${share}% (${catAmt}) "${cat}" پر خرچ ہو رہا ہے — پہلے اسے کم کریں۔`,
    recReviewExpenses: 'اخراجات دیکھیں',
    recReduceExpTitle: 'فوری طور پر آپریٹنگ اخراجات کم کریں',
    recReduceExpDetail: (net) => `اس وقت آپ کے اخراجات آمدنی سے ${net} زیادہ ہیں۔ غیر ضروری اخراجات کم کریں اور زیادہ منافع والی سیلز پر توجہ دیں۔`,
    recOpenExpenses: 'اخراجات کھولیں',
    recThinMarginTitle: (pct) => `کم نیٹ مارجن (${pct}%) بہتر بنائیں`,
    recThinMarginDetail: (cat, share) => `کاروبار منافع میں ہے مگر مارجن کم ہے۔ "${cat}" (کل اخراجات کا ${share}%) کنٹرول کرنے سے خالص منافع بڑھے گا۔`,
    recOptimizeCosts: 'اخراجات بہتر بنائیں',
    recCollectTitle: (amt) => `بقایا رقم ${amt} وصول کریں`,
    recCollectOverdueDetail: (overdue, unpaid) => `${overdue} زائد المیعاد اور کل ${unpaid} غیر ادا شدہ انوائسز باقی ہیں۔ کیش فلو بہتر بنانے کے لیے کسٹمرز سے رابطہ کریں۔`,
    recCollectUnpaidDetail: (unpaid) => `${unpaid} غیر ادا شدہ یا جزوی انوائسز موجود ہیں۔ واٹس ایپ یاددہانی بھیج کر رقم وصول کریں۔`,
    recCollectPayments: 'ادائیگیاں وصول کریں',
    recRestockTitle: (cnt) => `${cnt} کم یا ختم شدہ آئٹمز کا اسٹاک پورا کریں`,
    recOutOfStockDetail: (cnt, names) => `${cnt} آئٹمز بالکل ختم ہیں (${names})۔ آرڈرز ضائع ہونے سے بچانے کے لیے فوری اسٹاک منگوائیں۔`,
    recLowStockDetail: (names, hasMore) => `${names}${hasMore ? ' اور دیگر' : ''} کم اسٹاک کی حد تک پہنچ گئے ہیں۔ جلد نیا اسٹاک شامل کریں۔`,
    recCheckInventory: 'اسٹاک چیک کریں',
    recLowMarginTitle: (cnt) => `${cnt} کم مارجن والی پراڈکٹس کی قیمت چیک کریں`,
    recLowMarginDetail: (names) => `${names} پر منافع 15% یا لاگت سے کم ہے۔ قیمتِ فروخت یا خریداری کی لاگت کا جائزہ لیں۔`,
    recUpdatePricing: 'قیمتیں اپ ڈیٹ کریں',
    recScaleTitle: (pct) => `منافع بخش کاروبار کو مزید بڑھائیں (${pct}% مارجن)`,
    recScaleDetail: 'کیش وصولی، اخراجات اور اسٹاک کی صورتحال بہترین ہے! پرانے کسٹمرز کے دوبارہ آرڈرز اور ماہانہ رپورٹس پر توجہ دیں۔',
    recViewReports: 'رپورٹس دیکھیں',
  },
  ar: {
    lossBadge: 'تنبيه خسارة',
    profitBadge: 'في ربح',
    breakEvenBadge: 'نقطة التعادل',
    inLossTitle: (amt) => `أنت حالياً في خسارة (-${amt})`,
    inProfitTitle: (amt) => `أنت حالياً في ربح (+${amt})`,
    atBreakEvenTitle: 'أنت حالياً عند نقطة التعادل',
    closeForNow: 'إغلاق الآن',
    totalSalesLabel: 'إجمالي المبيعات / الإيرادات',
    invoicesAndEntries: (invs, direct) => `${invs} فواتير • ${direct} قيود مباشرة`,
    totalExpensesLabel: 'إجمالي المصروفات',
    expenseEntries: (cnt) => `${cnt} قيود مصروفات`,
    netLoss: 'صافي الخسارة',
    netProfit: 'صافي الربح',
    salesMinusExpenses: 'المبيعات ناقص المصروفات',
    completeBreakdown: 'أرقام الأرباح والخسائر الكاملة',
    marginLabel: 'الهامش',
    cashCollected: 'النقد / البنك المحصل:',
    pendingReceivables: (unpaid) => `مستحقات العملاء المعلقة (${unpaid} غير مدفوعة):`,
    totalInvoiced: 'إجمالي الفواتير الصادرة:',
    purchasesLogged: (orders) => `المشتريات المسجلة (${orders} طلبات):`,
    stockCostValue: 'تكلفة المخزون الحالي:',
    netLossFormula: 'صافي الخسارة (المبيعات - المصروفات):',
    netProfitFormula: 'صافي الربح (المبيعات - المصروفات):',
    expenseByCategory: 'تفصيل المصروفات حسب الفئة',
    whatNext: 'الخطوات المقترحة لتحسين الأداء',
    disableUntilActivated: 'إغلاق وعدم الإظهار حتى إعادة التفعيل',
    gotItClose: 'فهمت (إغلاق مؤقت)',
    recNoDataTitle: 'ابدأ بتسجيل المبيعات والفواتير',
    recNoDataDetail: 'لم تسجل مبيعات أو مصروفات بعد. أنشئ أول فاتورة أو عملية بيع لحساب الأرباح الفورية.',
    recCreateInvoice: 'إنشاء فاتورة',
    recCutCostsTitle: (cat) => `خفض التكاليف المرتفعة في "${cat}"`,
    recCutCostsDetail: (exp, sales, cat, share, catAmt) => `مصروفاتك (${exp}) تتجاوز مبيعاتك (${sales}). تمثل "${cat}" نسبة ${share}% (${catAmt}) من التكاليف — راجع هذه الفئة أولاً.`,
    recReviewExpenses: 'مراجعة المصروفات',
    recReduceExpTitle: 'خفض المصروفات التشغيلية فوراً',
    recReduceExpDetail: (net) => `تتجاوز تكاليفك الإيرادات بمقدار ${net}. راجع النفقات المتكررة وركز على المبيعات ذات الهامش الأعلى.`,
    recOpenExpenses: 'فتح المصروفات',
    recThinMarginTitle: (pct) => `حسّن هامش الربح المنخفض (${pct}%)`,
    recThinMarginDetail: (cat, share) => `نشاطك مربح لكن الهامش ضيق. ضبط "${cat}" (${share}% من المصروفات) سيزيد صافي ربحك مباشرة.`,
    recOptimizeCosts: 'تحسين التكاليف',
    recCollectTitle: (amt) => `تحصيل ${amt} من المستحقات المعلقة`,
    recCollectOverdueDetail: (overdue, unpaid) => `توجد ${overdue} فواتير متأخرة و ${unpaid} فواتير غير مدفوعة. تابع العملاء لتعزيز السيولة النقدية.`,
    recCollectUnpaidDetail: (unpaid) => `لديك ${unpaid} فواتير غير مدفوعة/جزئية. إرسال تذكيرات واتساب سيحولها إلى نقد فعلي.`,
    recCollectPayments: 'تحصيل المدفوعات',
    recRestockTitle: (cnt) => `إعادة تزويد ${cnt} أصناف منخفضة أو نافدة`,
    recOutOfStockDetail: (cnt, names) => `${cnt} أصناف نافدة تماماً (${names}). إعادة التوريد تمنع ضياع الطلبات.`,
    recLowStockDetail: (names, hasMore) => `${names}${hasMore ? ' وغيرها' : ''} وصلت للحد الأدنى. يرجى التزويد قريباً.`,
    recCheckInventory: 'فحص المخزون',
    recLowMarginTitle: (cnt) => `مراجعة أسعار ${cnt} منتجات منخفضة الهامش`,
    recLowMarginDetail: (names) => `هامش الربح في ${names} أقل من 15%. عدّل أسعار البيع أو خفّض تكلفة الشراء.`,
    recUpdatePricing: 'تحديث الأسعار',
    recScaleTitle: (pct) => `وسّع عملياتك المربحة (هامش ${pct}%)`,
    recScaleDetail: 'التحصيل النقدي والمصروفات والمخزون في وضع صحي! ركز على طلبات العملاء المتكررة وتقارير الأرباح الشهرية.',
    recViewReports: 'عرض التقارير',
  },
  bn: {
    lossBadge: 'ক্ষতির সতর্কতা',
    profitBadge: 'লাভে আছেন',
    breakEvenBadge: 'সমতা',
    inLossTitle: (amt) => `আপনি বর্তমানে ক্ষতিতে আছেন (-${amt})`,
    inProfitTitle: (amt) => `আপনি বর্তমানে লাভে আছেন (+${amt})`,
    atBreakEvenTitle: 'আপনার আয় ও ব্যয় বর্তমানে সমান',
    closeForNow: 'এখনকার মতো বন্ধ করুন',
    totalSalesLabel: 'মোট বিক্রয় / আয়',
    invoicesAndEntries: (invs, direct) => `${invs} চালান • ${direct} সরাসরি এন্ট্রি`,
    totalExpensesLabel: 'মোট খরচ',
    expenseEntries: (cnt) => `${cnt} খরচের এন্ট্রি`,
    netLoss: 'নিট ক্ষতি',
    netProfit: 'নিট লাভ',
    salesMinusExpenses: 'বিক্রয় বিয়োগ খরচ',
    completeBreakdown: 'সম্পূর্ণ লাভ ও ক্ষতির হিসাব',
    marginLabel: 'মার্জিন',
    cashCollected: 'নগদ / ব্যাংক আদায়:',
    pendingReceivables: (unpaid) => `গ্রাহকের বকেয়া পাওনা (${unpaid} অপরিশোধিত):`,
    totalInvoiced: 'মোট বিলকৃত চালান:',
    purchasesLogged: (orders) => `নথিভুক্ত ক্রয় (${orders} অর্ডার):`,
    stockCostValue: 'বর্তমান স্টকের ক্রয়মূল্য:',
    netLossFormula: 'নিট ক্ষতি (বিক্রয় - খরচ):',
    netProfitFormula: 'নিট লাভ (বিক্রয় - খরচ):',
    expenseByCategory: 'খাত অনুযায়ী খরচের বিবরণ',
    whatNext: 'পরবর্তী করণীয় পরামর্শ',
    disableUntilActivated: 'বন্ধ করুন (পুনরায় চালু না করা পর্যন্ত দেখাবেন না)',
    gotItClose: 'বুঝেছি (বন্ধ করুন)',
    recNoDataTitle: 'বিক্রয় ও চালান রেকর্ড করা শুরু করুন',
    recNoDataDetail: 'এখনো কোনো বিক্রয় বা খরচ যুক্ত হয়নি। রিয়েল-টাইম লাভ দেখতে প্রথম চালান তৈরি করুন।',
    recCreateInvoice: 'চালান তৈরি করুন',
    recCutCostsTitle: (cat) => `"${cat}" খাতের অতিরিক্ত খরচ কমান`,
    recCutCostsDetail: (exp, sales, cat, share, catAmt) => `আপনার খরচ (${exp}) বিক্রয় (${sales}) এর চেয়ে বেশি। "${cat}" খাতে মোট খরচের ${share}% (${catAmt}) ব্যয় হচ্ছে — এটি প্রথমে কমান।`,
    recReviewExpenses: 'খরচ পর্যালোচনা',
    recReduceExpTitle: 'দ্রুত পরিচালনা ব্যয় কমান',
    recReduceExpDetail: (net) => `বর্তমানে আপনার খরচ আয়ের চেয়ে ${net} বেশি। অপ্রয়োজনীয় খরচ কমিয়ে বেশি লাভজনক বিক্রয়ে গুরুত্ব দিন।`,
    recOpenExpenses: 'খরচ খুলুন',
    recThinMarginTitle: (pct) => `কম নিট মার্জিন (${pct}%) বাড়ান`,
    recThinMarginDetail: (cat, share) => `ব্যবসা লাভে থাকলেও মার্জিন কম। "${cat}" (${share}% খরচ) নিয়ন্ত্রণ করলে নিট লাভ সরাসরি বাড়বে।`,
    recOptimizeCosts: 'খরচ নিয়ন্ত্রণ করুন',
    recCollectTitle: (amt) => `বকেয়া ${amt} সংগ্রহ করুন`,
    recCollectOverdueDetail: (overdue, unpaid) => `${overdue}টি মেয়াদোত্তীর্ণসহ মোট ${unpaid}টি অপরিশোধিত চালান রয়েছে। নগদ প্রবাহ বাড়াতে গ্রাহকদের সাথে যোগাযোগ করুন।`,
    recCollectUnpaidDetail: (unpaid) => `${unpaid}টি অপরিশোধিত/আংশিক চালান আছে। হোয়াটসঅ্যাপ রিমাইন্ডার পাঠিয়ে দ্রুত টাকা আদায় করুন।`,
    recCollectPayments: 'পেমেন্ট আদায় করুন',
    recRestockTitle: (cnt) => `${cnt}টি কম/শূন্য স্টক পণ্য পূরণ করুন`,
    recOutOfStockDetail: (cnt, names) => `${cnt}টি পণ্যের স্টক একদম শেষ (${names})। অর্ডার হারানো এড়াতে দ্রুত রিস্টক করুন।`,
    recLowStockDetail: (names, hasMore) => `${names}${hasMore ? ' এবং অন্যান্য' : ''} ন্যূনতম স্টক সীমায় পৌঁছেছে।`,
    recCheckInventory: 'স্টক দেখুন',
    recLowMarginTitle: (cnt) => `${cnt}টি কম মার্জিনের পণ্যের দাম পর্যালোচনা করুন`,
    recLowMarginDetail: (names) => `${names} পণ্যের লাভের হার ১৫% বা ক্রয়মূল্যের নিচে। বিক্রয়মূল্য বা ক্রয়খরচ সমন্বয় করুন।`,
    recUpdatePricing: 'দাম আপডেট করুন',
    recScaleTitle: (pct) => `লাভজনক কার্যক্রম আরও বাড়ান (${pct}% মার্জিন)`,
    recScaleDetail: 'নগদ আদায়, খরচ এবং স্টক সবই ভালো অবস্থায় আছে! নিয়মিত গ্রাহক এবং মাসিক রিপোর্টে মনোযোগ দিন।',
    recViewReports: 'রিপোর্ট দেখুন',
  },
  hi: {
    lossBadge: 'नुकसान अलर्ट',
    profitBadge: 'मुनाफे में',
    breakEvenBadge: 'बराबरी',
    inLossTitle: (amt) => `आप वर्तमान में नुकसान में हैं (-${amt})`,
    inProfitTitle: (amt) => `आप वर्तमान में मुनाफे में हैं (+${amt})`,
    atBreakEvenTitle: 'आपका लाभ-हानि अभी बराबरी पर है',
    closeForNow: 'अभी बंद करें',
    totalSalesLabel: 'कुल बिक्री / राजस्व',
    invoicesAndEntries: (invs, direct) => `${invs} इनवॉइस • ${direct} सीधी एंट्री`,
    totalExpensesLabel: 'कुल खर्च',
    expenseEntries: (cnt) => `${cnt} खर्च एंट्रीज`,
    netLoss: 'शुद्ध नुकसान',
    netProfit: 'शुद्ध मुनाफा',
    salesMinusExpenses: 'बिक्री घटा खर्च',
    completeBreakdown: 'लाभ और हानि का पूरा विवरण',
    marginLabel: 'मार्जिन',
    cashCollected: 'प्राप्त नकद / बैंक राशि:',
    pendingReceivables: (unpaid) => `ग्राहकों पर बकाया राशि (${unpaid} अवैतनिक):`,
    totalInvoiced: 'कुल इनवॉइस बिलिंग:',
    purchasesLogged: (orders) => `दर्ज की गई खरीदारी (${orders} ऑर्डर):`,
    stockCostValue: 'वर्तमान स्टॉक की लागत:',
    netLossFormula: 'शुद्ध नुकसान (बिक्री - खर्च):',
    netProfitFormula: 'शुद्ध मुनाफा (बिक्री - खर्च):',
    expenseByCategory: 'श्रेणी के अनुसार खर्च विवरण',
    whatNext: 'आगे आपको किन बातों पर ध्यान देना चाहिए',
    disableUntilActivated: 'बंद करें (पुनः सक्रिय करने तक न दिखाएं)',
    gotItClose: 'समझ गया (बंद करें)',
    recNoDataTitle: 'बिक्री और इनवॉइस दर्ज करना शुरू करें',
    recNoDataDetail: 'अभी तक कोई बिक्री या खर्च दर्ज नहीं है। रियल-टाइम मुनाफा देखने के लिए पहला इनवॉइस बनाएं।',
    recCreateInvoice: 'इनवॉइस बनाएं',
    recCutCostsTitle: (cat) => `"${cat}" श्रेणी में अधिक खर्च कम करें`,
    recCutCostsDetail: (exp, sales, cat, share, catAmt) => `आपके खर्च (${exp}) बिक्री (${sales}) से अधिक हैं। कुल खर्च का ${share}% (${catAmt}) "${cat}" में जा रहा है — पहले इसे कम करें।`,
    recReviewExpenses: 'खर्च की समीक्षा करें',
    recReduceExpTitle: 'परिचालन खर्च तुरंत कम करें',
    recReduceExpDetail: (net) => `आपकी लागत आय से ${net} अधिक है। नियमित खर्चों को नियंत्रित करें और उच्च मार्जिन बिक्री बढ़ाएं।`,
    recOpenExpenses: 'खर्च खोलें',
    recThinMarginTitle: (pct) => `कम नेट मार्जिन (${pct}%) को सुधारें`,
    recThinMarginDetail: (cat, share) => `व्यवसाय मुनाफे में है लेकिन मार्जिन कम है। "${cat}" (${share}% खर्च) कम करने से सीधा लाभ बढ़ेगा।`,
    recOptimizeCosts: 'लागत कम करें',
    recCollectTitle: (amt) => `बकाया ${amt} राशि वसूल करें`,
    recCollectOverdueDetail: (overdue, unpaid) => `${overdue} ओवरड्यू और कुल ${unpaid} अवैतनिक इनवॉइस बाकी हैं। कैश फ्लो बढ़ाने के लिए ग्राहकों से फॉलो-अप करें।`,
    recCollectUnpaidDetail: (unpaid) => `आपके ${unpaid} अवैतनिक इनवॉइस हैं। व्हाट्सएप रिमाइंडर भेजकर भुगतान प्राप्त करें।`,
    recCollectPayments: 'भुगतान प्राप्त करें',
    recRestockTitle: (cnt) => `${cnt} कम/खत्म स्टॉक आइटम दोबारा भरें`,
    recOutOfStockDetail: (cnt, names) => `${cnt} आइटम पूरी तरह खत्म हैं (${names})। ऑर्डर न खोने के लिए तुरंत स्टॉक मंगाएं।`,
    recLowStockDetail: (names, hasMore) => `${names}${hasMore ? ' और अन्य' : ''} न्यूनतम स्टॉक सीमा पर पहुंच गए हैं।`,
    recCheckInventory: 'इन्वेंटरी जांचें',
    recLowMarginTitle: (cnt) => `${cnt} कम-मार्जिन उत्पादों की कीमत जांचें`,
    recLowMarginDetail: (names) => `${names} पर मुनाफा 15% से कम है। बिक्री मूल्य बढ़ाएं या खरीद लागत कम करें।`,
    recUpdatePricing: 'कीमत अपडेट करें',
    recScaleTitle: (pct) => `अपने मुनाफे वाले व्यवसाय को बढ़ाएं (${pct}% मार्जिन)`,
    recScaleDetail: 'आपकी वसूली, खर्च और स्टॉक स्थिति अच्छी है! रिपीट ऑर्डर और मासिक रिपोर्ट पर ध्यान दें।',
    recViewReports: 'रिपोर्ट देखें',
  },
};

export default function ProfitLossAdvisor({
  user,
  stats,
  isOpen,
  language,
  onDismissSession,
  onDisableUntilActivated,
  onNavigate,
}: ProfitLossAdvisorProps) {
  const activeLang = language || user.language || 'en';
  const pt = PL_TEXT[activeLang] || PL_TEXT.en;
  const isRtl = activeLang === 'ur' || activeLang === 'ar';
  const symbol = currencySymbols[user.currency] || '$';

  const formatMoney = (val: number) =>
    `${symbol} ${Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const analysis = useMemo(() => {
    const expenses = getExpenses(user.id);
    const invoices = getInvoices(user.id);
    const products = getProducts(user.id);
    const purchases = getPurchases(user.id);
    const sales = getSales(user.id);

    const netProfit = Number(stats.profit) || 0;
    const totalSales = Number(stats.totalSales) || 0;
    const totalExpenses = Number(stats.totalExpenses) || 0;
    const collectedSales = Number(stats.collectedSales ?? stats.totalSales) || 0;
    const pendingReceivables = Number(stats.pendingReceivables) || 0;
    const totalInvoiced = Number(stats.totalInvoiced) || 0;
    const unpaidCount = Number(stats.unpaidInvoiceCount) || 0;

    const totalPurchases = purchases.reduce(
      (sum, p) => sum + (Number(p.totalCost) || 0),
      0
    );
    const inventoryCostValue = products.reduce(
      (sum, p) =>
        sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.cost) || 0),
      0
    );

    const status: 'profit' | 'loss' | 'breakeven' =
      netProfit > 0.01 ? 'profit' : netProfit < -0.01 ? 'loss' : 'breakeven';

    const marginPct =
      totalSales > 0 ? (netProfit / totalSales) * 100 : totalExpenses > 0 ? -100 : 0;

    // Group expenses by category to find all cost drivers
    const categoryTotals: Record<string, number> = {};
    expenses.forEach((exp) => {
      const cat = (exp.category || 'General Expenses').trim();
      categoryTotals[cat] = (categoryTotals[cat] || 0) + (Number(exp.amount) || 0);
    });
    const expenseBreakdown = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
    const topExpenseEntry = expenseBreakdown[0];

    const lowStockProducts = products.filter(
      (p) => Number(p.stock) <= Number(p.minStockAlert)
    );
    const outOfStockCount = products.filter((p) => Number(p.stock) <= 0).length;

    const lowMarginProducts = products.filter((p) => {
      const price = Number(p.price) || 0;
      const cost = Number(p.cost) || 0;
      if (price <= 0) return false;
      return cost >= price || (price - cost) / price < 0.15;
    });

    const overdueInvoices = invoices.filter((i) => i.status === 'overdue');

    const recommendations: ActionRecommendation[] = [];

    if (totalSales === 0 && totalExpenses === 0) {
      recommendations.push({
        title: pt.recNoDataTitle,
        detail: pt.recNoDataDetail,
        targetModule: 'invoices',
        ctaLabel: pt.recCreateInvoice,
        tone: 'indigo',
      });
    } else if (status === 'loss') {
      if (topExpenseEntry && totalExpenses > 0) {
        const share = Math.round((topExpenseEntry[1] / totalExpenses) * 100);
        recommendations.push({
          title: pt.recCutCostsTitle(topExpenseEntry[0]),
          detail: pt.recCutCostsDetail(formatMoney(totalExpenses), formatMoney(totalSales), topExpenseEntry[0], share, formatMoney(topExpenseEntry[1])),
          targetModule: 'expenses',
          ctaLabel: pt.recReviewExpenses,
          tone: 'rose',
        });
      } else {
        recommendations.push({
          title: pt.recReduceExpTitle,
          detail: pt.recReduceExpDetail(formatMoney(netProfit)),
          targetModule: 'expenses',
          ctaLabel: pt.recOpenExpenses,
          tone: 'rose',
        });
      }
    } else if (totalExpenses > 0 && totalSales > 0 && marginPct < 15 && topExpenseEntry) {
      const share = Math.round((topExpenseEntry[1] / totalExpenses) * 100);
      recommendations.push({
        title: pt.recThinMarginTitle(marginPct.toFixed(1)),
        detail: pt.recThinMarginDetail(topExpenseEntry[0], share),
        targetModule: 'expenses',
        ctaLabel: pt.recOptimizeCosts,
        tone: 'amber',
      });
    }

    if (pendingReceivables > 0) {
      recommendations.push({
        title: pt.recCollectTitle(formatMoney(pendingReceivables)),
        detail:
          overdueInvoices.length > 0
            ? pt.recCollectOverdueDetail(overdueInvoices.length, unpaidCount)
            : pt.recCollectUnpaidDetail(unpaidCount),
        targetModule: 'invoices',
        ctaLabel: pt.recCollectPayments,
        tone: overdueInvoices.length > 0 ? 'rose' : 'amber',
      });
    }

    if (lowStockProducts.length > 0) {
      const sampleNames = lowStockProducts
        .slice(0, 2)
        .map((p) => p.name)
        .join(', ');
      recommendations.push({
        title: pt.recRestockTitle(lowStockProducts.length),
        detail:
          outOfStockCount > 0
            ? pt.recOutOfStockDetail(outOfStockCount, sampleNames)
            : pt.recLowStockDetail(sampleNames, lowStockProducts.length > 2),
        targetModule: 'inventory',
        ctaLabel: pt.recCheckInventory,
        tone: 'amber',
      });
    }

    if (lowMarginProducts.length > 0) {
      recommendations.push({
        title: pt.recLowMarginTitle(lowMarginProducts.length),
        detail: pt.recLowMarginDetail(lowMarginProducts.slice(0, 2).map((p) => p.name).join(', ')),
        targetModule: 'products',
        ctaLabel: pt.recUpdatePricing,
        tone: status === 'loss' ? 'rose' : 'indigo',
      });
    }

    if (recommendations.length === 0 && status === 'profit') {
      recommendations.push({
        title: pt.recScaleTitle(marginPct.toFixed(1)),
        detail: pt.recScaleDetail,
        targetModule: 'reports',
        ctaLabel: pt.recViewReports,
        tone: 'emerald',
      });
    }

    return {
      status,
      netProfit,
      totalSales,
      totalExpenses,
      collectedSales,
      pendingReceivables,
      totalInvoiced,
      unpaidCount,
      invoiceCount: invoices.length,
      salesCount: sales.length,
      expenseCount: expenses.length,
      purchaseCount: purchases.length,
      totalPurchases,
      inventoryCostValue,
      expenseBreakdown,
      marginPct,
      recommendations: recommendations.slice(0, 4),
    };
  }, [stats, user.id, user.currency, activeLang]);

  const isProfit = analysis.status === 'profit';
  const isLoss = analysis.status === 'loss';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs"
          onClick={onDismissSession}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`w-full max-w-xl bg-slate-900 rounded-3xl shadow-2xl border overflow-hidden ${isRtl ? 'text-right' : 'text-left'} font-sans flex flex-col max-h-[90vh] ${
              isLoss
                ? 'border-rose-500/45'
                : isProfit
                ? 'border-emerald-500/45'
                : 'border-indigo-500/45'
            }`}
          >
            {/* Top Status Banner */}
            <div
              className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
                isLoss
                  ? 'bg-gradient-to-r from-rose-950/90 via-slate-900 to-slate-900 border-rose-500/25'
                  : isProfit
                  ? 'bg-gradient-to-r from-emerald-950/90 via-slate-900 to-slate-900 border-emerald-500/25'
                  : 'bg-gradient-to-r from-indigo-950/90 via-slate-900 to-slate-900 border-indigo-500/25'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                    isLoss
                      ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                      : isProfit
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300'
                  }`}
                >
                  {isLoss ? (
                    <TrendingDown className="w-6 h-6" />
                  ) : isProfit ? (
                    <TrendingUp className="w-6 h-6" />
                  ) : (
                    <Scale className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                        isLoss
                          ? 'bg-rose-500 text-white'
                          : isProfit
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-indigo-500 text-white'
                      }`}
                    >
                      {isLoss ? pt.lossBadge : isProfit ? pt.profitBadge : pt.breakEvenBadge}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 break-words">
                      {user.companyName}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-white mt-1 leading-tight break-words">
                    {isLoss
                      ? pt.inLossTitle(formatMoney(analysis.netProfit))
                      : isProfit
                      ? pt.inProfitTitle(formatMoney(analysis.netProfit))
                      : pt.atBreakEvenTitle}
                  </h3>
                </div>
              </div>

              {/* Cross Cut Button */}
              <button
                type="button"
                onClick={onDismissSession}
                title={pt.closeForNow}
                aria-label={pt.closeForNow}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-600 text-slate-300 hover:text-white border border-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Live Numbers Summary (Responsive columns, never truncated) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {pt.totalSalesLabel}
                  </span>
                  <span dir="ltr" className="text-base sm:text-sm font-black text-white font-mono mt-1 block break-words">
                    {formatMoney(analysis.totalSales)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {pt.invoicesAndEntries(analysis.invoiceCount, analysis.salesCount)}
                  </span>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {pt.totalExpensesLabel}
                  </span>
                  <span dir="ltr" className="text-base sm:text-sm font-black text-amber-300 font-mono mt-1 block break-words">
                    -{formatMoney(analysis.totalExpenses)}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {pt.expenseEntries(analysis.expenseCount)}
                  </span>
                </div>
                <div
                  className={`border rounded-2xl p-3 ${
                    isLoss
                      ? 'bg-rose-950/40 border-rose-500/30'
                      : isProfit
                      ? 'bg-emerald-950/40 border-emerald-500/30'
                      : 'bg-indigo-950/40 border-indigo-500/30'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase text-slate-300 block">
                    {isLoss ? pt.netLoss : pt.netProfit} ({analysis.marginPct.toFixed(1)}%)
                  </span>
                  <span
                    dir="ltr"
                    className={`text-base sm:text-sm font-black font-mono mt-1 block break-words ${
                      isLoss
                        ? 'text-rose-400'
                        : isProfit
                        ? 'text-emerald-400'
                        : 'text-indigo-300'
                    }`}
                  >
                    {isLoss ? '-' : isProfit ? '+' : ''}
                    {formatMoney(analysis.netProfit)}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    {pt.salesMinusExpenses}
                  </span>
                </div>
              </div>

              {/* Complete Profit & Loss Figures Breakdown */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                    {pt.completeBreakdown}
                  </span>
                  <span className="text-[10px] font-mono text-indigo-300">
                    {pt.marginLabel}: {analysis.marginPct.toFixed(1)}%
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-baseline gap-3 flex-wrap">
                    <span className="text-slate-400">{pt.cashCollected}</span>
                    <span dir="ltr" className="font-mono font-bold text-emerald-400">
                      {formatMoney(analysis.collectedSales)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 flex-wrap">
                    <span className="text-slate-400">
                      {pt.pendingReceivables(analysis.unpaidCount)}
                    </span>
                    <span
                      dir="ltr"
                      className={`font-mono font-bold ${
                        analysis.pendingReceivables > 0 ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {formatMoney(analysis.pendingReceivables)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 flex-wrap">
                    <span className="text-slate-400">{pt.totalInvoiced}</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-200">
                      {formatMoney(analysis.totalInvoiced)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 flex-wrap">
                    <span className="text-slate-400">
                      {pt.purchasesLogged(analysis.purchaseCount)}
                    </span>
                    <span dir="ltr" className="font-mono font-bold text-indigo-300">
                      {formatMoney(analysis.totalPurchases)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 flex-wrap">
                    <span className="text-slate-400">{pt.stockCostValue}</span>
                    <span dir="ltr" className="font-mono font-bold text-slate-200">
                      {formatMoney(analysis.inventoryCostValue)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline gap-3 flex-wrap pt-1.5 border-t border-slate-800/80">
                    <span className="font-extrabold text-white">
                      {isLoss ? pt.netLossFormula : pt.netProfitFormula}
                    </span>
                    <span
                      dir="ltr"
                      className={`font-mono font-black text-sm ${
                        isLoss
                          ? 'text-rose-400'
                          : isProfit
                          ? 'text-emerald-400'
                          : 'text-indigo-300'
                      }`}
                    >
                      {isLoss ? '-' : isProfit ? '+' : ''}
                      {formatMoney(analysis.netProfit)}
                    </span>
                  </div>
                </div>

                {analysis.expenseBreakdown.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {pt.expenseByCategory}
                    </span>
                    <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                      {analysis.expenseBreakdown.map(([cat, amt]) => {
                        const share =
                          analysis.totalExpenses > 0
                            ? ((amt / analysis.totalExpenses) * 100).toFixed(0)
                            : '0';
                        return (
                          <div
                            key={cat}
                            className="flex justify-between items-baseline gap-3 text-[11px]"
                          >
                            <span className="text-slate-300">
                              {cat}{' '}
                              <span className="text-slate-500 font-mono">({share}%)</span>
                            </span>
                            <span dir="ltr" className="font-mono font-bold text-rose-300 shrink-0">
                              -{formatMoney(amt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Actionable Guidance Section */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-300">
                  <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{pt.whatNext}</span>
                </div>

                <div className="space-y-2.5">
                  {analysis.recommendations.map((rec, idx) => (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        rec.tone === 'rose'
                          ? 'bg-rose-950/25 border-rose-500/25'
                          : rec.tone === 'amber'
                          ? 'bg-amber-950/25 border-amber-500/25'
                          : rec.tone === 'emerald'
                          ? 'bg-emerald-950/25 border-emerald-500/25'
                          : 'bg-indigo-950/25 border-indigo-500/25'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                          {rec.tone === 'emerald' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 ${
                                rec.tone === 'rose'
                                  ? 'text-rose-400'
                                  : rec.tone === 'amber'
                                  ? 'text-amber-400'
                                  : 'text-indigo-400'
                              }`}
                            />
                          )}
                          <span>{rec.title}</span>
                        </p>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {rec.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(rec.targetModule);
                          onDismissSession();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center gap-1 shrink-0 transition cursor-pointer border border-white/10"
                      >
                        <span>{rec.ctaLabel}</span>
                        <ArrowRight className={`w-3 h-3 ${isRtl ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Controls */}
            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={onDisableUntilActivated}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>{pt.disableUntilActivated}</span>
              </button>

              <button
                type="button"
                onClick={onDismissSession}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold transition cursor-pointer shadow-lg"
              >
                {pt.gotItClose}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
