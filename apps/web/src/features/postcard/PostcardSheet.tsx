import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nextFrame, pickFrame, postcardAlt, postcardFileName } from '@loco/shared';
import type { PostcardChef, PostcardFrameId, PostcardSpec } from '@loco/shared';
import { Button, Card, Icon, IconButton, Modal, Toast, useMotion } from '../../components';
import { loadSavedFrame, saveFrame } from './postcardPrefs';
import { copyPicture, downloadPicture, shareSupport, sharePicture } from './postcardShare';
import type { ShareSupport } from './postcardShare';
import { GlyphButton, PostcardGlyph } from './postcardParts';
import type { PostcardRenderer } from './postcardScene';

/** How long the "Saved" / "Copied" notice stays up (ms). */
const NOTICE_MS = 2200;

/** The few words of the notice (also its accessible text). */
const NOTICE_TEXT = { saved: 'Saved', copied: 'Copied', error: 'Try again' } as const;

/** What the sheet is told about the run. */
export interface PostcardSheetProps {
  levelId: string;
  stars: number;
  /** Run seed (or a stable hash), so the same run makes the same poses. */
  seed: number;
  chefs: readonly PostcardChef[];
  onClose: () => void;
}

/**
 * The postcard sheet: a preview of the picture and the keys to retake, change the frame, share,
 * save or copy it. The picture is drawn on this device by a lazily loaded scene; nothing is
 * uploaded, and nothing leaves the phone until the player taps Share, Save or Copy.
 * @param props - see PostcardSheetProps
 */
export function PostcardSheet({ levelId, stars, seed, chefs, onClose }: PostcardSheetProps) {
  const [frame, setFrame] = useState<PostcardFrameId>(() => pickFrame(levelId, stars, loadSavedFrame()));
  const [retake, setRetake] = useState(0);
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [support, setSupport] = useState<ShareSupport>({ share: false, copy: false });
  const [notice, setNotice] = useState<'saved' | 'copied' | 'error' | null>(null);
  const renderer = useRef<PostcardRenderer | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const alt = useMemo(() => postcardAlt(levelId, stars, chefs.length), [levelId, stars, chefs.length]);
  const fileName = postcardFileName(levelId);

  // Draw (and redraw on a new frame or retake). The 3D scene is its own chunk: it loads here, on
  // demand, so none of it is in the first-play download.
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    void (async () => {
      try {
        renderer.current ??= (await import('./postcardScene')).createPostcardRenderer();
        const spec: PostcardSpec = { levelId, stars, seed, retake, frame };
        const result = await renderer.current.render(spec, chefs);
        if (cancelled) return;
        if (import.meta.env.DEV) console.debug(`[postcard] ${result.drawCalls} draw calls, ${(result.blob.size / 1024).toFixed(0)} KB`);
        const file = new File([result.blob], fileName, { type: 'image/png' });
        setSupport(shareSupport(navigator, file, typeof ClipboardItem !== 'undefined'));
        setImage((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { url: URL.createObjectURL(result.blob), blob: result.blob };
        });
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [levelId, stars, seed, chefs, retake, frame, fileName]);

  // Free the GL context and the preview URL when the sheet goes away.
  const last = useRef(image);
  last.current = image;
  useEffect(
    () => () => {
      renderer.current?.dispose();
      renderer.current = null;
      if (last.current) URL.revokeObjectURL(last.current.url);
    },
    [],
  );

  // The stamp: the picture thuds in each time a new one is made. Reduced motion shows it still.
  useMotion(
    stage,
    (gsap) => {
      if (!image) return;
      gsap.from('[data-picture]', { scale: 1.22, rotation: -3, opacity: 0, duration: 0.5, ease: 'back.out(2.2)' });
      gsap.from('[data-thud]', { scale: 0.4, opacity: 0.9, duration: 0.5, ease: 'power2.out' });
    },
    [image?.url],
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  const file = useCallback(() => (image ? new File([image.blob], fileName, { type: 'image/png' }) : null), [image, fileName]);

  /** Share: always from the tap, never automatic. */
  const onShare = async (): Promise<void> => {
    const f = file();
    if (!f) return;
    const out = await sharePicture(f, 'Loco Hatch');
    if (out === 'failed') setNotice('error');
  };
  const onSave = (): void => {
    if (!image) return;
    downloadPicture(image.blob, fileName);
    setNotice('saved');
  };
  const onCopy = async (): Promise<void> => {
    if (!image) return;
    setNotice((await copyPicture(image.blob)) === 'done' ? 'copied' : 'error');
  };
  const onFrame = (): void => {
    const next = nextFrame(frame);
    setFrame(next);
    saveFrame(next);
  };

  return (
    <Modal label="Postcard" onClose={onClose}>
      <Card tone="navy" className="relative flex flex-col items-center gap-4 p-4">
        {/* First in the tab order so the dialog opens with Close focused while the picture is still being made. */}
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="press absolute -top-5 -left-1 z-10 grid size-12 place-items-center rounded-full bg-stucco text-navy shadow-[0_2px_0_rgba(29,43,79,0.35)]"
        >
          <Icon name="close" className="size-5" />
        </button>
        <div ref={stage} className="relative flex w-full items-center justify-center" style={{ height: 'min(52dvh, 480px)' }} aria-busy={busy}>
          {image && (
            <img
              data-picture
              src={image.url}
              alt={alt}
              className="max-h-full max-w-full rounded-[6px] object-contain shadow-[0_14px_30px_-10px_rgb(0_0_0/0.7)]"
              style={{ aspectRatio: '4 / 5', opacity: busy ? 0.55 : 1 }}
              draggable={false}
            />
          )}
          {image && (
            // A ring that spreads from the middle as the picture lands: the stamp's thud, shape-only so it needs no words.
            <span data-thud className="pointer-events-none absolute size-24 rounded-full border-4 border-gold opacity-0" aria-hidden />
          )}
          {busy && !image && <div className="size-12 animate-spin rounded-full border-[6px] border-stucco/20 border-t-coral motion-reduce:animate-none" role="status" aria-label="Making the postcard" />}
          {failed && !busy && (
            <div role="alert" className="flex flex-col items-center gap-2 text-center">
              <Icon name="alert" className="size-10 text-gold" />
              <span className="sr-only">The postcard could not be made on this device</span>
            </div>
          )}
        </div>

        <div className="flex w-full items-center justify-center gap-3">
          <IconButton icon="restart" tone="sea" diameter={56} aria-label="Retake" disabled={busy} onClick={() => setRetake((n) => n + 1)} />
          <GlyphButton glyph="frame" tone="sea" aria-label="Change frame" disabled={busy} onClick={onFrame} />
          {support.copy && <GlyphButton glyph="copy" tone="sea" aria-label="Copy image" disabled={busy || !image} onClick={() => void onCopy()} />}
          {support.share ? (
            <>
              <GlyphButton glyph="download" tone="sea" aria-label="Save image" disabled={busy || !image} onClick={onSave} />
              <div className="min-w-0 flex-1">
                <Button tone="primary" size="md" icon="share" block disabled={busy || !image} onClick={() => void onShare()} aria-label="Share postcard">
                  <span className="sr-only">Share</span>
                </Button>
              </div>
            </>
          ) : (
            <div className="min-w-0 flex-1">
              <Button tone="primary" size="md" block disabled={busy || !image} onClick={onSave} aria-label="Save postcard">
                <PostcardGlyph name="download" className="size-6" />
                <span className="sr-only">Save</span>
              </Button>
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-0 -bottom-16 flex justify-center" aria-live="polite">
          {notice && (
            <Toast tone={notice === 'error' ? 'red' : 'navy'}>
              <Icon name={notice === 'error' ? 'alert' : 'check'} className="size-6" />
              <span>{NOTICE_TEXT[notice]}</span>
            </Toast>
          )}
        </div>
      </Card>
    </Modal>
  );
}
