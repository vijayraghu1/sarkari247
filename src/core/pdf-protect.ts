import { PDF } from '@libpdf/core';
import { passwordProblem } from './pdf-password';

export async function protectPdf(source: Blob, password: string) {
  if (passwordProblem(password) || !source.size || source.size > 30000000)
    throw new Error('Invalid protection input.');
  const pdf = await PDF.load(new Uint8Array(await source.arrayBuffer()));
  if (pdf.isEncrypted) throw new Error('Choose a PDF without a password.');
  // A single open password gives the recipient full access. Always rewrite the document.
  pdf.setProtection({
    userPassword: password,
    ownerPassword: password,
    algorithm: 'AES-256',
    encryptMetadata: true,
  });
  const bytes = await pdf.save({ incremental: false });
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
