/**
 * Credits shown in the Settings footer. Plain data, so a name or a link is a one-line edit.
 * Only claims that can be checked in this repository belong here.
 */

/** The game's name, as printed in the footer. */
export const GAME_NAME = 'Loco Hatch';

/** Who made it. A name only: no email or other personal details. */
export const MADE_BY = 'Barak Gotesman';

/**
 * What is true about the sound. Every music track and sound effect is synthesized by the scripts in
 * tools/audio (see its README), so none of it is sampled or licensed from anyone.
 */
export const AUDIO_CREDIT = 'Music and sound effects are original, made for the game.';

/** An open-source library the game is built on. */
export interface Library {
  name: string;
  /** Licence as declared in the package's own package.json. */
  licence: string;
  url: string;
}

/** The main libraries, with the licence each declares in node_modules. */
export const LIBRARIES: readonly Library[] = [
  { name: 'three.js', licence: 'MIT', url: 'https://threejs.org' },
  { name: 'React Three Fiber', licence: 'MIT', url: 'https://r3f.docs.pmnd.rs' },
  // GSAP is free for use in a game like this under its own "no charge" licence, which is not MIT.
  { name: 'GSAP', licence: 'GreenSock Standard "no charge" licence', url: 'https://gsap.com/standard-license' },
  { name: 'Socket.IO', licence: 'MIT', url: 'https://socket.io' },
  { name: 'Zustand', licence: 'MIT', url: 'https://zustand-demo.pmnd.rs' },
  { name: 'Zod', licence: 'MIT', url: 'https://zod.dev' },
];

/** The display typeface, loaded from Google Fonts. */
export const FONT_CREDIT = { name: 'Big Shoulders Display', licence: 'SIL Open Font License', url: 'https://fonts.google.com/specimen/Big+Shoulders+Display' } as const;
