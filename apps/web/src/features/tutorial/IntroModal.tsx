import { useEffect, useMemo, useRef, useState } from 'react';
import { getRecipe } from '@loco/shared';
import type { IntroCard, IntroElement, StationKind } from '@loco/shared';
import { Button, Icon, IngredientIcon, useMotion } from '../../components';
import type { IconName } from '../../components';
import { food, frameFor, plated } from './frames';
import type { PictureSpec } from './frames';
import { LessonSteps, Shot } from './LessonSteps';
import type { Picture } from './LessonSteps';
import { usePictures } from './pictures';
import { useReducedMotion } from './useReducedMotion';

/**
 * The picture that stands for a newly introduced element.
 * @param e - recipe, ingredient or station
 * @returns what to render
 */
function elementSpec(e: IntroElement): PictureSpec {
  // A twist without a station of its own (the moving truck) is shown by the counters it slides along.
  if (e.kind === 'twist') return { kind: 'station', station: e.id === 'movingTruck' ? 'counter' : e.id === 'ordered' ? 'plateRack' : 'hatch', on: null };
  if (e.kind === 'station') return { kind: 'station', station: e.id as StationKind, on: null };
  if (e.kind === 'recipe') return { kind: 'load', load: plated(getRecipe(e.id).items) };
  return { kind: 'load', load: food(e.id) };
}

/**
 * Every picture the cards need, so one renderer can draw them all in a single pass.
 * @param cards - the level's cards
 * @returns the picture specs
 */
function specsFor(cards: IntroCard[]): PictureSpec[] {
  return cards.flatMap((card): PictureSpec[] => {
    if (card.type === 'menu') return card.recipes.map((id) => ({ kind: 'load', load: plated(getRecipe(id).items) }));
    const steps = card.steps.map(frameFor).flatMap((f): PictureSpec[] => {
      const states = [f.before, f.after];
      return [
        { kind: 'station', station: f.station, on: null },
        ...states.map((s): PictureSpec => ({ kind: 'station', station: f.station, on: s.on })),
        ...states.flatMap((s): PictureSpec[] => (s.hand ? [{ kind: 'load', load: s.hand }] : [])),
      ];
    });
    return [...card.elements.map(elementSpec), ...steps];
  });
}

/**
 * The menu card: each new dish plated as it will look, over the same icon row its order ticket
 * shows, on a paper slip headed for the bell at the hatch.
 * @param props.recipes - new recipe ids
 * @param props.picture - image lookup
 */
function MenuCard({ recipes, picture }: { recipes: string[]; picture: Picture }) {
  const one = recipes.length === 1;
  return (
    <div className={`grid w-full gap-3 ${one ? 'grid-cols-1' : 'grid-cols-2'}`}>
      {recipes.map((id) => {
        const recipe = getRecipe(id);
        return (
          <div key={id} data-slip className={`flex flex-col items-center overflow-hidden rounded-2xl bg-white shadow-[0_12px_20px_-12px_rgb(17_26_51/0.7)] ${one ? 'mx-auto w-4/5 max-w-[40dvh]' : ''}`}>
            <span className="h-3 w-full bg-coral" aria-hidden />
            <div role="img" aria-label={recipe.name} className="flex w-full flex-col items-center">
              <Shot src={picture({ kind: 'load', load: plated(recipe.items) })} className={`aspect-square w-full ${one ? '' : 'max-h-[18dvh]'}`} />
              <div className="flex w-full justify-center gap-1 border-t-2 border-dashed border-stucco-shade py-2" aria-hidden>
                {recipe.items.map((ingredient, j) => (
                  <IngredientIcon key={j} id={ingredient} className={recipe.items.length > 3 ? 'size-7' : 'size-9'} />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Card header: the new things this card is about, as their real models. The menu card shows the
 * order slip and the bell instead. No words.
 * @param props.card - the card
 * @param props.picture - image lookup
 */
function CardHeader({ card, picture }: { card: IntroCard; picture: Picture }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden>
      <span className="tag grid h-9 w-14 place-items-center pr-2 [--face:var(--color-coral)] [--label:var(--color-navy-deep)]">
        <Icon name="sparkle" className="size-6" />
      </span>
      {card.type === 'menu' ? (
        <>
          <Icon name="receipt" className="size-11 [@media(max-height:720px)]:size-8 text-navy" />
          <Icon name="bell" className="size-11 [@media(max-height:720px)]:size-8 text-sea" />
        </>
      ) : (
        card.elements.map((e) => <Shot key={`${e.kind}-${e.id}`} src={picture(elementSpec(e))} className="size-14 [@media(max-height:720px)]:size-10 shrink" />)
      )}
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
  closeIcon: IconName;
}

/**
 * Level intro tutorial: one card per new dish group or lesson, shown with the kitchen's own 3D
 * models and almost no text. The arrow moves to the next card, the big button closes.
 * Pausing the game while it is open is the caller's job (it owns the host).
 * @param props - see IntroModalProps
 */
export function IntroModal({ cards, onClose, closeLabel, closeIcon }: IntroModalProps) {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  const specs = useMemo(() => specsFor(cards), [cards]);
  const { picture, renderer } = usePictures(specs);
  const actions = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const card = cards[index];
  const last = index >= cards.length - 1;
  // The big button's word follows its job: start the level, or close a rewatch.
  const closeWord = closeIcon === 'play' ? 'Start' : 'Done';
  const frames = useMemo(() => (card?.type === 'lesson' ? card.steps.map(frameFor) : []), [card]);

  // Keep keyboard and screen-reader focus on the main action as cards change.
  useEffect(() => {
    actions.current?.querySelector<HTMLButtonElement>('[data-primary]')?.focus({ preventScroll: true });
  }, [index]);

  useMotion(
    body,
    (gsap) => {
      gsap.from(body.current, { x: 48, opacity: 0, duration: 0.4, ease: 'expo.out' });
      gsap.from('[data-slip]', { y: -30, rotation: -6, opacity: 0, duration: 0.5, ease: 'back.out(1.8)', stagger: 0.12, delay: 0.1 });
    },
    [index],
  );

  if (!card) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to play"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[rgb(17_26_51/0.82)]"
      style={{
        paddingTop: 'max(12px, env(safe-area-inset-top))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))',
      }}
    >
      {renderer}
      {/* The card never grows taller than the window: the lesson scrolls inside it and the buttons stay in view. */}
      <div className="flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-[14px] rounded-tr-[64px] bg-stucco text-navy">
        <div className="awning shrink-0" aria-hidden />
        <div className="flex min-h-0 flex-1 flex-col items-center gap-3 px-4 pb-4 pt-3 [@media(max-height:720px)]:gap-2 [@media(max-height:720px)]:pb-3 [@media(max-height:720px)]:pt-2">
          <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3 overflow-y-auto overflow-x-hidden">
          <div key={index} ref={body} className="flex w-full flex-col items-center gap-3">
            <CardHeader card={card} picture={picture} />
            {card.type === 'menu' ? (
              <MenuCard recipes={card.recipes} picture={picture} />
            ) : (
              <LessonSteps frames={frames} picture={picture} reduced={reduced} />
            )}
          </div>

          {cards.length > 1 && (
            <div className="flex gap-2" aria-label={`${index + 1} / ${cards.length}`} role="img">
              {cards.map((_, i) => (
                // The current mark is longer as well as darker, so position never depends on colour.
                <span key={i} className={`h-2.5 rounded-full ${i === index ? 'w-7 bg-navy' : 'w-2.5 bg-navy/25'}`} />
              ))}
            </div>
          )}

          </div>

          <div ref={actions} className="flex w-full shrink-0 items-center justify-center gap-3">
            {last ? (
              <Button data-primary tone="primary" size="lg" icon={closeIcon} aria-label={closeLabel} onClick={onClose} block className="max-w-[15rem]">
                {closeWord}
              </Button>
            ) : (
              <>
                {/* Words, not two look-alike arrows: Skip jumps straight to the game, Next shows the next card. */}
                <Button tone="navy" aria-label={closeLabel} onClick={onClose}>
                  Skip
                </Button>
                <Button data-primary tone="primary" size="lg" icon="next" aria-label="Next" onClick={() => setIndex(index + 1)} block className="max-w-[13rem]">
                  Next
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
