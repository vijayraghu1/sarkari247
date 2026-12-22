// Match the standard PDF families with locally available canvas and input fonts.
export function textFont(name: string | undefined, px: number) {
  const font = name ?? 'Helvetica';
  const family = font.startsWith('Times')
    ? '"Times New Roman",serif'
    : font.startsWith('Courier')
      ? '"Courier New",monospace'
      : 'Arial,sans-serif';
  return (
    (/Italic|Oblique/.test(font) ? 'italic ' : '') +
    (font.includes('Bold') ? 'bold ' : '') +
    px +
    'px/1.25 ' +
    family
  );
}
