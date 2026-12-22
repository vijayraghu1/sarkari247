import { followingLines, wrapParagraph, type Alignment } from '../core/pdf-paragraph';
import type { ObjectChange, PageObject } from '../core/pdf-objects';
import { textFont } from './pdf-font';

export function paragraphControls(signal: AbortSignal) {
  const field = (id: string) => document.getElementById('object-' + id) as HTMLInputElement;
  const on = field('flow'),
    join = field('join'),
    width = field('width'),
    leading = field('leading'),
    align = field('alignment');
  const text = field('text'),
    inline = document.getElementById('object-inline') as HTMLTextAreaElement;
  const status = field('lines'),
    ctx = document.createElement('canvas').getContext('2d')!;
  let pageObjects: PageObject[] = [],
    siblings: PageObject[] = [],
    active: PageObject | undefined,
    pageWidth = 1,
    pageHeight = 1,
    beforeJoin = '',
    maxWidth = 0;
  function setWidth(x: number) {
    maxWidth = Math.floor(pageWidth * (1 - x));
    width.max = String(maxWidth);
    const block = active
      ? Math.max(active.w, ...(join.checked ? siblings.map((o) => o.w) : [])) * pageWidth
      : 0;
    width.value = String(
      Math.max(
        1,
        Math.min(
          maxWidth,
          active ? Math.max(72, Math.ceil(block) + 3) : Math.round(pageWidth * 0.8),
        ),
      ),
    );
  }
  function reset(
    obj: PageObject | undefined,
    adding: boolean,
    items: PageObject[],
    w: number,
    h: number,
  ) {
    active = obj;
    pageObjects = items;
    field('overlap').checked = false;
    field('overlap-label').hidden = true;
    pageWidth = w;
    pageHeight = h;
    siblings = obj ? followingLines(obj, items, w, h) : [];
    join.checked = false;
    field('join-label').hidden = !siblings.length;
    field('join-count').textContent =
      'Include ' + siblings.length + ' following ' + (siblings.length === 1 ? 'line' : 'lines');
    on.checked = adding;
    on.disabled = !adding && !obj?.baseline;
    field('flow-options').hidden = !adding;
    inline.wrap = adding ? 'soft' : 'off';
    inline.style.textAlign = '';
    align.value = 'auto';
    leading.value = '1.5';
    beforeJoin = '';
    status.textContent = '';
    setWidth(obj?.baseline?.x ?? 0.1);
  }
  function layout(value: string, size: number, font: string) {
    if (!width.value || !width.validity.valid)
      throw new Error('Choose a width from 1 to ' + maxWidth + ' pt.');
    if (!Number.isFinite(size) || size < 1 || size > 500)
      throw new Error('Choose a size from 1 to 500 pt.');
    const family = font === 'original' ? active?.originalFont?.replace(/^S247-/, '') : font;
    ctx.font = textFont(family, 128);
    return wrapParagraph(
      value,
      width.valueAsNumber,
      (s) => (ctx.measureText(s).width * size) / 128,
      align.value as Alignment,
    );
  }
  function preview() {
    if (!on.checked) return;
    const value = text.value;
    try {
      const { lines } = layout(value, field('size').valueAsNumber, field('font').value);
      status.textContent =
        lines.length +
        ' ' +
        (lines.length === 1 ? 'line' : 'lines') +
        ' · ' +
        maxWidth +
        ' pt available';
      inline.style.width = (width.valueAsNumber / pageWidth) * 100 + '%';
      inline.style.height = Math.min(10, lines.length + 0.25) * Number(leading.value) + 'em';
      inline.style.lineHeight = leading.value;
      inline.style.textAlign = align.value === 'auto' ? 'start' : align.value;
    } catch (err) {
      status.textContent = (err as Error).message;
    }
  }
  function highlight() {
    const included = new Set(join.checked ? siblings.map((o) => String(o.index)) : []);
    for (const button of document.querySelectorAll<HTMLButtonElement>('#object-hits .hit'))
      button.classList.toggle('joining', included.has(button.value));
  }
  function toggleJoin() {
    if (join.checked) {
      beforeJoin = text.value;
      text.value = [text.value, ...siblings.map((o) => o.text)].map((s) => s.trim()).join(' ');
    } else text.value = beforeJoin;
    inline.value = text.value;
    setWidth(active?.baseline?.x ?? 0.1);
    highlight();
  }
  join.addEventListener('input', toggleJoin, { signal });
  on.addEventListener(
    'input',
    () => {
      field('flow-options').hidden = !on.checked;
      inline.wrap = on.checked ? 'soft' : 'off';
      if (!on.checked) {
        if (join.checked) {
          join.checked = false;
          toggleJoin();
        }
        inline.style.textAlign = '';
      }
    },
    { signal },
  );
  function apply(edit: ObjectChange) {
    if (!on.checked || !edit.text.trim()) return;
    const { lines, offsets } = layout(edit.text, edit.size, edit.font);
    const start = active?.baseline ?? edit.origin ?? { x: 0.1, y: 0.15 };
    const gap = Number(leading.value);
    if (edit.angle !== 0 || edit.scale !== 1)
      throw new Error('Apply scale or rotation separately before reflowing text.');
    if (
      (start.x + edit.dx) * pageWidth + width.valueAsNumber > pageWidth + 0.1 ||
      start.x + edit.dx < 0 ||
      (start.y + edit.dy) * pageHeight < edit.size * 0.7 ||
      (start.y + edit.dy) * pageHeight + ((lines.length - 1) * gap + 0.24) * edit.size >
        pageHeight + 0.1
    )
      throw new Error(
        'This paragraph extends past the page. Widen it, reduce the font size or use Reflow, tables & forms for multiple pages.',
      );
    if (edit.text.length > 4000) throw new Error('Use up to 4,000 characters per paragraph.');
    const skip = new Set([active, ...(join.checked ? siblings : [])]);
    const x = (start.x + edit.dx) * pageWidth,
      y = (start.y + edit.dy) * pageHeight;
    const intersects = pageObjects.some(
      (o) =>
        o.kind === 'text' &&
        !skip.has(o) &&
        lines.some((line, i) => {
          if (!line) return false;
          const left = x + offsets[i]!,
            top = y + i * gap * edit.size;
          const right = left + (ctx.measureText(line).width * edit.size) / 128;
          return (
            o.x * pageWidth < right - 1 &&
            (o.x + o.w) * pageWidth > left + 1 &&
            o.y * pageHeight < top + edit.size * 0.18 &&
            (o.y + o.h) * pageHeight > top - edit.size * 0.78
          );
        }),
    );
    if (intersects && !field('overlap').checked) {
      field('overlap-label').hidden = false;
      throw new Error(
        'This paragraph overlaps other text. Move or shorten it, or allow the overlap.',
      );
    }
    edit.text = lines.join('\n');
    edit.flow = { offsets, leading: gap, join: join.checked ? siblings.map((o) => o.index) : [] };
  }
  return { reset, preview, apply, setWidth };
}
