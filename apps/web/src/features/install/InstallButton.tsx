import { useRef } from 'react';
import { Button, Icon, useMotion } from '../../components';
import { useInstallPrompt } from './useInstallPrompt';

/** Entrance: how far it rises, in px, and how long it takes, in seconds. Skipped under reduced motion. */
const ENTER_RISE_PX = 16;
const ENTER_SECONDS = 0.45;

/**
 * "Install" call to action for Chrome on a phone. Renders nothing unless the browser can install
 * the app. Floats just above the Play button (clear of the logo and the top bar), with a small close button
 * beside it that hides the offer for a week.
 */
export function InstallButton() {
  const { canInstall, promptInstall, dismiss } = useInstallPrompt();
  const root = useRef<HTMLDivElement>(null);
  useMotion(
    root,
    (gsap) => {
      gsap.from('[data-install]', { y: ENTER_RISE_PX, opacity: 0, duration: ENTER_SECONDS, ease: 'back.out(1.4)' });
    },
    [canInstall],
  );
  if (!canInstall) return null;
  return (
    <div ref={root} className="absolute inset-x-0 z-20 flex justify-center" style={{ bottom: 'calc(max(20px, env(safe-area-inset-bottom)) + 176px)' }}>
      <div data-install className="flex items-center gap-1">
        <Button tone="sea" size="md" icon="install" aria-label="Install the game on this phone" onClick={() => void promptInstall()}>
          Install
        </Button>
        <button type="button" aria-label="Hide install offer" onClick={dismiss} className="grid size-11 place-items-center rounded-full bg-stucco text-navy shadow-md active:brightness-90">
          <Icon name="close" className="size-5" />
        </button>
      </div>
    </div>
  );
}
