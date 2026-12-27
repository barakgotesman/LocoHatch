import { useMemo } from 'react';
import { getIngredient } from '@loco/shared';
import { SHOWCASE_INGREDIENTS, STATION_NOTES } from '../../content/guide';
import { food } from '../tutorial/frames';
import type { PictureSpec } from '../tutorial/frames';
import { Shot } from '../tutorial/LessonSteps';
import { usePictures } from '../tutorial/pictures';

/**
 * Every station and ingredient as the kitchen's own 3D model. The models are not drawn live: the
 * tutorial's picture maker photographs them all in one pass on a single hidden canvas, caches
 * the images and removes the canvas, so the page holds no WebGL context afterwards. This file is
 * loaded lazily, so three.js stays out of the first paint of the guide.
 */
export default function StationShowcase() {
  const specs = useMemo<PictureSpec[]>(
    () => [
      // A crate is shown with some stock in it, so it reads as a source of food.
      ...STATION_NOTES.map((n): PictureSpec => ({ kind: 'station', station: n.station, on: n.station === 'crate' ? food('tomato') : null })),
      ...SHOWCASE_INGREDIENTS.map((id): PictureSpec => ({ kind: 'load', load: food(id, id === 'patty' || id === 'fries' ? 'cooked' : 'raw', id === 'lettuce' || id === 'tomato') })),
    ],
    [],
  );
  const { picture, renderer } = usePictures(specs);
  return (
    <div className="flex flex-col gap-4">
      {renderer}
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
        {STATION_NOTES.map((n, i) => (
          <li key={n.station} className="flex flex-col items-center rounded-2xl bg-white p-2 text-center shadow-[0_10px_16px_-12px_rgb(17_26_51/0.7)]">
            <Shot src={picture(specs[i] as PictureSpec)} className="aspect-square w-full max-w-36" />
            <span className="text-label font-black uppercase tracking-wide text-sea">{n.name}</span>
            <span className="text-[1.125rem] leading-tight">{n.does}</span>
          </li>
        ))}
      </ul>
      <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-6">
        {SHOWCASE_INGREDIENTS.map((id, i) => (
          <li key={id} className="flex flex-col items-center rounded-2xl bg-white p-2 text-center">
            <Shot src={picture(specs[STATION_NOTES.length + i] as PictureSpec)} className="aspect-square w-full max-w-20" />
            <span className="text-note font-black uppercase tracking-wide">{getIngredient(id).name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
