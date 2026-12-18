import { describe, it, expect } from 'vitest';
import { fit, inspectImage, options, type Options } from '../src/core/image';
import { messages } from '../src/core/errors';
const settings: Options = { cap: 20000, quality: 92, format: 'image/jpeg' };
const blob = (bytes: number, type = 'image/jpeg') => new Blob([new Uint8Array(bytes)], { type });
describe('image safety and byte cap', () => {
  it('enforces numeric boundaries and known codecs', () => {
    for (const change of [
      { cap: 0 },
      { cap: 1.5 },
      { quality: 101 },
      { quality: NaN },
      { quality: 1 },
      { format: 'image/svg+xml' },
      { url: 'unused' },
    ]) {
      expect(() => options({ ...settings, ...change })).toThrow(messages.invalid);
    }
  });
  it('chooses a fitting actual blob at or below the ceiling', async () => {
    const out = await fit(settings, async (q) => blob(q * 400));
    expect(out.quality).toBe(50);
    expect(out.blob.size).toBe(20000);
    expect((await fit({ ...settings, quality: 30 }, async (q) => blob(q * 400))).quality).toBe(30);
  });
  it('does not offer a false success or quietly use PNG when an encoder is unavailable', async () => {
    await expect(fit(settings, async () => blob(20001))).rejects.toThrow(messages.target);
    await expect(fit(settings, async () => blob(300, 'image/png'))).rejects.toThrow(messages.codec);
  });
  it('rejects misleading file types, truncated frames and oversized dimensions', async () => {
    const bytes = new Uint8Array(64);
    const view = new DataView(bytes.buffer);
    [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 6000, 4000].forEach((n, i) =>
      view.setUint32(i * 4, n),
    );
    await expect(inspectImage(new Blob([bytes], { type: 'image/png' }), 'a.png')).rejects.toThrow(
      messages.pixels,
    );
    await expect(inspectImage(new Blob([bytes], { type: 'image/jpeg' }), 'a.png')).rejects.toThrow(
      messages.image,
    );
    await expect(inspectImage(blob(13), 'a.jpg')).rejects.toThrow(messages.image);
    await expect(inspectImage(blob(12000001), 'a.jpg')).rejects.toThrow(messages.pixels);
  });
  it('rejects animated containers before decoding', async () => {
    const bytes = new Uint8Array(69);
    const view = new DataView(bytes.buffer);
    [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 1, 1].forEach((n, i) => view.setUint32(i * 4, n));
    [0x6163544c, 0x49444154, 0x49454e44].forEach((n, i) => view.setUint32(37 + 12 * i, n));
    await expect(inspectImage(new Blob([bytes], { type: 'image/png' }), 'a.png')).rejects.toThrow(
      messages.image,
    );
  });
});
