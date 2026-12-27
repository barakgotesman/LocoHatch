import { describe, expect, it } from 'vitest';
import { shareSupport } from './postcardShare';

const file = { name: 'x.png', type: 'image/png' } as File;

describe('share support detection', () => {
  it('offers sharing only when canShare accepts files', () => {
    expect(shareSupport({ share: async () => {}, canShare: () => true }, file, false).share).toBe(true);
    expect(shareSupport({ share: async () => {}, canShare: () => false }, file, false).share).toBe(false);
  });
  it('does not offer sharing without canShare (older browsers share links only)', () => {
    expect(shareSupport({ share: async () => {} }, file, false).share).toBe(false);
    expect(shareSupport({}, file, false).share).toBe(false);
  });
  it('treats a throwing canShare as unsupported', () => {
    expect(
      shareSupport(
        {
          share: async () => {},
          canShare: () => {
            throw new TypeError('no');
          },
        },
        file,
        false,
      ).share,
    ).toBe(false);
  });
  it('offers copy only with ClipboardItem and clipboard.write', () => {
    expect(shareSupport({ clipboard: { write: async () => {} } }, file, true).copy).toBe(true);
    expect(shareSupport({ clipboard: { write: async () => {} } }, file, false).copy).toBe(false);
    expect(shareSupport({}, file, true).copy).toBe(false);
  });
});
