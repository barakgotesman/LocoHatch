/**
 * Version of the shared content (levels, recipes, districts, environments) that a client and a
 * server must agree on to play together. Bump it whenever a change would make the two sides
 * disagree about a level (new or changed level data, recipes, machines). Presentation-only edits
 * (art, text, map props) do not need a bump.
 *
 * The phones send it in `room:create` / `room:join`; the server refuses a different number with
 * the `contentMismatch` error, which the app shows as a short "update needed" notice. A client
 * that sends nothing (an older build) is let in, so rolling this out never locks anyone out.
 */
export const CONTENT_VERSION = 1;
