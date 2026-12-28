import type { ReactNode } from 'react';
import { Badge, Icon } from '../../components';
import type { IconName } from '../../components';

/**
 * One settings row: a round icon, a one-word label and the control. The label is the control's
 * accessible name too (the control carries it with aria-label or aria-labelledby).
 * @param props.icon - glyph in the round badge
 * @param props.label - one or two words
 * @param props.id - id given to the label so the control can point at it
 * @param props.children - the control
 * @param props.stack - put the control under the label (for a slider or a three-way choice)
 * @param props.muted - the row has no audible effect right now: dim it and say "Muted" with a speaker-off icon (the control stays usable)
 */
export function Row({ icon, label, id, children, stack = false, muted = false }: { icon: IconName; label: string; id: string; children: ReactNode; stack?: boolean; muted?: boolean }) {
  return (
    <div className={`flex gap-3 py-3 ${stack ? 'flex-col' : 'items-center justify-between'}`}>
      <div className={`flex items-center gap-3 ${muted ? 'opacity-60' : ''}`}>
        <Badge icon={icon} />
        <span id={id} className="text-label font-black uppercase tracking-wide">
          {label}
        </span>
        {muted && (
          <span className="flex items-center gap-1 text-note font-black uppercase">
            <Icon name="soundOff" className="size-5" />
            Muted
          </span>
        )}
      </div>
      <div className={muted ? 'opacity-60' : ''}>{children}</div>
    </div>
  );
}

/**
 * An on/off switch. The state is written out ("On" / "Off") and the knob moves, so it never
 * depends on colour alone.
 * @param props.labelledBy - id of the row label
 * @param props.on - current state
 * @param props.onChange - called with the new state
 * @param props.disabled - greyed out and not pressable
 * @param props.offText - the word shown when off (defaults to "Off")
 */
export function Switch({
  labelledBy,
  on,
  onChange,
  disabled = false,
  offText = 'Off',
}: {
  labelledBy: string;
  on: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  offText?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-11 select-none items-center gap-2.5 rounded-full pl-1 pr-1 disabled:opacity-45"
    >
      <span className="w-9 text-right text-note font-black uppercase" aria-hidden>
        {on ? 'On' : offText}
      </span>
      <span className={`relative h-9 w-16 rounded-full transition-colors ${on ? 'bg-sea' : 'bg-stucco-shade'}`} aria-hidden>
        <span className={`absolute top-1 grid size-7 place-items-center rounded-full bg-stucco shadow-[0_3px_6px_rgb(17_26_51/0.4)] transition-[left] ${on ? 'left-8' : 'left-1'}`}>
          {on && <Icon name="check" className="size-4 text-sea" />}
        </span>
      </span>
    </button>
  );
}

/**
 * A short row of exclusive choices (a radio group drawn as chunky pills). The chosen one is solid
 * navy with a tick, the others are outlined, so the difference is shape and weight, not only colour.
 * @param props.labelledBy - id of the row label
 * @param props.value - the chosen option
 * @param props.options - value and visible word of each choice
 * @param props.onChange - called with the new value
 */
export function Segmented<T extends string>({
  labelledBy,
  value,
  options,
  onChange,
}: {
  labelledBy: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`flex min-h-11 flex-1 select-none items-center justify-center gap-1.5 rounded-full px-3 text-note font-black uppercase tracking-wide ${
              on ? 'bg-navy text-stucco' : 'border-2 border-navy/35 text-navy'
            }`}
          >
            {on && <Icon name="check" className="size-4" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
