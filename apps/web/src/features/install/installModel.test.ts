import { describe, expect, it } from 'vitest';
import { INSTALL_DISMISS_MS, isDismissed, isMobileChrome, shouldShowInstall } from './installModel';

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const base = { eligibleBrowser: true, standalone: false, installed: false, dismissed: false, hasPrompt: true, force: false };

describe('isMobileChrome', () => {
  it('accepts Chrome on Android', () => {
    expect(isMobileChrome({ userAgent: ANDROID_CHROME })).toBe(true);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME, uaDataMobile: true, uaDataBrands: ['Chromium', 'Google Chrome'] })).toBe(true);
  });
  it('rejects iOS Chrome, desktop Chrome and other browsers', () => {
    expect(isMobileChrome({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/126.0.0.0 Mobile/15E148 Safari/604.1' })).toBe(false);
    expect(isMobileChrome({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' })).toBe(false);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME + ' EdgA/126.0.0.0' })).toBe(false);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME + ' OPR/80.0' })).toBe(false);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME.replace('Chrome/', 'SamsungBrowser/25.0 Chrome/') })).toBe(false);
    expect(isMobileChrome({ userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:126.0) Gecko/126.0 Firefox/126.0' })).toBe(false);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME.replace('Pixel 7)', 'Pixel 7; wv)') })).toBe(false);
  });
  it('trusts client hints over the UA string', () => {
    expect(isMobileChrome({ userAgent: ANDROID_CHROME, uaDataMobile: false })).toBe(false);
    expect(isMobileChrome({ userAgent: ANDROID_CHROME, uaDataMobile: true, uaDataBrands: ['Chromium', 'Microsoft Edge'] })).toBe(false);
  });
});

describe('isDismissed', () => {
  it('hides inside the window and re-offers after it', () => {
    expect(isDismissed({ version: 1, at: 1000 }, 1000 + INSTALL_DISMISS_MS - 1)).toBe(true);
    expect(isDismissed({ version: 1, at: 1000 }, 1000 + INSTALL_DISMISS_MS)).toBe(false);
  });
  it('treats corrupt or unknown data as not dismissed', () => {
    expect(isDismissed(null, 5)).toBe(false);
    expect(isDismissed({ version: 2, at: 1 }, 5)).toBe(false);
    expect(isDismissed('x', 5)).toBe(false);
  });
});

describe('shouldShowInstall', () => {
  it('shows only when everything lines up', () => {
    expect(shouldShowInstall(base)).toBe(true);
    expect(shouldShowInstall({ ...base, standalone: true })).toBe(false);
    expect(shouldShowInstall({ ...base, installed: true })).toBe(false);
    expect(shouldShowInstall({ ...base, dismissed: true })).toBe(false);
    expect(shouldShowInstall({ ...base, hasPrompt: false })).toBe(false);
    expect(shouldShowInstall({ ...base, eligibleBrowser: false })).toBe(false);
  });
  it('force overrides for the dev preview', () => {
    expect(shouldShowInstall({ ...base, eligibleBrowser: false, hasPrompt: false, force: true })).toBe(true);
  });
});
