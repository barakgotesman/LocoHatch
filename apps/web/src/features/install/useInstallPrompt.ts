import { useCallback, useEffect, useState } from 'react';
import { INSTALL_STORAGE_KEY, isDismissed, isMobileChrome, shouldShowInstall } from './installModel';

/** Chrome's install event; not in lib.dom, so typed locally. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Subset of navigator.userAgentData we read (Chromium only, not in lib.dom). */
interface UserAgentData {
  mobile?: boolean;
  brands?: { brand: string }[];
}

/**
 * Dev-only preview: `?install=1` forces the button on and logs instead of prompting.
 * @returns true in dev with that query parameter
 */
function forcedPreview(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('install') === '1';
}

/** @returns true when launched as an installed app (Chrome standalone, or iOS home-screen mode) */
function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** @returns whether a dismissal is currently stored (storage failures count as not dismissed) */
function readDismissed(): boolean {
  try {
    const raw = localStorage.getItem(INSTALL_STORAGE_KEY);
    return raw ? isDismissed(JSON.parse(raw), Date.now()) : false;
  } catch {
    return false;
  }
}

/**
 * Drives the install button: captures Chrome's `beforeinstallprompt`, hides after install,
 * in standalone mode, or after a dismissal.
 * @returns canInstall, promptInstall (opens Chrome's install dialog) and dismiss (hides for a while)
 */
export function useInstallPrompt(): { canInstall: boolean; promptInstall: () => Promise<void>; dismiss: () => void } {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [force] = useState(forcedPreview);
  const [eligibleBrowser] = useState(() => {
    const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
    return isMobileChrome({ userAgent: navigator.userAgent, uaDataMobile: data?.mobile, uaDataBrands: data?.brands?.map((b) => b.brand) });
  });
  const [standalone] = useState(isStandalone);

  useEffect(() => {
    const onPrompt = (e: Event): void => {
      // Stop Chrome's own mini-infobar; our button is the offer.
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = (): void => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<void> => {
    if (!prompt) {
      if (force) console.info('[install] preview: would open the install prompt');
      return;
    }
    await prompt.prompt();
    // The event can be used once; Chrome fires a fresh one later if we should offer again.
    await prompt.userChoice;
    setPrompt(null);
  }, [force, prompt]);

  const dismiss = useCallback((): void => {
    setDismissed(true);
    try {
      localStorage.setItem(INSTALL_STORAGE_KEY, JSON.stringify({ version: 1, at: Date.now() }));
    } catch {
      // Storage blocked: it stays hidden for this visit only.
    }
  }, []);

  return { canInstall: shouldShowInstall({ eligibleBrowser, standalone, installed, dismissed, hasPrompt: prompt !== null, force }), promptInstall, dismiss };
}
