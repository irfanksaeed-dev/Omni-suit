import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, setLogLevel, terminate } from "firebase/firestore";

const DB_FILE = "/tmp/biz_suite_db.json";
const DB_BACKUP_FILE = "/tmp/biz_suite_db.bak.json";
const FIRESTORE_DISABLED_FILE = "/tmp/firestore_disabled";

// In-memory cache of the database state
let databaseState: Record<string, any> = {};

// All business & live active-session presence keys sync across ais-dev / ais-pre instances
const VOLATILE_LOCAL_ONLY_KEYS = new Set<string>();

function persistDatabaseToDisk() {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const serialized = JSON.stringify(databaseState, null, 2);
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, serialized, "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
    // Keep a secondary backup copy in case primary write is ever interrupted externally
    try {
      fs.writeFileSync(`${DB_BACKUP_FILE}.tmp`, serialized, "utf-8");
      fs.renameSync(`${DB_BACKUP_FILE}.tmp`, DB_BACKUP_FILE);
    } catch {}
  } catch (err) {
    console.error("Failed atomic persistence write:", err);
  }
}

interface DeletedRegistry {
  records: Record<string, Record<string, number>>;
  clearedLogsAt?: number;
}

function normalizeDeletedRegistry(raw: any): DeletedRegistry {
  const result: DeletedRegistry = { records: {} };
  if (!raw || typeof raw !== "object") return result;
  if (raw.records && typeof raw.records === "object") {
    for (const [k, map] of Object.entries(raw.records)) {
      if (map && typeof map === "object") {
        const cleanMap: Record<string, number> = {};
        for (const [id, ts] of Object.entries(map as Record<string, any>)) {
          const num = Number(ts);
          if (!Number.isNaN(num) && num > 0) cleanMap[id] = num;
        }
        result.records[k] = cleanMap;
      }
    }
  }
  if (raw.clearedLogsAt && !Number.isNaN(Number(raw.clearedLogsAt))) {
    result.clearedLogsAt = Number(raw.clearedLogsAt);
  }
  return result;
}

function mergeDeletedRegistries(aRaw: any, bRaw: any): DeletedRegistry {
  const a = normalizeDeletedRegistry(aRaw);
  const b = normalizeDeletedRegistry(bRaw);
  const merged: DeletedRegistry = { records: {} };
  const allKeys = new Set([...Object.keys(a.records), ...Object.keys(b.records)]);
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000; // retain tombstones 30 days
  for (const k of allKeys) {
    const combined: Record<string, number> = {};
    const mA = a.records[k] || {};
    const mB = b.records[k] || {};
    for (const [id, ts] of Object.entries(mA)) {
      if (ts >= cutoff) combined[id] = ts;
    }
    for (const [id, ts] of Object.entries(mB)) {
      if (ts >= cutoff) combined[id] = Math.max(combined[id] || 0, ts);
    }
    const entries = Object.entries(combined);
    if (entries.length > 1500) {
      entries.sort((x, y) => y[1] - x[1]);
      merged.records[k] = Object.fromEntries(entries.slice(0, 1500));
    } else if (entries.length > 0) {
      merged.records[k] = combined;
    }
  }
  const maxCleared = Math.max(a.clearedLogsAt || 0, b.clearedLogsAt || 0);
  if (maxCleared > 0) merged.clearedLogsAt = maxCleared;
  return merged;
}

function getRecordId(item: any): string | null {
  if (!item || typeof item !== "object") return null;
  return item.id || (item.userId ? `${item.userId}-${item.email}` : null);
}

function getItemTimestampMs(item: any): number {
  const raw = item?.updatedAt || item?.lastActiveTime || item?.createdAt || item?.timestamp || "";
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isRecordDeleted(key: string, item: any, deletedReg: DeletedRegistry): boolean {
  if (!item) return true;
  if (key === "biz_suite_access_logs" && deletedReg.clearedLogsAt) {
    const ts = item.timestamp ? Date.parse(item.timestamp) : 0;
    if (!ts || Number.isNaN(ts) || ts <= deletedReg.clearedLogsAt) return true;
  }
  const id = getRecordId(item);
  if (!id) return false;
  const deletedAt = deletedReg.records?.[key]?.[id];
  if (!deletedAt) return false;
  const itemTs = getItemTimestampMs(item);
  return !itemTs || deletedAt >= itemTs;
}

function isPreResetStaleItem(key: string, item: any, tenantResetMap: Record<string, number>): boolean {
  if (
    key === "biz_suite_tenants" ||
    key === "biz_suite_access_logs" ||
    key === "biz_suite_support_chats" ||
    key === "biz_suite_active_sessions" ||
    key === "biz_suite_custom_invites"
  ) {
    return false;
  }
  const tid = item?.tenantId;
  if (!tid || !tenantResetMap[tid]) return false;
  const resetAt = Number(tenantResetMap[tid]);
  const createdMs = getItemTimestampMs(item);
  return !createdMs || createdMs <= resetAt;
}

const SUPER_ADMIN_EMAIL = "irfanksaeed@gmail.com";

function enforceTenantRolePolicy(item: any): any {
  if (!item || typeof item !== "object") return item;
  const emailLower = String(item.email || "").trim().toLowerCase();
  const desiredRole = emailLower === SUPER_ADMIN_EMAIL ? "admin" : "user";
  if (item.role === desiredRole) return item;
  return { ...item, role: desiredRole };
}

function mergeArrayRecords(
  key: string,
  existingArray: any[],
  incomingArray: any[],
  deletedReg: DeletedRegistry,
  tenantResetMap: Record<string, number>,
  isCallerAdmin: boolean
): any[] {
  const cleanExisting = Array.isArray(existingArray)
    ? existingArray.filter((item) => !isPreResetStaleItem(key, item, tenantResetMap) && !isRecordDeleted(key, item, deletedReg))
    : [];
  const cleanIncoming = Array.isArray(incomingArray)
    ? incomingArray.filter((item) => !isPreResetStaleItem(key, item, tenantResetMap) && !isRecordDeleted(key, item, deletedReg))
    : [];

  const mergedMap = new Map<string, any>();
  cleanExisting.forEach((item) => {
    const id = getRecordId(item);
    if (id) mergedMap.set(id, item);
  });

  cleanIncoming.forEach((item) => {
    const id = getRecordId(item);
    if (!id) return;
    const existing = mergedMap.get(id);
    if (existing) {
      const existingTs = getItemTimestampMs(existing);
      const incomingTs = getItemTimestampMs(item);
      let mergedItem =
        existingTs > incomingTs
          ? { ...item, ...existing }
          : { ...existing, ...item };

      if (!isCallerAdmin) {
        if (key === "biz_suite_tenants") {
          if (existing.isActive === false && item.isActive === true) {
            mergedItem.isActive = false;
          }
          if (existing.subscriptionStatus === "locked" && item.subscriptionStatus !== "locked") {
            mergedItem.subscriptionStatus = "locked";
          }
        }
      }
      mergedMap.set(id, mergedItem);
    } else {
      mergedMap.set(id, item);
    }
  });

  let mergedArray = Array.from(mergedMap.values());
  if (key === "biz_suite_tenants") {
    mergedArray = mergedArray.map(enforceTenantRolePolicy);
  }
  if (key === "biz_suite_access_logs") {
    mergedArray.sort((a, b) => (Date.parse(b.timestamp || "") || 0) - (Date.parse(a.timestamp || "") || 0));
    mergedArray = mergedArray.slice(0, 200);
  } else if (key === "biz_suite_active_sessions") {
    const activeCutoff = Date.now() - 5 * 60 * 1000;
    mergedArray = mergedArray.filter((sess) => {
      const ts = getItemTimestampMs(sess);
      return ts > activeCutoff;
    });
  }
  return mergedArray;
}

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function readFirestoreDisabledFlag(): boolean {
  try {
    if (!fs.existsSync(FIRESTORE_DISABLED_FILE)) return false;
    const raw = fs.readFileSync(FIRESTORE_DISABLED_FILE, "utf-8").trim();
    const today = getUtcDateKey();
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      if (parsed?.utcDate && parsed.utcDate === today) {
        return true;
      }
      // New UTC day started — allow retrying Firestore after daily quota reset
      try { fs.unlinkSync(FIRESTORE_DISABLED_FILE); } catch {}
      return false;
    }
    const stat = fs.statSync(FIRESTORE_DISABLED_FILE);
    const mtimeUtc = new Date(stat.mtimeMs).toISOString().slice(0, 10);
    if (mtimeUtc === today) return true;
    try { fs.unlinkSync(FIRESTORE_DISABLED_FILE); } catch {}
    return false;
  } catch {
    return false;
  }
}

let isFirestoreDisabled = readFirestoreDisabledFlag();

function isFirestoreQuotaError(err: any): boolean {
  const msg = String(err?.message || err || "");
  const code = String(err?.code || "");
  return (
    code === "resource-exhausted" ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("resource-exhausted") ||
    msg.toLowerCase().includes("quota")
  );
}

// Initialize Firebase SDK
const configPath = path.join(process.cwd(), "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
const firebaseApp = initializeApp(firebaseConfig);

let db: any = null;
function getFirestoreDb() {
  if (isFirestoreDisabled) return null;
  if (!db) {
    try {
      console.log("Initializing Firebase Firestore client lazily...");
      db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
      try {
        setLogLevel("silent");
      } catch (e) {}
    } catch (e: any) {
      console.error("Failed to initialize Firestore, shutting down DB sync:", e);
      isFirestoreDisabled = true;
      try {
        fs.writeFileSync(FIRESTORE_DISABLED_FILE, JSON.stringify({ disabledAt: new Date().toISOString(), utcDate: getUtcDateKey() }), "utf-8");
      } catch (writeErr) {}
      return null;
    }
  }
  return db;
}

const SERVER_INSTANCE_ID = "srv-" + crypto.randomUUID().slice(0, 8);

const CRITICAL_SYNC_KEYS = new Set([
  "biz_suite_tenants",
  "biz_suite_custom_invites",
  "biz_suite_customers",
  "biz_suite_support_chats",
  "biz_suite_access_logs",
  "biz_suite_deleted_ids",
  "biz_suite_tenant_resets",
  "biz_suite_require_admin_approval",
]);

const ALL_FIRESTORE_KEYS = [
  "biz_suite_tenants",
  "biz_suite_customers",
  "biz_suite_products",
  "biz_suite_invoices",
  "biz_suite_sales",
  "biz_suite_expenses",
  "biz_suite_access_logs",
  "biz_suite_support_chats",
  "biz_suite_active_sessions",
  "biz_suite_purchases",
  "biz_suite_customer_payments",
  "biz_suite_customer_returns",
  "biz_suite_custom_invites",
  "biz_suite_tenant_resets",
  "biz_suite_deleted_ids",
  "biz_suite_require_admin_approval",
];

const LEGACY_CRITICAL_AUTH_KEYS = [
  "biz_suite_tenants",
  "biz_suite_custom_invites",
  "biz_suite_customers",
  "biz_suite_deleted_ids",
  "biz_suite_tenant_resets",
];

interface SyncMetaKeyEntry {
  ver: number;
  writer: string;
}

interface SyncMetaDoc {
  updatedAt: number;
  lastWriter: string;
  keys: Record<string, SyncMetaKeyEntry>;
}

const pendingFirestoreKeys = new Set<string>();
let firestoreFlushTimer: ReturnType<typeof setTimeout> | null = null;
let firestoreFlushPromise: Promise<void> | null = null;
let lastPulledMetaKeys: Record<string, SyncMetaKeyEntry> = {};
let lastMetaCheckAt = 0;
let lastForceMetaCheckAt = 0;
let hasCheckedMissingMetaFallback = false;
let activeSyncPullPromise: Promise<void> | null = null;

async function disableFirestoreAndClose() {
  isFirestoreDisabled = true;
  pendingFirestoreKeys.clear();
  if (firestoreFlushTimer) {
    clearTimeout(firestoreFlushTimer);
    firestoreFlushTimer = null;
  }
  try {
    setLogLevel("silent");
  } catch {}
  try {
    fs.writeFileSync(
      FIRESTORE_DISABLED_FILE,
      JSON.stringify({ disabledAt: new Date().toISOString(), utcDate: getUtcDateKey(), reason: "quota_or_error" }),
      "utf-8"
    );
  } catch (e) {}
  if (db) {
    const closingDb = db;
    db = null;
    try {
      await terminate(closingDb).catch(() => {});
    } catch {}
  }
}

async function flushPendingKeysToFirestore(): Promise<void> {
  if (isFirestoreDisabled || pendingFirestoreKeys.size === 0) return;
  if (firestoreFlushPromise) return firestoreFlushPromise;

  firestoreFlushPromise = (async () => {
    try {
      while (!isFirestoreDisabled && pendingFirestoreKeys.size > 0) {
        const keysBatch = Array.from(pendingFirestoreKeys).filter(
          (key) => !VOLATILE_LOCAL_ONLY_KEYS.has(key) && databaseState[key] !== undefined
        );
        pendingFirestoreKeys.clear();
        if (keysBatch.length === 0) break;

        const firestoreDb = getFirestoreDb();
        if (!firestoreDb || isFirestoreDisabled) break;

        const metaRef = doc(firestoreDb, "app_state", "_sync_meta");
        let remoteMeta: SyncMetaDoc = { updatedAt: 0, lastWriter: "", keys: {} };
        try {
          const metaSnap = await getDoc(metaRef);
          if (metaSnap.exists()) {
            const raw = metaSnap.data() as any;
            if (raw && typeof raw.keys === "object") {
              remoteMeta = {
                updatedAt: Number(raw.updatedAt || 0),
                lastWriter: String(raw.lastWriter || ""),
                keys: { ...raw.keys },
              };
            }
          }
        } catch {}

        // If another server wrote newer versions of any key we are about to flush (or tombstones/resets),
        // fetch & merge them first so we never clobber concurrent cross-server changes.
        const collidingKeys = new Set<string>();
        for (const k of keysBatch) {
          const remoteVer = Number(remoteMeta.keys[k]?.ver || 0);
          const localVer = Number(lastPulledMetaKeys[k]?.ver || 0);
          if (remoteVer > localVer) {
            collidingKeys.add(k);
          }
        }
        if (collidingKeys.size > 0) {
          for (const dep of ["biz_suite_deleted_ids", "biz_suite_tenant_resets"]) {
            if (Number(remoteMeta.keys[dep]?.ver || 0) > Number(lastPulledMetaKeys[dep]?.ver || 0)) {
              collidingKeys.add(dep);
            }
          }
          const remoteDocs: Record<string, any> = {};
          await Promise.all(
            Array.from(collidingKeys).map(async (k) => {
              const snap = await getDoc(doc(firestoreDb, "app_state", k));
              if (snap.exists()) remoteDocs[k] = snap.data().data;
            })
          );
          if (remoteDocs["biz_suite_tenant_resets"] !== undefined) {
            const mergedResets: Record<string, number> = { ...(remoteDocs["biz_suite_tenant_resets"] || {}) };
            for (const [tid, ts] of Object.entries(databaseState["biz_suite_tenant_resets"] || {})) {
              mergedResets[tid] = Math.max(Number(mergedResets[tid] || 0), Number(ts || 0));
            }
            databaseState["biz_suite_tenant_resets"] = mergedResets;
          }
          if (remoteDocs["biz_suite_deleted_ids"] !== undefined) {
            databaseState["biz_suite_deleted_ids"] = mergeDeletedRegistries(
              databaseState["biz_suite_deleted_ids"],
              remoteDocs["biz_suite_deleted_ids"]
            );
          }
          const mergedResets = databaseState["biz_suite_tenant_resets"] || {};
          const mergedDeleted = normalizeDeletedRegistry(databaseState["biz_suite_deleted_ids"]);
          for (const k of collidingKeys) {
            if (k === "biz_suite_tenant_resets" || k === "biz_suite_deleted_ids" || k === "biz_suite_require_admin_approval") {
              continue;
            }
            const localArr = Array.isArray(databaseState[k]) ? databaseState[k] : [];
            const cloudArr = Array.isArray(remoteDocs[k]) ? remoteDocs[k] : [];
            databaseState[k] = mergeArrayRecords(k, cloudArr, localArr, mergedDeleted, mergedResets, true);
          }
          persistDatabaseToDisk();
        }

        const nextMetaKeys: Record<string, SyncMetaKeyEntry> = { ...remoteMeta.keys };
        const flushNow = Date.now();
        for (const key of keysBatch) {
          if (isFirestoreDisabled || VOLATILE_LOCAL_ONLY_KEYS.has(key)) continue;
          if (databaseState[key] === undefined) continue;
          const docRef = doc(firestoreDb, "app_state", key);
          await setDoc(docRef, { data: databaseState[key] });
          const nextVer = Math.max(
            flushNow,
            Number(nextMetaKeys[key]?.ver || 0) + 1,
            Number(lastPulledMetaKeys[key]?.ver || 0) + 1
          );
          nextMetaKeys[key] = { ver: nextVer, writer: SERVER_INSTANCE_ID };
        }

        if (!isFirestoreDisabled) {
          const nextMetaDoc: SyncMetaDoc = {
            updatedAt: Date.now(),
            lastWriter: SERVER_INSTANCE_ID,
            keys: nextMetaKeys,
          };
          await setDoc(metaRef, nextMetaDoc);
          lastPulledMetaKeys = { ...nextMetaKeys };
          lastMetaCheckAt = Date.now();
        }
      }
    } catch (fbErr: any) {
      const msg = fbErr?.message || String(fbErr);
      if (isFirestoreQuotaError(fbErr)) {
        console.warn("Firestore daily quota reached; switching to local disk persistence until next UTC day.");
        await disableFirestoreAndClose();
      } else {
        console.warn("Firestore background flush skipped (operating on local disk persistence):", msg);
      }
    } finally {
      firestoreFlushPromise = null;
    }
  })();

  return firestoreFlushPromise;
}

function scheduleFirestoreFlush(keys: string[], immediate = false): Promise<void> | void {
  if (isFirestoreDisabled) return;
  let added = false;
  for (const k of keys) {
    if (!VOLATILE_LOCAL_ONLY_KEYS.has(k)) {
      pendingFirestoreKeys.add(k);
      added = true;
    }
  }
  if (!added) return;
  if (firestoreFlushTimer) {
    clearTimeout(firestoreFlushTimer);
    firestoreFlushTimer = null;
  }
  if (immediate) {
    return flushPendingKeysToFirestore().catch(() => {});
  }
  firestoreFlushTimer = setTimeout(() => {
    firestoreFlushTimer = null;
    flushPendingKeysToFirestore().catch(() => {});
  }, 4000);
}

async function syncFromFirestoreIfNewer(force = false): Promise<void> {
  if (isFirestoreDisabled) return;
  const now = Date.now();
  if (!force && now - lastMetaCheckAt < 9000) return;
  if (force && now - lastForceMetaCheckAt < 1500) return;
  if (activeSyncPullPromise) return activeSyncPullPromise;

  activeSyncPullPromise = (async () => {
    try {
      const firestoreDb = getFirestoreDb();
      if (!firestoreDb || isFirestoreDisabled) return;
      const metaRef = doc(firestoreDb, "app_state", "_sync_meta");
      const metaSnap = await getDoc(metaRef);
      lastMetaCheckAt = Date.now();
      if (force) lastForceMetaCheckAt = Date.now();

      let keysToFetch: string[] = [];
      let remoteKeysMap: Record<string, SyncMetaKeyEntry> = {};

      if (metaSnap.exists()) {
        const raw = metaSnap.data() as any;
        remoteKeysMap = (raw && typeof raw.keys === "object" ? raw.keys : {}) as Record<string, SyncMetaKeyEntry>;
        for (const key of ALL_FIRESTORE_KEYS) {
          const remoteEntry = remoteKeysMap[key];
          const localVer = Number(lastPulledMetaKeys[key]?.ver || 0);
          if (remoteEntry && Number(remoteEntry.ver || 0) > localVer) {
            keysToFetch.push(key);
          }
        }
      } else if (force && !hasCheckedMissingMetaFallback) {
        hasCheckedMissingMetaFallback = true;
        keysToFetch = [...LEGACY_CRITICAL_AUTH_KEYS];
      }

      if (keysToFetch.length === 0) return;

      for (const depKey of ["biz_suite_deleted_ids", "biz_suite_tenant_resets"]) {
        if (!keysToFetch.includes(depKey) && (remoteKeysMap[depKey] || !metaSnap.exists())) {
          keysToFetch.push(depKey);
        }
      }

      const cloudDocs: Record<string, any> = {};
      await Promise.all(
        keysToFetch.map(async (k) => {
          const snap = await getDoc(doc(firestoreDb, "app_state", k));
          if (snap.exists()) {
            cloudDocs[k] = snap.data().data;
          }
        })
      );

      let anyStateChanged = false;
      if (cloudDocs["biz_suite_tenant_resets"] !== undefined) {
        const localResets = databaseState["biz_suite_tenant_resets"] || {};
        const cloudResets = cloudDocs["biz_suite_tenant_resets"] || {};
        const mergedResets: Record<string, number> = { ...cloudResets };
        for (const [tid, ts] of Object.entries(localResets)) {
          mergedResets[tid] = Math.max(Number(mergedResets[tid] || 0), Number(ts || 0));
        }
        if (JSON.stringify(databaseState["biz_suite_tenant_resets"]) !== JSON.stringify(mergedResets)) {
          databaseState["biz_suite_tenant_resets"] = mergedResets;
          anyStateChanged = true;
        }
      }

      if (cloudDocs["biz_suite_deleted_ids"] !== undefined) {
        const mergedDeleted = mergeDeletedRegistries(
          databaseState["biz_suite_deleted_ids"],
          cloudDocs["biz_suite_deleted_ids"]
        );
        if (JSON.stringify(databaseState["biz_suite_deleted_ids"]) !== JSON.stringify(mergedDeleted)) {
          databaseState["biz_suite_deleted_ids"] = mergedDeleted;
          anyStateChanged = true;
        }
      }

      const mergedResets = databaseState["biz_suite_tenant_resets"] || {};
      const mergedDeleted = normalizeDeletedRegistry(databaseState["biz_suite_deleted_ids"]);

      for (const k of keysToFetch) {
        if (k === "biz_suite_tenant_resets" || k === "biz_suite_deleted_ids") {
          if (remoteKeysMap[k]) lastPulledMetaKeys[k] = remoteKeysMap[k];
          continue;
        }
        if (k === "biz_suite_require_admin_approval") {
          if (cloudDocs[k] !== undefined && databaseState[k] !== cloudDocs[k]) {
            databaseState[k] = cloudDocs[k];
            anyStateChanged = true;
          }
          if (remoteKeysMap[k]) lastPulledMetaKeys[k] = remoteKeysMap[k];
          continue;
        }
        const localArr = Array.isArray(databaseState[k]) ? databaseState[k] : [];
        const cloudArr = Array.isArray(cloudDocs[k]) ? cloudDocs[k] : [];
        const merged = mergeArrayRecords(k, localArr, cloudArr, mergedDeleted, mergedResets, true);
        if (JSON.stringify(localArr) !== JSON.stringify(merged)) {
          databaseState[k] = merged;
          anyStateChanged = true;
        }
        if (remoteKeysMap[k]) {
          lastPulledMetaKeys[k] = remoteKeysMap[k];
        }
      }

      if (anyStateChanged) {
        persistDatabaseToDisk();
      }
    } catch (err: any) {
      if (isFirestoreQuotaError(err)) {
        console.warn("Firestore quota reached during incremental sync; switching to local disk persistence.");
        await disableFirestoreAndClose();
      } else {
        console.warn("Incremental Firestore check skipped:", err?.message || err);
      }
    } finally {
      activeSyncPullPromise = null;
    }
  })();

  return activeSyncPullPromise;
}

// Lazy-initialization of the GoogleGenAI client (to prevent startup failure if key is missing)
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is not defined");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Function to extract structured real-time tenant context for AI grounding
function getTenantContext(tenantId: string) {
  const tenants = Array.isArray(databaseState["biz_suite_tenants"]) ? databaseState["biz_suite_tenants"] : [];
  const tenant = tenants.find((t: any) => t && t.id === tenantId);
  const companyName = tenant?.companyName || "Our Enterprise";
  const currency = tenant?.currency || "USD";

  const customers = (Array.isArray(databaseState["biz_suite_customers"]) ? databaseState["biz_suite_customers"] : []).filter((c: any) => c && c.tenantId === tenantId);
  const products = (Array.isArray(databaseState["biz_suite_products"]) ? databaseState["biz_suite_products"] : []).filter((p: any) => p && p.tenantId === tenantId);
  const sales = (Array.isArray(databaseState["biz_suite_sales"]) ? databaseState["biz_suite_sales"] : []).filter((s: any) => s && s.tenantId === tenantId);
  const expenses = (Array.isArray(databaseState["biz_suite_expenses"]) ? databaseState["biz_suite_expenses"] : []).filter((e: any) => e && e.tenantId === tenantId);
  const invoices = (Array.isArray(databaseState["biz_suite_invoices"]) ? databaseState["biz_suite_invoices"] : []).filter((inv: any) => inv && inv.tenantId === tenantId);
  const purchases = (Array.isArray(databaseState["biz_suite_purchases"]) ? databaseState["biz_suite_purchases"] : []).filter((p: any) => p && p.tenantId === tenantId);
  const customerPayments = (Array.isArray(databaseState["biz_suite_customer_payments"]) ? databaseState["biz_suite_customer_payments"] : []).filter((p: any) => p && p.tenantId === tenantId);
  const customerReturns = (Array.isArray(databaseState["biz_suite_customer_returns"]) ? databaseState["biz_suite_customer_returns"] : []).filter((r: any) => r && r.tenantId === tenantId);

  const isLegacySeed = (inv: any) => {
    const id = String(inv?.id || "");
    const num = String(inv?.invoiceNumber || "");
    return id.startsWith("INV-SEED-") || num.startsWith("INV-00");
  };

  const linkedInvoiceIds = new Set(sales.map((s: any) => s?.invoiceId).filter(Boolean));
  const unlinkedInvoices = invoices.filter((inv: any) => !linkedInvoiceIds.has(inv.id) && !isLegacySeed(inv));

  const salesFromRecords = sales.reduce((sum: number, s: any) => sum + (Number(s?.amount) || 0), 0);
  const salesFromUnlinkedInvoices = unlinkedInvoices.reduce((sum: number, inv: any) => sum + (Number(inv?.total) || 0), 0);
  const totalSales = salesFromRecords + salesFromUnlinkedInvoices;
  const totalExpenses = expenses.reduce((sum: number, e: any) => sum + (Number(e?.amount) || 0), 0);
  const profit = totalSales - totalExpenses;
  const profitMarginPct = totalSales > 0 ? Number(((profit / totalSales) * 100).toFixed(1)) : 0;

  const totalInvoiced = invoices.reduce((sum: number, inv: any) => sum + (Number(inv?.total) || 0), 0);
  let collectedFromInvoices = 0;
  let dueFromInvoices = 0;
  let unpaidInvoiceCount = 0;
  let overdueInvoiceCount = 0;

  const customerDuesMap = new Map<string, { customerName: string; phone: string; email: string; totalDue: number; invoices: string[]; hasOverdue: boolean }>();
  const customerById = new Map<string, any>(customers.map((c: any) => [c.id, c]));

  invoices.forEach((inv: any) => {
    const total = Number(inv?.total) || 0;
    if (inv?.status === "paid" || inv?.status === "normal") {
      collectedFromInvoices += total;
      return;
    }
    const paidVal = inv?.amountPaid !== undefined ? Math.min(total, Math.max(0, Number(inv.amountPaid) || 0)) : 0;
    const dueVal = inv?.balanceDue !== undefined ? Math.max(0, Number(inv.balanceDue) || 0) : Math.max(0, total - paidVal);
    collectedFromInvoices += paidVal;
    dueFromInvoices += dueVal;
    if (dueVal > 0 || inv?.status === "unpaid" || inv?.status === "overdue") {
      unpaidInvoiceCount += 1;
      if (inv?.status === "overdue") overdueInvoiceCount += 1;
      const cust = customerById.get(inv?.customerId);
      const key = String(inv?.customerId || inv?.customerName || "unknown");
      const existing = customerDuesMap.get(key) || {
        customerName: cust?.name || inv?.customerName || "Customer",
        phone: cust?.phone || "",
        email: cust?.email || "",
        totalDue: 0,
        invoices: [],
        hasOverdue: false,
      };
      existing.totalDue += dueVal;
      if (inv?.invoiceNumber) existing.invoices.push(inv.invoiceNumber);
      if (inv?.status === "overdue") existing.hasOverdue = true;
      customerDuesMap.set(key, existing);
    }
  });

  const invoiceIdsSet = new Set(invoices.map((i: any) => i.id));
  let collectedFromStandaloneSales = 0;
  let dueFromStandaloneSales = 0;
  sales.forEach((s: any) => {
    if (s?.invoiceId && invoiceIdsSet.has(s.invoiceId)) return;
    const amt = Number(s?.amount) || 0;
    if (s?.paymentMethod === "credit" || s?.isCredit) {
      dueFromStandaloneSales += amt;
    } else {
      collectedFromStandaloneSales += amt;
    }
  });

  const customerPaymentsSum = customerPayments.reduce((sum: number, p: any) => sum + (Number(p?.amount) || 0), 0);
  const pendingReceivables = Math.max(0, dueFromInvoices + dueFromStandaloneSales - customerPaymentsSum);
  const collectedSales = collectedFromInvoices + collectedFromStandaloneSales + customerPaymentsSum;

  const totalPurchases = purchases.reduce((sum: number, p: any) => sum + (Number(p?.totalCost) || 0), 0);
  const totalReturns = customerReturns.reduce((sum: number, r: any) => sum + (Number(r?.totalAmount) || Number(r?.totalRefund) || Number(r?.amount) || 0), 0);

  const inventoryCostValue = products.reduce((sum: number, p: any) => sum + Math.max(0, Number(p?.stock) || 0) * Math.max(0, Number(p?.cost) || 0), 0);
  const inventoryRetailValue = products.reduce((sum: number, p: any) => sum + Math.max(0, Number(p?.stock) || 0) * Math.max(0, Number(p?.price) || 0), 0);

  const outOfStockProducts = products.filter((p: any) => (Number(p?.stock) || 0) <= 0).map((p: any) => ({ name: p.name, sku: p.sku, cost: Number(p.cost) || 0, price: Number(p.price) || 0 }));
  const lowStockProducts = products.filter((p: any) => (Number(p?.stock) || 0) > 0 && (Number(p?.stock) || 0) <= (Number(p?.minStockAlert) || 0)).map((p: any) => ({ name: p.name, sku: p.sku, stock: Number(p.stock) || 0, minStockAlert: Number(p.minStockAlert) || 0 }));
  const lowMarginProducts = products.filter((p: any) => {
    const price = Number(p?.price) || 0;
    const cost = Number(p?.cost) || 0;
    if (price <= 0) return false;
    return cost >= price || (price - cost) / price < 0.15;
  }).map((p: any) => {
    const price = Number(p?.price) || 0;
    const cost = Number(p?.cost) || 0;
    const marginPct = price > 0 ? Number((((price - cost) / price) * 100).toFixed(1)) : 0;
    return { name: p.name, cost, price, marginPct, stock: Number(p?.stock) || 0 };
  });

  const expenseCategoryTotals: Record<string, number> = {};
  expenses.forEach((e: any) => {
    const cat = String(e?.category || "General").trim() || "General";
    expenseCategoryTotals[cat] = (expenseCategoryTotals[cat] || 0) + (Number(e?.amount) || 0);
  });
  const expenseByCategory = Object.entries(expenseCategoryTotals)
    .map(([category, amount]) => ({
      category,
      amount,
      sharePct: totalExpenses > 0 ? Number(((amount / totalExpenses) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const productPerfMap = new Map<string, { name: string; qtySold: number; revenue: number }>();
  invoices.forEach((inv: any) => {
    if (!Array.isArray(inv?.items)) return;
    inv.items.forEach((item: any) => {
      const name = String(item?.productName || item?.name || "").trim();
      if (!name) return;
      const cur = productPerfMap.get(name) || { name, qtySold: 0, revenue: 0 };
      cur.qtySold += Number(item?.quantity) || 0;
      cur.revenue += Number(item?.total) || (Number(item?.quantity) || 0) * (Number(item?.price) || 0);
      productPerfMap.set(name, cur);
    });
  });
  const topSellingProducts = Array.from(productPerfMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  const topOwingCustomers = Array.from(customerDuesMap.values()).sort((a, b) => b.totalDue - a.totalDue).slice(0, 10);

  return {
    companyName,
    currency,
    language: tenant?.language || "en",
    totalSales,
    totalExpenses,
    profit,
    profitMarginPct,
    totalInvoiced,
    collectedSales,
    pendingReceivables,
    unpaidInvoiceCount,
    overdueInvoiceCount,
    totalPurchases,
    purchaseCount: purchases.length,
    totalReturns,
    returnsCount: customerReturns.length,
    customerCount: customers.length,
    productCount: products.length,
    lowStockCount: outOfStockProducts.length + lowStockProducts.length,
    outOfStockCount: outOfStockProducts.length,
    inventoryCostValue,
    inventoryRetailValue,
    outOfStockProducts: outOfStockProducts.slice(0, 15),
    lowStockProducts: lowStockProducts.slice(0, 15),
    lowMarginProducts: lowMarginProducts.slice(0, 15),
    expenseByCategory: expenseByCategory.slice(0, 10),
    topOwingCustomers,
    topSellingProducts,
    customers: customers.slice(0, 40).map((c: any) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone })),
    products: products.slice(0, 40).map((p: any) => ({ id: p.id, name: p.name, sku: p.sku, cost: Number(p.cost) || 0, price: Number(p.price) || 0, stock: Number(p.stock) || 0, minStockAlert: Number(p.minStockAlert) || 0 })),
    sales: sales.slice(-15).map((s: any) => ({ date: s.date, amount: Number(s.amount) || 0, category: s.category, customerName: s.customerName, description: s.description })),
    expenses: expenses.slice(-15).map((e: any) => ({ date: e.date, amount: Number(e.amount) || 0, category: e.category, recipient: e.recipient, description: e.description })),
    invoices: invoices.slice(-15).map((inv: any) => ({ id: inv.id, invoiceNumber: inv.invoiceNumber, customerName: inv.customerName, total: Number(inv.total) || 0, balanceDue: Number(inv.balanceDue ?? 0), status: inv.status, date: inv.date, dueDate: inv.dueDate })),
    purchases: purchases.slice(-10).map((p: any) => ({ date: p.date, supplierName: p.supplierName || p.vendorName, productName: p.itemName || p.productName, totalCost: Number(p.totalCost) || 0, quantity: Number(p.quantity) || 0 })),
    returns: customerReturns.slice(-10).map((r: any) => ({ date: r.date, customerName: customerById.get(r?.customerId)?.name || r?.customerName || "", amount: Number(r?.totalAmount) || Number(r?.totalRefund) || Number(r?.amount) || 0, notes: r.notes || r.reason }))
  };
}

function getPort(): number {
  const portArgIdx = process.argv.indexOf("--port");
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = parseInt(process.argv[portArgIdx + 1], 10);
    if (!isNaN(parsed)) return parsed;
  }
  if (process.env.PORT) {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return 3000;
}

async function startServer() {
  const app = express();
  const PORT = getPort();

  // Body parsers
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Load fast local backup state immediately (with secondary .bak fallback) so server starts reliably
  try {
    if (fs.existsSync(DB_FILE)) {
      databaseState = JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
      console.log("Loaded local persistence backup from:", DB_FILE);
    } else if (fs.existsSync(DB_BACKUP_FILE)) {
      databaseState = JSON.parse(fs.readFileSync(DB_BACKUP_FILE, "utf-8"));
      console.log("Recovered local persistence from backup:", DB_BACKUP_FILE);
    }
  } catch (e) {
    console.error("Failed to read primary backup file, attempting recovery:", e);
    try {
      if (fs.existsSync(DB_BACKUP_FILE)) {
        databaseState = JSON.parse(fs.readFileSync(DB_BACKUP_FILE, "utf-8"));
        console.log("Recovered local persistence from secondary backup:", DB_BACKUP_FILE);
      }
    } catch {}
  }

  if (Array.isArray(databaseState["biz_suite_tenants"])) {
    const sanitizedTenants = databaseState["biz_suite_tenants"].map(enforceTenantRolePolicy);
    if (JSON.stringify(sanitizedTenants) !== JSON.stringify(databaseState["biz_suite_tenants"])) {
      databaseState["biz_suite_tenants"] = sanitizedTenants;
      persistDatabaseToDisk();
    }
  }

  // Asynchronously sync state from Firebase Firestore in background without overwriting newer local disk records
  const loadFirestoreAsync = async () => {
    if (isFirestoreDisabled) return;
    try {
      console.log("Syncing Omni-Suite state from Firebase Firestore in background...");
      const firestoreDb = getFirestoreDb();
      if (!firestoreDb) return;
      const keys = ALL_FIRESTORE_KEYS;
      const cloudDocs: Record<string, any> = {};
      let initialRemoteMetaKeys: Record<string, SyncMetaKeyEntry> = {};
      await Promise.all([
        ...keys.map(async (key) => {
          const docRef = doc(firestoreDb, "app_state", key);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            cloudDocs[key] = docSnap.data().data;
          }
        }),
        (async () => {
          try {
            const metaSnap = await getDoc(doc(firestoreDb, "app_state", "_sync_meta"));
            if (metaSnap.exists()) {
              const raw = metaSnap.data() as any;
              if (raw && typeof raw.keys === "object") {
                initialRemoteMetaKeys = { ...raw.keys };
              }
            }
          } catch {}
        })(),
      ]);

      // Merge resets & tombstones first so deletions/resets from either local disk or cloud are respected
      const localResets = databaseState["biz_suite_tenant_resets"] || {};
      const cloudResets = cloudDocs["biz_suite_tenant_resets"] || {};
      const mergedResets: Record<string, number> = { ...cloudResets };
      for (const [tid, ts] of Object.entries(localResets)) {
        mergedResets[tid] = Math.max(Number(mergedResets[tid] || 0), Number(ts || 0));
      }
      databaseState["biz_suite_tenant_resets"] = mergedResets;

      const mergedDeleted = mergeDeletedRegistries(
        databaseState["biz_suite_deleted_ids"],
        cloudDocs["biz_suite_deleted_ids"]
      );
      databaseState["biz_suite_deleted_ids"] = mergedDeleted;

      if (cloudDocs["biz_suite_require_admin_approval"] !== undefined && databaseState["biz_suite_require_admin_approval"] === undefined) {
        databaseState["biz_suite_require_admin_approval"] = cloudDocs["biz_suite_require_admin_approval"];
      }

      const keysNeedingUpload: string[] = [];
      for (const key of keys) {
        if (key === "biz_suite_tenant_resets" || key === "biz_suite_deleted_ids" || key === "biz_suite_require_admin_approval") {
          if (JSON.stringify(databaseState[key]) !== JSON.stringify(cloudDocs[key])) {
            keysNeedingUpload.push(key);
          }
          continue;
        }
        const localArr = Array.isArray(databaseState[key]) ? databaseState[key] : [];
        const cloudArr = Array.isArray(cloudDocs[key]) ? cloudDocs[key] : [];
        const merged = mergeArrayRecords(key, cloudArr, localArr, mergedDeleted, mergedResets, true);
        databaseState[key] = merged;
        if (JSON.stringify(merged) !== JSON.stringify(cloudArr)) {
          keysNeedingUpload.push(key);
        }
      }

      lastPulledMetaKeys = { ...initialRemoteMetaKeys };
      lastMetaCheckAt = Date.now();
      persistDatabaseToDisk();
      if (keysNeedingUpload.length > 0 && !isFirestoreDisabled) {
        scheduleFirestoreFlush(keysNeedingUpload);
      }
      console.log(`Successfully synced ${keys.length} keys from Firebase Firestore.`);
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        console.warn("Firestore quota exceeded on startup. Running in local-disk persistence mode until next UTC day.");
        await disableFirestoreAndClose();
      } else {
        console.warn("Firestore startup sync unavailable, operating on local disk backup:", (error as any)?.message || error);
      }
    }
  };
  loadFirestoreAsync();

  // API endpoints FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", persistenceFile: DB_FILE, firebaseProjectId: firebaseConfig.projectId, isFirestoreDisabled });
  });

  // Temporary in-memory PDF store for reliable iframe/mobile viewing & attachment download
  const tempPdfStore = new Map<string, { buffer: Buffer; filename: string; expiresAt: number }>();

  app.post("/api/pdf-temp", (req, res) => {
    try {
      const { base64, filename } = req.body || {};
      if (!base64 || typeof base64 !== "string") {
        return res.status(400).json({ error: "Missing base64 PDF payload" });
      }
      const cleanBase64 = base64.includes(",") ? base64.split(",")[1] : base64;
      const buffer = Buffer.from(cleanBase64, "base64");
      if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
        return res.status(400).json({ error: "Invalid PDF size" });
      }

      // Prune expired entries & cap store size
      const now = Date.now();
      for (const [k, v] of tempPdfStore.entries()) {
        if (v.expiresAt < now) tempPdfStore.delete(k);
      }
      if (tempPdfStore.size >= 30) {
        const oldestKey = tempPdfStore.keys().next().value;
        if (oldestKey) tempPdfStore.delete(oldestKey);
      }

      const id = Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
      const safeName = (typeof filename === "string" && filename.trim() ? filename.trim() : "Document.pdf")
        .replace(/[^a-zA-Z0-9._-]/g, "_");
      const finalName = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;

      tempPdfStore.set(id, {
        buffer,
        filename: finalName,
        expiresAt: now + 5 * 60 * 1000,
      });

      res.json({
        id,
        viewUrl: `/api/pdf-temp/${id}/${encodeURIComponent(finalName)}?inline=1`,
        downloadUrl: `/api/pdf-temp/${id}/${encodeURIComponent(finalName)}`,
      });
    } catch (err: any) {
      console.error("Failed to store temp PDF:", err);
      res.status(500).json({ error: "Failed to store PDF" });
    }
  });

  app.get("/api/pdf-temp/:id/:filename", (req, res) => {
    const entry = tempPdfStore.get(req.params.id);
    if (!entry || entry.expiresAt < Date.now()) {
      if (entry) tempPdfStore.delete(req.params.id);
      return res.status(404).send("PDF link expired. Please generate the PDF again.");
    }
    const isInline = req.query.inline === "1" || req.query.inline === "true";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `${isInline ? "inline" : "attachment"}; filename="${entry.filename}"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.send(entry.buffer);
  });

  // Fetch complete database state (checks Firestore _sync_meta incrementally or immediately on ?force=1)
  app.get("/api/db", async (req, res) => {
    const force = req.query.force === "1" || req.query.force === "true";
    try {
      await Promise.race([
        syncFromFirestoreIfNewer(force),
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {}
    res.json(databaseState);
  });

  // Save/Sync database state
  app.post("/api/db", async (req, res) => {
    try {
      const incomingState = req.body || {};
      const callerEmail = String(req.headers["x-caller-email"] || "").trim().toLowerCase();
      const isCallerAdmin = req.headers["x-caller-role"] === "admin" && callerEmail === SUPER_ADMIN_EMAIL;
      
      const keysToMerge = [
        "biz_suite_tenants",
        "biz_suite_customers",
        "biz_suite_products",
        "biz_suite_invoices",
        "biz_suite_sales",
        "biz_suite_expenses",
        "biz_suite_access_logs",
        "biz_suite_support_chats",
        "biz_suite_active_sessions",
        "biz_suite_purchases",
        "biz_suite_customer_payments",
        "biz_suite_customer_returns",
        "biz_suite_custom_invites"
      ];

      let anyChange = false;
      const changedKeys: string[] = [];

      // 1. Merge tenant reset timestamps (highest timestamp wins per tenant)
      const existingResets: Record<string, number> =
        databaseState["biz_suite_tenant_resets"] && typeof databaseState["biz_suite_tenant_resets"] === "object"
          ? databaseState["biz_suite_tenant_resets"]
          : {};
      const incomingResets: Record<string, number> =
        incomingState["biz_suite_tenant_resets"] && typeof incomingState["biz_suite_tenant_resets"] === "object"
          ? incomingState["biz_suite_tenant_resets"]
          : {};
      const mergedResets: Record<string, number> = { ...existingResets };
      for (const [tid, ts] of Object.entries(incomingResets)) {
        mergedResets[tid] = Math.max(Number(mergedResets[tid] || 0), Number(ts || 0));
      }
      if (JSON.stringify(existingResets) !== JSON.stringify(mergedResets)) {
        databaseState["biz_suite_tenant_resets"] = mergedResets;
        anyChange = true;
        changedKeys.push("biz_suite_tenant_resets");
      }

      // 2. Merge deletion tombstones so deleted records never resurrect across syncs
      const existingDeleted = databaseState["biz_suite_deleted_ids"];
      const mergedDeleted = mergeDeletedRegistries(existingDeleted, incomingState["biz_suite_deleted_ids"]);
      if (JSON.stringify(existingDeleted || {}) !== JSON.stringify(mergedDeleted)) {
        databaseState["biz_suite_deleted_ids"] = mergedDeleted;
        anyChange = true;
        changedKeys.push("biz_suite_deleted_ids");
      }

      // 3. Merge array collections with reset, tombstone, and updatedAt conflict resolution
      for (const key of keysToMerge) {
        const existingArray = Array.isArray(databaseState[key]) ? databaseState[key] : [];
        const rawIncomingArray = incomingState[key];

        if (!Array.isArray(rawIncomingArray)) {
          // Even if client omitted key, ensure server existing array honours any newly arrived tombstones
          const prunedExisting = mergeArrayRecords(key, existingArray, [], mergedDeleted, mergedResets, isCallerAdmin);
          if (JSON.stringify(existingArray) !== JSON.stringify(prunedExisting)) {
            databaseState[key] = prunedExisting;
            anyChange = true;
            changedKeys.push(key);
          }
          continue;
        }

        const mergedArray = mergeArrayRecords(
          key,
          existingArray,
          rawIncomingArray,
          mergedDeleted,
          mergedResets,
          isCallerAdmin
        );

        if (JSON.stringify(existingArray) !== JSON.stringify(mergedArray)) {
          databaseState[key] = mergedArray;
          anyChange = true;
          changedKeys.push(key);
        }
      }

      // 4. Auxiliary scalar/object keys (excluding resets & deleted_ids already merged safely)
      Object.keys(incomingState).forEach(key => {
        if (!keysToMerge.includes(key) && key !== "biz_suite_tenant_resets" && key !== "biz_suite_deleted_ids") {
          if (JSON.stringify(databaseState[key]) !== JSON.stringify(incomingState[key])) {
            databaseState[key] = incomingState[key];
            anyChange = true;
            changedKeys.push(key);
          }
        }
      });

      // Write changes atomically to container filesystem backup if modifications occurred
      if (anyChange) {
        persistDatabaseToDisk();
      }
      
      // Flush critical auth/invite/tenant/chat/customer keys to Firestore immediately
      // so ais-dev and ais-pre servers stay synchronized in real time
      if (changedKeys.length > 0 && !isFirestoreDisabled) {
        const hasCriticalChange = changedKeys.some((k) => CRITICAL_SYNC_KEYS.has(k));
        if (hasCriticalChange) {
          const flushOp = scheduleFirestoreFlush(changedKeys, true);
          if (flushOp) {
            await Promise.race([
              flushOp,
              new Promise<void>((resolve) => setTimeout(resolve, 2500)),
            ]);
          }
        } else {
          scheduleFirestoreFlush(changedKeys, false);
        }
      }
      
      res.json({ 
        success: true, 
        firebaseSynced: !isFirestoreDisabled,
        timestamp: new Date().toISOString() 
      });
    } catch (error: any) {
      console.error("Critical disk persistence failure inside container storage:", error);
      res.status(500).json({ error: error.message || "Persistence failure" });
    }
  });

  // Authoritative tenant ledger reset (strictly isolated to a single tenantId; never deletes other tenants)
  app.post("/api/tenant-reset", async (req, res) => {
    try {
      const { tenantId } = req.body || {};
      const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";
      if (!cleanTenantId) {
        return res.status(400).json({ error: "Missing tenantId" });
      }

      const tenantKeys = [
        "biz_suite_sales",
        "biz_suite_expenses",
        "biz_suite_purchases",
        "biz_suite_invoices",
        "biz_suite_customers",
        "biz_suite_products",
        "biz_suite_customer_payments",
        "biz_suite_customer_returns"
      ];

      const changedKeys: string[] = [];
      for (const key of tenantKeys) {
        const arr = databaseState[key];
        if (Array.isArray(arr)) {
          // Keep every record that belongs to any OTHER tenant
          const filtered = arr.filter((item: any) => !item || item.tenantId !== cleanTenantId);
          if (filtered.length !== arr.length) {
            databaseState[key] = filtered;
            changedKeys.push(key);
          }
        }
      }

      const resets =
        databaseState["biz_suite_tenant_resets"] && typeof databaseState["biz_suite_tenant_resets"] === "object"
          ? { ...databaseState["biz_suite_tenant_resets"] }
          : {};
      resets[cleanTenantId] = Date.now();
      databaseState["biz_suite_tenant_resets"] = resets;
      changedKeys.push("biz_suite_tenant_resets");

      persistDatabaseToDisk();

      if (!isFirestoreDisabled && changedKeys.length > 0) {
        scheduleFirestoreFlush(changedKeys);
      }

      res.json({ success: true, tenantId: cleanTenantId, clearedKeys: changedKeys });
    } catch (error: any) {
      console.error("Tenant reset failed:", error);
      res.status(500).json({ error: error.message || "Tenant reset failed" });
    }
  });

  // ==========================================
  // EASY FORGOT PASSWORD (GOOGLE VERIFICATION & ADMIN RESET REQUEST)
  // ==========================================
  const maskEmailAddress = (rawEmail: string) => {
    const [local, domain] = String(rawEmail || "").split("@");
    if (!domain) return rawEmail;
    const prefix = local.length <= 2 ? local.charAt(0) + "*" : local.slice(0, 2) + "***";
    return `${prefix}@${domain}`;
  };

  const findTenantByIdentifier = (identifier: string) => {
    const tenants = Array.isArray(databaseState["biz_suite_tenants"]) ? databaseState["biz_suite_tenants"] : [];
    const searchKey = String(identifier || "").trim().toLowerCase();
    const cleanPhone = searchKey.replace(/[^\d+]/g, "");
    if (!searchKey) return null;
    return (
      tenants.find((u: any) => {
        if (!u) return false;
        const regEmail = String(u.email || "").trim().toLowerCase();
        const regPhone = String(u.phone || "").trim().replace(/[^\d+]/g, "");
        const emailMatches = regEmail === searchKey;
        const phoneMatches =
          regPhone.length > 0 &&
          cleanPhone.length > 0 &&
          (regPhone === cleanPhone || regPhone.endsWith(cleanPhone) || cleanPhone.endsWith(regPhone));
        return emailMatches || phoneMatches;
      }) || null
    );
  };

  app.post("/api/auth/forgot-password/google-reset", async (req, res) => {
    try {
      const { idToken, newPassword } = req.body || {};
      const cleanIdToken = typeof idToken === "string" ? idToken.trim() : "";
      const nextPass = typeof newPassword === "string" ? newPassword : "";

      if (!cleanIdToken || !nextPass.trim() || nextPass.length > 128) {
        return res.status(400).json({
          error: "Valid Google verification token and new password are required.",
          code: "INVALID_INPUT",
        });
      }

      const verifyRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: cleanIdToken }),
        }
      );

      if (!verifyRes.ok) {
        return res.status(401).json({
          error: "Google verification failed or expired. Please verify with Google again.",
          code: "GOOGLE_TOKEN_INVALID",
        });
      }

      const verifyData: any = await verifyRes.json().catch(() => null);
      const fbUser = Array.isArray(verifyData?.users) ? verifyData.users[0] : null;
      const verifiedEmail = String(fbUser?.email || "").trim().toLowerCase();
      if (!verifiedEmail) {
        return res.status(401).json({
          error: "Google account email could not be verified.",
          code: "GOOGLE_TOKEN_INVALID",
        });
      }

      const tenants = Array.isArray(databaseState["biz_suite_tenants"]) ? [...databaseState["biz_suite_tenants"]] : [];
      const idx = tenants.findIndex((t: any) => t && String(t.email || "").trim().toLowerCase() === verifiedEmail);
      if (idx === -1) {
        return res.status(404).json({
          error: `No business account found for ${verifiedEmail}.`,
          code: "ACCOUNT_NOT_FOUND",
          email: verifiedEmail,
        });
      }

      const prevTs = getItemTimestampMs(tenants[idx]);
      const updatedTs = new Date(Math.max(Date.now(), prevTs + 1000)).toISOString();
      tenants[idx] = {
        ...tenants[idx],
        passwordSha: nextPass,
        updatedAt: updatedTs,
      };
      databaseState["biz_suite_tenants"] = tenants;

      const logs = Array.isArray(databaseState["biz_suite_access_logs"]) ? [...databaseState["biz_suite_access_logs"]] : [];
      logs.unshift({
        id: "log-" + crypto.randomBytes(4).toString("hex"),
        timestamp: updatedTs,
        type: "merchant",
        targetId: tenants[idx].id,
        name: tenants[idx].companyName || "Business",
        email: verifiedEmail,
        action: "Password reset completed via Google Account verification",
      });
      databaseState["biz_suite_access_logs"] = logs.slice(0, 200);

      persistDatabaseToDisk();
      if (!isFirestoreDisabled) {
        scheduleFirestoreFlush(["biz_suite_tenants", "biz_suite_access_logs"]);
      }

      res.json({
        success: true,
        email: verifiedEmail,
      });
    } catch (err: any) {
      console.error("Google password reset error:", err);
      res.status(500).json({ error: err?.message || "Google password reset failed" });
    }
  });

  app.post("/api/auth/forgot-password/request-admin-reset", (req, res) => {
    try {
      const { identifier, note } = req.body || {};
      const cleanIdentifier = typeof identifier === "string" ? identifier.trim() : "";
      const cleanNote = typeof note === "string" ? note.trim().slice(0, 250) : "";

      if (!cleanIdentifier) {
        return res.status(400).json({ error: "Registered email or phone number is required.", code: "MISSING_IDENTIFIER" });
      }

      const tenant = findTenantByIdentifier(cleanIdentifier);
      if (!tenant || !tenant.email) {
        return res.status(404).json({
          error: "No registered account matching this email or phone number was found.",
          code: "ACCOUNT_NOT_FOUND",
        });
      }

      const emailKey = String(tenant.email).trim().toLowerCase();
      const nowIso = new Date().toISOString();

      const chats = Array.isArray(databaseState["biz_suite_support_chats"]) ? [...databaseState["biz_suite_support_chats"]] : [];
      chats.push({
        id: "msg-" + crypto.randomBytes(5).toString("hex"),
        senderEmail: emailKey,
        senderName: String(tenant.companyName || emailKey),
        receiverEmail: "irfanksaeed@gmail.com",
        text: `🔑 Forgot Password Reset Request for ${tenant.companyName || emailKey} (${emailKey})${cleanNote ? `\nNote: ${cleanNote}` : ""}`,
        timestamp: nowIso,
        isRead: false,
      });
      databaseState["biz_suite_support_chats"] = chats;

      const logs = Array.isArray(databaseState["biz_suite_access_logs"]) ? [...databaseState["biz_suite_access_logs"]] : [];
      logs.unshift({
        id: "log-" + crypto.randomBytes(4).toString("hex"),
        timestamp: nowIso,
        type: "merchant",
        targetId: tenant.id,
        name: tenant.companyName || "Business",
        email: emailKey,
        action: "Submitted Forgot Password reset request to Super Admin",
      });
      databaseState["biz_suite_access_logs"] = logs.slice(0, 200);

      persistDatabaseToDisk();
      if (!isFirestoreDisabled) {
        scheduleFirestoreFlush(["biz_suite_support_chats", "biz_suite_access_logs"]);
      }

      res.json({
        success: true,
        maskedEmail: maskEmailAddress(emailKey),
        companyName: String(tenant.companyName || "Business"),
      });
    } catch (err: any) {
      console.error("Admin reset request error:", err);
      res.status(500).json({ error: err?.message || "Failed to send reset request" });
    }
  });

  // Secure and ground AI query chat endpoint using gemini-4-hydrogen
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { message, history, tenantId, language, businessSnapshot } = req.body || {};
      const cleanMessage = typeof message === "string" ? message.trim() : "";
      const cleanTenantId = typeof tenantId === "string" ? tenantId.trim() : "";

      if (!cleanMessage) {
        return res.status(400).json({ error: "Message is required" });
      }
      if (!cleanTenantId) {
        return res.status(400).json({ error: "TenantId is required" });
      }

      // Check key and load client
      const client = getGeminiClient();

      // Retrieve contextual merchant metadata from server DB and merge with live client snapshot if provided
      const serverCtx = getTenantContext(cleanTenantId);
      const snap = businessSnapshot && typeof businessSnapshot === "object" ? businessSnapshot : null;
      const context = snap
        ? {
            ...serverCtx,
            companyName: typeof snap.companyName === "string" && snap.companyName.trim() ? snap.companyName.trim() : serverCtx.companyName,
            currency: typeof snap.currency === "string" && snap.currency.trim() ? snap.currency.trim() : serverCtx.currency,
            totalSales: typeof snap.totalSales === "number" ? snap.totalSales : serverCtx.totalSales,
            totalExpenses: typeof snap.totalExpenses === "number" ? snap.totalExpenses : serverCtx.totalExpenses,
            profit: typeof snap.profit === "number" ? snap.profit : serverCtx.profit,
            profitMarginPct: typeof snap.profitMarginPct === "number" ? snap.profitMarginPct : serverCtx.profitMarginPct,
            totalInvoiced: typeof snap.totalInvoiced === "number" ? snap.totalInvoiced : serverCtx.totalInvoiced,
            collectedSales: typeof snap.collectedSales === "number" ? snap.collectedSales : serverCtx.collectedSales,
            pendingReceivables: typeof snap.pendingReceivables === "number" ? snap.pendingReceivables : serverCtx.pendingReceivables,
            unpaidInvoiceCount: typeof snap.unpaidInvoiceCount === "number" ? snap.unpaidInvoiceCount : serverCtx.unpaidInvoiceCount,
            overdueInvoiceCount: typeof snap.overdueInvoiceCount === "number" ? snap.overdueInvoiceCount : serverCtx.overdueInvoiceCount,
            totalPurchases: typeof snap.totalPurchases === "number" ? snap.totalPurchases : serverCtx.totalPurchases,
            purchaseCount: typeof snap.purchaseCount === "number" ? snap.purchaseCount : serverCtx.purchaseCount,
            totalReturns: typeof snap.totalReturns === "number" ? snap.totalReturns : serverCtx.totalReturns,
            returnsCount: typeof snap.returnsCount === "number" ? snap.returnsCount : serverCtx.returnsCount,
            customerCount: typeof snap.customerCount === "number" ? snap.customerCount : serverCtx.customerCount,
            productCount: typeof snap.productCount === "number" ? snap.productCount : serverCtx.productCount,
            lowStockCount: typeof snap.lowStockCount === "number" ? snap.lowStockCount : serverCtx.lowStockCount,
            outOfStockCount: typeof snap.outOfStockCount === "number" ? snap.outOfStockCount : serverCtx.outOfStockCount,
            inventoryCostValue: typeof snap.inventoryCostValue === "number" ? snap.inventoryCostValue : serverCtx.inventoryCostValue,
            inventoryRetailValue: typeof snap.inventoryRetailValue === "number" ? snap.inventoryRetailValue : serverCtx.inventoryRetailValue,
            outOfStockProducts: Array.isArray(snap.outOfStockProducts) ? snap.outOfStockProducts : serverCtx.outOfStockProducts,
            lowStockProducts: Array.isArray(snap.lowStockProducts) ? snap.lowStockProducts : serverCtx.lowStockProducts,
            lowMarginProducts: Array.isArray(snap.lowMarginProducts) ? snap.lowMarginProducts : serverCtx.lowMarginProducts,
            expenseByCategory: Array.isArray(snap.expenseByCategory) ? snap.expenseByCategory : serverCtx.expenseByCategory,
            topOwingCustomers: Array.isArray(snap.topOwingCustomers) ? snap.topOwingCustomers : serverCtx.topOwingCustomers,
            topSellingProducts: Array.isArray(snap.topSellingProducts) ? snap.topSellingProducts : serverCtx.topSellingProducts,
            products: Array.isArray(snap.products) ? snap.products : serverCtx.products,
            sales: Array.isArray(snap.sales) ? snap.sales : serverCtx.sales,
            expenses: Array.isArray(snap.expenses) ? snap.expenses : serverCtx.expenses,
            invoices: Array.isArray(snap.invoices) ? snap.invoices : serverCtx.invoices,
            purchases: Array.isArray(snap.purchases) ? snap.purchases : serverCtx.purchases,
            returns: Array.isArray(snap.returns) ? snap.returns : serverCtx.returns,
          }
        : serverCtx;

      const rawLang = String(language || context.language || "en").trim().toLowerCase();
      const selectedLang = (["en", "ur", "ar", "bn", "hi"].includes(rawLang) ? rawLang : "en") as "en" | "ur" | "ar" | "bn" | "hi";
      const languageNames: Record<typeof selectedLang, string> = {
        en: "English",
        ur: "Urdu (اردو)",
        ar: "Arabic (العربية)",
        bn: "Bengali (বাংলা)",
        hi: "Hindi (हिन्दी)",
      };
      const targetLangLabel = languageNames[selectedLang];

      // System prompt grounding instructions
      const systemInstruction = `You are OmniAI, an expert Chief Financial Officer (CFO) and Strategic Business Advisor embedded inside OmniSuite ERP.
You have a direct, complete, real-time view of the entire business (${context.companyName}).
Your mission is not only to report numbers, but to diagnose business health across Sales, Cash Collections, Expenses, Purchases, Inventory, Margins, Returns, and Customer Receivables — and advise the business owner clearly on WHAT TO DO NEXT.

Selected App Language: ${targetLangLabel} (code: ${selectedLang}).
CRITICAL LANGUAGE RULE: By default, ALWAYS reply in the Selected App Language (${targetLangLabel}) — including for greetings, short queries, full business reviews, strategic advice, and next-step plans. Only switch to another language/script (such as Roman Urdu) if the user clearly writes their prompt in that other language.

COMPLETE BUSINESS HEALTH SNAPSHOT for ${context.companyName} (Tenant ID: ${cleanTenantId}):
- Currency: ${context.currency}
- Total Sales / Revenue: ${context.currency} ${context.totalSales}
- Cash & Bank Collected: ${context.currency} ${context.collectedSales}
- Pending Customer Receivables: ${context.currency} ${context.pendingReceivables} (${context.unpaidInvoiceCount} unpaid, ${context.overdueInvoiceCount} overdue invoices)
- Total Invoiced Value: ${context.currency} ${context.totalInvoiced}
- Total Expenses: ${context.currency} ${context.totalExpenses}
- Net Profit / Loss: ${context.currency} ${context.profit} (Net Margin: ${context.profitMarginPct}%)
- Purchases Logged: ${context.currency} ${context.totalPurchases} (${context.purchaseCount} orders)
- Customer Returns / Refunds: ${context.currency} ${context.totalReturns} (${context.returnsCount} returns)
- Active Customers: ${context.customerCount}
- Catalog Size: ${context.productCount} products (Out of stock: ${context.outOfStockCount}, Total low/out-of-stock alerts: ${context.lowStockCount})
- Inventory Value: Cost ${context.currency} ${context.inventoryCostValue} | Potential Retail Value ${context.currency} ${context.inventoryRetailValue}

Expense Breakdown by Category:
${JSON.stringify(context.expenseByCategory, null, 2)}

Top Owing Customers (Pending / Overdue Balances):
${JSON.stringify(context.topOwingCustomers, null, 2)}

Top Selling Products:
${JSON.stringify(context.topSellingProducts, null, 2)}

Out-of-Stock & Low-Stock Products:
Out of stock: ${JSON.stringify(context.outOfStockProducts, null, 2)}
Low stock: ${JSON.stringify(context.lowStockProducts, null, 2)}

Low-Margin or Underpriced Products (<15% margin or selling at/below cost):
${JSON.stringify(context.lowMarginProducts, null, 2)}

Full Product Sample (up to 40):
${JSON.stringify(context.products, null, 2)}

Recent Invoices (up to 15):
${JSON.stringify(context.invoices, null, 2)}

Recent Sales (up to 15):
${JSON.stringify(context.sales, null, 2)}

Recent Expenses (up to 15):
${JSON.stringify(context.expenses, null, 2)}

Recent Purchases (up to 10):
${JSON.stringify(context.purchases, null, 2)}

Recent Customer Returns (up to 10):
${JSON.stringify(context.returns, null, 2)}

STRATEGIC BUSINESS ADVISOR INSTRUCTIONS (What to do next / Full Business Review):
1. Whenever the user asks for advice, next steps, growth strategy, or a full business diagnosis, look at ALL areas together:
   - **Overall Diagnosis**: Is the business profitable, tight-margin, or in loss? Why? (Connect revenue, collections, purchases, returns, and top expense categories.)
   - **Cash Flow & Collections**: Point out exact pending receivables and overdue customers by name, and suggest collecting them immediately.
   - **Cost & Margin Optimization**: Call out the biggest expense category/percentage and any products with <15% margin or sold below cost.
   - **Inventory & Purchasing**: Identify out-of-stock items causing missed sales and low-stock items to reorder, plus excessive capital locked in slow stock if applicable.
   - **Prioritized Next Steps (Action Plan)**: Give a concrete, numbered 1-2-3 action plan for this week using exact customer names, invoice numbers, product names, and figures from their real records.
   - If the business has very few or zero records so far, guide the owner step-by-step on what to set up first (products with cost & selling price, first customer, first invoice/sale, daily expense tracking) to start generating actionable insights.
2. Format cleanly with Markdown headings, bold key numbers, and concise bullet points. Never mention raw JSON or internal field names.

Special Feature: WhatsApp Action Integrations
- When advising to follow up with an owing customer who has a valid phone number, or when asked to draft a WhatsApp reminder, output a professional reminder draft in ${targetLangLabel} AND optionally include a clickable button tag:
- Format: [WA_ACTION:phone_number:message_url_encoded:Button Label]
- Replace phone_number with digits/number (strip spaces/dashes), message_url_encoded with URL-encoded reminder text, and Button Label with a clear localized label in ${targetLangLabel}.`;

      // Format sanitized alternating history for Gemini SDK (must start with 'user' and alternate roles)
      const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];

      if (Array.isArray(history)) {
        for (const item of history.slice(-16)) {
          const role = item?.role === "user" ? "user" : item?.role === "model" ? "model" : null;
          const text = typeof item?.text === "string" ? item.text.trim() : "";
          if (!role || !text) continue;
          if (contents.length === 0 && role === "model") continue;
          const prev = contents[contents.length - 1];
          if (prev && prev.role === role) {
            prev.parts[0].text += `\n\n${text}`;
          } else {
            contents.push({ role, parts: [{ text }] });
          }
        }
      }

      // Append active user prompt safely preserving valid role alternation
      const lastTurn = contents[contents.length - 1];
      if (lastTurn && lastTurn.role === "user") {
        lastTurn.parts[0].text += `\n\n${cleanMessage}`;
      } else {
        contents.push({
          role: "user",
          parts: [{ text: cleanMessage }]
        });
      }

      // Call Gemini 4 Hydrogen with exponential backoff for transient errors,
      // and fall back cleanly to gemini-3.1-flash-lite if gemini-4-hydrogen hits its free-tier daily quota.
      const callModelWithRetry = async (modelName: string, attemptsLimit = 3) => {
        let modelErr: any = null;
        for (let attempt = 1; attempt <= attemptsLimit; attempt++) {
          try {
            return await client.models.generateContent({
              model: modelName,
              contents,
              config: {
                systemInstruction,
              },
            });
          } catch (callErr: any) {
            modelErr = callErr;
            const status = Number(callErr?.status || callErr?.code || 0);
            const msg = String(callErr?.message || "");
            const isDailyQuota =
              status === 429 &&
              /perday|per day|GenerateRequestsPerDay|RESOURCE_EXHAUSTED|quota exceeded/i.test(msg);

            if (isDailyQuota) {
              const qErr: any = callErr;
              qErr.isDailyQuota = true;
              throw qErr;
            }

            const isTransient =
              status === 429 ||
              status === 500 ||
              status === 502 ||
              status === 503 ||
              status === 504 ||
              /timeout|econnreset|etimedout|rate|unavailable|overload/i.test(msg);

            if (!isTransient || attempt === attemptsLimit) {
              throw callErr;
            }
            const delayMs = 600 * Math.pow(2, attempt - 1);
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
        throw modelErr || new Error("AI request failed");
      };

      let response: any = null;
      try {
        response = await callModelWithRetry("gemini-4-hydrogen", 3);
      } catch (primaryErr: any) {
        const pStatus = Number(primaryErr?.status || primaryErr?.code || 0);
        const pMsg = String(primaryErr?.message || "");
        const shouldFallbackModel =
          Boolean(primaryErr?.isDailyQuota) ||
          (pStatus === 429 && /quota|resource_exhausted/i.test(pMsg));

        if (!shouldFallbackModel) {
          throw primaryErr;
        }
        console.warn("Primary model gemini-4-hydrogen daily quota reached; falling back to gemini-3.1-flash-lite.");
        response = await callModelWithRetry("gemini-3.1-flash-lite", 2);
      }

      const replyText = response?.text?.trim();
      if (!replyText) {
        throw new Error("Empty response received from AI service");
      }

      res.json({ reply: replyText });
    } catch (error: any) {
      let rawMsg = String(error?.message || "AI service connection failure");
      try {
        if (rawMsg.trim().startsWith("{")) {
          const parsed = JSON.parse(rawMsg);
          if (parsed?.error?.message) {
            rawMsg = String(parsed.error.message).split("\n")[0].trim();
          }
        }
      } catch {}
      const status = Number(error?.status || error?.code || 0);
      const httpStatus = status >= 400 && status < 600 ? status : 500;
      const isQuotaExceeded =
        httpStatus === 429 ||
        Boolean(error?.isDailyQuota) ||
        /quota|resource_exhausted|rate-limit/i.test(rawMsg);

      if (isQuotaExceeded) {
        console.warn("Gemini API quota limit reached in /api/ai/chat:", rawMsg);
      } else {
        console.error("Gemini API Error in /api/ai/chat:", error);
      }

      res.status(httpStatus).json({
        error: rawMsg,
        isQuotaExceeded,
      });
    }
  });

  // Vite middleware for assets serving in development and production routing
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      plugins: [
        {
          name: "disable-vite-client-ws-when-no-hmr",
          enforce: "post",
          transform(code, id) {
            if (id.includes("vite/dist/client/client.mjs")) {
              return code
                .replace(
                  "transport.connect(createHMRHandler(handleMessage));",
                  "/* HMR WebSocket disabled */"
                )
                .replace(
                  'throw new Error("send was called before connect");',
                  "return;"
                )
                .replace(
                  'throw new Error("invoke was called before connect");',
                  "return;"
                );
            }
            return null;
          },
        },
      ],
      server: { 
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith("sw.js") ||
            filePath.endsWith("manifest.webmanifest")
          ) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });

  server.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is in use. Exiting to allow supervisor restart.`);
      process.exit(1);
    } else {
      console.error("Server listener error:", err);
    }
  });
}

startServer();
