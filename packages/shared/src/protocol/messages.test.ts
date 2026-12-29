import { describe, expect, it } from 'vitest';
import { ClientMessages, IntentSchema, LevelEndEventSchema, TicketViewSchema, RoomCodeSchema, intentToCommand } from './messages.js';

describe('protocol', () => {
  it('accepts room codes case-insensitively and rejects confusable letters', () => {
    expect(RoomCodeSchema.parse('abcd')).toBe('ABCD');
    expect(RoomCodeSchema.safeParse('ABCO').success).toBe(false);
    expect(RoomCodeSchema.safeParse('ABI1').success).toBe(false);
    expect(RoomCodeSchema.safeParse('ABCDE').success).toBe(false);
  });

  it('accepts intents only, with no chef index, position or score', () => {
    expect(IntentSchema.parse({ type: 'tapStation', stationId: 'grill-0' })).toEqual({ type: 'tapStation', stationId: 'grill-0' });
    // Extra keys like a chef index are stripped, so a client can never pick another chef.
    expect(IntentSchema.parse({ type: 'clearQueue', chef: 3 })).toEqual({ type: 'clearQueue' });
    expect(IntentSchema.safeParse({ type: 'teleport', to: { x: 1, y: 1 } }).success).toBe(false);
    expect(IntentSchema.safeParse({ type: 'tapFloor', to: { x: 1e9, y: 0 } }).success).toBe(false);
    expect(IntentSchema.safeParse({ type: 'tapFloor', to: { x: Number.NaN, y: 0 } }).success).toBe(false);
  });

  it('validates pause and intro messages strictly', () => {
    expect(ClientMessages['game:pause'].safeParse({ paused: true }).success).toBe(true);
    expect(ClientMessages['game:pause'].safeParse({ paused: false }).success).toBe(true);
    expect(ClientMessages['game:pause'].safeParse({}).success).toBe(false);
    expect(ClientMessages['game:pause'].safeParse({ paused: 'yes' }).success).toBe(false);
    expect(ClientMessages['game:afk'].safeParse({ afk: true }).success).toBe(true);
    expect(ClientMessages['game:afk'].safeParse({ afk: 1 }).success).toBe(false);
    expect(ClientMessages['game:afk'].safeParse({}).success).toBe(false);
    expect(ClientMessages['game:introDone'].safeParse({}).success).toBe(true);
    expect(ClientMessages['game:introDone'].safeParse(null).success).toBe(false);
  });

  it('validates lobby messages', () => {
    expect(ClientMessages['room:join'].safeParse({ code: 'WXYZ', color: 'red', token: 'abcdefgh12' }).success).toBe(true);
    expect(ClientMessages['room:join'].safeParse({ code: 'WXYZ', color: 'pink', token: 'abcdefgh12' }).success).toBe(false);
    expect(ClientMessages['room:create'].safeParse({ color: 'blue', token: 'x' }).success).toBe(false);
  });

  it('accepts skin and hat as optional cosmetic fields and rejects unknown ones', () => {
    // Older clients omit both and still validate.
    expect(ClientMessages['room:create'].safeParse({ color: 'red', token: 'abcdefgh12' }).success).toBe(true);
    expect(ClientMessages['room:create'].safeParse({ color: 'red', token: 'abcdefgh12', skin: 'viking', hat: 'red' }).success).toBe(true);
    expect(ClientMessages['room:join'].safeParse({ code: 'WXYZ', color: 'red', token: 'abcdefgh12', skin: 'pirate' }).success).toBe(true);
    expect(ClientMessages['room:skin'].safeParse({ skin: 'robot' }).success).toBe(true);
    expect(ClientMessages['room:skin'].safeParse({ skin: 'robot', hat: 'purple' }).success).toBe(true);
    expect(ClientMessages['room:skin'].safeParse({ skin: 'shihtzu', hat: 'red' }).success).toBe(true);
    expect(ClientMessages['room:skin'].safeParse({ skin: 'wizard' }).success).toBe(false);
    expect(ClientMessages['room:skin'].safeParse({ skin: 'robot', hat: '#ff0000' }).success).toBe(false);
    expect(ClientMessages['room:skin'].safeParse({}).success).toBe(false);
  });

  it('fills in the chef from the server-side seat', () => {
    expect(intentToCommand({ type: 'dash', to: { x: 2, y: 3 } }, 1)).toEqual({ type: 'dash', chef: 1, to: { x: 2, y: 3 } });
  });

  it('validates map messages: drive and suggest', () => {
    const drive = ClientMessages['room:drive'];
    expect(drive.safeParse({ at: 2.5, levelId: null }).success).toBe(true);
    expect(drive.safeParse({ at: 0, levelId: '1' }).success).toBe(true);
    // Hostile or malformed positions and ids are refused; so is a missing field.
    expect(drive.safeParse({ at: -1, levelId: null }).success).toBe(false);
    expect(drive.safeParse({ at: 1e9, levelId: null }).success).toBe(false);
    expect(drive.safeParse({ at: Number.NaN, levelId: null }).success).toBe(false);
    expect(drive.safeParse({ at: Number.POSITIVE_INFINITY, levelId: null }).success).toBe(false);
    expect(drive.safeParse({ at: 1 }).success).toBe(false);
    expect(drive.safeParse({ at: 1, levelId: '' }).success).toBe(false);
    expect(drive.safeParse({ at: 1, levelId: 'x'.repeat(17) }).success).toBe(false);
    const suggest = ClientMessages['room:suggest'];
    expect(suggest.safeParse({ levelId: '2' }).success).toBe(true);
    expect(suggest.safeParse({ levelId: null }).success).toBe(true);
    expect(suggest.safeParse({}).success).toBe(false);
    // A client cannot name a seat: extra keys are stripped.
    expect(suggest.parse({ levelId: '2', seat: 0 })).toEqual({ levelId: '2' });
  });

  it('tickets validate with or without the optional customer field', () => {
    const base = { id: 1, recipeId: 'burger', patienceTicks: 100, remainingTicks: 50 };
    expect(TicketViewSchema.safeParse(base).success).toBe(true);
    expect(TicketViewSchema.safeParse({ ...base, customer: { personaId: 'mrBen', kind: 'regular' } }).success).toBe(true);
    expect(TicketViewSchema.safeParse({ ...base, customer: { personaId: 'x', kind: 'boss' } }).success).toBe(false);
  });
});

describe("award results", () => {
  it("accepts a levelEnd with or without awards", () => {
    expect(LevelEndEventSchema.safeParse({ type: "levelEnd", score: 10, stars: 1 }).success).toBe(true);
    expect(LevelEndEventSchema.safeParse({ type: "levelEnd", score: 10, stars: 1, awards: [{ id: "bestPass", seat: 1 }] }).success).toBe(true);
    expect(LevelEndEventSchema.safeParse({ type: "levelEnd", score: 10, stars: 1, awards: [{ id: "x", seat: 9 }] }).success).toBe(false);
  });
});
