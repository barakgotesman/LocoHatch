/**
 * Pure rules for the "install this app" button: who may see it and how a dismissal is stored.
 * No DOM or storage access here, so it can be unit tested in Node.
 */
import { z } from 'zod';

/** How long a dismissal hides the button, in ms (a week: long enough to not nag, short enough to re-offer). */
export const INSTALL_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

/** Storage key for the dismissal, kept apart from the progress blob (it is device chrome, not progress). */
export const INSTALL_STORAGE_KEY = 'lochatch.installDismissed';

/** Version 1 of the persisted dismissal. Bump and add a migration if the shape ever changes. */
export const InstallDismissSchema = z.object({ version: z.literal(1), at: z.number().int().min(0) });

/** The user-agent facts the detection needs, gathered by the hook so this stays pure. */
export interface BrowserFacts {
  userAgent: string;
  /** navigator.userAgentData?.mobile when present (Chromium only). */
  uaDataMobile?: boolean | undefined;
  /** navigator.userAgentData brand names when present. */
  uaDataBrands?: readonly string[] | undefined;
}

/** Chromium-based browsers (and webviews) that put "Chrome/" in the UA but are not Chrome. */
const OTHER_BROWSER_UA = /EdgA?\/|OPR\/|OPT\/|SamsungBrowser|Firefox|FxiOS|DuckDuckGo|UCBrowser|Vivaldi|YaBrowser|MiuiBrowser|HuaweiBrowser|; wv\)/i;
const OTHER_BROWSER_BRANDS = /edge|opera|samsung|brave|vivaldi|duckduckgo/i;

/**
 * Whether this is Chrome on a phone or tablet that can install a web app. iOS Chrome (CriOS)
 * is WebKit underneath and cannot install, so it is excluded; so are in-app webviews and the
 * other Chromium browsers, which have their own install flow.
 * @param f - browser facts
 * @returns true for Chrome on Android
 */
export function isMobileChrome(f: BrowserFacts): boolean {
  const ua = f.userAgent;
  if (/iPhone|iPad|iPod|CriOS/i.test(ua)) return false;
  const mobile = f.uaDataMobile ?? /Android/i.test(ua);
  if (!mobile || !/Chrome\/\d+/.test(ua) || OTHER_BROWSER_UA.test(ua)) return false;
  // Client hints are more honest than the UA string: Chrome lists "Google Chrome"; others list their own brand.
  if (f.uaDataBrands?.some((b) => OTHER_BROWSER_BRANDS.test(b))) return false;
  return true;
}

/**
 * Whether a stored dismissal still hides the button.
 * @param raw - parsed JSON from storage (unknown on purpose)
 * @param now - current time in ms
 * @returns true while inside the dismissal window; corrupt or unknown data counts as not dismissed
 */
export function isDismissed(raw: unknown, now: number): boolean {
  const parsed = InstallDismissSchema.safeParse(raw);
  return parsed.success && now - parsed.data.at < INSTALL_DISMISS_MS;
}

/** Everything shouldShowInstall weighs. */
export interface InstallState {
  /** isMobileChrome result */
  eligibleBrowser: boolean;
  /** already running as an installed app */
  standalone: boolean;
  /** the appinstalled event fired this session */
  installed: boolean;
  /** a recent dismissal is stored */
  dismissed: boolean;
  /** Chrome has handed over a beforeinstallprompt event */
  hasPrompt: boolean;
  /** dev preview (?install=1) bypasses everything else */
  force: boolean;
}

/**
 * The single visibility rule. Waiting for the prompt event means we never offer an install
 * Chrome would refuse (not installable yet, or already installed from another tab).
 * @param s - the state
 * @returns true when the button should show
 */
export function shouldShowInstall(s: InstallState): boolean {
  if (s.force) return true;
  return s.eligibleBrowser && s.hasPrompt && !s.standalone && !s.installed && !s.dismissed;
}
