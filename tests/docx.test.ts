import { it, expect } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { unpackDocx } from '../src/core/docx';
import { wordDocument } from '../src/core/pdf-word';
it('reads a DOCX exported by PDF to Word', async () => {
  const bytes = new Uint8Array(
    await wordDocument(['भारत सरकार', 'Hello'], false, true).arrayBuffer(),
  );
  const doc = unpackDocx(bytes);
  expect(new TextDecoder().decode(doc['word/document.xml'])).toContain('भारत सरकार');
});
it('rejects incorrect archives and macro-enabled documents', () => {
  const parts = { 'word/document.xml': strToU8('sample') };
  expect(() => unpackDocx(zipSync(parts))).toThrow(/standard DOCX/);
  expect(() => unpackDocx(zipSync({ ...parts, 'word/vbaProject.bin': new Uint8Array(3) }))).toThrow(
    /macro-free/,
  );
  expect(() => unpackDocx(zipSync({ 'word/document.xml': new Uint8Array(3000001) }))).toThrow(
    /smaller/,
  );
});
