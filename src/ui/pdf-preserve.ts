import type { ComposeResult } from '../core/pdf-compose';
import { paginate, type Layout } from '../core/pdf-flow';
import { flowBody, type Slot, type StoryJob, type StoryResult } from '../core/pdf-preserve';
import { textFont, needsScript, scriptLine } from './pdf-font';
import { runPdfTask } from './pdf-desk';

function story(job: StoryJob, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<StoryResult>((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-objects.worker.ts', import.meta.url), {
      type: 'module',
    });
    const stop = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      stop();
      reject(new Error('Could not process this layout. Try a shorter PDF.'));
    };
    const timer = setTimeout(cancel, 90000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = cancel;
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error)
        reject(
          new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Cannot fit the text with the original font.',
          ),
        );
      else resolve(data);
    };
    worker.postMessage(job);
  });
}
function family(slot: Slot) {
  const f = slot.family;
  return (
    (/Times|serif/i.test(f) ? 'Times' : /Courier|mono/i.test(f) ? 'Courier' : 'Helvetica') +
    (/Bold/i.test(f) ? '-Bold' : '') +
    (/Italic|Oblique/i.test(f) ? '-Italic' : '')
  );
}

export async function analyze(
  source: ComposeResult,
  signal: AbortSignal,
  from = 1,
  to = source.sizes.length,
) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    from > to ||
    to > source.sizes.length
  )
    throw new Error('Check the page range for Keep design.');
  const { slots } = await story({ story: source.file, range: { from, to } }, signal);
  if (!slots.length)
    throw new Error(
      'No compatible body lines found. Use standard Reflow or recognize a scan with OCR.',
    );
  const ctx = document.createElement('canvas').getContext('2d')!;
  const regions = new Map<string, Slot[]>();
  for (const line of slots) {
    const id = line.page + '-' + line.block;
    if (!regions.has(id)) regions.set(id, []);
    regions.get(id)!.push(line);
  }
  const textOf = (slots: Slot[]) =>
    slots
      .map((l, i) => {
        const prev = slots[i - 1];
        if (!prev) return l.text;
        const paragraph =
          prev.page === l.page &&
          (prev.y - l.y > l.size * 2.15 || Math.abs(prev.size - l.size) > 0.3);
        return (paragraph ? '\n' : ' ') + l.text;
      })
      .join('');
  const scopes = [slots, ...regions.values()];
  const pages = new Set(slots.map((l) => l.page)).size;
  return {
    text: textOf(slots),
    scopes: scopes.map((s, i) => ({
      text: textOf(s),
      page: s[0]!.page,
      label: i ? 'Page ' + (1 + s[0]!.page) + ' · ' + s[0]!.text.slice(0, 44) : 'All detected text',
    })),
    first: slots[0]!.page,
    description:
      slots.length +
      ' body lines on ' +
      pages +
      ' of ' +
      source.sizes.length +
      ' pages. Excluded regions remain unchanged.',
    template: slots.at(-1)!.page,
    async apply(value: string, reuse: boolean, region = 0) {
      const slots = scopes[region]!;
      if (value === textOf(slots)) return source;
      const { lines, copies, overflow } = flowBody(
        slots,
        value,
        (s, l) => {
          ctx.font = textFont(family(l), 128);
          return (ctx.measureText(s).width * l.size) / 128;
        },
        reuse && !region ? 300 - source.sizes.length : 0,
      );
      if (region && overflow.trim())
        throw new Error(
          'Text exceeds this block. Shorten it or use All detected text to continue across pages.',
        );
      if (reuse && overflow.trim())
        throw new Error('This document has reached the 300-page limit.');
      let bytes = 0,
        runs = 0;
      async function shape(t: string, f: string) {
        if (++runs % 8 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          signal.throwIfAborted();
        }
        const run = scriptLine(t, f);
        if ((bytes += run.mask.length) > 24000000)
          throw new Error('Use a smaller multilingual document.');
        return run;
      }
      for (const l of lines)
        if (
          l.replacement &&
          l.replacement !== l.text &&
          (needsScript(l.replacement) || l.family.startsWith('S247-'))
        )
          l.script = await shape(l.replacement, family(l));
      const { output } = await story(
        { story: source.file, slots: lines, repeat: { page: slots.at(-1)!.page, count: copies } },
        signal,
      );
      if (!output) throw new Error('Cannot write the original design.');
      if (!overflow.trim()) return runPdfTask({ composeFile: output }, signal);
      const last = slots.at(-1)!,
        s = source.sizes[last.page]!;
      const layout: Layout = {
        width: s.width,
        height: s.height,
        size: Math.max(7, last.size),
        align: 'auto',
        leading: 1.5,
        margin: Math.max(12, Math.min(last.x, s.width * 0.12, s.height * 0.12)),
      };
      const extra = paginate(overflow, layout, (t) => {
        ctx.font = textFont('Helvetica', 128);
        return ((ctx.measureText(t).width * layout.size) / 128) * 1.015;
      });
      for (const p of extra)
        for (const line of p.lines)
          if (needsScript(line.text)) line.script = await shape(line.text, 'Helvetica');
      return runPdfTask(
        {
          composeFile: output,
          section: { start: last.page + 1, remove: 0, overlay: false, layout, pages: extra },
        },
        signal,
      );
    },
  };
}
