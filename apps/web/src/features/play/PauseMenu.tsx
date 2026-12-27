import { Button, Card, IconButton, Modal } from '../../components';

/**
 * The pause sheet: a market awning, one wide Resume key in the thumb zone and a row of porthole
 * keys for the rest (restart, how to play, sound, home). Icons carry the meaning, so the text
 * budget stays tiny.
 * @param props.sound - whether sound is on (drives the toggle's icon and pressed state)
 * @param props.hasHowTo - show the "How to play" key (levels with an intro tutorial)
 * @param props.onResume - close the menu and carry on
 * @param props.onRestart - start the level over
 * @param props.onHowTo - reopen the intro tutorial
 * @param props.onGuide - open the full How to play guide
 * @param props.onToggleSound - flip the sound setting
 * @param props.onHome - leave the level
 */
export function PauseMenu({
  sound,
  hasHowTo,
  onResume,
  onRestart,
  onHowTo,
  onGuide,
  onToggleSound,
  onHome,
}: {
  sound: boolean;
  hasHowTo: boolean;
  onResume: () => void;
  onRestart: () => void;
  onHowTo: () => void;
  onGuide: () => void;
  onToggleSound: () => void;
  onHome: () => void;
}) {
  return (
    <Modal label="Paused" onClose={onResume} placement="bottom">
      <Card className="overflow-hidden">
        <div className="awning [--stripe:var(--color-sea)]" aria-hidden />
        <div className="flex flex-col items-center gap-5 px-5 pb-7 pt-5">
          <Button tone="primary" size="xl" icon="play" block onClick={onResume}>
            Resume
          </Button>
          <div className="waves w-full text-sea" aria-hidden />
          <div className="flex items-center justify-center gap-3">
            <IconButton icon="restart" tone="navy" aria-label="Restart" diameter={54} onClick={onRestart} />
            {hasHowTo && <IconButton icon="help" tone="navy" aria-label="Level lesson" diameter={54} onClick={onHowTo} />}
            <IconButton icon="book" tone="navy" aria-label="How to play" diameter={54} onClick={onGuide} />
            <IconButton
              icon={sound ? 'soundOn' : 'soundOff'}
              tone="navy"
              aria-label={sound ? 'Sound on' : 'Sound off'}
              aria-pressed={sound}
              diameter={54}
              onClick={onToggleSound}
            />
            <IconButton icon="home" tone="sea" aria-label="Home" diameter={54} onClick={onHome} />
          </div>
        </div>
      </Card>
    </Modal>
  );
}
