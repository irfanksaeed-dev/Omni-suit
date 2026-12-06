import { Language } from '../types';

export interface PdfLabelDictionary {
  // Common & Shared
  phoneLabel: string;
  emailLabel: string;
  taxRefLabel: string;
  generatedLabel: string;
  scopeLabel: string;
  currencyLabel: string;
  dateLabel: string;
  scanToVerify: string;
  businessNameFallback: string;
  adminAddressFallback: string;
  naLabel: string;
  pageLabel: string;
  ofLabel: string;
  settledColon: string;
  remainingDueColon: string;
  entriesWord: string;
  moreWord: string;
  installmentWord: string;
  noDateLabel: string;

  // Common Table Headers
  thIndex: string;
  thDate: string;
  thMethod: string;
  thRefNote: string;
  thCumulativePaid: string;
  thAmountPaid: string;
  thReceived: string;
  thStatus: string;
  thTotal: string;
  thPaid: string;
  thDue: string;
  thBalanceDue: string;
  thAmount: string;
  thDescription: string;

  // Methods & Statuses
  methodCash: string;
  methodCard: string;
  methodBank: string;
  methodCredit: string;
  methodOther: string;
  methodCardPos: string;
  methodOtherAdv: string;

  statusPaidFull: string;
  statusPaid: string;
  statusPartial: string;
  statusPartiallyPaid: string;
  statusUnpaid: string;
  statusUnpaidDue: string;
  statusPending: string;
  statusPendingSettlement: string;
  statusOverdue: string;
  statusStandardInvoice: string;
  statusStandard: string;
  statusCreditDue: string;
  statusDue: string;
  statusAdvance: string;
  statusSettled: string;

  // Standard Categories
  catOperations: string;
  catMarketing: string;
  catSalaries: string;
  catRent: string;
  catUtilities: string;
  catInventoryPurchase: string;
  catOther: string;
  catGeneral: string;
  catWholesale: string;
  catDirectSale: string;

  // Invoice PDF
  taxInvoiceTitle: string;
  invoiceTitle: string;
  taxReceiptTitle: string;
  receiptTitle: string;
  invoiceNumberLabel: string;
  issueDateLabel: string;
  dueDateLabel: string;
  billedToLabel: string;
  walkInCustomer: string;
  counterWalkIn: string;
  directTemporaryCustomer: string;
  clientAccount: string;
  addrColon: string;
  paymentStatusLabel: string;
  balanceDueColon: string;
  totalColon: string;
  methodColon: string;
  paidShort: string;
  standardRecordLabel: string;
  thDescParticulars: string;
  thQty: string;
  thUnitPrice: string;
  thLineTotal: string;
  saleInvoiceParticulars: string;
  notesTermsLabel: string;
  defaultInvoiceRemarks: string;
  authorizedElectronicInvoice: string;
  subtotalLabel: string;
  taxLabel: string;
  discountLabel: string;
  totalPayableLabel: string;
  amountPaidLabel: string;
  balanceDueTitleLabel: string;
  paymentInstallmentsTitle: string;
  partialPaymentReceived: string;
  initialPartialPayment: string;
  invoiceFooterLeft: string;
  invoiceFooterRight: string;
  receiptFooterLeft: string;
  receiptFooterRight: string;

  // Purchase PDF
  purchaseDetailsTitle: string;
  purchaseNumLabel: string;
  supplierVendorLabel: string;
  wholesaleSupplier: string;
  catalogSkuLinked: string;
  directInventoryAcq: string;
  settlementStatusLabel: string;
  pendingColon: string;
  thMerchandiseItem: string;
  thSku: string;
  thUnitCost: string;
  thTotalCost: string;
  merchandiseStock: string;
  purchaseNotesAuditLabel: string;
  recordedTimestampColon: string;
  totalPurchaseCostLabel: string;
  purchaseDefaultRemarksPrefix: string;
  fromWord: string;
  viaWord: string;
  supplierInstallmentsTitle: string;
  partialSupplierPayment: string;
  purchaseFooterLeft: string;
  purchaseFooterRight: string;

  // Purchase Payments Statement
  purchaseStatementTitle: string;
  summaryLabel: string;
  ordersWord: string;
  paymentsWord: string;
  kpiTotalPurchases: string;
  kpiTotalPaidSuppliers: string;
  kpiPayableBalanceDue: string;
  kpiPaymentTransactions: string;
  supplierPaymentsByMethod: string;
  sec1PurchaseOrders: string;
  thVoucher: string;
  thSupplier: string;
  thItemMethod: string;
  noPurchasesAvailable: string;
  purchaseRegisterTotals: string;
  sec2SupplierPayLog: string;
  totalPaidColon: string;
  thPayDate: string;
  thVoucherNum: string;
  thNoteParticulars: string;
  noSupplierPayments: string;
  supplierSettlementDefault: string;
  purchaseStmtFooterLeft: string;
  purchaseStmtFooterRight: string;
  allPurchasesScope: string;

  // Sales Payments Statement
  salesStatementTitle: string;
  receiptsWord: string;
  kpiTotalSalesBilled: string;
  kpiPaymentsCollected: string;
  kpiReceivablesDue: string;
  kpiPaymentReceipts: string;
  collectionsByMethod: string;
  sec1SalesRegister: string;
  thRefInv: string;
  thCustomerItems: string;
  noSalesAvailable: string;
  salesRegisterTotals: string;
  sec2SalesPaySchedule: string;
  totalCollectedColon: string;
  thCustomer: string;
  noReceivedPayments: string;
  invoicePaidInFullNote: string;
  invoicePartialReceiptNote: string;
  posReceiptSettlementNote: string;
  directAccountPaymentNote: string;
  invoiceInstallmentDefault: string;
  customerAccountLabel: string;
  salesStmtFooterLeft: string;
  salesStmtFooterRight: string;
  allSalesScope: string;
  allInvoicesScope: string;

  // Customer Account Statement
  customerStmtTitle: string;
  accountIdLabel: string;
  clientLedgerScope: string;
  statementIssuedFor: string;
  noPhoneEmailRegistered: string;
  telColon: string;
  netOutstandingBalance: string;
  receivableBalanceDueTag: string;
  customerAdvanceCreditTag: string;
  accountFullySettledTag: string;
  kpiTotalBilledDebits: string;
  kpiCreditsReceived: string;
  kpiNetBalanceDue: string;
  kpiInvoicesEntries: string;
  invShort: string;
  logShort: string;
  paymentsCollectedByMethod: string;
  sec1CustomerLedger: string;
  thVoucherTxDetails: string;
  thDebit: string;
  thCredit: string;
  thBalance: string;
  noCustomerTimelineEntries: string;
  statementTotals: string;
  sec2StockReturns: string;
  thReturnedItemDesc: string;
  thQtyReturned: string;
  thRefundRate: string;
  thCreditedAmount: string;
  returnedItemFallback: string;
  directReceiptPrefix: string;
  stockReturnCreditPrefix: string;
  invoiceShortPrefix: string;
  paymentShortPrefix: string;
  customerStmtFooterLeft: string;

  // Customers Directory Statement
  customersDirTitle: string;
  statementRefLabel: string;
  allCustomersScope: string;
  kpiTotalCustomers: string;
  dueWord: string;
  kpiTotalBilledSales: string;
  kpiCollectedCredits: string;
  customerCollectionsByMethod: string;
  sec1CustomersRegister: string;
  thCustomerContact: string;
  thInvs: string;
  thBilled: string;
  thCredits: string;
  noCustomersFound: string;
  totalsUpper: string;
  customersDirFooterLeft: string;
  customersDirFooterRight: string;

  // Dashboard Profit & Loss Statement
  pnlTitle: string;
  reportRefLabel: string;
  businessPnlOverview: string;
  netOperatingLoss: string;
  netOperatingProfit: string;
  breakEvenPosition: string;
  inLossTag: string;
  inProfitTag: string;
  breakEvenTag: string;
  grossRevenueWord: string;
  minusOperatingExpensesWord: string;
  operatingMarginColon: string;
  activeCustomersColon: string;
  catalogSkusColon: string;
  kpiTotalSalesRevenue: string;
  kpiTotalExpenses: string;
  kpiCollectedCashBank: string;
  settledReceiptsSub: string;
  kpiPendingReceivables: string;
  unpaidBillsWord: string;
  salesReceiptsByMethod: string;
  sec1ConsolidatedPnl: string;
  thFinancialAccount: string;
  thDetailsVolume: string;
  pnlRowGrossSales: string;
  pnlRowGrossSalesDet: string;
  pnlRowTotalInvoiced: string;
  pnlRowTotalInvoicedDet: string;
  pnlRowCollections: string;
  pnlRowCollectionsDet: string;
  pnlRowPendingRec: string;
  pnlRowPendingRecDet: string;
  pnlRowExpenses: string;
  pnlRowExpensesDet: string;
  pnlRowPurchases: string;
  pnlRowReturns: string;
  pnlRowReturnsDet: string;
  pnlRowInventory: string;
  retailWord: string;
  lowStockWord: string;
  netBreakEvenResult: string;
  netMarginColon: string;
  secExpenseBreakdown: string;
  thCategory: string;
  thEntries: string;
  thSharePct: string;
  thTotalAmount: string;
  totalOperatingExpenses: string;
  generalExpensesLabel: string;
  secTopProducts: string;
  thRank: string;
  thProductName: string;
  thQtySold: string;
  thInHand: string;
  thRevenue: string;
  secIncomeStream: string;
  latestWord: string;
  thParticulars: string;
  saleFallback: string;
  secExpenseOutflows: string;
  thRecipientVendor: string;
  thCategoryDescMethod: string;
  secPendingReceivables: string;
  thInvNum: string;
  thDueDate: string;
  pendingReceivablesTotals: string;
  secLowStockAlerts: string;
  thMinAlert: string;
  dashboardFooterLeft: string;

  // Expense Voucher & Expense Summary
  expenseDetailsTitle: string;
  expenseNumLabel: string;
  paidToRecipient: string;
  vendorRecipient: string;
  categoryColon: string;
  thExpenseAmount: string;
  expenseNotesAudit: string;
  totalExpenseAmountLabel: string;
  expenseInstallmentsTitle: string;
  partialExpensePayment: string;
  expenseForWord: string;
  expenseFooterLeft: string;
  expenseFooterRight: string;
  expenseStatementTitle: string;
  recordsLabel: string;
  vouchersWord: string;
  expensePaymentsByMethod: string;
  sec1ExpenseRegister: string;
  noExpenseVouchers: string;
  expenseRegisterTotals: string;
  expenseStmtFooterLeft: string;
  expenseStmtFooterRight: string;
  allCategoriesScope: string;
  allStatusesScope: string;
  allRecordsScope: string;
}

const EN_LABELS: PdfLabelDictionary = {
  phoneLabel: 'Phone',
  emailLabel: 'Email',
  taxRefLabel: 'TRN / Tax Ref',
  generatedLabel: 'GENERATED',
  scopeLabel: 'SCOPE',
  currencyLabel: 'CURRENCY',
  dateLabel: 'DATE',
  scanToVerify: 'SCAN TO VERIFY',
  businessNameFallback: 'Business Name',
  adminAddressFallback: 'Company Administrative Address',
  naLabel: 'N/A',
  pageLabel: 'Page',
  ofLabel: 'of',
  settledColon: 'Settled:',
  remainingDueColon: 'Remaining Due:',
  entriesWord: 'Entries',
  moreWord: 'more',
  installmentWord: 'Installment',
  noDateLabel: '-',

  thIndex: '#',
  thDate: 'DATE',
  thMethod: 'METHOD',
  thRefNote: 'REFERENCE / NOTE',
  thCumulativePaid: 'CUMULATIVE PAID',
  thAmountPaid: 'AMOUNT PAID',
  thReceived: 'RECEIVED',
  thStatus: 'STATUS',
  thTotal: 'TOTAL',
  thPaid: 'PAID',
  thDue: 'DUE',
  thBalanceDue: 'BALANCE DUE',
  thAmount: 'AMOUNT',
  thDescription: 'DESCRIPTION',

  methodCash: 'CASH',
  methodCard: 'CARD',
  methodBank: 'BANK TRANSFER',
  methodCredit: 'CREDIT',
  methodOther: 'OTHER',
  methodCardPos: 'CARD / POS',
  methodOtherAdv: 'OTHER / ADV',

  statusPaidFull: 'PAID IN FULL',
  statusPaid: 'PAID',
  statusPartial: 'PARTIAL',
  statusPartiallyPaid: 'PARTIALLY PAID',
  statusUnpaid: 'UNPAID',
  statusUnpaidDue: 'UNPAID / DUE',
  statusPending: 'PENDING',
  statusPendingSettlement: 'PENDING SETTLEMENT',
  statusOverdue: 'OVERDUE',
  statusStandardInvoice: 'STANDARD INVOICE',
  statusStandard: 'STANDARD',
  statusCreditDue: 'CREDIT DUE',
  statusDue: 'DUE',
  statusAdvance: 'ADVANCE',
  statusSettled: 'SETTLED',

  catOperations: 'Operations',
  catMarketing: 'Marketing',
  catSalaries: 'Salaries',
  catRent: 'Rent',
  catUtilities: 'Utilities',
  catInventoryPurchase: 'Inventory Purchase',
  catOther: 'Other',
  catGeneral: 'General',
  catWholesale: 'Wholesale',
  catDirectSale: 'Direct Sale',

  taxInvoiceTitle: 'TAX INVOICE',
  invoiceTitle: 'INVOICE',
  taxReceiptTitle: 'TAX INVOICE / RECEIPT',
  receiptTitle: 'INVOICE / RECEIPT',
  invoiceNumberLabel: 'INVOICE #',
  issueDateLabel: 'ISSUE DATE',
  dueDateLabel: 'DUE DATE',
  billedToLabel: 'BILLED TO',
  walkInCustomer: 'Walk-In Customer',
  counterWalkIn: 'Counter Walk-In Customer',
  directTemporaryCustomer: 'Direct / Temporary Customer',
  clientAccount: 'Client Account',
  addrColon: 'Address:',
  paymentStatusLabel: 'PAYMENT STATUS',
  balanceDueColon: 'Balance Due:',
  totalColon: 'Total:',
  methodColon: 'Method:',
  paidShort: 'Paid:',
  standardRecordLabel: 'Standard Record',
  thDescParticulars: 'DESCRIPTION / PARTICULARS',
  thQty: 'QTY',
  thUnitPrice: 'UNIT PRICE',
  thLineTotal: 'LINE TOTAL',
  saleInvoiceParticulars: 'Sale / Invoice Particulars',
  notesTermsLabel: 'NOTES & TERMS',
  defaultInvoiceRemarks: 'Thank you for your business! Please complete payments within due date.',
  authorizedElectronicInvoice: 'Authorized electronic invoice document.',
  subtotalLabel: 'Subtotal',
  taxLabel: 'Tax',
  discountLabel: 'Discount',
  totalPayableLabel: 'TOTAL PAYABLE',
  amountPaidLabel: 'Amount Paid',
  balanceDueTitleLabel: 'Balance Due',
  paymentInstallmentsTitle: 'PAYMENT INSTALLMENTS & COLLECTION DETAILS',
  partialPaymentReceived: 'Partial Payment Received',
  initialPartialPayment: 'Initial Partial Payment',
  invoiceFooterLeft: 'Invoice generated via Omni-Suite console.',
  invoiceFooterRight: 'Thank you for your business! We appreciate your trust.',
  receiptFooterLeft: 'Verified Point of Sale Receipt',
  receiptFooterRight: 'Thank you for shopping with us!',

  purchaseDetailsTitle: 'PURCHASE DETAILS',
  purchaseNumLabel: 'PURCHASE #',
  supplierVendorLabel: 'SUPPLIER / VENDOR',
  wholesaleSupplier: 'Wholesale Supplier',
  catalogSkuLinked: 'Catalog SKU Linked',
  directInventoryAcq: 'Direct Inventory Acquisition',
  settlementStatusLabel: 'SETTLEMENT STATUS',
  pendingColon: 'Pending:',
  thMerchandiseItem: 'MERCHANDISE / ITEM',
  thSku: 'SKU',
  thUnitCost: 'UNIT COST',
  thTotalCost: 'TOTAL COST',
  merchandiseStock: 'Merchandise Stock',
  purchaseNotesAuditLabel: 'PURCHASE NOTES & AUDIT',
  recordedTimestampColon: 'Recorded Timestamp:',
  totalPurchaseCostLabel: 'TOTAL PURCHASE COST',
  purchaseDefaultRemarksPrefix: 'Purchase voucher recorded on',
  fromWord: 'from',
  viaWord: 'via',
  supplierInstallmentsTitle: 'SUPPLIER PAYMENT INSTALLMENTS & SETTLEMENT LOG',
  partialSupplierPayment: 'Partial Supplier Payment',
  purchaseFooterLeft: 'Purchase Voucher generated via Omni-Suite.',
  purchaseFooterRight: 'Supplier Acquisition & Settlement Record',

  purchaseStatementTitle: 'PURCHASE PAYMENTS STATEMENT',
  summaryLabel: 'SUMMARY',
  ordersWord: 'Orders',
  paymentsWord: 'Payments',
  kpiTotalPurchases: 'TOTAL PURCHASES',
  kpiTotalPaidSuppliers: 'TOTAL PAID TO SUPPLIERS',
  kpiPayableBalanceDue: 'PAYABLE BALANCE DUE',
  kpiPaymentTransactions: 'PAYMENT TRANSACTIONS',
  supplierPaymentsByMethod: 'SUPPLIER PAYMENTS BY METHOD',
  sec1PurchaseOrders: '1. PURCHASE ORDERS & SETTLEMENT REGISTER',
  thVoucher: 'VOUCHER',
  thSupplier: 'SUPPLIER',
  thItemMethod: 'ITEM / METHOD',
  noPurchasesAvailable: 'No purchase records available for the selected scope.',
  purchaseRegisterTotals: 'PURCHASE REGISTER TOTALS',
  sec2SupplierPayLog: '2. SUPPLIER PAYMENT INSTALLMENTS & TRANSACTIONS LOG',
  totalPaidColon: 'Total Paid:',
  thPayDate: 'PAY DATE',
  thVoucherNum: 'VOUCHER #',
  thNoteParticulars: 'NOTE / PARTICULARS',
  noSupplierPayments: 'No supplier payments or installments recorded yet.',
  supplierSettlementDefault: 'Supplier Settlement',
  purchaseStmtFooterLeft: 'Purchase Payments Statement via Omni-Suite',
  purchaseStmtFooterRight: 'Verified Supplier Payment & Settlement Ledger',
  allPurchasesScope: 'All Purchases',

  salesStatementTitle: 'SALES PAYMENTS STATEMENT',
  receiptsWord: 'Receipts',
  kpiTotalSalesBilled: 'TOTAL SALES / BILLED',
  kpiPaymentsCollected: 'PAYMENTS COLLECTED',
  kpiReceivablesDue: 'RECEIVABLES DUE',
  kpiPaymentReceipts: 'PAYMENT RECEIPTS',
  collectionsByMethod: 'COLLECTIONS BY PAYMENT METHOD',
  sec1SalesRegister: '1. SALES & INVOICE COLLECTION REGISTER',
  thRefInv: 'REF / INV #',
  thCustomerItems: 'CUSTOMER / ITEMS',
  noSalesAvailable: 'No sales or invoices found for the selected scope.',
  salesRegisterTotals: 'SALES REGISTER TOTALS',
  sec2SalesPaySchedule: '2. DETAILED PAYMENT RECEIPTS & INSTALLMENTS SCHEDULE',
  totalCollectedColon: 'Total Collected:',
  thCustomer: 'CUSTOMER',
  noReceivedPayments: 'No received payments or installments recorded yet.',
  invoicePaidInFullNote: 'Invoice Paid in Full',
  invoicePartialReceiptNote: 'Invoice Partial Receipt',
  posReceiptSettlementNote: 'POS Receipt Settlement',
  directAccountPaymentNote: 'Direct Account Payment',
  invoiceInstallmentDefault: 'Invoice Installment',
  customerAccountLabel: 'Customer Account',
  salesStmtFooterLeft: 'Sales Payments Statement via Omni-Suite',
  salesStmtFooterRight: 'Verified Sales & Customer Collection Ledger',
  allSalesScope: 'All Sales & Receivables',
  allInvoicesScope: 'All Invoices & Receivables',

  customerStmtTitle: 'CUSTOMER ACCOUNT STATEMENT',
  accountIdLabel: 'ACCOUNT ID',
  clientLedgerScope: 'Client Ledger',
  statementIssuedFor: 'STATEMENT ISSUED FOR (CUSTOMER)',
  noPhoneEmailRegistered: 'No phone or email registered',
  telColon: 'Tel:',
  netOutstandingBalance: 'NET OUTSTANDING BALANCE',
  receivableBalanceDueTag: 'RECEIVABLE BALANCE DUE',
  customerAdvanceCreditTag: 'CUSTOMER ADVANCE CREDIT',
  accountFullySettledTag: 'ACCOUNT FULLY SETTLED',
  kpiTotalBilledDebits: 'TOTAL BILLED (DEBITS)',
  kpiCreditsReceived: 'CREDITS & RECEIVED',
  kpiNetBalanceDue: 'NET BALANCE DUE',
  kpiInvoicesEntries: 'INVOICES / ENTRIES',
  invShort: 'Inv',
  logShort: 'Log',
  paymentsCollectedByMethod: 'PAYMENTS COLLECTED BY METHOD',
  sec1CustomerLedger: 'SECTION 1: CHRONOLOGICAL ACCOUNT LEDGER & RUNNING BALANCE',
  thVoucherTxDetails: 'VOUCHER / TRANSACTION DETAILS',
  thDebit: 'DEBIT (+)',
  thCredit: 'CREDIT (-)',
  thBalance: 'BALANCE',
  noCustomerTimelineEntries: 'No invoices, payments, or returns recorded yet for this customer.',
  statementTotals: 'STATEMENT TOTALS',
  sec2StockReturns: 'SECTION 2: ITEMIZED STOCK RETURNS SUMMARY',
  thReturnedItemDesc: 'RETURNED ITEM DESCRIPTION',
  thQtyReturned: 'QTY RETURNED',
  thRefundRate: 'REFUND RATE',
  thCreditedAmount: 'CREDITED AMOUNT',
  returnedItemFallback: 'Returned Item',
  directReceiptPrefix: 'Direct Receipt',
  stockReturnCreditPrefix: 'Stock Return Credit',
  invoiceShortPrefix: 'Invoice',
  paymentShortPrefix: 'Payment',
  customerStmtFooterLeft: 'Customer Account Statement via Omni-Suite',

  customersDirTitle: 'CUSTOMERS RECEIVABLES STATEMENT',
  statementRefLabel: 'STATEMENT REF',
  allCustomersScope: 'All Customers',
  kpiTotalCustomers: 'TOTAL CUSTOMERS',
  dueWord: 'Due',
  kpiTotalBilledSales: 'TOTAL BILLED (SALES)',
  kpiCollectedCredits: 'COLLECTED & CREDITS',
  customerCollectionsByMethod: 'CUSTOMER COLLECTIONS BY PAYMENT METHOD',
  sec1CustomersRegister: 'SECTION 1: CUSTOMER ACCOUNTS & RECEIVABLES REGISTER',
  thCustomerContact: 'CUSTOMER / CONTACT',
  thInvs: 'INVS',
  thBilled: 'BILLED',
  thCredits: 'CREDITS',
  noCustomersFound: 'No customer accounts found in this filter.',
  totalsUpper: 'TOTALS',
  customersDirFooterLeft: 'Customers Receivables Statement via Omni-Suite',
  customersDirFooterRight: 'Verified Customer Accounts & Collection Summary',

  pnlTitle: 'PROFIT & LOSS STATEMENT',
  reportRefLabel: 'REPORT REF',
  businessPnlOverview: 'Business P&L Overview',
  netOperatingLoss: 'NET OPERATING LOSS',
  netOperatingProfit: 'NET OPERATING PROFIT',
  breakEvenPosition: 'BREAK-EVEN POSITION',
  inLossTag: 'IN LOSS',
  inProfitTag: 'IN PROFIT',
  breakEvenTag: 'BREAK-EVEN',
  grossRevenueWord: 'Gross Revenue',
  minusOperatingExpensesWord: 'minus Operating Expenses',
  operatingMarginColon: 'Operating Margin:',
  activeCustomersColon: 'Active Customers:',
  catalogSkusColon: 'Catalog SKUs:',
  kpiTotalSalesRevenue: 'TOTAL SALES / REVENUE',
  kpiTotalExpenses: 'TOTAL EXPENSES',
  kpiCollectedCashBank: 'COLLECTED (CASH/BANK)',
  settledReceiptsSub: 'Settled Receipts',
  kpiPendingReceivables: 'PENDING RECEIVABLES',
  unpaidBillsWord: 'Unpaid Bills',
  salesReceiptsByMethod: 'SALES & RECEIPTS BY PAYMENT METHOD',
  sec1ConsolidatedPnl: '1. CONSOLIDATED PROFIT & LOSS & FINANCIAL SUMMARY',
  thFinancialAccount: 'FINANCIAL LEDGER ACCOUNT',
  thDetailsVolume: 'DETAILS / VOLUME',
  pnlRowGrossSales: 'Total Sales & Revenue (Gross)',
  pnlRowGrossSalesDet: 'POS sales & unlinked invoices',
  pnlRowTotalInvoiced: 'Total Invoiced Billing',
  pnlRowTotalInvoicedDet: 'total invoices issued',
  pnlRowCollections: 'Cash & Bank Collections',
  pnlRowCollectionsDet: 'Settled invoice & POS inflows',
  pnlRowPendingRec: 'Pending Customer Receivables',
  pnlRowPendingRecDet: 'unpaid / partial invoices',
  pnlRowExpenses: 'Operating Expenses (Outflows)',
  pnlRowExpensesDet: 'recorded expense vouchers',
  pnlRowPurchases: 'Stock Purchases Logged',
  pnlRowReturns: 'Customer Returns / Refunds',
  pnlRowReturnsDet: 'stock return entries',
  pnlRowInventory: 'Inventory Valuation (At Cost)',
  retailWord: 'Retail:',
  lowStockWord: 'Low Stock:',
  netBreakEvenResult: 'NET BREAK-EVEN RESULT',
  netMarginColon: 'Net Margin:',
  secExpenseBreakdown: 'EXPENSE BREAKDOWN BY CATEGORY',
  thCategory: 'CATEGORY',
  thEntries: 'ENTRIES',
  thSharePct: 'SHARE %',
  thTotalAmount: 'TOTAL AMOUNT',
  totalOperatingExpenses: 'TOTAL OPERATING EXPENSES',
  generalExpensesLabel: 'General Expenses',
  secTopProducts: 'TOP SELLING PRODUCTS PERFORMANCE',
  thRank: 'RANK',
  thProductName: 'PRODUCT NAME',
  thQtySold: 'QTY SOLD',
  thInHand: 'IN-HAND',
  thRevenue: 'REVENUE',
  secIncomeStream: 'INCOME & SALES STREAM',
  latestWord: 'LATEST',
  thParticulars: 'PARTICULARS',
  saleFallback: 'Sale',
  secExpenseOutflows: 'EXPENSE OUTFLOWS LOG',
  thRecipientVendor: 'RECIPIENT / VENDOR',
  thCategoryDescMethod: 'CATEGORY / DESC & METHOD',
  secPendingReceivables: 'PENDING RECEIVABLES & UNPAID INVOICES',
  thInvNum: 'INV #',
  thDueDate: 'DUE DATE',
  pendingReceivablesTotals: 'PENDING RECEIVABLES TOTALS',
  secLowStockAlerts: 'LOW STOCK & REPLENISHMENT ALERTS',
  thMinAlert: 'MIN ALERT',
  dashboardFooterLeft: 'Dashboard Profit & Loss Statement via Omni-Suite',

  expenseDetailsTitle: 'EXPENSE DETAILS',
  expenseNumLabel: 'EXPENSE #',
  paidToRecipient: 'PAID TO / RECIPIENT',
  vendorRecipient: 'Vendor / Recipient',
  categoryColon: 'Category:',
  thExpenseAmount: 'EXPENSE AMOUNT',
  expenseNotesAudit: 'EXPENSE NOTES & AUDIT',
  totalExpenseAmountLabel: 'TOTAL EXPENSE AMOUNT',
  expenseInstallmentsTitle: 'EXPENSE PAYMENT INSTALLMENTS & SETTLEMENT LOG',
  partialExpensePayment: 'Partial Expense Payment',
  expenseForWord: 'expense for',
  expenseFooterLeft: 'Expense Voucher generated via Omni-Suite.',
  expenseFooterRight: 'Business Overhead & Settlement Record',
  expenseStatementTitle: 'EXPENSE STATEMENT',
  recordsLabel: 'RECORDS',
  vouchersWord: 'Voucher(s)',
  expensePaymentsByMethod: 'EXPENSE PAYMENTS BY METHOD',
  sec1ExpenseRegister: '1. EXPENSE VOUCHERS & SETTLEMENT REGISTER',
  noExpenseVouchers: 'No expense vouchers found for the selected filter.',
  expenseRegisterTotals: 'EXPENSE REGISTER TOTALS',
  expenseStmtFooterLeft: 'Expense Statement via Omni-Suite',
  expenseStmtFooterRight: 'Verified Operating Expense & Settlement Register',
  allCategoriesScope: 'All Categories',
  allStatusesScope: 'All Statuses',
  allRecordsScope: 'All Records',
};

const AR_LABELS: PdfLabelDictionary = {
  phoneLabel: 'الهاتف',
  emailLabel: 'البريد',
  taxRefLabel: 'الرقم الضريبي',
  generatedLabel: 'تاريخ الإصدار',
  scopeLabel: 'النطاق',
  currencyLabel: 'العملة',
  dateLabel: 'التاريخ',
  scanToVerify: 'امسح للتحقق',
  businessNameFallback: 'اسم الشركة',
  adminAddressFallback: 'عنوان الشركة الإداري',
  naLabel: 'غير متوفر',
  pageLabel: 'صفحة',
  ofLabel: 'من',
  settledColon: 'المدفوع:',
  remainingDueColon: 'المتبقي:',
  entriesWord: 'حركات',
  moreWord: 'أخرى',
  installmentWord: 'دفعة',
  noDateLabel: '-',

  thIndex: '#',
  thDate: 'التاريخ',
  thMethod: 'الطريقة',
  thRefNote: 'المرجع / الملاحظات',
  thCumulativePaid: 'المدفوع التراكمي',
  thAmountPaid: 'المبلغ المدفوع',
  thReceived: 'المستلم',
  thStatus: 'الحالة',
  thTotal: 'الإجمالي',
  thPaid: 'المدفوع',
  thDue: 'المتبقي',
  thBalanceDue: 'الرصيد المستحق',
  thAmount: 'المبلغ',
  thDescription: 'الوصف',

  methodCash: 'نقداً',
  methodCard: 'بطاقة',
  methodBank: 'تحويل بنكي',
  methodCredit: 'آجل',
  methodOther: 'أخرى',
  methodCardPos: 'بطاقة / نقاط بيع',
  methodOtherAdv: 'أخرى / دفعة مقدمة',

  statusPaidFull: 'مدفوعة بالكامل',
  statusPaid: 'مدفوعة',
  statusPartial: 'مدفوعة جزئياً',
  statusPartiallyPaid: 'مدفوعة جزئياً',
  statusUnpaid: 'غير مدفوعة',
  statusUnpaidDue: 'غير مدفوعة / مستحقة',
  statusPending: 'قيد الانتظار',
  statusPendingSettlement: 'بانتظار السداد',
  statusOverdue: 'متأخرة السداد',
  statusStandardInvoice: 'فاتورة عادية',
  statusStandard: 'عادية',
  statusCreditDue: 'آجل مستحق',
  statusDue: 'مستحق',
  statusAdvance: 'رصيد دائن',
  statusSettled: 'مسددة',

  catOperations: 'التشغيل',
  catMarketing: 'التسويق',
  catSalaries: 'الرواتب والأجور',
  catRent: 'الإيجارات',
  catUtilities: 'المرافق والخدمات',
  catInventoryPurchase: 'شراء مخزون',
  catOther: 'أخرى',
  catGeneral: 'عام',
  catWholesale: 'جملة',
  catDirectSale: 'بيع مباشر',

  taxInvoiceTitle: 'فاتورة ضريبية',
  invoiceTitle: 'فاتورة',
  taxReceiptTitle: 'فاتورة ضريبية / إيصال',
  receiptTitle: 'فاتورة / إيصال',
  invoiceNumberLabel: 'رقم الفاتورة',
  issueDateLabel: 'تاريخ الإصدار',
  dueDateLabel: 'تاريخ الاستحقاق',
  billedToLabel: 'فاتورة للعميل',
  walkInCustomer: 'عميل نقدي',
  counterWalkIn: 'عميل مبيعات فورية',
  directTemporaryCustomer: 'عميل مباشر / مؤقت',
  clientAccount: 'حساب عميل',
  addrColon: 'العنوان:',
  paymentStatusLabel: 'حالة الدفع',
  balanceDueColon: 'المبلغ المستحق:',
  totalColon: 'الإجمالي:',
  methodColon: 'الطريقة:',
  paidShort: 'المدفوع:',
  standardRecordLabel: 'سجل عادي',
  thDescParticulars: 'الوصف / التفاصيل',
  thQty: 'الكمية',
  thUnitPrice: 'سعر الوحدة',
  thLineTotal: 'المجموع',
  saleInvoiceParticulars: 'تفاصيل المبيعات / الفاتورة',
  notesTermsLabel: 'الملاحظات والشروط',
  defaultInvoiceRemarks: 'شكراً لتعاملكم معنا! يرجى استكمال السداد قبل تاريخ الاستحقاق.',
  authorizedElectronicInvoice: 'مستند فاتورة إلكترونية معتمدة.',
  subtotalLabel: 'المجموع الفرعي',
  taxLabel: 'الضريبة',
  discountLabel: 'الخصم',
  totalPayableLabel: 'الإجمالي المستحق',
  amountPaidLabel: 'المبلغ المدفوع',
  balanceDueTitleLabel: 'الرصيد المتبقي',
  paymentInstallmentsTitle: 'جدول الأقساط وتفاصيل التحصيل',
  partialPaymentReceived: 'دفعة جزئية مستلمة',
  initialPartialPayment: 'الدفعة الجزئية الأولى',
  invoiceFooterLeft: 'تم إنشاء الفاتورة عبر نظام Omni-Suite.',
  invoiceFooterRight: 'شكراً لتعاملكم معنا! نقدر ثقتكم بنا.',
  receiptFooterLeft: 'إيصال نقطة بيع معتمد',
  receiptFooterRight: 'شكراً لتسوقكم معنا!',

  purchaseDetailsTitle: 'تفاصيل المشتريات',
  purchaseNumLabel: 'رقم الشراء',
  supplierVendorLabel: 'المورد / البائع',
  wholesaleSupplier: 'مورد جملة',
  catalogSkuLinked: 'رمز المنتج (SKU)',
  directInventoryAcq: 'توريد مخزون مباشر',
  settlementStatusLabel: 'حالة السداد',
  pendingColon: 'قيد الانتظار:',
  thMerchandiseItem: 'الصنف / البضاعة',
  thSku: 'الرمز SKU',
  thUnitCost: 'تكلفة الوحدة',
  thTotalCost: 'التكلفة الإجمالية',
  merchandiseStock: 'مخزون بضاعة',
  purchaseNotesAuditLabel: 'ملاحظات وتدقيق المشتريات',
  recordedTimestampColon: 'وقت التسجيل:',
  totalPurchaseCostLabel: 'إجمالي تكلفة الشراء',
  purchaseDefaultRemarksPrefix: 'تم تسجيل سند الشراء بتاريخ',
  fromWord: 'من',
  viaWord: 'عبر',
  supplierInstallmentsTitle: 'سجل أقساط وسداد الموردين',
  partialSupplierPayment: 'دفعة جزئية للمورد',
  purchaseFooterLeft: 'سند مشتريات صادر عبر نظام Omni-Suite.',
  purchaseFooterRight: 'سجل توريد وسداد الموردين',

  purchaseStatementTitle: 'كشف مدفوعات المشتريات',
  summaryLabel: 'الملخص',
  ordersWord: 'طلبات',
  paymentsWord: 'دفعات',
  kpiTotalPurchases: 'إجمالي المشتريات',
  kpiTotalPaidSuppliers: 'إجمالي المدفوع للموردين',
  kpiPayableBalanceDue: 'الرصيد المستحق للموردين',
  kpiPaymentTransactions: 'حركات الدفع',
  supplierPaymentsByMethod: 'مدفوعات الموردين حسب الطريقة',
  sec1PurchaseOrders: '1. سجل أوامر الشراء والتسويات',
  thVoucher: 'السند',
  thSupplier: 'المورد',
  thItemMethod: 'الصنف / الطريقة',
  noPurchasesAvailable: 'لا توجد سجلات مشتريات متاحة للنطاق المحدد.',
  purchaseRegisterTotals: 'إجماليات سجل المشتريات',
  sec2SupplierPayLog: '2. سجل أقساط ومدفوعات الموردين التفصيلي',
  totalPaidColon: 'إجمالي المدفوع:',
  thPayDate: 'تاريخ الدفع',
  thVoucherNum: 'رقم السند',
  thNoteParticulars: 'الملاحظات / التفاصيل',
  noSupplierPayments: 'لم يتم تسجيل أي دفعات للموردين بعد.',
  supplierSettlementDefault: 'تسوية مورد',
  purchaseStmtFooterLeft: 'كشف مدفوعات المشتريات عبر Omni-Suite',
  purchaseStmtFooterRight: 'سجل مدفوعات وتسويات الموردين المعتمد',
  allPurchasesScope: 'جميع المشتريات',

  salesStatementTitle: 'كشف مدفوعات المبيعات',
  receiptsWord: 'إيصالات',
  kpiTotalSalesBilled: 'إجمالي المبيعات / الفواتير',
  kpiPaymentsCollected: 'المدفوعات المحصلة',
  kpiReceivablesDue: 'المستحقات الآجلة',
  kpiPaymentReceipts: 'إيصالات الدفع',
  collectionsByMethod: 'التحصيلات حسب طريقة الدفع',
  sec1SalesRegister: '1. سجل المبيعات وتحصيل الفواتير',
  thRefInv: 'المرجع / الفاتورة',
  thCustomerItems: 'العميل / الأصناف',
  noSalesAvailable: 'لم يتم العثور على مبيعات أو فواتير في هذا النطاق.',
  salesRegisterTotals: 'إجماليات سجل المبيعات',
  sec2SalesPaySchedule: '2. جدول التحصيل والأقساط التفصيلي',
  totalCollectedColon: 'إجمالي المحصل:',
  thCustomer: 'العميل',
  noReceivedPayments: 'لم يتم تسجيل أي مدفوعات محصلة بعد.',
  invoicePaidInFullNote: 'فاتورة مدفوعة بالكامل',
  invoicePartialReceiptNote: 'تحصيل جزئي للفاتورة',
  posReceiptSettlementNote: 'تسوية إيصال نقطة بيع',
  directAccountPaymentNote: 'سداد مباشر على الحساب',
  invoiceInstallmentDefault: 'قسط فاتورة',
  customerAccountLabel: 'حساب عميل',
  salesStmtFooterLeft: 'كشف مدفوعات المبيعات عبر Omni-Suite',
  salesStmtFooterRight: 'سجل المبيعات والتحصيل المعتمد',
  allSalesScope: 'جميع المبيعات والمستحقات',
  allInvoicesScope: 'جميع الفواتير والمستحقات',

  customerStmtTitle: 'كشف حساب العميل',
  accountIdLabel: 'معرف الحساب',
  clientLedgerScope: 'دفتر حساب العميل',
  statementIssuedFor: 'كشف حساب صادر للعميل',
  noPhoneEmailRegistered: 'لا يوجد هاتف أو بريد مسجل',
  telColon: 'هاتف:',
  netOutstandingBalance: 'صافي الرصيد المستحق',
  receivableBalanceDueTag: 'رصيد مستحق للتحصيل',
  customerAdvanceCreditTag: 'رصيد دفعة مقدمة للعميل',
  accountFullySettledTag: 'الحساب مسدد بالكامل',
  kpiTotalBilledDebits: 'إجمالي الفواتير (مدين)',
  kpiCreditsReceived: 'المسدد والمرتجعات (دائن)',
  kpiNetBalanceDue: 'صافي الرصيد المستحق',
  kpiInvoicesEntries: 'الفواتير / القيود',
  invShort: 'فاتورة',
  logShort: 'قيد',
  paymentsCollectedByMethod: 'المدفوعات المحصلة حسب الطريقة',
  sec1CustomerLedger: 'القسم 1: دفتر الحساب الزمني والرصيد الجاري',
  thVoucherTxDetails: 'السند / تفاصيل المعاملة',
  thDebit: 'مدين (+)',
  thCredit: 'دائن (-)',
  thBalance: 'الرصيد',
  noCustomerTimelineEntries: 'لا توجد فواتير أو مدفوعات أو مرتجعات مسجلة لهذا العميل بعد.',
  statementTotals: 'إجماليات الكشف',
  sec2StockReturns: 'القسم 2: ملخص مرتجعات البضاعة التفصيلي',
  thReturnedItemDesc: 'وصف الصنف المرتجع',
  thQtyReturned: 'الكمية المرتجعة',
  thRefundRate: 'سعر المرتجع',
  thCreditedAmount: 'المبلغ المخصوم',
  returnedItemFallback: 'صنف مرتجع',
  directReceiptPrefix: 'سند قبض مباشر',
  stockReturnCreditPrefix: 'إشعار مرتجع بضاعة',
  invoiceShortPrefix: 'فاتورة',
  paymentShortPrefix: 'دفعة',
  customerStmtFooterLeft: 'كشف حساب العميل عبر Omni-Suite',

  customersDirTitle: 'كشف أرصدة العملاء',
  statementRefLabel: 'مرجع الكشف',
  allCustomersScope: 'جميع العملاء',
  kpiTotalCustomers: 'إجمالي العملاء',
  dueWord: 'عليهم مستحقات',
  kpiTotalBilledSales: 'إجمالي المبيعات المفوترة',
  kpiCollectedCredits: 'المحصل والأرصدة الدائنة',
  customerCollectionsByMethod: 'تحصيلات العملاء حسب طريقة الدفع',
  sec1CustomersRegister: 'القسم 1: سجل حسابات العملاء والمستحقات',
  thCustomerContact: 'العميل / بيانات الاتصال',
  thInvs: 'الفواتير',
  thBilled: 'المفوتر',
  thCredits: 'المدفوع',
  noCustomersFound: 'لا توجد حسابات عملاء في هذا الفلتر.',
  totalsUpper: 'الإجمالي',
  customersDirFooterLeft: 'كشف مستحقات العملاء عبر Omni-Suite',
  customersDirFooterRight: 'ملخص حسابات العملاء والتحصيل المعتمد',

  pnlTitle: 'تقرير الأرباح والخسائر',
  reportRefLabel: 'مرجع التقرير',
  businessPnlOverview: 'ملخص الأرباح والخسائر',
  netOperatingLoss: 'صافي خسارة التشغيل',
  netOperatingProfit: 'صافي ربح التشغيل',
  breakEvenPosition: 'نقطة التعادل',
  inLossTag: 'في خسارة',
  inProfitTag: 'في ربح',
  breakEvenTag: 'تعادل',
  grossRevenueWord: 'إجمالي الإيرادات',
  minusOperatingExpensesWord: 'ناقص المصروفات التشغيلية',
  operatingMarginColon: 'هامش التشغيل:',
  activeCustomersColon: 'العملاء النشطون:',
  catalogSkusColon: 'أصناف المخزون:',
  kpiTotalSalesRevenue: 'إجمالي المبيعات / الإيرادات',
  kpiTotalExpenses: 'إجمالي المصروفات',
  kpiCollectedCashBank: 'المحصل (نقد / بنك)',
  settledReceiptsSub: 'المقبوضات المسددة',
  kpiPendingReceivables: 'المستحقات قيد التحصيل',
  unpaidBillsWord: 'فواتير غير مدفوعة',
  salesReceiptsByMethod: 'المبيعات والمقبوضات حسب طريقة الدفع',
  sec1ConsolidatedPnl: '1. قائمة الأرباح والخسائر والملخص المالي الموحد',
  thFinancialAccount: 'الحساب المالي',
  thDetailsVolume: 'التفاصيل / الحجم',
  pnlRowGrossSales: 'إجمالي المبيعات والإيرادات',
  pnlRowGrossSalesDet: 'مبيعات نقاط البيع والفواتير المستقلة',
  pnlRowTotalInvoiced: 'إجمالي الفواتير الصادرة',
  pnlRowTotalInvoicedDet: 'إجمالي الفواتير المصدرة',
  pnlRowCollections: 'التحصيلات النقدية والبنكية',
  pnlRowCollectionsDet: 'تدفقات الفواتير ونقاط البيع المسددة',
  pnlRowPendingRec: 'مستحقات العملاء المعلقة',
  pnlRowPendingRecDet: 'فواتير غير مدفوعة / جزئية',
  pnlRowExpenses: 'المصروفات التشغيلية (الصادرة)',
  pnlRowExpensesDet: 'سندات مصروفات مسجلة',
  pnlRowPurchases: 'مشتريات المخزون المسجلة',
  pnlRowReturns: 'مرتجعات ومردودات العملاء',
  pnlRowReturnsDet: 'قيود مرتجع مخزون',
  pnlRowInventory: 'تقييم المخزون (بالتكلفة)',
  retailWord: 'بسعر البيع:',
  lowStockWord: 'مخزون منخفض:',
  netBreakEvenResult: 'صافي نتيجة التعادل',
  netMarginColon: 'صافي الهامش:',
  secExpenseBreakdown: 'توزيع المصروفات حسب الفئة',
  thCategory: 'الفئة',
  thEntries: 'القيود',
  thSharePct: 'النسبة %',
  thTotalAmount: 'المبلغ الإجمالي',
  totalOperatingExpenses: 'إجمالي المصروفات التشغيلية',
  generalExpensesLabel: 'مصروفات عامة',
  secTopProducts: 'أداء المنتجات الأكثر مبيعاً',
  thRank: 'الترتيب',
  thProductName: 'اسم المنتج',
  thQtySold: 'الكمية المباعة',
  thInHand: 'المتوفر',
  thRevenue: 'الإيرادات',
  secIncomeStream: 'سجل الإيرادات والمبيعات',
  latestWord: 'أحدث',
  thParticulars: 'التفاصيل',
  saleFallback: 'بيع',
  secExpenseOutflows: 'سجل المصروفات والتدفقات الخارجة',
  thRecipientVendor: 'المستلم / المورد',
  thCategoryDescMethod: 'الفئة / الوصف والطريقة',
  secPendingReceivables: 'المستحقات والفواتير غير المسددة',
  thInvNum: 'الفاتورة #',
  thDueDate: 'تاريخ الاستحقاق',
  pendingReceivablesTotals: 'إجمالي المستحقات المعلقة',
  secLowStockAlerts: 'تنبيهات انخفاض المخزون وإعادة الطلب',
  thMinAlert: 'حد التنبيه',
  dashboardFooterLeft: 'تقرير الأرباح والخسائر عبر Omni-Suite',

  expenseDetailsTitle: 'تفاصيل المصروف',
  expenseNumLabel: 'رقم المصروف',
  paidToRecipient: 'مدفوع إلى / المستلم',
  vendorRecipient: 'المورد / المستلم',
  categoryColon: 'الفئة:',
  thExpenseAmount: 'مبلغ المصروف',
  expenseNotesAudit: 'ملاحظات وتدقيق المصروف',
  totalExpenseAmountLabel: 'إجمالي مبلغ المصروف',
  expenseInstallmentsTitle: 'سجل أقساط وسداد المصروف',
  partialExpensePayment: 'دفعة مصروف جزئية',
  expenseForWord: 'مصروف لصالح',
  expenseFooterLeft: 'سند مصروف صادر عبر نظام Omni-Suite.',
  expenseFooterRight: 'سجل المصاريف التشغيلية والسداد',
  expenseStatementTitle: 'كشف المصروفات',
  recordsLabel: 'السجلات',
  vouchersWord: 'سندات',
  expensePaymentsByMethod: 'مدفوعات المصروفات حسب الطريقة',
  sec1ExpenseRegister: '1. سجل سندات المصروفات والتسويات',
  noExpenseVouchers: 'لم يتم العثور على سندات مصروفات في الفلتر المحدد.',
  expenseRegisterTotals: 'إجماليات سجل المصروفات',
  expenseStmtFooterLeft: 'كشف المصروفات عبر Omni-Suite',
  expenseStmtFooterRight: 'سجل المصروفات التشغيلية المعتمد',
  allCategoriesScope: 'جميع الفئات',
  allStatusesScope: 'جميع الحالات',
  allRecordsScope: 'جميع السجلات',
};

const UR_LABELS: PdfLabelDictionary = {
  phoneLabel: 'فون',
  emailLabel: 'ای میل',
  taxRefLabel: 'ٹیکس نمبر (TRN)',
  generatedLabel: 'تاریخ اجراء',
  scopeLabel: 'دائرہ کار',
  currencyLabel: 'کرنسی',
  dateLabel: 'تاریخ',
  scanToVerify: 'تصدیق کے لیے اسکین کریں',
  businessNameFallback: 'کاروبار کا نام',
  adminAddressFallback: 'کمپنی کا پتہ',
  naLabel: 'دستیاب نہیں',
  pageLabel: 'صفحہ',
  ofLabel: 'از',
  settledColon: 'وصول/ادا:',
  remainingDueColon: 'بقایا:',
  entriesWord: 'اندراجات',
  moreWord: 'مزید',
  installmentWord: 'قسط',
  noDateLabel: '-',

  thIndex: '#',
  thDate: 'تاریخ',
  thMethod: 'طریقہ',
  thRefNote: 'حوالہ / نوٹ',
  thCumulativePaid: 'مجموعی ادائیگی',
  thAmountPaid: 'ادا شدہ رقم',
  thReceived: 'وصول شدہ',
  thStatus: 'حالت',
  thTotal: 'کل رقم',
  thPaid: 'ادا/وصول',
  thDue: 'بقایا',
  thBalanceDue: 'واجب الادا بقایا',
  thAmount: 'رقم',
  thDescription: 'تفصیل',

  methodCash: 'نقد',
  methodCard: 'کارڈ',
  methodBank: 'بینک ٹرانسفر',
  methodCredit: 'ادھار / کریڈٹ',
  methodOther: 'دیگر',
  methodCardPos: 'کارڈ / پی او ایس',
  methodOtherAdv: 'دیگر / ایڈوانس',

  statusPaidFull: 'مکمل ادا شدہ',
  statusPaid: 'ادا شدہ',
  statusPartial: 'جزوی ادا شدہ',
  statusPartiallyPaid: 'جزوی ادائیگی',
  statusUnpaid: 'غیر ادا شدہ',
  statusUnpaidDue: 'غیر ادا شدہ / بقایا',
  statusPending: 'زیر التواء',
  statusPendingSettlement: 'ادائیگی باقی',
  statusOverdue: 'میعاد گزر چکی',
  statusStandardInvoice: 'نارمل انوائس',
  statusStandard: 'نارمل',
  statusCreditDue: 'ادھار باقی',
  statusDue: 'واجب الادا',
  statusAdvance: 'ایڈوانس',
  statusSettled: 'حساب بے باق',

  catOperations: 'آپریشنز',
  catMarketing: 'مارکیٹنگ',
  catSalaries: 'تنخواہیں',
  catRent: 'کرایہ',
  catUtilities: 'بجلی / یوٹیلٹیز',
  catInventoryPurchase: 'اسٹاک خریداری',
  catOther: 'دیگر',
  catGeneral: 'عمومی',
  catWholesale: 'تھوک (ہول سیل)',
  catDirectSale: 'براہ راست سیل',

  taxInvoiceTitle: 'ٹیکس انوائس',
  invoiceTitle: 'انوائس',
  taxReceiptTitle: 'ٹیکس انوائس / رسید',
  receiptTitle: 'انوائس / رسید',
  invoiceNumberLabel: 'انوائس نمبر',
  issueDateLabel: 'تاریخ اجراء',
  dueDateLabel: 'آخری تاریخ',
  billedToLabel: 'بل بنام (کسٹمر)',
  walkInCustomer: 'نقد گاہک (Walk-In)',
  counterWalkIn: 'کاؤنٹر کسٹمر',
  directTemporaryCustomer: 'براہ راست / عارضی کسٹمر',
  clientAccount: 'کسٹمر اکاؤنٹ',
  addrColon: 'پتہ:',
  paymentStatusLabel: 'ادائیگی کی حالت',
  balanceDueColon: 'بقایا واجبات:',
  totalColon: 'کل رقم:',
  methodColon: 'طریقہ:',
  paidShort: 'وصول/ادا:',
  standardRecordLabel: 'نارمل ریکارڈ',
  thDescParticulars: 'تفصیل / اشیاء',
  thQty: 'مقدار',
  thUnitPrice: 'فی یونٹ قیمت',
  thLineTotal: 'کل قیمت',
  saleInvoiceParticulars: 'فروخت / انوائس تفصیلات',
  notesTermsLabel: 'شرائط و نوٹس',
  defaultInvoiceRemarks: 'آپ کے تعاون کا شکریہ! براہ کرم مقررہ تاریخ تک ادائیگی مکمل کریں۔',
  authorizedElectronicInvoice: 'مجاز الیکٹرانک انوائس دستاویز۔',
  subtotalLabel: 'ذیلی کل',
  taxLabel: 'ٹیکس',
  discountLabel: 'رعایت / ڈسکاؤنٹ',
  totalPayableLabel: 'کل واجب الادا',
  amountPaidLabel: 'وصول شدہ رقم',
  balanceDueTitleLabel: 'بقایا رقم',
  paymentInstallmentsTitle: 'اقساط اور وصولی کی تفصیل',
  partialPaymentReceived: 'جزوی رقم وصول ہوئی',
  initialPartialPayment: 'ابتدائی جزوی ادائیگی',
  invoiceFooterLeft: 'انوائس بذریعہ اومنی سویٹ تیار کی گئی۔',
  invoiceFooterRight: 'آپ کے اعتماد اور کاروبار کا شکریہ!',
  receiptFooterLeft: 'تصدیق شدہ پوائنٹ آف سیل رسید',
  receiptFooterRight: 'خریداری کا شکریہ!',

  purchaseDetailsTitle: 'پرچیز تفصیلات (خریداری)',
  purchaseNumLabel: 'پرچیز نمبر',
  supplierVendorLabel: 'سپلائر / وینڈر',
  wholesaleSupplier: 'ہول سیل سپلائر',
  catalogSkuLinked: 'کیٹلاگ ایس کے یو',
  directInventoryAcq: 'براہ راست اسٹاک خریداری',
  settlementStatusLabel: 'ادائیگی کی حالت',
  pendingColon: 'بقایا:',
  thMerchandiseItem: 'مال / آئٹم',
  thSku: 'کوڈ SKU',
  thUnitCost: 'فی یونٹ لاگت',
  thTotalCost: 'کل لاگت',
  merchandiseStock: 'تجارتی اسٹاک',
  purchaseNotesAuditLabel: 'پرچیز نوٹس اور آڈٹ',
  recordedTimestampColon: 'اندراج کا وقت:',
  totalPurchaseCostLabel: 'کل خریداری لاگت',
  purchaseDefaultRemarksPrefix: 'پرچیز واؤچر درج تاریخ',
  fromWord: 'از',
  viaWord: 'بذریعہ',
  supplierInstallmentsTitle: 'سپلائر اقساط اور ادائیگی کا ریکارڈ',
  partialSupplierPayment: 'سپلائر کو جزوی ادائیگی',
  purchaseFooterLeft: 'پرچیز واؤچر بذریعہ اومنی سویٹ تیار کیا گیا۔',
  purchaseFooterRight: 'سپلائر خریداری و ادائیگی ریکارڈ',

  purchaseStatementTitle: 'پرچیز ادائیگیوں کا اسٹیٹمنٹ',
  summaryLabel: 'خلاصہ',
  ordersWord: 'آرڈرز',
  paymentsWord: 'ادائیگیاں',
  kpiTotalPurchases: 'کل خریداری',
  kpiTotalPaidSuppliers: 'سپلائرز کو کل ادائیگی',
  kpiPayableBalanceDue: 'واجب الادا بقایا',
  kpiPaymentTransactions: 'ادائیگی کی ٹرانزیکشنز',
  supplierPaymentsByMethod: 'طریقہ کار کے مطابق سپلائر ادائیگیاں',
  sec1PurchaseOrders: '1. پرچیز آرڈرز اور ادائیگی رجسٹر',
  thVoucher: 'واؤچر',
  thSupplier: 'سپلائر',
  thItemMethod: 'آئٹم / طریقہ',
  noPurchasesAvailable: 'منتخب فلٹر کے لیے کوئی پرچیز ریکارڈ موجود نہیں۔',
  purchaseRegisterTotals: 'پرچیز رجسٹر کل میزان',
  sec2SupplierPayLog: '2. سپلائر اقساط اور ادائیگیوں کا تفصیلی لاگ',
  totalPaidColon: 'کل ادا شدہ:',
  thPayDate: 'ادائیگی تاریخ',
  thVoucherNum: 'واؤچر #',
  thNoteParticulars: 'نوٹ / تفصیلات',
  noSupplierPayments: 'ابھی تک سپلائر کی کوئی ادائیگی درج نہیں ہوئی۔',
  supplierSettlementDefault: 'سپلائر ادائیگی',
  purchaseStmtFooterLeft: 'پرچیز پیمنٹس اسٹیٹمنٹ بذریعہ اومنی سویٹ',
  purchaseStmtFooterRight: 'تصدیق شدہ سپلائر ادائیگی کھاتہ',
  allPurchasesScope: 'تمام خریداری',

  salesStatementTitle: 'سیلز اور وصولیوں کا اسٹیٹمنٹ',
  receiptsWord: 'رسیدیں',
  kpiTotalSalesBilled: 'کل فروخت / بلنگ',
  kpiPaymentsCollected: 'وصول شدہ رقوم',
  kpiReceivablesDue: 'باقی وصولیاں',
  kpiPaymentReceipts: 'ادائیگی کی رسیدیں',
  collectionsByMethod: 'طریقہ کار کے مطابق وصولیاں',
  sec1SalesRegister: '1. سیلز اور انوائس وصولی رجسٹر',
  thRefInv: 'حوالہ / انوائس #',
  thCustomerItems: 'کسٹمر / اشیاء',
  noSalesAvailable: 'منتخب دائرہ کار میں کوئی سیل یا انوائس موجود نہیں۔',
  salesRegisterTotals: 'سیلز رجسٹر کل میزان',
  sec2SalesPaySchedule: '2. موصولہ ادائیگیوں اور اقساط کی تفصیل',
  totalCollectedColon: 'کل وصول شدہ:',
  thCustomer: 'کسٹمر',
  noReceivedPayments: 'ابھی تک کوئی وصول شدہ ادائیگی درج نہیں ہوئی۔',
  invoicePaidInFullNote: 'انوائس مکمل ادا ہو گئی',
  invoicePartialReceiptNote: 'انوائس کی جزوی وصولی',
  posReceiptSettlementNote: 'پوائنٹ آف سیل رسید ادائیگی',
  directAccountPaymentNote: 'اکاؤنٹ میں براہ راست وصولی',
  invoiceInstallmentDefault: 'انوائس قسط',
  customerAccountLabel: 'کسٹمر اکاؤنٹ',
  salesStmtFooterLeft: 'سیلز پیمنٹس اسٹیٹمنٹ بذریعہ اومنی سویٹ',
  salesStmtFooterRight: 'تصدیق شدہ سیلز و کسٹمر وصولی کھاتہ',
  allSalesScope: 'تمام سیلز اور بقایا جات',
  allInvoicesScope: 'تمام انوائسز اور بقایا جات',

  customerStmtTitle: 'کسٹمر اکاؤنٹ اسٹیٹمنٹ',
  accountIdLabel: 'اکاؤنٹ آئی ڈی',
  clientLedgerScope: 'کسٹمر لیجر',
  statementIssuedFor: 'اسٹیٹمنٹ برائے کسٹمر',
  noPhoneEmailRegistered: 'فون یا ای میل درج نہیں',
  telColon: 'فون:',
  netOutstandingBalance: 'خالص بقایا بیلنس',
  receivableBalanceDueTag: 'وصول طلب بقایا رقم',
  customerAdvanceCreditTag: 'کسٹمر ایڈوانس کریڈٹ',
  accountFullySettledTag: 'اکاؤنٹ مکمل کلیئر ہے',
  kpiTotalBilledDebits: 'کل بلنگ (ڈیبٹ)',
  kpiCreditsReceived: 'وصولی و واپسی (کریڈٹ)',
  kpiNetBalanceDue: 'خالص واجب الادا',
  kpiInvoicesEntries: 'انوائسز / اندراجات',
  invShort: 'انوائس',
  logShort: 'اندراج',
  paymentsCollectedByMethod: 'طریقہ کار کے مطابق وصولیاں',
  sec1CustomerLedger: 'حصہ 1: تاریخ وار اکاؤنٹ لیجر اور بیلنس',
  thVoucherTxDetails: 'واؤچر / لین دین کی تفصیل',
  thDebit: 'ڈیبٹ (+)',
  thCredit: 'کریڈٹ (-)',
  thBalance: 'بیلنس',
  noCustomerTimelineEntries: 'اس کسٹمر کے لیے ابھی تک کوئی انوائس، ادائیگی یا واپسی درج نہیں ہے۔',
  statementTotals: 'اسٹیٹمنٹ کل میزان',
  sec2StockReturns: 'حصہ 2: واپس کردہ مال کی تفصیل',
  thReturnedItemDesc: 'واپس شدہ شے کی تفصیل',
  thQtyReturned: 'واپس مقدار',
  thRefundRate: 'واپسی ریٹ',
  thCreditedAmount: 'کریڈٹ رقم',
  returnedItemFallback: 'واپس کردہ شے',
  directReceiptPrefix: 'براہ راست رسید',
  stockReturnCreditPrefix: 'مال واپسی کریڈٹ',
  invoiceShortPrefix: 'انوائس',
  paymentShortPrefix: 'وصولی',
  customerStmtFooterLeft: 'کسٹمر اکاؤنٹ اسٹیٹمنٹ بذریعہ اومنی سویٹ',

  customersDirTitle: 'کسٹمرز وصولیوں کا اسٹیٹمنٹ',
  statementRefLabel: 'اسٹیٹمنٹ حوالہ',
  allCustomersScope: 'تمام کسٹمرز',
  kpiTotalCustomers: 'کل کسٹمرز',
  dueWord: 'بقایا دار',
  kpiTotalBilledSales: 'کل بل شدہ فروخت',
  kpiCollectedCredits: 'وصول شدہ و کریڈٹس',
  customerCollectionsByMethod: 'طریقہ کار کے مطابق کسٹمر وصولیاں',
  sec1CustomersRegister: 'حصہ 1: کسٹمرز اکاؤنٹس اور بقایا جات رجسٹر',
  thCustomerContact: 'کسٹمر / رابطہ',
  thInvs: 'انوائسز',
  thBilled: 'کل بل',
  thCredits: 'وصول شدہ',
  noCustomersFound: 'اس فلٹر میں کوئی کسٹمر موجود نہیں۔',
  totalsUpper: 'کل میزان',
  customersDirFooterLeft: 'کسٹمرز بقایا اسٹیٹمنٹ بذریعہ اومنی سویٹ',
  customersDirFooterRight: 'تصدیق شدہ کسٹمر اکاؤنٹس و وصولی خلاصہ',

  pnlTitle: 'منافع اور نقصان کا بیان (P&L)',
  reportRefLabel: 'رپورٹ حوالہ',
  businessPnlOverview: 'کاروباری منافع و نقصان کا جائزہ',
  netOperatingLoss: 'خالص آپریٹنگ نقصان',
  netOperatingProfit: 'خالص آپریٹنگ منافع',
  breakEvenPosition: 'برابری کی سطح (Break-Even)',
  inLossTag: 'نقصان میں',
  inProfitTag: 'منافع میں',
  breakEvenTag: 'برابر',
  grossRevenueWord: 'کل آمدن',
  minusOperatingExpensesWord: 'منفی آپریٹنگ اخراجات',
  operatingMarginColon: 'منافع کا تناسب:',
  activeCustomersColon: 'فعال کسٹمرز:',
  catalogSkusColon: 'کیٹلاگ اشیاء:',
  kpiTotalSalesRevenue: 'کل فروخت / آمدن',
  kpiTotalExpenses: 'کل اخراجات',
  kpiCollectedCashBank: 'وصول شدہ (نقد/بینک)',
  settledReceiptsSub: 'وصول شدہ رقوم',
  kpiPendingReceivables: 'واجب الوصول بقایا',
  unpaidBillsWord: 'بقایا بل',
  salesReceiptsByMethod: 'طریقہ کار کے مطابق فروخت اور وصولیاں',
  sec1ConsolidatedPnl: '1. مجموعی منافع و نقصان اور مالیاتی خلاصہ',
  thFinancialAccount: 'مالیاتی کھاتہ',
  thDetailsVolume: 'تفصیل / تعداد',
  pnlRowGrossSales: 'کل فروخت اور آمدن',
  pnlRowGrossSalesDet: 'پوائنٹ آف سیل اور غیر منسلک انوائسز',
  pnlRowTotalInvoiced: 'کل جاری کردہ انوائس بلنگ',
  pnlRowTotalInvoicedDet: 'کل انوائسز جاری ہوئیں',
  pnlRowCollections: 'نقد اور بینک وصولیاں',
  pnlRowCollectionsDet: 'انوائس اور سیلز سے وصول شدہ رقم',
  pnlRowPendingRec: 'کسٹمرز پر بقایا وصولیاں',
  pnlRowPendingRecDet: 'غیر ادا شدہ / جزوی انوائسز',
  pnlRowExpenses: 'آپریٹنگ اخراجات (خرچ)',
  pnlRowExpensesDet: 'درج شدہ اخراجات کے واؤچرز',
  pnlRowPurchases: 'درج شدہ اسٹاک خریداری',
  pnlRowReturns: 'کسٹمر واپسی / ریفنڈ',
  pnlRowReturnsDet: 'اسٹاک واپسی اندراجات',
  pnlRowInventory: 'انوینٹری کی مالیت (لاگت پر)',
  retailWord: 'فروخت قیمت:',
  lowStockWord: 'کم اسٹاک:',
  netBreakEvenResult: 'خالص برابری نتیجہ',
  netMarginColon: 'خالص مارجن:',
  secExpenseBreakdown: 'کیٹیگری کے لحاظ سے اخراجات',
  thCategory: 'کیٹیگری',
  thEntries: 'تعداد',
  thSharePct: 'حصہ %',
  thTotalAmount: 'کل رقم',
  totalOperatingExpenses: 'کل آپریٹنگ اخراجات',
  generalExpensesLabel: 'عمومی اخراجات',
  secTopProducts: 'سب سے زیادہ فروخت ہونے والی اشیاء',
  thRank: 'درجہ',
  thProductName: 'پراڈکٹ کا نام',
  thQtySold: 'فروخت مقدار',
  thInHand: 'موجود اسٹاک',
  thRevenue: 'آمدن',
  secIncomeStream: 'حالیہ آمدن اور فروخت',
  latestWord: 'تازہ ترین',
  thParticulars: 'تفصیلات',
  saleFallback: 'سیل',
  secExpenseOutflows: 'اخراجات کا تفصیلی لاگ',
  thRecipientVendor: 'وصول کنندہ / وینڈر',
  thCategoryDescMethod: 'کیٹیگری / تفصیل و طریقہ',
  secPendingReceivables: 'بقایا وصولیاں اور واجب الادا انوائسز',
  thInvNum: 'انوائس #',
  thDueDate: 'آخری تاریخ',
  pendingReceivablesTotals: 'بقایا وصولیوں کا کل میزان',
  secLowStockAlerts: 'کم اسٹاک اور ری آرڈر الرٹس',
  thMinAlert: 'کم از کم حد',
  dashboardFooterLeft: 'ڈیش بورڈ منافع و نقصان رپورٹ بذریعہ اومنی سویٹ',

  expenseDetailsTitle: 'خرچ کی تفصیلات',
  expenseNumLabel: 'خرچ نمبر',
  paidToRecipient: 'ادائیگی بنام / وصول کنندہ',
  vendorRecipient: 'وینڈر / وصول کنندہ',
  categoryColon: 'کیٹیگری:',
  thExpenseAmount: 'خرچ کی رقم',
  expenseNotesAudit: 'خرچ کے نوٹس اور آڈٹ',
  totalExpenseAmountLabel: 'کل خرچ کی رقم',
  expenseInstallmentsTitle: 'خرچ کی اقساط اور ادائیگی لاگ',
  partialExpensePayment: 'جزوی خرچ کی ادائیگی',
  expenseForWord: 'خرچ برائے',
  expenseFooterLeft: 'ایکسپینس واؤچر بذریعہ اومنی سویٹ تیار کیا گیا۔',
  expenseFooterRight: 'کاروباری اخراجات و ادائیگی ریکارڈ',
  expenseStatementTitle: 'اخراجات کا اسٹیٹمنٹ',
  recordsLabel: 'ریکارڈز',
  vouchersWord: 'واؤچرز',
  expensePaymentsByMethod: 'طریقہ کار کے مطابق اخراجات کی ادائیگی',
  sec1ExpenseRegister: '1. اخراجات کے واؤچرز اور ادائیگی رجسٹر',
  noExpenseVouchers: 'منتخب فلٹر کے مطابق کوئی خرچ واؤچر نہیں ملا۔',
  expenseRegisterTotals: 'اخراجات رجسٹر کل میزان',
  expenseStmtFooterLeft: 'اخراجات اسٹیٹمنٹ بذریعہ اومنی سویٹ',
  expenseStmtFooterRight: 'تصدیق شدہ کاروباری اخراجات رجسٹر',
  allCategoriesScope: 'تمام کیٹیگریز',
  allStatusesScope: 'تمام حالات',
  allRecordsScope: 'تمام ریکارڈز',
};

const HI_LABELS: PdfLabelDictionary = {
  phoneLabel: 'फ़ोन',
  emailLabel: 'ईमेल',
  taxRefLabel: 'टैक्स नंबर (TRN)',
  generatedLabel: 'जारी तिथि',
  scopeLabel: 'दायरा',
  currencyLabel: 'मुद्रा',
  dateLabel: 'दिनांक',
  scanToVerify: 'सत्यापन हेतु स्कैन करें',
  businessNameFallback: 'कंपनी का नाम',
  adminAddressFallback: 'कंपनी का पता',
  naLabel: 'उपलब्ध नहीं',
  pageLabel: 'पृष्ठ',
  ofLabel: 'का',
  settledColon: 'भुगतान:',
  remainingDueColon: 'शेष बकाया:',
  entriesWord: 'प्रविष्टियाँ',
  moreWord: 'अधिक',
  installmentWord: 'किस्त',
  noDateLabel: '-',

  thIndex: '#',
  thDate: 'दिनांक',
  thMethod: 'माध्यम',
  thRefNote: 'संदर्भ / नोट',
  thCumulativePaid: 'संचयी भुगतान',
  thAmountPaid: 'भुगतान राशि',
  thReceived: 'प्राप्त राशि',
  thStatus: 'स्थिति',
  thTotal: 'कुल राशि',
  thPaid: 'भुगतान',
  thDue: 'बकाया',
  thBalanceDue: 'शेष बकाया',
  thAmount: 'राशि',
  thDescription: 'विवरण',

  methodCash: 'नकद',
  methodCard: 'कार्ड',
  methodBank: 'बैंक ट्रांसफर',
  methodCredit: 'उधार / क्रेडिट',
  methodOther: 'अन्य',
  methodCardPos: 'कार्ड / POS',
  methodOtherAdv: 'अन्य / अग्रिम',

  statusPaidFull: 'पूर्ण भुगतान',
  statusPaid: 'भुगतान पूर्ण',
  statusPartial: 'आंशिक',
  statusPartiallyPaid: 'आंशिक भुगतान',
  statusUnpaid: 'अवैतनिक',
  statusUnpaidDue: 'अवैतनिक / बकाया',
  statusPending: 'लंबित',
  statusPendingSettlement: 'निपटान लंबित',
  statusOverdue: 'अतिदेय',
  statusStandardInvoice: 'सामान्य चालान',
  statusStandard: 'सामान्य',
  statusCreditDue: 'उधार शेष',
  statusDue: 'बकाया',
  statusAdvance: 'अग्रिम',
  statusSettled: 'निपटाया गया',

  catOperations: 'कार्य संचालन',
  catMarketing: 'विपणन',
  catSalaries: 'वेतन एवं भत्ते',
  catRent: 'किराया',
  catUtilities: 'उपयोगिता बिल',
  catInventoryPurchase: 'स्टॉक खरीद',
  catOther: 'अन्य',
  catGeneral: 'सामान्य',
  catWholesale: 'थोक',
  catDirectSale: 'सीधी बिक्री',

  taxInvoiceTitle: 'कर चालान (TAX INVOICE)',
  invoiceTitle: 'चालान (INVOICE)',
  taxReceiptTitle: 'कर चालान / रसीद',
  receiptTitle: 'चालान / रसीद',
  invoiceNumberLabel: 'चालान संख्या',
  issueDateLabel: 'जारी तिथि',
  dueDateLabel: 'देय तिथि',
  billedToLabel: 'ग्राहक विवरण (को प्रेषित)',
  walkInCustomer: 'वॉक-इन ग्राहक',
  counterWalkIn: 'काउंटर ग्राहक',
  directTemporaryCustomer: 'प्रत्यक्ष / अस्थायी ग्राहक',
  clientAccount: 'ग्राहक खाता',
  addrColon: 'पता:',
  paymentStatusLabel: 'भुगतान की स्थिति',
  balanceDueColon: 'शेष बकाया:',
  totalColon: 'कुल:',
  methodColon: 'माध्यम:',
  paidShort: 'प्राप्त:',
  standardRecordLabel: 'सामान्य रिकॉर्ड',
  thDescParticulars: 'विवरण / वस्तुएं',
  thQty: 'मात्रा',
  thUnitPrice: 'इकाई मूल्य',
  thLineTotal: 'कुल मूल्य',
  saleInvoiceParticulars: 'बिक्री / चालान विवरण',
  notesTermsLabel: 'नियम एवं टिप्पणियाँ',
  defaultInvoiceRemarks: 'हमारे साथ व्यापार करने के लिए धन्यवाद! कृपया देय तिथि तक भुगतान करें।',
  authorizedElectronicInvoice: 'अधिकृत इलेक्ट्रॉनिक चालान दस्तावेज़।',
  subtotalLabel: 'उप-योग',
  taxLabel: 'कर (Tax)',
  discountLabel: 'छूट',
  totalPayableLabel: 'कुल देय राशि',
  amountPaidLabel: 'भुगतान राशि',
  balanceDueTitleLabel: 'शेष देय राशि',
  paymentInstallmentsTitle: 'भुगतान किस्तें एवं संग्रह विवरण',
  partialPaymentReceived: 'आंशिक भुगतान प्राप्त',
  initialPartialPayment: 'प्रारंभिक आंशिक भुगतान',
  invoiceFooterLeft: 'Omni-Suite कंसोल द्वारा निर्मित चालान।',
  invoiceFooterRight: 'आपके व्यवसाय और विश्वास के लिए धन्यवाद!',
  receiptFooterLeft: 'सत्यापित पॉइंट ऑफ़ सेल रसीद',
  receiptFooterRight: 'खरीदारी के लिए धन्यवाद!',

  purchaseDetailsTitle: 'खरीद विवरण (PURCHASE)',
  purchaseNumLabel: 'खरीद संख्या',
  supplierVendorLabel: 'आपूर्तिकर्ता / विक्रेता',
  wholesaleSupplier: 'थोक आपूर्तिकर्ता',
  catalogSkuLinked: 'कैटलॉग SKU कोड',
  directInventoryAcq: 'प्रत्यक्ष स्टॉक खरीद',
  settlementStatusLabel: 'निपटान स्थिति',
  pendingColon: 'लंबित:',
  thMerchandiseItem: 'वस्तु / सामग्री',
  thSku: 'SKU कोड',
  thUnitCost: 'इकाई लागत',
  thTotalCost: 'कुल लागत',
  merchandiseStock: 'व्यापारिक स्टॉक',
  purchaseNotesAuditLabel: 'खरीद टिप्पणियाँ एवं ऑडिट',
  recordedTimestampColon: 'दर्ज समय:',
  totalPurchaseCostLabel: 'कुल खरीद लागत',
  purchaseDefaultRemarksPrefix: 'खरीद वाउचर दर्ज दिनांक',
  fromWord: 'से',
  viaWord: 'द्वारा',
  supplierInstallmentsTitle: 'आपूर्तिकर्ता भुगतान किस्तें एवं लॉग',
  partialSupplierPayment: 'आपूर्तिकर्ता को आंशिक भुगतान',
  purchaseFooterLeft: 'Omni-Suite द्वारा निर्मित खरीद वाउचर।',
  purchaseFooterRight: 'आपूर्तिकर्ता खरीद एवं निपटान रिकॉर्ड',

  purchaseStatementTitle: 'खरीद भुगतान विवरण',
  summaryLabel: 'सारांश',
  ordersWord: 'ऑर्डर',
  paymentsWord: 'भुगतान',
  kpiTotalPurchases: 'कुल खरीद',
  kpiTotalPaidSuppliers: 'आपूर्तिकर्ताओं को भुगतान',
  kpiPayableBalanceDue: 'देय शेष बकाया',
  kpiPaymentTransactions: 'भुगतान लेनदेन',
  supplierPaymentsByMethod: 'भुगतान माध्यम के अनुसार खरीद भुगतान',
  sec1PurchaseOrders: '1. खरीद ऑर्डर एवं निपटान रजिस्टर',
  thVoucher: 'वाउचर',
  thSupplier: 'आपूर्तिकर्ता',
  thItemMethod: 'वस्तु / माध्यम',
  noPurchasesAvailable: 'चयनित फ़िल्टर के लिए कोई खरीद रिकॉर्ड उपलब्ध नहीं है।',
  purchaseRegisterTotals: 'खरीद रजिस्टर कुल योग',
  sec2SupplierPayLog: '2. आपूर्तिकर्ता किस्त एवं भुगतान लॉग',
  totalPaidColon: 'कुल भुगतान:',
  thPayDate: 'भुगतान तिथि',
  thVoucherNum: 'वाउचर #',
  thNoteParticulars: 'नोट / विवरण',
  noSupplierPayments: 'अभी तक कोई आपूर्तिकर्ता भुगतान दर्ज नहीं है।',
  supplierSettlementDefault: 'आपूर्तिकर्ता निपटान',
  purchaseStmtFooterLeft: 'Omni-Suite खरीद भुगतान विवरण',
  purchaseStmtFooterRight: 'सत्यापित आपूर्तिकर्ता भुगतान खाता',
  allPurchasesScope: 'सभी खरीद',

  salesStatementTitle: 'बिक्री भुगतान विवरण',
  receiptsWord: 'रसीदें',
  kpiTotalSalesBilled: 'कुल बिक्री / बिलिंग',
  kpiPaymentsCollected: 'प्राप्त भुगतान',
  kpiReceivablesDue: 'बकाया प्राप्य राशि',
  kpiPaymentReceipts: 'भुगतान रसीदें',
  collectionsByMethod: 'भुगतान माध्यम के अनुसार संग्रह',
  sec1SalesRegister: '1. बिक्री एवं चालान संग्रह रजिस्टर',
  thRefInv: 'संदर्भ / चालान #',
  thCustomerItems: 'ग्राहक / वस्तुएं',
  noSalesAvailable: 'चयनित दायरे में कोई बिक्री या चालान नहीं मिला।',
  salesRegisterTotals: 'बिक्री रजिस्टर कुल योग',
  sec2SalesPaySchedule: '2. विस्तृत भुगतान रसीदें एवं किस्तें',
  totalCollectedColon: 'कुल प्राप्त:',
  thCustomer: 'ग्राहक',
  noReceivedPayments: 'अभी तक कोई प्राप्त भुगतान दर्ज नहीं हुआ है।',
  invoicePaidInFullNote: 'चालान पूर्ण भुगतान',
  invoicePartialReceiptNote: 'चालान आंशिक प्राप्ति',
  posReceiptSettlementNote: 'POS रसीद भुगतान',
  directAccountPaymentNote: 'सीधा खाता भुगतान',
  invoiceInstallmentDefault: 'चालान किस्त',
  customerAccountLabel: 'ग्राहक खाता',
  salesStmtFooterLeft: 'Omni-Suite बिक्री भुगतान विवरण',
  salesStmtFooterRight: 'सत्यापित बिक्री एवं संग्रह खाता',
  allSalesScope: 'सभी बिक्री और बकाया',
  allInvoicesScope: 'सभी चालान और बकाया',

  customerStmtTitle: 'ग्राहक खाता विवरण',
  accountIdLabel: 'खाता आईडी',
  clientLedgerScope: 'ग्राहक खाता बही',
  statementIssuedFor: 'ग्राहक विवरण जारी किया गया',
  noPhoneEmailRegistered: 'फ़ोन या ईमेल दर्ज नहीं',
  telColon: 'फ़ोन:',
  netOutstandingBalance: 'शुद्ध बकाया शेष',
  receivableBalanceDueTag: 'प्राप्य बकाया राशि',
  customerAdvanceCreditTag: 'ग्राहक अग्रिम जमा',
  accountFullySettledTag: 'खाता पूर्णतः चुकता',
  kpiTotalBilledDebits: 'कुल बिलिंग (डेबिट)',
  kpiCreditsReceived: 'प्राप्त एवं जमा (क्रेडिट)',
  kpiNetBalanceDue: 'शुद्ध शेष बकाया',
  kpiInvoicesEntries: 'चालान / प्रविष्टियाँ',
  invShort: 'चालान',
  logShort: 'प्रविष्टि',
  paymentsCollectedByMethod: 'माध्यम के अनुसार प्राप्त भुगतान',
  sec1CustomerLedger: 'भाग 1: तिथिवार खाता बही और चालू शेष',
  thVoucherTxDetails: 'वाउचर / लेनदेन विवरण',
  thDebit: 'डेबिट (+)',
  thCredit: 'क्रेडिट (-)',
  thBalance: 'शेष',
  noCustomerTimelineEntries: 'इस ग्राहक के लिए कोई चालान, भुगतान या वापसी दर्ज नहीं है।',
  statementTotals: 'विवरण कुल योग',
  sec2StockReturns: 'भाग 2: वापस किए गए माल का सारांश',
  thReturnedItemDesc: 'वापस की गई वस्तु',
  thQtyReturned: 'वापस मात्रा',
  thRefundRate: 'वापसी दर',
  thCreditedAmount: 'क्रेडिट राशि',
  returnedItemFallback: 'वापस वस्तु',
  directReceiptPrefix: 'प्रत्यक्ष रसीद',
  stockReturnCreditPrefix: 'स्टॉक वापसी क्रेडिट',
  invoiceShortPrefix: 'चालान',
  paymentShortPrefix: 'भुगतान',
  customerStmtFooterLeft: 'Omni-Suite ग्राहक खाता विवरण',

  customersDirTitle: 'ग्राहक बकाया विवरण',
  statementRefLabel: 'विवरण संदर्भ',
  allCustomersScope: 'सभी ग्राहक',
  kpiTotalCustomers: 'कुल ग्राहक',
  dueWord: 'बकाया',
  kpiTotalBilledSales: 'कुल बिल बिक्री',
  kpiCollectedCredits: 'प्राप्त एवं क्रेडिट',
  customerCollectionsByMethod: 'माध्यम के अनुसार ग्राहक संग्रह',
  sec1CustomersRegister: 'भाग 1: ग्राहक खाते एवं बकाया रजिस्टर',
  thCustomerContact: 'ग्राहक / संपर्क',
  thInvs: 'चालान',
  thBilled: 'बिल राशि',
  thCredits: 'प्राप्त/जमा',
  noCustomersFound: 'इस फ़िल्टर में कोई ग्राहक खाता नहीं मिला।',
  totalsUpper: 'कुल योग',
  customersDirFooterLeft: 'Omni-Suite ग्राहक बकाया विवरण',
  customersDirFooterRight: 'सत्यापित ग्राहक खाते एवं संग्रह सारांश',

  pnlTitle: 'लाभ और हानि विवरण (P&L)',
  reportRefLabel: 'रिपोर्ट संदर्भ',
  businessPnlOverview: 'व्यावसायिक लाभ-हानि अवलोकन',
  netOperatingLoss: 'शुद्ध परिचालन हानि',
  netOperatingProfit: 'शुद्ध परिचालन लाभ',
  breakEvenPosition: 'समतुल्य स्थिति (Break-Even)',
  inLossTag: 'हानि में',
  inProfitTag: 'लाभ में',
  breakEvenTag: 'समतुल्य',
  grossRevenueWord: 'कुल राजस्व',
  minusOperatingExpensesWord: 'घटा परिचालन व्यय',
  operatingMarginColon: 'परिचालन मार्जिन:',
  activeCustomersColon: 'सक्रिय ग्राहक:',
  catalogSkusColon: 'स्टॉक SKU:',
  kpiTotalSalesRevenue: 'कुल बिक्री / राजस्व',
  kpiTotalExpenses: 'कुल खर्च',
  kpiCollectedCashBank: 'प्राप्त (नकद/बैंक)',
  settledReceiptsSub: 'निपटाई गई प्राप्तियां',
  kpiPendingReceivables: 'लंबित बकाया राशि',
  unpaidBillsWord: 'अवैतनिक बिल',
  salesReceiptsByMethod: 'माध्यम के अनुसार बिक्री एवं प्राप्तियां',
  sec1ConsolidatedPnl: '1. समेकित लाभ-हानि एवं वित्तीय सारांश',
  thFinancialAccount: 'वित्तीय खाता विवरण',
  thDetailsVolume: 'विवरण / संख्या',
  pnlRowGrossSales: 'कुल बिक्री एवं राजस्व',
  pnlRowGrossSalesDet: 'POS बिक्री और सीधे चालान',
  pnlRowTotalInvoiced: 'कुल जारी चालान बिलिंग',
  pnlRowTotalInvoicedDet: 'कुल जारी चालान',
  pnlRowCollections: 'नकद एवं बैंक संग्रह',
  pnlRowCollectionsDet: 'निपटाए गए चालान व POS प्रवाह',
  pnlRowPendingRec: 'लंबित ग्राहक बकाया',
  pnlRowPendingRecDet: 'अवैतनिक / आंशिक चालान',
  pnlRowExpenses: 'परिचालन व्यय (खर्च)',
  pnlRowExpensesDet: 'दर्ज व्यय वाउचर',
  pnlRowPurchases: 'दर्ज स्टॉक खरीद',
  pnlRowReturns: 'ग्राहक वापसी / रिफंड',
  pnlRowReturnsDet: 'स्टॉक वापसी प्रविष्टियाँ',
  pnlRowInventory: 'इन्वेंट्री मूल्यांकन (लागत पर)',
  retailWord: 'खुदरा मूल्य:',
  lowStockWord: 'कम स्टॉक:',
  netBreakEvenResult: 'शुद्ध समतुल्य परिणाम',
  netMarginColon: 'शुद्ध मार्जिन:',
  secExpenseBreakdown: 'श्रेणी के अनुसार खर्च विवरण',
  thCategory: 'श्रेणी',
  thEntries: 'प्रविष्टियाँ',
  thSharePct: 'हिस्सा %',
  thTotalAmount: 'कुल राशि',
  totalOperatingExpenses: 'कुल परिचालन व्यय',
  generalExpensesLabel: 'सामान्य व्यय',
  secTopProducts: 'शीर्ष बिकने वाले उत्पाद',
  thRank: 'रैंक',
  thProductName: 'उत्पाद का नाम',
  thQtySold: 'बिकी मात्रा',
  thInHand: 'उपलब्ध',
  thRevenue: 'राजस्व',
  secIncomeStream: 'आय और बिक्री प्रवाह',
  latestWord: 'नवीनतम',
  thParticulars: 'विवरण',
  saleFallback: 'बिक्री',
  secExpenseOutflows: 'खर्च निकासी लॉग',
  thRecipientVendor: 'प्राप्तकर्ता / विक्रेता',
  thCategoryDescMethod: 'श्रेणी / विवरण और माध्यम',
  secPendingReceivables: 'लंबित बकाया एवं अवैतनिक चालान',
  thInvNum: 'चालान #',
  thDueDate: 'देय तिथि',
  pendingReceivablesTotals: 'लंबित बकाया कुल योग',
  secLowStockAlerts: 'कम स्टॉक और पुनःपूर्ति अलर्ट',
  thMinAlert: 'न्यूनतम सीमा',
  dashboardFooterLeft: 'Omni-Suite डैशबोर्ड लाभ एवं हानि विवरण',

  expenseDetailsTitle: 'खर्च विवरण (EXPENSE)',
  expenseNumLabel: 'खर्च संख्या',
  paidToRecipient: 'भुगतान प्राप्तकर्ता',
  vendorRecipient: 'विक्रेता / प्राप्तकर्ता',
  categoryColon: 'श्रेणी:',
  thExpenseAmount: 'खर्च राशि',
  expenseNotesAudit: 'खर्च टिप्पणियाँ एवं ऑडिट',
  totalExpenseAmountLabel: 'कुल खर्च राशि',
  expenseInstallmentsTitle: 'खर्च भुगतान किस्तें एवं लॉग',
  partialExpensePayment: 'आंशिक खर्च भुगतान',
  expenseForWord: 'खर्च हेतु',
  expenseFooterLeft: 'Omni-Suite द्वारा निर्मित खर्च वाउचर।',
  expenseFooterRight: 'व्यावसायिक व्यय एवं निपटान रिकॉर्ड',
  expenseStatementTitle: 'खर्च विवरण (STATEMENT)',
  recordsLabel: 'रिकॉर्ड',
  vouchersWord: 'वाउचर',
  expensePaymentsByMethod: 'माध्यम के अनुसार खर्च भुगतान',
  sec1ExpenseRegister: '1. खर्च वाउचर एवं निपटान रजिस्टर',
  noExpenseVouchers: 'चयनित फ़िल्टर के लिए कोई खर्च वाउचर नहीं मिला।',
  expenseRegisterTotals: 'खर्च रजिस्टर कुल योग',
  expenseStmtFooterLeft: 'Omni-Suite खर्च विवरण',
  expenseStmtFooterRight: 'सत्यापित परिचालन खर्च रजिस्टर',
  allCategoriesScope: 'सभी श्रेणियाँ',
  allStatusesScope: 'सभी स्थितियाँ',
  allRecordsScope: 'सभी रिकॉर्ड',
};

const BN_LABELS: PdfLabelDictionary = {
  phoneLabel: 'ফোন',
  emailLabel: 'ইমেল',
  taxRefLabel: 'ট্যাক্স নম্বর (TRN)',
  generatedLabel: 'প্রস্তুত তারিখ',
  scopeLabel: 'পরিসীমা',
  currencyLabel: 'মুদ্রা',
  dateLabel: 'তারিখ',
  scanToVerify: 'যাচাই করতে স্ক্যান করুন',
  businessNameFallback: 'কোম্পানির নাম',
  adminAddressFallback: 'কোম্পানির ঠিকানা',
  naLabel: 'প্রযোজ্য নয়',
  pageLabel: 'পৃষ্ঠা',
  ofLabel: 'এর',
  settledColon: 'পরিশোধিত:',
  remainingDueColon: 'বাকি বকেয়া:',
  entriesWord: 'টি এন্ট্রি',
  moreWord: 'আরও',
  installmentWord: 'কিস্তি',
  noDateLabel: '-',

  thIndex: '#',
  thDate: 'তারিখ',
  thMethod: 'পদ্ধতি',
  thRefNote: 'রেফারেন্স / নোট',
  thCumulativePaid: 'ক্রমবর্ধমান পরিশোধ',
  thAmountPaid: 'পরিশোধিত অর্থ',
  thReceived: 'প্রাপ্ত অর্থ',
  thStatus: 'অবস্থা',
  thTotal: 'মোট',
  thPaid: 'পরিশোধ',
  thDue: 'বকেয়া',
  thBalanceDue: 'বকেয়া ব্যালেন্স',
  thAmount: 'পরিমাণ',
  thDescription: 'বিবরণ',

  methodCash: 'নগদ',
  methodCard: 'কার্ড',
  methodBank: 'ব্যাংক স্থানান্তর',
  methodCredit: 'বাকি / ঋণ',
  methodOther: 'অন্যান্য',
  methodCardPos: 'কার্ড / পিওএস',
  methodOtherAdv: 'অন্যান্য / অগ্রিম',

  statusPaidFull: 'সম্পূর্ণ পরিশোধিত',
  statusPaid: 'পরিশোধিত',
  statusPartial: 'আংশিক',
  statusPartiallyPaid: 'আংশিক পরিশোধিত',
  statusUnpaid: 'অপরিশোধিত',
  statusUnpaidDue: 'অপরিশোধিত / বকেয়া',
  statusPending: 'মুলতুবি',
  statusPendingSettlement: 'নিষ্পত্তি বাকি',
  statusOverdue: 'মেয়াদোত্তীর্ণ',
  statusStandardInvoice: 'সাধারণ চালান',
  statusStandard: 'সাধারণ',
  statusCreditDue: 'বাকি বকেয়া',
  statusDue: 'বকেয়া',
  statusAdvance: 'অগ্রিম',
  statusSettled: 'নিষ্পত্তি',

  catOperations: 'কার্যপরিচালনা',
  catMarketing: 'মার্কেটিং',
  catSalaries: 'বেতন ও ভাতা',
  catRent: 'ভাড়া',
  catUtilities: 'ইউটিলিটি ও বিদ্যুৎ',
  catInventoryPurchase: 'পণ্য ক্রয়',
  catOther: 'অন্যান্য',
  catGeneral: 'সাধারণ',
  catWholesale: 'পাইকারি',
  catDirectSale: 'সরাসরি বিক্রয়',

  taxInvoiceTitle: 'ট্যাক্স ইনভয়েস',
  invoiceTitle: 'ইনভয়েস (চালান)',
  taxReceiptTitle: 'ট্যাক্স ইনভয়েস / রসিদ',
  receiptTitle: 'ইনভয়েস / রসিদ',
  invoiceNumberLabel: 'ইনভয়েস #',
  issueDateLabel: 'ইস্যু তারিখ',
  dueDateLabel: 'পরিশোধ তারিখ',
  billedToLabel: 'বিল প্রাপক (গ্রাহক)',
  walkInCustomer: 'নগদ গ্রাহক',
  counterWalkIn: 'কাউন্টার গ্রাহক',
  directTemporaryCustomer: 'সরাসরি / অস্থায়ী গ্রাহক',
  clientAccount: 'গ্রাহক অ্যাকাউন্ট',
  addrColon: 'ঠিকানা:',
  paymentStatusLabel: 'পরিশোধের অবস্থা',
  balanceDueColon: 'বকেয়া পরিমাণ:',
  totalColon: 'মোট:',
  methodColon: 'পদ্ধতি:',
  paidShort: 'পরিশোধ:',
  standardRecordLabel: 'সাধারণ রেকর্ড',
  thDescParticulars: 'বিবরণ / পণ্যসমূহ',
  thQty: 'পরিমাণ',
  thUnitPrice: 'একক মূল্য',
  thLineTotal: 'মোট মূল্য',
  saleInvoiceParticulars: 'বিক্রয় / চালানের বিবরণ',
  notesTermsLabel: 'নোট এবং শর্তাবলী',
  defaultInvoiceRemarks: 'আমাদের সাথে ব্যবসা করার জন্য ধন্যবাদ! অনুগ্রহ করে নির্ধারিত তারিখের মধ্যে পরিশোধ করুন।',
  authorizedElectronicInvoice: 'অনুমোদিত ইলেকট্রনিক চালান নথি।',
  subtotalLabel: 'উপ-মোট',
  taxLabel: 'ট্যাক্স',
  discountLabel: 'ছাড়',
  totalPayableLabel: 'সর্বমোট প্রদেয়',
  amountPaidLabel: 'পরিশোধিত অর্থ',
  balanceDueTitleLabel: 'বকেয়া ব্যালেন্স',
  paymentInstallmentsTitle: 'কিস্তি ও সংগ্রহের বিবরণ',
  partialPaymentReceived: 'আংশিক অর্থ গৃহীত',
  initialPartialPayment: 'প্রাথমিক আংশিক পরিশোধ',
  invoiceFooterLeft: 'Omni-Suite কনসোল দ্বারা তৈরি চালান।',
  invoiceFooterRight: 'ব্যবসা ও আস্থার জন্য আপনাকে ধন্যবাদ!',
  receiptFooterLeft: 'যাচাইকৃত পয়েন্ট অফ সেল রসিদ',
  receiptFooterRight: 'কেনাকাটার জন্য ধন্যবাদ!',

  purchaseDetailsTitle: 'ক্রয় বিবরণ (PURCHASE)',
  purchaseNumLabel: 'ক্রয় নম্বর #',
  supplierVendorLabel: 'সরবরাহকারী / বিক্রেতা',
  wholesaleSupplier: 'পাইকারি সরবরাহকারী',
  catalogSkuLinked: 'ক্যাটালগ SKU কোড',
  directInventoryAcq: 'সরাসরি স্টক ক্রয়',
  settlementStatusLabel: 'নিষ্পত্তির অবস্থা',
  pendingColon: 'বকেয়া:',
  thMerchandiseItem: 'পণ্য / সামগ্রী',
  thSku: 'SKU কোড',
  thUnitCost: 'একক খরচ',
  thTotalCost: 'মোট খরচ',
  merchandiseStock: 'বাণিজ্যিক স্টক',
  purchaseNotesAuditLabel: 'ক্রয় নোট ও অডিট',
  recordedTimestampColon: 'রেকর্ডের সময়:',
  totalPurchaseCostLabel: 'মোট ক্রয় খরচ',
  purchaseDefaultRemarksPrefix: 'ক্রয় ভাউচার রেকর্ড তারিখ',
  fromWord: 'হতে',
  viaWord: 'মাধ্যমে',
  supplierInstallmentsTitle: 'সরবরাহকারী কিস্তি ও পরিশোধের লগ',
  partialSupplierPayment: 'সরবরাহকারীকে আংশিক পরিশোধ',
  purchaseFooterLeft: 'Omni-Suite দ্বারা তৈরি ক্রয় ভাউচার।',
  purchaseFooterRight: 'সরবরাহকারী ক্রয় ও নিষ্পত্তি রেকর্ড',

  purchaseStatementTitle: 'ক্রয় ও পরিশোধের বিবরণী',
  summaryLabel: 'সারাংশ',
  ordersWord: 'অর্ডার',
  paymentsWord: 'পরিশোধ',
  kpiTotalPurchases: 'মোট ক্রয়',
  kpiTotalPaidSuppliers: 'সরবরাহকারীদের পরিশোধিত',
  kpiPayableBalanceDue: 'প্রদেয় বকেয়া',
  kpiPaymentTransactions: 'পরিশোধ লেনদেন',
  supplierPaymentsByMethod: 'পদ্ধতি অনুযায়ী সরবরাহকারী পরিশোধ',
  sec1PurchaseOrders: '১. ক্রয় অর্ডার ও নিষ্পত্তি রেজিস্টার',
  thVoucher: 'ভাউচার',
  thSupplier: 'সরবরাহকারী',
  thItemMethod: 'পণ্য / পদ্ধতি',
  noPurchasesAvailable: 'নির্বাচিত পরিসীমায় কোনো ক্রয় রেকর্ড নেই।',
  purchaseRegisterTotals: 'ক্রয় রেজিস্টার সর্বমোট',
  sec2SupplierPayLog: '২. সরবরাহকারী কিস্তি ও পরিশোধের লগ',
  totalPaidColon: 'মোট পরিশোধ:',
  thPayDate: 'পরিশোধ তারিখ',
  thVoucherNum: 'ভাউচার #',
  thNoteParticulars: 'নোট / বিবরণ',
  noSupplierPayments: 'এখনও কোনো সরবরাহকারী পরিশোধ রেকর্ড করা হয়নি।',
  supplierSettlementDefault: 'সরবরাহকারী নিষ্পত্তি',
  purchaseStmtFooterLeft: 'Omni-Suite ক্রয় পরিশোধ বিবরণী',
  purchaseStmtFooterRight: 'যাচাইকৃত সরবরাহকারী পরিশোধ খাতা',
  allPurchasesScope: 'সকল ক্রয়',

  salesStatementTitle: 'বিক্রয় ও আদায় বিবরণী',
  receiptsWord: 'রসিদ',
  kpiTotalSalesBilled: 'মোট বিক্রয় / বিল',
  kpiPaymentsCollected: 'আদায়কৃত অর্থ',
  kpiReceivablesDue: 'বকেয়া প্রাপ্য',
  kpiPaymentReceipts: 'পরিশোধ রসিদ',
  collectionsByMethod: 'পদ্ধতি অনুযায়ী অর্থ সংগ্রহ',
  sec1SalesRegister: '১. বিক্রয় ও চালান সংগ্রহ রেজিস্টার',
  thRefInv: 'রেফারেন্স / চালান #',
  thCustomerItems: 'গ্রাহক / পণ্যসমূহ',
  noSalesAvailable: 'নির্বাচিত পরিসীমায় কোনো বিক্রয় বা চালান পাওয়া যায়নি।',
  salesRegisterTotals: 'বিক্রয় রেজিস্টার সর্বমোট',
  sec2SalesPaySchedule: '২. বিস্তারিত অর্থ সংগ্রহ ও কিস্তির তালিকা',
  totalCollectedColon: 'মোট সংগৃহীত:',
  thCustomer: 'গ্রাহক',
  noReceivedPayments: 'এখনও কোনো সংগৃহীত অর্থ রেকর্ড করা হয়নি।',
  invoicePaidInFullNote: 'চালান সম্পূর্ণ পরিশোধিত',
  invoicePartialReceiptNote: 'চালান আংশিক সংগ্রহ',
  posReceiptSettlementNote: 'POS রসিদ পরিশোধ',
  directAccountPaymentNote: 'সরাসরি অ্যাকাউন্ট পরিশোধ',
  invoiceInstallmentDefault: 'চালান কিস্তি',
  customerAccountLabel: 'গ্রাহক অ্যাকাউন্ট',
  salesStmtFooterLeft: 'Omni-Suite বিক্রয় ও আদায় বিবরণী',
  salesStmtFooterRight: 'যাচাইকৃত বিক্রয় ও সংগ্রহ খাতা',
  allSalesScope: 'সকল বিক্রয় ও বকেয়া',
  allInvoicesScope: 'সকল চালান ও বকেয়া',

  customerStmtTitle: 'গ্রাহক অ্যাকাউন্ট বিবরণী',
  accountIdLabel: 'অ্যাকাউন্ট আইডি',
  clientLedgerScope: 'গ্রাহক খাতা',
  statementIssuedFor: 'গ্রাহকের জন্য ইস্যুকৃত বিবরণী',
  noPhoneEmailRegistered: 'কোনো ফোন বা ইমেল নিবন্ধিত নেই',
  telColon: 'ফোন:',
  netOutstandingBalance: 'নিট বকেয়া ব্যালেন্স',
  receivableBalanceDueTag: 'প্রাপ্য বকেয়া অর্থ',
  customerAdvanceCreditTag: 'গ্রাহকের অগ্রিম জমা',
  accountFullySettledTag: 'অ্যাকাউন্ট সম্পূর্ণ নিষ্পত্তি',
  kpiTotalBilledDebits: 'মোট বিল (ডেবিট)',
  kpiCreditsReceived: 'জমা ও ফেরত (ক্রেডিট)',
  kpiNetBalanceDue: 'নিট বকেয়া',
  kpiInvoicesEntries: 'চালান / এন্ট্রি',
  invShort: 'চালান',
  logShort: 'এন্ট্রি',
  paymentsCollectedByMethod: 'পদ্ধতি অনুযায়ী সংগৃহীত অর্থ',
  sec1CustomerLedger: 'অংশ ১: তারিখভিত্তিক অ্যাকাউন্ট খাতা ও চলমান ব্যালেন্স',
  thVoucherTxDetails: 'ভাউচার / লেনদেনের বিবরণ',
  thDebit: 'ডেবিট (+)',
  thCredit: 'ক্রেডিট (-)',
  thBalance: 'ব্যালেন্স',
  noCustomerTimelineEntries: 'এই গ্রাহকের জন্য এখনও কোনো চালান, পরিশোধ বা ফেরত নেই।',
  statementTotals: 'বিবরণী সর্বমোট',
  sec2StockReturns: 'অংশ ২: ফেরতকৃত পণ্যের সারাংশ',
  thReturnedItemDesc: 'ফেরত পণ্যের বিবরণ',
  thQtyReturned: 'ফেরত পরিমাণ',
  thRefundRate: 'ফেরত মূল্য',
  thCreditedAmount: 'জমাকৃত অর্থ',
  returnedItemFallback: 'ফেরত পণ্য',
  directReceiptPrefix: 'সরাসরি রসিদ',
  stockReturnCreditPrefix: 'পণ্য ফেরত ক্রেডিট',
  invoiceShortPrefix: 'চালান',
  paymentShortPrefix: 'পরিশোধ',
  customerStmtFooterLeft: 'Omni-Suite গ্রাহক অ্যাকাউন্ট বিবরণী',

  customersDirTitle: 'গ্রাহকদের বকেয়া বিবরণী',
  statementRefLabel: 'বিবরণী রেফারেন্স',
  allCustomersScope: 'সকল গ্রাহক',
  kpiTotalCustomers: 'মোট গ্রাহক',
  dueWord: 'বকেয়া',
  kpiTotalBilledSales: 'মোট বিলকৃত বিক্রয়',
  kpiCollectedCredits: 'সংগৃহীত ও ক্রেডিট',
  customerCollectionsByMethod: 'পদ্ধতি অনুযায়ী গ্রাহক সংগ্রহ',
  sec1CustomersRegister: 'অংশ ১: গ্রাহক অ্যাকাউন্ট ও বকেয়া রেজিস্টার',
  thCustomerContact: 'গ্রাহক / যোগাযোগ',
  thInvs: 'চালান',
  thBilled: 'বিল',
  thCredits: 'জমা',
  noCustomersFound: 'এই ফিল্টারে কোনো গ্রাহক পাওয়া যায়নি।',
  totalsUpper: 'সর্বমোট',
  customersDirFooterLeft: 'Omni-Suite গ্রাহক বকেয়া বিবরণী',
  customersDirFooterRight: 'যাচাইকৃত গ্রাহক অ্যাকাউন্ট ও সংগ্রহ সারাংশ',

  pnlTitle: 'লাভ ও ক্ষতি বিবরণী (P&L)',
  reportRefLabel: 'রিপোর্ট রেফারেন্স',
  businessPnlOverview: 'ব্যবসায়িক লাভ-ক্ষতির সারসংক্ষেপ',
  netOperatingLoss: 'নিট পরিচালন ক্ষতি',
  netOperatingProfit: 'নিট পরিচালন মুনাফা',
  breakEvenPosition: 'সমান অবস্থা (Break-Even)',
  inLossTag: 'ক্ষতিতে',
  inProfitTag: 'লাভে',
  breakEvenTag: 'সমান',
  grossRevenueWord: 'মোট রাজস্ব',
  minusOperatingExpensesWord: 'বিয়োগ পরিচালন ব্যয়',
  operatingMarginColon: 'পরিচালন মার্জিন:',
  activeCustomersColon: 'সক্রিয় গ্রাহক:',
  catalogSkusColon: 'স্টক SKU:',
  kpiTotalSalesRevenue: 'মোট বিক্রয় / রাজস্ব',
  kpiTotalExpenses: 'মোট ব্যয়',
  kpiCollectedCashBank: 'আদায়কৃত (নগদ/ব্যাংক)',
  settledReceiptsSub: 'নিষ্পত্তিকৃত প্রাপ্তি',
  kpiPendingReceivables: 'বকেয়া প্রাপ্য',
  unpaidBillsWord: 'অপরিশোধিত বিল',
  salesReceiptsByMethod: 'পদ্ধতি অনুযায়ী বিক্রয় ও প্রাপ্তি',
  sec1ConsolidatedPnl: '১. সমন্বিত লাভ-ক্ষতি ও আর্থিক সারাংশ',
  thFinancialAccount: 'আর্থিক হিসাব খাত',
  thDetailsVolume: 'বিবরণ / পরিমাণ',
  pnlRowGrossSales: 'মোট বিক্রয় ও রাজস্ব',
  pnlRowGrossSalesDet: 'POS বিক্রয় ও সরাসরি চালান',
  pnlRowTotalInvoiced: 'মোট ইস্যুকৃত চালান বিল',
  pnlRowTotalInvoicedDet: 'মোট ইস্যুকৃত চালান',
  pnlRowCollections: 'নগদ ও ব্যাংক সংগ্রহ',
  pnlRowCollectionsDet: 'নিষ্পত্তিকৃত চালান ও POS প্রবাহ',
  pnlRowPendingRec: 'বকেয়া গ্রাহক প্রাপ্য',
  pnlRowPendingRecDet: 'অপরিশোধিত / আংশিক চালান',
  pnlRowExpenses: 'পরিচালন ব্যয় (খরচ)',
  pnlRowExpensesDet: 'রেকর্ডকৃত ব্যয় ভাউচার',
  pnlRowPurchases: 'রেকর্ডকৃত স্টক ক্রয়',
  pnlRowReturns: 'গ্রাহক ফেরত / রিফান্ড',
  pnlRowReturnsDet: 'পণ্য ফেরত এন্ট্রি',
  pnlRowInventory: 'মজুদ মূল্যায়ন (ক্রয়মূল্যে)',
  retailWord: 'বিক্রয়মূল্য:',
  lowStockWord: 'স্বল্প স্টক:',
  netBreakEvenResult: 'নিট সমান ফলাফল',
  netMarginColon: 'নিট মার্জিন:',
  secExpenseBreakdown: 'বিভাগ অনুযায়ী ব্যয়ের হিসাব',
  thCategory: 'বিভাগ',
  thEntries: 'এন্ট্রি',
  thSharePct: 'অংশ %',
  thTotalAmount: 'মোট পরিমাণ',
  totalOperatingExpenses: 'মোট পরিচালন ব্যয়',
  generalExpensesLabel: 'সাধারণ ব্যয়',
  secTopProducts: 'সর্বোচ্চ বিক্রিত পণ্যের তালিকা',
  thRank: 'ক্রম',
  thProductName: 'পণ্যের নাম',
  thQtySold: 'বিক্রিত পরিমাণ',
  thInHand: 'মজুদ',
  thRevenue: 'রাজস্ব',
  secIncomeStream: 'আয় ও বিক্রয় প্রবাহ',
  latestWord: 'সর্বশেষ',
  thParticulars: 'বিবরণ',
  saleFallback: 'বিক্রয়',
  secExpenseOutflows: 'ব্যয় নির্গমন লগ',
  thRecipientVendor: 'প্রাপক / বিক্রেতা',
  thCategoryDescMethod: 'বিভাগ / বিবরণ ও পদ্ধতি',
  secPendingReceivables: 'বকেয়া প্রাপ্য ও অপরিশোধিত চালান',
  thInvNum: 'চালান #',
  thDueDate: 'শেষ তারিখ',
  pendingReceivablesTotals: 'বকেয়া প্রাপ্য সর্বমোট',
  secLowStockAlerts: 'স্বল্প স্টক ও পুনঃপূরণ সতর্কতা',
  thMinAlert: 'সর্বনিম্ন সীমা',
  dashboardFooterLeft: 'Omni-Suite ড্যাশবোর্ড লাভ ও ক্ষতি বিবরণী',

  expenseDetailsTitle: 'ব্যয় বিবরণ (EXPENSE)',
  expenseNumLabel: 'ব্যয় নম্বর #',
  paidToRecipient: 'প্রাপককে পরিশোধিত',
  vendorRecipient: 'বিক্রেতা / প্রাপক',
  categoryColon: 'বিভাগ:',
  thExpenseAmount: 'ব্যয়ের পরিমাণ',
  expenseNotesAudit: 'ব্যয় নোট ও অডিট',
  totalExpenseAmountLabel: 'মোট ব্যয়ের পরিমাণ',
  expenseInstallmentsTitle: 'ব্যয় পরিশোধের কিস্তি ও লগ',
  partialExpensePayment: 'আংশিক ব্যয় পরিশোধ',
  expenseForWord: 'ব্যয় উদ্দেশ্য',
  expenseFooterLeft: 'Omni-Suite দ্বারা তৈরি ব্যয় ভাউচার।',
  expenseFooterRight: 'ব্যবসায়িক ব্যয় ও নিষ্পত্তি রেকর্ড',
  expenseStatementTitle: 'ব্যয় বিবরণী (STATEMENT)',
  recordsLabel: 'রেকর্ড',
  vouchersWord: 'ভাউচার',
  expensePaymentsByMethod: 'পদ্ধতি অনুযায়ী ব্যয় পরিশোধ',
  sec1ExpenseRegister: '১. ব্যয় ভাউচার ও নিষ্পত্তি রেজিস্টার',
  noExpenseVouchers: 'নির্বাচিত ফিল্টারে কোনো ব্যয় ভাউচার পাওয়া যায়নি।',
  expenseRegisterTotals: 'ব্যয় রেজিস্টার সর্বমোট',
  expenseStmtFooterLeft: 'Omni-Suite ব্যয় বিবরণী',
  expenseStmtFooterRight: 'যাচাইকৃত পরিচালন ব্যয় রেজিস্টার',
  allCategoriesScope: 'সকল বিভাগ',
  allStatusesScope: 'সকল অবস্থা',
  allRecordsScope: 'সকল রেকর্ড',
};

export const PDF_I18N: Record<Language, PdfLabelDictionary> = {
  en: EN_LABELS,
  ar: AR_LABELS,
  ur: UR_LABELS,
  hi: HI_LABELS,
  bn: BN_LABELS,
};

export function resolvePdfLanguage(lang?: string | null): Language {
  if (lang === 'ar' || lang === 'ur' || lang === 'hi' || lang === 'bn' || lang === 'en') {
    return lang;
  }
  return 'en';
}

export function getPdfLabels(lang?: string | null): PdfLabelDictionary {
  return PDF_I18N[resolvePdfLanguage(lang)] || EN_LABELS;
}

export function translatePdfMethod(method: string | undefined, lang: Language): string {
  const L = getPdfLabels(lang);
  const key = (method || 'cash').trim().toLowerCase();
  if (key === 'cash') return L.methodCash;
  if (key === 'card') return L.methodCard;
  if (key === 'bank' || key === 'bank transfer') return L.methodBank;
  if (key === 'credit') return L.methodCredit;
  if (key === 'other') return L.methodOther;
  return (method || L.methodCash).toUpperCase();
}

export function translatePdfStatus(status: string | undefined, lang: Language): string {
  const L = getPdfLabels(lang);
  const key = (status || 'paid').trim().toUpperCase();
  if (key === 'PAID IN FULL') return L.statusPaidFull;
  if (key === 'PAID') return L.statusPaid;
  if (key === 'PARTIALLY PAID') return L.statusPartiallyPaid;
  if (key === 'PARTIAL' || key === 'PARTIAL PAID') return L.statusPartial;
  if (key === 'UNPAID / DUE') return L.statusUnpaidDue;
  if (key === 'UNPAID') return L.statusUnpaid;
  if (key === 'PENDING SETTLEMENT') return L.statusPendingSettlement;
  if (key === 'PENDING') return L.statusPending;
  if (key === 'OVERDUE') return L.statusOverdue;
  if (key === 'STANDARD INVOICE') return L.statusStandardInvoice;
  if (key === 'STANDARD') return L.statusStandard;
  if (key === 'CREDIT DUE') return L.statusCreditDue;
  if (key === 'CREDIT') return L.methodCredit;
  if (key === 'DUE') return L.statusDue;
  if (key === 'ADVANCE') return L.statusAdvance;
  if (key === 'SETTLED') return L.statusSettled;
  return key;
}

export function translatePdfCategory(category: string | undefined, lang: Language): string {
  const L = getPdfLabels(lang);
  const raw = (category || '').trim();
  const key = raw.toLowerCase();
  if (!raw || key === 'operations') return L.catOperations;
  if (key === 'marketing') return L.catMarketing;
  if (key === 'salaries') return L.catSalaries;
  if (key === 'rent') return L.catRent;
  if (key === 'utilities') return L.catUtilities;
  if (key === 'inventory purchase') return L.catInventoryPurchase;
  if (key === 'other') return L.catOther;
  if (key === 'general' || key === 'general expenses' || key === 'operational') return L.catGeneral;
  if (key === 'wholesale') return L.catWholesale;
  if (key === 'direct sale') return L.catDirectSale;
  return raw;
}

export function translatePdfScopeLabel(rawLabel: string | undefined, lang: Language): string {
  const L = getPdfLabels(lang);
  const s = (rawLabel || '').trim();
  if (!s) return L.allRecordsScope;

  // Exact common scope strings passed by modules
  const exactMap: Record<string, string> = {
    'All Purchases': L.allPurchasesScope,
    'All Sales & Receivables': L.allSalesScope,
    'All Invoices & Receivables': L.allInvoicesScope,
    'All Customers': L.allCustomersScope,
    'Business P&L Overview': L.businessPnlOverview,
    'Dashboard P&L Overview': L.businessPnlOverview,
    'Client Ledger': L.clientLedgerScope,
    'All Records': L.allRecordsScope,
    'Partial Paid': L.statusPartiallyPaid,
    'All Categories': L.allCategoriesScope,
    'All Statuses': L.allStatusesScope,
    PAID: L.statusPaid,
    PARTIAL: L.statusPartial,
    UNPAID: L.statusUnpaid,
    PENDING: L.statusPending,
    OVERDUE: L.statusOverdue,
  };

  if (exactMap[s]) return exactMap[s];

  // Compound scope labels separated by '•'
  if (s.includes('•')) {
    return s
      .split('•')
      .map((part) => {
        const trimmed = part.trim();
        if (exactMap[trimmed]) return exactMap[trimmed];
        const statusPrefix = trimmed.match(/^Status:\s*(.+)$/i);
        if (statusPrefix) return `${L.thStatus}: ${translatePdfStatus(statusPrefix[1], lang)}`;
        const catPrefix = trimmed.match(/^Category:\s*(.+)$/i);
        if (catPrefix) return `${L.thCategory}: ${translatePdfCategory(catPrefix[1], lang)}`;
        const custPrefix = trimmed.match(/^Customer:\s*(.+)$/i);
        if (custPrefix) return `${L.thCustomer}: ${custPrefix[1]}`;
        return translatePdfCategory(trimmed, lang);
      })
      .join(' • ');
  }

  return s;
}
