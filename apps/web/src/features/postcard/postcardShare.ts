/**
 * Getting the finished picture out of the app. Every function here runs only from an explicit
 * tap, and nothing uploads: the picture goes to the OS share sheet, the clipboard or the
 * downloads folder, all on the device.
 */

/** The slice of `navigator` the share logic reads, so tests can fake it. */
export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  clipboard?: { write?: (items: ClipboardItem[]) => Promise<void> };
}

/** What this browser can do with the picture. Download always works. */
export interface ShareSupport {
  /** The OS share sheet accepts a PNG file. */
  share: boolean;
  /** The async clipboard accepts an image. */
  copy: boolean;
}

/**
 * Work out which outlets exist. Web Share with files needs `canShare({ files })` (iOS Safari 15+,
 * Android Chrome, some desktop browsers); image copy needs ClipboardItem and a secure context.
 * @param nav - navigator (or a fake)
 * @param file - the picture as a File, used to ask canShare about its exact type
 * @param hasClipboardItem - whether the ClipboardItem constructor exists
 * @returns which outlets to offer
 */
export function shareSupport(nav: ShareEnv, file: File, hasClipboardItem: boolean): ShareSupport {
  const share = ((): boolean => {
    try {
      return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
    } catch {
      return false;
    }
  })();
  return { share, copy: hasClipboardItem && typeof nav.clipboard?.write === 'function' };
}

/** Result of an outlet: done, cancelled by the player (not an error), or failed. */
export type ShareOutcome = 'done' | 'cancelled' | 'failed';

/**
 * Open the OS share sheet with the picture. Must be called straight from a tap (iOS rejects it
 * otherwise).
 * @param file - the PNG
 * @param title - short title for targets that show one
 * @returns done, cancelled (the player closed the sheet) or failed
 */
export async function sharePicture(file: File, title: string): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file], title });
    return 'done';
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/**
 * Save the picture as a file: a download link click, which Android Chrome and desktop honour.
 * iOS Safari versions without the download attribute open the image in a tab instead, where a
 * long press saves it.
 * @param blob - the PNG
 * @param fileName - the file name offered
 */
export function downloadPicture(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  if (!('download' in HTMLAnchorElement.prototype)) a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke later: some browsers read the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Put the picture on the clipboard.
 * @param blob - the PNG
 * @returns done or failed
 */
export async function copyPicture(blob: Blob): Promise<ShareOutcome> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    return 'done';
  } catch {
    return 'failed';
  }
}
