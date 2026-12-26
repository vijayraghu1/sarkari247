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
it('keeps simple decimal rows as editable cells', async () => {
  const file = wordDocument(['West Hill 8.7 13.3\nSouth Gate 12.1 15.9'], true, true);
  const xml = strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['word/document.xml']!);
  expect(xml.match(/<w:tc>/g)).toHaveLength(6);
  expect(xml).toContain('<w:t>12.1</w:t>');
});
it('rejects empty and oversized Word exports', () => {
  expect(() => wordDocument([' ', ''], true, true)).toThrow(/scan language/);
  expect(() => wordDocument(['a'.repeat(3000001)], true, true)).toThrow(/fewer pages/);
});
