import { Button, Card, Icon, IconButton, Modal } from '../../components';

/**
 * The pause sheet: one big Resume key in the thumb zone and a row of round icon keys for the rest
 * (restart, how to play, sound, home). Icons carry the meaning, so the text budget stays tiny.
 * The aria-labels keep the glyph-prefixed names the E2E specs and screen readers already know.
 * @param props.sound - whether sound is on (drives the toggle's icon and pressed state)
 * @param props.hasHowTo - show the "How to play" key (levels with an intro tutorial)
 * @param props.onResume - close the menu and carry on
 * @param props.onRestart - start the level over
 * @param props.onHowTo - reopen the intro tutorial
 * @param props.onToggleSound - flip the sound setting
 * @param props.onHome - leave the level
 */
export function PauseMenu({
  sound,
  hasHowTo,
  onResume,
  onRestart,
  onHowTo,
  onToggleSound,
  onHome,
}: {
  sound: boolean;
  hasHowTo: boolean;
  onResume: () => void;
  onRestart: () => void;
  onHowTo: () => void;
  onToggleSound: () => void;
  onHome: () => void;
}) {
  return (
    <Modal label="Paused" onClose={onResume} placement="bottom">
      <Card className="flex flex-col items-center gap-5 px-5 pb-7 pt-6">
        {/* A big pause glyph names the sheet without a word. */}
        <div className="grid size-16 place-items-center rounded-full border-[3px] border-ink bg-night-high text-paper" aria-hidden>
          <Icon name="pause" className="size-8" />
        </div>
        <Button tone="primary" size="xl" icon="play" block aria-label="▶ Resume" onClick={onResume}>
          Resume
        </Button>
        <div className="flex items-center justify-center gap-3.5">
          <IconButton icon="restart" aria-label="Restart" diameter={60} onClick={onRestart} />
          {hasHowTo && (
            <Button tone="secondary" aria-label="How to play" className="!min-h-[60px] !w-[60px] !rounded-full !px-0 text-[1.9rem]" onClick={onHowTo}>
              ?
            </Button>
          )}
          <IconButton
            icon={sound ? 'soundOn' : 'soundOff'}
            aria-label={sound ? 'Sound on' : 'Sound off'}
            aria-pressed={sound}
            diameter={60}
            onClick={onToggleSound}
          />
          <IconButton icon="home" tone="truck" aria-label="⌂ Home" diameter={60} onClick={onHome} />
        </div>
      </Card>
    </Modal>
  );
}
