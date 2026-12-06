import React, { useState } from 'react';
import { 
  getTenants, 
  registerTenant, 
  setActiveUser, 
  customerLoginLookup, 
  addCustomer, 
  logAccess, 
  getInvoices, 
  editCustomer, 
  resolveTenantByCode, 
  provisionGuestPassTenant,
  getCustomInviteByToken,
  claimCustomInvite,
  pullServerSync,
  pushServerSync,
  isCustomerAccessExpired,
  recordTenantLastLogin,
  isSuperAdminEmail,
  adminUpdateTenant
} from '../db';
import { UserTenant, Language, Currency, Customer, CustomInvite } from '../types';
import { translations } from '../translations';
import { loginWithGooglePopup } from '../utils/firebaseAuth';
import { getTenantAccessTimeSummary } from '../utils/accessTime';
import { Briefcase, Key, Mail, Building, Globe, Landmark, Languages, Phone, ArrowRight, UserCheck, ShieldAlert, ShieldCheck, Send, Lock, Eye, EyeOff, User, MapPin, Sparkles, Clock, CheckCircle2, Zap, LogIn } from 'lucide-react';
import { motion } from 'motion/react';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

interface AuthScreenProps {
  onAuthSuccess: (user: UserTenant) => void;
  onCustomerAuthSuccess: (customer: Customer, tenant: UserTenant) => void;
  initialLanguage: Language;
  onLanguageChange: (lang: Language) => void;
}

export const LANGUAGE_OPTIONS: { code: Language; name: string; nativeName: string; flag: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰' },
  { code: 'bn', name: 'Bangali', nativeName: 'বাংলা', flag: '🇧🇩' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिंदी', flag: '🇮🇳' },
];

export default function AuthScreen({ onAuthSuccess, onCustomerAuthSuccess, initialLanguage, onLanguageChange }: AuthScreenProps) {
  const [loginMode, setLoginMode] = useState<'staff' | 'sharecode' | 'customer'>(() => {
    if (typeof window !== 'undefined' && window.location) {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get('mode');
      const type = params.get('type');
      if (mode === 'customer' || mode === 'customer_register' || type === 'customer') {
        return 'customer';
      }
      if (mode === 'sharecode' || params.has('code') || params.has('shortcode') || params.has('sharecode')) {
        return 'sharecode';
      }
    }
    return 'staff';
  });

  const [shareCodeInput, setShareCodeInput] = useState('');
  
  const [isLogin, setIsLogin] = useState(() => {
    if (typeof window !== 'undefined' && window.location) {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get('mode');
      const action = params.get('action');
      if (
        mode === 'register' || 
        mode === 'signup' || 
        action === 'signup' || 
        action === 'register' || 
        params.get('register') === 'true' || 
        params.get('signup') === 'true' ||
        params.has('invite') ||
        params.has('inviteToken') ||
        params.has('token') ||
        params.has('inv')
      ) {
        return false;
      }
    }
    return true;
  });

  const isCustomerLogin = loginMode === 'customer';
  const isShareCodeLogin = loginMode === 'sharecode';
  const [customerInput, setCustomerInput] = useState('');
  
  // Custom customer registration states
  const [isCustomerRegister, setIsCustomerRegister] = useState(() => {
    if (typeof window !== 'undefined' && window.location) {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get('mode');
      return mode === 'customer_register' || params.get('customerRegister') === 'true';
    }
    return false;
  });
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState('');

  // Multi-match company options selection
  const [matchingAccounts, setMatchingAccounts] = useState<{ customer: Customer; tenant: UserTenant }[]>([]);

  // Guest/Walk-in Quick Lookup States
  const [unregisteredMode, setUnregisteredMode] = useState(false);
  const [lookupTenantId, setLookupTenantId] = useState('');
  const [lookupInvoiceNum, setLookupInvoiceNum] = useState('');
  const [lookupWhatsApp, setLookupWhatsApp] = useState('');

  const [email, setEmail] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [lang, setLang] = useState<Language>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('biz_suite_language') as Language;
        if (saved && ['en', 'ar', 'ur', 'bn', 'hi'].includes(saved)) {
          return saved;
        }
      }
    } catch {}
    return initialLanguage && ['en', 'ar', 'ur', 'bn', 'hi'].includes(initialLanguage) ? initialLanguage : 'en';
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [activeInvite, setActiveInvite] = useState<CustomInvite | null>(null);

  React.useEffect(() => {
    async function resolveInviteParams() {
      if (typeof window === 'undefined' || !window.location) return;
      const params = new URLSearchParams(window.location.search);
      const inviteToken = params.get('inviteToken') || params.get('token') || params.get('invite') || params.get('inv');
      
      if (inviteToken) {
        let inv = getCustomInviteByToken(inviteToken);
        if (!inv || inv.status === 'active') {
          try {
            await pullServerSync(true);
            inv = getCustomInviteByToken(inviteToken) || inv;
          } catch (e) {}
        }

        if (inv) {
          const isTimeExpired =
            !inv.isPermanent &&
            !!inv.expiresAt &&
            new Date(inv.expiresAt).getTime() < Date.now();
          if (inv.status === 'active' && !isTimeExpired) {
            setActiveInvite(inv);
            if (inv.email) setEmail(inv.email);
            if (inv.companyName) setCompanyName(inv.companyName);
            if (inv.phone) setTenantPhone(inv.phone);
            setIsLogin(false);
            setLoginMode('staff');
          } else if (inv.status === 'used') {
            setIsLogin(true);
            setLoginMode('staff');
            if (inv.email) setEmail(inv.email);
            setSuccess('✓ This invitation link has already been activated. Please sign in below with your registered email and password.');
          } else if (inv.status === 'expired' || isTimeExpired) {
            setError('⚠️ This invitation link has EXPIRED. Please contact Super Admin Irfan Saeed for a refreshed link.');
          } else if (inv.status === 'revoked') {
            setError('🚫 This invitation link has been revoked by Super Admin.');
          }
        } else {
          setIsLogin(false);
          setLoginMode('staff');
          setError('⚠️ Invitation link could not be found or was deleted. You can submit a registration request below for Super Admin approval.');
        }
      } else if (params.get('action') === 'signup' || params.get('signup') === 'true' || params.get('register') === 'true' || params.get('mode') === 'register' || params.get('mode') === 'signup') {
        setIsLogin(false);
        setLoginMode('staff');
      }
    }
    resolveInviteParams();
  }, []);

  // Easy Forgot Password states (Google Verification & Admin Reset Request — no OTP required)
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotAdminNote, setForgotAdminNote] = useState('');
  const [forgotGoogleIdToken, setForgotGoogleIdToken] = useState('');
  const [forgotVerifiedEmail, setForgotVerifiedEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [adminResetSentInfo, setAdminResetSentInfo] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const t = translations[lang] || translations.en;

  const handleLanguageSelect = (selected: Language) => {
    setLang(selected);
    onLanguageChange(selected);
    try {
      localStorage.setItem('biz_suite_language', selected);
    } catch (e) {}
  };

  const resetForgotFlow = (closeForgot: boolean = true) => {
    if (closeForgot) setIsForgotPassword(false);
    setForgotEmail('');
    setForgotAdminNote('');
    setForgotGoogleIdToken('');
    setForgotVerifiedEmail('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setForgotLoading(false);
    setAdminResetSentInfo('');
    setError('');
    setSuccess('');
  };

  const getApiEndpoint = (path: string) => {
    const base = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    return `${base}${path}`;
  };

  const handleGoogleVerifyForReset = async () => {
    setError('');
    setSuccess('');
    setAdminResetSentInfo('');
    setForgotLoading(true);
    try {
      const googleUser = await loginWithGooglePopup();
      await pushServerSync().catch(() => {});
      await pullServerSync().catch(() => {});

      const matched = getTenants().find(
        u => u.email.trim().toLowerCase() === googleUser.email.trim().toLowerCase()
      );
      if (!matched) {
        setError(
          lang === 'ur'
            ? `❌ اس Google ای میل (${googleUser.email}) پر کوئی بزنس اکاؤنٹ رجسٹرڈ نہیں ہے۔ نیا اکاؤنٹ بنانے کے لیے Sign Up یا Continue with Google استعمال کریں۔`
            : lang === 'ar'
            ? `❌ لا يوجد حساب مسجل لهذا البريد (${googleUser.email}). يمكنك إنشاء حساب جديد عبر التسجيل أو المتابعة باستخدام Google.`
            : lang === 'bn'
            ? `❌ এই Google ইমেলে (${googleUser.email}) কোনো অ্যাকাউন্ট নিবন্ধিত নেই।`
            : lang === 'hi'
            ? `❌ इस Google ईमेल (${googleUser.email}) पर कोई व्यवसाय खाता पंजीकृत नहीं है।`
            : `❌ No registered business account was found for ${googleUser.email}. Use Sign Up or Continue with Google to create one.`
        );
        return;
      }

      setForgotGoogleIdToken(googleUser.idToken);
      setForgotVerifiedEmail(googleUser.email);
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccess(
        lang === 'ur'
          ? `✅ Google تصدیق مکمل (${googleUser.email})! اب نیچے اپنی مرضی کا نیا پاس ورڈ بنائیں۔`
          : lang === 'ar'
          ? `✅ تم التحقق عبر Google (${googleUser.email})! قم الآن بإنشاء كلمة المرور الجديدة أدناه.`
          : lang === 'bn'
          ? `✅ Google যাচাই সম্পন্ন (${googleUser.email})! এখন নিচে আপনার নতুন পাসওয়ার্ড সেট করুন।`
          : lang === 'hi'
          ? `✅ Google सत्यापन पूरा हुआ (${googleUser.email})! अब नीचे अपना नया पासवर्ड बनाएं।`
          : `✅ Verified via Google (${googleUser.email})! Now enter your new password below.`
      );
    } catch (err: any) {
      setError(err?.message || 'Google verification failed.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSaveGoogleResetPassword = async () => {
    setError('');
    setSuccess('');

    if (!forgotGoogleIdToken) {
      setError('Please verify with Google first.');
      return;
    }

    if (!newPassword.trim()) {
      setError(
        lang === 'ur'
          ? 'براہ کرم نیا پاس ورڈ درج کریں۔'
          : lang === 'ar'
          ? 'يرجى إدخال كلمة المرور الجديدة.'
          : lang === 'bn'
          ? 'অনুগ্রহ করে নতুন পাসওয়ার্ড লিখুন।'
          : lang === 'hi'
          ? 'कृपया नया पासवर्ड दर्ज करें।'
          : 'Please enter your new password.'
      );
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setError(
        lang === 'ur'
          ? 'دونوں پاس ورڈ آپس میں میل نہیں کھاتے۔ براہ کرم ایک جیسا پاس ورڈ لکھیں۔'
          : lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين. يرجى التأكد من التطابق.'
          : lang === 'bn'
          ? 'উভয় পাসওয়ার্ড মিলছে না। অনুগ্রহ করে একই পাসওয়ার্ড দিন।'
          : lang === 'hi'
          ? 'दोनों पासवर्ड मेल नहीं खाते। कृपया एक जैसा पासवर्ड दर्ज करें।'
          : 'Passwords do not match. Please enter the same password twice.'
      );
      return;
    }

    setForgotLoading(true);
    try {
      await pushServerSync().catch(() => {});
      const res = await fetch(getApiEndpoint('/api/auth/forgot-password/google-reset'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: forgotGoogleIdToken,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data?.code === 'GOOGLE_TOKEN_INVALID') {
          setForgotGoogleIdToken('');
          setForgotVerifiedEmail('');
        }
        setError(data?.error || 'Failed to update password.');
        return;
      }

      await pullServerSync().catch(() => {});

      const resolvedEmail = data?.email || forgotVerifiedEmail;
      resetForgotFlow(true);
      setEmail(resolvedEmail);
      setPassword('');
      setIsLogin(true);
      setSuccess(
        lang === 'ur'
          ? '✅ نیا پاس ورڈ کامیابی سے بن گیا! اب اپنے نئے پاس ورڈ کے ساتھ لاگ ان کریں۔'
          : lang === 'ar'
          ? '✅ تم تعيين كلمة المرور الجديدة بنجاح! يمكنك الآن تسجيل الدخول بها.'
          : lang === 'bn'
          ? '✅ নতুন পাসওয়ার্ড সফলভাবে সেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : lang === 'hi'
          ? '✅ नया पासवर्ड सफलतापूर्वक सेट हो गया! अब अपने नए पासवर्ड से लॉगिन करें।'
          : '✅ New password saved! Please sign in with your new password.'
      );
    } catch (err: any) {
      setError(err?.message || 'Network error while updating password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleRequestAdminPasswordReset = async () => {
    const identifier = forgotEmail.trim();
    setError('');
    setSuccess('');
    setAdminResetSentInfo('');

    if (!identifier) {
      setError(
        lang === 'ur'
          ? 'براہ کرم اپنا رجسٹرڈ ای میل یا فون نمبر درج کریں۔'
          : lang === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف المسجل.'
          : lang === 'bn'
          ? 'অনুগ্রহ করে আপনার নিবন্ধিত ইমেল বা ফোন নম্বর লিখুন।'
          : lang === 'hi'
          ? 'कृपया अपना पंजीकृत ईमेल या फ़ोन नंबर दर्ज करें।'
          : 'Please enter your registered email or phone number.'
      );
      return;
    }

    setForgotLoading(true);
    try {
      await pushServerSync().catch(() => {});
      const res = await fetch(getApiEndpoint('/api/auth/forgot-password/request-admin-reset'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, note: forgotAdminNote.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data?.code === 'ACCOUNT_NOT_FOUND') {
          setError(
            lang === 'ur'
              ? '❌ یہ ای میل یا فون نمبر سسٹم میں رجسٹرڈ نہیں ہے۔ براہ کرم درست ای میل درج کریں۔'
              : lang === 'ar'
              ? '❌ هذا البريد الإلكتروني أو رقم الهاتف غير مسجل في النظام.'
              : lang === 'bn'
              ? '❌ এই ইমেল বা ফোন নম্বরটি সিস্টেমে নিবন্ধিত নয়।'
              : lang === 'hi'
              ? '❌ यह ईमेल या फ़ोन नंबर सिस्टम में पंजीकृत नहीं है।'
              : '❌ No registered account matching this email or phone number was found.'
          );
          return;
        }
        setError(data?.error || 'Failed to send password reset request.');
        return;
      }

      await pullServerSync().catch(() => {});
      const masked = data?.maskedEmail || identifier;
      setAdminResetSentInfo(masked);
      setForgotAdminNote('');
      setSuccess(
        lang === 'ur'
          ? `✅ پاس ورڈ ری سیٹ کی درخواست (${masked}) سپر ایڈمن پینل میں بھیج دی گئی ہے! ایڈمن اب 1 کلک میں آپ کا نیا پاس ورڈ سیٹ کر سکتے ہیں۔`
          : lang === 'ar'
          ? `✅ تم إرسال طلب إعادة تعيين كلمة المرور (${masked}) إلى لوحة المسؤول بنجاح!`
          : lang === 'bn'
          ? `✅ পাসওয়ার্ড রিসেট অনুরোধ (${masked}) সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে!`
          : lang === 'hi'
          ? `✅ पासवर्ड रीसेट अनुरोध (${masked}) सुपर एडमिन को भेज दिया गया है!`
          : `✅ Reset request sent to Super Admin for ${masked}! Admin can now set your new password from Admin Panel.`
      );
    } catch (err: any) {
      setError(err?.message || 'Network error while submitting request.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setSuccess('');
    setIsGoogleLoading(true);
    try {
      const googleUser = await loginWithGooglePopup();
      await pullServerSync(true);

      let effectiveInvite: CustomInvite | null = activeInvite;
      if (!effectiveInvite && typeof window !== 'undefined' && window.location) {
        const params = new URLSearchParams(window.location.search);
        const urlToken = params.get('inviteToken') || params.get('token') || params.get('invite') || params.get('inv');
        if (urlToken) {
          const foundInv = getCustomInviteByToken(urlToken);
          if (
            foundInv &&
            foundInv.status === 'active' &&
            (foundInv.isPermanent || !foundInv.expiresAt || new Date(foundInv.expiresAt).getTime() > Date.now())
          ) {
            effectiveInvite = foundInv;
            setActiveInvite(foundInv);
          }
        }
      }
      
      if (isCustomerLogin) {
        // Customer Portal Google login
        const matches = customerLoginLookup(googleUser.email);
        if (matches.length === 0) {
          // Auto pre-fill registration with Google info
          setIsCustomerRegister(true);
          setRegEmail(googleUser.email);
          setRegName(googleUser.displayName || '');
          setSuccess(`Google Account linked (${googleUser.email})! Please complete the registration details.`);
          return;
        }

        const allPending = matches.every(m => m.customer.isApproved === false);
        if (allPending) {
          setError('⏳ Registration Pending: Your account linked with this Google email is awaiting merchant approval.');
          return;
        }

        const approvedMatches = matches.filter(m => m.customer.isApproved !== false);
        if (approvedMatches.length === 0) {
          setError('⏳ Registration Pending: Please wait for merchant approval.');
          return;
        }

        if (approvedMatches.length === 1) {
          const match = approvedMatches[0];
          if (match.customer.isBlocked) {
            setError('⚠️ This customer account index has been deactivated or blocked');
            return;
          }
          if (isCustomerAccessExpired(match.customer)) {
            setError('⏰ Access Duration Expired: Your portal access time has ended. Please contact Admin / Merchant to extend your validity.');
            return;
          }
          const updatedCustomer = {
            ...match.customer,
            lastLoginTime: new Date().toISOString()
          };
          try {
            editCustomer(match.tenant.id, updatedCustomer);
          } catch (e) {}
          logAccess('customer', match.customer.id, match.customer.name, match.customer.email, `Logged in via Google Account (${googleUser.email})`);
          setSuccess(`✅ Google Verified! Welcome, ${match.customer.name}!`);
          setTimeout(() => {
            onCustomerAuthSuccess(updatedCustomer, match.tenant);
          }, 600);
        } else {
          const validMatches = approvedMatches.filter(m => !m.customer.isBlocked && !isCustomerAccessExpired(m.customer));
          if (validMatches.length === 0) {
            setError('⏰ Your customer profiles are either blocked or have expired access duration.');
            return;
          }
          setMatchingAccounts(validMatches);
        }
      } else {
        // Staff / Merchant / Business Workspace Google login
        const tenants = getTenants();
        const existing = tenants.find(t => t.email.toLowerCase() === googleUser.email.toLowerCase());
        
        if (existing) {
          const suspendMs = existing.tempSuspendedUntil
            ? (existing.tempSuspendedUntil.includes('T')
                ? new Date(existing.tempSuspendedUntil).getTime()
                : new Date(existing.tempSuspendedUntil + 'T23:59:59').getTime())
            : 0;
          const isGoogleTempSuspended = !!(existing.tempSuspendedUntil && !Number.isNaN(suspendMs) && suspendMs > Date.now());
          if (existing.isActive === false || isGoogleTempSuspended) {
            setError('🚫 This business workspace is blocked or suspended. Please contact Super Admin.');
            return;
          }
          if (existing.isApproved === false) {
            setError('⏳ This business account is awaiting approval by Super Admin Irfan Saeed.');
            return;
          }
          recordTenantLastLogin(existing.id);
          existing.lastLoginTime = new Date().toISOString();
          logAccess('merchant', existing.id, existing.companyName, existing.email, `Logged in with Google Account (${googleUser.email})`);
          setSuccess(`🎉 Google Verified! Welcome back, ${existing.companyName}!`);
          setTimeout(() => {
            setActiveUser(existing);
            onAuthSuccess(existing);
          }, 500);
        } else {
          // New Google User registration:
          // Immediately create record in database so user details appear in Admin Panel!
          const newGoogleTenant: UserTenant = {
            id: 'tenant-' + Math.random().toString(36).substring(2, 9),
            email: googleUser.email.toLowerCase(),
            passwordSha: 'google-oauth-' + Math.random().toString(36).substring(2, 8),
            companyName: (googleUser.displayName || 'Google Business User').trim(),
            phone: '',
            currency: currency || 'USD',
            language: lang,
            taxRate: 5,
            invoicePrefix: 'INV-',
            invoiceNotes: 'Prepared under standard company operational terms and conditions.',
            subscriptionExpiry: effectiveInvite ? effectiveInvite.expiresAt : undefined,
            allowedHoursStart: effectiveInvite?.allowedHoursStart,
            allowedHoursEnd: effectiveInvite?.allowedHoursEnd,
            isApproved: effectiveInvite ? true : false, // Pending Super Admin approval unless pre-approved VIP invite
            isActive: true,
            subscriptionStatus: 'active',
            createdAt: new Date().toISOString()
          };

          const regRes = registerTenant(newGoogleTenant, !!effectiveInvite);
          if (regRes.success) {
            const createdTenant = regRes.createdTenant || newGoogleTenant;
            if (effectiveInvite) {
              const summary = getTenantAccessTimeSummary(createdTenant);
              claimCustomInvite(effectiveInvite.id, createdTenant.id);
              logAccess('merchant', createdTenant.id, createdTenant.companyName, createdTenant.email, `VIP Workspace Activated with Google (${googleUser.email})`);
              await pushServerSync().catch(() => {});
              setSuccess(`🎉 VIP Workspace Activated! Allotted Time: ${summary.remainingText}. Launching dashboard...`);
              setTimeout(() => {
                setActiveUser(createdTenant);
                onAuthSuccess(createdTenant);
              }, 600);
            } else {
              logAccess('merchant', newGoogleTenant.id, newGoogleTenant.companyName, newGoogleTenant.email, `New Google user registered: ${googleUser.email} (Pending Admin Approval)`);
              await pushServerSync().catch(() => {});
              setSuccess(
                lang === 'ur'
                  ? `🎉 آپ کا گوگل اکاؤنٹ (${googleUser.email}) رجسٹر ہو گیا ہے اور ایڈمن پینل میں موصول ہو چکا ہے!\nایڈمن (عرفان سعید) کے پاس کنٹرول ہے۔ ایڈمن کی منظوری کے بعد آپ اسی گوگل اکاؤنٹ سے لاگ اِن کر سکیں گے۔`
                  : `🎉 Google account registered (${googleUser.email})! Your details are now recorded in the Admin Panel. Waiting for Super Admin approval before you can access the platform.`
              );
            }
          } else {
            setError(regRes.error || 'Registration failed. Please contact admin.');
          }
        }
      }
    } catch (err: any) {
      setError(err.message || 'Google authentication failed.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleCustomerLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setMatchingAccounts([]);

    if (!customerInput.trim()) {
      setError('Please enter your email address or phone number');
      return;
    }

    const matches = customerLoginLookup(customerInput);
    if (matches.length === 0) {
      setError('No customer account found with this email or phone number in database');
      return;
    }

    // Check if matching account is pending approval
    const allPending = matches.every(m => m.customer.isApproved === false);
    if (allPending) {
      setError('⏳ Registration Pending Approval: Your account has been received and is awaiting approval by the business merchant.');
      return;
    }

    // Filter out unapproved matches from general login sequence
    const approvedMatches = matches.filter(m => m.customer.isApproved !== false);
    if (approvedMatches.length === 0) {
      setError('⏳ Registration Pending Approval: Please wait for the merchant to approve your self-service registration.');
      return;
    }

    // Filter blocked ones to verify straight away or count
    const allBlocked = approvedMatches.every(m => m.customer.isBlocked === true);
    if (allBlocked) {
      setError('⚠️ Access Suspended: Your customer portal access has been blocked by the merchant');
      return;
    }

    if (approvedMatches.length === 1) {
      const match = approvedMatches[0];
      if (match.customer.isBlocked) {
        setError('⚠️ This customer account index has been deactivated or blocked');
        return;
      }
      if (isCustomerAccessExpired(match.customer)) {
        setError('⏰ Access Duration Expired: Your customer portal access time has ended. Please contact Admin / Merchant to extend your time.');
        return;
      }
      
      // Update last login time
      const updatedCustomer = {
        ...match.customer,
        lastLoginTime: new Date().toISOString()
      };
      try {
        editCustomer(match.tenant.id, updatedCustomer);
      } catch (err) {
        console.error("Failed to update customer login time:", err);
      }

      logAccess('customer', match.customer.id, match.customer.name, match.customer.email, `Logged in to view portal with merchant: ${match.tenant.companyName}`);
      setSuccess('Customer session authenticated successfully! Loading receipts...');
      setTimeout(() => {
        onCustomerAuthSuccess(updatedCustomer, match.tenant);
      }, 1000);
    } else {
      // Multiple businesses matching this customer email or phone
      const activeMatches = approvedMatches.filter(m => !m.customer.isBlocked && !isCustomerAccessExpired(m.customer));
      if (activeMatches.length === 0) {
        setError('⚠️ Your profiles are blocked or expired across linked corporate accounts');
        return;
      }
      setMatchingAccounts(activeMatches);
    }
  };

  const handleCustomerSelfRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !selectedTenantId) {
      setError('Please fill in all required fields');
      return;
    }

    try {
      const createdCustomer = addCustomer(selectedTenantId, {
        name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        phone: regPhone.trim(),
        address: regAddress.trim(),
        isBlocked: false,
        isApproved: false, // Customer registrations strictly require merchant / admin approval
      });

      const storeName = getTenants().find(t => t.id === selectedTenantId)?.companyName || selectedTenantId;
      logAccess(
        'customer',
        createdCustomer.id,
        createdCustomer.name,
        createdCustomer.email || 'None',
        `Customer portal registration intercepted (awaiting approval) for store: ${storeName}`
      );

      await pushServerSync().catch(() => {});

      setSuccess(
        lang === 'ur'
          ? '🎉 رجسٹریشن موصول ہو گئی! آپ کا کسٹمر اکاؤنٹ بزنس اونر / ایڈمن کی منظوری کے لیے بھیج دیا گیا ہے۔ منظوری کے بعد آپ لاگ اِن کر سکیں گے۔'
          : '🎉 Registration submitted! Your customer portal account is pending business merchant approval.'
      );
      
      // Reset registration form
      setRegName('');
      setRegEmail('');
      setRegPhone('');
      setRegAddress('');
      
      // Auto switch back to login mode after 3.5 seconds
      setTimeout(() => {
        setIsCustomerRegister(false);
        setSuccess('');
        setError('');
      }, 3500);
    } catch (err: any) {
      setError('System lookup error. Please try again.');
    }
  };

  const handleUnregisteredCustomerLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!lookupTenantId) {
      setError('Please select the merchant business company');
      return;
    }
    if (!lookupInvoiceNum.trim()) {
      setError('Please enter the Invoice Number');
      return;
    }
    if (!lookupWhatsApp.trim()) {
      setError('Please enter your WhatsApp or Phone number to authenticate');
      return;
    }

    const invoices = getInvoices(lookupTenantId);
    const matched = invoices.find(
      inv => inv.invoiceNumber.trim().toLowerCase() === lookupInvoiceNum.trim().toLowerCase()
    );

    if (!matched) {
      setError('No matching invoice found with this number for the selected merchant.');
      return;
    }

    const tenants = getTenants();
    const tenant = tenants.find(t => t.id === lookupTenantId);

    if (!tenant) {
      setError('Company configurations error. Please retry.');
      return;
    }

    // Dynamic guest customer construction
    const guestCustomer: Customer = {
      id: 'guest-' + matched.id,
      tenantId: lookupTenantId,
      name: matched.customerName || 'Walk-In Customer',
      email: 'unregistered@portal.guest',
      phone: lookupWhatsApp.trim(),
      address: 'Unregistered / Walk-In Account',
      createdAt: matched.createdAt,
      isApproved: true,
    };

    logAccess('customer', guestCustomer.id, guestCustomer.name, 'Unregistered', `Accessed Invoice ${matched.invoiceNumber} with WhatsApp ${lookupWhatsApp.trim()}`);
    setSuccess('Invoice matched successfully! Routing guest portal...');

    setTimeout(() => {
      onCustomerAuthSuccess(guestCustomer, tenant);
    }, 1000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    await pullServerSync(true);

    if (isCustomerLogin) {
      if (unregisteredMode) {
        handleUnregisteredCustomerLookup(e);
      } else if (isCustomerRegister) {
        await handleCustomerSelfRegister(e);
      } else {
        handleCustomerLoginSubmit(e);
      }
      return;
    }

    let effectiveInvite: CustomInvite | null = activeInvite;
    if (!effectiveInvite && typeof window !== 'undefined' && window.location) {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get('inviteToken') || params.get('token') || params.get('invite') || params.get('inv');
      if (urlToken) {
        const foundInv = getCustomInviteByToken(urlToken);
        if (
          foundInv &&
          foundInv.status === 'active' &&
          (foundInv.isPermanent || !foundInv.expiresAt || new Date(foundInv.expiresAt).getTime() > Date.now())
        ) {
          effectiveInvite = foundInv;
          setActiveInvite(foundInv);
        }
      }
    }

    if (!email || !password) {
      setError(t.invalidCredentials);
      return;
    }

    if (isLogin) {
      const tenants = getTenants();
      const submitted = email.trim().toLowerCase();
      const cleanSubmitted = submitted.replace(/[^\d+]/g, '');

      const found = tenants.find(u => {
        const registeredEmail = u.email.toLowerCase();
        const registeredPhone = (u.phone || '').trim().replace(/[^\d+]/g, '');

        const emailMatches = registeredEmail === submitted;
        const phoneMatches = registeredPhone.length > 0 && cleanSubmitted.length > 0 && (registeredPhone === cleanSubmitted || registeredPhone.endsWith(cleanSubmitted) || cleanSubmitted.endsWith(registeredPhone));

        return (emailMatches || phoneMatches) && u.passwordSha === password;
      });

      if (found) {
        if (found.isApproved === false) {
          setError(
            lang === 'ur'
              ? '⏳ آپ کی رجسٹریشن سپر ایڈمن (عرفان سعید) کی منظوری کے لیے زیر التواء ہے۔ منظوری کے بعد آپ لاگ اِن کر سکیں گے۔'
              : lang === 'ar'
              ? '⏳ تسجيلك قيد موافقة المشرف العام (عرفان سعيد). ستتمكن من تسجيل الدخول فور الموافقة.'
              : lang === 'bn'
              ? '⏳ আপনার নিবন্ধনটি সুপার অ্যাডমিনের (عرفان سعید) অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদনের পর আপনি লগ ইন করতে পারবেন।'
              : lang === 'hi'
              ? '⏳ आपका पंजीकरण सुपर व्यवस्थापक की मंजूरी के लिए लंबित है। मंजूरी मिलने के बाद आप लॉग इन कर सकेंगे।'
              : '⏳ Your registration is pending Super Admin APPROVAL before you can access the platform. Please contact Irfan at irfanksaeed@gmail.com.'
          );
          return;
        }
        const loginSuspMs = found.tempSuspendedUntil
          ? (found.tempSuspendedUntil.includes('T')
              ? new Date(found.tempSuspendedUntil).getTime()
              : new Date(found.tempSuspendedUntil + 'T23:59:59').getTime())
          : 0;
        const isLoginTempSuspended = !!(found.tempSuspendedUntil && !Number.isNaN(loginSuspMs) && loginSuspMs > Date.now());
        if (found.isActive === false || isLoginTempSuspended) {
          setError(
            lang === 'ur'
              ? '🚫 آپ کا اکاؤنٹ سپر ایڈمن کی جانب سے بلاک / معطل کر دیا گیا ہے۔ بحالی کے لیے ایڈمن سے رابطہ کریں۔'
              : lang === 'ar'
              ? '🚫 تم قفل حسابك بواسطة المشرف العام. يرجى التواصل مع الدعم لفك الحظر.'
              : lang === 'bn'
              ? '🚫 আপনার অ্যাকাউন্টটি সুপার অ্যাডমিন কর্তৃক ব্লক / নিষ্ক্রিয় করা হয়েছে। পুনরায় সক্রিয় করতে যোগাযোগ করুন।'
              : lang === 'hi'
              ? '🚫 आपका खाता सुपर एडमिन द्वारा ब्लॉक / निष्क्रिय कर दिया गया है। सहायता के लिए संपर्क करें।'
              : '🚫 Your account has been BLOCKED or suspended by Super Admin. Please contact support.'
          );
          return;
        }
        // Save last login time
        recordTenantLastLogin(found.id);
        found.lastLoginTime = new Date().toISOString();

        logAccess('merchant', found.id, found.companyName, found.email, 'Logged in via standard ERP login console');
        setActiveUser(found);
        onAuthSuccess(found);
      } else {
        setError(t.invalidCredentials);
      }
    } else {
      // Sign up
      if (password !== confirmPassword) {
        setError(t.passwordsDoNotMatch);
        return;
      }
      if (!companyName) {
        setError('Please enter your Company Name.');
        return;
      }

      const newTenant: UserTenant = {
        id: 'tenant-' + Math.random().toString(36).substring(2, 9),
        email: email.trim().toLowerCase(),
        passwordSha: password,
        companyName: companyName.trim(),
        phone: tenantPhone.trim(),
        currency,
        language: lang,
        taxRate: 5, // Default 5% standard tax
        invoicePrefix: 'INV-',
        invoiceNotes: 'Prepared under standard company operational terms and conditions.',
        subscriptionExpiry: effectiveInvite ? effectiveInvite.expiresAt : undefined,
        allowedHoursStart: effectiveInvite?.allowedHoursStart,
        allowedHoursEnd: effectiveInvite?.allowedHoursEnd,
        isApproved: effectiveInvite ? true : false,
        isActive: true,
        subscriptionStatus: 'active',
        createdAt: new Date().toISOString()
      };

      const regResult = registerTenant(newTenant, !!effectiveInvite);
      if (regResult.success) {
        const createdTenant = regResult.createdTenant || newTenant;
        if (effectiveInvite) {
          claimCustomInvite(effectiveInvite.id, createdTenant.id);
        }
        if (regResult.requiresApproval) {
          logAccess('merchant', createdTenant.id, createdTenant.companyName, createdTenant.email, `New user registered via Email: ${createdTenant.email} (Pending Admin Approval)`);
          await pushServerSync().catch(() => {});
          setSuccess(
            lang === 'ur'
              ? '🎉 رجسٹریشن موصول ہو گئی! آپ کی تفصیلات ایڈمن پینل میں ظاہر ہو چکی ہیں۔ ایڈمن (عرفان سعید) کے پاس مکمل کنٹرول ہے۔ جیسے ہی ایڈمن آپ کے اکاؤنٹ کی منظوری دے گا، آپ اسی ای میل اور پاس ورڈ سے لاگ اِن کر سکیں گے۔'
              : lang === 'ar'
              ? '🎉 تم استلام طلب التسجيل بنجاح! بياناتك مسجلة في لوحة تحكم المشرف العام. ستتمكن من الدخول فور موافقة المشرف.'
              : lang === 'bn'
              ? '🎉 নিবন্ধন সম্পন্ন হয়েছে! আপনার অ্যাকাউন্টের বিবরণ অ্যাডমিন প্যানেলে সংরক্ষিত হয়েছে। সুপার অ্যাডমিনের (عرفان سعید) অনুমোদনের পর আপনি এই ইমেল ও পাসওয়ার্ড দিয়ে লগ ইন করতে পারবেন।'
              : lang === 'hi'
              ? '🎉 पंजीकरण प्राप्त हुआ! आपका विवरण एडमिन पैनल में दर्ज हो गया है। सुपर एडमिन की मंजूरी के बाद आप लॉगिन कर सकेंगे।'
              : '🎉 Registration received! Your profile details are now visible in the Admin Panel. Waiting for Super Admin Irfan Saeed to approve your access.'
          );
          setTimeout(() => {
            setIsLogin(true);
            setSuccess('');
          }, 4500);
        } else {
          const summary = getTenantAccessTimeSummary(createdTenant, Date.now(), lang);
          logAccess('merchant', createdTenant.id, createdTenant.companyName, createdTenant.email, 'Completed self-onboarding and workspace provisioning');
          await pushServerSync().catch(() => {});
          setSuccess(
            lang === 'ur'
              ? `🎉 رجسٹریشن کامیاب! آپ کا مقررہ وقت: ${summary.remainingText}۔ ورک اسپیس کھل رہا ہے...`
              : lang === 'ar'
              ? `🎉 نجح التسجيل! الوقت المحدد: ${summary.remainingText}. يتم الآن تجهيز مساحة العمل...`
              : `🎉 Registration successful! Allotted Access Time: ${summary.remainingText}. Launching workspace...`
          );
          setTimeout(() => {
            setActiveUser(createdTenant);
            onAuthSuccess(createdTenant);
          }, 1000);
        }
      } else {
        setError(t.emailRegistered || 'This email is already registered in the system.');
      }
    }
  };

  const isRtl = lang === 'ar' || lang === 'ur';

  return (
    <div 
      className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-blue-950 flex flex-col justify-between p-4 sm:p-6 md:p-8"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Top Bar Language Toggles */}
      <div className="flex flex-wrap justify-between items-center max-w-6xl mx-auto w-full mb-4 sm:mb-6 gap-3">
        <div className="flex items-center gap-2.5 text-indigo-200">
          <div className="p-2 bg-indigo-600/30 border border-indigo-400/30 rounded-xl shadow-md">
            <Briefcase className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <span className="font-sans font-black tracking-tight text-white text-lg block leading-tight">BIZ SUITE</span>
            <span className="text-[10px] text-indigo-300 font-mono tracking-wider">OMNI ENTERPRISE ERP</span>
          </div>
        </div>
        
        {/* Localized Lang Selectors & Install App */}
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <PWAInstallButton language={lang} compact />
          <div className="glass p-1 rounded-full border-white/10 flex items-center gap-1 shadow-md overflow-x-auto max-w-full">
            <Languages className="w-4 h-4 text-indigo-300 mx-2 animate-pulse shrink-0" />
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleLanguageSelect(opt.code)}
                className={`px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  lang === opt.code 
                    ? 'accent-gradient text-white shadow-md font-bold' 
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
                title={`${opt.name} (${opt.nativeName})`}
              >
                <span>{opt.flag}</span>
                <span>{opt.nativeName}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <OfflineIndicator language={lang} />

      {/* Main Container */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-md w-full mx-auto my-auto">
        {/* Prominent Multi-Language Selector at the Start of Application */}
        <div className="w-full mb-3.5">
          <div className="bg-slate-950/85 backdrop-blur-md p-3 rounded-2xl border border-indigo-500/35 shadow-2xl">
            <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-indigo-900/40">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-indigo-400" />
                <span>
                  {lang === 'ar' 
                    ? 'اختر لغتك المفضلة' 
                    : lang === 'ur' 
                    ? 'اپنی زبان منتخب کریں' 
                    : lang === 'bn' 
                    ? 'আপনার ভাষা নির্বাচন করুন' 
                    : lang === 'hi' 
                    ? 'अपनी भाषा चुनें' 
                    : 'Choose Your Language'}
                </span>
              </span>
              <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/30">
                5 Languages Available
              </span>
            </div>

            {/* 5 Language Buttons Grid */}
            <div className="grid grid-cols-5 gap-1.5">
              {LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleLanguageSelect(opt.code)}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all duration-200 cursor-pointer text-center relative ${
                      isSelected
                        ? 'bg-gradient-to-b from-indigo-600 to-indigo-700 text-white shadow-lg ring-2 ring-indigo-400 scale-[1.03]'
                        : 'bg-slate-900/90 hover:bg-slate-850 text-slate-300 hover:text-white border border-slate-800 hover:border-indigo-500/40'
                    }`}
                  >
                    <span className="text-base leading-none mb-0.5">{opt.flag}</span>
                    <span className="text-[11px] font-bold leading-tight truncate max-w-full">{opt.nativeName}</span>
                    <span className="text-[8px] opacity-75 font-mono uppercase mt-0.5">{opt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full glass p-6 sm:p-8 rounded-2xl shadow-2xl relative overflow-hidden border-indigo-500/25"
        >
          {/* Subtle top light effect */}
          <div className="absolute top-0 left-1/4 right-1/4 h-px bg-gradient-to-r from-transparent via-indigo-400 to-transparent animate-pulse" />

          {/* Strict Authentication Switch: Staff / Admin ERP vs Customer Portal */}
          <div className="grid grid-cols-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800 mb-4 font-sans gap-1">
            <button
              type="button"
              onClick={() => {
                setLoginMode('staff');
                setError('');
                setSuccess('');
                setMatchingAccounts([]);
              }}
              className={`py-2.5 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer truncate px-2 flex items-center justify-center gap-1.5 ${
                loginMode === 'staff' 
                  ? 'bg-indigo-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              💼 Staff & Admin ERP
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('customer');
                setError('');
                setSuccess('');
                setMatchingAccounts([]);
              }}
              className={`py-2.5 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer truncate px-2 flex items-center justify-center gap-1.5 ${
                loginMode === 'customer' 
                  ? 'bg-indigo-600 text-white shadow-md' 
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              👤 Customer Portal
            </button>
          </div>

          {/* Strict Security Policy Notice */}
          <div className="mb-4 bg-indigo-950/50 border border-indigo-500/35 rounded-xl p-2.5 flex items-center gap-2 text-left">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-[10px] text-indigo-200 leading-tight">
              {lang === 'ur'
                ? 'ای میل لاگ اِن لازمی ہے • ہر نیا صارف ایڈمن پینل میں ظاہر ہو گا اور ایڈمن کی منظوری کے بعد رسائی ملے گی'
                : 'Email Login Required • All new user registrations are audited and controlled by Super Admin.'}
            </p>
          </div>

          <div className="text-center mb-6">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {isCustomerLogin ? (
                <>CUSTOMER INBOX</>
              ) : isShareCodeLogin ? (
                <>SHARE CODE LOGIN</>
              ) : isLogin ? (
                t.welcomeBack
              ) : (
                t.registerAccount
              )}
            </h1>
            <p className="text-xs text-indigo-400 mt-2 font-medium">
              {isCustomerLogin ? (
                <>Access payments, VAT invoice copies and transaction ledgers instantly.</>
              ) : isShareCodeLogin ? (
                <>Enter the secure alphanumeric OMNI sharecode or Space identifier to join.</>
              ) : (
                t.tagline
              )}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-950/20 border border-red-500/30 rounded-xl text-xs text-red-200 text-center font-bold">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 p-3 bg-emerald-950/25 border border-emerald-500/35 rounded-xl text-xs text-emerald-200 text-center font-bold">
              {success}
            </div>
          )}

          {matchingAccounts.length > 0 ? (
            /* Choose which workspace the customer wants to log into */
            <div className="space-y-3.5">
              <p className="text-[11px] text-amber-300 font-bold bg-amber-950/25 border border-amber-900/30 p-2.5 rounded-lg text-center">
                Select Business to view Invoices:
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {matchingAccounts.map((item) => (
                  <button
                    key={item.customer.id}
                    onClick={() => {
                      setSuccess(`Authenticated with ${item.tenant.companyName}!`);
                      
                      const updatedCustomer = {
                        ...item.customer,
                        lastLoginTime: new Date().toISOString()
                      };
                      try {
                        editCustomer(item.tenant.id, updatedCustomer);
                      } catch (err) {
                        console.error("Failed to save customer login trace:", err);
                      }

                      logAccess('customer', item.customer.id, item.customer.name, item.customer.email, `Selected workspace portal of merchant: ${item.tenant.companyName}`);
                      setTimeout(() => {
                        onCustomerAuthSuccess(updatedCustomer, item.tenant);
                      }, 900);
                    }}
                    className="w-full p-3 bg-slate-900/60 hover:bg-slate-850 border border-slate-800 hover:border-indigo-500/50 rounded-xl flex items-center justify-between transition text-left text-xs text-white cursor-pointer"
                  >
                    <div>
                      <span className="font-extrabold text-sm block">{item.tenant.companyName}</span>
                      <span className="text-[10px] text-slate-400 font-mono">Client Reference: {item.customer.id}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-indigo-400" />
                  </button>
                ))}
              </div>
            </div>
          ) : isShareCodeLogin ? (
            /* Magic Share Code Form */
            <form onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setSuccess('');

              const input = shareCodeInput.trim();
              if (!input) {
                setError('Please enter a valid short code or Tenant ID.');
                return;
              }

              await pullServerSync();
              const found = resolveTenantByCode(input, getTenants());

              if (found) {
                if (isSuperAdminEmail(found.email)) {
                  setError('🔒 Super Admin account requires email & password or Google Sign-In.');
                  return;
                }
                if (found.isApproved === false) {
                  setError('This workspace is pending Super Admin APPROVAL before it can be accessed.');
                  return;
                }
                const shareSuspMs = found.tempSuspendedUntil
                  ? (found.tempSuspendedUntil.includes('T')
                      ? new Date(found.tempSuspendedUntil).getTime()
                      : new Date(found.tempSuspendedUntil + 'T23:59:59').getTime())
                  : 0;
                const isShareTempSuspended = !!(found.tempSuspendedUntil && !Number.isNaN(shareSuspMs) && shareSuspMs > Date.now());
                if (found.isActive === false || isShareTempSuspended) {
                  setError('🚫 The workspace for this share code is blocked or suspended.');
                  return;
                }
                // Save last login time
                recordTenantLastLogin(found.id);
                found.lastLoginTime = new Date().toISOString();

                setSuccess('🎉 Secure magic code matching! Mounting isolated tenant database namespace...');
                logAccess('merchant', found.id, found.companyName, found.email, `Logged in via Share Code: ${input}`);
                setActiveUser(found);
                setTimeout(() => {
                  onAuthSuccess(found);
                }, 1000);
              } else {
                setError('Workspace not matched in sandboxed registry. Please verify spelling or code.');
              }
            }} className="space-y-4 font-sans">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between gap-1.5 flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-indigo-400" />
                    Secure Workspace Short Code
                  </span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="E.g., OMNI-DEMO or OMNI-UX6A9R"
                  value={shareCodeInput}
                  onChange={(e) => setShareCodeInput(e.target.value)}
                  className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm font-mono text-center text-white tracking-widest placeholder-slate-600 outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                className="w-full accent-gradient hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] shadow-lg shadow-indigo-950/30 mt-2 cursor-pointer uppercase tracking-wider font-mono text-xs"
              >
                Connect Workspace →
              </button>

              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-[10px] text-indigo-300/80 leading-relaxed font-sans">
                💡 <strong>Instant Access Integration</strong>:<br />
                Enter any active business partner's share code to instantly clone their viewport container session. Example: <strong>OMNI-DEMO</strong> (auto-linked to demo analytics).
              </div>
            </form>
          ) : isCustomerLogin ? (
            isCustomerRegister ? (
              /* Customer Portal Self-Registration Form */
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="text-center bg-amber-950/20 py-2.5 px-3 rounded-xl border border-amber-900/35 mb-2">
                  <span className="text-amber-400 font-extrabold text-[11px] block">⏳ ONLINE REGISTER & WAIT FOR APPROVAL</span>
                  <p className="text-[10px] text-slate-300 mt-0.5 leading-tight">Your account will require manual merchant activation once registered.</p>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-400" />
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="E.g., Al-Farooq Enterprises"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-indigo-400" />
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="finance@ventures.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-indigo-400" />
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+923001234567 or +971501234567"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                    Physical Address
                  </label>
                  <input
                    type="text"
                    placeholder="Industrial Zone, Floor 2"
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-indigo-400" />
                    Select Company *
                  </label>
                  <select
                    value={selectedTenantId}
                    required
                    onChange={(e) => setSelectedTenantId(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-2 py-2 text-xs text-slate-200 outline-none"
                  >
                    <option value="" className="bg-slate-950 text-slate-400">-- Choose Merchant Company --</option>
                    {getTenants().map(tenant => (
                      <option key={tenant.id} value={tenant.id} className="bg-slate-950 text-white">
                        {tenant.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-black py-2.5 px-4 rounded-xl text-xs transition-all uppercase tracking-wider cursor-pointer mt-1"
                >
                  ✓ Submit Registration
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomerRegister(false);
                      setError('');
                      setSuccess('');
                    }}
                    className="text-xs text-indigo-400 font-bold hover:underline cursor-pointer"
                  >
                    Already requested? Back to Login
                  </button>
                </div>
              </form>
            ) : (
              /* Customer Portal Form Group */
              <div className="space-y-4">
                {/* Sub tabs: Registered Client vs Unregistered Walk-in */}
                <div className="flex bg-slate-950/40 p-1 rounded-lg border border-slate-900 mb-4 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setUnregisteredMode(false);
                      setError('');
                    }}
                    className={`flex-1 py-1.5 rounded transition cursor-pointer ${
                      !unregisteredMode 
                        ? 'bg-slate-800 text-white font-black border border-slate-700' 
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🔐 Registered Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUnregisteredMode(true);
                      setError('');
                    }}
                    className={`flex-1 py-1.5 rounded transition cursor-pointer ${
                      unregisteredMode 
                        ? 'bg-slate-800 text-white font-black border border-slate-700' 
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🚶 Walk-In / Unregistered
                  </button>
                </div>

                {!unregisteredMode ? (
                  /* Customer Portal Email/Phone Access form */
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Google Sign-in for Customer Portal */}
                    <button
                      type="button"
                      onClick={handleGoogleAuth}
                      disabled={isGoogleLoading}
                      className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-2.5 transition shadow-md border border-slate-200 cursor-pointer disabled:opacity-60"
                    >
                      {isGoogleLoading ? (
                        <div className="w-4 h-4 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z" />
                          <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                        </svg>
                      )}
                      <span>
                        {isGoogleLoading
                          ? 'Connecting Google...'
                          : (lang === 'ur' ? 'گوگل اکاؤنٹ سے لاگ اِن کریں' : lang === 'ar' ? 'الدخول باستخدام Google' : 'Sign in with Google Account')}
                      </span>
                    </button>

                    <div className="relative flex py-1 items-center">
                      <div className="flex-grow border-t border-slate-800"></div>
                      <span className="flex-shrink mx-3 text-[10px] uppercase font-mono tracking-wider text-slate-500">
                        {lang === 'ur' ? 'یا ای میل / فون نمبر سے' : lang === 'ar' ? 'أو عبر البريد / الهاتف' : 'or enter email / phone'}
                      </span>
                      <div className="flex-grow border-t border-slate-800"></div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">
                        Registered Email or Phone Number *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-3 flex items-center">
                          <Phone className="w-4 h-4 text-indigo-400" />
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="E.g., finance@ventures.com or +971501234567"
                          value={customerInput}
                          onChange={(e) => setCustomerInput(e.target.value)}
                          className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full accent-gradient hover:opacity-90 text-white font-black py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-lg tracking-wider uppercase cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      Access Invoice Portal
                    </button>

                    <div className="flex flex-col gap-2 pt-1">
                      <div className="text-center text-xs">
                        <span className="text-slate-400">New Client? </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomerRegister(true);
                            setError('');
                            setSuccess('');
                          }}
                          className="text-indigo-400 font-black hover:underline cursor-pointer ml-1"
                        >
                          Register profile online
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-indigo-950/30 rounded-xl border border-indigo-900/30 text-[10px] text-indigo-300/80 leading-relaxed">
                      ℹ️ <strong>Demo Simulation Access</strong>:<br />
                      Login using Customer email or phone (e.g., <strong>billing@alkhaleej.ae</strong> or <strong>+971 4 394 1029</strong> loaded with invoices).
                    </div>
                  </form>
                ) : (
                  /* Walk-In / Unregistered Guest Invoice Look up Form */
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-indigo-400" />
                        Select Merchant Company *
                      </label>
                      <select
                        value={lookupTenantId}
                        required
                        onChange={(e) => setLookupTenantId(e.target.value)}
                        className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-3 py-2.5 text-xs text-slate-200 outline-none"
                      >
                        <option value="" className="bg-slate-950 text-slate-400">-- Choose Company --</option>
                        {getTenants().map(tenant => (
                          <option key={tenant.id} value={tenant.id} className="bg-slate-950 text-white">
                            {tenant.companyName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300 font-sans">
                        Invoice Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="E.g., INV-2026-1002"
                        value={lookupInvoiceNum}
                        onChange={(e) => setLookupInvoiceNum(e.target.value)}
                        className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-indigo-400" />
                        Your Manual WhatsApp Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="E.g., +971501234567"
                        value={lookupWhatsApp}
                        onChange={(e) => setLookupWhatsApp(e.target.value)}
                        className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-gradient-to-r from-emerald-600 to-indigo-600 hover:opacity-95 text-white font-black py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-lg tracking-wider uppercase cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      Verify & Access Invoice
                    </button>

                    <div className="p-2.5 bg-emerald-950/25 border border-emerald-900/30 text-[10px] text-emerald-300 leading-relaxed rounded-xl font-sans">
                      ℹ️ <strong>Quick Account Lookup</strong>:<br />
                      Quickly lookup walk-in billing records. We will authenticate your manual WhatsApp details dynamically of any system billings.
                    </div>
                  </form>
                )}
              </div>
            )
          ) : isForgotPassword ? (
            /* Easy Zero-OTP Forgot Password Flow (1-Click Google Verification + Admin Reset Request) */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (forgotLoading) return;
                if (forgotGoogleIdToken) {
                  handleSaveGoogleResetPassword();
                } else {
                  handleRequestAdminPasswordReset();
                }
              }}
              className="space-y-4 font-sans"
            >
              <div className="space-y-1.5 text-center">
                <span className="text-xs text-indigo-300 font-extrabold uppercase tracking-widest block bg-indigo-950/50 py-1.5 px-2 rounded-lg border border-indigo-500/30">
                  {lang === 'ur'
                    ? '🔑 آسان پاس ورڈ ری سیٹ (بغیر OTP)'
                    : lang === 'ar'
                    ? '🔑 إعادة تعيين كلمة المرور بسهولة'
                    : lang === 'bn'
                    ? '🔑 সহজ পাসওয়ার্ড রিসেট (OTP ছাড়া)'
                    : lang === 'hi'
                    ? '🔑 आसान पासवर्ड रीसेट (बिना OTP)'
                    : '🔑 Easy Password Reset (No OTP Needed)'}
                </span>
                <p className="text-[11px] text-slate-300 mt-1 leading-normal">
                  {forgotGoogleIdToken
                    ? lang === 'ur'
                      ? `تصدیق شدہ اکاؤنٹ (${forgotVerifiedEmail}) کے لیے اپنی مرضی کا نیا پاس ورڈ درج کریں۔`
                      : lang === 'ar'
                      ? `أدخل كلمة المرور الجديدة لحسابك الموثق (${forgotVerifiedEmail}).`
                      : lang === 'bn'
                      ? `যাচাইকৃত অ্যাকাউন্ট (${forgotVerifiedEmail})-এর জন্য নতুন পাসওয়ার্ড লিখুন।`
                      : lang === 'hi'
                      ? `सत्यापित खाते (${forgotVerifiedEmail}) के लिए नया पासवर्ड दर्ज करें।`
                      : `Create any new password for your verified account (${forgotVerifiedEmail}).`
                    : lang === 'ur'
                    ? 'اپنے Google اکاؤنٹ سے فوراً تصدیق کر کے نیا پاس ورڈ بنائیں، یا ایڈمن کو ری سیٹ کی درخواست بھیجیں۔'
                    : lang === 'ar'
                    ? 'تحقق فوراً عبر حساب Google لتعيين كلمة مرور جديدة، أو أرسل طلباً للمسؤول.'
                    : lang === 'bn'
                    ? 'Google অ্যাকাউন্ট দিয়ে যাচাই করে সাথে সাথে নতুন পাসওয়ার্ড সেট করুন, অথবা অ্যাডমিনকে অনুরোধ পাঠান।'
                    : lang === 'hi'
                    ? 'अपने Google खाते से तुरंत सत्यापित करके नया पासवर्ड बनाएं, या एडमिन को अनुरोध भेजें।'
                    : 'Verify in 1 click with Google to set a new password right away, or notify Super Admin to reset it for you.'}
                </p>
              </div>

              {forgotGoogleIdToken ? (
                /* Step after Google Verification: Create New Password directly */
                <div className="space-y-3 p-4 bg-emerald-950/25 border border-emerald-500/35 rounded-2xl">
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-emerald-500/20">
                    <span className="text-emerald-300 font-bold flex items-center gap-1.5 truncate max-w-[220px]">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      {forgotVerifiedEmail}
                    </span>
                    <button
                      type="button"
                      disabled={forgotLoading}
                      onClick={() => {
                        setForgotGoogleIdToken('');
                        setForgotVerifiedEmail('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                        setError('');
                        setSuccess('');
                      }}
                      className="text-slate-400 hover:text-white underline cursor-pointer text-[10px]"
                    >
                      {lang === 'ur' ? 'تبدیل کریں' : lang === 'ar' ? 'تغيير' : 'Change'}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-400" />
                      {lang === 'ur'
                        ? 'نیا پاس ورڈ (اپنی مرضی کا کوئی بھی)'
                        : lang === 'ar'
                        ? 'كلمة المرور الجديدة'
                        : lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড'
                        : lang === 'hi'
                        ? 'नया पासवर्ड'
                        : 'New Password (Any Password You Prefer)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        disabled={forgotLoading}
                        placeholder={lang === 'ur' ? 'نیا پاس ورڈ لکھیں...' : 'Enter new password...'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full bg-black/50 border border-white/10 focus:border-emerald-500/60 rounded-xl px-4 py-2.5 pr-10 text-sm text-white placeholder-slate-600 outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-emerald-400" />
                      {lang === 'ur'
                        ? 'نئے پاس ورڈ کی تصدیق کریں'
                        : lang === 'ar'
                        ? 'تأكيد كلمة المرور الجديدة'
                        : lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন'
                        : lang === 'hi'
                        ? 'नए पासवर्ड की पुष्टि करें'
                        : 'Confirm New Password'}
                    </label>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      disabled={forgotLoading}
                      placeholder={lang === 'ur' ? 'دوبارہ نیا پاس ورڈ لکھیں...' : 'Confirm new password...'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="w-full bg-black/50 border border-white/10 focus:border-emerald-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {forgotLoading
                        ? lang === 'ur' ? 'محفوظ ہو رہا ہے...' : 'Saving...'
                        : lang === 'ur'
                        ? 'نیا پاس ورڈ محفوظ کریں'
                        : lang === 'ar'
                        ? 'حفظ كلمة المرور الجديدة'
                        : lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড সেভ করুন'
                        : lang === 'hi'
                        ? 'नया पासवर्ड सेव करें'
                        : 'Save New Password'}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Method 1: Instant 1-Click Google Verification (No OTP needed) */}
                  <div className="p-3.5 bg-indigo-950/40 border border-indigo-500/35 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-indigo-200 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        {lang === 'ur'
                          ? 'فوری طریقہ (Gmail / Google اکاؤنٹ)'
                          : lang === 'ar'
                          ? 'الطريقة الفورية (حساب Google)'
                          : lang === 'bn'
                          ? 'তাৎক্ষণিক উপায় (Google অ্যাকাউন্ট)'
                          : lang === 'hi'
                          ? 'तुरंत तरीका (Google खाता)'
                          : 'Instant Self-Reset (Google Account)'}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                        {lang === 'ur' ? 'بغیر OTP' : 'No OTP'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={forgotLoading}
                      onClick={handleGoogleVerifyForReset}
                      className="w-full bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path fill="#EA4335" d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.7 0 3.99 2.47 2.18 6.07l3.66 2.84c.87-2.6 3.3-4.41 6.16-4.41z" />
                        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.89 3c2.28-2.1 3.53-5.2 3.53-8.82z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.89-3c-1.08.72-2.45 1.16-4.04 1.16-2.86 0-5.29-1.81-6.16-4.41H2.18v2.84C3.99 21.53 7.7 24 12 24z" />
                      </svg>
                      <span>
                        {forgotLoading
                          ? lang === 'ur' ? 'تصدیق ہو رہی ہے...' : 'Verifying...'
                          : lang === 'ur'
                          ? 'Google سے تصدیق کر کے نیا پاس ورڈ بنائیں'
                          : lang === 'ar'
                          ? 'التحقق عبر Google وتعيين كلمة مرور جديدة'
                          : lang === 'bn'
                          ? 'Google দিয়ে যাচাই করে নতুন পাসওয়ার্ড দিন'
                          : lang === 'hi'
                          ? 'Google से सत्यापित करके नया पासवर्ड बनाएं'
                          : 'Verify with Google & Set New Password'}
                      </span>
                    </button>
                  </div>

                  {/* Divider */}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-slate-800" />
                    <span className="shrink mx-3 text-[10px] font-bold uppercase text-slate-500">
                      {lang === 'ur' ? 'یا ایڈمن سے ری سیٹ کروائیں' : lang === 'ar' ? 'أو طلب من المسؤول' : 'OR Request Admin Reset'}
                    </span>
                    <div className="flex-grow border-t border-slate-800" />
                  </div>

                  {/* Method 2: Non-Google Email / Phone — Direct Request to Super Admin Inbox */}
                  <div className="space-y-2.5 p-3.5 bg-slate-900/60 border border-slate-800 rounded-2xl">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-indigo-400" />
                        {lang === 'ur'
                          ? 'رجسٹرڈ ای میل یا فون نمبر'
                          : lang === 'ar'
                          ? 'البريد الإلكتروني أو رقم الهاتف المسجل'
                          : lang === 'bn'
                          ? 'নিবন্ধিত ইমেল বা ফোন নম্বর'
                          : lang === 'hi'
                          ? 'पंजीकृत ईमेल या फ़ोन नंबर'
                          : 'Registered Email or Phone Number'}
                      </label>
                      <input
                        type="text"
                        required
                        disabled={forgotLoading}
                        placeholder={
                          lang === 'ur'
                            ? 'مثال: user@business.com یا +923001234567'
                            : 'E.g., user@business.com or +923001234567'
                        }
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 focus:border-indigo-500/60 rounded-xl px-4 py-2 text-sm text-white placeholder-slate-600 outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-400">
                        {lang === 'ur'
                          ? 'رابطہ نمبر یا پیغام (اختیاری)'
                          : lang === 'ar'
                          ? 'رقم التواصل أو ملاحظة (اختياري)'
                          : 'WhatsApp / Contact Note (Optional)'}
                      </label>
                      <input
                        type="text"
                        disabled={forgotLoading}
                        placeholder={
                          lang === 'ur'
                            ? 'مثال: WhatsApp +92300... پر نیا پاس ورڈ بتا دیں'
                            : 'E.g., Send new password to my WhatsApp...'
                        }
                        value={forgotAdminNote}
                        onChange={(e) => setForgotAdminNote(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 focus:border-indigo-500/60 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 outline-none transition-all"
                      />
                    </div>

                    {adminResetSentInfo && (
                      <div className="p-2.5 bg-emerald-950/35 border border-emerald-500/35 rounded-xl text-[11px] text-emerald-200 leading-relaxed">
                        {lang === 'ur'
                          ? `📩 آپ کی درخواست (${adminResetSentInfo}) سپر ایڈمن ان باکس میں پہنچ چکی ہے۔`
                          : `📩 Reset request for ${adminResetSentInfo} is now in Super Admin Inbox.`}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {forgotLoading
                          ? lang === 'ur' ? 'بھیجا جا رہا ہے...' : 'Sending...'
                          : lang === 'ur'
                          ? 'سپر ایڈمن کو ری سیٹ درخواست بھیجیں'
                          : lang === 'ar'
                          ? 'إرسال طلب إعادة التعيين للمسؤول'
                          : lang === 'bn'
                          ? 'অ্যাডমিনকে রিসেট অনুরোধ পাঠান'
                          : lang === 'hi'
                          ? 'एडमिन को रीसेट अनुरोध भेजें'
                          : 'Request Admin Password Reset'}
                      </span>
                    </button>
                  </div>
                </>
              )}

              {/* Back to Login Button */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={forgotLoading}
                  onClick={() => resetForgotFlow(true)}
                  className="w-full px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition tracking-wider cursor-pointer"
                >
                  {lang === 'ur' ? '← واپس لاگ ان اسکرین' : lang === 'ar' ? '← العودة لتسجيل الدخول' : '← Back to Login'}
                </button>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-2.5 rounded-lg text-[10px] text-indigo-400 mt-2 font-mono leading-relaxed text-center">
                📞 Need help? Contact Super Admin Irfan directly at: 
                <a href="mailto:irfanksaeed@gmail.com" className="hover:underline font-bold text-white block mt-0.5">irfanksaeed@gmail.com</a>
              </div>
            </form>
          ) : (
            /* Staff Merchant registration/login form */
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* VIP Custom Invite Pre-Approved Banner */}
              {activeInvite && (
                <div className="bg-gradient-to-r from-amber-950/60 via-indigo-950/60 to-amber-950/60 border border-amber-500/40 p-3.5 rounded-2xl space-y-2.5 shadow-lg animate-fadeIn text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-sm">🌟</span>
                    <span className="text-xs font-black text-amber-300 font-mono tracking-wider uppercase">
                      VIP Super Admin Invitation Link
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    You are invited by Super Admin Irfan Saeed. Allotted Time / مقررہ وقت:{' '}
                    <strong className="text-amber-400 font-mono">{activeInvite.durationLabel}</strong>
                    {activeInvite.allowedHoursStart && activeInvite.allowedHoursEnd && (
                      <span className="block text-cyan-300 font-mono text-[10px] mt-0.5">
                        🕒 Daily Hours: {activeInvite.allowedHoursStart} - {activeInvite.allowedHoursEnd}
                      </span>
                    )}
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 font-bold font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Instant Pre-Approved Activation • No Wait Required</span>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const company = companyName || activeInvite.companyName || 'Business Enterprise';
                      const mail = email || activeInvite.email;
                      const phone = tenantPhone || activeInvite.phone || '';

                      const newTenant: UserTenant = {
                        id: 'tenant-' + Math.random().toString(36).substring(2, 9),
                        email: mail,
                        passwordSha: password || 'biz123',
                        companyName: company,
                        phone: phone.trim(),
                        currency: currency || 'USD',
                        language: lang,
                        taxRate: 5,
                        invoicePrefix: 'INV-',
                        invoiceNotes: 'Prepared under standard company operational terms and conditions.',
                        subscriptionExpiry: activeInvite.expiresAt,
                        allowedHoursStart: activeInvite.allowedHoursStart,
                        allowedHoursEnd: activeInvite.allowedHoursEnd,
                        isApproved: true,
                        isActive: true,
                        subscriptionStatus: 'active'
                      };

                      const regResult = registerTenant(newTenant, true);
                      if (regResult.success) {
                        const createdTenant = regResult.createdTenant || newTenant;
                        const summary = getTenantAccessTimeSummary(createdTenant);
                        claimCustomInvite(activeInvite.id, createdTenant.id);
                        logAccess('merchant', createdTenant.id, createdTenant.companyName, createdTenant.email, 'Claimed VIP invitation via 1-Click Launch');
                        await pushServerSync().catch(() => {});
                        setSuccess(`🎉 VIP Workspace Activated! Allotted Time: ${summary.remainingText}. Launching dashboard...`);
                        setTimeout(() => {
                          setActiveUser(createdTenant);
                          onAuthSuccess(createdTenant);
                        }, 600);
                      } else {
                        const existing = getTenants().find(t => t.email.toLowerCase() === mail.toLowerCase());
                        if (existing && !isSuperAdminEmail(existing.email)) {
                          const activatedExisting: UserTenant = {
                            ...existing,
                            isApproved: true,
                            isActive: true,
                            subscriptionStatus: 'active',
                            subscriptionExpiry: activeInvite.expiresAt ?? existing.subscriptionExpiry,
                            allowedHoursStart: activeInvite.allowedHoursStart ?? existing.allowedHoursStart,
                            allowedHoursEnd: activeInvite.allowedHoursEnd ?? existing.allowedHoursEnd,
                          };
                          adminUpdateTenant(activatedExisting);
                          claimCustomInvite(activeInvite.id, activatedExisting.id);
                          setActiveUser(activatedExisting);
                          onAuthSuccess(activatedExisting);
                        } else {
                          setError(regResult.error || 'Please complete the form below to enter.');
                        }
                      }
                    }}
                    className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer transition active:scale-[0.98]"
                  >
                    <Zap className="w-4 h-4 fill-current text-amber-300" />
                    <span>1-Click Launch VIP Workspace Now →</span>
                  </button>
                </div>
              )}

              {/* Google Account Authentication Button (Available in standard login/register/invite) */}
              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={isGoogleLoading}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-2.5 transition shadow-md border border-slate-200 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
              >
                {isGoogleLoading ? (
                  <div className="w-4 h-4 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                  </svg>
                )}
                <span>
                  {isGoogleLoading
                    ? 'Connecting Google...'
                    : isLogin
                      ? (lang === 'ur' ? 'گوگل اکاؤنٹ سے لاگ اِن کریں' : lang === 'ar' ? 'تسجيل الدخول باستخدام Google' : 'Continue with Google')
                      : (lang === 'ur' ? 'گوگل اکاؤنٹ سے رجسٹریشن کریں' : lang === 'ar' ? 'التسجيل باستخدام Google' : 'Sign up with Google')}
                </span>
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-800"></div>
                <span className="flex-shrink mx-3 text-[10px] uppercase font-mono tracking-wider text-slate-500">
                  {lang === 'ur' ? 'یا لاگ اِن کی تفصیلات درج کریں' : lang === 'ar' ? 'أو أدخل بيانات الدخول' : 'or continue with credentials'}
                </span>
                <div className="flex-grow border-t border-slate-800"></div>
              </div>

              {!isLogin && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-indigo-400" />
                    {t.companyName}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Apex Retail Corp"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-indigo-400" />
                  {isLogin ? (lang === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف *' : 'Email or Phone Number *') : (lang === 'ar' ? 'البريد الإلكتروني *' : 'Email Address *')}
                </label>
                <input
                  type={isLogin ? "text" : "email"}
                  required
                  placeholder={isLogin ? (lang === 'ar' ? 'أدخل البريد الإلكتروني أو رقم الهاتف' : 'Enter email or phone number...') : "CEO@business.com"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>

              {!isLogin && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-indigo-400" />
                    {lang === 'ar' ? 'رقم الهاتف / الجوال *' : 'Mobile / Phone Number *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+923001234567 or +971501234567"
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                  />
                </div>
              )}

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-indigo-400" />
                    {t.password}
                  </label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForgotFlow(false);
                        if (email.trim()) setForgotEmail(email.trim());
                        setIsForgotPassword(true);
                      }}
                      className="text-[11px] text-indigo-400 font-medium hover:underline hover:text-indigo-300 cursor-pointer outline-none"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                />
              </div>

              {!isLogin && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-indigo-400" />
                      {t.confirmPassword}
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-indigo-400" />
                        {t.currency}
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as Currency)}
                        className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-2.5 py-2 text-xs text-white outline-none transition-all"
                      >
                        <option value="USD" className="bg-slate-950">USD ($)</option>
                        <option value="AED" className="bg-slate-950">AED (د.إ)</option>
                        <option value="PKR" className="bg-slate-950">PKR (Rs)</option>
                        <option value="INR" className="bg-slate-950">INR (₹)</option>
                        <option value="SAR" className="bg-slate-950">SAR (ر.س)</option>
                        <option value="EUR" className="bg-slate-950">EUR (€)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-indigo-400" />
                        {t.language}
                      </label>
                      <select
                        value={lang}
                        onChange={(e) => handleLanguageSelect(e.target.value as Language)}
                        className="w-full bg-black/40 border border-white/5 focus:border-indigo-500/60 rounded-xl px-2.5 py-2 text-xs text-white outline-none transition-all"
                      >
                        {LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code} className="bg-slate-950">
                            {opt.flag} {opt.nativeName} ({opt.name})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                className="w-full accent-gradient hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-all active:scale-[0.98] shadow-lg shadow-indigo-950/30 mt-2 cursor-pointer"
              >
                {isLogin ? t.signIn : t.signUp}
              </button>
            </form>
          )}

          {/* Toggle Button */}
          {loginMode === 'staff' && !isForgotPassword && (
            <div className="mt-6 text-center text-xs text-slate-400 font-sans">
              <span>{isLogin ? t.noAccount : t.alreadyHaveAccount} </span>
              <button
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError('');
                }}
                className="text-indigo-400 font-bold hover:underline ml-1 cursor-pointer focus:outline-none"
              >
                {isLogin ? t.signUp : t.signIn}
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Footer copyright */}
      <div className="text-center text-[10px] text-slate-500 max-w-sm mx-auto w-full mt-4">
        © 2026 OmniSuite. Secure segregated business workspace.
      </div>
    </div>
  );
}
