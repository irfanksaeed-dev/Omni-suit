import { UserTenant, Customer, Product, Invoice, Sale, Expense, DashboardStats, AccessLog, ChatMessage, ActiveSession, PurchaseRecord, CustomerPayment, CustomerReturn, CustomInvite, PaymentInstallment } from './types';

// Multi-tenant Local Database Engine
const KEYS = {
  TENANTS: 'biz_suite_tenants',
  ACTIVE_USER: 'biz_suite_active_user',
  CUSTOMERS: 'biz_suite_customers',
  PRODUCTS: 'biz_suite_products',
  INVOICES: 'biz_suite_invoices',
  SALES: 'biz_suite_sales',
  EXPENSES: 'biz_suite_expenses',
  ACCESS_LOGS: 'biz_suite_access_logs',
  SUPPORT_CHATS: 'biz_suite_support_chats',
  ACTIVE_SESSIONS: 'biz_suite_active_sessions',
  PURCHASES: 'biz_suite_purchases',
  CUSTOMER_PAYMENTS: 'biz_suite_customer_payments',
  CUSTOMER_RETURNS: 'biz_suite_customer_returns',
  CUSTOM_INVITES: 'biz_suite_custom_invites',
};

const memoryStorageFallback = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    }
  } catch {
    // Restricted iframe / incognito SecurityError fallback
  }
  return memoryStorageFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  memoryStorageFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore SecurityError / QuotaExceededError so app keeps running cleanly
  }
}

function safeRemoveItem(key: string): void {
  memoryStorageFallback.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore SecurityError
  }
}

export const SUPER_ADMIN_EMAIL = 'irfanksaeed@gmail.com';

export function isSuperAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

// Seed initial Demo Tenant if nothing exists
export function initializeDatabase() {
  let tenants = getTenants();
  let tenantsModified = false;

  // Enforce strict Super Admin role isolation (only irfanksaeed@gmail.com may hold role === 'admin')
  tenants = tenants.map(t => {
    if (!t) return t;
    const desiredRole: 'admin' | 'user' = isSuperAdminEmail(t.email) ? 'admin' : 'user';
    if (t.role !== desiredRole) {
      tenantsModified = true;
      return stampUpdated({ ...t, role: desiredRole }, t);
    }
    return t;
  });

  // Ensure tenant-demo ALWAYS exists as a standard sandbox tenant (never admin)
  const hasDemo = tenants.some(t => t && (t.id === 'tenant-demo' || (t.email || '').toLowerCase() === 'demo@business.com'));
  if (!hasDemo) {
    const demoTenant: UserTenant = {
      id: 'tenant-demo',
      email: 'demo@business.com',
      passwordSha: 'demo123',
      companyName: 'Apex Enterprise Solutions',
      currency: 'USD',
      language: 'en',
      taxRate: 15,
      taxNumber: 'TRN-98471920',
      phone: '+1 (555) 304-2094',
      address: '742 Evergreen Terrace, Sector 4, Silicon Valley, CA',
      invoicePrefix: 'INV-',
      invoiceNotes: 'Thank you for your business. Payment is due within 15 days via wire transfer to Bank Account IBAN US993881023.',
      role: 'user',
      isActive: true,
      isApproved: true,
      subscriptionStatus: 'active',
      subscriptionExpiry: '2027-12-31',
      createdAt: '2026-01-01'
    };
    tenants.unshift(demoTenant);
    tenantsModified = true;
  }

  // Ensure Apex Enterprise Solutions has active sample demo records seeded (unless explicitly reset by user)
  const resetMapStr = safeGetItem('biz_suite_tenant_resets');
  let resetMap: Record<string, number> = {};
  try {
    if (resetMapStr) resetMap = JSON.parse(resetMapStr) || {};
  } catch {}
  const currentDemoCustomers = getCustomers('tenant-demo');
  if (currentDemoCustomers.length === 0 && !resetMap['tenant-demo']) {
    seedDemoDataForTenant('tenant-demo');
  }

  // Ensure high-critical super admin irfanksaeed@gmail.com has a master admin account
  const irfanEmail = SUPER_ADMIN_EMAIL;
  const hasIrfan = tenants.some(t => t && (t.email || '').toLowerCase() === irfanEmail);
  if (!hasIrfan) {
    const irfanTenant: UserTenant = {
      id: 'tenant-irfan',
      email: irfanEmail,
      passwordSha: 'irfan123', // memorable default password
      companyName: 'Unified Global Administration',
      currency: 'AED',
      language: 'en',
      taxRate: 5,
      taxNumber: 'TRN-ADM-97100',
      phone: '+971 50 123 4567',
      address: 'Global Admin Center Office, Burj Khalifa Sector, Dubai, UAE',
      invoicePrefix: 'SYS-',
      invoiceNotes: 'Master Super Administrator Account.',
      role: 'admin',
      isActive: true,
      isApproved: true,
      subscriptionStatus: 'active',
      subscriptionExpiry: '2035-12-31',
      createdAt: '2026-05-26'
    };
    tenants.push(irfanTenant);
    tenantsModified = true;
  }

  if (tenantsModified) {
    safeSetItem(KEYS.TENANTS, JSON.stringify(tenants));
  }

  // Preserve approval flags so Super Admin maintains full review authority over all registrations
}

function getStorageArray<T>(key: string): T[] {
  try {
    const data = safeGetItem(key);
    if (!data) return [];
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn(`Corrupted local storage array for "${key}", resetting cleanly:`, err);
    safeRemoveItem(key);
    return [];
  }
}

function getApiUrl(path: string): string {
  let origin = '';
  try {
    if (typeof window !== 'undefined' && window.location) {
      origin = window.location.origin;
      if (origin === 'null' || !origin) {
        const url = new URL(window.location.href);
        if (url.origin && url.origin !== 'null') {
          origin = url.origin;
        }
      }
    }
  } catch (e) {
    // ignore
  }
  return (origin && origin !== 'null') ? `${origin}${path}` : path;
}

const ALL_SYNC_KEYS = [
  'biz_suite_tenants',
  'biz_suite_customers',
  'biz_suite_products',
  'biz_suite_invoices',
  'biz_suite_sales',
  'biz_suite_expenses',
  'biz_suite_access_logs',
  'biz_suite_support_chats',
  'biz_suite_active_sessions',
  'biz_suite_purchases',
  'biz_suite_customer_payments',
  'biz_suite_customer_returns',
  'biz_suite_custom_invites',
  'biz_suite_tenant_resets',
  'biz_suite_deleted_ids',
  'biz_suite_require_admin_approval'
];

const ARRAY_SYNC_KEYS = [
  'biz_suite_tenants',
  'biz_suite_customers',
  'biz_suite_products',
  'biz_suite_invoices',
  'biz_suite_sales',
  'biz_suite_expenses',
  'biz_suite_access_logs',
  'biz_suite_support_chats',
  'biz_suite_active_sessions',
  'biz_suite_purchases',
  'biz_suite_customer_payments',
  'biz_suite_customer_returns',
  'biz_suite_custom_invites'
];

interface DeletedRegistry {
  records: Record<string, Record<string, number>>;
  clearedLogsAt?: number;
}

function getDeletedRegistry(): DeletedRegistry {
  try {
    const raw = safeGetItem('biz_suite_deleted_ids');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
          clearedLogsAt: parsed.clearedLogsAt ? Number(parsed.clearedLogsAt) : undefined
        };
      }
    }
  } catch {}
  return { records: {} };
}

function recordTombstones(storageKey: string, ids: string[]): void {
  if (!ids || ids.length === 0) return;
  try {
    const reg = getDeletedRegistry();
    if (!reg.records[storageKey]) reg.records[storageKey] = {};
    const now = Date.now();
    ids.forEach(id => {
      if (id) reg.records[storageKey][id] = now;
    });
    // Trim old keys > 1500 entries
    const entries = Object.entries(reg.records[storageKey]);
    if (entries.length > 1500) {
      entries.sort((a, b) => b[1] - a[1]);
      reg.records[storageKey] = Object.fromEntries(entries.slice(0, 1500));
    }
    safeSetItem('biz_suite_deleted_ids', JSON.stringify(reg));
  } catch {}
}

function recordClearedAccessLogs(): void {
  try {
    const reg = getDeletedRegistry();
    reg.clearedLogsAt = Date.now();
    safeSetItem('biz_suite_deleted_ids', JSON.stringify(reg));
  } catch {}
}

function stampUpdated<T extends Record<string, any>>(item: T, prevItem?: Record<string, any>): T {
  const prevMs = prevItem ? getItemTimestampMs(prevItem) : 0;
  const currentMs = getItemTimestampMs(item);
  const nextMs = Math.max(Date.now(), prevMs + 1000, currentMs + 1);
  return {
    ...item,
    updatedAt: new Date(nextMs).toISOString()
  };
}

function getRecordId(item: any): string | null {
  if (!item || typeof item !== 'object') return null;
  return item.id || (item.userId ? `${item.userId}-${item.email}` : null);
}

function getItemTimestampMs(item: any): number {
  const raw = item?.updatedAt || item?.lastActiveTime || item?.createdAt || item?.timestamp || '';
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function buildSyncPayload(): { dbData: Record<string, any>; headers: Record<string, string> } {
  const dbData: Record<string, any> = {};
  ALL_SYNC_KEYS.forEach(key => {
    const val = safeGetItem(key);
    if (val !== null) {
      try {
        dbData[key] = JSON.parse(val);
      } catch (e) {
        if (key === 'biz_suite_require_admin_approval') {
          dbData[key] = val;
        } else {
          console.error('JSON parse fail for key', key, e);
        }
      }
    }
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  try {
    const activeUser = getActiveUser();
    const isAdminUser = !!activeUser && isSuperAdminEmail(activeUser.email);
    let isImpersonatingAdmin = false;
    if (!isAdminUser) {
      const origRaw = safeGetItem('biz_suite_original_admin');
      if (origRaw) {
        const orig = JSON.parse(origRaw);
        if (orig && isSuperAdminEmail(orig.email)) {
          isImpersonatingAdmin = true;
        }
      }
    }
    if (isAdminUser || isImpersonatingAdmin) {
      headers['x-caller-role'] = 'admin';
      headers['x-caller-email'] = SUPER_ADMIN_EMAIL;
    }
  } catch {}

  return { dbData, headers };
}

let activePushPromise: Promise<void> | null = null;
let pendingResyncAfterPush = false;
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let hasUnsyncedChanges = false;

export async function pushServerSync(): Promise<void> {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = null;
  }
  if (activePushPromise) {
    pendingResyncAfterPush = true;
    return activePushPromise;
  }

  hasUnsyncedChanges = false;
  activePushPromise = (async () => {
    try {
      const { dbData, headers } = buildSyncPayload();
      const res = await fetch(getApiUrl('/api/db'), {
        method: 'POST',
        headers,
        body: JSON.stringify(dbData)
      });
      if (!res.ok) {
        hasUnsyncedChanges = true;
        console.warn('POST sync returned non-ok status:', res.status);
      }
    } catch (err: any) {
      hasUnsyncedChanges = true;
      console.warn('Background cloud database synchronization is currently offline: local storage is functioning correctly.', err.message || err);
    } finally {
      activePushPromise = null;
      if (pendingResyncAfterPush) {
        pendingResyncAfterPush = false;
        pushServerSync().catch(() => {});
      }
    }
  })();

  return activePushPromise;
}

export function flushServerSyncKeepalive(): void {
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = null;
    hasUnsyncedChanges = true;
  }
  if (!hasUnsyncedChanges) return;
  hasUnsyncedChanges = false;
  try {
    const { dbData, headers } = buildSyncPayload();
    fetch(getApiUrl('/api/db'), {
      method: 'POST',
      headers,
      body: JSON.stringify(dbData),
      keepalive: true
    }).catch(() => {});
  } catch {}
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => flushServerSyncKeepalive());
  window.addEventListener('beforeunload', () => flushServerSyncKeepalive());
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushServerSyncKeepalive();
      }
    });
  }
}

export function triggerServerSync(): void {
  hasUnsyncedChanges = true;
  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer);
  }
  syncDebounceTimer = setTimeout(() => {
    syncDebounceTimer = null;
    pushServerSync().catch(err => {
      console.warn('Global trigger sync failed to execute context:', err);
    });
  }, 350);
}

export function mergeCloudStateIntoLocal(cloudDb: Record<string, any>): boolean {
  if (!cloudDb || typeof cloudDb !== 'object') return false;

  // 1. Merge tenant reset timestamps
  const cloudResets: Record<string, number> =
    cloudDb.biz_suite_tenant_resets && typeof cloudDb.biz_suite_tenant_resets === 'object'
      ? cloudDb.biz_suite_tenant_resets
      : {};
  let mergedResets: Record<string, number> = { ...cloudResets };
  try {
    const localResetsStr = safeGetItem('biz_suite_tenant_resets');
    const localResets = localResetsStr ? JSON.parse(localResetsStr) : {};
    for (const [tid, ts] of Object.entries(localResets)) {
      mergedResets[tid] = Math.max(Number(mergedResets[tid] || 0), Number(ts || 0));
    }
    safeSetItem('biz_suite_tenant_resets', JSON.stringify(mergedResets));
  } catch {}

  // 2. Merge deletion tombstones
  const localDeleted = getDeletedRegistry();
  const cloudDeletedRaw = cloudDb.biz_suite_deleted_ids;
  const cloudDeleted: DeletedRegistry =
    cloudDeletedRaw && typeof cloudDeletedRaw === 'object'
      ? {
          records: cloudDeletedRaw.records && typeof cloudDeletedRaw.records === 'object' ? cloudDeletedRaw.records : {},
          clearedLogsAt: cloudDeletedRaw.clearedLogsAt ? Number(cloudDeletedRaw.clearedLogsAt) : undefined
        }
      : { records: {} };

  const mergedDeleted: DeletedRegistry = { records: {} };
  const allDelKeys = new Set([...Object.keys(localDeleted.records), ...Object.keys(cloudDeleted.records)]);
  for (const k of allDelKeys) {
    const combined: Record<string, number> = { ...(cloudDeleted.records[k] || {}) };
    for (const [id, ts] of Object.entries(localDeleted.records[k] || {})) {
      combined[id] = Math.max(Number(combined[id] || 0), Number(ts || 0));
    }
    if (Object.keys(combined).length > 0) mergedDeleted.records[k] = combined;
  }
  const maxCleared = Math.max(localDeleted.clearedLogsAt || 0, cloudDeleted.clearedLogsAt || 0);
  if (maxCleared > 0) mergedDeleted.clearedLogsAt = maxCleared;
  safeSetItem('biz_suite_deleted_ids', JSON.stringify(mergedDeleted));

  let hasNewLocalChanges =
    JSON.stringify(mergedDeleted) !== JSON.stringify(cloudDeleted) ||
    JSON.stringify(mergedResets) !== JSON.stringify(cloudResets);

  // 3. Merge scalar approval setting
  if (cloudDb.biz_suite_require_admin_approval !== undefined && safeGetItem('biz_suite_require_admin_approval') === null) {
    safeSetItem('biz_suite_require_admin_approval', String(cloudDb.biz_suite_require_admin_approval));
  }

  const isDeletedOrStale = (key: string, item: any): boolean => {
    if (!item) return true;
    if (key === 'biz_suite_access_logs' && mergedDeleted.clearedLogsAt) {
      const ts = item.timestamp ? Date.parse(item.timestamp) : 0;
      if (!ts || Number.isNaN(ts) || ts <= mergedDeleted.clearedLogsAt) return true;
    }
    const id = getRecordId(item);
    if (id && mergedDeleted.records[key]?.[id]) {
      const deletedAt = Number(mergedDeleted.records[key][id]);
      const itemTs = getItemTimestampMs(item);
      if (!itemTs || deletedAt >= itemTs) return true;
    }
    if (
      key !== 'biz_suite_tenants' &&
      key !== 'biz_suite_access_logs' &&
      key !== 'biz_suite_support_chats' &&
      key !== 'biz_suite_active_sessions' &&
      key !== 'biz_suite_custom_invites'
    ) {
      const tid = item.tenantId;
      if (tid && mergedResets[tid]) {
        const itemTs = getItemTimestampMs(item);
        if (!itemTs || itemTs <= Number(mergedResets[tid])) return true;
      }
    }
    return false;
  };

  // 4. Merge array collections preserving newer edits & avoiding resurrection of deleted records
  ARRAY_SYNC_KEYS.forEach(key => {
    const cloudArr = Array.isArray(cloudDb[key]) ? cloudDb[key] : [];
    const localStr = safeGetItem(key);
    let localArr: any[] = [];
    if (localStr) {
      try {
        const parsed = JSON.parse(localStr);
        if (Array.isArray(parsed)) localArr = parsed;
      } catch {}
    }

    if (cloudArr.length === 0 && localArr.length === 0) return;

    const map = new Map<string, any>();
    cloudArr.forEach((item: any) => {
      if (!isDeletedOrStale(key, item)) {
        const id = getRecordId(item);
        if (id) map.set(id, item);
      }
    });

    localArr.forEach((item: any) => {
      if (isDeletedOrStale(key, item)) return;
      const id = getRecordId(item);
      if (!id) return;
      const cloudExisting = map.get(id);
      if (!cloudExisting) {
        map.set(id, item);
        hasNewLocalChanges = true;
      } else {
        const localTs = getItemTimestampMs(item);
        const cloudTs = getItemTimestampMs(cloudExisting);
        if (localTs > cloudTs) {
          map.set(id, { ...cloudExisting, ...item });
          hasNewLocalChanges = true;
        }
      }
    });

    let merged = Array.from(map.values());
    if (key === 'biz_suite_tenants') {
      merged = merged.map((t: any) => ({
        ...t,
        role: isSuperAdminEmail(t?.email) ? 'admin' : 'user',
      }));
    } else if (key === 'biz_suite_access_logs') {
      merged.sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0));
      merged = merged.slice(0, 200);
    }
    safeSetItem(key, JSON.stringify(merged));
  });

  return hasNewLocalChanges;
}

export async function pullServerSync(force: boolean = false): Promise<void> {
  try {
    if (hasUnsyncedChanges || syncDebounceTimer !== null || activePushPromise !== null) {
      await pushServerSync().catch(() => {});
    }
    const endpoint = force ? '/api/db?force=1' : '/api/db';
    const res = await fetch(getApiUrl(endpoint));
    if (res.ok) {
      const cloudDb = await res.json();
      const hasNewLocalRecords = mergeCloudStateIntoLocal(cloudDb);
      if (hasNewLocalRecords) {
        pushServerSync().catch(() => {});
      }
      notifyDbUpdate();
    } else {
      console.warn('Cloud database pull responded with non-ok status code:', res.status);
    }
  } catch (err: any) {
    console.warn('Network offline or server database pull is currently unavailable. Operating on browser local storage fallback:', err.message || err);
  }
}

let notifyDbUpdateTimer: any = null;
export function notifyDbUpdate(): void {
  if (typeof window !== 'undefined') {
    if (notifyDbUpdateTimer) {
      clearTimeout(notifyDbUpdateTimer);
    }
    notifyDbUpdateTimer = setTimeout(() => {
      notifyDbUpdateTimer = null;
      window.dispatchEvent(new CustomEvent('db-update'));
    }, 0);
  }
}

function setStorageArray<T>(key: string, data: T[]): void {
  safeSetItem(key, JSON.stringify(data));
  triggerServerSync();
  notifyDbUpdate();
}

// Access Logs
export function getAccessLogs(): AccessLog[] {
  return getStorageArray<AccessLog>(KEYS.ACCESS_LOGS);
}

export function logAccess(
  type: 'merchant' | 'customer',
  targetId: string,
  name: string,
  email: string,
  action: string
): void {
  try {
    const logs = getAccessLogs();
    const newLog: AccessLog = {
      id: 'log-' + Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString(),
      type,
      targetId,
      name,
      email,
      action,
      userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : undefined
    };
    
    // Maintain a maximum of 200 logs for display to avoid storage bloat
    const updated = [newLog, ...logs].slice(0, 200);
    setStorageArray(KEYS.ACCESS_LOGS, updated);
  } catch (err) {
    console.error('Failed to append access log', err);
  }
}

export function clearAccessLogs(): void {
  recordClearedAccessLogs();
  setStorageArray(KEYS.ACCESS_LOGS, []);
}

export function logTenantAction(tenantId: string, action: string): void {
  try {
    const tenants = getTenants();
    const tenant = tenants.find(t => t.id === tenantId);
    if (tenant) {
      logAccess('merchant', tenantId, tenant.companyName, tenant.email, action);
    } else {
      const customers = getCustomersGlobal();
      const customer = customers.find(c => c.id === tenantId);
      if (customer) {
        logAccess('customer', tenantId, customer.name, customer.email, action);
      } else {
        logAccess('merchant', tenantId, 'System Operator', 'operator@business.com', action);
      }
    }
  } catch (err) {
    console.error('Failed to log tenant action', err);
  }
}

export function adminToggleCustomerBlockGlobal(customerId: string): boolean {
  const allCustomers = getCustomersGlobal();
  const index = allCustomers.findIndex(c => c.id === customerId);
  if (index !== -1) {
    const prev = allCustomers[index];
    const cust = stampUpdated({ ...prev, isBlocked: !prev.isBlocked }, prev);
    allCustomers[index] = cust;
    setStorageArray(KEYS.CUSTOMERS, allCustomers);
    logAccess('customer', cust.id, cust.name, cust.email || 'None', `Super Admin ${cust.isBlocked ? 'blocked' : 'unblocked'} customer portal access`);
    pushServerSync().catch(() => {});
    return cust.isBlocked || false;
  }
  return false;
}

export function adminToggleCustomerApprovalGlobal(customerId: string): boolean {
  const allCustomers = getCustomersGlobal();
  const index = allCustomers.findIndex(c => c.id === customerId);
  if (index !== -1) {
    const current = allCustomers[index];
    const cust = stampUpdated({ ...current, isApproved: current.isApproved !== false ? false : true }, current);
    allCustomers[index] = cust;
    setStorageArray(KEYS.CUSTOMERS, allCustomers);
    logAccess('customer', cust.id, cust.name, cust.email || 'None', `Super Admin ${cust.isApproved ? 'approved' : 'revoked approval for'} customer account`);
    pushServerSync().catch(() => {});
    return cust.isApproved || false;
  }
  return false;
}

export function isCustomerAccessExpired(customer: Customer): boolean {
  if (!customer.accessExpiresAt) return false;
  const expMs = customer.accessExpiresAt.includes('T')
    ? new Date(customer.accessExpiresAt).getTime()
    : new Date(customer.accessExpiresAt + 'T23:59:59').getTime();
  return !Number.isNaN(expMs) && expMs <= Date.now();
}

export function adminUpdateCustomerAccessTime(
  customerId: string,
  options: {
    accessExpiresAt?: string;
    isPermanent?: boolean;
    isBlocked?: boolean;
    isApproved?: boolean;
  }
): Customer | null {
  const allCustomers = getCustomersGlobal();
  const idx = allCustomers.findIndex(c => c.id === customerId);
  if (idx === -1) return null;

  const current = allCustomers[idx];
  const updated: Customer = stampUpdated({
    ...current,
    accessExpiresAt: options.isPermanent
      ? undefined
      : options.accessExpiresAt !== undefined
      ? options.accessExpiresAt || undefined
      : current.accessExpiresAt,
    isBlocked: options.isBlocked !== undefined ? options.isBlocked : current.isBlocked,
    isApproved: options.isApproved !== undefined ? options.isApproved : current.isApproved,
  });

  allCustomers[idx] = updated;
  setStorageArray(KEYS.CUSTOMERS, allCustomers);
  logAccess(
    'customer',
    updated.id,
    updated.name,
    updated.email || 'None',
    `Super Admin updated customer access validity: Expiry=${updated.accessExpiresAt || 'Permanent'}`
  );
  return updated;
}

export function adminExtendCustomerAccess(
  customerId: string,
  extension: '24h' | '7d' | '30d' | '90d' | '180d' | '365d' | 'permanent' | string
): Customer | null {
  const allCustomers = getCustomersGlobal();
  const customer = allCustomers.find(c => c.id === customerId);
  if (!customer) return null;

  const now = Date.now();
  const existingMs = customer.accessExpiresAt
    ? (customer.accessExpiresAt.includes('T')
        ? new Date(customer.accessExpiresAt).getTime()
        : new Date(customer.accessExpiresAt + 'T23:59:59').getTime())
    : 0;
  const baseTime = existingMs > now ? existingMs : now;

  let newExpiry: string | undefined = undefined;
  let isPermanent = false;

  switch (extension) {
    case '24h':
      newExpiry = new Date(baseTime + 24 * 60 * 60 * 1000).toISOString();
      break;
    case '7d':
      newExpiry = new Date(baseTime + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '30d':
      newExpiry = new Date(baseTime + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '90d':
      newExpiry = new Date(baseTime + 90 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '180d':
      newExpiry = new Date(baseTime + 180 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '365d':
      newExpiry = new Date(baseTime + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case 'permanent':
      isPermanent = true;
      newExpiry = undefined;
      break;
    default:
      newExpiry = extension;
      break;
  }

  return adminUpdateCustomerAccessTime(customerId, {
    accessExpiresAt: newExpiry,
    isPermanent,
    isBlocked: false,
  });
}

export function adminDeleteCustomerGlobal(customerId: string): void {
  const allCustomers = getCustomersGlobal();
  const target = allCustomers.find(c => c.id === customerId);
  const retained = allCustomers.filter(c => c.id !== customerId);
  recordTombstones(KEYS.CUSTOMERS, [customerId]);
  setStorageArray(KEYS.CUSTOMERS, retained);

  // Prune active session if deleted customer was online
  const sessions = getStorageArray<ActiveSession>(KEYS.ACTIVE_SESSIONS);
  const filteredSessions = sessions.filter(s => s.userId !== customerId);
  if (filteredSessions.length !== sessions.length) {
    setStorageArray(KEYS.ACTIVE_SESSIONS, filteredSessions);
  }

  if (target) {
    logAccess('customer', customerId, target.name, target.email || 'None', 'Super Admin deleted customer account globally');
  }
}

// User Registrations & Approval Policies
export function getRequireAdminApprovalSetting(): boolean {
  const saved = safeGetItem('biz_suite_require_admin_approval');
  if (saved === null) return true; // Default: Require Super Admin Approval for all permanent accounts
  return saved === 'true';
}

export function setRequireAdminApprovalSetting(required: boolean): void {
  safeSetItem('biz_suite_require_admin_approval', String(required));
  triggerServerSync();
}

export function getTenants(): UserTenant[] {
  return getStorageArray<UserTenant>(KEYS.TENANTS);
}

export function registerTenant(tenant: UserTenant, bypassApproval: boolean = false): { success: boolean; requiresApproval: boolean; error?: string; createdTenant?: UserTenant } {
  const tenants = getTenants();
  if (tenants.some(t => t.email.toLowerCase() === tenant.email.toLowerCase())) {
    return { success: false, requiresApproval: false, error: 'Email already registered' };
  }
  
  const isSpecialAdmin = isSuperAdminEmail(tenant.email);
                         
  // Strict Security Policy: All new registrations MUST be approved by Super Admin unless registered via a pre-approved custom invite token
  const requiresApproval = !bypassApproval && !isSpecialAdmin;

  const nowIso = new Date().toISOString();
  const preparedTenant: UserTenant = stampUpdated({
    ...tenant,
    role: isSpecialAdmin ? 'admin' : 'user',
    isActive: tenant.isActive !== false,
    isApproved: bypassApproval ? true : (isSpecialAdmin ? true : false),
    subscriptionStatus: tenant.subscriptionStatus || 'active',
    subscriptionExpiry: bypassApproval
      ? tenant.subscriptionExpiry
      : (tenant.subscriptionExpiry !== undefined ? tenant.subscriptionExpiry : '2027-12-31'),
    createdAt: tenant.createdAt || nowIso
  });

  tenants.push(preparedTenant);
  setStorageArray(KEYS.TENANTS, tenants);
  logAccess('merchant', preparedTenant.id, preparedTenant.companyName, preparedTenant.email, `Registered new business account (${preparedTenant.isApproved ? 'Pre-approved' : 'Pending Admin Approval'})`);
  pushServerSync().catch(() => {});
  
  return { success: true, requiresApproval: !preparedTenant.isApproved, createdTenant: preparedTenant };
}

export function adminUpdateTenant(updated: UserTenant): boolean {
  const tenants = getTenants();
  const normalizedEmail = (updated.email || '').trim().toLowerCase();
  const normalizedCompany = (updated.companyName || '').trim();
  if (!normalizedEmail || !normalizedCompany) return false;

  // Prevent email collision with another existing tenant
  if (tenants.some(t => t.id !== updated.id && t.email.trim().toLowerCase() === normalizedEmail)) {
    return false;
  }

  const idx = tenants.findIndex(t => t.id === updated.id);
  if (idx !== -1) {
    const prev = tenants[idx];
    const enforcedRole: 'admin' | 'user' = isSuperAdminEmail(normalizedEmail) ? 'admin' : 'user';
    const stamped = stampUpdated({
      ...updated,
      email: normalizedEmail,
      companyName: normalizedCompany,
      role: enforcedRole,
    }, prev);
    tenants[idx] = stamped;
    setStorageArray(KEYS.TENANTS, tenants);
    
    // If updating currently logged in user, refresh their session
    const active = getActiveUser();
    if (active && active.id === stamped.id) {
      setActiveUser(stamped);
    }
    logAccess('merchant', stamped.id, stamped.companyName, stamped.email, 'Super Admin updated tenant account settings/profile');
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

// Full admin delete power: purge tenant database and all segregated tables (invoices, sales, expenses, etc.)
export function adminDeleteTenant(tenantId: string): void {
  const tenants = getTenants();
  const target = tenants.find(t => t.id === tenantId);
  const filteredTenants = tenants.filter(t => t.id !== tenantId);
  recordTombstones(KEYS.TENANTS, [tenantId]);
  setStorageArray(KEYS.TENANTS, filteredTenants);

  // Remove any active sessions for the purged tenant
  const sessions = getStorageArray<ActiveSession>(KEYS.ACTIVE_SESSIONS);
  const filteredSessions = sessions.filter(s => s.userId !== tenantId);
  if (filteredSessions.length !== sessions.length) {
    setStorageArray(KEYS.ACTIVE_SESSIONS, filteredSessions);
  }

  // Segregated tables cleanup to guarantee clean storage hygiene & record tombstones
  const purgeSegregated = (storageKey: string) => {
    const items = getStorageArray<{ id: string; tenantId: string }>(storageKey);
    const removedIds = items.filter(item => item.tenantId === tenantId).map(item => item.id).filter(Boolean);
    if (removedIds.length > 0) recordTombstones(storageKey, removedIds);
    const retained = items.filter(item => item.tenantId !== tenantId);
    setStorageArray(storageKey, retained);
  };

  purgeSegregated(KEYS.CUSTOMERS);
  purgeSegregated(KEYS.PRODUCTS);
  purgeSegregated(KEYS.INVOICES);
  purgeSegregated(KEYS.SALES);
  purgeSegregated(KEYS.EXPENSES);
  purgeSegregated(KEYS.PURCHASES);
  purgeSegregated(KEYS.CUSTOMER_PAYMENTS);
  purgeSegregated(KEYS.CUSTOMER_RETURNS);
  if (target) {
    logAccess('merchant', tenantId, target.companyName, target.email, 'Super Admin permanently deleted tenant account and records');
  }
}

// Admin custom manual registration helper
export function adminCreateTenant(tenant: UserTenant): boolean {
  const tenants = getTenants();
  const normalizedEmail = (tenant.email || '').trim().toLowerCase();
  const normalizedCompany = (tenant.companyName || '').trim();
  if (!normalizedEmail || !normalizedCompany) return false;

  if (tenants.some(t => t.email.trim().toLowerCase() === normalizedEmail)) {
    return false;
  }
  const prepared: UserTenant = {
    ...tenant,
    email: normalizedEmail,
    companyName: normalizedCompany,
    role: isSuperAdminEmail(normalizedEmail) ? 'admin' : 'user',
    isApproved: tenant.isApproved !== false,
    isActive: tenant.isActive !== false,
  };
  tenants.push(stampUpdated(prepared));
  setStorageArray(KEYS.TENANTS, tenants);
  logAccess('merchant', prepared.id, prepared.companyName, prepared.email, 'Super Admin manually provisioned new tenant account');
  
  return true;
}

export function getPendingUsersCount(): number {
  const tenants = getTenants();
  return tenants.filter(t => t.isApproved === false).length;
}

export function adminToggleTenantApproval(tenantId: string): boolean {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const current = tenants[idx];
    const newStatus = !current.isApproved;
    const updated = stampUpdated({
      ...current,
      isApproved: newStatus,
      isActive: newStatus ? true : current.isActive
    }, current);
    tenants[idx] = updated;
    setStorageArray(KEYS.TENANTS, tenants);
    logAccess('merchant', updated.id, updated.companyName, updated.email, `Super Admin ${newStatus ? 'APPROVED' : 'REVOKED approval for'} tenant account`);
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function adminApproveAllPending(): number {
  let approvedCount = 0;

  const tenants = getTenants();
  let tenantsChanged = false;
  const updatedTenants = tenants.map(t => {
    if (t.isApproved === false) {
      approvedCount++;
      tenantsChanged = true;
      return stampUpdated({ ...t, isApproved: true, isActive: true }, t);
    }
    return t;
  });
  if (tenantsChanged) {
    setStorageArray(KEYS.TENANTS, updatedTenants);
  }

  const customers = getCustomersGlobal();
  let customersChanged = false;
  const updatedCustomers = customers.map(c => {
    if (c.isApproved === false) {
      approvedCount++;
      customersChanged = true;
      return stampUpdated({ ...c, isApproved: true }, c);
    }
    return c;
  });
  if (customersChanged) {
    setStorageArray(KEYS.CUSTOMERS, updatedCustomers);
  }

  if (approvedCount > 0) {
    logAccess('merchant', 'system-admin', 'Super Admin', 'admin@omnisuite', `Super Admin bulk-approved ${approvedCount} pending registration(s)`);
    pushServerSync().catch(() => {});
  }
  return approvedCount;
}

export function adminToggleTenantBlock(tenantId: string): boolean {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const current = tenants[idx];
    const isSuspended = !!(current.tempSuspendedUntil && (current.tempSuspendedUntil.includes('T') ? new Date(current.tempSuspendedUntil).getTime() : new Date(current.tempSuspendedUntil + 'T23:59:59').getTime()) > Date.now());
    const nextActive = (current.isActive === false || isSuspended) ? true : false;
    const updated = stampUpdated({
      ...current,
      isActive: nextActive,
      tempSuspendedUntil: nextActive ? undefined : current.tempSuspendedUntil,
      subscriptionStatus: nextActive && current.subscriptionStatus === 'inactive' ? 'active' : current.subscriptionStatus
    }, current);
    tenants[idx] = updated;
    setStorageArray(KEYS.TENANTS, tenants);
    logAccess('merchant', updated.id, updated.companyName, updated.email, `Super Admin ${nextActive ? 'UNBLOCKED' : 'BLOCKED'} tenant account`);
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function recordTenantLastLogin(tenantId: string): void {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const prev = tenants[idx];
    tenants[idx] = stampUpdated({
      ...prev,
      lastLoginTime: new Date().toISOString()
    }, prev);
    setStorageArray(KEYS.TENANTS, tenants);
  }
}

export function adminToggleTenantRole(tenantId: string): boolean {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const current = tenants[idx];
    // Control Panel / Admin role is strictly reserved for Super Admin email only
    if (!isSuperAdminEmail(current.email)) {
      return false;
    }
    const updated = stampUpdated({
      ...current,
      role: 'admin' as const
    }, current);
    tenants[idx] = updated;
    setStorageArray(KEYS.TENANTS, tenants);
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function adminResetTenantPassword(tenantId: string, newPasswordSha: string): boolean {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const current = tenants[idx];
    const updated = stampUpdated({
      ...current,
      passwordSha: newPasswordSha
    }, current);
    tenants[idx] = updated;
    setStorageArray(KEYS.TENANTS, tenants);
    logAccess('merchant', updated.id, updated.companyName, updated.email, 'Super Admin reset tenant login password');
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function getActiveUser(): UserTenant | null {
  const data = safeGetItem(KEYS.ACTIVE_USER);
  if (!data) return null;
  try {
    const rawUser = JSON.parse(data) as UserTenant;
    // Cross-verify with registered tenants status
    const verifiedTenant = getTenants().find(t => t.id === rawUser.id);
    if (!verifiedTenant) {
      safeRemoveItem(KEYS.ACTIVE_USER);
      return null;
    }
    // Blocked or de-activated tenants should be logged out immediately
    if (verifiedTenant.isActive === false || verifiedTenant.isApproved === false) {
      safeRemoveItem(KEYS.ACTIVE_USER);
      return null;
    }
    return verifiedTenant;
  } catch (e) {
    safeRemoveItem(KEYS.ACTIVE_USER);
    return null;
  }
}

export function setActiveUser(user: UserTenant | null): void {
  if (user) {
    safeSetItem(KEYS.ACTIVE_USER, JSON.stringify(user));
  } else {
    safeRemoveItem(KEYS.ACTIVE_USER);
  }
}

export function updateTenantSettings(updated: Partial<UserTenant>): UserTenant | null {
  const active = getActiveUser();
  if (!active) return null;
  
  const merged: UserTenant = stampUpdated({ ...active, ...updated });
  setActiveUser(merged);
  
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === merged.id);
  if (idx !== -1) {
    tenants[idx] = merged;
    setStorageArray(KEYS.TENANTS, tenants);
  }
  logTenantAction(merged.id, 'Updated tenant account profile details and workspace settings');
  return merged;
}

// ==========================================
// 24-HOUR GUEST VISITOR PASS OPERATIONS
// ==========================================
export function provisionGuestPassTenant(passCode?: string): UserTenant {
  const tenants = getTenants();
  
  // If active user is already an unexpired guest tenant, reuse and ensure demo data
  const active = getActiveUser();
  if (!passCode && active && active.isGuestPass) {
    if (!isGuestPassExpired(active)) {
      const custs = getCustomers(active.id);
      if (custs.length === 0) {
        seedDemoDataForTenant(active.id);
      }
      return active;
    }
  }

  const cleanPass = passCode ? passCode.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const guestPassId = cleanPass ? `tenant-guest-${cleanPass}` : `tenant-guest-${Date.now().toString(36)}`;
  
  // Check if this guest tenant already exists in database
  const existing = tenants.find(t => t.id === guestPassId || (cleanPass && t.id === `tenant-guest-${cleanPass}`));
  if (existing) {
    const isExp = existing.guestExpiresAt && new Date(existing.guestExpiresAt).getTime() < Date.now();
    if (isExp) {
      existing.guestExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      existing.isActive = true;
      existing.isApproved = true;
      existing.subscriptionStatus = 'active';
      existing.subscriptionExpiry = existing.guestExpiresAt;
      adminUpdateTenant(existing);
    }
    const custs = getCustomers(existing.id);
    if (custs.length === 0) {
      seedDemoDataForTenant(existing.id);
    }
    return existing;
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24-hour expiration
  const newGuest: UserTenant = stampUpdated({
    id: guestPassId,
    email: `guest-${Math.random().toString(36).substring(2, 7)}@omnisuite.app`,
    passwordSha: 'guest123',
    companyName: 'Guest Explorer (24h Pass)',
    currency: 'USD',
    language: 'en',
    taxRate: 5,
    invoicePrefix: 'GST-',
    invoiceNotes: '24-Hour Interactive Evaluation Sandbox Pass.',
    role: 'user',
    isActive: true,
    isApproved: true,
    isGuestPass: true,
    guestExpiresAt: expiresAt,
    subscriptionStatus: 'active',
    subscriptionExpiry: expiresAt,
    createdAt: new Date().toISOString()
  });

  tenants.push(newGuest);
  setStorageArray(KEYS.TENANTS, tenants);
  
  // Seed sample products, sales, customers, and invoices for the guest visitor
  seedDemoDataForTenant(guestPassId);
  pushServerSync().catch(() => {});
  return newGuest;
}

export function isGuestPassExpired(user: UserTenant): boolean {
  if (!user.isGuestPass || !user.guestExpiresAt) return false;
  return new Date(user.guestExpiresAt).getTime() <= Date.now();
}

export function getGuestPassRemainingHours(user: UserTenant): { hours: number; minutes: number; isExpired: boolean } {
  if (!user.isGuestPass || !user.guestExpiresAt) return { hours: 24, minutes: 0, isExpired: false };
  const diffMs = new Date(user.guestExpiresAt).getTime() - Date.now();
  if (diffMs <= 0) {
    return { hours: 0, minutes: 0, isExpired: true };
  }
  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return { hours, minutes, isExpired: false };
}

export function requestGuestUpgradeToPermanent(
  tenantId: string, 
  details: { companyName: string; email: string; phone?: string; notes?: string; password?: string }
): { success: boolean; message: string; updatedUser?: UserTenant } {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx === -1) {
    return { success: false, message: 'Guest account not found.' };
  }
  const tenant = tenants[idx];

  // Check if email is already taken by another permanent tenant
  if (details.email && details.email.toLowerCase() !== tenant.email.toLowerCase()) {
    const emailExists = tenants.some(t => t.id !== tenantId && t.email.toLowerCase() === details.email.toLowerCase());
    if (emailExists) {
      return { success: false, message: 'This email address is already in use by another account.' };
    }
  }

  const updatedTenant: UserTenant = stampUpdated({
    ...tenant,
    companyName: details.companyName.trim() || tenant.companyName,
    email: details.email && details.email.trim() ? details.email.trim().toLowerCase() : tenant.email,
    phone: details.phone ? details.phone.trim() : tenant.phone,
    passwordSha: details.password ? details.password : tenant.passwordSha,
    guestUpgradeRequested: true,
    guestUpgradeRequestedAt: new Date().toISOString(),
    guestUpgradeNotes: details.notes || 'User requested permanent account conversion from 24-hour trial.'
  }, tenant);

  tenants[idx] = updatedTenant;
  setStorageArray(KEYS.TENANTS, tenants);
  logAccess('merchant', updatedTenant.id, updatedTenant.companyName, updatedTenant.email, `Submitted request for Permanent Account Conversion to Super Admin (Phone: ${details.phone || 'N/A'})`);
  pushServerSync().catch(() => {});

  return { success: true, message: 'Request submitted successfully to Super Admin Irfan Saeed.', updatedUser: updatedTenant };
}

export function grantGuestPermanentAccess(tenantId: string, customData?: Partial<UserTenant>): UserTenant | null {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx === -1) return null;

  const current = tenants[idx];
  const updated: UserTenant = stampUpdated({
    ...current,
    ...(customData || {}),
    isGuestPass: false,
    guestExpiresAt: undefined,
    guestUpgradeRequested: false,
    isApproved: true,
    isActive: true,
    subscriptionStatus: 'active',
    subscriptionExpiry: '2027-12-31',
    role: isSuperAdminEmail(current.email) ? 'admin' : 'user'
  }, current);

  tenants[idx] = updated;
  setStorageArray(KEYS.TENANTS, tenants);
  logAccess('merchant', updated.id, updated.companyName, updated.email, 'Super Admin GRANTED Permanent Account Access to guest visitor');
  pushServerSync().catch(() => {});

  return updated;
}

export function dismissGuestUpgradeRequest(tenantId: string): void {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx !== -1) {
    const current = tenants[idx];
    tenants[idx] = stampUpdated({
      ...current,
      guestUpgradeRequested: false
    }, current);
    setStorageArray(KEYS.TENANTS, tenants);
    pushServerSync().catch(() => {});
  }
}

// ==========================================
// CUSTOM DIRECT INVITES & PROVISIONING TOKENS
// ==========================================
export function getCustomInvites(): CustomInvite[] {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const now = Date.now();
  let changed = false;
  const updated = list.map(inv => {
    if (inv.status === 'active' && !inv.isPermanent && inv.expiresAt && new Date(inv.expiresAt).getTime() < now) {
      changed = true;
      return stampUpdated({ ...inv, status: 'expired' as const });
    }
    return inv;
  });
  if (changed) {
    safeSetItem(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', JSON.stringify(updated));
    triggerServerSync();
  }
  return updated;
}

export function createCustomInvite(data: {
  email: string;
  companyName?: string;
  phone?: string;
  durationType: string; // '24h' | '3d' | '7d' | '15d' | '30d' | '90d' | '180d' | '365d' | 'custom' | 'permanent'
  customDate?: string;
  allowedHoursStart?: string;
  allowedHoursEnd?: string;
}): CustomInvite {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const tokenId = 'inv-' + Math.random().toString(36).substring(2, 9);
  const now = Date.now();
  
  let expiresAt: string | undefined = undefined;
  let durationLabel = 'Permanent / Lifetime';
  let isPermanent = false;

  switch (data.durationType) {
    case '24h':
      expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '24 Hours Pass (1 Day)';
      break;
    case '3d':
      expiresAt = new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '3 Days Pass';
      break;
    case '7d':
      expiresAt = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '7 Days License (1 Week)';
      break;
    case '15d':
      expiresAt = new Date(now + 15 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '15 Days License';
      break;
    case '30d':
      expiresAt = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '30 Days (1 Month)';
      break;
    case '90d':
      expiresAt = new Date(now + 90 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '90 Days (3 Months)';
      break;
    case '180d':
      expiresAt = new Date(now + 180 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '180 Days (6 Months)';
      break;
    case '365d':
      expiresAt = new Date(now + 365 * 24 * 60 * 60 * 1000).toISOString();
      durationLabel = '1 Year License';
      break;
    case 'custom':
      if (data.customDate) {
        expiresAt = new Date(data.customDate + 'T23:59:59').toISOString();
        durationLabel = `Until ${data.customDate}`;
      } else {
        expiresAt = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
        durationLabel = '30 Days (1 Month)';
      }
      break;
    case 'permanent':
    default:
      isPermanent = true;
      expiresAt = undefined;
      durationLabel = 'Permanent / Lifetime Access';
      break;
  }

  const newInvite: CustomInvite = stampUpdated({
    id: tokenId,
    email: data.email.trim().toLowerCase(),
    companyName: data.companyName?.trim() || undefined,
    phone: data.phone?.trim() || undefined,
    durationLabel,
    expiresAt,
    allowedHoursStart: data.allowedHoursStart?.trim() || undefined,
    allowedHoursEnd: data.allowedHoursEnd?.trim() || undefined,
    isPermanent,
    createdAt: new Date().toISOString(),
    createdBy: 'Super Admin',
    status: 'active'
  });

  list.unshift(newInvite);
  setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', list);
  logAccess('merchant', tokenId, data.companyName || 'New Business', data.email, `Super Admin generated custom invite link with ${durationLabel}`);
  pushServerSync().catch(() => {});

  return newInvite;
}

export function getCustomInviteByToken(tokenId: string): CustomInvite | null {
  const clean = tokenId.trim().toLowerCase().replace(/^[\s#?\/]+/, '');
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  return list.find(inv => inv.id.toLowerCase() === clean) || null;
}

export function claimCustomInvite(tokenId: string, tenantId: string): boolean {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const idx = list.findIndex(inv => inv.id.toLowerCase() === tokenId.toLowerCase());
  if (idx !== -1) {
    const prev = list[idx];
    list[idx] = stampUpdated({
      ...prev,
      status: 'used',
      usedAt: new Date().toISOString(),
      usedByTenantId: tenantId
    }, prev);
    setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', list);
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function revokeCustomInvite(tokenId: string): boolean {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const idx = list.findIndex(inv => inv.id.toLowerCase() === tokenId.toLowerCase());
  if (idx !== -1) {
    const prev = list[idx];
    list[idx] = stampUpdated({ ...prev, status: 'revoked' }, prev);
    setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', list);
    pushServerSync().catch(() => {});
    return true;
  }
  return false;
}

export function deleteCustomInvite(tokenId: string): void {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const removedIds = list.filter(inv => inv.id.toLowerCase() === tokenId.toLowerCase()).map(i => i.id);
  if (removedIds.length > 0) recordTombstones(KEYS.CUSTOM_INVITES, removedIds);
  const filtered = list.filter(inv => inv.id.toLowerCase() !== tokenId.toLowerCase());
  setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', filtered);
  pushServerSync().catch(() => {});
}

export function clearInactiveCustomInvites(): number {
  const list = getCustomInvites();
  const activeOnly = list.filter(inv => inv.status === 'active');
  const removedIds = list.filter(inv => inv.status !== 'active').map(i => i.id);
  if (removedIds.length > 0) recordTombstones(KEYS.CUSTOM_INVITES, removedIds);
  const deletedCount = list.length - activeOnly.length;
  setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', activeOnly);
  return deletedCount;
}

export function updateCustomInvite(tokenId: string, updates: Partial<CustomInvite>): CustomInvite | null {
  const list = getStorageArray<CustomInvite>(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites');
  const idx = list.findIndex(inv => inv.id.toLowerCase() === tokenId.toLowerCase());
  if (idx !== -1) {
    list[idx] = stampUpdated({ ...list[idx], ...updates });
    setStorageArray(KEYS.CUSTOM_INVITES || 'biz_suite_custom_invites', list);
    return list[idx];
  }
  return null;
}

// ==========================================
// TENANT TIME & DURATION CONTROL BY SUPER ADMIN
// ==========================================
export function adminUpdateTenantAccessTime(
  tenantId: string, 
  options: {
    subscriptionExpiry?: string;
    isPermanent?: boolean;
    allowedHoursStart?: string;
    allowedHoursEnd?: string;
    tempSuspendedUntil?: string;
    isActive?: boolean;
    subscriptionStatus?: 'active' | 'inactive' | 'expired';
  }
): UserTenant | null {
  const tenants = getTenants();
  const idx = tenants.findIndex(t => t.id === tenantId);
  if (idx === -1) return null;

  const current = tenants[idx];
  const resolvedExpiry = options.isPermanent
    ? undefined
    : (options.subscriptionExpiry !== undefined ? (options.subscriptionExpiry.trim() || undefined) : current.subscriptionExpiry);

  const expiryMs = resolvedExpiry
    ? (resolvedExpiry.includes('T') ? new Date(resolvedExpiry).getTime() : new Date(resolvedExpiry + 'T23:59:59').getTime())
    : Infinity;

  const resolvedHoursStart = options.allowedHoursStart !== undefined
    ? (options.allowedHoursStart.trim() || undefined)
    : current.allowedHoursStart;
  const resolvedHoursEnd = options.allowedHoursEnd !== undefined
    ? (options.allowedHoursEnd.trim() || undefined)
    : current.allowedHoursEnd;
  const resolvedTempSuspendedUntil = options.tempSuspendedUntil !== undefined
    ? (options.tempSuspendedUntil.trim() || undefined)
    : current.tempSuspendedUntil;

  const updated: UserTenant = stampUpdated({
    ...current,
    ...options,
    subscriptionExpiry: resolvedExpiry,
    subscriptionStatus: options.subscriptionStatus || (options.isPermanent || !resolvedExpiry || expiryMs >= Date.now() ? 'active' : 'expired'),
    allowedHoursStart: resolvedHoursStart,
    allowedHoursEnd: resolvedHoursEnd,
    tempSuspendedUntil: resolvedTempSuspendedUntil,
    isActive: options.isActive !== undefined ? options.isActive : current.isActive
  });

  // Keep 24h guest pass expiration synchronized when extended, or clear when set to permanent
  if (options.isPermanent) {
    updated.isGuestPass = false;
    updated.guestExpiresAt = undefined;
    updated.guestUpgradeRequested = false;
  } else if (updated.isGuestPass && resolvedExpiry) {
    updated.guestExpiresAt = resolvedExpiry.includes('T')
      ? resolvedExpiry
      : new Date(`${resolvedExpiry}T23:59:59`).toISOString();
  }

  tenants[idx] = updated;
  setStorageArray(KEYS.TENANTS, tenants);
  
  // If active user is this tenant, sync active user session
  const activeUser = getActiveUser();
  if (activeUser && activeUser.id === tenantId) {
    setActiveUser(updated);
  }

  logAccess('merchant', updated.id, updated.companyName, updated.email, `Super Admin updated access time limits: Expiry=${updated.subscriptionExpiry || 'Permanent'}, Hours=${updated.allowedHoursStart || '00:00'}-${updated.allowedHoursEnd || '23:59'}`);

  return updated;
}

export function adminExtendTenantSubscription(
  tenantId: string,
  extension: '24h' | '7d' | '30d' | '90d' | '180d' | '365d' | 'permanent' | string
): UserTenant | null {
  const tenants = getTenants();
  const tenant = tenants.find(t => t.id === tenantId);
  if (!tenant) return null;

  const now = Date.now();
  const currentExpStr = tenant.isGuestPass ? (tenant.guestExpiresAt || tenant.subscriptionExpiry) : tenant.subscriptionExpiry;
  const currentExpMs = currentExpStr
    ? (currentExpStr.includes('T') ? new Date(currentExpStr).getTime() : new Date(currentExpStr + 'T23:59:59').getTime())
    : 0;
  // Calculate base from current expiry if still in future, or from now
  const baseTime = currentExpMs > now ? currentExpMs : now;

  let newExpiry: string | undefined = undefined;
  let isPermanent = false;

  switch (extension) {
    case '24h':
      newExpiry = new Date(baseTime + 24 * 60 * 60 * 1000).toISOString();
      break;
    case '7d':
      newExpiry = new Date(baseTime + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '30d':
      newExpiry = new Date(baseTime + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '90d':
      newExpiry = new Date(baseTime + 90 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '180d':
      newExpiry = new Date(baseTime + 180 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case '365d':
      newExpiry = new Date(baseTime + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
      break;
    case 'permanent':
      isPermanent = true;
      newExpiry = undefined;
      break;
    default:
      // If it's a date string like '2026-12-31'
      newExpiry = extension;
      break;
  }

  return adminUpdateTenantAccessTime(tenantId, {
    subscriptionExpiry: newExpiry,
    isPermanent,
    subscriptionStatus: 'active',
    isActive: true
  });
}

export function isTenantAccessExpired(tenant: UserTenant): boolean {
  if (isSuperAdminEmail(tenant.email)) return false; // Only Super Admin never expires
  
  // 1. Guest pass expiration
  if (tenant.isGuestPass && tenant.guestExpiresAt) {
    if (new Date(tenant.guestExpiresAt).getTime() <= Date.now()) {
      return true;
    }
  }

  // 2. Explicit expired status
  if (tenant.subscriptionStatus === 'expired') {
    return true;
  }

  // 3. Subscription Expiry date check
  if (tenant.subscriptionExpiry) {
    // If format is YYYY-MM-DD, check end of that day (23:59:59)
    const expDate = tenant.subscriptionExpiry.includes('T') 
      ? new Date(tenant.subscriptionExpiry).getTime()
      : new Date(tenant.subscriptionExpiry + 'T23:59:59').getTime();
    
    if (expDate <= Date.now()) {
      return true;
    }
  }

  // 4. Temporary suspension check
  if (tenant.tempSuspendedUntil) {
    const suspendEnd = tenant.tempSuspendedUntil.includes('T')
      ? new Date(tenant.tempSuspendedUntil).getTime()
      : new Date(tenant.tempSuspendedUntil + 'T23:59:59').getTime();
    if (suspendEnd > Date.now()) {
      return true; // temporarily suspended
    }
  }

  return false;
}

function getTenantData<T extends { tenantId: string }>(key: string, tenantId: string): T[] {
  const all = getStorageArray<T>(key);
  return all.filter(item => item.tenantId === tenantId);
}

function saveTenantData<T extends { id: string; tenantId: string }>(
  key: string, 
  tenantId: string, 
  item: T, 
  isNew: boolean
): void {
  const all = getStorageArray<T>(key);
  if (isNew) {
    all.push(stampUpdated(item));
  } else {
    const idx = all.findIndex(i => i.id === item.id && i.tenantId === tenantId);
    if (idx !== -1) {
      all[idx] = stampUpdated(item, all[idx]);
    } else {
      all.push(stampUpdated(item));
    }
  }
  setStorageArray(key, all);
}

function deleteTenantData<T extends { id: string; tenantId: string }>(
  key: string, 
  tenantId: string, 
  itemId: string
): void {
  const all = getStorageArray<T>(key);
  const removed = all.filter(i => i.id === itemId && i.tenantId === tenantId).map(i => i.id);
  if (removed.length > 0) recordTombstones(key, removed);
  const filtered = all.filter(i => !(i.id === itemId && i.tenantId === tenantId));
  setStorageArray(key, filtered);
}

// Helper Functions for Dynamic Automatic ID Generation
export function getNextCustomerId(tenantId: string): string {
  const customers = getCustomers(tenantId);
  let maxNum = 0;
  customers.forEach(f => {
    const match = f.id.match(/^CUS-(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `CUS-${String(maxNum + 1).padStart(4, '0')}`;
}

export function getNextProductId(tenantId: string): string {
  const products = getProducts(tenantId);
  let maxNum = 0;
  products.forEach(p => {
    const match = p.id.match(/^PRD-(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `PRD-${String(maxNum + 1).padStart(4, '0')}`;
}

export function getNextInvoiceId(tenantId: string): string {
  const invoices = getInvoices(tenantId);
  const currentYear = new Date().getFullYear();
  let maxNum = 0;
  invoices.forEach(inv => {
    const matchId = inv.id.match(/^INV-(\d+)-(\d+)$/i);
    const matchNum = inv.invoiceNumber ? inv.invoiceNumber.match(/^INV-(\d+)-(\d+)$/i) : null;
    const match = matchId || matchNum;
    if (match) {
      const year = parseInt(match[1], 10);
      if (year === currentYear) {
        const num = parseInt(match[2], 10);
        if (num > maxNum) maxNum = num;
      }
    }
  });
  return `INV-${currentYear}-${String(maxNum + 1).padStart(4, '0')}`;
}

// Customers Crud
export function getCustomers(tenantId: string): Customer[] {
  return getTenantData<Customer>(KEYS.CUSTOMERS, tenantId);
}

export function addCustomer(tenantId: string, data: Omit<Customer, 'id' | 'tenantId' | 'createdAt'>): Customer {
  const nextId = getNextCustomerId(tenantId);
  const newItem: Customer = {
    ...data,
    id: nextId,
    tenantId,
    createdAt: new Date().toISOString(),
    isApproved: data.isApproved !== undefined ? data.isApproved : true // Merchant registered are active, online-registered pending until approved
  };
  saveTenantData(KEYS.CUSTOMERS, tenantId, newItem, true);
  logTenantAction(tenantId, `Created customer record for "${newItem.name}" (${newItem.email || 'No Email'})`);
  return newItem;
}

export function editCustomer(tenantId: string, item: Customer): void {
  saveTenantData(KEYS.CUSTOMERS, tenantId, item, false);
  logTenantAction(tenantId, `Updated customer card for "${item.name}"`);
}

export function deleteCustomer(tenantId: string, id: string): void {
  deleteTenantData(KEYS.CUSTOMERS, tenantId, id);
  logTenantAction(tenantId, `Removed customer account ID [${id}]`);
}

export function toggleCustomerBlock(tenantId: string, customerId: string): boolean {
  const customers = getCustomers(tenantId);
  const found = customers.find(c => c.id === customerId);
  if (found) {
    const updated = { ...found, isBlocked: found.isBlocked === true ? false : true };
    editCustomer(tenantId, updated);
    pushServerSync().catch(() => {});
    return updated.isBlocked;
  }
  return false;
}

export function toggleCustomerApproval(tenantId: string, customerId: string): boolean {
  const customers = getCustomers(tenantId);
  const found = customers.find(c => c.id === customerId);
  if (found) {
    found.isApproved = found.isApproved === true ? false : true;
    editCustomer(tenantId, found);
    return found.isApproved;
  }
  return false;
}

export function getCustomersGlobal(): Customer[] {
  return getStorageArray<Customer>(KEYS.CUSTOMERS);
}

export function customerLoginLookup(identifier: string): { customer: Customer; tenant: UserTenant }[] {
  const allCustomers = getCustomersGlobal();
  const cleanId = identifier.trim().toLowerCase();
  
  // Find matching profiles by email or phone
  const matches = allCustomers.filter(c => 
    (c.email && c.email.toLowerCase() === cleanId) || 
    (c.phone && c.phone.trim().replace(/[^\d+]/g, '') === cleanId.replace(/[^\d+]/g, ''))
  );
  
  const tenants = getTenants();
  return matches.map(m => {
    const tenant = tenants.find(t => t.id === m.tenantId);
    return { customer: m, tenant: tenant! };
  }).filter(item => item.tenant !== undefined && item.tenant !== null);
}

// Products Crud
export function getProducts(tenantId: string): Product[] {
  return getTenantData<Product>(KEYS.PRODUCTS, tenantId);
}

export function addProduct(tenantId: string, data: Omit<Product, 'id' | 'tenantId' | 'createdAt'>): Product {
  const nextId = getNextProductId(tenantId);
  const newItem: Product = {
    ...data,
    id: nextId,
    tenantId,
    createdAt: new Date().toISOString()
  };
  saveTenantData(KEYS.PRODUCTS, tenantId, newItem, true);
  logTenantAction(tenantId, `Added product "${newItem.name}" to inventory list (Price: ${newItem.price})`);
  return newItem;
}

export function editProduct(tenantId: string, item: Product): void {
  saveTenantData(KEYS.PRODUCTS, tenantId, item, false);
  logTenantAction(tenantId, `Modified inventory details for product "${item.name}" (Stock: ${item.stock})`);
}

export function deleteProduct(tenantId: string, id: string): void {
  deleteTenantData(KEYS.PRODUCTS, tenantId, id);
  logTenantAction(tenantId, `Deleted product entry ID [${id}] from master inventory`);
}

// Sales transactions
export function getSales(tenantId: string): Sale[] {
  return getTenantData<Sale>(KEYS.SALES, tenantId);
}

export function addSale(tenantId: string, data: Omit<Sale, 'id' | 'tenantId' | 'createdAt'>): Sale {
  const newItem: Sale = {
    ...data,
    id: 'sale-' + Math.random().toString(36).substring(2, 9),
    tenantId,
    createdAt: new Date().toISOString()
  };
  saveTenantData(KEYS.SALES, tenantId, newItem, true);
  logTenantAction(tenantId, `Registered sale transaction: ${newItem.description} (Amount: ${newItem.amount})`);

  // If this sale carries an invoiceId, automatically resolve and mark the corresponding Invoice as paid unless it is credit/udhaar!
  if (newItem.invoiceId && newItem.paymentMethod !== 'credit' && !newItem.isCredit) {
    const invoices = getInvoices(tenantId);
    const linkedInvoice = invoices.find(inv => inv.id === newItem.invoiceId);
    if (linkedInvoice && linkedInvoice.status !== 'paid') {
      linkedInvoice.status = 'paid';
      linkedInvoice.paymentMethod = newItem.paymentMethod;
      linkedInvoice.amountPaid = linkedInvoice.total;
      linkedInvoice.balanceDue = 0;
      saveTenantData(KEYS.INVOICES, tenantId, linkedInvoice, false);
    }
  }

  return newItem;
}

export function editSale(tenantId: string, item: Sale): void {
  saveTenantData(KEYS.SALES, tenantId, item, false);
  logTenantAction(tenantId, `Edited sale transaction details for ID [${item.id}]`);
}

export function deleteSale(tenantId: string, id: string): void {
  const sales = getSales(tenantId);
  const foundSale = sales.find(s => s.id === id);
  if (foundSale && foundSale.invoiceId) {
    const invoices = getInvoices(tenantId);
    const linkedInvoice = invoices.find(inv => inv.id === foundSale.invoiceId);
    if (linkedInvoice && linkedInvoice.status === 'paid') {
      linkedInvoice.status = 'unpaid';
      linkedInvoice.amountPaid = 0;
      linkedInvoice.balanceDue = linkedInvoice.total;
      saveTenantData(KEYS.INVOICES, tenantId, linkedInvoice, false);
    }
  }
  deleteTenantData(KEYS.SALES, tenantId, id);
  logTenantAction(tenantId, `Deleted sale transaction record ID [${id}]`);
}

// Expenses
export function getExpenses(tenantId: string): Expense[] {
  return getTenantData<Expense>(KEYS.EXPENSES, tenantId);
}

export function addExpense(tenantId: string, data: Omit<Expense, 'id' | 'tenantId' | 'createdAt'>): Expense {
  const newItem: Expense = {
    ...data,
    id: 'exp-' + Math.random().toString(36).substring(2, 9),
    tenantId,
    createdAt: new Date().toISOString()
  };
  saveTenantData(KEYS.EXPENSES, tenantId, newItem, true);
  logTenantAction(tenantId, `Recorded business expense: "${newItem.description}" (Amount: ${newItem.amount})`);
  return newItem;
}

export function editExpense(tenantId: string, item: Expense): void {
  saveTenantData(KEYS.EXPENSES, tenantId, item, false);
  logTenantAction(tenantId, `Edited expense entry ID [${item.id}]`);
}

export function deleteExpense(tenantId: string, id: string): void {
  deleteTenantData(KEYS.EXPENSES, tenantId, id);
  logTenantAction(tenantId, `Deleted business expense record ID [${id}]`);
}

// Invoices (Multi-Item complete sales)
export function getInvoices(tenantId: string): Invoice[] {
  return getTenantData<Invoice>(KEYS.INVOICES, tenantId);
}

export function addInvoice(
  tenantId: string, 
  data: Omit<Invoice, 'id' | 'tenantId' | 'createdAt' | 'invoiceNumber'> & { invoiceNumber?: string },
  existingSaleId?: string,
  skipAutoSale = false
): Invoice {
  const nextId = getNextInvoiceId(tenantId);
  const newItem: Invoice = {
    ...data,
    id: nextId,
    invoiceNumber: data.invoiceNumber || nextId, // Support custom invoice number if provided
    tenantId,
    createdAt: new Date().toISOString()
  };
  saveTenantData(KEYS.INVOICES, tenantId, newItem, true);
  logTenantAction(tenantId, `Created Invoice #${newItem.invoiceNumber} for total ${newItem.total} (${newItem.status.toUpperCase()})`);
  
  // If an existing sale ID is being converted to this invoice, link it
  if (existingSaleId) {
    const sales = getSales(tenantId);
    const found = sales.find(s => s.id === existingSaleId);
    if (found) {
      found.invoiceId = nextId;
      found.description = `Settlement for Invoice #${newItem.invoiceNumber}`;
      editSale(tenantId, found);
    }
  } else if (!skipAutoSale) {
    // Sync all saved invoices (Paid, Partial, Unpaid/Credit, or Normal) to Sales & Dashboard metrics
    syncSaleForInvoice(tenantId, newItem);
  }
  
  // Deduct stock from products
  deductStockForInvoice(tenantId, newItem);

  return newItem;
}

export function editInvoice(tenantId: string, updatedInvoice: Invoice): void {
  // Save new invoice details
  saveTenantData(KEYS.INVOICES, tenantId, updatedInvoice, false);
  logTenantAction(tenantId, `Updated Invoice #${updatedInvoice.invoiceNumber} details (${updatedInvoice.status.toUpperCase()})`);

  // Keep linked Sale record synchronized with updated amount, payment status, and items
  syncSaleForInvoice(tenantId, updatedInvoice);
}

export function deleteInvoice(tenantId: string, id: string): void {
  // First, find and delete any linked sales so that revenue calculation stays accurate
  const sales = getSales(tenantId);
  const linkedSales = sales.filter(s => s.invoiceId === id);
  linkedSales.forEach(linkedSale => {
    deleteTenantData(KEYS.SALES, tenantId, linkedSale.id);
    logTenantAction(tenantId, `Deleted linked sale transaction [${linkedSale.id}] for Invoice [${id}]`);
  });

  // Get invoice number for descriptive logging
  const invoices = getInvoices(tenantId);
  const found = invoices.find(inv => inv.id === id);
  const invoiceNum = found ? found.invoiceNumber : id;
  
  deleteTenantData(KEYS.INVOICES, tenantId, id);
  logTenantAction(tenantId, `Deleted Invoice record ID [#${invoiceNum}]`);
}

export function isLegacySeedInvoice(inv: Invoice): boolean {
  return (
    (inv.id === 'INV-2026-0001' && inv.notes === 'Please quote Invoice INV-2026-0001 in bank telegraphic transfers.') ||
    (inv.id === 'INV-2026-0002' && inv.notes === 'Deliver chairs to secondary receiving loading dock.')
  );
}

function buildSaleFieldsFromInvoice(inv: Invoice) {
  const isPaid = inv.status === 'paid';
  const isNormal = inv.status === 'normal';
  const totalAmt = Number(inv.total) || 0;
  const paidAmt = inv.amountPaid !== undefined ? Math.max(0, Number(inv.amountPaid) || 0) : (isPaid ? totalAmt : 0);
  const dueAmt = isNormal
    ? 0
    : (inv.balanceDue !== undefined ? Math.max(0, Number(inv.balanceDue) || 0) : (isPaid ? 0 : Math.max(0, totalAmt - paidAmt)));
  const isCreditSale = !isPaid && !isNormal && dueAmt > 0;

  let resolvedMethod: 'cash' | 'card' | 'bank' | 'credit' | 'other' = 'credit';
  if (isPaid) {
    resolvedMethod = inv.paymentMethod || 'bank';
  } else if (paidAmt > 0) {
    resolvedMethod = inv.paymentMethod || 'cash';
  } else if (isNormal) {
    resolvedMethod = inv.paymentMethod || 'cash';
  }

  let resolvedCategory = 'Credit Invoice';
  let resolvedDesc = `Credit / Unpaid Invoice #${inv.invoiceNumber}`;
  if (isPaid) {
    resolvedCategory = 'Invoice Payment';
    resolvedDesc = `Settlement for Invoice #${inv.invoiceNumber}`;
  } else if (isNormal) {
    resolvedCategory = 'Invoice Sale';
    resolvedDesc = `Invoice #${inv.invoiceNumber}`;
  } else if (paidAmt > 0 && dueAmt > 0) {
    resolvedCategory = 'Invoice (Partial)';
    resolvedDesc = `Partial Payment (${paidAmt.toFixed(2)} paid / ${dueAmt.toFixed(2)} due) - Invoice #${inv.invoiceNumber}`;
  }

  return {
    totalAmt,
    isCreditSale,
    resolvedMethod,
    resolvedCategory,
    resolvedDesc,
  };
}

function syncSaleForInvoice(tenantId: string, inv: Invoice): void {
  const sales = getSales(tenantId);
  const existingSale = sales.find(s => s.invoiceId === inv.id);
  const {
    totalAmt,
    isCreditSale,
    resolvedMethod,
    resolvedCategory,
    resolvedDesc,
  } = buildSaleFieldsFromInvoice(inv);

  if (existingSale) {
    const updatedSale: Sale = {
      ...existingSale,
      customerId: inv.customerId,
      customerName: inv.customerName,
      date: inv.date,
      amount: totalAmt,
      subtotal: inv.subtotal,
      taxRate: inv.taxRate,
      taxAmount: inv.taxAmount,
      discount: inv.discount,
      category: resolvedCategory,
      description: resolvedDesc,
      paymentMethod: resolvedMethod,
      items: inv.items,
      receiptNumber: inv.invoiceNumber,
      isCredit: isCreditSale,
    };
    saveTenantData(KEYS.SALES, tenantId, updatedSale, false);
    return;
  }

  const newSale: Sale = {
    id: 'sale-' + Math.random().toString(36).substring(2, 9),
    tenantId,
    invoiceId: inv.id,
    customerId: inv.customerId,
    customerName: inv.customerName,
    date: inv.date,
    amount: totalAmt,
    subtotal: inv.subtotal,
    taxRate: inv.taxRate,
    taxAmount: inv.taxAmount,
    discount: inv.discount,
    category: resolvedCategory,
    description: resolvedDesc,
    paymentMethod: resolvedMethod,
    items: inv.items,
    receiptNumber: inv.invoiceNumber,
    isCredit: isCreditSale,
    createdAt: new Date().toISOString(),
  };
  saveTenantData(KEYS.SALES, tenantId, newSale, true);
  logTenantAction(tenantId, `Synced Invoice #${inv.invoiceNumber} to Sales ledger (Amount: ${totalAmt})`);
}

function deductStockForInvoice(tenantId: string, inv: Invoice) {
  const products = getProducts(tenantId);
  inv.items.forEach(item => {
    const prod = products.find(p => p.id === item.productId);
    if (prod) {
      prod.stock = Math.max(0, prod.stock - item.quantity);
      editProduct(tenantId, prod);
    }
  });
}

// Calculate Combined Dashboard Statistics
export function getDashboardStats(tenantId: string): DashboardStats {
  const sales = getSales(tenantId);
  const invoices = getInvoices(tenantId);
  const expenses = getExpenses(tenantId);
  const customers = getCustomers(tenantId);
  const products = getProducts(tenantId);
  const customerPayments = getCustomerPayments(tenantId);

  const linkedInvoiceIds = new Set(sales.map(s => s.invoiceId).filter(Boolean) as string[]);
  const unlinkedInvoices = invoices.filter(
    inv => !linkedInvoiceIds.has(inv.id) && !isLegacySeedInvoice(inv)
  );

  const salesFromRecords = sales.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
  const salesFromUnlinkedInvoices = unlinkedInvoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const totalSales = salesFromRecords + salesFromUnlinkedInvoices;

  const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const profit = totalSales - totalExpenses;
  const customerCount = customers.length;
  const lowStockCount = products.filter(p => p.stock <= p.minStockAlert).length;

  // Compute Invoiced, Collected Cash/Bank, and Pending Receivables without double counting
  const totalInvoiced = invoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  let collectedFromInvoices = 0;
  let dueFromInvoices = 0;
  let unpaidInvoiceCount = 0;

  invoices.forEach(inv => {
    const total = Number(inv.total) || 0;
    if (inv.status === 'paid' || inv.status === 'normal') {
      collectedFromInvoices += total;
    } else {
      const paidVal = inv.amountPaid !== undefined ? Math.min(total, Math.max(0, Number(inv.amountPaid) || 0)) : 0;
      const dueVal = inv.balanceDue !== undefined ? Math.max(0, Number(inv.balanceDue) || 0) : Math.max(0, total - paidVal);
      collectedFromInvoices += paidVal;
      dueFromInvoices += dueVal;
      if (dueVal > 0 || inv.status === 'unpaid' || inv.status === 'overdue') {
        unpaidInvoiceCount += 1;
      }
    }
  });

  // Standalone sales not tied to an invoice record
  const invoiceIdsSet = new Set(invoices.map(i => i.id));
  let collectedFromStandaloneSales = 0;
  let dueFromStandaloneSales = 0;
  sales.forEach(s => {
    if (s.invoiceId && invoiceIdsSet.has(s.invoiceId)) return;
    const amt = Number(s.amount) || 0;
    if (s.paymentMethod === 'credit' || s.isCredit) {
      dueFromStandaloneSales += amt;
    } else {
      collectedFromStandaloneSales += amt;
    }
  });

  const customerPaymentsSum = customerPayments
    .filter(p => !p.invoiceId)
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const rawReceivables = dueFromInvoices + dueFromStandaloneSales;
  const pendingReceivables = Math.max(0, rawReceivables - customerPaymentsSum);
  const collectedSales = collectedFromInvoices + collectedFromStandaloneSales + customerPaymentsSum;

  return {
    totalSales,
    totalExpenses,
    profit,
    customerCount,
    lowStockCount,
    collectedSales,
    pendingReceivables,
    totalInvoiced,
    invoiceCount: invoices.length,
    unpaidInvoiceCount,
  };
}

// Clear Session / Seeding Code
function seedDemoDataForTenant(tenantId: string) {
  const idSuffix = tenantId === 'tenant-demo'
    ? ''
    : `-${tenantId.replace(/[^a-z0-9]/gi, '').slice(-6) || Math.random().toString(36).substring(2, 6)}`;

  // Pre-configured Customers
  const customerList = [
    { name: 'Al-Khaleej Trading Corp', email: 'billing@alkhaleej.ae', phone: '+971 4 394 1029', address: 'Sheikh Zayed Road, Floor 14, Al Safa Tower, Dubai' },
    { name: 'E-Commerce Tech Center', email: 'sales@ecommercetec.com', phone: '+1 (321) 405-2094', address: '492 Tech Plaza, Seattle, WA' },
    { name: 'Global Retail Syndicate', email: 'vendors@globalretail.in', phone: '+91 22 4920 3041', address: 'Juhu Tara Rd, Santacruz West, Mumbai, Maharashtra' }
  ];
  
  const savedCustomers: Customer[] = [];
  customerList.forEach((c, index) => {
    const nextId = `CUS-${String(index + 1).padStart(4, '0')}${idSuffix}`;
    const newItem: Customer = {
      id: nextId,
      tenantId,
      name: c.name,
      email: c.email,
      phone: c.phone,
      address: c.address,
      createdAt: new Date().toISOString(),
      isApproved: true
    };
    savedCustomers.push(newItem);
    saveTenantData(KEYS.CUSTOMERS, tenantId, newItem, true);
  });

  // Pre-configured Products
  const productList = [
    { name: 'Enterprise Cloud Server Lic', sku: 'SVR-CLD-ENT', description: 'Enterprise Server Core license block, valid for 12 months subscription.', price: 1200, cost: 450, stock: 15, minStockAlert: 5 },
    { name: 'Super Ergonomic Office Chair', sku: 'CHR-ERG-900', description: 'Polished chrome frame, premium high-back mesh chair with lumbar alignment tools.', price: 350, cost: 180, stock: 40, minStockAlert: 10 },
    { name: 'Dual 4K IPS Monitor Display', sku: 'MON-4K-DL', description: 'Ultra widescreen dual multi-input IPS display monitors, extreme sRGB coverage.', price: 650, cost: 380, stock: 3, minStockAlert: 5 },
    { name: 'Premium Aluminum Desk Hub', sku: 'HUB-USB-12', description: 'Thunderbolt 4 expansion dock with dual HDMI charging, ethernet lines, multi-USB slots.', price: 120, cost: 50, stock: 12, minStockAlert: 15 }
  ];

  const savedProducts: Product[] = [];
  productList.forEach((p, index) => {
    const nextId = `PRD-${String(index + 1).padStart(4, '0')}${idSuffix}`;
    const newItem: Product = {
      id: nextId,
      tenantId,
      name: p.name,
      sku: p.sku,
      description: p.description,
      price: p.price,
      cost: p.cost,
      stock: p.stock,
      minStockAlert: p.minStockAlert,
      createdAt: new Date().toISOString()
    };
    savedProducts.push(newItem);
    saveTenantData(KEYS.PRODUCTS, tenantId, newItem, true);
  });

  // Let's seed Expenses across the last 5 Months (to build nice graphs)
  const expenseLogs = [
    { amount: 1500, category: 'Salaries', date: '2026-01-15', description: 'Core team payroll distribution', recipient: 'Staff Payroll Services' },
    { amount: 600, category: 'Rent', date: '2026-02-01', description: 'Desk space facility rental dues', recipient: 'WeWork Office Co' },
    { amount: 120, category: 'Utilities', date: '2026-02-18', description: 'High-speed Fiber optic connection', recipient: 'AT&T Business' },
    { amount: 350, category: 'Marketing', date: '2026-03-05', description: 'Social Media target ads campaign', recipient: 'Meta Platform Ads' },
    { amount: 540, category: 'Inventory Purchase', date: '2026-04-12', description: 'Purchase 3 units of MON-4K-DL display chairs', recipient: 'Wholesale Warehousing' },
    { amount: 1500, category: 'Salaries', date: '2026-05-10', description: 'Staff payroll disbursement', recipient: 'Staff Payroll' },
    { amount: 180, category: 'Operations', date: '2026-05-19', description: 'Cloud backups and firewall keys', recipient: 'Google Cloud Platform' }
  ];

  expenseLogs.forEach(exp => {
    const newItem: Expense = {
      id: 'exp-' + Math.random().toString(36).substring(2, 9),
      tenantId,
      amount: exp.amount,
      category: exp.category,
      date: exp.date,
      description: exp.description,
      recipient: exp.recipient,
      createdAt: new Date().toISOString()
    };
    saveTenantData(KEYS.EXPENSES, tenantId, newItem, true);
  });

  // Let's seed Sales across the last 5 Months (for realistic charts)
  const salesHistory = [
    { customerName: 'Al-Khaleej Trading Corp', date: '2026-01-22', amount: 2400, category: 'Product Sales', description: '2 units of Enterprise Cloud Server Lic', paymentMethod: 'bank' as const },
    { customerName: 'John Doe Logistics Ltd', date: '2026-02-11', amount: 700, category: 'Product Sales', description: '2 units of Super Ergonomic Office Chair', paymentMethod: 'card' as const },
    { customerName: 'E-Commerce Tech Center', date: '2026-03-15', amount: 350, category: 'Consulting', description: 'On-site database integration consulting session', paymentMethod: 'cash' as const },
    { customerName: 'Global Retail Syndicate', date: '2026-04-02', amount: 1950, category: 'Product Sales', description: '3 units of Dual 4K IPS Monitor Display', paymentMethod: 'bank' as const },
    { customerName: 'Al-Khaleej Trading Corp', date: '2026-05-04', amount: 1200, category: 'Product Sales', description: '1 unit of Enterprise Cloud Server Lic', paymentMethod: 'bank' as const },
    { customerName: 'E-Commerce Tech Center', date: '2026-05-18', amount: 480, category: 'Product Sales', description: '4 units of Premium Aluminum Desk Hub', paymentMethod: 'card' as const }
  ];

  salesHistory.forEach(s => {
    const newItem: Sale = {
      id: 'sale-' + Math.random().toString(36).substring(2, 9),
      tenantId,
      customerName: s.customerName,
      date: s.date,
      amount: s.amount,
      category: s.category,
      description: s.description,
      paymentMethod: s.paymentMethod,
      createdAt: new Date().toISOString()
    };
    saveTenantData(KEYS.SALES, tenantId, newItem, true);
  });

  // Let's also create 2 Sample Invoices (1 Paid, 1 Unpaid)
  const invoicesList = [
    {
      id: `INV-2026-0001${idSuffix}`,
      invoiceNumber: 'INV-2026-0001',
      customerId: savedCustomers[0].id,
      customerName: savedCustomers[0].name,
      date: '2026-05-04',
      dueDate: '2026-05-25',
      items: [
        { productId: savedProducts[0].id, productName: savedProducts[0].name, quantity: 1, price: savedProducts[0].price, total: savedProducts[0].price }
      ],
      subtotal: 1200,
      taxRate: 15,
      taxAmount: 180,
      discount: 0,
      total: 1380,
      notes: 'Please quote Invoice INV-2026-0001 in bank telegraphic transfers.',
      status: 'paid' as const
    },
    {
      id: `INV-2026-0002${idSuffix}`,
      invoiceNumber: 'INV-2026-0002',
      customerId: savedCustomers[1].id,
      customerName: savedCustomers[1].name,
      date: '2026-05-18',
      dueDate: '2026-06-02',
      items: [
        { productId: savedProducts[3].id, productName: savedProducts[3].name, quantity: 2, price: savedProducts[3].price, total: savedProducts[3].price * 2 },
        { productId: savedProducts[1].id, productName: savedProducts[1].name, quantity: 1, price: savedProducts[1].price, total: savedProducts[1].price }
      ],
      subtotal: 240 + 350, // 590
      taxRate: 15,
      taxAmount: 88.5,
      discount: 20,
      total: 658.5,
      notes: 'Deliver chairs to secondary receiving loading dock.',
      status: 'unpaid' as const
    }
  ];

  invoicesList.forEach(inv => {
    const newItem: Invoice = {
      ...inv,
      tenantId,
      createdAt: new Date().toISOString()
    };
    saveTenantData(KEYS.INVOICES, tenantId, newItem, true);
  });
}

// Support Chats & Messaging Helpers
export function getSupportChats(): ChatMessage[] {
  return getStorageArray<ChatMessage>(KEYS.SUPPORT_CHATS);
}

export function addChatMessage(
  senderEmail: string,
  senderName: string,
  receiverEmail: string,
  text: string
): ChatMessage {
  const chats = getSupportChats();
  const newMsg: ChatMessage = {
    id: 'msg-' + Math.random().toString(36).substring(2, 9),
    senderEmail,
    senderName,
    receiverEmail,
    text,
    timestamp: new Date().toISOString(),
    isRead: false
  };
  chats.push(newMsg);
  setStorageArray(KEYS.SUPPORT_CHATS, chats);
  return newMsg;
}

export function markChatAsRead(senderEmail: string, receiverEmail: string): void {
  const chats = getSupportChats();
  const sLower = senderEmail.trim().toLowerCase();
  const rLower = receiverEmail.trim().toLowerCase();
  let updated = false;
  chats.forEach(msg => {
    if (
      msg.senderEmail.trim().toLowerCase() === sLower &&
      msg.receiverEmail.trim().toLowerCase() === rLower &&
      !msg.isRead
    ) {
      msg.isRead = true;
      updated = true;
    }
  });
  if (updated) {
    setStorageArray(KEYS.SUPPORT_CHATS, chats);
  }
}

// Active User Sessions Helpers
export function getActiveSessions(): ActiveSession[] {
  clearStaleSessions();
  const nowMs = Date.now();
  return getStorageArray<ActiveSession>(KEYS.ACTIVE_SESSIONS).filter((session) => {
    const ts = getItemTimestampMs(session);
    return ts > 0 && nowMs - ts < 300000;
  });
}

export function updateActiveSession(
  userId: string,
  email: string,
  companyName: string,
  activeModule: string,
  ipAddress?: string,
  userAgent?: string,
  deviceInfo?: string,
  immediatePush: boolean = false
): void {
  let sessions = getActiveSessions();
  const now = new Date();
  
  // Prune sessions that haven't updated in 5 minutes (300000 ms) to clean database size
  sessions = sessions.filter(session => {
    try {
      const lastTime = getItemTimestampMs(session);
      return lastTime > 0 && (now.getTime() - lastTime) < 300000;
    } catch {
      return false;
    }
  });

  const normalizedEmail = (email || '').trim().toLowerCase();
  const idx = sessions.findIndex(s => s.userId === userId && (s.email || '').trim().toLowerCase() === normalizedEmail);
  
  const activeIp = ipAddress || 'Web Client';
  const activeUa = userAgent || (typeof window !== 'undefined' ? window.navigator.userAgent : 'Unknown OS');
  
  let detectedDevice = deviceInfo || 'Desktop Browser';
  if (activeUa.includes('Mobi') || activeUa.includes('Android') || activeUa.includes('iPhone')) {
    detectedDevice = 'Mobile App / Phone';
  } else if (activeUa.includes('Mac')) {
    detectedDevice = 'macOS Workstation';
  } else if (activeUa.includes('Win')) {
    detectedDevice = 'Windows Workstation';
  } else if (activeUa.includes('Linux')) {
    detectedDevice = 'Linux System';
  }

  const nowIso = now.toISOString();
  const updatedSession: ActiveSession = {
    userId,
    email,
    companyName,
    activeModule: activeModule || 'Dashboard',
    lastActiveTime: nowIso,
    updatedAt: nowIso,
    ipAddress: activeIp,
    userAgent: activeUa,
    deviceInfo: detectedDevice
  };

  if (idx !== -1) {
    sessions[idx] = updatedSession;
  } else {
    sessions.push(updatedSession);
  }

  setStorageArray(KEYS.ACTIVE_SESSIONS, sessions);
  if (immediatePush) {
    pushServerSync().catch(() => {});
  }
}

export function removeActiveSession(userId: string, email: string): void {
  if (!userId) return;
  try {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const sessions = getStorageArray<ActiveSession>(KEYS.ACTIVE_SESSIONS);
    const matching = sessions.filter(
      s => s.userId === userId && (!normalizedEmail || (s.email || '').trim().toLowerCase() === normalizedEmail)
    );
    const tombstoneIds = matching.map(s => `${s.userId}-${s.email}`);
    if (email) tombstoneIds.push(`${userId}-${email}`);
    recordTombstones(KEYS.ACTIVE_SESSIONS, Array.from(new Set(tombstoneIds)));
    const filtered = sessions.filter(
      s => !(s.userId === userId && (!normalizedEmail || (s.email || '').trim().toLowerCase() === normalizedEmail))
    );
    setStorageArray(KEYS.ACTIVE_SESSIONS, filtered);
    pushServerSync().catch(() => {});
  } catch {}
}

export function clearStaleSessions(): void {
  const sessions = getStorageArray<ActiveSession>(KEYS.ACTIVE_SESSIONS);
  const nowMs = Date.now();
  const filtered = sessions.filter(session => {
    try {
      const lastTime = getItemTimestampMs(session);
      return lastTime > 0 && (nowMs - lastTime) < 300000;
    } catch {
      return false;
    }
  });
  if (filtered.length !== sessions.length) {
    safeSetItem(KEYS.ACTIVE_SESSIONS, JSON.stringify(filtered));
  }
}

// Purchase Records database operations
export function getPurchases(tenantId: string): PurchaseRecord[] {
  const list = getStorageArray<PurchaseRecord>(KEYS.PURCHASES);
  return list.filter(item => item.tenantId === tenantId);
}

export function addPurchase(tenantId: string, data: Omit<PurchaseRecord, 'id' | 'tenantId' | 'createdAt'>): PurchaseRecord {
  const list = getStorageArray<PurchaseRecord>(KEYS.PURCHASES);
  const newId = 'pur-' + Date.now() + Math.random().toString(36).substring(2, 7);
  const nowStr = new Date().toISOString();
  
  const newItem: PurchaseRecord = stampUpdated({
    ...data,
    id: newId,
    tenantId,
    createdAt: nowStr
  });
  
  list.push(newItem);
  setStorageArray(KEYS.PURCHASES, list);
  
  // Automatically adjust product inventory stock when merchandise is purchased from supplier
  if (data.sku) {
    const products = getProducts(tenantId);
    const matchedIdx = products.findIndex(p => p.sku === data.sku);
    if (matchedIdx !== -1) {
      products[matchedIdx].stock += Math.max(0, data.quantity);
      editProduct(tenantId, products[matchedIdx]);
    }
  }

  logTenantAction(tenantId, `Recorded supplier purchase: "${newItem.itemName}" (Qty: ${newItem.quantity}, Cost: ${newItem.totalCost})`);
  return newItem;
}

export function deletePurchase(tenantId: string, id: string): void {
  const list = getStorageArray<PurchaseRecord>(KEYS.PURCHASES);
  const index = list.findIndex(item => item.tenantId === tenantId && item.id === id);
  if (index !== -1) {
    const purchase = list[index];
    recordTombstones(KEYS.PURCHASES, [id]);
    list.splice(index, 1);
    setStorageArray(KEYS.PURCHASES, list);

    // Rollback stock when cancelling/deleting a supplier purchase
    if (purchase.sku) {
      const products = getProducts(tenantId);
      const matchedIdx = products.findIndex(p => p.sku === purchase.sku);
      if (matchedIdx !== -1) {
        products[matchedIdx].stock = Math.max(0, products[matchedIdx].stock - purchase.quantity);
        editProduct(tenantId, products[matchedIdx]);
      }
    }

    logTenantAction(tenantId, `Deleted purchase record "${purchase.itemName}" (ID: ${id})`);
  }
}

export function editPurchase(tenantId: string, item: PurchaseRecord): void {
  const list = getStorageArray<PurchaseRecord>(KEYS.PURCHASES);
  const idx = list.findIndex(r => r.tenantId === tenantId && r.id === item.id);
  if (idx !== -1) {
    const prev = list[idx];
    list[idx] = stampUpdated(item, prev);
    setStorageArray(KEYS.PURCHASES, list);

    // Recalculate stock adjustments
    if (prev.sku && prev.sku !== item.sku) {
      const products = getProducts(tenantId);
      const prevIdx = products.findIndex(p => p.sku === prev.sku);
      if (prevIdx !== -1) {
        products[prevIdx].stock = Math.max(0, products[prevIdx].stock - prev.quantity);
        editProduct(tenantId, products[prevIdx]);
      }
      if (item.sku) {
        const nextProducts = getProducts(tenantId);
        const nextIdx = nextProducts.findIndex(p => p.sku === item.sku);
        if (nextIdx !== -1) {
          nextProducts[nextIdx].stock += Math.max(0, item.quantity);
          editProduct(tenantId, nextProducts[nextIdx]);
        }
      }
    } else if (item.sku) {
      const products = getProducts(tenantId);
      const matchedIdx = products.findIndex(p => p.sku === item.sku);
      if (matchedIdx !== -1) {
        const difference = item.quantity - prev.quantity;
        if (difference !== 0) {
          products[matchedIdx].stock = Math.max(0, products[matchedIdx].stock + difference);
          editProduct(tenantId, products[matchedIdx]);
        }
      }
    }

    logTenantAction(tenantId, `Updated purchase record "${item.itemName}" (Qty: ${item.quantity}, Cost: ${item.totalCost}, Status: ${item.paymentStatus})`);
  }
}

export async function resetTenantDataAsync(tenantId: string): Promise<void> {
  const cleanTenantId = (tenantId || '').trim();
  if (!cleanTenantId) return;

  // Strictly wipe ONLY records matching cleanTenantId; all other tenants remain untouched
  const sales = getStorageArray<Sale>(KEYS.SALES).filter(s => !s || s.tenantId !== cleanTenantId);
  setStorageArray(KEYS.SALES, sales);

  const expenses = getStorageArray<Expense>(KEYS.EXPENSES).filter(e => !e || e.tenantId !== cleanTenantId);
  setStorageArray(KEYS.EXPENSES, expenses);

  const purchases = getStorageArray<PurchaseRecord>(KEYS.PURCHASES).filter(p => !p || p.tenantId !== cleanTenantId);
  setStorageArray(KEYS.PURCHASES, purchases);

  const invoices = getStorageArray<Invoice>(KEYS.INVOICES).filter(i => !i || i.tenantId !== cleanTenantId);
  setStorageArray(KEYS.INVOICES, invoices);

  const customers = getStorageArray<Customer>(KEYS.CUSTOMERS).filter(c => !c || c.tenantId !== cleanTenantId);
  setStorageArray(KEYS.CUSTOMERS, customers);

  const products = getStorageArray<Product>(KEYS.PRODUCTS).filter(p => !p || p.tenantId !== cleanTenantId);
  setStorageArray(KEYS.PRODUCTS, products);

  const customerPayments = getStorageArray<CustomerPayment>(KEYS.CUSTOMER_PAYMENTS).filter(p => !p || p.tenantId !== cleanTenantId);
  setStorageArray(KEYS.CUSTOMER_PAYMENTS, customerPayments);

  const customerReturns = getStorageArray<CustomerReturn>(KEYS.CUSTOMER_RETURNS).filter(r => !r || r.tenantId !== cleanTenantId);
  setStorageArray(KEYS.CUSTOMER_RETURNS, customerReturns);

  try {
    const raw = safeGetItem('biz_suite_tenant_resets');
    const resetMap = raw ? JSON.parse(raw) || {} : {};
    resetMap[cleanTenantId] = Date.now();
    safeSetItem('biz_suite_tenant_resets', JSON.stringify(resetMap));
  } catch {}

  notifyDbUpdate();

  try {
    await fetch(getApiUrl('/api/tenant-reset'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: cleanTenantId }),
    });
  } catch (err) {
    console.warn('Background tenant reset sync failed:', err);
  }
}

export function resetTenantData(tenantId: string): void {
  resetTenantDataAsync(tenantId).catch(() => {});
}

/**
 * Ultra-robust lookup of a business tenant by short code, ID, email, or company name
 */
export function resolveTenantByCode(inputCode: string, tenants: UserTenant[]): UserTenant | null {
  if (!inputCode) return null;
  
  // Resiliently sanitise the code input:
  // - trim spaces, linebreaks, tabs
  // - remove any leading '#' or '?' or '/'
  // - strip standard prefix words like 'OMNI-' or 'TENANT-' case-insensitively
  // - strip standard prefix words like 'OMNI', 'TENANT' optionally followed by non-alphanumeric characters
  const cleanInput = inputCode
    .trim()
    .replace(/^[\s#?\/]+/, '') // strip prepended hashes, search metrics, or url paths
    .replace(/\s+/g, '')
    .replace(/^(OMNI-|TENANT-)/i, '')
    .replace(/^(OMNI|TENANT)/i, '')
    .toLowerCase();

  // 1. Direct short-code match (e.g. t7tyfjf matches "tenant-t7tyfjf")
  for (const t of tenants) {
    const cleanId = t.id.replace(/^tenant-/i, '').toLowerCase();
    if (cleanId === cleanInput) {
      return t;
    }
  }

  // 2. Exact match against database id (case-insensitive)
  for (const t of tenants) {
    if (t.id.toLowerCase() === inputCode.trim().toLowerCase()) {
      return t;
    }
    if (t.id.toLowerCase().replace(/\s+/g, '') === inputCode.trim().toLowerCase().replace(/\s+/g, '')) {
      return t;
    }
  }

  // 3. Match against email address (case-insensitive)
  for (const t of tenants) {
    if (t.email.toLowerCase() === inputCode.trim().toLowerCase()) {
      return t;
    }
  }

  // 4. Fuzzy match against company name (alphanumeric only)
  const cleanInputText = inputCode.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cleanInputText.length >= 3) {
    for (const t of tenants) {
      const cleanCompany = t.companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cleanCompany === cleanInputText) {
        return t;
      }
    }
  }

  return null;
}

// ==========================================
// CUSTOMER PAYMENTS DATABASE OPERATIONS
// ==========================================
export function getCustomerPayments(tenantId: string, customerId?: string): CustomerPayment[] {
  const list = getStorageArray<CustomerPayment>(KEYS.CUSTOMER_PAYMENTS || 'biz_suite_customer_payments');
  const tenantList = list.filter(item => item.tenantId === tenantId);
  if (customerId) {
    return tenantList.filter(item => item.customerId === customerId);
  }
  return tenantList;
}

export function addCustomerPayment(tenantId: string, data: Omit<CustomerPayment, 'id' | 'tenantId' | 'createdAt'>): CustomerPayment {
  const list = getStorageArray<CustomerPayment>(KEYS.CUSTOMER_PAYMENTS || 'biz_suite_customer_payments');
  const newId = 'pay-' + Date.now() + Math.random().toString(36).substring(2, 7);
  const nowStr = new Date().toISOString();
  
  const newItem: CustomerPayment = stampUpdated({
    ...data,
    id: newId,
    tenantId,
    createdAt: nowStr
  });
  
  list.push(newItem);
  setStorageArray(KEYS.CUSTOMER_PAYMENTS || 'biz_suite_customer_payments', list);
  const custNameAdd = getCustomers(tenantId).find(c => c.id === newItem.customerId)?.name || newItem.customerId;
  logTenantAction(tenantId, `Recorded customer payment of ${newItem.amount} (${newItem.paymentMethod}) from ${custNameAdd}`);
  return newItem;
}

export function deleteCustomerPayment(tenantId: string, id: string): void {
  const list = getStorageArray<CustomerPayment>(KEYS.CUSTOMER_PAYMENTS || 'biz_suite_customer_payments');
  const idx = list.findIndex(item => item.tenantId === tenantId && item.id === id);
  if (idx !== -1) {
    const payment = list[idx];
    recordTombstones(KEYS.CUSTOMER_PAYMENTS, [id]);
    list.splice(idx, 1);
    setStorageArray(KEYS.CUSTOMER_PAYMENTS || 'biz_suite_customer_payments', list);
    const custNameDel = getCustomers(tenantId).find(c => c.id === payment.customerId)?.name || payment.customerId;
    logTenantAction(tenantId, `Deleted customer payment record (${payment.amount}) for ${custNameDel}`);
  }
}

// ==========================================
// INCREMENTAL PARTIAL PAYMENT & RECEIVABLE SETTLEMENT HELPERS
// ==========================================
export function recordInvoicePartialPayment(
  tenantId: string,
  invoiceId: string,
  addAmount: number,
  method: 'cash' | 'card' | 'bank' | 'other',
  date?: string,
  note?: string
): Invoice | null {
  const invoices = getInvoices(tenantId);
  const inv = invoices.find(i => i.id === invoiceId);
  if (!inv || inv.status === 'normal') return null;

  const total = Math.max(0, Number(inv.total) || 0);
  const prevPaid =
    inv.status === 'paid'
      ? total
      : Math.min(total, Math.max(0, Number(inv.amountPaid) || 0));
  const remaining = Math.max(0, total - prevPaid);
  const cleanAdd = Math.max(0, Number(addAmount) || 0);
  const applied = Math.min(remaining, cleanAdd);
  if (applied <= 0) return inv;

  const nextPaid = Math.min(total, Math.round((prevPaid + applied) * 100) / 100);
  const nextDue = Math.max(0, Math.round((total - nextPaid) * 100) / 100);
  const nextStatus: Invoice['status'] =
    nextDue <= 0.005 ? 'paid' : inv.status === 'overdue' ? 'overdue' : 'unpaid';
  const payDate = date || new Date().toISOString().split('T')[0];

  const existingHistory: PaymentInstallment[] = Array.isArray(inv.paymentHistory) ? [...inv.paymentHistory] : [];
  if (existingHistory.length === 0 && prevPaid > 0) {
    existingHistory.push({
      id: 'inst-init-' + Math.random().toString(36).substring(2, 7),
      amount: prevPaid,
      date: (inv.date || payDate).split(' ')[0],
      method: inv.paymentMethod && inv.paymentMethod !== 'credit' ? inv.paymentMethod : 'cash',
      note: 'Initial paid amount',
      createdAt: inv.createdAt || new Date().toISOString(),
    });
  }

  existingHistory.push({
    id: 'inst-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    amount: applied,
    date: payDate,
    method,
    note: note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  });

  const updated: Invoice = {
    ...inv,
    amountPaid: nextPaid,
    balanceDue: nextDue <= 0.005 ? 0 : nextDue,
    status: nextStatus,
    paymentMethod: method,
    paymentHistory: existingHistory,
  };

  editInvoice(tenantId, updated);
  logTenantAction(
    tenantId,
    `Recorded partial receivable payment of ${applied.toFixed(2)} (${method.toUpperCase()}) on Invoice #${inv.invoiceNumber}. New balance due: ${(updated.balanceDue || 0).toFixed(2)}`
  );
  return updated;
}

export function recordCustomerDuesFifoPayment(
  tenantId: string,
  customerId: string,
  totalAmount: number,
  method: 'cash' | 'card' | 'bank' | 'other',
  date?: string,
  note?: string
): { appliedToInvoices: { invoiceNumber: string; applied: number }[]; surplusRecorded: number; totalApplied: number } {
  let remainingToAllocate = Math.max(0, Number(totalAmount) || 0);
  const payDate = date || new Date().toISOString().split('T')[0];
  const appliedToInvoices: { invoiceNumber: string; applied: number }[] = [];

  if (remainingToAllocate <= 0) {
    return { appliedToInvoices, surplusRecorded: 0, totalApplied: 0 };
  }

  const custUnpaidInvoices = getInvoices(tenantId)
    .filter(inv => {
      if (inv.customerId !== customerId || inv.status === 'normal' || inv.status === 'paid') return false;
      const paid = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : 0;
      const due = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : Math.max(0, (Number(inv.total) || 0) - paid);
      return due > 0.005;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let totalApplied = 0;
  for (const inv of custUnpaidInvoices) {
    if (remainingToAllocate <= 0.005) break;
    const paid = inv.amountPaid !== undefined ? Number(inv.amountPaid) || 0 : 0;
    const due = inv.balanceDue !== undefined ? Number(inv.balanceDue) || 0 : Math.max(0, (Number(inv.total) || 0) - paid);
    const applyHere = Math.min(due, remainingToAllocate);
    if (applyHere > 0) {
      recordInvoicePartialPayment(tenantId, inv.id, applyHere, method, payDate, note);
      appliedToInvoices.push({ invoiceNumber: inv.invoiceNumber, applied: applyHere });
      remainingToAllocate = Math.max(0, Math.round((remainingToAllocate - applyHere) * 100) / 100);
      totalApplied += applyHere;
    }
  }

  let surplusRecorded = 0;
  if (remainingToAllocate > 0.005) {
    addCustomerPayment(tenantId, {
      customerId,
      amount: remainingToAllocate,
      date: payDate,
      paymentMethod: method,
      referenceNote: note?.trim() || (appliedToInvoices.length > 0 ? 'Surplus advance payment after settling invoices' : undefined),
    });
    surplusRecorded = remainingToAllocate;
    totalApplied += surplusRecorded;
  }

  return { appliedToInvoices, surplusRecorded, totalApplied };
}

export function recordPurchasePartialPayment(
  tenantId: string,
  purchaseId: string,
  addAmount: number,
  method: 'cash' | 'card' | 'bank' | 'other',
  date?: string,
  note?: string
): PurchaseRecord | null {
  const purchases = getPurchases(tenantId);
  const pur = purchases.find(p => p.id === purchaseId);
  if (!pur) return null;

  const totalCost = Math.max(0, Number(pur.totalCost) || pur.quantity * pur.unitCost);
  const prevPaid =
    pur.paymentStatus === 'paid'
      ? totalCost
      : Math.min(totalCost, Math.max(0, Number(pur.amountPaid) || 0));
  const remaining = Math.max(0, totalCost - prevPaid);
  const applied = Math.min(remaining, Math.max(0, Number(addAmount) || 0));
  if (applied <= 0) return pur;

  const nextPaid = Math.min(totalCost, Math.round((prevPaid + applied) * 100) / 100);
  const nextDue = Math.max(0, Math.round((totalCost - nextPaid) * 100) / 100);
  const nextStatus: PurchaseRecord['paymentStatus'] = nextDue <= 0.005 ? 'paid' : 'partial';
  const payDate = date || new Date().toISOString().split('T')[0];

  const existingHistory: PaymentInstallment[] = Array.isArray(pur.paymentHistory) ? [...pur.paymentHistory] : [];
  if (existingHistory.length === 0 && prevPaid > 0) {
    existingHistory.push({
      id: 'pur-init-' + Math.random().toString(36).substring(2, 7),
      amount: prevPaid,
      date: pur.date || payDate,
      method: pur.paymentMethod || 'cash',
      note: 'Initial paid amount',
      createdAt: pur.createdAt || new Date().toISOString(),
    });
  }

  existingHistory.push({
    id: 'pur-inst-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    amount: applied,
    date: payDate,
    method,
    note: note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  });

  const updated: PurchaseRecord = {
    ...pur,
    amountPaid: nextPaid,
    balanceDue: nextDue <= 0.005 ? 0 : nextDue,
    paymentStatus: nextStatus,
    paymentMethod: method,
    paymentHistory: existingHistory,
  };

  editPurchase(tenantId, updated);
  return updated;
}

export function recordExpensePartialPayment(
  tenantId: string,
  expenseId: string,
  addAmount: number,
  method: 'cash' | 'card' | 'bank' | 'other',
  date?: string,
  note?: string
): Expense | null {
  const expenses = getExpenses(tenantId);
  const exp = expenses.find(e => e.id === expenseId);
  if (!exp) return null;

  const totalAmount = Math.max(0, Number(exp.amount) || 0);
  const curStatus = exp.paymentStatus || 'paid';
  const prevPaid =
    curStatus === 'paid'
      ? totalAmount
      : Math.min(totalAmount, Math.max(0, Number(exp.amountPaid) || 0));
  const remaining = Math.max(0, totalAmount - prevPaid);
  const applied = Math.min(remaining, Math.max(0, Number(addAmount) || 0));
  if (applied <= 0) return exp;

  const nextPaid = Math.min(totalAmount, Math.round((prevPaid + applied) * 100) / 100);
  const nextDue = Math.max(0, Math.round((totalAmount - nextPaid) * 100) / 100);
  const nextStatus: NonNullable<Expense['paymentStatus']> = nextDue <= 0.005 ? 'paid' : 'partial';
  const payDate = date || new Date().toISOString().split('T')[0];

  const existingHistory: PaymentInstallment[] = Array.isArray(exp.paymentHistory) ? [...exp.paymentHistory] : [];
  if (existingHistory.length === 0 && prevPaid > 0) {
    existingHistory.push({
      id: 'exp-init-' + Math.random().toString(36).substring(2, 7),
      amount: prevPaid,
      date: exp.date || payDate,
      method: exp.paymentMethod || 'cash',
      note: 'Initial paid amount',
      createdAt: exp.createdAt || new Date().toISOString(),
    });
  }

  existingHistory.push({
    id: 'exp-inst-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    amount: applied,
    date: payDate,
    method,
    note: note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  });

  const updated: Expense = {
    ...exp,
    amountPaid: nextPaid,
    balanceDue: nextDue <= 0.005 ? 0 : nextDue,
    paymentStatus: nextStatus,
    paymentMethod: method,
    paymentHistory: existingHistory,
  };

  editExpense(tenantId, updated);
  return updated;
}

// ==========================================
// CUSTOMER RETURNS DATABASE OPERATIONS
// ==========================================
export function getCustomerReturns(tenantId: string, customerId?: string): CustomerReturn[] {
  const list = getStorageArray<CustomerReturn>(KEYS.CUSTOMER_RETURNS || 'biz_suite_customer_returns');
  const tenantList = list.filter(item => item.tenantId === tenantId);
  if (customerId) {
    return tenantList.filter(item => item.customerId === customerId);
  }
  return tenantList;
}

export function addCustomerReturn(tenantId: string, data: Omit<CustomerReturn, 'id' | 'tenantId' | 'createdAt'>): CustomerReturn {
  const list = getStorageArray<CustomerReturn>(KEYS.CUSTOMER_RETURNS || 'biz_suite_customer_returns');
  const newId = 'ret-' + Date.now() + Math.random().toString(36).substring(2, 7);
  const nowStr = new Date().toISOString();
  
  const newItem: CustomerReturn = stampUpdated({
    ...data,
    id: newId,
    tenantId,
    createdAt: nowStr
  });
  
  list.push(newItem);
  setStorageArray(KEYS.CUSTOMER_RETURNS || 'biz_suite_customer_returns', list);
  
  // Automatically adjust stock upward when items are returned
  data.items.forEach(returnItem => {
    if (returnItem.productId) {
      const products = getProducts(tenantId);
      const matchedIdx = products.findIndex(p => p.id === returnItem.productId);
      if (matchedIdx !== -1) {
        products[matchedIdx].stock += Math.max(0, returnItem.quantity);
        editProduct(tenantId, products[matchedIdx]);
      }
    }
  });

  const retCustAdd = getCustomers(tenantId).find(c => c.id === newItem.customerId)?.name || newItem.customerId;
  logTenantAction(tenantId, `Recorded customer return of ${newItem.totalAmount} from ${retCustAdd}`);
  return newItem;
}

export function deleteCustomerReturn(tenantId: string, id: string): void {
  const list = getStorageArray<CustomerReturn>(KEYS.CUSTOMER_RETURNS || 'biz_suite_customer_returns');
  const idx = list.findIndex(item => item.tenantId === tenantId && item.id === id);
  if (idx !== -1) {
    const returnRecord = list[idx];
    recordTombstones(KEYS.CUSTOMER_RETURNS, [id]);
    list.splice(idx, 1);
    setStorageArray(KEYS.CUSTOMER_RETURNS || 'biz_suite_customer_returns', list);

    // Rollback stock adjustment: deduct returned items from stock inventory
    returnRecord.items.forEach(returnItem => {
      if (returnItem.productId) {
        const products = getProducts(tenantId);
        const matchedIdx = products.findIndex(p => p.id === returnItem.productId);
        if (matchedIdx !== -1) {
          products[matchedIdx].stock = Math.max(0, products[matchedIdx].stock - returnItem.quantity);
          editProduct(tenantId, products[matchedIdx]);
        }
      }
    });

    const retCustDel = getCustomers(tenantId).find(c => c.id === returnRecord.customerId)?.name || returnRecord.customerId;
    logTenantAction(tenantId, `Deleted customer return record (${returnRecord.totalAmount}) for ${retCustDel}`);
  }
}


