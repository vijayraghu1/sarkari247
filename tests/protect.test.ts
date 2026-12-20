import { expect, it } from 'vitest';
import { passwordProblem } from '../src/core/pdf-password';
import { protectPdf } from '../src/core/pdf-protect';
import { openForm } from '../src/core/pdf-edit';
import { PDFDocument } from 'pdf-lib';
it('checks passphrase length in characters and encoded bytes without trimming or truncating', () => {
  expect(passwordProblem('')).toBeTruthy();
  expect(passwordProblem('1234567')).toBeTruthy();
  expect(passwordProblem(' a passphrase ')).toBeTruthy();
  expect(passwordProblem('test one two three')).toBe('');
  expect(passwordProblem('a'.repeat(127))).toBe('');
  expect(passwordProblem('a'.repeat(128))).toBeTruthy();
  expect(passwordProblem('क'.repeat(43))).toBeTruthy();
});
it('protects a copy and refuses already encrypted input', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const file = new Blob([new Uint8Array(await doc.save())]);
  const protectedFile = await protectPdf(file, 'Sample.only-2026');
  expect(protectedFile.type).toBe('application/pdf');
  await expect(openForm(protectedFile)).rejects.toThrow(/Password-protected/);
  expect((await PDFDocument.load(await file.arrayBuffer())).isEncrypted).toBe(false);
  await expect(protectPdf(protectedFile, 'Another.test-2026')).rejects.toThrow();
});
