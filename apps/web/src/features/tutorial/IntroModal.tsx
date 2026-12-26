import { useEffect, useRef, useState } from 'react';
import { getRecipe } from '@loco/shared';
import type { IntroCard } from '@loco/shared';
import { ITEM_ICON, STATION_ICON, elementIcon } from './icons';
import { LessonSteps } from './LessonSteps';
import { useReducedMotion } from './useReducedMotion';
import './tutorial.css';

/**
 * The menu card: each new dish as a ticket-style icon strip heading to the hatch, the same
 * strip the player will see on order tickets.
 * @param props.recipes - new recipe ids
 * @param props.reduced - skip entrance animations
 */
function MenuCard({ recipes, reduced }: { recipes: string[]; reduced: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      {recipes.map((id, i) => {
        const recipe = getRecipe(id);
        return (
          <div
            key={id}
            className={`flex items-center gap-3 ${reduced ? '' : 'intro-in'}`}
            style={reduced ? undefined : { animationDelay: `${150 + i * 220}ms` }}
          >
            <div
              role="img"
              aria-label={recipe.name}
              className="flex gap-1 rounded-xl bg-white px-3 py-2 text-3xl leading-none text-slate-900 shadow-lg ring-4 ring-amber-400"
            >
              {recipe.items.map((item, j) => (
                <span key={j}>{ITEM_ICON[item] ?? '❔'}</span>
              ))}
            </div>
            <span className="text-2xl font-black text-white/70" aria-hidden>›</span>
            <span className={`text-3xl leading-none ${reduced ? '' : 'intro-ring'}`} aria-hidden>
              {STATION_ICON.hatch.icon}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Card header: the new things this card is about, as big icons with a sparkle. No words.
 * @param props.card - the card
 */
function CardHeader({ card }: { card: IntroCard }) {
  const icons =
    card.type === 'menu'
      ? ['🧾']
      : // A station and its ingredients share a card; show each once, station first.
        [...new Set(card.elements.map(elementIcon))];
  return (
    <div className="flex items-center justify-center gap-2 text-4xl leading-none" aria-hidden>
      <span className="text-2xl">✨</span>
      {icons.map((icon) => (
        <span key={icon}>{icon}</span>
      ))}
      <span className="text-2xl">✨</span>
    </div>
  );
}

export interface IntroModalProps {
  /** Cards from introCards(levelId); the modal is not rendered when this is empty. */
  cards: IntroCard[];
  /** Called when the player closes the modal with the big button. */
  onClose: () => void;
  /** Accessible name of the close button: "Start level" before play, "Done" when rewatching. */
  closeLabel: string;
  /** Glyph on the close button. */
  closeIcon: string;
}

/**
 * Level intro tutorial: one card per new dish group or lesson, each an animated illustration
 * with a ghost hand and almost no text. → moves to the next card, the big button closes.
 * Pausing the game while it is open is the caller's job (it owns the host).
 * @param props - see IntroModalProps
 */
export function IntroModal({ cards, onClose, closeLabel, closeIcon }: IntroModalProps) {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  const primary = useRef<HTMLButtonElement>(null);
  const card = cards[index];
  const last = index >= cards.length - 1;

  // Keep keyboard and screen-reader focus on the main action as cards change.
  useEffect(() => {
    primary.current?.focus();
  }, [index]);

  if (!card) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to play"
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))',
      }}
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl bg-slate-900/95 px-4 pb-5 pt-6 shadow-2xl ring-1 ring-white/15">
        <div key={index} className={`flex w-full flex-col items-center gap-4 ${reduced ? '' : 'intro-in'}`}>
          <CardHeader card={card} />
          {card.type === 'menu' ? (
            <MenuCard recipes={card.recipes} reduced={reduced} />
          ) : (
            <LessonSteps steps={card.steps} reduced={reduced} />
          )}
        </div>

        {cards.length > 1 && (
          <div className="flex gap-2" aria-label={`${index + 1} / ${cards.length}`} role="img">
            {cards.map((_, i) => (
              // Current dot is larger as well as brighter, so position never depends on color.
              <span key={i} className={`h-2.5 rounded-full transition-all ${i === index ? 'w-6 bg-amber-400' : 'w-2.5 bg-white/30'}`} />
            ))}
          </div>
        )}

        <div className="flex w-full items-center justify-center gap-3">
          {!last && (
            <button
              ref={primary}
              type="button"
              aria-label="Next"
              onClick={() => setIndex(index + 1)}
              className="grid h-16 w-24 place-items-center rounded-2xl bg-amber-400 text-3xl font-black text-slate-900 active:scale-95"
            >
              →
            </button>
          )}
          <button
            ref={last ? primary : undefined}
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className={`grid place-items-center rounded-2xl font-black active:scale-95 ${
              last ? 'h-16 w-24 bg-amber-400 text-3xl text-slate-900' : 'h-14 w-14 bg-white/15 text-2xl text-white'
            }`}
          >
            {closeIcon}
          </button>
        </div>
      </div>
    </div>
  );
}
