import { unzipSync } from 'fflate';

export type Parts = Record<string, Uint8Array>;
export function unpackDocx(data: Uint8Array): Parts {
  let count = 0,
    total = 0;
  const seen = new Set<string>();
  const files = unzipSync(data, {
    filter: ({ name, size, originalSize }) => {
      if (++count > 1500 || /vbaProject\.bin$/i.test(name))
        throw new Error('Use a smaller, macro-free DOCX document.');
      if (
        !/^(?:word\/(?:document\.xml|_rels\/document\.xml\.rels|media\/[^/]+\.(?:png|jpe?g))|\[Content_Types\]\.xml)$/i.test(
          name,
        )
      )
        return false;
      const bytes = Math.max(size, originalSize);
      if (
        seen.has(name) ||
        (total += bytes) > 24000000 ||
        ((name.endsWith('.xml') || name.endsWith('.rels')) && bytes > 3000000)
      )
        throw new Error('Use a smaller DOCX file with fewer images or paragraphs.');
      seen.add(name);
      return true;
    },
  });
  const types = files['[Content_Types].xml'];
  if (
    !types ||
    !files['word/document.xml'] ||
    !new TextDecoder().decode(types).includes('wordprocessingml.document.main+xml')
  )
    throw new Error('Choose a standard DOCX saved from a word processor.');
  return files;
}
