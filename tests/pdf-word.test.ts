import { it, expect } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { wordDocument } from '../src/core/pdf-word';

async function content(lines: boolean) {
  const file = wordDocument(
    [
      'भारत सरकार\nThis paragraph wraps over a couple of\nlines on paper.\n\n<abc> & 😀\u0000',
      'Final',
    ],
    lines,
    true,
  );
  expect(file.type).toMatch(/wordprocessingml.document$/);
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()));
  expect(strFromU8(parts['_rels/.rels']!)).toContain('Target="word/document.xml"');
  expect(strFromU8(parts['[Content_Types].xml']!)).toContain(file.type + '.main+xml');
  return strFromU8(parts['word/document.xml']!);
}
it('reflows wrapped lines, escapes XML, preserves Devanagari and page breaks', async () => {
  const xml = await content(false);
  expect(xml).toContain('भारत सरकार');
  expect(xml).toContain('couple of lines on paper.');
  expect(xml).toContain('&lt;abc&gt; &amp; 😀');
  expect(xml).not.toContain('\u0000');
  expect(xml.match(/<w:pageBreakBefore\/>/g)).toHaveLength(1);
  expect(xml.match(/<w:p>/g)).toHaveLength(4);
  expect((await content(true)).match(/<w:p>/g)).toHaveLength(5);
});
it('rejects empty and oversized Word exports', () => {
  expect(() => wordDocument([' ', ''], true, true)).toThrow(/scan language/);
  expect(() => wordDocument(['a'.repeat(3000001)], true, true)).toThrow(/fewer pages/);
});
