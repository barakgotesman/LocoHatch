import { describe, expect, it } from 'vitest';
import { ClientMessages, IntentSchema, RoomCodeSchema, intentToCommand } from './messages.js';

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

  it('validates lobby messages', () => {
    expect(ClientMessages['room:join'].safeParse({ code: 'WXYZ', color: 'red', token: 'abcdefgh12' }).success).toBe(true);
    expect(ClientMessages['room:join'].safeParse({ code: 'WXYZ', color: 'pink', token: 'abcdefgh12' }).success).toBe(false);
    expect(ClientMessages['room:create'].safeParse({ color: 'blue', token: 'x' }).success).toBe(false);
  });

  it('fills in the chef from the server-side seat', () => {
    expect(intentToCommand({ type: 'dash', to: { x: 2, y: 3 } }, 1)).toEqual({ type: 'dash', chef: 1, to: { x: 2, y: 3 } });
  });
});
