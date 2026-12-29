import { useHud } from '../../../rendering/hudStore';
import { Corners } from './Meters';
import { Countdown, PopUp } from './Cues';
import { TicketRail } from './Tickets';

/**
 * Heads-up display over the 3D kitchen: order rail on top, score and combo bottom-left, timer and
 * Pause bottom-right (thumb zone), pop-ups and the countdown in the middle. Everything sits on a
 * solid plate or edged type so it stays legible over any scene. The layer ignores pointer events,
 * except the pause button, so taps reach the kitchen.
 * @param props.onPause - opens the pause menu
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const countdown = useHud((s) => s.countdown);
  const pops = useHud((s) => s.pops);
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center px-3"
      style={{ paddingTop: 'max(10px, env(safe-area-inset-top))', paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <TicketRail />

      <div className="relative w-full flex-1">
        {pops.map((p) => (
          <PopUp key={p.id} pop={p} />
        ))}
        {countdown > 0 && <Countdown key={countdown} value={countdown} />}
      </div>

      {/* Bottom corners keep the middle of the screen (the kitchen) clear, Pause under the thumb. */}
      <Corners onPause={onPause} />
    </div>
  );
}
