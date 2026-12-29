/**
 * Terms of Use and Privacy Policy, as structured data so they can be edited or translated without
 * touching any component. DRAFTS written from what the app actually does (see apps/api and
 * apps/web/src/storage); they have not been reviewed by the owner or a lawyer.
 */

/** One headed block of a legal page. */
export interface LegalSection {
  heading: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
}

/** A whole legal page. */
export interface LegalDoc {
  id: 'terms' | 'privacy';
  title: string;
  /** Bump when the text changes in a way players should know about. */
  version: string;
  /** ISO date of the last edit. */
  updated: string;
  sections: readonly LegalSection[];
}

/** Placeholder the owner must replace before publishing. Deliberately not a real address. */
export const CONTACT_PLACEHOLDER = 'TODO(owner): contact email';

const CONTACT: LegalSection = {
  heading: 'Contact',
  paragraphs: [`Questions about this page: ${CONTACT_PLACEHOLDER}`],
};

export const TERMS: LegalDoc = {
  id: 'terms',
  title: 'Terms of Use',
  version: '0.2 draft',
  updated: '2026-12-29',
  sections: [
    {
      heading: 'The game',
      paragraphs: [
        'Loco Hatch is a small cooking game made as a personal, non-commercial project. It is free to play. You never need an account; signing in with Google is optional and only syncs your progress. There are no purchases and no ads.',
        'By playing you agree to these terms. If you do not agree, please do not play.',
      ],
    },
    {
      heading: 'As is',
      paragraphs: [
        'The game is provided as it is, with no promise that it will always work, be free of bugs or stay online. Progress is saved on your own device, and on your Google sign-in if you choose to use it. It can still be lost, for example if you clear your browser data without signing in.',
        'To the extent the law allows, the maker is not liable for any loss or damage that comes from playing.',
      ],
    },
    {
      heading: 'Playing together',
      paragraphs: ['Co-op rooms are for friendly play. Please:'],
      bullets: [
        'Be kind to the people you cook with.',
        'Do not try to break, overload or cheat the game server, or to get into rooms that are not yours.',
        'Do not use the game to harass anyone.',
      ],
    },
    {
      heading: 'Ownership',
      paragraphs: [
        'The game, its art, music and sound effects belong to their maker. You may play it and share the link. Please do not copy it and pass it off as your own.',
        'The open-source libraries it is built on keep their own licences (see Settings, credits).',
      ],
    },
    {
      heading: 'Changes',
      paragraphs: ['These terms may change, and the game may change or stop at any time. The date and version at the top show the latest edit.'],
    },
    CONTACT,
  ],
};

export const PRIVACY: LegalDoc = {
  id: 'privacy',
  title: 'Privacy Policy',
  version: '0.2 draft',
  updated: '2026-12-29',
  sections: [
    {
      heading: 'In short',
      bullets: [
        'No account needed, no ads, no purchases.',
        'No analytics and no tracking.',
        'Solo play sends nothing anywhere, unless you choose to sign in with Google.',
        'Signing in is optional and only syncs your level stars, best scores and chef look.',
        'Your settings always stay on your device.',
      ],
    },
    {
      heading: 'Saved on your device',
      paragraphs: ['The game keeps these in your browser local storage. They never leave your device in solo play, except the stars, best scores and chef look if you sign in with Google (see below):'],
      bullets: [
        'Stars and best scores for each level.',
        'Your settings (sound, volumes, vibration, reduced motion, graphics quality).',
        'Which tutorials you have seen.',
        'Your chosen chef look.',
        'A random anonymous player token (see Co-op below).',
      ],
    },
    {
      heading: 'Signing in with Google (optional)',
      paragraphs: [
        'In Settings you can sign in with your Google account to keep your progress on more than one device. It is entirely optional; the game works the same without it.',
        'When you sign in, Google tells the game your name, email address and profile picture. The game shows your name and picture in Settings and uses an account ID to save your data. Firebase Authentication keeps your sign-in record (account ID, email and name) as part of signing in; the game's own saved data contains none of them. The game never sees your Google password.',
        'What is saved to the cloud, in Google Firebase (Authentication and Firestore, hosted in the European Union): your account ID, your stars and best score for each level, your chosen chef skin and hat colour, and the time of the last update. Settings, volumes and tutorial flags are not saved to the cloud.',
        'Only you can read or change your saved data: the database rules allow access only to the signed-in owner of each record. Firebase is run by Google and may keep standard technical logs under its own policies.',
        'Signing out stops syncing and keeps your progress on the device. To delete your cloud copy, contact the address below and include the Google account you signed in with.',
      ],
    },
    {
      heading: 'Deleting it',
      paragraphs: ['Settings has a Reset progress button that clears stars, scores and tutorial flags on this device. Clearing your browser site data removes everything on this device, including the player token. Resetting does not remove a cloud copy; see Signing in with Google above.'],
    },
    {
      heading: 'Co-op',
      paragraphs: ['Playing together connects your device to the game server. Only then is anything sent, and only this:'],
      bullets: [
        'The anonymous player token, so you can rejoin if your connection drops.',
        'The room code you create or join.',
        'Your chosen chef colour, skin and hat.',
        'Your game taps (walk here, use this station), and quick reactions you send.',
      ],
    },
    {
      heading: 'On the server',
      paragraphs: [
        'Rooms live in the server memory only. When a game ends, everyone leaves or the server restarts, they are gone. The co-op server has no database and collects no name, email or chat.',
        'Like any web server, the host sees your network (IP) address when you connect. The game server also keeps it in memory for a short while to stop abuse, such as opening too many connections. It is not written to a database.',
      ],
    },
    {
      heading: 'Hosting and fonts',
      paragraphs: [
        'The site is delivered by Vercel and the co-op server runs on Railway. Both may keep standard technical logs (such as IP address and time) under their own policies. If you sign in, Google Firebase processes your sign-in and stores your synced data (see above).',
        'The page loads its typeface from Google Fonts, so Google sees your IP address and browser details when it does.',
      ],
    },
    {
      heading: 'Sharing',
      paragraphs: ['Nothing is sold, and nothing is shared with advertisers or data brokers. There are none in this game. Your synced data is used only to restore your progress.'],
    },
    {
      heading: 'Changes',
      paragraphs: ['If this page changes, the date and version above will change too.'],
    },
    CONTACT,
  ],
};

/** Both documents by id. */
export const LEGAL_DOCS: Readonly<Record<LegalDoc['id'], LegalDoc>> = { terms: TERMS, privacy: PRIVACY };
