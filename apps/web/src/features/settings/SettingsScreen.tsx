import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Button, Card, Icon, IconButton, Modal, PageShell, Slider, Toast } from '../../components';
import { AUDIO_CREDIT, GAME_NAME, MADE_BY } from '../../content/credits';
import { applySettings } from '../../services/applySettings';
import { setMaster, toggleMute } from '../../services/masterVolume';
import { hapticsSupported, previewSfx, tapFeedback, unlockAudio } from '../../services/feedback';
import { loadProgress, resetProgress, saveSettings } from '../../storage/progress';
import type { MotionChoice, QualityChoice, Settings } from '../../storage/settingsModel';
import { cloudConfigured, preloadCloud, signInWithGoogle, signOutOfCloud, useCloudStatus } from '../../services/cloud/cloudSync';
import { Row, Segmented, Switch } from './controls';

const MOTION_OPTIONS: readonly { value: MotionChoice; label: string }[] = [
  { value: 'system', label: 'Auto' },
  { value: 'on', label: 'Less' },
  { value: 'off', label: 'Full' },
];

const QUALITY_OPTIONS: readonly { value: QualityChoice; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
];


/** Google's four-colour "G", so the sign-in button is recognisable without reading it. */
function GoogleG() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

/**
 * The account card: sign in with Google to keep level stars, best scores and the chef look in sync
 * between phones. Settings and everything else stay on the device. Hidden when the build has no
 * Firebase config. Progress is never lost: signing in merges, signing out keeps it on the device.
 */
function AccountCard() {
  const cloud = useCloudStatus();
  useEffect(preloadCloud, []);
  if (!cloudConfigured()) return null;
  return (
    <Card className="flex flex-col gap-3 px-5 py-4">
      {cloud.user ? (
        <div className="flex items-center gap-3">
          {cloud.user.photo ? (
            <img src={cloud.user.photo} alt="" referrerPolicy="no-referrer" className="size-12 rounded-full border-2 border-navy/20" />
          ) : (
            <span className="grid size-12 place-items-center rounded-full bg-sea text-stucco">
              <Icon name="chefHat" className="size-7" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg leading-tight">{cloud.user.name ?? 'Signed in'}</p>
            <p className="flex items-center gap-1 text-sm opacity-70">
              <GoogleG />
              {cloud.busy ? 'Syncing…' : 'Synced'}
            </p>
          </div>
          <Button size="md" tone="secondary" disabled={cloud.busy} onClick={() => void signOutOfCloud()}>
            Sign out
          </Button>
        </div>
      ) : (
        <Button block tone="secondary" disabled={cloud.busy} onClick={() => void signInWithGoogle()}>
          <span className="inline-flex items-center gap-2">
            <GoogleG />
            Sign in with Google
          </span>
        </Button>
      )}
      {cloud.failed && (
        <p role="alert" className="flex items-center gap-1 text-sm font-bold text-red">
          <Icon name="alert" className="size-4" />
          Could not sync. Try again.
        </p>
      )}
    </Card>
  );
}

/** Face of the destructive button (red carries white at 4.5:1). */
const DANGER = { '--face': 'var(--color-red)', '--label': '#fff' } as CSSProperties;

/** How long the "done" notice stays up. Presentation only. */
const NOTICE_MS = 2200;

/**
 * Settings: master volume, music and effects volume, vibration, reduced motion, graphics quality, tutorials and a
 * confirmed reset, then the footer with version, credits and links to the guide and legal pages.
 * Every change is saved at once and applied at once (services/applySettings.ts).
 * @param props.onBack - return to Home
 * @param props.onHowTo - open How to play
 * @param props.onTerms - open the Terms of Use (omitted in the in-game overlay, which hides the link)
 * @param props.onPrivacy - open the Privacy Policy (omitted in the in-game overlay, which hides the link)
 */
export function SettingsScreen({ onBack, onHowTo, onTerms, onPrivacy }: { onBack: () => void; onHowTo: () => void; onTerms?: () => void; onPrivacy?: () => void }) {
  const [settings, setSettings] = useState<Settings>(() => loadProgress().settings);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const canVibrate = hapticsSupported();
  // With the master at 0 the two sliders have no audible effect; they stay adjustable so a level can be set before unmuting.
  const muted = settings.master === 0;

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  /**
   * Save a change and put it to work straight away.
   * @param patch - settings to change
   */
  const change = (patch: Partial<Settings>): void => {
    const next = saveSettings(patch);
    setSettings(next);
    applySettings(next);
  };

  return (
    <PageShell title="Settings" icon="gear" onBack={onBack} escapeBack={!confirming}>
      <div className="flex flex-col gap-5">
        <AccountCard />
        <Card className="px-5 py-2 divide-y-2 divide-navy/10">
          <div className="flex flex-col gap-3 py-3">
            <div className="flex items-center gap-3">
              {/* The speaker is also a mute toggle: it restores the level the player had before muting. */}
              <IconButton
                icon={settings.master > 0 ? 'soundOn' : 'soundOff'}
                tone="sea"
                diameter={48}
                aria-label={settings.master > 0 ? 'Mute sound' : 'Unmute sound'}
                aria-pressed={settings.master === 0}
                onClick={() => {
                  unlockAudio();
                  const next = toggleMute();
                  setSettings(next);
                  if (next.master > 0) tapFeedback();
                }}
              />
              <span id="set-sound" className="text-label font-black uppercase tracking-wide">
                Sound
              </span>
            </div>
            <Slider
              label="Sound volume"
              value={settings.master}
              onChange={(master) => {
                unlockAudio();
                setSettings(setMaster(master));
              }}
              // A sample tap on release, at the new master level, so it can be judged by ear.
              onCommit={previewSfx}
            />
          </div>
          <Row icon="music" label="Music" id="set-music" stack muted={muted}>
            <Slider label="Music volume" value={settings.music} onChange={(music) => change({ music })} />
          </Row>
          <Row icon="bell" label="Effects" id="set-sfx" stack muted={muted}>
            <Slider
              label="Sound effects volume"
              value={settings.sfx}
              onChange={(sfx) => change({ sfx })}
              // A sample tap on release, so the level can be judged by ear.
              onCommit={previewSfx}
            />
          </Row>
        </Card>

        <Card className="px-5 py-2 divide-y-2 divide-navy/10">
          <Row icon="vibrate" label="Vibration" id="set-haptics">
            {canVibrate ? (
              <Switch labelledBy="set-haptics" on={settings.haptics} onChange={(haptics) => change({ haptics })} />
            ) : (
              // iOS Safari has no Vibration API: say so instead of showing a switch that does nothing.
              <span className="flex min-h-11 items-center gap-2 text-note font-black uppercase opacity-70">
                <Icon name="alert" className="size-4" />
                Not on this device
              </span>
            )}
          </Row>
          <Row icon="motion" label="Motion" id="set-motion" stack>
            <Segmented labelledBy="set-motion" value={settings.reduceMotion} options={MOTION_OPTIONS} onChange={(reduceMotion) => change({ reduceMotion })} />
          </Row>
          <Row icon="graphics" label="Graphics" id="set-quality" stack>
            <Segmented labelledBy="set-quality" value={settings.quality} options={QUALITY_OPTIONS} onChange={(quality) => change({ quality })} />
          </Row>
        </Card>

        <Card className="flex flex-col gap-3 px-5 py-5">
          <Button icon="trash" block style={DANGER} onClick={() => setConfirming(true)}>
            Reset progress
          </Button>
        </Card>

        <Footer onHowTo={onHowTo} onTerms={onTerms} onPrivacy={onPrivacy} />
      </div>

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
          <Toast>
            <Icon name="check" className="size-5" />
            {notice}
          </Toast>
        </div>
      )}

      {confirming && (
        <Modal label="Reset progress" onClose={() => setConfirming(false)}>
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="m-0 flex items-center gap-2 text-title font-black uppercase">
              <Icon name="alert" className="size-9 text-red" />
              Reset?
            </h2>
            <p className="m-0 text-[1.25rem] leading-snug">All stars and best scores are erased and the lessons show again. Your settings and chef stay.</p>
            <div className="flex gap-3">
              <Button block onClick={() => setConfirming(false)}>
                Keep
              </Button>
              <Button
                block
                icon="trash"
                style={DANGER}
                onClick={() => {
                  resetProgress();
                  setConfirming(false);
                  setNotice('Progress reset');
                }}
              >
                Reset
              </Button>
            </div>
          </Card>
        </Modal>
      )}
    </PageShell>
  );
}

/**
 * Footer: name and version, links to the guide and the legal pages, and who made the game.
 * @param props.onHowTo - open How to play
 * @param props.onTerms - open the Terms of Use
 * @param props.onPrivacy - open the Privacy Policy
 */
function Footer({ onHowTo, onTerms, onPrivacy }: { onHowTo: () => void; onTerms?: () => void; onPrivacy?: () => void }) {
  return (
    <footer className="mt-2 flex flex-col items-center gap-5 pb-4 text-center">
      <div className="waves w-full text-sea" aria-hidden />
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button tone="sea" icon="book" onClick={onHowTo}>
          How to play
        </Button>
        {onTerms && (
          <Button tone="navy" icon="doc" onClick={onTerms} className="ring-2 ring-stucco/30">
            Terms
          </Button>
        )}
        {onPrivacy && (
          <Button tone="navy" icon="lock" onClick={onPrivacy} className="ring-2 ring-stucco/30">
            Privacy
          </Button>
        )}
      </div>
      <p className="m-0 text-label font-black uppercase tracking-wide">
        {GAME_NAME} <span className="tabular opacity-70">v{__APP_VERSION__}</span>
      </p>
      <p className="m-0 text-[1.25rem] leading-snug text-stucco">Made by {MADE_BY}</p>
      <p className="m-0 max-w-md text-[1.125rem] leading-snug text-stucco/80">{AUDIO_CREDIT}</p>
    </footer>
  );
}
