import { useSyncExternalStore } from 'react';
import type { Auth } from 'firebase/auth';
import type * as AuthMod from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type * as FsMod from 'firebase/firestore';
import { applyCloudProgress, loadProgress, onProgressSaved } from '../../storage/progress';
import { mergeCloud, parseCloudDoc } from './cloudProgress';
import type { CloudDoc } from './cloudProgress';

/** Remembers that this device was signed in, so the SDK is only loaded for players who use it. */
const FLAG = 'lochatch.cloud';
/** Wait this long after the last save before uploading, so a burst of saves is one write. */
const UPLOAD_DEBOUNCE_MS = 1500;

/** The signed-in player as the UI needs them. */
export interface CloudUser {
  name: string | null;
  photo: string | null;
}

/** What the Settings screen shows. */
export interface CloudStatus {
  /** Signed-in player, or null. */
  user: CloudUser | null;
  /** True while signing in or merging. */
  busy: boolean;
  /** True when the last attempt failed (network, blocked popup, rules). */
  failed: boolean;
}

type Sdk = {
  auth: Auth;
  db: Firestore;
  authMod: typeof AuthMod;
  fsMod: typeof FsMod;
};

let status: CloudStatus = { user: null, busy: false, failed: false };
const subscribers = new Set<() => void>();
let sdkPromise: Promise<Sdk> | null = null;
let lastUploaded = '';
let timer: number | undefined;
let started = false;

/**
 * Whether the build has Firebase config. Without it the Account section is hidden and nothing loads.
 * @returns true when the four VITE_FIREBASE_* values are set
 */
export function cloudConfigured(): boolean {
  const e = import.meta.env;
  return Boolean(e.VITE_FIREBASE_API_KEY && e.VITE_FIREBASE_AUTH_DOMAIN && e.VITE_FIREBASE_PROJECT_ID && e.VITE_FIREBASE_APP_ID);
}

/**
 * Replace the status and tell the UI.
 * @param patch - fields to change
 */
function setStatus(patch: Partial<CloudStatus>): void {
  status = { ...status, ...patch };
  subscribers.forEach((fn) => fn());
}

/**
 * Load the Firebase SDK once, on demand (it is large, so the game's first paint never pays for it).
 * @returns the initialised auth and Firestore handles
 */
function loadSdk(): Promise<Sdk> {
  sdkPromise ??= Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]).then(([appMod, authMod, fsMod]) => {
    const e = import.meta.env;
    const app = appMod.initializeApp({ apiKey: e.VITE_FIREBASE_API_KEY, authDomain: e.VITE_FIREBASE_AUTH_DOMAIN, projectId: e.VITE_FIREBASE_PROJECT_ID, appId: e.VITE_FIREBASE_APP_ID });
    return { auth: authMod.getAuth(app), db: fsMod.getFirestore(app), authMod, fsMod };
  });
  return sdkPromise;
}

/**
 * The part of this device's progress that is synced.
 * @returns level results and chef look
 */
function localDoc(): CloudDoc {
  const p = loadProgress();
  return { levels: p.levels, look: p.look };
}

/**
 * Upload this device's synced data, unless it is what was last uploaded.
 * @param sdk - loaded SDK
 * @param uid - signed-in player id
 */
async function upload(sdk: Sdk, uid: string): Promise<void> {
  const doc = localDoc();
  const key = JSON.stringify(doc);
  if (key === lastUploaded) return;
  await sdk.fsMod.setDoc(sdk.fsMod.doc(sdk.db, 'players', uid), { ...doc, updatedAt: sdk.fsMod.serverTimestamp() });
  lastUploaded = key;
}

/**
 * Pull the cloud copy, merge it with this device (nothing is lost), keep the result on the device
 * and upload it. Then upload every later save.
 * @param sdk - loaded SDK
 * @param uid - signed-in player id
 */
async function syncDown(sdk: Sdk, uid: string): Promise<void> {
  console.info('[cloud] sync: reading players doc');
  const snap = await sdk.fsMod.getDoc(sdk.fsMod.doc(sdk.db, 'players', uid));
  console.info('[cloud] sync: read ok, cloud copy exists:', snap.exists());
  const merged = mergeCloud(localDoc(), snap.exists() ? parseCloudDoc(snap.data()) : null);
  applyCloudProgress(merged);
  console.info('[cloud] sync: uploading merged progress');
  await upload(sdk, uid);
  console.info('[cloud] sync: upload ok');
  onProgressSaved(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      upload(sdk, uid).catch((err: unknown) => {
        console.warn('[cloud] upload failed:', (err as { code?: string }).code, err);
        setStatus({ failed: true });
      });
    }, UPLOAD_DEBOUNCE_MS);
  });
}

/** Subscribe to the SDK's sign-in state and sync whenever a player is present. */
async function watch(): Promise<void> {
  setStatus({ busy: true });
  const sdk = await loadSdk();
  sdk.authMod.onAuthStateChanged(sdk.auth, (user) => {
    if (!user) {
      onProgressSaved(null);
      setStatus({ user: null, busy: false });
      return;
    }
    setStatus({ user: { name: user.displayName, photo: user.photoURL }, busy: true, failed: false });
    syncDown(sdk, user.uid)
      .then(() => setStatus({ busy: false }))
      .catch((err: unknown) => {
        console.warn('[cloud] sync failed:', (err as { code?: string }).code, err);
        setStatus({ busy: false, failed: true });
      });
  });
}

/**
 * Start watching the sign-in state. Only loads the SDK when this device was signed in before.
 * Safe to call more than once.
 */
export function initCloudSync(): void {
  if (started || !cloudConfigured()) return;
  let was = false;
  try {
    was = localStorage.getItem(FLAG) === '1';
  } catch {
    // Storage blocked: stay signed out until the player signs in again.
  }
  if (!was) return;
  started = true;
  void watch();
}

/** Remember that this device signed in, so the next visit watches the session. */
function rememberSignedIn(): void {
  try {
    localStorage.setItem(FLAG, '1');
  } catch {
    // Without storage the player simply signs in again next visit.
  }
}

/**
 * Load the SDK and finish Firebase's own start-up ahead of time. Browsers only allow a popup right
 * after a tap; if the SDK downloaded and initialised after the tap, the popup was blocked
 * (auth/popup-blocked). Called when the Settings screen opens so the tap can open it at once.
 */
export function preloadCloud(): void {
  if (!cloudConfigured()) return;
  loadSdk()
    .then((sdk) => sdk.auth.authStateReady())
    .catch(() => undefined);
}

/**
 * Open Google's sign-in and, once signed in, sync. Does nothing when not configured. When the
 * browser blocks the popup (common on phones) it falls back to a full-page redirect, which no
 * popup blocker can stop; the session is picked up on return by initCloudSync.
 */
export async function signInWithGoogle(): Promise<void> {
  if (!cloudConfigured()) return;
  setStatus({ busy: true, failed: false });
  try {
    console.info('[cloud] sign-in: loading SDK');
    const sdk = await loadSdk();
    console.info('[cloud] sign-in: SDK ready, opening Google popup');
    const provider = new sdk.authMod.GoogleAuthProvider();
    try {
      await sdk.authMod.signInWithPopup(sdk.auth, provider);
    } catch (err) {
      if ((err as { code?: string }).code !== 'auth/popup-blocked') throw err;
      console.info('[cloud] sign-in: popup blocked, redirecting instead');
      rememberSignedIn();
      await sdk.authMod.signInWithRedirect(sdk.auth, provider);
      return;
    }
    console.info('[cloud] sign-in: popup finished, signed in');
    rememberSignedIn();
    if (!started) {
      started = true;
      await watch();
    }
  } catch (err) {
    // Closing the popup is a choice, not an error.
    const code = (err as { code?: string }).code;
    // Logged in production too: the Settings message is generic, the code says which step failed.
    console.warn('[cloud] sign-in failed:', code, err);
    setStatus({ busy: false, failed: code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request' });
  }
}

/** Sign out. The progress stays on this device; it just stops syncing. */
export async function signOutOfCloud(): Promise<void> {
  try {
    localStorage.removeItem(FLAG);
  } catch {
    // Nothing to clear.
  }
  onProgressSaved(null);
  const sdk = await loadSdk();
  await sdk.authMod.signOut(sdk.auth);
  setStatus({ user: null, busy: false });
}

/**
 * React hook for the sign-in state.
 * @returns the current status
 */
export function useCloudStatus(): CloudStatus {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    () => status,
  );
}
