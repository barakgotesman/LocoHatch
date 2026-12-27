import { describe, expect, it } from 'vitest';
import { chefsFromLooks } from './postcardChefs';

describe('chefsFromLooks', () => {
  it('keeps the skin, hat and seat colour of every chef in the run', () => {
    const chefs = chefsFromLooks(
      [
        { color: 'red', skin: 'pirate', hat: 'black' },
        { color: 'blue', skin: 'robot', hat: 'yellow' },
      ],
      2,
    );
    expect(chefs).toHaveLength(2);
    expect(chefs[0]).toMatchObject({ skin: 'pirate', hat: 'black' });
    expect(chefs[1]).toMatchObject({ skin: 'robot', hat: 'yellow' });
    expect(chefs[0]!.jacket).not.toBe(chefs[1]!.jacket);
  });
  it('falls back to default chefs when the server sent no looks', () => {
    const chefs = chefsFromLooks(undefined, 3);
    expect(chefs).toHaveLength(3);
    expect(chefs.every((c) => c.skin === 'classic')).toBe(true);
  });
  it('shows at least one and at most four chefs', () => {
    expect(chefsFromLooks(undefined, 0)).toHaveLength(1);
    expect(chefsFromLooks(undefined, 9)).toHaveLength(4);
  });
});
