import type { CSSProperties } from 'react';

/**
 * A big accessible slider (0-100 by default). It is a native range input, so arrow keys, Home,
 * End, Page Up/Down and screen readers work without extra code; the styling in index.css gives it
 * a 44 pt thumb. The value is also written out as a number, so it never relies on the fill alone.
 * @param props.label - accessible name (for example "Music volume")
 * @param props.value - current value
 * @param props.onChange - called continuously while dragging or pressing keys
 * @param props.onCommit - called once when the player lets go (pointer up or key up)
 * @param props.min - lowest value
 * @param props.max - highest value
 * @param props.step - step for the arrow keys
 */
export function Slider({
  label,
  value,
  onChange,
  onCommit,
  min = 0,
  max = 100,
  step = 5,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex w-full items-center gap-3">
      <input
        type="range"
        className="slider"
        aria-label={label}
        aria-valuetext={`${value} percent`}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${pct}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        onPointerUp={(e) => onCommit?.(Number(e.currentTarget.value))}
        onKeyUp={(e) => onCommit?.(Number(e.currentTarget.value))}
      />
      <span className="w-12 shrink-0 text-right text-stat font-black tabular" aria-hidden>
        {value}
      </span>
    </div>
  );
}
