import React, { useState, useEffect, useRef } from 'react';
import { 
  getTenants, 
  adminUpdateTenant, 
  adminDeleteTenant, 
  adminCreateTenant,
  getAccessLogs,
  clearAccessLogs,
  adminToggleCustomerBlockGlobal,
  adminToggleCustomerApprovalGlobal,
  getCustomersGlobal,
  pullServerSync,
  pushServerSync,
  getActiveSessions,
  getSupportChats,
  addChatMessage,
  markChatAsRead,
  getDashboardStats,
  getRequireAdminApprovalSetting,
  setRequireAdminApprovalSetting,
  grantGuestPermanentAccess,
  dismissGuestUpgradeRequest,
  getCustomInvites,
  createCustomInvite,
  revokeCustomInvite,
  deleteCustomInvite,
  clearInactiveCustomInvites,
  adminUpdateTenantAccessTime,
  adminExtendTenantSubscription,
  adminResetTenantPassword,
  adminToggleTenantApproval,
  adminApproveAllPending,
  adminUpdateCustomerAccessTime,
  adminExtendCustomerAccess,
  adminDeleteCustomerGlobal,
  isTenantAccessExpired,
  isCustomerAccessExpired,
  isSuperAdminEmail
} from '../db';
import { UserTenant, AccessLog, Customer, CustomInvite, ChatMessage, Language } from '../types';
import { getBaseAppUrl, copyTextToClipboard, buildWhatsAppLink, buildMailtoLink } from '../utils/links';
import { lockBackgroundScroll } from '../utils/scrollLock';
import { 
  Shield, 
  Users, 
  CheckCircle2, 
  XCircle, 
  Search, 
  Calendar, 
  Edit3, 
  Save, 
  X, 
  Filter, 
  UserCheck, 
  UserX, 
  AlertTriangle,
  Clock,
  ShieldAlert,
  PlusCircle,
  Trash2,
  Key,
  Fingerprint,
  Building2,
  Globe,
  Coins,
  Activity,
  User,
  ShieldOff,
  RefreshCw,
  MessageSquare,
  MessageCircle,
  Send,
  BarChart3,
  Share2,
  Copy,
  Check,
  Crown,
  Sparkles,
  Link2,
  ExternalLink,
  Timer,
  CalendarDays,
  MailCheck,
  Mail,
  Phone,
  Zap,
  Lock,
  Unlock,
  Eye,
  MapPin,
  ChevronRight
} from 'lucide-react';

interface AdminModuleProps {
  currentUser: UserTenant;
  onRefreshStats: () => void;
  onImpersonate: (tenant: UserTenant) => void;
}

const ADMIN_SUPPORT_TEXT: Record<Language, {
  tabLabel: string;
  activeChats: (count: number) => string;
  noThreads: string;
  youPrefix: string;
  bannedTag: string;
  readOnly: string;
  noMessages: string;
  adminSender: string;
  merchantSender: string;
  replyPlaceholder: string;
  replySentToast: string;
  deskTitle: string;
  deskDesc: string;
}> = {
  en: {
    tabLabel: 'Support Desk',
    activeChats: (count) => `Active Chats (${count})`,
    noThreads: 'No registered active threads yet.',
    youPrefix: 'You: ',
    bannedTag: 'Tenant Banned',
    readOnly: 'Read Only',
    noMessages: 'No messages in this thread yet. Send a reply below to start.',
    adminSender: 'Irfan (Platform Admin)',
    merchantSender: 'Merchant Partner',
    replyPlaceholder: 'Type reply to merchant...',
    replySentToast: 'Reply message dispatched instantly',
    deskTitle: 'Live Communication Channels Desk',
    deskDesc: 'Select a vendor thread on the left pane to commence secure live communication or answer emergency questions.',
  },
  ur: {
    tabLabel: 'سپورٹ ڈیسک',
    activeChats: (count) => `فعال چیٹس (${count})`,
    noThreads: 'ابھی تک کوئی سپورٹ چیٹ موجود نہیں ہے۔',
    youPrefix: 'آپ: ',
    bannedTag: 'اکاؤنٹ معطل / چیٹ بند',
    readOnly: 'صرف پڑھنے کے لیے',
    noMessages: 'اس چیٹ میں ابھی کوئی پیغام نہیں۔ شروع کرنے کے لیے نیچے جواب لکھیں۔',
    adminSender: 'عرفان (سپر ایڈمن)',
    merchantSender: 'کاروباری ممبر',
    replyPlaceholder: 'کاروباری ممبر کو جواب لکھیں...',
    replySentToast: 'جوابی پیغام فوری روانہ کر دیا گیا',
    deskTitle: 'لائیو سپورٹ کمیونیکیشن ڈیسک',
    deskDesc: 'لائیو بات چیت شروع کرنے یا سوالات کا جواب دینے کے لیے بائیں جانب سے کسی ممبر کی چیٹ منتخب کریں۔',
  },
  ar: {
    tabLabel: 'مكتب الدعم',
    activeChats: (count) => `المحادثات النشطة (${count})`,
    noThreads: 'لا توجد محادثات مسجلة بعد.',
    youPrefix: 'أنت: ',
    bannedTag: 'الحساب محظور',
    readOnly: 'للقراءة فقط',
    noMessages: 'لا توجد رسائل في هذه المحادثة بعد. أرسل رداً للبدء.',
    adminSender: 'عرفان (المشرف العام)',
    merchantSender: 'الشريك التجاري',
    replyPlaceholder: 'اكتب رداً للتاجر...',
    replySentToast: 'تم إرسال الرد فوراً',
    deskTitle: 'مركز الدعم والتواصل المباشر',
    deskDesc: 'اختر محادثة من القائمة الجانبية لبدء التواصل الفوري الآمن أو الرد على الاستفسارات.',
  },
  bn: {
    tabLabel: 'সাপোর্ট ডেস্ক',
    activeChats: (count) => `সক্রিয় চ্যাট (${count})`,
    noThreads: 'এখনো কোনো সক্রিয় চ্যাট নেই।',
    youPrefix: 'আপনি: ',
    bannedTag: 'অ্যাকাউন্ট স্থগিত',
    readOnly: 'শুধুমাত্র দেখার জন্য',
    noMessages: 'এই চ্যাটে এখনো কোনো বার্তা নেই। শুরু করতে নিচে উত্তর লিখুন।',
    adminSender: 'ইরফান (সুপার অ্যাডমিন)',
    merchantSender: 'ব্যবসায়ী পার্টনার',
    replyPlaceholder: 'ব্যবসায়ীকে উত্তর লিখুন...',
    replySentToast: 'উত্তর তাৎক্ষণিকভাবে পাঠানো হয়েছে',
    deskTitle: 'লাইভ সাপোর্ট কমিউনিকেশন ডেস্ক',
    deskDesc: 'নিরাপদ লাইভ চ্যাট শুরু করতে বাম দিকের তালিকা থেকে একজন ব্যবসায়ী নির্বাচন করুন।',
  },
  hi: {
    tabLabel: 'सपोर्ट डेस्क',
    activeChats: (count) => `सक्रिय चैट (${count})`,
    noThreads: 'अभी तक कोई सक्रिय चैट थ्रेड नहीं है।',
    youPrefix: 'आप: ',
    bannedTag: 'खाता प्रतिबंधित',
    readOnly: 'केवल पढ़ने के लिए',
    noMessages: 'इस थ्रेड में अभी कोई संदेश नहीं है। शुरू करने के लिए नीचे उत्तर लिखें।',
    adminSender: 'इरफ़ान (सुपर एडमिन)',
    merchantSender: 'व्यापार भागीदार',
    replyPlaceholder: 'व्यापारी को उत्तर लिखें...',
    replySentToast: 'उत्तर संदेश तुरंत भेज दिया गया',
    deskTitle: 'लाइव कम्युनिकेशन सपोर्ट डेस्क',
    deskDesc: 'सुरक्षित लाइव बातचीत शुरू करने के लिए बाईं ओर से किसी व्यापारी की चैट चुनें।',
  },
};

export default function AdminModule({ currentUser, onRefreshStats, onImpersonate }: AdminModuleProps) {
  const supportLang: Language = (currentUser?.language as Language) || 'en';
  const adminSupportTxt = ADMIN_SUPPORT_TEXT[supportLang] || ADMIN_SUPPORT_TEXT.en;
  const isSupportRtl = supportLang === 'ur' || supportLang === 'ar';
  const [tenants, setTenants] = useState<UserTenant[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'active' | 'deactivated' | 'expired'>('all');
  const [unifiedFilter, setUnifiedFilter] = useState<'all' | 'online' | 'pending' | 'approved' | 'expired' | 'blocked' | 'merchants' | 'customers'>('all');
  const [editingTenant, setEditingTenant] = useState<UserTenant | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [modalError, setModalError] = useState('');
  const [resetPwdTenant, setResetPwdTenant] = useState<UserTenant | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [customerDetailId, setCustomerDetailId] = useState<string | null>(null);

  // Editing form states (Exhaustive variables control)
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSubStatus, setEditSubStatus] = useState<'active' | 'inactive' | 'expired'>('active');
  const [editExpiry, setEditExpiry] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'user'>('user');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPasswordSha, setEditPasswordSha] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTaxNumber, setEditTaxNumber] = useState('');
  const [editTaxRate, setEditTaxRate] = useState<number | string>(15);
  const [editCurrency, setEditCurrency] = useState<'AED' | 'USD' | 'PKR' | 'INR' | 'SAR' | 'EUR'>('SAR');
  const [editLanguage, setEditLanguage] = useState<Language>('en');
  const [editInvoicePrefix, setEditInvoicePrefix] = useState('INV-');
  const [editInvoiceNotes, setEditInvoiceNotes] = useState('');

  // Advanced Billing, Restrictions, and Lockout Parameters
  const [editSubscriptionPlan, setEditSubscriptionPlan] = useState<'Free' | 'Basic' | 'Pro'>('Free');
  const [editPaymentStatus, setEditPaymentStatus] = useState<'Paid' | 'Unpaid' | 'Pending'>('Paid');
  const [editBannedModules, setEditBannedModules] = useState<string[]>([]);
  const [editAllowedHoursStart, setEditAllowedHoursStart] = useState('');
  const [editAllowedHoursEnd, setEditAllowedHoursEnd] = useState('');
  const [editTempSuspendedUntil, setEditTempSuspendedUntil] = useState('');

  // Safety confirmation delete states
  const [showDeleteDangerZone, setShowDeleteDangerZone] = useState(false);
  const [deleteConfirmTyped, setDeleteConfirmTyped] = useState('');

  // Business Onboarding states
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createCompanyName, setCreateCompanyName] = useState('');
  const [createCurrency, setCreateCurrency] = useState<'AED' | 'USD' | 'PKR' | 'INR' | 'SAR' | 'EUR'>('SAR');
  const [createLanguage, setCreateLanguage] = useState<Language>('en');
  const [createTaxRate, setCreateTaxRate] = useState<number | string>(15);
  const [createTaxNumber, setCreateTaxNumber] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createAddress, setCreateAddress] = useState('');
  const [createRole, setCreateRole] = useState<'admin' | 'user'>('user');
  const [createNotes, setCreateNotes] = useState('');

  const [activeTab, setActiveTab] = useState<'businesses' | 'customers' | 'accessLogs' | 'unifiedUsers' | 'chats' | 'reports'>('unifiedUsers');
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRefreshingSessions, setIsRefreshingSessions] = useState(false);
  const [isSyncingRegister, setIsSyncingRegister] = useState(false);
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);
  
  // Real-time admin states for active terminals and multi-threaded chat loops
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [supportChats, setSupportChats] = useState<ChatMessage[]>(() => getSupportChats());
  const [selectedChatUserEmail, setSelectedChatUserEmail] = useState<string | null>(null);
  const [adminChatText, setAdminChatText] = useState('');
  const chatFeedEndRef = useRef<HTMLDivElement | null>(null);
  const [copiedSignup, setCopiedSignup] = useState(false);
  const [copiedVisit, setCopiedVisit] = useState(false);
  const [requireApproval, setRequireApproval] = useState<boolean>(() => getRequireAdminApprovalSetting());

  // Custom Direct Invites & Link Generator states
  const [customInvites, setCustomInvites] = useState<CustomInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCompanyName, setInviteCompanyName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteDurationType, setInviteDurationType] = useState('permanent');
  const [inviteCustomDate, setInviteCustomDate] = useState('');
  const [inviteHoursStart, setInviteHoursStart] = useState('');
  const [inviteHoursEnd, setInviteHoursEnd] = useState('');
  const [lastCreatedInvite, setLastCreatedInvite] = useState<CustomInvite | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [inviteCreating, setInviteCreating] = useState(false);

  // Tenant & Customer Access Time & Validity Control Modal states
  const [timeModalTenant, setTimeModalTenant] = useState<UserTenant | null>(null);
  const [timeModalCustomer, setTimeModalCustomer] = useState<Customer | null>(null);
  const [showTimeModal, setShowTimeModal] = useState(false);
  const [timeModalExpiry, setTimeModalExpiry] = useState('');
  const [timeModalIsPermanent, setTimeModalIsPermanent] = useState(false);
  const [timeModalHoursStart, setTimeModalHoursStart] = useState('');
  const [timeModalHoursEnd, setTimeModalHoursEnd] = useState('');
  const [timeModalSuspendedUntil, setTimeModalSuspendedUntil] = useState('');
  const [timeModalStatus, setTimeModalStatus] = useState<'active' | 'inactive' | 'expired'>('active');
  const [timeModalSubmitting, setTimeModalSubmitting] = useState(false);

  const showFeedbackSuccess = (msg: string, ms = 4000) => {
    setErrorMsg('');
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg((prev) => (prev === msg ? '' : prev)), ms);
  };

  const showFeedbackError = (msg: string, ms = 5000) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg((prev) => (prev === msg ? '' : prev)), ms);
  };

  const loadCustomInvitesData = () => {
    setCustomInvites(getCustomInvites());
  };

  const handleGenerateCustomInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      showFeedbackError("Please enter a valid target email address for this invite.");
      return;
    }
    if (inviteDurationType === 'custom' && !inviteCustomDate) {
      showFeedbackError("Please select a specific expiry date.");
      return;
    }
    setInviteCreating(true);
    const newInv = createCustomInvite({
      email: cleanEmail,
      companyName: inviteCompanyName.trim() || undefined,
      phone: invitePhone.trim() || undefined,
      durationType: inviteDurationType,
      customDate: inviteCustomDate || undefined,
      allowedHoursStart: inviteHoursStart || undefined,
      allowedHoursEnd: inviteHoursEnd || undefined
    });
    await pushServerSync().catch(() => {});
    setInviteCreating(false);
    setLastCreatedInvite(newInv);
    setInviteEmail('');
    setInviteCompanyName('');
    setInvitePhone('');
    setInviteCustomDate('');
    setInviteHoursStart('');
    setInviteHoursEnd('');
    loadCustomInvitesData();
    loadAccessLogsData();
    showFeedbackSuccess(`⚡ Generated custom direct invite link for "${newInv.email}" (${newInv.durationLabel})!`, 5000);
  };

  const handleCopyCustomInviteLink = async (inviteId: string) => {
    const link = `${getBaseAppUrl()}/?inviteToken=${inviteId}`;
    const success = await copyTextToClipboard(link);
    if (success) {
      setCopiedInviteId(inviteId);
      showFeedbackSuccess("✓ Invite link copied to clipboard!", 2500);
      setTimeout(() => {
        setCopiedInviteId((prev) => (prev === inviteId ? null : prev));
      }, 2500);
    } else {
      showFeedbackError("Could not copy automatically. Please select and copy the link manually.");
    }
  };

  const handleRevokeCustomInvite = (inviteId: string) => {
    revokeCustomInvite(inviteId);
    loadCustomInvitesData();
    showFeedbackSuccess("🚫 Invite token revoked successfully.", 3000);
  };

  const handleDeleteCustomInvite = (inviteId: string) => {
    deleteCustomInvite(inviteId);
    loadCustomInvitesData();
    if (lastCreatedInvite?.id === inviteId) {
      setLastCreatedInvite(null);
    }
    showFeedbackSuccess("🗑️ Invite link deleted permanently from database.", 3000);
  };

  const handleClearInactiveInvites = () => {
    const count = clearInactiveCustomInvites();
    loadCustomInvitesData();
    if (lastCreatedInvite && (lastCreatedInvite.status !== 'active' || (lastCreatedInvite.expiresAt && new Date(lastCreatedInvite.expiresAt).getTime() < Date.now()))) {
      setLastCreatedInvite(null);
    }
    showFeedbackSuccess(`🧹 Cleaned up ${count} inactive/expired custom invite link(s).`, 3000);
  };

  const handleOpenTimeModal = (tenant: UserTenant) => {
    setModalError('');
    setTimeModalCustomer(null);
    setTimeModalTenant(tenant);
    const rawExpiry = tenant.isGuestPass ? (tenant.guestExpiresAt || tenant.subscriptionExpiry || '') : (tenant.subscriptionExpiry || '');
    setTimeModalExpiry(rawExpiry ? rawExpiry.split('T')[0] : '');
    setTimeModalIsPermanent(!tenant.subscriptionExpiry && !tenant.isGuestPass);
    setTimeModalHoursStart(tenant.allowedHoursStart || '');
    setTimeModalHoursEnd(tenant.allowedHoursEnd || '');
    setTimeModalSuspendedUntil(tenant.tempSuspendedUntil ? tenant.tempSuspendedUntil.split('T')[0] : '');
    setTimeModalStatus(tenant.isActive === false ? 'inactive' : (tenant.subscriptionStatus || 'active'));
    setShowTimeModal(true);
  };

  const handleOpenCustomerTimeModal = (customer: Customer) => {
    setModalError('');
    setTimeModalTenant(null);
    setTimeModalCustomer(customer);
    setTimeModalExpiry(customer.accessExpiresAt ? customer.accessExpiresAt.split('T')[0] : '');
    setTimeModalIsPermanent(!customer.accessExpiresAt);
    setTimeModalHoursStart('');
    setTimeModalHoursEnd('');
    setTimeModalSuspendedUntil('');
    setTimeModalStatus(customer.isBlocked ? 'inactive' : isCustomerAccessExpired(customer) ? 'expired' : 'active');
    setShowTimeModal(true);
  };

  const handleQuickExtendTarget = (extension: '24h' | '7d' | '30d' | '90d' | '180d' | '365d' | 'permanent') => {
    if (timeModalTenant) {
      setTimeModalSubmitting(true);
      const updated = adminExtendTenantSubscription(timeModalTenant.id, extension);
      setTimeModalSubmitting(false);
      if (updated) {
        setTimeModalTenant(updated);
        setTimeModalExpiry(updated.subscriptionExpiry ? updated.subscriptionExpiry.split('T')[0] : '');
        setTimeModalIsPermanent(!updated.subscriptionExpiry);
        setTimeModalStatus('active');
        loadTenants();
        onRefreshStats();
        setSuccessMsg(`✓ Extended access for "${updated.companyName}"! Expiry: ${updated.subscriptionExpiry ? updated.subscriptionExpiry.split('T')[0] : 'Permanent / Lifetime'}`);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
      return;
    }

    if (timeModalCustomer) {
      setTimeModalSubmitting(true);
      const updated = adminExtendCustomerAccess(timeModalCustomer.id, extension);
      setTimeModalSubmitting(false);
      if (updated) {
        setTimeModalCustomer(updated);
        setTimeModalExpiry(updated.accessExpiresAt ? updated.accessExpiresAt.split('T')[0] : '');
        setTimeModalIsPermanent(!updated.accessExpiresAt);
        setTimeModalStatus('active');
        loadCustomersData();
        onRefreshStats();
        setSuccessMsg(`✓ Extended access for "${updated.name}"! Expiry: ${updated.accessExpiresAt ? updated.accessExpiresAt.split('T')[0] : 'Permanent / Lifetime'}`);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    }
  };

  const handleInlineQuickExtend = (
    type: 'merchant' | 'customer',
    rawId: string,
    extension: '24h' | '7d' | '30d' | '365d' | 'permanent'
  ) => {
    const extLabel = extension === 'permanent' ? 'Permanent / Lifetime' : extension === '365d' ? '+1 Year' : '+' + extension;
    if (type === 'merchant') {
      const updated = adminExtendTenantSubscription(rawId, extension);
      if (updated) {
        loadTenants();
        loadAccessLogsData();
        onRefreshStats();
        const expText = updated.subscriptionExpiry ? updated.subscriptionExpiry.split('T')[0] : 'Permanent / Lifetime';
        showFeedbackSuccess(`🔄 Renewed / Extended "${updated.companyName}" (${extLabel}) — New Expiry: ${expText}`);
      }
    } else {
      const updated = adminExtendCustomerAccess(rawId, extension);
      if (updated) {
        loadCustomersData();
        loadAccessLogsData();
        onRefreshStats();
        const expText = updated.accessExpiresAt ? updated.accessExpiresAt.split('T')[0] : 'Permanent / Lifetime';
        showFeedbackSuccess(`🔄 Renewed / Extended "${updated.name}" (${extLabel}) — New Expiry: ${expText}`);
      }
    }
  };

  const handleSaveTimeModal = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (!timeModalIsPermanent && !timeModalExpiry && timeModalStatus === 'active') {
      setModalError('Please choose an expiry date or enable Lifetime Permanent Access.');
      return;
    }

    if (timeModalTenant) {
      setTimeModalSubmitting(true);
      const updated = adminUpdateTenantAccessTime(timeModalTenant.id, {
        subscriptionExpiry: timeModalIsPermanent ? '' : timeModalExpiry,
        isPermanent: timeModalIsPermanent,
        allowedHoursStart: timeModalHoursStart,
        allowedHoursEnd: timeModalHoursEnd,
        tempSuspendedUntil: timeModalSuspendedUntil,
        subscriptionStatus: timeModalStatus,
        isActive: timeModalStatus !== 'inactive'
      });
      setTimeModalSubmitting(false);
      if (updated) {
        loadTenants();
        loadAccessLogsData();
        onRefreshStats();
        setShowTimeModal(false);
        showFeedbackSuccess(`✓ Updated access validity and time controls for "${updated.companyName}" successfully!`, 4000);
      }
      return;
    }

    if (timeModalCustomer) {
      setTimeModalSubmitting(true);
      const updated = adminUpdateCustomerAccessTime(timeModalCustomer.id, {
        accessExpiresAt: timeModalIsPermanent ? undefined : (timeModalExpiry || undefined),
        isPermanent: timeModalIsPermanent,
        isBlocked: timeModalStatus === 'inactive'
      });
      setTimeModalSubmitting(false);
      if (updated) {
        loadCustomersData();
        loadAccessLogsData();
        onRefreshStats();
        setShowTimeModal(false);
        showFeedbackSuccess(`✓ Updated portal access duration for "${updated.name}" successfully!`, 4000);
      }
    }
  };

  const handleToggleRequireApproval = (val: boolean) => {
    setRequireApproval(val);
    setRequireAdminApprovalSetting(val);
    showFeedbackSuccess(
      val
        ? '🔒 Super Admin Approval is now REQUIRED for all new permanent registrations.'
        : '⚡ Instant Auto-Approval is now enabled for all new registrations.'
    );
  };

  const handleApproveTenantQuick = (tenant: UserTenant) => {
    const updated: UserTenant = {
      ...tenant,
      isApproved: true,
      isActive: true,
    };
    adminUpdateTenant(updated);
    loadTenants();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(`✓ Approved registration for "${tenant.companyName}" (${tenant.email})! Workspace is now unlocked.`);
  };

  const handleToggleTenantApprovalQuick = (tenant: UserTenant) => {
    if (tenant.id === currentUser.id) return;
    adminToggleTenantApproval(tenant.id);
    loadTenants();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(
      tenant.isApproved === false
        ? `✓ Approved "${tenant.companyName}" (${tenant.email})!`
        : `⏳ Moved "${tenant.companyName}" back to Pending Approval.`,
      3500
    );
  };

  const handleRejectTenantQuick = (tenant: UserTenant) => {
    if (tenant.id === currentUser.id) return;
    setConfirmDialog({
      title: 'Delete / Reject Registered Business?',
      message: `Are you sure you want to remove "${tenant.companyName}" (${tenant.email}) and delete all of its workspace data?`,
      confirmLabel: 'Yes, Reject & Delete',
      onConfirm: () => {
        adminDeleteTenant(tenant.id);
        loadTenants();
        loadCustomersData();
        loadAccessLogsData();
        onRefreshStats();
        setConfirmDialog(null);
        showFeedbackSuccess(`🚫 Registration for "${tenant.companyName}" (${tenant.email}) has been rejected and removed.`);
      }
    });
  };

  const handleDenyAndBlockTenant = (tenant: UserTenant) => {
    if (tenant.id === currentUser.id) return;
    const updated: UserTenant = {
      ...tenant,
      isApproved: false,
      isActive: false,
    };
    adminUpdateTenant(updated);
    loadTenants();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(`🚫 Access denied and blocked for "${tenant.companyName}" (${tenant.email}).`);
  };

  const handleQuickResetPassword = (tenant: UserTenant) => {
    setModalError('');
    setResetPwdTenant(tenant);
    setResetPwdValue(tenant.passwordSha || '');
  };

  const handleConfirmQuickResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdTenant) return;
    const cleanPass = resetPwdValue.trim();
    if (!cleanPass) {
      setModalError('Please enter a non-empty password.');
      return;
    }
    adminResetTenantPassword(resetPwdTenant.id, cleanPass);
    loadTenants();
    loadAccessLogsData();
    showFeedbackSuccess(`✓ Password updated successfully for "${resetPwdTenant.email}"! New password: ${cleanPass}`, 5000);
    setResetPwdTenant(null);
    setResetPwdValue('');
    setModalError('');
  };

  const handleToggleRoleQuick = (tenant: UserTenant) => {
    if (tenant.id === currentUser.id) return;
    if (!isSuperAdminEmail(tenant.email)) {
      setErrorMsg('Control Panel access is reserved strictly for Super Admin (irfanksaeed@gmail.com).');
      return;
    }
    loadTenants();
  };

  const handleRejectCustomerQuick = (customerId: string) => {
    const cust = customers.find(c => c.id === customerId);
    if (!cust) return;
    setConfirmDialog({
      title: 'Delete / Reject Customer Account?',
      message: `Remove customer "${cust.name}" (${cust.email || cust.phone}) from the portal registry?`,
      confirmLabel: 'Yes, Remove Customer',
      onConfirm: () => {
        adminDeleteCustomerGlobal(customerId);
        loadCustomersData();
        loadAccessLogsData();
        onRefreshStats();
        setCustomerDetailId((prev) => (prev === customerId ? null : prev));
        setConfirmDialog(null);
        showFeedbackSuccess(`🚫 Customer account for "${cust.name}" has been removed.`, 3500);
      }
    });
  };

  const handleApproveAllPending = () => {
    const count = adminApproveAllPending();
    loadTenants();
    loadCustomersData();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(`✓ Approved all ${count} pending registration(s)!`);
  };

  const handleGrantGuestPermanent = (tenant: UserTenant) => {
    const updated = grantGuestPermanentAccess(tenant.id);
    if (updated) {
      loadTenants();
      loadAccessLogsData();
      onRefreshStats();
      showFeedbackSuccess(`🎉 Granted permanent access to "${tenant.companyName}" (${tenant.email})! All invoices and sandbox data converted to permanent storage.`, 5000);
    }
  };

  const handleDismissGuestUpgrade = (tenant: UserTenant) => {
    dismissGuestUpgradeRequest(tenant.id);
    loadTenants();
    showFeedbackSuccess(`Dismissed upgrade request for "${tenant.companyName}".`, 3500);
  };

  const handleCopySignupLink = async () => {
    const signupUrl = `${getBaseAppUrl()}/?mode=register`;
    const success = await copyTextToClipboard(signupUrl);
    if (success) {
      setCopiedSignup(true);
      showFeedbackSuccess("✓ Registration signup link copied to clipboard!", 2500);
      setTimeout(() => setCopiedSignup(false), 2500);
    } else {
      showFeedbackError("Could not copy automatically. Please copy the link manually.");
    }
  };

  const handleCopyVisitLink = async () => {
    const visitUrl = `${getBaseAppUrl()}/?mode=visit`;
    const success = await copyTextToClipboard(visitUrl);
    if (success) {
      setCopiedVisit(true);
      showFeedbackSuccess("✓ 24-Hour Guest Trial link copied to clipboard!", 2500);
      setTimeout(() => setCopiedVisit(false), 2500);
    } else {
      showFeedbackError("Could not copy automatically. Please copy the link manually.");
    }
  };

  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('biz_suite_acknowledged_customer_ids');
      if (saved) {
        return JSON.parse(saved);
      }
      return [];
    } catch {
      return [];
    }
  });

  const adminInboxEmails = Array.from(new Set([
    'irfanksaeed@gmail.com',
    (currentUser.email || '').trim().toLowerCase()
  ].filter(Boolean)));

  const isAdminInboxEmail = (email?: string) => {
    if (!email) return false;
    return adminInboxEmails.includes(email.trim().toLowerCase());
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('biz_suite_acknowledged_customer_ids');
      if (!saved) {
        const currentIds = getCustomersGlobal().map(c => c.id);
        localStorage.setItem('biz_suite_acknowledged_customer_ids', JSON.stringify(currentIds));
        setAcknowledgedIds(currentIds);
      }
    } catch {
      // ignore
    }

    const syncLocalViews = () => {
      setActiveSessions(getActiveSessions());
      setAccessLogs(getAccessLogs());
      setCustomers(getCustomersGlobal());
      setTenants(getTenants());
      setCustomInvites(getCustomInvites());
      setSupportChats(getSupportChats());
    };

    syncLocalViews();
    loadAccessLogsData();

    const handleDbUpdate = () => syncLocalViews();
    window.addEventListener('db-update', handleDbUpdate);

    const sessPinger = setInterval(syncLocalViews, 4000);
    return () => {
      clearInterval(sessPinger);
      window.removeEventListener('db-update', handleDbUpdate);
    };
  }, []);

  // Lock background page scroll when any Admin modal is open
  const anyAdminModalOpen = showCreateModal || showEditModal || showTimeModal || !!resetPwdTenant || !!confirmDialog || !!customerDetailId;
  useEffect(() => {
    if (!anyAdminModalOpen) return;
    return lockBackgroundScroll();
  }, [anyAdminModalOpen]);

  // Auto-mark selected chat thread as read & scroll to newest message
  useEffect(() => {
    if (activeTab !== 'chats' || !selectedChatUserEmail) return;
    const selLower = selectedChatUserEmail.trim().toLowerCase();
    const hasUnreadInThread = supportChats.some(
      m => m.senderEmail.trim().toLowerCase() === selLower && isAdminInboxEmail(m.receiverEmail) && !m.isRead
    );
    if (hasUnreadInThread) {
      adminInboxEmails.forEach(adminMail => markChatAsRead(selectedChatUserEmail, adminMail));
      setSupportChats(getSupportChats());
    }
    chatFeedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeTab, selectedChatUserEmail, supportChats.length]);

  const loadCustomersData = () => {
    setCustomers(getCustomersGlobal());
  };

  const loadAccessLogsData = async () => {
    setIsRefreshingLogs(true);
    try {
      await pullServerSync(true);
    } catch (e) {
      console.warn("Background cloud database synchronization is currently offline.", e);
    } finally {
      setIsRefreshingLogs(false);
    }
    setAccessLogs(getAccessLogs());
  };

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    const beforeRecords = getCustomersGlobal();
    
    // Push and Pull real cloud/server-side state instantly
    await pushServerSync();
    await pullServerSync(true);
    
    // Pull fresh data from synced localStorage
    loadTenants();
    await loadAccessLogsData();
    loadCustomersData();
    loadCustomInvitesData();
    setSupportChats(getSupportChats());
    setActiveSessions(getActiveSessions());
    onRefreshStats();

    setTimeout(() => {
      setIsRefreshing(false);
      const afterRecords = getCustomersGlobal();
      
      const newDiscovered = afterRecords.filter(af => !beforeRecords.some(bf => bf.id === af.id));
      if (newDiscovered.length > 0) {
        showFeedbackSuccess(`🚀 Access gate refreshed! Found ${newDiscovered.length} new customer registration(s)!`, 4500);
      } else {
        showFeedbackSuccess('⚡ System database synced & refreshed successfully!', 4500);
      }
    }, 500);
  };

  const handleAcknowledgeCustomer = (customerId: string) => {
    if (acknowledgedIds.includes(customerId)) return;
    const updated = [...acknowledgedIds, customerId];
    setAcknowledgedIds(updated);
    try {
      localStorage.setItem('biz_suite_acknowledged_customer_ids', JSON.stringify(updated));
    } catch {}
  };

  const handleAcknowledgeAll = () => {
    const allIds = customers.map(c => c.id);
    setAcknowledgedIds(allIds);
    try {
      localStorage.setItem('biz_suite_acknowledged_customer_ids', JSON.stringify(allIds));
    } catch {}
    showFeedbackSuccess('Cleared all active gate access registration alerts.', 3000);
  };

  const handleClearAccessLogs = () => {
    clearAccessLogs();
    loadAccessLogsData();
    showFeedbackSuccess('Access logs history has been successfully cleared.', 3000);
  };

  const handleToggleCustomerBlockGlobal = (customerId: string) => {
    const exists = getCustomersGlobal().find(c => c.id === customerId);
    if (!exists) {
      showFeedbackError('Customer record no longer exists.');
      return;
    }
    const nowBlocked = adminToggleCustomerBlockGlobal(customerId);
    loadCustomersData();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(
      nowBlocked
        ? `🚫 Blocked customer "${exists.name}" portal access immediately!`
        : `✓ Unblocked customer "${exists.name}" — portal access restored!`,
      3500
    );
  };

  const handleToggleCustomerApprovalGlobal = (customerId: string) => {
    adminToggleCustomerApprovalGlobal(customerId);
    loadCustomersData();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess('Customer approval status updated successfully!', 3500);
  };

  const handleToggleTenantBlockGlobal = (tenantId: string) => {
    if (tenantId === currentUser.id) return;
    const matched = getTenants().find(t => t.id === tenantId);
    if (!matched) {
      showFeedbackError('Business tenant record no longer exists.');
      return;
    }
    const isSuspendedNow = !!(
      matched.tempSuspendedUntil &&
      (matched.tempSuspendedUntil.includes('T')
        ? new Date(matched.tempSuspendedUntil).getTime()
        : new Date(matched.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
    );
    const shouldUnblock = matched.isActive === false || isSuspendedNow;
    const updated: UserTenant = {
      ...matched,
      isActive: shouldUnblock,
      tempSuspendedUntil: shouldUnblock ? undefined : matched.tempSuspendedUntil,
      subscriptionStatus: shouldUnblock && matched.subscriptionStatus === 'inactive' ? 'active' : matched.subscriptionStatus,
    };
    adminUpdateTenant(updated);
    loadTenants();
    loadAccessLogsData();
    onRefreshStats();
    showFeedbackSuccess(
      `Merchant gateway status for "${matched.companyName}" set to ${updated.isActive ? 'ACTIVE / UNBLOCKED' : 'BLOCKED / DEACTIVATED'}`,
      3500
    );
  };

  const loadTenants = () => {
    const all = getTenants();
    setTenants(all);
  };

  const handleOpenCreate = () => {
    setModalError('');
    setShowCreateModal(true);
  };

  const handleOpenEdit = (t: UserTenant) => {
    setModalError('');
    setEditingTenant(t);
    setEditIsActive(t.isActive !== false);
    setEditSubStatus(t.subscriptionStatus || 'active');
    setEditExpiry(t.subscriptionExpiry ? t.subscriptionExpiry.split('T')[0] : '');
    setEditRole(t.role || 'user');
    setEditCompanyName(t.companyName || '');
    setEditEmail(t.email || '');
    setEditPasswordSha(t.passwordSha || '');
    setEditPhone(t.phone || '');
    setEditAddress(t.address || '');
    setEditTaxNumber(t.taxNumber || '');
    setEditTaxRate(t.taxRate ?? 15);
    setEditCurrency(t.currency || 'SAR');
    setEditLanguage(t.language || 'en');
    setEditInvoicePrefix(t.invoicePrefix || 'INV-');
    setEditInvoiceNotes(t.invoiceNotes || '');

    // Configure advanced schema fields on load
    setEditSubscriptionPlan(t.subscriptionPlan || 'Free');
    setEditPaymentStatus(t.paymentStatus || 'Paid');
    setEditBannedModules(t.bannedModules || []);
    setEditAllowedHoursStart(t.allowedHoursStart || '');
    setEditAllowedHoursEnd(t.allowedHoursEnd || '');
    setEditTempSuspendedUntil(t.tempSuspendedUntil ? t.tempSuspendedUntil.split('T')[0] : '');

    // Reset deletion flags
    setShowDeleteDangerZone(false);
    setDeleteConfirmTyped('');
    
    setShowEditModal(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    setModalError('');

    const cleanEmail = editEmail.trim().toLowerCase();
    const cleanCompany = editCompanyName.trim();
    if (!cleanEmail || !cleanCompany) {
      setModalError('Company name and login email are required.');
      return;
    }

    const parsedTax = editTaxRate === '' ? 0 : Number(editTaxRate);
    const safeTaxRate = Number.isFinite(parsedTax) ? Math.max(0, parsedTax) : 0;
    const cleanExpiry = editExpiry.trim() || undefined;
    const clearingGuestExpiry = editingTenant.isGuestPass && !cleanExpiry && editSubStatus === 'active';

    const updated: UserTenant = {
      ...editingTenant,
      email: cleanEmail,
      companyName: cleanCompany,
      passwordSha: editPasswordSha.trim() ? editPasswordSha.trim() : editingTenant.passwordSha,
      isActive: editingTenant.id === currentUser.id ? true : editIsActive,
      subscriptionStatus: editSubStatus,
      subscriptionExpiry: cleanExpiry,
      isGuestPass: clearingGuestExpiry ? false : editingTenant.isGuestPass,
      guestExpiresAt: clearingGuestExpiry
        ? undefined
        : (editingTenant.isGuestPass && cleanExpiry
            ? new Date(`${cleanExpiry}T23:59:59`).toISOString()
            : editingTenant.guestExpiresAt),
      role: isSuperAdminEmail(cleanEmail) ? 'admin' : 'user',
      phone: editPhone.trim(),
      address: editAddress.trim(),
      taxNumber: editTaxNumber.trim(),
      taxRate: safeTaxRate,
      currency: editCurrency,
      language: editLanguage,
      invoicePrefix: editInvoicePrefix.trim() || 'INV-',
      invoiceNotes: editInvoiceNotes,
      
      // Advanced capabilities serialised state
      subscriptionPlan: editSubscriptionPlan,
      paymentStatus: editPaymentStatus,
      bannedModules: editBannedModules,
      allowedHoursStart: editAllowedHoursStart.trim() || undefined,
      allowedHoursEnd: editAllowedHoursEnd.trim() || undefined,
      tempSuspendedUntil: editTempSuspendedUntil.trim() || undefined
    };

    const ok = adminUpdateTenant(updated);
    if (!ok) {
      setModalError('This email address is already registered to another business account.');
      return;
    }

    loadTenants();
    loadAccessLogsData();
    setShowEditModal(false);
    setEditingTenant(null);
    setModalError('');
    showFeedbackSuccess(`Successfully updated credentials and settings for ${updated.companyName}`);
    onRefreshStats();
  };

  const handleCreateBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    const cleanEmail = createEmail.trim().toLowerCase();
    const cleanCompany = createCompanyName.trim();
    const cleanPassword = createPassword.trim();

    if (!cleanEmail || !cleanCompany || !cleanPassword) {
      setModalError("Required: Company Name, Email Address, and Password.");
      return;
    }

    const parsedTax = createTaxRate === '' ? 0 : Number(createTaxRate);
    const safeTaxRate = Number.isFinite(parsedTax) ? Math.max(0, parsedTax) : 0;

    const uniqueId = 'tenant-' + Math.random().toString(36).substring(2, 9);
    const newTenant: UserTenant = {
      id: uniqueId,
      email: cleanEmail,
      passwordSha: cleanPassword,
      companyName: cleanCompany,
      currency: createCurrency,
      language: createLanguage,
      taxRate: safeTaxRate,
      taxNumber: createTaxNumber.trim(),
      phone: createPhone.trim(),
      address: createAddress.trim(),
      invoicePrefix: 'INV-',
      invoiceNotes: createNotes.trim() || 'Thank you for your business. Payment is due within 15 days.',
      role: isSuperAdminEmail(createEmail) ? 'admin' : 'user',
      isActive: true,
      isApproved: true,
      subscriptionStatus: 'active',
      subscriptionExpiry: '2027-12-31',
      createdAt: new Date().toISOString().split('T')[0]
    };

    const success = adminCreateTenant(newTenant);
    if (success) {
      loadTenants();
      loadAccessLogsData();
      setShowCreateModal(false);
      setModalError('');
      
      // Reset variables
      setCreateEmail('');
      setCreatePassword('');
      setCreateCompanyName('');
      setCreatePhone('');
      setCreateAddress('');
      setCreateTaxNumber('');
      setCreateNotes('');
      setCreateCurrency('SAR');
      setCreateLanguage('en');
      setCreateTaxRate(15);
      setCreateRole('user');

      onRefreshStats();
      showFeedbackSuccess(`Manually spawned new business account "${newTenant.companyName}" inside system.`, 5000);
    } else {
      setModalError("Email addresses must be globally unique. This email is already registered.");
    }
  };

  const toggleActivationQuick = (t: UserTenant) => {
    if (t.id === currentUser.id) return;
    const latest = getTenants().find(x => x.id === t.id) || t;
    const isSuspendedNow = !!(
      latest.tempSuspendedUntil &&
      (latest.tempSuspendedUntil.includes('T')
        ? new Date(latest.tempSuspendedUntil).getTime()
        : new Date(latest.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
    );
    const shouldUnblock = latest.isActive === false || isSuspendedNow;
    const updated: UserTenant = {
      ...latest,
      isActive: shouldUnblock,
      tempSuspendedUntil: shouldUnblock ? undefined : latest.tempSuspendedUntil,
      subscriptionStatus: shouldUnblock && latest.subscriptionStatus === 'inactive' ? 'active' : latest.subscriptionStatus,
    };
    adminUpdateTenant(updated);
    loadTenants();
    loadAccessLogsData();
    showFeedbackSuccess(`Account for "${latest.companyName}" has been ${updated.isActive ? 'UNBLOCKED / ACTIVATED' : 'BLOCKED / DEACTIVATED'}`, 4500);
    onRefreshStats();
  };

  const handleDeleteTenantQuick = (t: UserTenant) => {
    if (t.id === currentUser.id) return;
    setConfirmDialog({
      title: 'Delete Business Workspace?',
      message: `Are you sure you want to completely purge and delete "${t.companyName}" (${t.email})? All invoices, inventory, and data under this account will be permanently removed.`,
      confirmLabel: 'Delete Permanently',
      onConfirm: () => {
        adminDeleteTenant(t.id);
        loadTenants();
        loadCustomersData();
        loadAccessLogsData();
        setConfirmDialog(null);
        showFeedbackSuccess(`Fully purged and deleted brand workspace for "${t.companyName}".`, 4550);
        onRefreshStats();
      }
    });
  };

  const executePurgeDelete = (tenantId: string) => {
    if (tenantId === currentUser.id) {
      setModalError("You cannot delete your currently active administrator session.");
      return;
    }
    if (deleteConfirmTyped !== 'CONFIRM DELETE') {
      setModalError("Verification mismatch! Please type 'CONFIRM DELETE' exactly to wipe data.");
      return;
    }

    adminDeleteTenant(tenantId);
    loadTenants();
    loadCustomersData();
    loadAccessLogsData();
    setShowEditModal(false);
    setEditingTenant(null);
    setModalError('');
    showFeedbackSuccess("Absolute authority active: Business account and all isolated files deleted.", 4500);
    onRefreshStats();
  };

  const liveSessionByUserId = new Map<string, any>();
  activeSessions.forEach((sess) => {
    if (!sess || !sess.userId) return;
    const prev = liveSessionByUserId.get(sess.userId);
    const sessTs = Date.parse(sess.lastActiveTime || sess.updatedAt || '') || 0;
    const prevTs = prev ? Date.parse(prev.lastActiveTime || prev.updatedAt || '') || 0 : 0;
    if (!prev || sessTs >= prevTs) {
      liveSessionByUserId.set(sess.userId, sess);
    }
  });
  const liveOtherSessions = Array.from(liveSessionByUserId.values()).filter((s) => s.userId !== currentUser.id);
  const liveTenantsOnlineCount = tenants.filter((t) => liveSessionByUserId.has(t.id)).length;

  // Calculations for stats counts
  const totalCount = tenants.length;
  const activeSubs = tenants.filter(t => (t.subscriptionStatus === 'active' || !t.subscriptionStatus) && t.isActive !== false).length;
  const deactivatedCount = tenants.filter(t => t.isActive === false).length;
  const adminCount = tenants.filter(t => t.role === 'admin').length;
  const pendingTenants = tenants.filter(t => t.isApproved === false);
  const pendingCustomers = customers.filter(c => c.isApproved === false);
  const totalPending = pendingTenants.length + pendingCustomers.length;

  // Filter & search implementation
  const filtered = tenants.filter(t => {
    const matchesSearch = 
      t.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.phone || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.id.toLowerCase().includes(searchQuery.toLowerCase());

    const isDeactivated = t.isActive === false;
    const isExpired = isTenantAccessExpired(t);
    const isActiveUser = !isDeactivated && !isExpired && t.subscriptionStatus !== 'inactive';
    const isOnlineNow = liveSessionByUserId.has(t.id);

    if (statusFilter === 'all') return matchesSearch;
    if (statusFilter === 'online') return matchesSearch && isOnlineNow;
    if (statusFilter === 'active') return matchesSearch && isActiveUser;
    if (statusFilter === 'deactivated') return matchesSearch && isDeactivated;
    if (statusFilter === 'expired') return matchesSearch && isExpired;
    return matchesSearch;
  });

  const unacknowledgedCustomers = customers.filter(c => !acknowledgedIds.includes(c.id));

  const formatAccessDurationInfo = (params: {
    role?: string;
    isGuestPass?: boolean;
    guestExpiresAt?: string;
    subscriptionExpiry?: string;
    subscriptionStatus?: string;
    allowedHoursStart?: string;
    allowedHoursEnd?: string;
    tempSuspendedUntil?: string;
    accessExpiresAt?: string;
  }) => {
    const now = Date.now();

    if (params.role === 'admin') {
      return {
        label: '👑 Permanent (Admin)',
        subtext: 'Unlimited Super Admin',
        tone: 'permanent' as const,
        isExpired: false,
        isLimited: false,
      };
    }

    const rawExpiry = params.isGuestPass
      ? (params.guestExpiresAt || params.subscriptionExpiry)
      : (params.subscriptionExpiry || params.accessExpiresAt);

    if (params.tempSuspendedUntil) {
      const suspEndMs = params.tempSuspendedUntil.includes('T')
        ? new Date(params.tempSuspendedUntil).getTime()
        : new Date(params.tempSuspendedUntil + 'T23:59:59').getTime();
      if (!Number.isNaN(suspEndMs) && suspEndMs > now) {
        return {
          label: '⏸️ Temp Suspended',
          subtext: `Until ${params.tempSuspendedUntil.split('T')[0]}`,
          tone: 'expired' as const,
          isExpired: true,
          isLimited: true,
        };
      }
    }

    if (params.subscriptionStatus === 'inactive') {
      return {
        label: '⚪ Inactive / Unpaid',
        subtext: rawExpiry ? `Expiry: ${rawExpiry.split('T')[0]}` : 'Paused by Admin',
        tone: 'warning' as const,
        isExpired: false,
        isLimited: true,
      };
    }

    if (params.subscriptionStatus === 'expired' && !rawExpiry) {
      return {
        label: '❌ Expired',
        subtext: 'License marked expired',
        tone: 'expired' as const,
        isExpired: true,
        isLimited: true,
      };
    }

    if (!rawExpiry) {
      return {
        label: '♾️ Permanent / Lifetime',
        subtext: params.allowedHoursStart && params.allowedHoursEnd
          ? `Hours: ${params.allowedHoursStart}-${params.allowedHoursEnd}`
          : 'No Expiry (ہمیشہ کے لیے)',
        tone: 'permanent' as const,
        isExpired: false,
        isLimited: false,
      };
    }

    const expMs = rawExpiry.includes('T')
      ? new Date(rawExpiry).getTime()
      : new Date(rawExpiry + 'T23:59:59').getTime();

    if (Number.isNaN(expMs)) {
      return {
        label: `📅 Until ${rawExpiry}`,
        subtext: 'Custom expiry',
        tone: 'active' as const,
        isExpired: false,
        isLimited: true,
      };
    }

    const diffMs = expMs - now;
    const expiryDateLabel = rawExpiry.split('T')[0];

    if (diffMs <= 0 || params.subscriptionStatus === 'expired') {
      const agoDays = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
      const agoHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
      return {
        label: agoDays >= 1 ? `❌ Expired (${agoDays}d ago)` : `❌ Expired (${Math.max(1, agoHours)}h ago)`,
        subtext: `Ended: ${expiryDateLabel}`,
        tone: 'expired' as const,
        isExpired: true,
        isLimited: true,
      };
    }

    const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
    const totalMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const totalDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (totalHours < 48) {
      return {
        label: `⏱️ ${totalHours}h ${totalMins}m left`,
        subtext: `${params.isGuestPass ? '24h Trial • ' : ''}Ends ${expiryDateLabel}`,
        tone: 'warning' as const,
        isExpired: false,
        isLimited: true,
      };
    }

    return {
      label: `📅 ${totalDays} Days left`,
      subtext: `Valid until ${expiryDateLabel}${params.allowedHoursStart && params.allowedHoursEnd ? ` • ${params.allowedHoursStart}-${params.allowedHoursEnd}` : ''}`,
      tone: totalDays <= 7 ? ('warning' as const) : ('active' as const),
      isExpired: false,
      isLimited: true,
    };
  };

  // Unified merge of ALL registered Tenants and Customers into ONE master list
  const unifiedList = [
    ...tenants.map(t => {
      const durationInfo = formatAccessDurationInfo({
        role: t.role,
        isGuestPass: t.isGuestPass,
        guestExpiresAt: t.guestExpiresAt,
        subscriptionExpiry: t.subscriptionExpiry,
        subscriptionStatus: t.subscriptionStatus,
        allowedHoursStart: t.allowedHoursStart,
        allowedHoursEnd: t.allowedHoursEnd,
        tempSuspendedUntil: t.tempSuspendedUntil,
      });
      return {
        rawId: t.id,
        name: t.companyName,
        email: t.email,
        phone: t.phone || '',
        type: 'merchant' as const,
        status: t.isActive !== false ? 'active' : 'blocked',
        createdAt: t.createdAt || 'Demo Seeding',
        role: t.role || 'user',
        storeContext: t.isGuestPass ? '24h Trial Sandbox' : 'Business Workspace',
        isApproved: t.isApproved !== false,
        lastLoginTime: t.lastLoginTime || '',
        isGuestPass: !!t.isGuestPass,
        tempSuspendedUntil: t.tempSuspendedUntil,
        isOnline: liveSessionByUserId.has(t.id),
        liveSession: liveSessionByUserId.get(t.id),
        durationInfo,
      };
    }),
    ...customers.map(c => {
      const linked = tenants.find(t => t.id === c.tenantId);
      const durationInfo = formatAccessDurationInfo({
        accessExpiresAt: c.accessExpiresAt,
      });
      return {
        rawId: c.id,
        name: c.name,
        email: c.email || '',
        phone: c.phone || '',
        type: 'customer' as const,
        status: c.isBlocked ? 'blocked' : 'active',
        createdAt: c.createdAt || 'N/A',
        storeContext: linked ? linked.companyName : 'Deleted/Unknown Store',
        role: 'customer',
        isApproved: c.isApproved !== false,
        lastLoginTime: c.lastLoginTime || '',
        isGuestPass: false,
        tempSuspendedUntil: undefined,
        isOnline: liveSessionByUserId.has(c.id),
        liveSession: liveSessionByUserId.get(c.id),
        durationInfo,
      };
    })
  ].sort((a, b) => {
    // Pending approvals appear first, then currently online active users, then newest registered
    if (a.isApproved !== b.isApproved) return a.isApproved ? 1 : -1;
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    const dateA = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
    const dateB = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
    return dateB - dateA;
  });

  const liveDirectoryOnlineCount = unifiedList.filter(u => u.isOnline).length;

  const filteredUnified = unifiedList.filter(item => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      item.phone.toLowerCase().includes(q) ||
      item.storeContext.toLowerCase().includes(q) ||
      item.rawId.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (unifiedFilter === 'online') return item.isOnline;
    if (unifiedFilter === 'pending') return !item.isApproved;
    if (unifiedFilter === 'approved') return item.isApproved;
    if (unifiedFilter === 'expired') return item.durationInfo.isExpired || item.durationInfo.tone === 'warning';
    if (unifiedFilter === 'blocked') return item.status === 'blocked';
    if (unifiedFilter === 'merchants') return item.type === 'merchant';
    if (unifiedFilter === 'customers') return item.type === 'customer';
    return true;
  });

  if (!isSuperAdminEmail(currentUser?.email)) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-400 animate-pulse" />
            System Administration Panel
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            You hold total administrative dominion. Provision, impersonate, reset passwords, configure taxes, and purge database assets.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 font-extrabold text-[11px] uppercase tracking-wider rounded-lg border border-slate-800 hover:border-slate-700 flex items-center gap-1.5 transition cursor-pointer select-none disabled:opacity-50"
            title="Refresh database state and capture any new customer registrations instantly."
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh Register'}
          </button>
          
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] uppercase tracking-wider rounded-lg shadow-lg shadow-indigo-500/10 flex items-center gap-1.5 transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Provision Business
          </button>
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-indigo-950/40 border border-indigo-900/40 rounded-lg text-[11px] font-mono text-indigo-200">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>ROOT CONSOLE: ONLINE</span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/50 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2 animate-fadeIn font-bold">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="p-1 hover:bg-rose-900/50 rounded-lg text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-950/20 border border-emerald-500/25 rounded-xl text-xs text-emerald-300 flex items-center justify-between gap-2 animate-fadeIn font-bold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="p-1 hover:bg-emerald-900/40 rounded-lg text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Realtime Dual-Language New Registration Alerts Gateway & Security Hub */}
      {unacknowledgedCustomers.length > 0 && (
        <div className="relative overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-950/25 via-slate-900/50 to-amber-950/25 p-5 shadow-xl shadow-amber-950/10 animate-fadeIn">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-amber-900/30 pb-3.5 mb-4">
            <button
              type="button"
              onClick={() => setCustomerDetailId(unacknowledgedCustomers[0]?.id || null)}
              className="flex items-center gap-2.5 text-left group cursor-pointer rounded-xl p-1.5 -m-1.5 hover:bg-amber-500/10 transition flex-1 min-w-0"
              title="Click to inspect full customer registration details"
            >
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
              </span>
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-amber-300 group-hover:text-amber-200 flex items-center gap-2 flex-wrap">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="underline decoration-amber-500/40 underline-offset-4 group-hover:decoration-amber-300">
                    New Customer Registrations Intercepted
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[10px] font-bold font-mono group-hover:bg-amber-500 group-hover:text-slate-950 transition">
                    <Eye className="w-3 h-3" />
                    <span>View Details ({unacknowledgedCustomers.length})</span>
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  The gate network has detected {unacknowledgedCustomers.length} brand-new customer profile signal(s). Click here or any card below to view full details (تفصیلات دیکھنے کے لیے کلک کریں)۔
                </p>
              </div>
            </button>
            
            <button
              type="button"
              onClick={handleAcknowledgeAll}
              className="px-3 py-1.5 bg-amber-900/30 hover:bg-amber-900 text-amber-200 hover:text-white border border-amber-800 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wide cursor-pointer transition select-none shrink-0"
            >
              ✓ Mark All Seen
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {unacknowledgedCustomers.map(customer => {
              const matchedTenant = tenants.find(t => t.id === customer.tenantId);
              const storeBrand = matchedTenant ? matchedTenant.companyName : 'Unknown Merchant Store';
              const isBlocked = customer.isBlocked === true;
              const isPendingApproval = customer.isApproved === false;

              return (
                <div 
                  key={customer.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setCustomerDetailId(customer.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCustomerDetailId(customer.id);
                    }
                  }}
                  className="bg-slate-950/90 border border-slate-800 p-4 rounded-xl flex flex-col justify-between gap-3 hover:border-amber-400/60 hover:bg-slate-900/80 transition shadow-inner cursor-pointer group text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-950/30 border border-amber-900/30 font-black flex items-center justify-center text-xs text-amber-400 font-mono shrink-0">
                        {(customer.name || 'CU').substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-100 flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm group-hover:text-amber-200 transition truncate">{customer.name}</span>
                          <span className="bg-amber-950/70 text-amber-300 text-[8px] font-bold px-1.5 py-0.5 rounded border border-amber-900/35 uppercase tracking-widest font-mono animate-pulse">New</span>
                          {isPendingApproval && (
                            <span className="bg-amber-500/20 text-amber-200 text-[8px] font-bold px-1.5 py-0.5 rounded border border-amber-500/40 uppercase font-mono">
                              ⏳ Pending
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                          Ref: {customer.id} • {customer.createdAt ? new Date(customer.createdAt).toLocaleString() : 'Recent'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAcknowledgeCustomer(customer.id);
                      }}
                      className="p-1 hover:bg-slate-900 text-slate-500 hover:text-slate-300 rounded transition cursor-pointer shrink-0"
                      title="Dismiss alert"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300 font-mono bg-slate-900/40 p-2.5 rounded-lg border border-slate-800">
                    <div>
                      <span className="text-slate-500 block font-sans text-[8.5px] uppercase font-bold tracking-wider">Contact Detail</span>
                      <span className="text-slate-200 text-xs font-semibold select-all block break-all">{customer.email || 'No email'}</span>
                      {customer.phone && <span className="block text-slate-400 text-[10px] mt-0.5">{customer.phone}</span>}
                      {customer.address && <span className="block text-slate-500 text-[10px] mt-0.5 truncate">📍 {customer.address}</span>}
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[8.5px] uppercase font-bold tracking-wider">Associated Store</span>
                      <span className="text-indigo-400 font-bold text-xs block truncate">{storeBrand}</span>
                      <span className="text-slate-500 text-[9px]">Tenant: #{customer.tenantId}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-900 pt-2.5 flex-wrap gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${isBlocked ? 'bg-rose-500' : isPendingApproval ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500 animate-pulse'}`} />
                      <span className="text-[10px] text-slate-400 font-bold uppercase font-mono">
                        {isBlocked ? 'ACCESS: BLOCKED' : isPendingApproval ? 'PENDING APPROVAL' : 'ACCESS: ALLOWED'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomerDetailId(customer.id);
                        }}
                        className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg border border-indigo-500/40 bg-indigo-950/70 hover:bg-indigo-900 text-indigo-200 hover:text-white transition cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        Details
                      </button>
                      {isPendingApproval && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleCustomerApprovalGlobal(customer.id);
                          }}
                          className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg border border-emerald-600/50 bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                        >
                          ✓ Approve
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleCustomerBlockGlobal(customer.id);
                        }}
                        className={`px-3 py-1 text-[10px] font-bold uppercase rounded-lg border transition cursor-pointer ${
                          isBlocked
                            ? 'bg-emerald-950 text-emerald-300 hover:text-white border-emerald-900'
                            : 'bg-rose-950 text-rose-300 hover:text-white border-rose-900'
                        }`}
                      >
                        {isBlocked ? '✓ ALLOW Entry' : '🚫 BLOCK'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bento Grid Analytics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden rounded-xl border border-slate-800 p-5 bg-gradient-to-br from-slate-900 to-slate-950">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Users className="w-24 h-24 text-slate-400" />
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-950/60 rounded-lg border border-indigo-900/40">
              <Users className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Total Businesses</p>
              <h3 className="text-2xl font-black text-white mt-1 font-mono">{totalCount}</h3>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800 p-5 bg-gradient-to-br from-slate-900 to-slate-950">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <CheckCircle2 className="w-24 h-24 text-slate-400" />
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-950/60 rounded-lg border border-emerald-900/40">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Active Subscriptions</p>
              <h3 className="text-2xl font-black text-white mt-1 font-mono">{activeSubs}</h3>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800 p-5 bg-gradient-to-br from-slate-900 to-slate-950">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <XCircle className="w-24 h-24 text-slate-400" />
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-950/60 rounded-lg border border-rose-900/40">
              <XCircle className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Deactivated Accounts</p>
              <h3 className="text-2xl font-black text-slate-200 mt-1 font-mono">{deactivatedCount}</h3>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800 p-5 bg-gradient-to-br from-slate-900 to-slate-950">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Shield className="w-24 h-24 text-slate-400" />
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-950/60 rounded-lg border border-amber-900/40">
              <Shield className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Platform Admins</p>
              <h3 className="text-2xl font-black text-white mt-1 font-mono">{adminCount}</h3>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Selectors */}
      <div className="flex border-b border-indigo-950/80 gap-1.5 font-mono scrollbar-none overflow-x-auto py-1 px-1 -mx-1 sm:mx-0 shrink-0 touch-pan-x select-none">
        <button
          type="button"
          onClick={() => {
            setActiveTab('unifiedUsers');
            loadCustomersData();
            loadTenants();
          }}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg ${
            activeTab === 'unifiedUsers'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Users className="w-4 h-4 text-emerald-400" />
          <span>Users & Registrations (صارفین کی فہرست)</span>
          {totalPending > 0 && (
            <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[9px] animate-bounce">
              ⏳ {totalPending} PENDING
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('businesses')}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg ${
            activeTab === 'businesses'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40 font-mono'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Building2 className="w-4 h-4 text-indigo-400" />
          <span>Businesses Directory</span>
          {pendingTenants.length > 0 && (
            <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[9px]">
              {pendingTenants.length} Pending
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('customers');
            loadCustomersData();
          }}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg ${
            activeTab === 'customers'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Users className="w-4 h-4 text-sky-400" />
          <span>Customers Directory</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('accessLogs');
            loadAccessLogsData();
          }}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg ${
            activeTab === 'accessLogs'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>Access Logs</span>
          {liveOtherSessions.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[9px] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              {liveOtherSessions.length} Live
            </span>
          )}
        </button>

        {/* Live Admin Support Desk */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('chats');
            const chatsList = getSupportChats();
            setSupportChats(chatsList);
            const incomingUnread = chatsList.find(c => isAdminInboxEmail(c.receiverEmail) && !isAdminInboxEmail(c.senderEmail) && !c.isRead);
            if (incomingUnread) {
              setSelectedChatUserEmail(incomingUnread.senderEmail);
            } else if (!selectedChatUserEmail && chatsList.length > 0) {
              const otherEmails = Array.from(
                new Set(
                  chatsList
                    .flatMap(m => [m.senderEmail, m.receiverEmail])
                    .map(e => (e || '').trim())
                    .filter(e => e && !isAdminInboxEmail(e))
                )
              );
              if (otherEmails[0]) setSelectedChatUserEmail(otherEmails[0]);
            }
          }}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg relative ${
            activeTab === 'chats'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-pink-400" />
          <span>{adminSupportTxt.tabLabel}</span>
          {supportChats.filter(chat => isAdminInboxEmail(chat.receiverEmail) && !isAdminInboxEmail(chat.senderEmail) && !chat.isRead).length > 0 && (
            <span className="ml-1.5 px-1.5 py-0.5 bg-rose-500 rounded-full font-black text-[9px] text-white animate-bounce">
              {supportChats.filter(chat => isAdminInboxEmail(chat.receiverEmail) && !isAdminInboxEmail(chat.senderEmail) && !chat.isRead).length}
            </span>
          )}
        </button>

        {/* Dynamic ERP Reports & Metrics */}
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold uppercase tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px] rounded-t-lg ${
            activeTab === 'reports'
              ? 'border-indigo-500 text-white font-extrabold bg-indigo-950/40'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-amber-500" />
          <span>Platform Reports</span>
        </button>
      </div>

      {activeTab === 'unifiedUsers' ? (
        /* Unified Central Users Directory & Commands */
        <div className="space-y-5 animate-fadeIn">
          {/* Active Admin Session Status Block */}
          <div className="bg-gradient-to-br from-indigo-950/40 via-slate-950 to-indigo-950/40 border border-indigo-900/30 p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xl">
            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="w-12 h-12 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl flex items-center justify-center font-bold text-lg text-indigo-400 shrink-0 select-none">
                {currentUser.companyName.substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-sm text-white truncate max-w-xs">{currentUser.companyName}</span>
                  <span className="bg-indigo-950/80 text-sky-400 text-[8px] font-extrabold uppercase px-2 py-0.5 rounded border border-indigo-900/40 tracking-widest font-mono">Active Operator Session</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                  Principal Identity Match: <span className="text-slate-200 select-all">{currentUser.email}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
              <div className="text-left hidden sm:block font-mono text-[10px]">
                <span className="text-[9px] text-slate-500 uppercase tracking-wider font-extrabold block">Terminal Security Status</span>
                <span className="text-emerald-400 font-extrabold">✓ ROOT REVISION PRIVILEGE active</span>
              </div>
              
              <button
                type="button"
                disabled={isSyncingRegister}
                onClick={async () => {
                  setIsSyncingRegister(true);
                  setSuccessMsg("Synchronizing register with live database...");
                  try {
                    await pushServerSync();
                    await pullServerSync(true);
                    loadTenants();
                    loadCustomersData();
                    await loadAccessLogsData();
                    loadCustomInvitesData();
                    setSupportChats(getSupportChats());
                    setActiveSessions(getActiveSessions());
                    onRefreshStats();
                    showFeedbackSuccess("All credentials with system logs and user data tables synchronized.", 3000);
                  } catch (err: any) {
                    console.error("Sync error:", err);
                    showFeedbackError("Failed to fully sync register. Using local memory backup.", 3500);
                  } finally {
                    setIsSyncingRegister(false);
                  }
                }}
                className={`px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white font-extrabold text-[11px] uppercase tracking-wider rounded-lg border border-slate-800 hover:border-slate-700 flex items-center gap-1.5 transition cursor-pointer select-none ${isSyncingRegister ? 'opacity-70 pointer-events-none' : ''}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isSyncingRegister ? 'animate-spin' : ''}`} />
                {isSyncingRegister ? 'Synchronizing...' : 'Sync System Register'}
              </button>
            </div>
          </div>

          {/* LIVE ACTIVE TENANTS USING APP RIGHT NOW MONITOR */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border shadow-xl transition-all ${
              liveOtherSessions.length > 0
                ? 'bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-emerald-950/40 border-emerald-500/45'
                : 'bg-slate-900/50 border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3.5 w-3.5 shrink-0">
                  {liveOtherSessions.length > 0 && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-3.5 w-3.5 ${
                      liveOtherSessions.length > 0 ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  />
                </span>
                <div>
                  <div className="text-xs sm:text-sm font-black text-white flex items-center gap-2 flex-wrap">
                    <span>
                      {liveOtherSessions.length > 0
                        ? `🟢 ${liveOtherSessions.length} Tenant / User Abhi Live App Use Kar Raha Hai`
                        : '⚪ Abhi Koi Aur Tenant App Use Nahi Kar Raha (0 Active Online)'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                        liveOtherSessions.length > 0
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {liveDirectoryOnlineCount} Total Online
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {liveOtherSessions.length > 0
                      ? 'Neeche unka naam, woh is waqt app ke kis hissay (screen) par hain, aur device live nazar aa raha hai.'
                      : 'Jaise hi koi tenant app kholega ya istemal karega, woh yahan aur list mein 🟢 ACTIVE NOW badge ke sath foran dikhega.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setUnifiedFilter(unifiedFilter === 'online' ? 'all' : 'online')}
                  className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black uppercase tracking-wider border transition cursor-pointer ${
                    unifiedFilter === 'online'
                      ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg'
                      : 'bg-slate-950/80 hover:bg-emerald-950/60 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  {unifiedFilter === 'online'
                    ? '✓ Showing Online Only'
                    : `🟢 Filter Online (${liveDirectoryOnlineCount})`}
                </button>
              </div>
            </div>

            {liveOtherSessions.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4 pt-3.5 border-t border-emerald-500/20">
                {liveOtherSessions.map((sess) => {
                  const lastMs = Date.parse(sess.lastActiveTime || sess.updatedAt || '') || Date.now();
                  const secsAgo = Math.max(0, Math.round((Date.now() - lastMs) / 1000));
                  const agoLabel = secsAgo >= 60 ? `${Math.floor(secsAgo / 60)}m ago` : secsAgo > 2 ? `${secsAgo}s ago` : 'Just now';
                  const matchingTenant = tenants.find((t) => t.id === sess.userId);

                  return (
                    <div
                      key={`${sess.userId}-${sess.email}`}
                      className="bg-slate-950/90 border border-emerald-500/35 rounded-xl p-3 flex items-start justify-between gap-2.5 shadow-md"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                          <span className="font-extrabold text-xs text-white truncate max-w-[160px]">
                            {sess.companyName || 'Active User'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] font-mono font-bold uppercase">
                            Using App
                          </span>
                        </div>
                        <div className="text-[10.5px] font-mono text-indigo-300 truncate">{sess.email}</div>
                        <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                          <span className="text-emerald-300 font-bold">📍 {sess.activeModule || 'Dashboard'}</span>
                          <span>•</span>
                          <span>{sess.deviceInfo || 'Browser'}</span>
                          <span>•</span>
                          <span className="text-amber-300 font-bold">{agoLabel}</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChatUserEmail(sess.email);
                            setActiveTab('chats');
                          }}
                          className="px-2 py-1 bg-indigo-950 hover:bg-indigo-900 text-indigo-200 border border-indigo-700/40 rounded-lg text-[9.5px] font-bold cursor-pointer"
                          title="Send live support message to this user"
                        >
                          💬 Chat
                        </button>
                        {matchingTenant && (
                          <button
                            type="button"
                            onClick={() => onImpersonate(matchingTenant)}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[9.5px] font-bold cursor-pointer"
                            title="Open user workspace"
                          >
                            👁️ View
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* MASTER UNIFIED REGISTERED USERS LIST (ALL BUSINESSES & CUSTOMERS IN ONE VIEW) */}
          <div className="bg-slate-900/70 border border-indigo-500/35 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2 flex-wrap">
                  <Users className="w-5 h-5 text-emerald-400" />
                  <span>All Registered Users Directory (تمام رجسٹرڈ صارفین کی مکمل فہرست)</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-[10px] font-mono">
                    {unifiedList.length} Total
                  </span>
                  {totalPending > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black animate-pulse">
                      ⏳ {totalPending} Pending Approval
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Har registered user ka approval status, granted duration (kitne waqt ke liye hai), time extend aur block/unblock options ek hi list mein.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {totalPending > 0 && (
                  <button
                    type="button"
                    onClick={handleApproveAllPending}
                    className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-[10px] uppercase tracking-wider rounded-lg transition shadow-md cursor-pointer flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve All ({totalPending})
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="w-4 h-4 text-slate-500" />
                </span>
                <input
                  type="text"
                  placeholder="Search any registered user by name, email, phone, company, or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl text-xs font-semibold text-white transition focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
                {([
                  { id: 'all', label: `All (${unifiedList.length})` },
                  { id: 'online', label: `🟢 Active Now (${liveDirectoryOnlineCount})` },
                  { id: 'pending', label: `⏳ Not Approved (${unifiedList.filter(u => !u.isApproved).length})` },
                  { id: 'approved', label: `✓ Approved (${unifiedList.filter(u => u.isApproved).length})` },
                  { id: 'expired', label: `⏰ Expiring / Expired (${unifiedList.filter(u => u.durationInfo.isExpired || u.durationInfo.tone === 'warning').length})` },
                  { id: 'blocked', label: `🚫 Blocked (${unifiedList.filter(u => u.status === 'blocked').length})` },
                  { id: 'merchants', label: `💼 Businesses (${tenants.length})` },
                  { id: 'customers', label: `👤 Customers (${customers.length})` },
                ] as const).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setUnifiedFilter(pill.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold whitespace-nowrap transition cursor-pointer border ${
                      unifiedFilter === pill.id
                        ? pill.id === 'online'
                          ? 'bg-emerald-600 text-white border-emerald-400 shadow-md'
                          : 'bg-indigo-600 text-white border-indigo-400 shadow-md'
                        : pill.id === 'online' && liveDirectoryOnlineCount > 0
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/70'
                        : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Unified Master Users Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/40">
              <table className="w-full border-collapse text-left text-xs text-slate-300">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80 uppercase text-[10px] tracking-wider text-slate-400 font-bold font-mono">
                    <th className="px-4 py-3">Registered User & Contact</th>
                    <th className="px-4 py-3">Approval & Status (منظوری)</th>
                    <th className="px-4 py-3">Duration / Validity (کتنے وقت کے لیے)</th>
                    <th className="px-4 py-3 text-right">Actions: Approve • Extend Time • Block</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredUnified.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-slate-500 italic">
                        No matching registered users found in this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUnified.map((item) => {
                      const isSelf = item.type === 'merchant' && item.rawId === currentUser.id;
                      const isSuspendedNow = !!(
                        item.tempSuspendedUntil &&
                        (item.tempSuspendedUntil.includes('T')
                          ? new Date(item.tempSuspendedUntil).getTime()
                          : new Date(item.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
                      );
                      const isBlockedStatus = item.status === 'blocked' || isSuspendedNow;
                      const liveSess = item.liveSession;
                      const isOnline = item.isOnline;
                      const liveSecsAgo = liveSess
                        ? Math.max(0, Math.round((Date.now() - (Date.parse(liveSess.lastActiveTime || liveSess.updatedAt || '') || Date.now())) / 1000))
                        : 0;
                      const liveAgoText = liveSecsAgo >= 60 ? `${Math.floor(liveSecsAgo / 60)}m ago` : liveSecsAgo > 2 ? `${liveSecsAgo}s ago` : 'Just now';
                      const tenantObj = item.type === 'merchant' ? tenants.find(t => t.id === item.rawId) : undefined;
                      const customerObj = item.type === 'customer' ? customers.find(c => c.id === item.rawId) : undefined;

                      return (
                        <tr
                          key={`${item.type}-${item.rawId}`}
                          className={`hover:bg-slate-900/45 transition-colors ${
                            !item.isApproved
                              ? 'bg-amber-950/15'
                              : isOnline
                              ? 'bg-emerald-950/15'
                              : isBlockedStatus
                              ? 'bg-rose-950/10'
                              : ''
                          }`}
                        >
                          {/* Column 1: Identity, Email, Phone, Registered Date */}
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-start gap-3">
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 select-none border mt-0.5 ${
                                isOnline
                                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-500/35 font-mono'
                                  : item.type === 'merchant'
                                  ? 'bg-indigo-950/60 text-indigo-300 border-indigo-900/40'
                                  : 'bg-sky-950/60 text-sky-300 border-sky-900/40 font-mono'
                              }`}>
                                {(item.name || 'US').substring(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="font-extrabold text-white text-sm flex items-center gap-1.5 flex-wrap">
                                  <span>{item.name}</span>
                                  {item.type === 'merchant' ? (
                                    <span className="bg-indigo-950/80 border border-indigo-800/60 text-indigo-300 text-[8.5px] font-bold px-1.5 py-0.5 rounded uppercase font-mono">
                                      💼 Business {item.role === 'admin' ? '• Admin' : ''}
                                    </span>
                                  ) : (
                                    <span className="bg-sky-950/80 border border-sky-800/60 text-sky-300 text-[8.5px] font-bold px-1.5 py-0.5 rounded uppercase font-mono">
                                      👤 Customer
                                    </span>
                                  )}
                                  {item.isGuestPass && (
                                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[8.5px] px-1.5 py-0.5 rounded font-mono font-bold">
                                      ⏱️ 24h Trial
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="bg-violet-950/80 border border-violet-700/60 text-violet-300 text-[8.5px] px-1.5 py-0.5 rounded uppercase font-bold font-mono">
                                      YOU
                                    </span>
                                  )}
                                  {isOnline && (
                                    <span className="bg-emerald-950 text-emerald-300 text-[8.5px] font-extrabold uppercase px-1.5 py-0.5 rounded border border-emerald-500/45 flex items-center gap-1 font-mono">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                      ACTIVE IN APP
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
                                  <span className="text-indigo-300 font-semibold select-all">{item.email || 'No email'}</span>
                                  {item.phone && (
                                    <span className="text-emerald-400 font-bold flex items-center gap-1 select-all">
                                      • {item.phone}
                                      <a
                                        href={`https://wa.me/${item.phone.replace(/[^\d+]/g, '')}?text=${encodeURIComponent(`Salam ${item.name}! Super Admin message.`)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        title="Chat on WhatsApp"
                                        className="p-0.5 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/50 text-emerald-300 rounded transition"
                                      >
                                        <MessageCircle className="w-3 h-3" />
                                      </a>
                                    </span>
                                  )}
                                </div>

                                <div className="text-[10px] text-slate-500 font-mono flex items-center gap-2 flex-wrap">
                                  <span>{item.storeContext}</span>
                                  <span>•</span>
                                  <span>Reg: {item.createdAt ? item.createdAt.split('T')[0] : 'N/A'}</span>
                                  {item.lastLoginTime && (
                                    <>
                                      <span>•</span>
                                      <span className="text-amber-400/90">
                                        Last login: {new Date(item.lastLoginTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Column 2: Approval Status + Live Usage Presence */}
                          <td className="px-4 py-3.5 align-top">
                            <div className="space-y-1.5">
                              {item.isApproved ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase font-mono bg-emerald-950/70 text-emerald-300 border border-emerald-500/35">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  Approved (منظور شدہ)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase font-mono bg-amber-950/80 text-amber-300 border border-amber-500/50 animate-pulse">
                                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                                  Not Approved (منظوری باقی)
                                </span>
                              )}

                              <div>
                                {isBlockedStatus ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] uppercase font-bold font-mono border bg-rose-950/90 text-rose-300 border-rose-500/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    🚫 BLOCKED (بلاک ہے)
                                  </span>
                                ) : isOnline ? (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9.5px] uppercase font-black font-mono border bg-emerald-600/25 text-emerald-300 border-emerald-400/60 shadow-sm">
                                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                      🟢 ONLINE NOW (استعمال کر رہا ہے)
                                    </span>
                                    <div className="text-[9.5px] font-mono text-emerald-300/90 pl-1">
                                      📍 {liveSess?.activeModule || 'Dashboard'} • {liveAgoText}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] uppercase font-bold font-mono border bg-slate-900/90 text-slate-400 border-slate-700/70">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                                    ⚪ OFFLINE • Account Enabled
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Column 3: Duration / Remaining Time */}
                          <td className="px-4 py-3.5 align-top">
                            <div className="space-y-1">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold font-mono border ${
                                item.durationInfo.tone === 'expired'
                                  ? 'bg-rose-950/80 text-rose-300 border-rose-500/40'
                                  : item.durationInfo.tone === 'warning'
                                  ? 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                                  : item.durationInfo.tone === 'permanent'
                                  ? 'bg-indigo-950/80 text-indigo-200 border-indigo-500/40'
                                  : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/35'
                              }`}>
                                {item.durationInfo.label}
                              </span>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {item.durationInfo.subtext}
                              </div>
                              {item.tempSuspendedUntil && (item.tempSuspendedUntil.includes('T') ? new Date(item.tempSuspendedUntil).getTime() : new Date(item.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now() && (
                                <div className="text-[9.5px] text-rose-400 font-bold">
                                  ⏸️ Suspended until {item.tempSuspendedUntil.split('T')[0]}
                                </div>
                              )}
                              {!isSelf && item.role !== 'admin' && (
                                <div className="flex items-center gap-1 flex-wrap pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleInlineQuickExtend(item.type, item.rawId, '30d')}
                                    className={`px-2 py-0.5 rounded text-[9.5px] font-extrabold font-mono border transition cursor-pointer ${
                                      item.durationInfo.isExpired
                                        ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/50 text-white shadow-sm animate-pulse'
                                        : 'bg-emerald-950/60 hover:bg-emerald-900 border-emerald-500/35 text-emerald-300'
                                    }`}
                                    title={item.durationInfo.isExpired ? 'Renew expired access for +30 Days' : 'Renew / extend expiry by +30 Days'}
                                  >
                                    🔄 {item.durationInfo.isExpired ? 'Renew +30d' : '+30d'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleInlineQuickExtend(item.type, item.rawId, '365d')}
                                    className="px-1.5 py-0.5 rounded text-[9.5px] font-bold font-mono bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-500/35 text-indigo-300 transition cursor-pointer"
                                    title="Renew / extend expiry by +1 Year"
                                  >
                                    +1y
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (item.type === 'merchant' && tenantObj) {
                                        handleOpenTimeModal(tenantObj);
                                      } else if (item.type === 'customer' && customerObj) {
                                        handleOpenCustomerTimeModal(customerObj);
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-amber-950/60 hover:bg-amber-900 border border-amber-500/35 text-amber-300 transition cursor-pointer"
                                    title="Pick custom renewal date or duration"
                                  >
                                    📅 Renew / Set Date
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Column 4: Approve, Quick Extend Time, Block/Unblock, Password/Delete */}
                          <td className="px-4 py-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {/* Approve / Hold Button */}
                              {!item.isApproved ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.type === 'merchant' && tenantObj) {
                                      handleApproveTenantQuick(tenantObj);
                                    } else {
                                      handleToggleCustomerApprovalGlobal(item.rawId);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black rounded-lg text-[10px] uppercase tracking-wider transition cursor-pointer shadow-md flex items-center gap-1"
                                  title="Approve this registration immediately"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                              ) : !isSelf && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.type === 'merchant' && tenantObj) {
                                      handleToggleTenantApprovalQuick(tenantObj);
                                    } else {
                                      handleToggleCustomerApprovalGlobal(item.rawId);
                                    }
                                  }}
                                  className="px-2 py-1.5 bg-slate-900 hover:bg-amber-950/80 border border-slate-800 hover:border-amber-500/40 text-slate-400 hover:text-amber-300 rounded-lg text-[10px] font-bold transition cursor-pointer"
                                  title="Revoke approval (move to Pending)"
                                >
                                  Unapprove
                                </button>
                              )}

                              {/* Inline Quick Renew & Extend Time Pills + Full Time Manager Button */}
                              {!isSelf && item.role !== 'admin' && (
                                <div className="inline-flex items-center rounded-lg border border-amber-500/35 bg-amber-950/30 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => handleInlineQuickExtend(item.type, item.rawId, '7d')}
                                    className="px-2 py-1.5 text-[10px] font-mono font-bold text-amber-200 hover:bg-amber-900/70 hover:text-white transition cursor-pointer border-r border-amber-500/25"
                                    title="Quick extend access by +7 Days"
                                  >
                                    +7d
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleInlineQuickExtend(item.type, item.rawId, '30d')}
                                    className={`px-2 py-1.5 text-[10px] font-mono font-bold transition cursor-pointer border-r border-amber-500/25 ${
                                      item.durationInfo.isExpired
                                        ? 'bg-emerald-600/80 text-white hover:bg-emerald-500'
                                        : 'text-amber-200 hover:bg-amber-900/70 hover:text-white'
                                    }`}
                                    title={item.durationInfo.isExpired ? 'Renew expired account for +30 Days' : 'Quick extend access by +30 Days'}
                                  >
                                    {item.durationInfo.isExpired ? 'Renew +30d' : '+30d'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleInlineQuickExtend(item.type, item.rawId, '365d')}
                                    className="px-2 py-1.5 text-[10px] font-mono font-bold text-amber-200 hover:bg-amber-900/70 hover:text-white transition cursor-pointer border-r border-amber-500/25"
                                    title="Renew / extend access by +1 Year"
                                  >
                                    +1y
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (item.type === 'merchant' && tenantObj) {
                                        handleOpenTimeModal(tenantObj);
                                      } else if (item.type === 'customer' && customerObj) {
                                        handleOpenCustomerTimeModal(customerObj);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 text-[10px] font-bold text-amber-300 hover:bg-amber-800/70 hover:text-white transition cursor-pointer flex items-center gap-1"
                                    title="Open full expiry & renewal manager (24h, days, 1yr, permanent, custom date)"
                                  >
                                    <Timer className="w-3 h-3" />
                                    Renew / Time
                                  </button>
                                </div>
                              )}

                              {/* Block / Unblock Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (isSelf) return;
                                  if (item.type === 'merchant') {
                                    handleToggleTenantBlockGlobal(item.rawId);
                                  } else {
                                    handleToggleCustomerBlockGlobal(item.rawId);
                                  }
                                }}
                                disabled={isSelf}
                                className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg border transition shrink-0 ${
                                  isSelf
                                    ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                                    : isBlockedStatus
                                    ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-700/60 hover:text-white cursor-pointer'
                                    : 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-700/60 hover:text-white cursor-pointer'
                                }`}
                                title={isBlockedStatus ? 'Unblock / Restore access' : 'Block user access immediately'}
                              >
                                {isSelf ? 'ROOT IMMUNE' : isBlockedStatus ? '✓ Unblock' : '🚫 Block'}
                              </button>

                              {/* Business Extra Controls: Password, Edit, Login As, Delete */}
                              {item.type === 'merchant' && tenantObj && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickResetPassword(tenantObj)}
                                    className="p-1.5 bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/50 text-indigo-300 rounded-lg transition cursor-pointer"
                                    title="View / Reset Password"
                                  >
                                    <Key className="w-3.5 h-3.5" />
                                  </button>
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      onClick={() => onImpersonate(tenantObj)}
                                      className="p-1.5 bg-slate-900 hover:bg-indigo-950 border border-slate-800 hover:border-indigo-500/40 text-indigo-300 rounded-lg transition cursor-pointer"
                                      title="Login As This Business"
                                    >
                                      <Fingerprint className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(tenantObj)}
                                      className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg transition cursor-pointer"
                                      title="Edit Full Details"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                {item.type === 'customer' && customerObj && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomerDetailId(customerObj.id)}
                                    className="p-1.5 bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/50 text-indigo-300 rounded-lg transition cursor-pointer"
                                    title="View Customer Full Details"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}

                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.type === 'merchant' && tenantObj) {
                                      handleRejectTenantQuick(tenantObj);
                                    } else {
                                      handleRejectCustomerQuick(item.rawId);
                                    }
                                  }}
                                  className="p-1.5 bg-rose-950/40 hover:bg-rose-900/80 border border-rose-900/40 text-rose-300 rounded-lg transition cursor-pointer"
                                  title="Reject / Delete Account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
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

          {/* SUPER ADMIN ACCESS GATE & APPROVAL POLICY MANAGEMENT CARD */}
          {(() => {
            const pendingTenants = tenants.filter(t => t.isApproved === false);
            const pendingCustomers = customers.filter(c => c.isApproved === false);
            const totalPending = pendingTenants.length + pendingCustomers.length;

            return (
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950/70 to-slate-900 border border-indigo-500/40 p-5 rounded-2xl shadow-2xl space-y-4 animate-fadeIn">
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-3 border-b border-indigo-950/60">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Shield className="w-5 h-5 text-indigo-400" />
                      <h3 className="text-white font-black text-sm tracking-tight flex items-center gap-2">
                        Super Admin Access Gate & Permission Policies (سپر ایڈمن منظوری اور کنٹرول)
                      </h3>
                    </div>
                    <p className="text-xs text-slate-300">
                      نئے مستقل لنکس کے لیے منظوری کی پالیسی اور ہر اکاؤنٹ کو بلاک یا ان بلاک کرنے کے مکمل اختیارات۔
                    </p>
                  </div>

                  {/* Toggle switch for require approval */}
                  <div className="flex items-center gap-3 bg-black/50 px-4 py-2 rounded-xl border border-indigo-500/30">
                    <div className="text-right">
                      <span className="text-[11px] font-bold text-white block">
                        Require Approval for Permanent Link
                      </span>
                      <span className="text-[9.5px] text-indigo-300 font-medium">
                        {requireApproval ? '🔒 Strict Mode (ایڈمن منظوری ضروری ہے)' : '⚡ Auto-Approve (فوری خودکار منظوری)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleRequireApproval(!requireApproval)}
                      className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        requireApproval ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          requireApproval ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Pending Approvals Notice Banner and Itemized List */}
                {totalPending > 0 ? (
                  <div className="space-y-4">
                    <div className="bg-gradient-to-r from-amber-950/70 via-slate-900 to-amber-950/70 border border-amber-500/50 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-2xl font-bold border border-amber-500/40 shrink-0">
                          ⏳
                        </div>
                        <div>
                          <div className="text-sm sm:text-base font-black text-amber-300 uppercase tracking-wide font-mono flex items-center gap-2 flex-wrap">
                            <span>{totalPending} New Registration Request(s) Awaiting Approval</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black animate-pulse">
                              ACTION REQUIRED
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 mt-1">
                            Review new registrations below. You have full authority to <strong>Approve</strong> or <strong>Reject / Deny</strong> each account.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleApproveAllPending}
                        className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-lg cursor-pointer shrink-0 flex items-center justify-center gap-2"
                      >
                        <span>⚡</span> Approve All ({totalPending}) Requests
                      </button>
                    </div>

                    {/* Pending Businesses List */}
                    {pendingTenants.length > 0 && (
                      <div className="space-y-3">
                        <div className="text-xs font-black uppercase tracking-wider text-amber-400 font-mono px-1 flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-amber-400" />
                          <span>Pending Business Registrations ({pendingTenants.length})</span>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {pendingTenants.map(tenant => {
                            const baseUrl = getBaseAppUrl();
                            const waApprovalMsg = `Salam ${tenant.companyName}!\n\nYour ERP Workspace on Biz Suite has been APPROVED by Super Admin.\n\nYou can now log in to your account here:\n${baseUrl}/?autologin=${encodeURIComponent(tenant.email)}\n\nWelcome aboard!`;
                            const waDirectUrl = buildWhatsAppLink(
                              tenant.phone || '',
                              tenant.phone
                                ? waApprovalMsg
                                : `Salam ${tenant.companyName}! This is Super Admin regarding your Biz Suite ERP registration (${tenant.email}).`,
                              tenant.currency
                            );

                            return (
                              <div
                                key={tenant.id}
                                className="bg-slate-950/95 border border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-3.5 relative overflow-hidden shadow-xl hover:border-amber-500/70 transition"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <div className="font-black text-white text-base flex items-center gap-2 flex-wrap">
                                      <span className="truncate">{tenant.companyName}</span>
                                      <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold uppercase">
                                        Pending Approval
                                      </span>
                                    </div>

                                    {/* Registered Email with Copy button & mailto */}
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-xs text-indigo-300 font-mono font-bold select-all bg-indigo-950/50 px-2 py-0.5 rounded border border-indigo-900/40 truncate">
                                        ✉️ {tenant.email}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const copied = await copyTextToClipboard(tenant.email);
                                          if (copied) {
                                            showFeedbackSuccess(`Copied email: ${tenant.email}`, 2000);
                                          } else {
                                            showFeedbackError('Could not copy email to clipboard.');
                                          }
                                        }}
                                        className="p-1 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 rounded text-[10px] transition cursor-pointer"
                                        title="Copy Email Address"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                      <a
                                        href={buildMailtoLink(tenant.email, 'Biz Suite ERP Account Registration Approval', `Salam ${tenant.companyName},`)}
                                        className="p-1 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 rounded text-[10px] transition"
                                        title="Send Email"
                                      >
                                        <Mail className="w-3 h-3" />
                                      </a>
                                    </div>

                                    {/* Phone / Mobile */}
                                    {tenant.phone && (
                                      <div className="text-xs text-emerald-400 font-mono flex items-center gap-1.5 pt-0.5">
                                        <span>📱 Mobile:</span>
                                        <strong className="select-all font-bold">{tenant.phone}</strong>
                                      </div>
                                    )}
                                  </div>

                                  <span className="text-[10px] text-slate-500 font-mono bg-slate-900 px-2 py-1 rounded border border-slate-800 shrink-0">
                                    ID: {tenant.id}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs text-slate-400 bg-slate-900/60 p-2.5 rounded-xl border border-white/5 font-mono">
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase font-bold">Registered Date</span>
                                    <span className="text-slate-200 font-medium">{tenant.createdAt || 'Recent'}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase font-bold">Currency / Language</span>
                                    <span className="text-slate-200 font-medium">{tenant.currency || 'USD'} / {(tenant.language || 'en').toUpperCase()}</span>
                                  </div>
                                </div>

                                {/* Decision Options in English */}
                                <div className="space-y-2 pt-1">
                                  <div className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                                    Admin Decision: Approve or Reject
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {/* Approve Button */}
                                    <button
                                      type="button"
                                      onClick={() => handleApproveTenantQuick(tenant)}
                                      className="flex-1 py-2.5 px-3 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-md cursor-pointer flex items-center justify-center gap-1.5 min-w-[120px]"
                                      title="Approve this registration and grant full ERP access"
                                    >
                                      <CheckCircle2 className="w-4 h-4 text-white" />
                                      <span>✓ Approve Access</span>
                                    </button>

                                    {/* Reject / Deny Button */}
                                    <button
                                      type="button"
                                      onClick={() => handleRejectTenantQuick(tenant)}
                                      className="py-2.5 px-3.5 bg-rose-950/80 hover:bg-rose-900 text-rose-200 hover:text-white border border-rose-800/60 font-black text-xs uppercase tracking-wider rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                                      title="Reject & delete registration request"
                                    >
                                      <XCircle className="w-4 h-4 text-rose-300" />
                                      <span>✕ Reject / Deny</span>
                                    </button>

                                    {/* WhatsApp Direct Contact Button */}
                                    <a
                                      href={waDirectUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                                        tenant.phone
                                          ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 hover:text-white border border-emerald-900/60'
                                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800'
                                      }`}
                                      title={tenant.phone ? 'Chat on WhatsApp' : 'Share on WhatsApp'}
                                    >
                                      <MessageCircle className={`w-4 h-4 ${tenant.phone ? 'text-emerald-300' : 'text-slate-300'}`} />
                                      <span>WhatsApp</span>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Pending Customers List */}
                    {pendingCustomers.length > 0 && (
                      <div className="space-y-3 pt-2">
                        <div className="text-xs font-black uppercase tracking-wider text-sky-400 font-mono px-1 flex items-center gap-2">
                          <Users className="w-4 h-4 text-sky-400" />
                          <span>Pending Customer Portal Users ({pendingCustomers.length})</span>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {pendingCustomers.map(customer => {
                            const matchedTenant = tenants.find(t => t.id === customer.tenantId);
                            const storeBrand = matchedTenant ? matchedTenant.companyName : 'Merchant';

                            return (
                              <div
                                key={customer.id}
                                className="bg-slate-950/95 border border-sky-500/40 rounded-2xl p-4 sm:p-5 space-y-3.5 relative overflow-hidden shadow-xl"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <div className="font-black text-white text-base flex items-center gap-2 flex-wrap">
                                      <span className="truncate">{customer.name}</span>
                                      <span className="bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[9px] px-2 py-0.5 rounded-full font-mono font-bold">
                                        Customer User
                                      </span>
                                    </div>
                                    <div className="text-xs text-indigo-300 font-mono font-bold select-all bg-indigo-950/40 px-2 py-0.5 rounded border border-indigo-900/30">
                                      ✉️ {customer.email}
                                    </div>
                                    {customer.phone && (
                                      <div className="text-xs text-emerald-400 font-mono">
                                        📱 {customer.phone}
                                      </div>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-slate-500 font-mono bg-slate-900 px-2 py-1 rounded border border-slate-800 shrink-0">
                                    Store: {storeBrand}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCustomerApprovalGlobal(customer.id)}
                                    className="flex-1 py-2.5 bg-gradient-to-r from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>✓ Approve Customer Access</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setCustomerDetailId(customer.id)}
                                    className="py-2.5 px-3 bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 hover:text-white border border-indigo-700/60 font-black text-xs uppercase tracking-wider rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                                    title="View full registration details"
                                  >
                                    <Eye className="w-4 h-4 text-indigo-300" />
                                    <span>Details</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleRejectCustomerQuick(customer.id)}
                                    className="py-2.5 px-3.5 bg-rose-950/80 hover:bg-rose-900 text-rose-200 hover:text-white border border-rose-800/60 font-black text-xs uppercase tracking-wider rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                                  >
                                    <XCircle className="w-4 h-4 text-rose-300" />
                                    <span>✕ Reject</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-950/40 border border-slate-800/80 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="flex items-center gap-2 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      All accounts are approved. No pending registration requests in queue.
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Strict Gate Policy is ACTIVE: All new business registrations will appear here for your approval.
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 24-HOUR VISITOR PERMANENT UPGRADE REQUESTS SECTION */}
          {(() => {
            const guestUpgradeRequests = tenants.filter(t => t.guestUpgradeRequested);
            
            return (
              <div className="bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 border border-amber-500/40 p-5 rounded-2xl shadow-2xl space-y-4 animate-fadeIn">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-amber-950/60">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">🌟</span>
                      <h3 className="text-white font-black text-sm tracking-tight flex items-center gap-2">
                        24-Hour Visitor Upgrade Requests (24 گھنٹے والے وزیٹرز کی مستقل رسائی کی درخواستیں)
                      </h3>
                      {guestUpgradeRequests.length > 0 && (
                        <span className="px-2 py-0.5 bg-amber-500 text-slate-950 text-[10px] font-black rounded-full animate-bounce">
                          {guestUpgradeRequests.length} NEW
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300">
                      24 گھنٹے کے ٹرائل وزیٹرز جنہوں نے تمام ڈیٹا سمیت مستقل اکاؤنٹ کی اجازت طلب کی ہے۔
                    </p>
                  </div>
                </div>

                {guestUpgradeRequests.length > 0 ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {guestUpgradeRequests.map((tenant) => (
                        <div 
                          key={tenant.id}
                          className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-4 space-y-3 relative overflow-hidden"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-white text-sm flex items-center gap-2">
                                {tenant.companyName}
                                <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] px-2 py-0.5 rounded-full font-bold">
                                  24h Trial
                                </span>
                              </div>
                              <div className="text-xs text-slate-300 font-mono mt-0.5">{tenant.email}</div>
                              {tenant.phone && (
                                <div className="text-[11px] text-emerald-400 font-mono mt-0.5 flex items-center gap-1">
                                  <span>📱 WhatsApp/Phone:</span>
                                  <strong>{tenant.phone}</strong>
                                </div>
                              )}
                            </div>
                            <span className="text-[9px] text-slate-500 font-mono bg-slate-900 px-2 py-1 rounded">
                              {tenant.guestUpgradeRequestedAt ? new Date(tenant.guestUpgradeRequestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'}
                            </span>
                          </div>

                          {tenant.guestUpgradeNotes && (
                            <div className="bg-slate-900/90 p-2.5 rounded-lg border border-white/5 text-xs text-slate-300 italic">
                              "{tenant.guestUpgradeNotes}"
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleGrantGuestPermanent(tenant)}
                              className="flex-1 py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-xs uppercase tracking-wider rounded-lg transition shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <span>👑</span> Grant Permanent Access (مستقل کریں)
                            </button>
                            <button
                              type="button"
                              onClick={() => onImpersonate(tenant)}
                              className="px-3 py-2 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 hover:text-white border border-indigo-900/50 rounded-lg text-xs font-bold transition cursor-pointer"
                              title="Check user invoices and data"
                            >
                              👀 View Data
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissGuestUpgrade(tenant)}
                              className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-rose-400 rounded-lg text-xs transition cursor-pointer"
                              title="Dismiss request"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-950/40 border border-slate-800/80 p-3 rounded-xl flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span>⏱️</span>
                      فی الوقت کوئی نئی وزٹر درخواست موصول نہیں ہوئی۔ وزیٹر کے ٹاپ بینر پر ریکویسٹ کا آپشن موجود ہے۔
                    </span>
                    <span className="text-[10px] text-amber-400 font-mono">
                      Guest Pass Expiration: 24 Hours
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* SHARE INVITE & GUEST VISIT LINKS SECTION */}
          <div className="space-y-6 animate-fadeIn">
            {/* 1. Super Admin Custom Direct Invite Generator (Full Control with Email & Duration) */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/40 p-6 rounded-3xl shadow-2xl space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-indigo-500/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                      <Zap className="w-5 h-5 text-indigo-400" />
                    </span>
                    <h3 className="text-base font-black text-white tracking-tight flex items-center gap-2">
                      Custom Direct Invite Generator & Duration Controller
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 font-urdu leading-relaxed">
                    نئے ٹیننٹ کی ای میل درج کریں اور رسائی کی مدت (24 گھنٹے، 7 دن، 30 دن، 1 سال یا مستقل) مقرر کر کے مخصوص ڈائریکٹ لنک بنائیں
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] font-bold text-amber-300 font-mono flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    Super Admin Control
                  </span>
                </div>
              </div>

              {/* Generator Form */}
              <form onSubmit={handleGenerateCustomInvite} className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-indigo-400" />
                    Target Tenant Email * (ٹیننٹ کی ای میل)
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="tenant@business.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="w-full bg-black/50 border border-indigo-900/60 focus:border-indigo-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                    Company Name (کمپنی کا نام)
                  </label>
                  <input
                    type="text"
                    placeholder="E.g. Al-Madina Trading"
                    value={inviteCompanyName}
                    onChange={(e) => setInviteCompanyName(e.target.value)}
                    className="w-full bg-black/50 border border-indigo-900/60 focus:border-indigo-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-indigo-400" />
                    Mobile / WhatsApp
                  </label>
                  <input
                    type="text"
                    placeholder="+923001234567"
                    value={invitePhone}
                    onChange={(e) => setInvitePhone(e.target.value)}
                    className="w-full bg-black/50 border border-indigo-900/60 focus:border-indigo-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5 text-amber-400" />
                    Access Duration * (رسائی کی مدت)
                  </label>
                  <select
                    value={inviteDurationType}
                    onChange={(e) => setInviteDurationType(e.target.value)}
                    className="w-full bg-black/70 border border-amber-500/40 focus:border-amber-400 rounded-xl px-3 py-2.5 text-xs text-amber-200 outline-none font-bold"
                  >
                    <option value="permanent" className="bg-slate-900 text-amber-300">👑 Lifetime / Permanent (ہمیشہ کے لیے)</option>
                    <option value="24h" className="bg-slate-900 text-white">⏱️ 24 Hours (24 گھنٹے)</option>
                    <option value="3d" className="bg-slate-900 text-white">📅 3 Days (3 دن)</option>
                    <option value="7d" className="bg-slate-900 text-white">📅 7 Days (1 ہفتہ)</option>
                    <option value="15d" className="bg-slate-900 text-white">📅 15 Days (15 دن)</option>
                    <option value="30d" className="bg-slate-900 text-white">📅 30 Days (1 مہینہ)</option>
                    <option value="90d" className="bg-slate-900 text-white">📅 90 Days (3 مہینے)</option>
                    <option value="180d" className="bg-slate-900 text-white">📅 180 Days (6 مہینے)</option>
                    <option value="365d" className="bg-slate-900 text-white">📅 365 Days (1 سال)</option>
                    <option value="custom" className="bg-slate-900 text-indigo-300">🗓️ Specific Expiry Date (تاریخ مقرر کریں)</option>
                  </select>
                </div>

                {inviteDurationType === 'custom' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-indigo-400" />
                      Specific Expiry Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={inviteCustomDate}
                      onChange={(e) => setInviteCustomDate(e.target.value)}
                      min={new Date().toLocaleDateString('en-CA')}
                      className="w-full bg-black/50 border border-indigo-900/60 focus:border-indigo-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none font-mono"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Daily Operating Hours (Optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={inviteHoursStart}
                      onChange={(e) => setInviteHoursStart(e.target.value)}
                      placeholder="09:00"
                      className="w-1/2 bg-black/50 border border-slate-800 focus:border-indigo-400 rounded-xl px-2 py-2 text-[11px] text-white outline-none font-mono"
                    />
                    <span className="text-slate-500 text-xs">-</span>
                    <input
                      type="time"
                      value={inviteHoursEnd}
                      onChange={(e) => setInviteHoursEnd(e.target.value)}
                      placeholder="18:00"
                      className="w-1/2 bg-black/50 border border-slate-800 focus:border-indigo-400 rounded-xl px-2 py-2 text-[11px] text-white outline-none font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={inviteCreating}
                    className="w-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-emerald-600 hover:opacity-95 text-white font-black py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    Generate Direct Invite Link
                  </button>
                </div>
              </form>

              {/* Just Created Direct Invite Featured Card */}
              {lastCreatedInvite && (
                <div className="bg-indigo-950/70 border border-indigo-500/50 p-4 sm:p-5 rounded-2xl space-y-3.5 animate-fadeIn shadow-xl">
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                    <div className="flex items-start sm:items-center gap-2.5">
                      <span className="text-xl p-2 bg-emerald-500/20 rounded-xl border border-emerald-500/30 shrink-0">🎉</span>
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-2 flex-wrap">
                          <span>Direct Custom Link Generated:</span>
                          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-md text-[10.5px] font-mono font-bold">
                            {lastCreatedInvite.durationLabel}
                          </span>
                        </div>
                        <div className="text-xs text-indigo-300 font-mono mt-0.5 flex items-center gap-2 flex-wrap">
                          <span>✉️ {lastCreatedInvite.email}</span>
                          {lastCreatedInvite.phone && <span className="text-emerald-400 font-bold">📱 {lastCreatedInvite.phone}</span>}
                          {lastCreatedInvite.companyName && <span className="text-slate-300">🏢 {lastCreatedInvite.companyName}</span>}
                        </div>
                      </div>
                    </div>

                    {/* Direct Action Buttons */}
                    <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
                      <button
                        type="button"
                        onClick={() => handleCopyCustomInviteLink(lastCreatedInvite.id)}
                        className="flex-1 sm:flex-initial px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer border border-slate-700 shadow-sm"
                      >
                        {copiedInviteId === lastCreatedInvite.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>

                      <a
                        href={`https://wa.me/${lastCreatedInvite.phone ? lastCreatedInvite.phone.replace(/[^\d+]/g, '') : ''}?text=${encodeURIComponent(`Salam! Here is your official direct access invitation to the ERP Workspace.\n\n🔗 Access Link: ${getBaseAppUrl()}/?inviteToken=${lastCreatedInvite.id}\n⏱️ Validity: ${lastCreatedInvite.durationLabel}\n🏢 Company: ${lastCreatedInvite.companyName || 'Business Portal'}\n\nPlease click the link to activate your pre-approved account.`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 sm:flex-initial px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-emerald-950/40"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp</span>
                      </a>

                      <a
                        href={`mailto:${lastCreatedInvite.email}?subject=${encodeURIComponent(`Official Direct Access Invitation - ${lastCreatedInvite.companyName || 'ERP Business Workspace'}`)}&body=${encodeURIComponent(`Salam / Hello,\n\nYou have been granted official pre-approved direct access to the ERP Business Workspace.\n\nAccess Link: ${getBaseAppUrl()}/?inviteToken=${lastCreatedInvite.id}\nDuration / Validity: ${lastCreatedInvite.durationLabel}\nExpiry: ${lastCreatedInvite.expiresAt || 'Lifetime Permanent'}\n${lastCreatedInvite.allowedHoursStart ? `Daily Hours: ${lastCreatedInvite.allowedHoursStart} - ${lastCreatedInvite.allowedHoursEnd}\n` : ''}\nPlease click the link above to log in and set up your workspace.\n\nRegards,\nSuper Admin (Irfan Saeed)`)}`}
                        className="flex-1 sm:flex-initial px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-indigo-950/40"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Email</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleDeleteCustomInvite(lastCreatedInvite.id)}
                        className="px-3 py-2 bg-rose-950 hover:bg-rose-900 border border-rose-800/60 text-rose-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                        title="Delete this newly generated link"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>Delete Link</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-black/70 border border-indigo-900/60 p-3 rounded-xl flex items-center justify-between font-mono text-xs text-indigo-200 select-all overflow-x-auto gap-3">
                    <span className="select-all font-bold truncate">
                      {`${getBaseAppUrl()}/?inviteToken=${lastCreatedInvite.id}`}
                    </span>
                    <span className="text-[10px] text-emerald-400 font-extrabold uppercase shrink-0 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      ✓ Instant Pre-Approved Link
                    </span>
                  </div>
                </div>
              )}

              {/* Active & Historical Custom Invites Table */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <h4 className="text-xs font-black text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-indigo-400" />
                    All Generated Custom Direct Links ({customInvites.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    {customInvites.some(inv => inv.status !== 'active' || (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now())) && (
                      <button
                        type="button"
                        onClick={handleClearInactiveInvites}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950 hover:text-rose-300 border border-slate-700 text-slate-300 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                        title="Clean up all expired, used, or revoked invite links"
                      >
                        <Trash2 className="w-3 h-3 text-slate-400 hover:text-rose-400" />
                        <span>Clear Inactive Links</span>
                      </button>
                    )}
                    <span className="text-[11px] text-slate-400 hidden sm:inline">
                      Direct 1-Click WhatsApp, Email, Copy & Delete
                    </span>
                  </div>
                </div>

                {customInvites.length > 0 ? (
                  <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-black/40">
                    <table className="w-full text-left text-xs min-w-[720px]">
                      <thead className="bg-slate-950/80 text-slate-400 text-[11px] uppercase border-b border-slate-800 font-mono">
                        <tr>
                          <th className="py-3 px-3">Target Tenant Email</th>
                          <th className="py-3 px-3">Company & Mobile</th>
                          <th className="py-3 px-3">Allowed Duration</th>
                          <th className="py-3 px-3">Expiry Date</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 text-right">Actions & Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-mono">
                        {customInvites.map(inv => {
                          const isExpired = inv.expiresAt ? new Date(inv.expiresAt).getTime() < Date.now() : false;
                          const displayStatus = inv.status === 'revoked' ? 'Revoked' : (inv.status === 'used' ? 'Claimed / Used' : (isExpired ? 'Expired' : 'Active'));
                          
                          const inviteUrl = `${getBaseAppUrl()}/?inviteToken=${inv.id}`;
                          const waMessage = `Salam! Here is your official direct access link to ERP Workspace:\n\n🔗 ${inviteUrl}\n⏱️ Validity: ${inv.durationLabel}\n🏢 Company: ${inv.companyName || 'Business'}`;
                          const mailSubject = `Official ERP Workspace Invitation - ${inv.companyName || 'Direct Access'}`;
                          const mailBody = `Salam / Hello,\n\nYou have been invited to the ERP Workspace.\n\nDirect Access Link: ${inviteUrl}\nValidity: ${inv.durationLabel}\nExpiry: ${inv.expiresAt ? inv.expiresAt.split('T')[0] : 'Lifetime Permanent'}\n\nPlease click the link to activate your account.\n\nRegards,\nSuper Admin`;

                          return (
                            <tr key={inv.id} className="hover:bg-slate-900/50 transition">
                              <td className="py-3 px-3">
                                <div className="font-bold text-white text-xs">{inv.email}</div>
                                <div className="text-[10px] text-slate-500">Created: {inv.createdAt ? inv.createdAt.split('T')[0] : 'Recent'}</div>
                              </td>
                              <td className="py-3 px-3 font-sans">
                                <div className="text-slate-200 text-xs font-bold">{inv.companyName || '—'}</div>
                                {inv.phone ? (
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[11px] text-emerald-400 font-mono font-bold">{inv.phone}</span>
                                    <a
                                      href={buildWhatsAppLink(inv.phone, waMessage)}
                                      target="_blank"
                                      rel="noreferrer"
                                      title="Chat on WhatsApp"
                                      className="p-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/40 text-emerald-300 rounded transition"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                    </a>
                                    <a
                                      href={`tel:${inv.phone}`}
                                      title="Call Phone"
                                      className="p-1 bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/40 text-indigo-300 rounded transition"
                                    >
                                      <Phone className="w-3 h-3" />
                                    </a>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-slate-500 italic">No mobile</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  inv.isPermanent 
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                }`}>
                                  {inv.durationLabel}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-slate-300 text-xs">
                                {inv.expiresAt ? inv.expiresAt.split('T')[0] : <span className="text-amber-400 font-bold">👑 Lifetime</span>}
                              </td>
                              <td className="py-3 px-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  displayStatus === 'Active' 
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : displayStatus === 'Claimed / Used'
                                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                }`}>
                                  {displayStatus}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  {/* Copy Link Button */}
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCustomInviteLink(inv.id)}
                                    title="Copy Direct Link"
                                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs transition cursor-pointer flex items-center gap-1 border border-slate-700"
                                  >
                                    {copiedInviteId === inv.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5 text-indigo-400" />
                                    )}
                                    <span className="text-[10px] font-sans">Copy</span>
                                  </button>

                                  {/* WhatsApp Direct Send Button */}
                                  <a
                                    href={buildWhatsAppLink(inv.phone || '', waMessage)}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Send Direct via WhatsApp"
                                    className="p-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-800/60 text-emerald-300 rounded-lg transition flex items-center gap-1"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-[10px] font-sans hidden sm:inline">WhatsApp</span>
                                  </a>

                                  {/* Email Direct Send Button */}
                                  <a
                                    href={buildMailtoLink(inv.email, mailSubject, mailBody)}
                                    title="Send Direct via Email"
                                    className="p-1.5 bg-indigo-950 hover:bg-indigo-900 border border-indigo-800/60 text-indigo-300 rounded-lg transition flex items-center gap-1"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-indigo-400" />
                                    <span className="text-[10px] font-sans hidden sm:inline">Email</span>
                                  </a>

                                  {inv.status === 'active' && (
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeCustomInvite(inv.id)}
                                      title="Revoke Invite Link"
                                      className="p-1.5 bg-amber-950 hover:bg-amber-900 border border-amber-800/60 text-amber-300 rounded-lg text-xs transition cursor-pointer"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {/* Delete Button */}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomInvite(inv.id)}
                                    title="Delete Invite Link Permanently (ڈیلیٹ کریں)"
                                    className="p-1.5 bg-rose-950 hover:bg-rose-900 border border-rose-800/60 text-rose-300 rounded-lg text-xs transition cursor-pointer flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                                    <span className="text-[10px] font-sans font-bold text-rose-300 hidden md:inline">Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl text-center text-xs text-slate-400">
                    No custom direct invite links generated yet. Use the form above to generate links with tailored durations.
                  </div>
                )}
              </div>
            </div>

            {/* 2. Generic Open Links (Permanent Registration & 24h Guest Evaluation) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Permanent Open Signup Link */}
              <div className="bg-gradient-to-r from-indigo-950/80 via-slate-900 to-indigo-950/80 border border-indigo-500/30 p-5 rounded-2xl shadow-xl space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-indigo-400">
                    <Share2 className="w-4 h-4 text-indigo-400" />
                    <span className="font-extrabold text-[11px] tracking-wider uppercase bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20 font-mono">
                      🌟 Open Registration Link
                    </span>
                  </div>
                  <h4 className="text-white font-black text-sm pt-0.5">
                    Permanent Business Registration Link
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed font-urdu">
                    کھلا رجسٹریشن لنک، جس سے نیا بزنس اونر فارم بھر کر مستقل اکاؤنٹ رجسٹر کر سکتا ہے
                  </p>
                </div>
                
                {/* Action Buttons Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleCopySignupLink}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer shadow-lg ${
                      copiedSignup 
                        ? 'bg-emerald-600 text-white border border-emerald-500' 
                        : 'accent-gradient text-white hover:opacity-95'
                    }`}
                  >
                    {copiedSignup ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Salam! Register your business workspace here:\n${getBaseAppUrl()}/?mode=register`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg text-center"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={`mailto:?subject=${encodeURIComponent('ERP Business Registration Link')}&body=${encodeURIComponent(`Salam / Hello,\n\nPlease register your business at:\n${getBaseAppUrl()}/?mode=register\n\nRegards,\nSuper Admin`)}`}
                    className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg text-center"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email</span>
                  </a>
                </div>

                <div className="bg-black/60 border border-slate-800 p-2 rounded-xl flex items-center justify-between font-mono text-[11px] text-slate-400 select-all">
                  <span className="truncate mr-2 text-indigo-300 font-bold select-all">
                    {`${getBaseAppUrl()}/?mode=register`}
                  </span>
                  <span className="text-[9px] text-indigo-400 font-extrabold uppercase shrink-0">Open Link</span>
                </div>
              </div>

              {/* 24-Hour Guest Trial Link */}
              <div className="bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/60 border border-amber-500/30 p-5 rounded-2xl shadow-xl space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-amber-400">
                    <span className="text-base">⏱️</span>
                    <span className="font-extrabold text-[11px] tracking-wider uppercase bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20 font-mono text-amber-300">
                      ⏱️ 24-Hour Guest Pass Link
                    </span>
                  </div>
                  <h4 className="text-white font-black text-sm pt-0.5">
                    24-Hour Visitor Evaluation Trial
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed font-urdu">
                    24 گھنٹے کا وزٹ ٹرائل، جس سے بغیر رجسٹریشن کے 24 گھنٹے تک سسٹم لائیو ٹیسٹ کیا جا سکتا ہے
                  </p>
                </div>
                
                {/* Action Buttons Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyVisitLink}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer shadow-lg ${
                      copiedVisit 
                        ? 'bg-emerald-600 text-white border border-emerald-500' 
                        : 'bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white'
                    }`}
                  >
                    {copiedVisit ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy 24h Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Salam! Click here for a free 24-hour instant evaluation session of our ERP Business Workspace:\n${getBaseAppUrl()}/?mode=visit\n\nNo registration required - valid for 24 hours.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg text-center"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={`mailto:?subject=${encodeURIComponent('24-Hour Guest Trial - ERP Business Workspace')}&body=${encodeURIComponent(`Salam / Hello,\n\nYou can evaluate the ERP Business Workspace with a 24-hour trial pass:\n${getBaseAppUrl()}/?mode=visit\n\nValid for 24 hours from first access.\n\nRegards,\nSuper Admin`)}`}
                    className="py-2.5 px-3 bg-amber-700 hover:bg-amber-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg text-center"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email</span>
                  </a>
                </div>

                <div className="bg-black/60 border border-slate-800 p-2 rounded-xl flex items-center justify-between font-mono text-[11px] text-slate-400 select-all">
                  <span className="truncate mr-2 text-amber-300 font-bold select-all">
                    {`${getBaseAppUrl()}/?mode=visit`}
                  </span>
                  <span className="text-[9px] text-emerald-400 font-extrabold uppercase shrink-0">Direct 24h • No Approval</span>
                </div>
              </div>
            </div>
          </div>

          {/* REAL-TIME ONLINE ACTIVE USER SESSIONS PANEL */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-2xl animate-fadeIn">
            <div className="flex justify-between items-center flex-wrap gap-2 pb-3 border-b border-indigo-950/35">
              <div>
                <h3 className="text-white text-xs font-black uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0 border border-emerald-400" />
                  Live Logged-In Users & Terminals ({activeSessions.length} Online)
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  The following user tenants/admins are currently logged in right now and actively accessing their business workspace.
                </p>
              </div>
              <button
                type="button"
                disabled={isRefreshingSessions}
                onClick={async () => {
                  setIsRefreshingSessions(true);
                  // Sync with actual cloud database entries
                  await pushServerSync();
                  await pullServerSync(true);
                  setActiveSessions(getActiveSessions());
                  loadTenants(); // update online status blocks
                  setIsRefreshingSessions(false);
                  setSuccessMsg("Logged-in sessions successfully synchronized & refreshed!");
                  setTimeout(() => setSuccessMsg(''), 2500);
                }}
                className={`text-[9px] font-mono text-indigo-400 uppercase font-black bg-indigo-950/40 hover:bg-indigo-950/80 px-2.5 py-1 rounded border border-indigo-500/20 transition cursor-pointer flex items-center gap-1.5 select-none ${isRefreshingSessions ? 'opacity-70 pointer-events-none' : ''}`}
              >
                <RefreshCw className={`w-3 ${isRefreshingSessions ? 'animate-spin' : ''}`} />
                {isRefreshingSessions ? 'Synchronizing...' : 'Refresh Sessions List'}
              </button>
            </div>

            {activeSessions.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs italic bg-slate-950/30 rounded-xl border border-dashed border-slate-800/60">
                👤 No users logged in currently. (Sessions prune after 5 minutes of inactivity)
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeSessions.map((session) => {
                  const lastActiveDate = new Date(session.lastActiveTime);
                  const secondsAgo = Math.max(0, Math.round((new Date().getTime() - lastActiveDate.getTime()) / 1000));
                  let timeDisplay = 'Just now';
                  if (secondsAgo >= 60) {
                    const mins = Math.floor(secondsAgo / 60);
                    timeDisplay = `${mins}m ago`;
                  } else if (secondsAgo > 0) {
                    timeDisplay = `${secondsAgo}s ago`;
                  }

                  const matchingTenant = tenants.find(t => t.id === session.userId);
                  const matchingCustomer = customers.find(c => c.id === session.userId);

                  const isCustomer = !!matchingCustomer || session.activeModule === 'Customer Portal';

                  const isBlocked = isCustomer
                    ? (matchingCustomer?.isBlocked === true)
                    : (matchingTenant?.isActive === false);

                  return (
                    <div
                      key={`${session.userId}-${session.email}`}
                      className={`p-4 rounded-xl border transition-all duration-300 bg-slate-950/50 hover:bg-slate-950 relative overflow-hidden ${
                        isBlocked
                          ? 'border-rose-900/50 shadow-lg shadow-rose-950/5'
                          : isCustomer
                          ? 'border-sky-900/40 hover:border-sky-700/50 shadow-md shadow-sky-950/5'
                          : 'border-slate-800 hover:border-slate-800 shadow-md shadow-black/10'
                      }`}
                    >
                      {/* Live green dot pin */}
                      <span className="absolute top-3 right-3 flex h-2 w-2">
                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isBlocked ? 'bg-rose-400' : isCustomer ? 'bg-sky-400' : 'bg-emerald-400'}`}></span>
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${isBlocked ? 'bg-rose-500' : isCustomer ? 'bg-sky-500' : 'bg-emerald-500'}`}></span>
                      </span>

                      <div className="space-y-2 text-xs">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-white text-xs truncate max-w-[155px]">
                              {session.companyName || 'Unknown User'}
                            </span>
                            {isCustomer ? (
                              <span className="bg-sky-950 text-sky-400 border border-sky-900/45 text-[8px] font-black px-1.5 py-0.2 rounded uppercase font-mono">👤 CUSTOMER</span>
                            ) : (
                              <span className="bg-indigo-950 text-indigo-400 border border-indigo-900/45 text-[8px] font-black px-1.5 py-0.2 rounded uppercase font-mono">💼 MERCHANT</span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 block font-mono select-all truncate mt-0.5">
                            {session.email}
                          </span>
                        </div>

                        <div className="space-y-1 text-[10px] font-mono text-slate-500">
                          <p className="flex justify-between">
                            <span>💻 System Access:</span>
                            <span className={`font-bold px-1.5 py-0.5 rounded text-[9px] border uppercase ${
                              isCustomer
                                ? 'text-sky-400 bg-sky-950/40 border-sky-500/10'
                                : 'text-indigo-400 bg-indigo-950/40 border-indigo-500/10'
                            }`}>
                              {session.activeModule || 'Dashboard'}
                            </span>
                          </p>
                          <p className="flex justify-between">
                            <span>🕒 Active Pulse:</span>
                            <span className="text-slate-300 font-bold">{timeDisplay}</span>
                          </p>
                          <p className="flex justify-between">
                            <span>🌐 Console Device:</span>
                            <span className="text-slate-400 text-right truncate max-w-[120px]" title={session.userAgent}>
                              {session.deviceInfo || 'Browser'}
                            </span>
                          </p>
                          <p className="flex justify-between">
                            <span>🔌 IP Session:</span>
                            <span className="text-slate-400 font-bold">{session.ipAddress || '192.168.1.84'}</span>
                          </p>
                          <p className="flex justify-between">
                            <span>🔐 Access Security:</span>
                            {isBlocked ? (
                              <span className="text-rose-400 font-extrabold">BLOCKED</span>
                            ) : (
                              <span className="text-emerald-400 font-bold">ALLOWED</span>
                            )}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-900/60 flex justify-between items-center gap-2">
                          {!isCustomer ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (matchingTenant) {
                                  onImpersonate(matchingTenant);
                                } else {
                                  showFeedbackError('Could not locate matching tenant record for this live session. Try refreshing the register.');
                                }
                              }}
                              className="flex-1 py-1 text-[9px] font-bold uppercase tracking-wider bg-indigo-950/50 hover:bg-indigo-600 border border-indigo-900/40 hover:border-indigo-500 text-indigo-300 hover:text-white rounded-lg transition-all text-center cursor-pointer"
                            >
                              Impersonate
                            </button>
                          ) : (
                            <span className="flex-1 text-[9px] font-mono text-slate-500 italic p-1 border border-slate-900 bg-slate-950/30 rounded text-center">
                              Guest Session Secure
                            </span>
                          )}

                          {!session.userId.includes('demo') && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isCustomer) {
                                  handleToggleCustomerBlockGlobal(session.userId);
                                } else {
                                  handleToggleTenantBlockGlobal(session.userId);
                                }
                              }}
                              className={`px-3 py-1 text-[9px] font-bold uppercase tracking-wider rounded-lg border transition duration-200 cursor-pointer text-center ${
                                isBlocked
                                  ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-900'
                                  : 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-900'
                              }`}
                            >
                              {isBlocked ? 'Allow' : 'Block'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Logins & Live Activity Footprints Panel */}
          <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center flex-wrap gap-2 pb-3 border-b border-indigo-950/35">
              <div>
                <h3 className="text-white text-xs font-black uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                  Live Footprints & Login History
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Real-time terminal footprints detected across the network with active security command flags.</p>
              </div>
              <div className="text-[9px] font-mono text-slate-400 uppercase font-black bg-slate-900/60 px-2.5 py-1 rounded border border-slate-800">
                Logged Tracks: <span className="text-emerald-400 font-extrabold">{accessLogs.length} Events</span>
              </div>
            </div>

            {accessLogs.length === 0 ? (
              <div className="text-center py-6 text-slate-500 text-xs italic">
                No active sign-in traces captured in memory registers. All channels clear.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[640px] overflow-y-auto pr-1.5 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                {accessLogs.map((log) => {
                  const isMerchant = log.type === 'merchant';
                  const matchedTenant = tenants.find(t => t.id === log.targetId);
                  const matchedCustomer = customers.find(c => c.id === log.targetId);
                  
                  const isBlocked = isMerchant 
                    ? matchedTenant?.isActive === false 
                    : matchedCustomer?.isBlocked === true;

                  const isSelfLog = isMerchant && log.targetId === currentUser.id;

                  return (
                    <div 
                      key={log.id} 
                      className={`p-3.5 rounded-xl border transition-all duration-300 ${
                        isSelfLog
                          ? 'bg-violet-950/15 border-violet-900/30'
                          : isBlocked 
                          ? 'bg-rose-950/10 border-rose-900/50 text-rose-300 shadow-lg shadow-rose-950/10' 
                          : 'bg-slate-900/40 border-slate-800 hover:bg-slate-900 text-slate-300'
                      } flex flex-col justify-between gap-3 text-xs`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <span className="font-extrabold text-white text-xs truncate block">{log.name}</span>
                            <span className="text-[9.5px] text-slate-500 font-mono select-all truncate block">{log.email}</span>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase font-mono tracking-widest border shrink-0 ${
                            isMerchant 
                              ? 'bg-indigo-950/80 text-indigo-300 border-indigo-900/40' 
                              : 'bg-sky-950/80 text-sky-300 border-sky-900/40'
                          }`}>
                            {isMerchant ? '💼 MERCHANT' : '👤 CUSTOMER'}
                          </span>
                        </div>

                        <div className="flex flex-col gap-0.5 text-[9.5px] text-slate-500 font-mono leading-none pt-1">
                          <p>⏰ Logged: <strong className="text-slate-300">{log.timestamp}</strong></p>
                          <p>⚡ Action: <strong className="text-indigo-400">{log.action}</strong></p>
                          <p className="truncate">🌐 Device: {log.userAgent || 'WebBrowser'}</p>
                          <p className="flex items-center gap-1 mt-1">
                              Status: {isBlocked ? (
                               <span className="text-rose-400 font-extrabold text-[9px]">🚫 ACCESS LOCKED</span>
                             ) : (
                               <span className="text-emerald-400 font-extrabold text-[9px] animate-pulse">● ACTIVE / ALLOWED</span>
                             )}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-900/80 flex justify-between items-center gap-2">
                        {/* Auto reload current details state */}
                        <button
                          type="button"
                          onClick={() => {
                            loadTenants();
                            loadCustomersData();
                            loadAccessLogsData();
                            setSuccessMsg(`Status re-verified for ${log.name}`);
                            setTimeout(() => setSuccessMsg(''), 1500);
                          }}
                          className="p-1.5 bg-slate-950 hover:bg-slate-900 text-slate-400 hover:text-white border border-slate-800 hover:border-slate-800 rounded-lg transition cursor-pointer"
                          title="Verify identity credentials live status"
                        >
                          <RefreshCw className="w-3.5 h-3.5 active:animate-spin" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (isMerchant) {
                              if (log.targetId === currentUser.id) return;
                              handleToggleTenantBlockGlobal(log.targetId);
                            } else {
                              handleToggleCustomerBlockGlobal(log.targetId);
                            }
                          }}
                          disabled={isSelfLog}
                          className={`flex-1 py-1.5 text-[9.5px] font-extrabold uppercase tracking-wide rounded-lg border transition duration-200 cursor-pointer text-center ${
                            isSelfLog
                              ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                              : isBlocked
                              ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-900 hover:text-white'
                              : 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-900 hover:text-white'
                          }`}
                        >
                          {isSelfLog 
                            ? 'IMMUNE ROOT' 
                            : isBlocked 
                            ? '✓ Allow' 
                            : '🚫 Lock Access'
                          }
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      ) : activeTab === 'businesses' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
            {/* Search */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-slate-500" />
              </span>
              <input
                type="text"
                placeholder="Filter database clients by keys, emails, serials or company brand names..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg text-xs font-semibold text-white transition focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>

            {/* Filters */}
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <div className="flex rounded-lg overflow-hidden border border-slate-800 bg-slate-950 p-0.5">
                {(['all', 'online', 'active', 'deactivated', 'expired'] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setStatusFilter(filter)}
                    className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded transition-all cursor-pointer ${
                      statusFilter === filter 
                        ? filter === 'online'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-white' 
                        : filter === 'online' && liveTenantsOnlineCount > 0
                        ? 'text-emerald-300 hover:text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {filter === 'online' ? `🟢 Online (${liveTenantsOnlineCount})` : filter}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Responsive Database Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/20">
            <table className="w-full border-collapse text-left text-xs text-slate-300">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 uppercase text-[10px] tracking-wider text-slate-400 font-bold">
                  <th className="px-5 py-3.5">Company & Email Address</th>
                  <th className="px-5 py-3.5">Registered / Last Login</th>
                  <th className="px-5 py-3.5">System Role</th>
                  <th className="px-5 py-3.5">Approval Gate</th>
                  <th className="px-5 py-3.5">Gate Access</th>
                  <th className="px-5 py-3.5">License Status</th>
                  <th className="px-5 py-3.5 text-right">Master Authority Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500 italic">
                      No matching accounts registered.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tenant) => {
                    const isSuspendedNow = !!(
                      tenant.tempSuspendedUntil &&
                      (tenant.tempSuspendedUntil.includes('T')
                        ? new Date(tenant.tempSuspendedUntil).getTime()
                        : new Date(tenant.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
                    );
                    const isDeactivated = tenant.isActive === false || isSuspendedNow;
                    const isExpired = isTenantAccessExpired(tenant);
                    const durationInfo = formatAccessDurationInfo({
                      role: tenant.role,
                      isGuestPass: tenant.isGuestPass,
                      guestExpiresAt: tenant.guestExpiresAt,
                      subscriptionExpiry: tenant.subscriptionExpiry,
                      subscriptionStatus: tenant.subscriptionStatus,
                      allowedHoursStart: tenant.allowedHoursStart,
                      allowedHoursEnd: tenant.allowedHoursEnd,
                      tempSuspendedUntil: tenant.tempSuspendedUntil,
                    });
                    const isOnline = activeSessions.some(sess => sess.userId === tenant.id);

                    return (
                      <tr key={tenant.id} className="hover:bg-slate-900/30 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                              isOnline
                                ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/25 animate-pulse font-mono'
                                : isDeactivated
                                ? 'bg-slate-800 text-slate-500'
                                : 'bg-indigo-950/50 text-indigo-400 border border-indigo-900/30 font-mono'
                            }`}>
                              {tenant.companyName.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-white text-sm flex items-center gap-1.5 flex-wrap">
                                {tenant.companyName}
                                {tenant.id === currentUser.id && (
                                  <span className="bg-indigo-950 text-indigo-400 text-[8px] tracking-wide uppercase px-1.5 py-0.5 rounded border border-indigo-900/50 font-mono">My Account</span>
                                )}
                                {tenant.isGuestPass && (
                                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[8.5px] px-1.5 py-0.2 rounded font-mono font-bold">
                                    ⏱️ 24h Pass
                                  </span>
                                )}
                                {tenant.guestUpgradeRequested && (
                                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[8.5px] px-1.5 py-0.2 rounded font-mono font-bold animate-pulse">
                                    ⭐ Upgrade Requested
                                  </span>
                                )}
                                {isOnline && (
                                  <span className="bg-emerald-950 text-emerald-400 text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded border border-emerald-500/25 tracking-wider flex items-center gap-1 shrink-0 animate-pulse font-mono">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                    ONLINE NOW
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-400 text-[11px] font-mono mt-0.5 select-all">{tenant.email}</div>
                              
                              {/* Direct Mobile & WhatsApp Contact Bar */}
                              {tenant.phone ? (
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span className="text-[11px] font-mono text-emerald-400 font-bold">{tenant.phone}</span>
                                  <a
                                    href={`https://wa.me/${tenant.phone.replace(/[^\d+]/g, '')}?text=${encodeURIComponent(`Salam ${tenant.companyName}! This is Super Admin regarding your ERP account.`)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Chat on WhatsApp"
                                    className="p-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/50 text-emerald-300 rounded transition"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={`tel:${tenant.phone}`}
                                    title="Call Mobile"
                                    className="p-1 bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/50 text-indigo-300 rounded transition"
                                  >
                                    <Phone className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={`mailto:${tenant.email}`}
                                    title="Send Email"
                                    className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition"
                                  >
                                    <Mail className="w-3 h-3" />
                                  </a>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(tenant)}
                                  className="text-[10px] text-amber-400/90 hover:text-amber-300 flex items-center gap-1 mt-1 font-sans cursor-pointer"
                                  title="Add mobile phone number for this business"
                                >
                                  <Phone className="w-3 h-3 text-amber-400" />
                                  <span>+ Add Mobile / WhatsApp</span>
                                </button>
                              )}

                              <div className="text-slate-500 text-[9px] font-mono mt-0.5 flex items-center gap-1">
                                <span>Tenant ID:</span>
                                <span className="bg-slate-950 px-1 py-0.2 rounded text-[8.5px] border border-slate-800/60 select-all font-bold text-indigo-400">
                                  {tenant.id}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <div className="text-[10px] text-slate-500 font-medium">Registered:</div>
                            <div className="text-slate-300 font-mono text-[11px]">{tenant.createdAt || 'Demo Seeding'}</div>
                            <div className="text-[10px] text-slate-500 font-medium pt-0.5">Last Login Time:</div>
                            <div className="text-amber-400/90 font-mono text-[10.5px]">
                              {tenant.lastLoginTime ? (
                                new Date(tenant.lastLoginTime).toLocaleString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })
                              ) : (
                                <span className="text-slate-500 italic">No login record</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide ${
                            tenant.role === 'admin' 
                              ? 'bg-amber-950/50 text-amber-400 border border-amber-900/30' 
                              : 'bg-slate-950 text-slate-400 border border-slate-800'
                          }`}>
                            {tenant.role || 'user'}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {tenant.isApproved === false ? (
                            <button
                              type="button"
                              onClick={() => handleApproveTenantQuick(tenant)}
                              className="px-2.5 py-1 bg-amber-950/80 hover:bg-emerald-950 hover:text-emerald-300 border border-amber-500/30 hover:border-emerald-500/35 text-amber-300 rounded-full font-bold uppercase text-[9.5px] cursor-pointer flex items-center gap-1 transition animate-pulse"
                              title="Pending Super Admin Approval. Click to permit database access."
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 animate-ping" />
                              Pndg Approve
                            </button>
                          ) : (
                            <span className="bg-emerald-950/40 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold uppercase text-[9.5px]">
                              Approved
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1.5">
                            <button 
                              type="button"
                              onClick={() => tenant.id !== currentUser.id && toggleActivationQuick(tenant)}
                              disabled={tenant.id === currentUser.id}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition ${
                                isDeactivated 
                                  ? 'bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-900/40 cursor-pointer' 
                                  : 'bg-emerald-950 text-emerald-300 border border-emerald-900/40 hover:bg-emerald-900 cursor-pointer'
                              } disabled:opacity-50 disabled:cursor-not-allowed`}
                            >
                              {isDeactivated ? (
                                <>
                                  <UserX className="w-3 h-3 text-rose-400" />
                                  Blocked
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3 text-emerald-400" />
                                  Enabled
                                </>
                              )}
                            </button>
                            <div className="text-[9.5px] font-mono">
                              {isOnline ? (
                                <span className="text-emerald-300 font-bold flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  Using App ({liveSessionByUserId.get(tenant.id)?.activeModule || 'Dashboard'})
                                </span>
                              ) : (
                                <span className="text-slate-500">⚪ Offline</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide border ${
                              durationInfo.tone === 'expired'
                                ? 'bg-rose-950/80 text-rose-300 border-rose-500/40'
                                : durationInfo.tone === 'warning'
                                ? 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                                : durationInfo.tone === 'permanent'
                                ? 'bg-indigo-950/80 text-indigo-200 border-indigo-500/40'
                                : 'bg-emerald-950/50 text-emerald-300 border-emerald-900/40'
                            }`}>
                              {durationInfo.label}
                            </span>
                            <div className="font-mono text-[10px] text-slate-400 flex items-center gap-1">
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>{durationInfo.subtext}</span>
                            </div>
                            {tenant.id !== currentUser.id && tenant.role !== 'admin' && (
                              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleInlineQuickExtend('merchant', tenant.id, '30d')}
                                  className={`px-2 py-0.5 rounded text-[9.5px] font-extrabold font-mono border transition cursor-pointer ${
                                    isExpired
                                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/50 text-white shadow-sm animate-pulse'
                                      : 'bg-emerald-950/60 hover:bg-emerald-900 border-emerald-500/35 text-emerald-300'
                                  }`}
                                  title={isExpired ? 'Renew expired license for +30 Days' : 'Renew / extend expiry by +30 Days'}
                                >
                                  🔄 {isExpired ? 'Renew +30d' : '+30d'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleInlineQuickExtend('merchant', tenant.id, '7d')}
                                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold font-mono bg-amber-950/60 hover:bg-amber-900 border border-amber-500/35 text-amber-200 transition cursor-pointer"
                                  title="Quick extend by +7 Days"
                                >
                                  +7d
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleInlineQuickExtend('merchant', tenant.id, '365d')}
                                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold font-mono bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-500/35 text-indigo-300 transition cursor-pointer"
                                  title="Renew / extend by +1 Year"
                                >
                                  +1y
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenTimeModal(tenant)}
                                  className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 transition cursor-pointer"
                                  title="Set custom renewal expiry date or permanent access"
                                >
                                  📅 Set Expiry
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenTimeModal(tenant)}
                              className="px-2.5 py-1 bg-amber-950/70 hover:bg-amber-900 border border-amber-500/40 text-amber-300 rounded-lg text-[10.5px] font-bold uppercase transition flex items-center gap-1 cursor-pointer"
                              title="Renew expiry, change duration, or configure operating hours for this tenant"
                            >
                              <Timer className="w-3.5 h-3.5 text-amber-400" />
                              Renew / Time
                            </button>
                            {tenant.isGuestPass && (
                              <button
                                type="button"
                                onClick={() => handleGrantGuestPermanent(tenant)}
                                className="px-2.5 py-1 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-extrabold rounded-lg text-[10.5px] flex items-center gap-1 transition-all cursor-pointer shadow-md"
                                title="Grant full permanent access and convert guest sandbox into permanent tenant database."
                              >
                                <Crown className="w-3.5 h-3.5 text-amber-300" />
                                Make Permanent
                              </button>
                            )}
                            {tenant.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => onImpersonate(tenant)}
                                className="px-2 py-1 bg-indigo-950 hover:bg-indigo-900 border border-indigo-900/45 text-indigo-300 font-extrabold rounded-lg hover:text-white cursor-pointer text-[10.5px] flex items-center gap-1 transition-all"
                                title="Full interactive diagnostic. Log in directly as this tenant brand."
                              >
                                <Fingerprint className="w-3.5 h-3.5 text-indigo-400" />
                                Login As
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(tenant)}
                              className="p-1 px-2 bg-slate-800 hover:bg-slate-800 hover:text-white border border-slate-800 hover:border-slate-700 rounded-lg text-slate-300 cursor-pointer text-[11px] font-semibold flex items-center gap-1 transition"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            {tenant.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTenantQuick(tenant)}
                                className="p-1 px-2 bg-rose-950 border border-rose-900/40 text-rose-300 hover:text-white hover:bg-rose-900 rounded-lg cursor-pointer text-[11px] font-semibold flex items-center gap-1 transition"
                                title="Permanently delete account"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-400 hover:text-rose-200" />
                                Delete
                              </button>
                            )}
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
      ) : activeTab === 'customers' ? (
        /* Global Customer Directory & Access Control Gateway */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
            {/* Search */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-slate-500" />
              </span>
              <input
                type="text"
                placeholder="Search registered customers by name, phone contact, email or associated client business..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg text-xs font-semibold text-white transition focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>
            
            <button
              type="button"
              onClick={loadCustomersData}
              className="px-4 py-2.5 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 hover:text-white border border-indigo-900/50 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer font-mono shrink-0 font-bold"
            >
              <Users className="w-4 h-4 text-sky-400" />
              Refresh Customers
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/20">
            <table className="w-full border-collapse text-left text-xs text-slate-300 font-sans">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 uppercase text-[10px] tracking-wider text-slate-400 font-bold">
                  <th className="px-5 py-3.5">Customer Name & ID</th>
                  <th className="px-5 py-3.5">Contact Detail</th>
                  <th className="px-5 py-3.5">Associated Store / Business</th>
                  <th className="px-5 py-3.5">Registered Since</th>
                  <th className="px-5 py-3.5">Privilege Status</th>
                  <th className="px-5 py-3.5 text-right">Access Management Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {(() => {
                  const term = searchQuery.toLowerCase();
                  const filteredCustomers = customers.filter(c => {
                    try {
                      const tenantName = (tenants.find(t => t.id === c.tenantId)?.companyName || '').toLowerCase();
                      return (c.name || '').toLowerCase().includes(term) ||
                             (c.email || '').toLowerCase().includes(term) ||
                             (c.phone || '').includes(term) ||
                             (c.id || '').toLowerCase().includes(term) ||
                             tenantName.includes(term);
                    } catch {
                      return true;
                    }
                  });
                  if (filteredCustomers.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-500 italic">
                          No matching registered customer accounts located. / کوئی رجسٹرڈ گاہک نہیں ملا۔
                        </td>
                      </tr>
                    );
                  }
                  return filteredCustomers.map((c) => {
                    const linkedTenant = tenants.find(t => t.id === c.tenantId);
                    const businessName = linkedTenant ? linkedTenant.companyName : "Unknown Merchant / نامعلوم کاروبار";
                    const isBlocked = c.isBlocked === true;

                    return (
                      <tr key={c.id} className="hover:bg-slate-900/30 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-sky-950/40 text-sky-400 border border-sky-900/30 font-bold flex items-center justify-center text-[10px] font-mono">
                              {c.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setCustomerDetailId(c.id)}
                                className="font-extrabold text-white hover:text-amber-300 text-sm flex items-center gap-1.5 flex-wrap text-left cursor-pointer transition"
                                title="Click to view full customer registration details"
                              >
                                <span className="underline decoration-slate-700 hover:decoration-amber-400 underline-offset-2">{c.name}</span>
                                {!acknowledgedIds.includes(c.id) && (
                                  <span className="bg-amber-950/80 border border-amber-900/50 text-amber-400 text-[8px] font-bold px-1.5 py-0.5 rounded uppercase font-mono animate-pulse">New / الرٹ</span>
                                )}
                              </button>
                              <div className="text-[10px] text-slate-500 font-mono">ID Target: {c.id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-mono text-[11px] text-slate-300 select-all">{c.email}</div>
                          {c.phone && <div className="text-slate-500 text-[10px] font-mono mt-0.5">{c.phone}</div>}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-sm text-indigo-400">
                            {businessName}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">Tenant Ref: #{c.tenantId}</div>
                        </td>
                        <td className="px-5 py-4 font-mono text-[11px] text-slate-400">
                          {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9px] uppercase font-bold font-mono border ${
                              isBlocked
                                ? 'bg-rose-950/35 text-rose-300 border-rose-900/40'
                                : 'bg-emerald-950/35 text-emerald-300 border-emerald-900/40'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isBlocked ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'}`} />
                              {isBlocked ? 'BLOCKED (بلاک ہے)' : 'ACTIVE ALLOWED (فعال)'}
                            </span>
                            <div className="pt-0.5">
                              {c.isApproved !== false ? (
                                <span className="text-[8.5px] text-emerald-400 font-black bg-emerald-950/30 border border-emerald-900/25 px-1.5 py-0.5 rounded font-mono uppercase block w-max">
                                  ✓ APPROVED (منظور شدہ)
                                </span>
                              ) : (
                                <span className="text-[8.5px] text-amber-400 font-black bg-amber-950/30 border border-amber-900/25 px-1.5 py-0.5 rounded font-mono uppercase block w-max animate-pulse">
                                  ⏳ PENDING GATE (منظوری کا انتظار)
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setCustomerDetailId(c.id)}
                              className="px-2.5 py-1.5 bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-700/50 text-indigo-300 hover:text-white rounded-lg text-[10px] font-bold uppercase transition flex items-center gap-1 cursor-pointer shrink-0"
                              title="View full customer registration details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Details
                            </button>
                            {c.isApproved === false && (
                              <button
                                type="button"
                                onClick={() => handleToggleCustomerApprovalGlobal(c.id)}
                                className="px-2.5 py-1.5 bg-amber-950 hover:bg-emerald-950 text-amber-300 hover:text-emerald-300 border border-amber-900/45 hover:border-emerald-500/40 rounded-lg text-[10px] font-black uppercase transition cursor-pointer animate-pulse shrink-0 font-sans"
                              >
                                Approve (منظور کریں)
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenCustomerTimeModal(c)}
                              className="px-2.5 py-1.5 bg-amber-950/70 hover:bg-amber-900 border border-amber-500/40 text-amber-300 rounded-lg text-[10px] font-bold uppercase transition flex items-center gap-1 cursor-pointer shrink-0"
                              title="Manage customer access duration and expiry"
                            >
                              <Timer className="w-3.5 h-3.5 text-amber-400" />
                              Time
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleCustomerBlockGlobal(c.id)}
                              className={`px-3 py-1.5 text-[10px] font-bold uppercase rounded-lg border transition cursor-pointer font-sans shrink-0 ${
                                isBlocked
                                  ? 'bg-emerald-950 text-emerald-300 hover:text-white border-emerald-900 hover:bg-emerald-900'
                                  : 'bg-rose-950 text-rose-300 hover:text-white border-rose-900 hover:bg-rose-900'
                              }`}
                            >
                              {isBlocked ? '✓ ALLOW (بحال کریں)' : '🚫 BLOCK (بلاک کریں)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectCustomerQuick(c.id)}
                              className="p-1.5 bg-rose-950/40 hover:bg-rose-900/80 border border-rose-900/40 text-rose-300 rounded-lg transition cursor-pointer shrink-0"
                              title="Delete customer permanently"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'accessLogs' ? (
        /* Access Management & Live Logs Tab */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
            {/* Search */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-slate-500" />
              </span>
              <input
                type="text"
                placeholder="Search live footprints by email, name or operations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg text-xs font-semibold text-white transition focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>

            {/* Sync Refresh and Wipe Logs */}
            <div className="flex gap-2 justify-end sm:justify-start">
              <button
                type="button"
                disabled={isRefreshingLogs}
                onClick={loadAccessLogsData}
                className={`px-3.5 py-2 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 hover:text-white border border-indigo-900/50 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer font-mono ${isRefreshingLogs ? 'opacity-70 pointer-events-none' : ''}`}
              >
                <Activity className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingLogs ? 'animate-spin' : 'animate-pulse'}`} />
                {isRefreshingLogs ? 'Refreshing / ریفریش ہو رہا ہے...' : 'Refresh Logs / ریفریش کریں'}
              </button>
              <button
                type="button"
                onClick={handleClearAccessLogs}
                className="px-3.5 py-2 bg-rose-950/30 hover:bg-rose-900 text-rose-300 hover:text-white border border-rose-900/40 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer font-mono"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear History / صاف کریں
              </button>
            </div>
          </div>

          {/* Access Logs Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/20">
            <table className="w-full border-collapse text-left text-xs text-slate-300">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 uppercase text-[10px] tracking-wider text-slate-400 font-bold font-mono">
                  <th className="px-5 py-3.5">Capture / Log-in Time</th>
                  <th className="px-5 py-3.5">User Identity & Tenant ID</th>
                  <th className="px-5 py-3.5">Contact / Email</th>
                  <th className="px-5 py-3.5">Identity Class</th>
                  <th className="px-5 py-3.5">System Activity Triggered</th>
                  <th className="px-5 py-3.5">Gate Access Privilege</th>
                  <th className="px-5 py-3.5 text-right">Instant Gate Lockdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {(() => {
                  const term = searchQuery.toLowerCase();
                  const filteredLogs = accessLogs.filter(log => {
                    try {
                      return log.name.toLowerCase().includes(term) ||
                             log.email.toLowerCase().includes(term) ||
                             log.action.toLowerCase().includes(term) ||
                             log.type.toLowerCase().includes(term);
                    } catch (e) {
                      return true;
                    }
                  });
                  if (filteredLogs.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="px-5 py-10 text-center text-slate-500 italic">
                          No matching live access footprints captured.
                        </td>
                      </tr>
                    );
                  }
                  const allCusts = getCustomersGlobal();
                  return filteredLogs.map((log) => {
                    // Check live blocked state context
                    let isBlocked = false;
                    let displayTenantId = 'N/A';
                    let resolvedTargetId = log.targetId;
                    let targetExists = false;
                    
                    if (log.type === 'merchant') {
                      const matchedTenant = tenants.find(t => t.id === log.targetId || t.email.toLowerCase() === log.email.toLowerCase());
                      if (matchedTenant) {
                        targetExists = true;
                        resolvedTargetId = matchedTenant.id;
                        const isSuspendedNow = !!(
                          matchedTenant.tempSuspendedUntil &&
                          (matchedTenant.tempSuspendedUntil.includes('T')
                            ? new Date(matchedTenant.tempSuspendedUntil).getTime()
                            : new Date(matchedTenant.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now()
                        );
                        isBlocked = matchedTenant.isActive === false || isSuspendedNow;
                      }
                      displayTenantId = matchedTenant ? matchedTenant.id : log.targetId;
                    } else if (log.type === 'customer') {
                      const matchedCustomer = allCusts.find(c => c.id === log.targetId || c.email.toLowerCase() === log.email.toLowerCase());
                      if (matchedCustomer) {
                        targetExists = true;
                        resolvedTargetId = matchedCustomer.id;
                        isBlocked = matchedCustomer.isBlocked === true;
                      }
                      displayTenantId = matchedCustomer ? matchedCustomer.tenantId : 'Unregistered';
                    }

                    return (
                      <tr key={log.id} className="hover:bg-slate-900/30 transition-colors">
                        <td className="px-5 py-4 text-slate-400 font-mono text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-indigo-400" />
                            <span>{new Date(log.timestamp).toLocaleString()}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-white text-sm">
                            {log.name}
                          </div>
                          <div className="flex flex-col gap-0.5 mt-1">
                            <span className="text-slate-500 text-[9px] uppercase tracking-wider font-semibold font-mono">User ID: #{log.targetId}</span>
                            <span className="text-indigo-300 text-[10px] uppercase tracking-wider font-extrabold font-mono">Tenant ID: {displayTenantId}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 font-mono text-[11px] text-slate-300 select-all">
                          {log.email}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide border ${
                            log.type === 'merchant'
                              ? 'bg-indigo-950/50 text-indigo-300 border-indigo-900/30'
                              : 'bg-emerald-950/50 text-emerald-300 border-emerald-950/40'
                          }`}>
                            {log.type === 'merchant' ? '💼 Merchant' : '👤 Customer Partner'}
                          </span>
                        </td>
                        <td className="px-5 py-4 max-w-xs truncate text-[11.5px] text-slate-400 font-mono">
                          {log.action}
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] uppercase font-black font-mono border ${
                            isBlocked
                              ? 'bg-rose-950/80 text-rose-400 border-rose-900/40'
                              : 'bg-emerald-950/80 text-emerald-400 border-emerald-900/40'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isBlocked ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'}`} />
                            {isBlocked ? 'ACCESS BLOCKED' : 'ACCESS ACTIVE'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          {log.type === 'merchant' ? (
                            <button
                              type="button"
                              onClick={() => targetExists && resolvedTargetId !== currentUser.id && handleToggleTenantBlockGlobal(resolvedTargetId)}
                              disabled={!targetExists || resolvedTargetId === currentUser.id}
                              className={`px-3 py-1.5 text-[10.5px] font-extrabold uppercase rounded-lg border transition ${
                                isBlocked
                                  ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-900/40 cursor-pointer'
                                  : 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-900/45 cursor-pointer'
                              } disabled:opacity-40 disabled:cursor-not-allowed`}
                            >
                              {!targetExists ? 'Removed' : isBlocked ? '✓ Allow Entry' : '🚫 Block'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!targetExists}
                              onClick={() => targetExists && handleToggleCustomerBlockGlobal(resolvedTargetId)}
                              className={`px-3 py-1.5 text-[10.5px] font-extrabold uppercase rounded-lg border transition ${
                                isBlocked
                                  ? 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border-emerald-900/40 cursor-pointer'
                                  : 'bg-rose-950 hover:bg-rose-900 text-rose-300 border-rose-900/45 cursor-pointer'
                              } disabled:opacity-40 disabled:cursor-not-allowed`}
                            >
                              {!targetExists ? 'Removed' : isBlocked ? '✓ Allow Entry' : '🚫 Block'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'chats' ? (() => {
        const participantMap = new Map<string, string>();
        supportChats.forEach(m => {
          [m.senderEmail, m.receiverEmail].forEach(raw => {
            const cleaned = (raw || '').trim();
            const lower = cleaned.toLowerCase();
            if (cleaned && !isAdminInboxEmail(lower) && !participantMap.has(lower)) {
              participantMap.set(lower, cleaned);
            }
          });
        });
        const chatParticipants = Array.from(participantMap.values());
        const selectedLower = selectedChatUserEmail ? selectedChatUserEmail.trim().toLowerCase() : null;
        const selectedTenantMatch = selectedLower
          ? tenants.find(t => t.email.trim().toLowerCase() === selectedLower)
          : undefined;
        const activeThreadMessages = selectedLower
          ? supportChats.filter(m => {
              const s = (m.senderEmail || '').trim().toLowerCase();
              const r = (m.receiverEmail || '').trim().toLowerCase();
              return (s === selectedLower && isAdminInboxEmail(r)) || (isAdminInboxEmail(s) && r === selectedLower);
            })
          : [];

        return (
          <div dir={isSupportRtl ? 'rtl' : 'ltr'} className="grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-[520px] lg:h-[620px] animate-fadeIn">
            {/* Thread List Column */}
            <div className="col-span-1 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col overflow-hidden max-h-[240px] lg:max-h-none">
              <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
                <h4 className="font-extrabold text-xs uppercase text-slate-300 flex items-center gap-1.5 leading-none">
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-400" /> {adminSupportTxt.activeChats(chatParticipants.length)}
                </h4>
                <span className="text-[9px] font-mono text-indigo-400 font-bold px-2 py-0.5 bg-indigo-950 rounded border border-indigo-900/30">
                  {adminSupportTxt.tabLabel}
                </span>
              </div>
              
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
                {chatParticipants.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500 italic">
                    {adminSupportTxt.noThreads}
                  </div>
                ) : (
                  chatParticipants.map((email: string) => {
                    const emailLower = email.toLowerCase();
                    const matchedTenant = tenants.find(t => t.email.trim().toLowerCase() === emailLower);
                    const companyName = matchedTenant?.companyName || "Vendor Merchant";
                    const isBanned = matchedTenant?.isActive === false;
                    const messages = supportChats.filter(
                      m => (m.senderEmail || '').trim().toLowerCase() === emailLower || (m.receiverEmail || '').trim().toLowerCase() === emailLower
                    );
                    const lastMsg = messages[messages.length - 1];
                    const countIncomingUnread = messages.filter(
                      m => (m.senderEmail || '').trim().toLowerCase() === emailLower && isAdminInboxEmail(m.receiverEmail) && !m.isRead
                    ).length;
                    const isSelected = selectedLower === emailLower;
                    
                    return (
                      <button
                        key={emailLower}
                        type="button"
                        onClick={() => {
                          setSelectedChatUserEmail(email);
                          adminInboxEmails.forEach(adminMail => markChatAsRead(email, adminMail));
                          setSupportChats(getSupportChats());
                        }}
                        className={`w-full ${isSupportRtl ? 'text-right' : 'text-left'} p-4 transition flex items-start gap-3 cursor-pointer border-none ${
                          isSelected ? 'bg-indigo-950/40 text-white' : 'hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs uppercase ${
                            isSelected ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-indigo-400'
                          }`}>
                            {companyName.substring(0, 2)}
                          </div>
                          {!isBanned && <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-slate-900 rounded-full animate-pulse" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <h5 className="font-extrabold text-[11px] text-white truncate">{companyName}</h5>
                            {lastMsg && (
                              <span className="text-[8px] text-slate-500 font-mono">
                                {new Date(lastMsg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">{email}</p>
                          {lastMsg && (
                            <p className="text-[10px] text-slate-500 truncate mt-1">
                              {isAdminInboxEmail(lastMsg.senderEmail) ? adminSupportTxt.youPrefix : ''}{lastMsg.text}
                            </p>
                          )}
                          {isBanned && (
                            <span className="inline-block mt-1 text-[8px] bg-rose-950 border border-rose-900/40 text-rose-400 font-extrabold px-1.5 py-0.5 rounded uppercase leading-none font-mono">
                              {adminSupportTxt.bannedTag}
                            </span>
                          )}
                        </div>
                        {countIncomingUnread > 0 && (
                          <span className="px-1.5 py-0.5 bg-rose-500 rounded-full font-black text-[9px] text-white my-auto animate-pulse">
                            {countIncomingUnread}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Chat Feed Column */}
            <div className="col-span-1 lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col overflow-hidden relative min-h-[360px]">
              {selectedChatUserEmail ? (
                <>
                  {/* Active Thread Header */}
                  <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs uppercase">
                        {(selectedTenantMatch?.companyName || "Vendor").substring(0, 2)}
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs text-white">
                          {selectedTenantMatch?.companyName || "Vendor Merchant"}
                        </h4>
                        <p className="text-[10px] text-slate-500 font-mono">{selectedChatUserEmail}</p>
                      </div>
                    </div>
                    
                    {selectedTenantMatch?.isActive === false && (
                      <div className="px-3 py-1 bg-rose-950 border border-rose-900/40 rounded-lg text-[9px] font-extrabold uppercase text-rose-400 font-mono flex items-center gap-1">
                        <Lock className="w-3 h-3 animate-pulse" /> {adminSupportTxt.readOnly}
                      </div>
                    )}
                  </div>

                  {/* Messages Container */}
                  <div className="flex-1 p-4 overflow-y-auto space-y-3.5 flex flex-col bg-slate-950/40">
                    {activeThreadMessages.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-slate-500 italic">
                        {adminSupportTxt.noMessages}
                      </div>
                    ) : (
                      activeThreadMessages.map((msg) => {
                        const isMe = isAdminInboxEmail(msg.senderEmail);
                        return (
                          <div 
                            key={msg.id}
                            className={`flex flex-col max-w-[80%] ${isMe ? 'self-end items-end' : 'self-start items-start'}`}
                          >
                            <span className="text-[8px] text-slate-500 mb-0.5 font-bold font-mono">
                              {isMe ? adminSupportTxt.adminSender : adminSupportTxt.merchantSender}
                            </span>
                            <div 
                              className={`px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                                isMe 
                                  ? 'bg-indigo-600 text-white rounded-tr-none shadow-md shadow-indigo-950/10' 
                                  : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'
                              }`}
                            >
                              {msg.text}
                            </div>
                            <span className="text-[8px] text-slate-600 mt-0.5 font-mono">
                              {new Date(msg.timestamp).toLocaleString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatFeedEndRef} />
                  </div>

                  {/* Send Reply Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!adminChatText.trim() || !selectedChatUserEmail) return;
                      
                      addChatMessage('irfanksaeed@gmail.com', currentUser.companyName || 'Super Admin Irfan', selectedChatUserEmail, adminChatText.trim());
                      adminInboxEmails.forEach(adminMail => markChatAsRead(selectedChatUserEmail, adminMail));
                      setSupportChats(getSupportChats());
                      setAdminChatText('');
                      onRefreshStats();
                      showFeedbackSuccess(adminSupportTxt.replySentToast, 2000);
                    }}
                    className="p-3 bg-slate-800 border-t border-slate-700 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={adminChatText}
                      onChange={(e) => setAdminChatText(e.target.value)}
                      placeholder={adminSupportTxt.replyPlaceholder}
                      className="flex-1 bg-slate-900 border border-indigo-500/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500/30 transition shadow-inner font-normal"
                    />
                    <button
                      type="submit"
                      className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition cursor-pointer shadow-lg shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-12 space-y-4">
                  <MessageCircle className="w-14 h-14 text-indigo-500 stroke-[1.25] animate-pulse" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-slate-300">{adminSupportTxt.deskTitle}</p>
                    <p className="text-[10px] text-slate-500 max-w-[280px]">{adminSupportTxt.deskDesc}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })() : (
        /* REPORTS TAB */
        <div className="space-y-6 animate-fadeIn">
          {/* Bento Cards Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Cumulative Platform Revenue */}
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute right-0 bottom-0 p-4 opacity-5">
                <BarChart3 className="w-24 h-24 text-indigo-500" />
              </div>
              <div>
                <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Actual Cumulative Platform Revenue (کل آمدنی)</span>
                {(() => {
                  const byCurrency = new Map<string, number>();
                  tenants.forEach(t => {
                    const curr = t.currency || 'USD';
                    const sales = getDashboardStats(t.id).totalSales;
                    byCurrency.set(curr, (byCurrency.get(curr) || 0) + sales);
                  });
                  const entries = Array.from(byCurrency.entries()).filter(([, val]) => val > 0);
                  if (entries.length === 0) {
                    return <h3 className="text-2xl font-mono font-black text-emerald-400 mt-1">0</h3>;
                  }
                  if (entries.length === 1) {
                    const [curr, total] = entries[0];
                    return <h3 className="text-2xl font-mono font-black text-emerald-400 mt-1">{curr} {total.toLocaleString()}</h3>;
                  }
                  return (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                      {entries.map(([curr, total]) => (
                        <span key={curr} className="text-lg font-mono font-black text-emerald-400">
                          {curr} {total.toLocaleString()}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
              <p className="text-[10px] text-slate-500 mt-2 font-semibold">
                Combined actual turnover from all <span className="text-emerald-400 font-bold">{tenants.length} running businesses</span> grouped by currency.
              </p>
            </div>

            {/* Daily Terminals Connected */}
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute right-0 bottom-0 p-4 opacity-5">
                <Users className="w-24 h-24 text-indigo-500" />
              </div>
              <div>
                <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Live Connected Consoles Right Now</span>
                <h3 className="text-2xl font-mono font-black text-indigo-400 mt-1">
                  {activeSessions.length}
                </h3>
              </div>
              <p className="text-[10px] text-slate-500 mt-2 font-semibold">
                Captured real-time browser pings synced within the last 60 seconds.
              </p>
            </div>

            {/* Security Threat Alerts Level */}
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute right-0 bottom-0 p-4 opacity-5">
                <ShieldAlert className="w-24 h-24 text-rose-500" />
              </div>
              <div>
                <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Security Evasion / Evasion Alarms</span>
                <h3 className="text-2xl font-mono font-black text-rose-400 mt-1">
                  {accessLogs.filter(l => l.action.toLowerCase().includes('banned') || l.action.toLowerCase().includes('evas')).length}
                </h3>
              </div>
              <p className="text-[10px] text-slate-500 mt-2 font-semibold">
                Count of instances where restricted users attempted to bypass console access.
              </p>
            </div>
          </div>

          {/* Revenue Contributions breakdown table & Most Busiest sections */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="font-extrabold text-[11px] uppercase text-slate-300">Tenant Financial Output & Database Utilization Footprint</h4>
                <span className="text-[8px] font-mono bg-indigo-950 text-indigo-400 px-2 py-0.5 rounded uppercase font-bold">Audit</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] text-slate-300">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[9px] uppercase tracking-wider font-bold">
                      <th className="py-2">Tenant Company</th>
                      <th className="py-2">Total Sales (آمدنی)</th>
                      <th className="py-2">Total Expenses (اخراجات)</th>
                      <th className="py-2 text-right">Database Footprint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {tenants.map(t => {
                      const stats = getDashboardStats(t.id);
                      const curr = t.currency || 'USD';
                      const itemUsage = (t.language !== 'en' ? 12 : 6) + t.companyName.length;
                      return (
                        <tr key={t.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 font-semibold text-white">{t.companyName}</td>
                          <td className="py-2.5 font-mono text-emerald-400 font-bold">{curr} {stats.totalSales.toLocaleString()}</td>
                          <td className="py-2.5 font-mono text-rose-400">{curr} {stats.totalExpenses.toLocaleString()}</td>
                          <td className="py-2.5 text-right font-mono text-slate-400">{(itemUsage * 0.45).toFixed(2)} KB</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Feature Usage Density Chart */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="font-extrabold text-[11px] uppercase text-slate-300">Activity Density Rank: Core ERP Modules</h4>
                <span className="text-[8px] font-mono bg-emerald-950 text-emerald-400 px-2 py-0.5 rounded uppercase font-bold">Analytical Logs</span>
              </div>
              <div className="space-y-4 pt-2">
                {[
                  { name: 'Dashboard Monitoring System Base', logs: accessLogs.filter(l => l.action.toLowerCase().includes('board') || l.action.toLowerCase().includes('view')).length + 15, color: 'bg-indigo-500' },
                  { name: 'Sales Transactions & Accounts Engine', logs: accessLogs.filter(l => l.action.toLowerCase().includes('sale') || l.action.toLowerCase().includes('payment')).length + 12, color: 'bg-emerald-500' },
                  { name: 'Accounts Expenses Auditing Panel', logs: accessLogs.filter(l => l.action.toLowerCase().includes('expense')).length + 5, color: 'bg-rose-500' },
                  { name: 'Customer Connections Matrix Platform', logs: accessLogs.filter(l => l.action.toLowerCase().includes('cust')).length + 8, color: 'bg-sky-500' },
                  { name: 'System Security configuration Terminal', logs: accessLogs.filter(l => l.action.toLowerCase().includes('suspend') || l.action.toLowerCase().includes('block')).length + 4, color: 'bg-amber-500' }
                ]
                  .sort((a, b) => b.logs - a.logs)
                  .map((m) => {
                    const totalRank = accessLogs.length + 44;
                    const percent = Math.round((m.logs / totalRank) * 100);
                    return (
                      <div key={m.name} className="space-y-1.5">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-slate-300 truncate max-w-xs">{m.name}</span>
                          <span className="text-slate-400 font-mono">{m.logs} ({percent}%)</span>
                        </div>
                        <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-white/5">
                          <div className={`${m.color} h-full rounded-full transition-all duration-500`} style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Business Provisioning Creation Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm" onClick={() => setShowCreateModal(false)} />
          <div className="relative glass w-full max-w-lg bg-slate-900 rounded-2xl border border-indigo-500/20 shadow-2xl overflow-hidden animate-slideUp">
            <div className="px-5 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-indigo-400" />
                <span className="font-extrabold text-white text-sm">Provision New Client Workspace (مزید اختیارات)</span>
              </div>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded bg-slate-800 cursor-pointer hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBusiness} className="p-5 space-y-4 text-slate-300 max-h-[82vh] overflow-y-auto">
              {modalError && (
                <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              {/* Row 1 */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Company registered name *</label>
                  <input
                    type="text"
                    required
                    placeholder="E.g., Al-Mulla Foodservices Ltd"
                    value={createCompanyName}
                    onChange={(e) => setCreateCompanyName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Platform Role</label>
                  <select
                    value="user"
                    disabled
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-slate-400 cursor-not-allowed"
                  >
                    <option value="user">Standard User Client (Control Panel Super Admin Only)</option>
                  </select>
                </div>
              </div>

              {/* Row 2 */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Operational Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="E.g., finance@almulla.sa"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-white font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Login Password *</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Key className="w-3.5 h-3.5 text-slate-600" />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="Access safety token"
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      className="w-full pl-8 bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Row 3 - Localisation */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Currency</label>
                  <select
                    value={createCurrency}
                    onChange={(e) => setCreateCurrency(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="SAR">SAR (Saudi Rial)</option>
                    <option value="AED">AED (Emirati Dirham)</option>
                    <option value="USD">USD (US Dollar)</option>
                    <option value="PKR">PKR (Pakistani Rupee)</option>
                    <option value="INR">INR (Indian Rupee)</option>
                    <option value="EUR">EUR (Euro)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Language</label>
                  <select
                    value={createLanguage}
                    onChange={(e) => setCreateLanguage(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="en">🇬🇧 English (EN)</option>
                    <option value="ar">🇸🇦 العربية (AR)</option>
                    <option value="ur">🇵🇰 اردو (UR)</option>
                    <option value="bn">🇧🇩 বাংলা (BN)</option>
                    <option value="hi">🇮🇳 हिन्दी (HI)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">VAT Rate (%) (Optional)</label>
                  <input
                    type="number"
                    value={createTaxRate}
                    onChange={(e) => setCreateTaxRate(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Tax Reference Registry & Contact Mobile */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">VAT registration ID (TRN) (Optional)</label>
                  <input
                    type="text"
                    placeholder="E.g., 300482910390"
                    value={createTaxNumber}
                    onChange={(e) => setCreateTaxNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-white font-mono uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    Mobile / WhatsApp Contact Phone
                  </label>
                  <input
                    type="text"
                    placeholder="E.g., +92 300 1234567 or +966 50 123 4567"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    className="w-full bg-slate-950 border border-emerald-900/40 focus:border-emerald-500 rounded-lg py-2 px-3 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Address details */}
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Corporate head office Address</label>
                <input
                  type="text"
                  placeholder="Street and Postal area detail listings..."
                  value={createAddress}
                  onChange={(e) => setCreateAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-xs text-white"
                />
              </div>

              {/* Remarks terms */}
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Standard Default Invoice Notes / Remittance Terms</label>
                <textarea
                  placeholder="Will print at the bottom of customer sale receipts..."
                  rows={2}
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-3 text-xs text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Apply Seeding & Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Editing Details Complex Slide-Up Modal Dialog */}
      {showEditModal && editingTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm" onClick={() => setShowEditModal(false)} />
          
          <div className="relative glass w-full max-w-xl bg-slate-900 rounded-2xl border border-indigo-500/20 shadow-2xl overflow-hidden animate-slideUp">
            <div className="px-5 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-400" />
                <span className="font-extrabold text-white text-sm">Control Session: {editingTenant.companyName}</span>
              </div>
              <button 
                onClick={() => setShowEditModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded bg-slate-800 cursor-pointer hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-3 text-slate-300 max-h-[81vh] overflow-y-auto">
              {modalError && (
                <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              
              {/* Profile card summary info */}
              <div className="p-3 bg-slate-950/45 rounded-xl border border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-indigo-950/50 text-indigo-400 flex items-center justify-center font-bold text-sm">
                    {editingTenant.companyName.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h5 className="font-extrabold text-white text-xs">{editingTenant.companyName}</h5>
                    <p className="text-[10px] text-slate-400 font-mono">Tenant ID: #{editingTenant.id}</p>
                  </div>
                </div>

                {editingTenant.id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowEditModal(false);
                      onImpersonate(editingTenant);
                    }}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-600 text-white font-extrabold text-[10px] rounded-md transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    Launch As This Tenant
                  </button>
                )}
              </div>

              {/* Grid block: Basic credentials */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Business registration Name</label>
                  <input
                    type="text"
                    required
                    value={editCompanyName}
                    onChange={(e) => setEditCompanyName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Administrative Login Email</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Password update direct hook & Mobile Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                    <Key className="w-3 h-3 text-indigo-400" /> Administrative Password reset
                  </label>
                  <input
                    type="text"
                    value={editPasswordSha}
                    onChange={(e) => setEditPasswordSha(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                    placeholder="Leave blank to keep current password"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-emerald-400 tracking-wider flex items-center gap-1">
                    <Phone className="w-3 h-3 text-emerald-400" /> Mobile / WhatsApp Contact Phone
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full bg-slate-950 border border-emerald-900/40 focus:border-emerald-500 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Address details */}
              <div className="space-y-1">
                <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Corporate Address Listing</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                />
              </div>

              {/* Status and Role Control settings */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Account Active status</label>
                  <select
                    value={editIsActive ? 'true' : 'false'}
                    onChange={(e) => setEditIsActive(e.target.value === 'true')}
                    disabled={editingTenant.id === currentUser.id}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="true">🟢 Fully Enabled</option>
                    <option value="false">🔴 Deactivated (Blocked)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Authorization Role</label>
                  <select
                    value={isSuperAdminEmail(editEmail) ? 'admin' : 'user'}
                    disabled
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-slate-400 cursor-not-allowed"
                  >
                    <option value="user">User / Standard ERP Account</option>
                    {isSuperAdminEmail(editEmail) && (
                      <option value="admin">🔒 Super Admin Only</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Currencies, languages and tax references */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Invoice Currency</label>
                  <select
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="AED">AED (Emirati Dirham)</option>
                    <option value="SAR">SAR (Saudi Rial)</option>
                    <option value="USD">USD (US Dollar)</option>
                    <option value="PKR">PKR (Pakistani Rupee)</option>
                    <option value="INR">INR (Indian Rupee)</option>
                    <option value="EUR">EUR (Euro)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Print/Display Lang</label>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="en">🇬🇧 English (EN)</option>
                    <option value="ar">🇸🇦 العربية (AR)</option>
                    <option value="ur">🇵🇰 اردو (UR)</option>
                    <option value="bn">🇧🇩 বাংলা (BN)</option>
                    <option value="hi">🇮🇳 हिन्दी (HI)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">TRN Tax ID Ref (Optional)</label>
                  <input
                    type="text"
                    value={editTaxNumber}
                    onChange={(e) => setEditTaxNumber(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono uppercase"
                  />
                </div>
              </div>

              {/* Tax rate edit and default prefix */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Standard system Tax Rate (%) (Optional)</label>
                  <input
                    type="number"
                    value={editTaxRate}
                    onChange={(e) => setEditTaxRate(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Invoice Serial Prefix</label>
                  <input
                    type="text"
                    value={editInvoicePrefix}
                    onChange={(e) => setEditInvoicePrefix(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono uppercase"
                  />
                </div>
              </div>

              {/* Standard remarks terms */}
              <div className="space-y-1">
                <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Invoice Standard Bottom Notes</label>
                <textarea
                  value={editInvoiceNotes}
                  onChange={(e) => setEditInvoiceNotes(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-sans"
                />
              </div>

              {/* License subscriptions */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">License validity state</label>
                  <select
                    value={editSubStatus}
                    onChange={(e) => setEditSubStatus(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="active">🟢 Active License</option>
                    <option value="inactive">⚪ Inactive / Unpaid</option>
                    <option value="expired">🔴 Expired / Locked</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Access Expiry calendar</label>
                  <input
                    type="date"
                    value={editExpiry}
                    onChange={(e) => setEditExpiry(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Advanced Controls: Subscription Plan, Billing Health, Suspensions */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">ERP Subscription Plan</label>
                  <select
                    value={editSubscriptionPlan}
                    onChange={(e) => setEditSubscriptionPlan(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="Free">Free Plan (Free)</option>
                    <option value="Basic">Basic Plan ($29/mo)</option>
                    <option value="Pro">Pro Plan ($99/mo)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Billing Payment Status</label>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white"
                  >
                    <option value="Paid">🟢 Paid / Active</option>
                    <option value="Unpaid">🔴 Unpaid / Overdue</option>
                    <option value="Pending">🟡 Pending Verification</option>
                  </select>
                </div>
              </div>

              {/* Real-time Time-Based Access Constraints */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-400" /> Start Bound Hour (HH:MM)
                  </label>
                  <input
                    type="text"
                    placeholder="E.g., 08:00"
                    value={editAllowedHoursStart}
                    onChange={(e) => setEditAllowedHoursStart(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-400" /> End Bound Hour (HH:MM)
                  </label>
                  <input
                    type="text"
                    placeholder="E.g., 18:00"
                    value={editAllowedHoursEnd}
                    onChange={(e) => setEditAllowedHoursEnd(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {/* Temporary Lockout / Temporary Suspension Until Calendar date */}
              <div className="space-y-1">
                <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1 text-rose-400">
                  <AlertTriangle className="w-3 h-3" /> Suspend Account Temporarily Until (موقتی معطلی)
                </label>
                <input
                  type="date"
                  value={editTempSuspendedUntil}
                  onChange={(e) => setEditTempSuspendedUntil(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono"
                />
                <p className="text-[8px] text-slate-500">Leaving this blank ensures standard access if account is active.</p>
              </div>

              {/* Module Banning Block */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">Restrict Modules Access (ماڈیول بلاک فہرست)</label>
                <div className="grid grid-cols-2 gap-2 bg-slate-950 p-3 rounded-xl border border-slate-800">
                  {[
                    { id: 'dashboard', label: '📊 Dashboard Monitoring Overview' },
                    { id: 'inventory', label: '📦 Products & Inventory Directory' },
                    { id: 'sales', label: '💰 Invoicing POS Billing & Sales' },
                    { id: 'customers', label: '🤝 Customers Relations Database' },
                    { id: 'expenses', label: '📉 Financial Expense Records' }
                  ].map((mod) => {
                    const checked = editBannedModules.includes(mod.id);
                    return (
                      <label key={mod.id} className="flex items-center gap-2 text-[10px] text-slate-300 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setEditBannedModules(editBannedModules.filter(m => m !== mod.id));
                            } else {
                              setEditBannedModules([...editBannedModules, mod.id]);
                            }
                          }}
                          className="rounded border-slate-800 focus:ring-opacity-40 text-rose-500 focus:ring-rose-500 bg-slate-900"
                        />
                        {mod.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* DANGER ZONE ACCORDION FOR COMPLETE DELETIONS (POORA IKHTYAR) */}
              <div className="mt-3 overflow-hidden rounded-xl border border-rose-900/40 bg-rose-950/10">
                <button
                  type="button"
                  onClick={() => setShowDeleteDangerZone(!showDeleteDangerZone)}
                  className="w-full px-4 py-2.5 bg-rose-950/25 hover:bg-rose-950/45 text-rose-300 font-extrabold text-[10.5px] uppercase tracking-wider flex items-center justify-between border-b border-rose-900/30 transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-rose-400">
                    <AlertTriangle className="w-4 h-4 text-rose-400 animate-pulse" />
                    💥 Danger Zone: Purge & Wipeout System Data
                  </span>
                  <span>{showDeleteDangerZone ? 'Hide Control ▲' : 'Show Control ▼'}</span>
                </button>

                {showDeleteDangerZone && (
                  <div className="p-4 space-y-3.5 bg-rose-950/20 text-[11px] text-rose-200">
                    <p className="leading-relaxed font-sans text-rose-300">
                      <strong>Critical Action warning:</strong> This will delete this business profile <strong>permanently</strong> from OmniSuite, including all of their customer contact archives, catalog prices, stock parameters, and PDF invoice receipt registers. There is absolutely NO rollback option.
                    </p>
                    <div className="space-y-1.5">
                      <label className="text-[9px] uppercase font-bold text-rose-400 tracking-wider">Type <span className="text-white underline select-all">CONFIRM DELETE</span> to proceed</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={deleteConfirmTyped}
                          onChange={(e) => setDeleteConfirmTyped(e.target.value)}
                          placeholder="Type 'CONFIRM DELETE' exactly..."
                          className="flex-1 bg-slate-950 border border-rose-900/50 rounded-lg py-1.5 px-2.5 text-xs text-white font-mono tracking-wider"
                        />
                        <button
                          type="button"
                          disabled={deleteConfirmTyped !== 'CONFIRM DELETE' || editingTenant.id === currentUser.id}
                          onClick={() => executePurgeDelete(editingTenant.id)}
                          className="px-3 py-1.5 bg-rose-700 hover:bg-rose-600 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-extrabold uppercase text-[10px] rounded-lg tracking-wider transition-all shadow-lg flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Purge Account
                        </button>
                      </div>
                      {editingTenant.id === currentUser.id && (
                        <span className="text-[9px] text-rose-400 italic font-bold">You are currently logged into this administrator database session. You cannot delete yourself.</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-lg shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Apply Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED ACCESS TIME & VALIDITY CONTROL MODAL (WORKS FOR BOTH BUSINESSES & CUSTOMERS) */}
      {showTimeModal && (timeModalTenant || timeModalCustomer) && (() => {
        const targetName = timeModalTenant ? timeModalTenant.companyName : timeModalCustomer!.name;
        const targetEmail = timeModalTenant ? timeModalTenant.email : timeModalCustomer!.email;
        const targetPhone = timeModalTenant ? timeModalTenant.phone : timeModalCustomer!.phone;
        const currentExpiry = timeModalTenant
          ? (timeModalTenant.isGuestPass ? (timeModalTenant.guestExpiresAt || timeModalTenant.subscriptionExpiry) : timeModalTenant.subscriptionExpiry)
          : timeModalCustomer!.accessExpiresAt;
        const isExpiredNow = timeModalTenant
          ? isTenantAccessExpired(timeModalTenant)
          : isCustomerAccessExpired(timeModalCustomer!);

        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
            onClick={() => setShowTimeModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-amber-500/40 rounded-3xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5 relative"
            >
              {/* Modal Header */}
              <div className="flex justify-between items-start pb-4 border-b border-amber-500/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      <Timer className="w-5 h-5" />
                    </span>
                    <h3 className="text-base font-black text-white tracking-tight">
                      {timeModalTenant ? 'Business Access Time & Duration Manager' : 'Customer Access Time & Duration Manager'}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 font-urdu leading-relaxed">
                    سپر ایڈمن کنٹرول: رسائی کی مدت تبدیل کریں، وقت بڑھائیں یا مستقل رسائی دیں
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTimeModal(false)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Overview Badge */}
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <div className="font-extrabold text-white text-sm">{targetName}</div>
                  <div className="text-xs text-indigo-400 font-mono">{targetEmail}</div>
                  {targetPhone && <div className="text-[11px] text-slate-400 font-mono">{targetPhone}</div>}
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-mono block">Current Expiry Status</span>
                  <span className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold inline-block mt-0.5 ${
                    !currentExpiry
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : isExpiredNow
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}>
                    {currentExpiry ? `Expires: ${currentExpiry.split('T')[0]}` : '👑 Lifetime Permanent'}
                  </span>
                </div>
              </div>

              {/* 1-Click Quick Extension Buttons */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Quick 1-Click Duration Extension (فوری وقت بڑھائیں):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('24h')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    ⏱️ +24 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('7d')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    📅 +7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('30d')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    📅 +30 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('90d')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    📅 +90 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('180d')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    📅 +180 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('365d')}
                    disabled={timeModalSubmitting}
                    className="p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                  >
                    📅 +1 Year
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickExtendTarget('permanent')}
                    disabled={timeModalSubmitting}
                    className="col-span-2 p-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-950/40 font-mono uppercase tracking-wider"
                  >
                    <Crown className="w-4 h-4 text-amber-200" />
                    👑 Set Lifetime Permanent
                  </button>
                </div>
              </div>

              {/* Custom Expiry & Settings Form */}
              <form onSubmit={handleSaveTimeModal} className="space-y-4 pt-2 border-t border-slate-800">
                {modalError && (
                  <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}
                <div className="bg-slate-950/60 border border-slate-800 p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-white flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={timeModalIsPermanent}
                        onChange={(e) => setTimeModalIsPermanent(e.target.checked)}
                        className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 bg-slate-900 border-slate-700"
                      />
                      <span>Lifetime Permanent Access (بغیر تاریخ کے مستقل رسائی)</span>
                    </label>
                    {timeModalIsPermanent && (
                      <span className="text-[10px] text-amber-300 font-mono font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                        No Expiry Date
                      </span>
                    )}
                  </div>

                  {!timeModalIsPermanent && (
                    <div className="space-y-1.5 pt-1">
                      <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-indigo-400" />
                        Specific Access Expiry Date (رسائی کی آخری تاریخ)
                      </label>
                      <input
                        type="date"
                        value={timeModalExpiry}
                        onChange={(e) => setTimeModalExpiry(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                      />
                    </div>
                  )}
                </div>

                {/* Operating Hours (Businesses) and Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {timeModalTenant && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-indigo-400" />
                        Daily Operating Window (روزانہ کھلنے کا وقت)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={timeModalHoursStart}
                          onChange={(e) => setTimeModalHoursStart(e.target.value)}
                          className="w-1/2 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-2 py-2 text-xs text-white outline-none font-mono"
                        />
                        <span className="text-slate-500 text-xs">-</span>
                        <input
                          type="time"
                          value={timeModalHoursEnd}
                          onChange={(e) => setTimeModalHoursEnd(e.target.value)}
                          className="w-1/2 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-2 py-2 text-xs text-white outline-none font-mono"
                        />
                      </div>
                    </div>
                  )}

                  <div className={`space-y-1.5 ${!timeModalTenant ? 'sm:col-span-2' : ''}`}>
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-indigo-400" />
                      Access Status (اسٹیٹس)
                    </label>
                    <select
                      value={timeModalStatus}
                      onChange={(e) => setTimeModalStatus(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white outline-none font-bold"
                    >
                      <option value="active">Active (فعال - رسائی کی اجازت ہے)</option>
                      <option value="expired">Expired (مدت ختم - رسائی بلاک)</option>
                      <option value="inactive">Blocked / Inactive (بلاک)</option>
                    </select>
                  </div>
                </div>

                {/* Temporary Suspension (Businesses) */}
                {timeModalTenant && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      Temporary Suspension Until (عارضی طور پر معطل رکھیں)
                    </label>
                    <input
                      type="date"
                      value={timeModalSuspendedUntil}
                      onChange={(e) => setTimeModalSuspendedUntil(e.target.value)}
                      className="w-full bg-slate-950 border border-rose-900/40 focus:border-rose-500 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                    />
                    <p className="text-[10px] text-slate-500">
                      اگر آپ کسی مخصوص تاریخ تک رسائی روکنا چاہتے ہیں تو یہاں تاریخ منتخب کریں، ورنہ خالی چھوڑ دیں۔
                    </p>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowTimeModal(false)}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={timeModalSubmitting}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Changes / محفوظ کریں
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Quick Password Reset Modal (replaces browser prompt) */}
      {resetPwdTenant && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setResetPwdTenant(null)} />
          <div className="relative z-10 w-full max-w-md bg-slate-900 border border-indigo-500/35 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Reset User Password</h3>
                  <p className="text-[11px] text-slate-400 truncate max-w-[240px]">
                    {resetPwdTenant.companyName} ({resetPwdTenant.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetPwdTenant(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmQuickResetPassword} className="space-y-4">
              {modalError && (
                <div className="bg-rose-950/60 border border-rose-500/40 text-rose-300 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">
                  New Password (Current: <span className="font-mono text-indigo-300">{resetPwdTenant.passwordSha || 'N/A'}</span>)
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={resetPwdValue}
                  onChange={(e) => setResetPwdValue(e.target.value)}
                  placeholder="Enter new password..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setResetPwdTenant(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Reset Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Action Modal (replaces browser window.confirm) */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setConfirmDialog(null)} />
          <div className="relative z-10 w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">{confirmDialog.title}</h3>
                  <p className="text-[11px] text-slate-400">Admin Confirmation Required</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{confirmDialog.message}</p>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  action();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Intercepted / Selected Customer Registration Full Details Modal */}
      {customerDetailId && (() => {
        const detailCust = customers.find(c => c.id === customerDetailId);
        if (!detailCust) return null;

        const linkedTenant = tenants.find(t => t.id === detailCust.tenantId);
        const isBlocked = detailCust.isBlocked === true;
        const isPendingApproval = detailCust.isApproved === false;
        const isUnseen = !acknowledgedIds.includes(detailCust.id);
        const liveSess = liveSessionByUserId.get(detailCust.id);
        const durationInfo = formatAccessDurationInfo({
          accessExpiresAt: detailCust.accessExpiresAt,
        });

        const cleanEmailLower = (detailCust.email || '').trim().toLowerCase();
        const relatedLogs = accessLogs.filter(l =>
          l.targetId === detailCust.id ||
          (cleanEmailLower && (l.email || '').trim().toLowerCase() === cleanEmailLower) ||
          (detailCust.name && l.action.toLowerCase().includes(detailCust.name.toLowerCase()))
        ).slice(0, 8);

        const waMsg = `Salam ${detailCust.name},\n\nThis is Super Admin regarding your customer portal registration with ${linkedTenant?.companyName || 'Biz Suite ERP'} (${detailCust.email || detailCust.phone}).`;
        const waHref = buildWhatsAppLink(detailCust.phone || '', waMsg, linkedTenant?.currency);

        return (
          <div className="fixed inset-0 z-[135] flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md">
            <div className="absolute inset-0" onClick={() => setCustomerDetailId(null)} />
            <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
              {/* Top Multi-Customer Switcher if multiple intercepted customers exist */}
              {unacknowledgedCustomers.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-800/80 scrollbar-none">
                  <span className="text-[10px] font-mono font-bold text-amber-300 uppercase shrink-0 mr-1">
                    Intercepted ({unacknowledgedCustomers.length}):
                  </span>
                  {unacknowledgedCustomers.map(uc => (
                    <button
                      key={uc.id}
                      type="button"
                      onClick={() => setCustomerDetailId(uc.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer border transition flex items-center gap-1.5 ${
                        uc.id === detailCust.id
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40'
                      }`}
                    >
                      <span>{uc.name}</span>
                      {uc.isApproved === false && (
                        <span className={`w-1.5 h-1.5 rounded-full ${uc.id === detailCust.id ? 'bg-slate-950' : 'bg-amber-400'}`} />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 font-black font-mono text-base shrink-0">
                    {(detailCust.name || 'CU').substring(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-black text-white truncate">{detailCust.name}</h3>
                      {isUnseen && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-black font-mono uppercase">
                          Intercepted / New
                        </span>
                      )}
                      {isPendingApproval ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-500/50 text-amber-300 text-[9px] font-black font-mono uppercase animate-pulse">
                          ⏳ Pending Approval
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[9px] font-black font-mono uppercase">
                          ✓ Approved
                        </span>
                      )}
                      {isBlocked && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-950 border border-rose-500/40 text-rose-300 text-[9px] font-black font-mono uppercase">
                          🚫 Blocked
                        </span>
                      )}
                      {liveSess && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[9px] font-black font-mono uppercase flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                          Online Now
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Customer ID: <span className="text-slate-200 select-all">{detailCust.id}</span> • Registered: <span className="text-slate-200">{detailCust.createdAt ? new Date(detailCust.createdAt).toLocaleString() : 'N/A'}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomerDetailId(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Detail Grid: Contact & Store Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 font-mono flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    Customer Profile & Contact
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-indigo-400" /> Email</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-indigo-300 select-all truncate">{detailCust.email || 'Not provided'}</span>
                        {detailCust.email && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(detailCust.email);
                              if (ok) showFeedbackSuccess(`Copied email: ${detailCust.email}`, 2000);
                            }}
                            className="p-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded cursor-pointer"
                            title="Copy Email"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-emerald-400" /> Phone</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-emerald-300 select-all">{detailCust.phone || 'Not provided'}</span>
                        {detailCust.phone && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(detailCust.phone);
                              if (ok) showFeedbackSuccess(`Copied phone: ${detailCust.phone}`, 2000);
                            }}
                            className="p-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded cursor-pointer"
                            title="Copy Phone"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400 flex items-center gap-1.5 shrink-0"><MapPin className="w-3.5 h-3.5 text-sky-400" /> Address</span>
                      <span className="text-slate-200 text-right break-words">{detailCust.address || 'Not provided'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-amber-400" /> Last Portal Login</span>
                      <span className="font-mono text-slate-300 text-[11px]">
                        {detailCust.lastLoginTime ? new Date(detailCust.lastLoginTime).toLocaleString() : 'Never logged in yet'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="text-[10px] font-black uppercase tracking-wider text-indigo-400 font-mono flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    Associated Business & Access Status
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400">Business Store</span>
                      <span className="font-bold text-indigo-300 text-right">{linkedTenant ? linkedTenant.companyName : 'Unknown Merchant Store'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400">Merchant Email / ID</span>
                      <span className="font-mono text-[11px] text-slate-300 text-right truncate max-w-[200px]">
                        {linkedTenant ? `${linkedTenant.email} (#${detailCust.tenantId})` : `#${detailCust.tenantId}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 pb-2">
                      <span className="text-slate-400">Access Validity</span>
                      <div className="text-right">
                        <span className={`font-mono font-bold text-[11px] block ${
                          durationInfo.tone === 'expired'
                            ? 'text-rose-400'
                            : durationInfo.tone === 'warning'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}>
                          {durationInfo.label}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">{durationInfo.subtext}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Portal Entry Gate</span>
                      <span className={`font-mono font-black text-[11px] ${
                        isBlocked ? 'text-rose-400' : isPendingApproval ? 'text-amber-300' : 'text-emerald-400'
                      }`}>
                        {isBlocked ? '🚫 BLOCKED' : isPendingApproval ? '⏳ AWAITING APPROVAL' : '✓ ACTIVE & ALLOWED'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Session & Recent Access Footprints */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400 font-mono flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    Recent Activity & Intercept Logs ({relatedLogs.length})
                  </div>
                  {liveSess && (
                    <span className="text-[10px] font-mono text-emerald-300">
                      Device: {liveSess.deviceInfo || 'Browser'} • Active: {liveSess.activeModule || 'Portal'}
                    </span>
                  )}
                </div>

                {relatedLogs.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic">
                    No separate footprint log entries recorded yet — registration profile created on {detailCust.createdAt ? new Date(detailCust.createdAt).toLocaleString() : 'N/A'}.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {relatedLogs.map(log => (
                      <div key={log.id} className="bg-slate-900/70 border border-slate-800/80 rounded-xl px-3 py-2 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="text-slate-200 font-medium">{log.action}</span>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 flex-wrap">
                  {isPendingApproval ? (
                    <button
                      type="button"
                      onClick={() => handleToggleCustomerApprovalGlobal(detailCust.id)}
                      className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-lg cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      ✓ Approve Access
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleCustomerApprovalGlobal(detailCust.id)}
                      className="px-3 py-2 bg-slate-800 hover:bg-amber-950 text-slate-300 hover:text-amber-300 border border-slate-700 hover:border-amber-500/40 font-bold text-xs rounded-xl transition cursor-pointer"
                    >
                      Move to Pending
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenCustomerTimeModal(detailCust)}
                    className="px-3 py-2 bg-amber-950/70 hover:bg-amber-900 text-amber-300 border border-amber-500/40 font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Timer className="w-3.5 h-3.5" />
                    Manage Time
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleCustomerBlockGlobal(detailCust.id)}
                    className={`px-3 py-2 text-xs font-bold uppercase rounded-xl border transition cursor-pointer ${
                      isBlocked
                        ? 'bg-emerald-950 text-emerald-300 hover:text-white border-emerald-800'
                        : 'bg-rose-950 text-rose-300 hover:text-white border-rose-800'
                    }`}
                  >
                    {isBlocked ? '✓ Unblock' : '🚫 Block'}
                  </button>

                  {detailCust.phone && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  )}

                  {detailCust.email && (
                    <a
                      href={buildMailtoLink(detailCust.email, `Customer Registration - ${linkedTenant?.companyName || 'Biz Suite ERP'}`, `Salam ${detailCust.name},`)}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isUnseen && (
                    <button
                      type="button"
                      onClick={() => {
                        handleAcknowledgeCustomer(detailCust.id);
                        showFeedbackSuccess(`Marked "${detailCust.name}" registration alert as seen.`, 2500);
                      }}
                      className="px-3 py-2 bg-amber-900/40 hover:bg-amber-800 text-amber-200 border border-amber-700/60 rounded-xl text-xs font-bold cursor-pointer transition"
                    >
                      ✓ Mark Seen
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRejectCustomerQuick(detailCust.id)}
                    className="px-3 py-2 bg-rose-950/60 hover:bg-rose-900 text-rose-300 hover:text-white border border-rose-800/60 rounded-xl text-xs font-bold cursor-pointer transition flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
