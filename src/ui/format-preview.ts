import type { Encoded, Format, Options } from '../core/image';
import type { runImage } from './image-job';

export async function archive(blob: Blob) {
  const { zipSync } = await import('fflate');
  return new Blob(
    [
      new Uint8Array(
        zipSync({ 'converted.avif': new Uint8Array(await blob.arrayBuffer()) }, { level: 0 }),
      ),
    ],
    { type: 'application/zip' },
  );
}
export function attachFormats(
  get: <T extends HTMLElement = HTMLElement>(id: string) => T,
  encode: typeof runImage,
  size: (bytes: number) => string,
  select: (format: Format, encoded?: Encoded) => void,
) {
  const photo = get<HTMLImageElement>('photo');
  const fill = get<HTMLInputElement>('convert-fill');
  const colors = get('convert-palette').querySelectorAll('button');
  const compare = get<HTMLButtonElement>('compare-formats');
  const choices = get('format-options');
  const buttons = choices.querySelectorAll('button');
  const status = get('format-status');
  const cache = new Map<Format, Encoded>();
  let source: File | undefined;
  let settings: Options;
  let job: AbortController | undefined;

  for (const color of colors) {
    color.hidden = false;
    color.style.backgroundColor = color.dataset['fill']!;
    color.onclick = () => {
      fill.value = color.dataset['fill']!;
      fill.dispatchEvent(new Event('input', { bubbles: true }));
    };
  }
  function reset() {
    job?.abort();
    job = undefined;
    cache.clear();
    status.textContent = '';
    choices.hidden = true;
    compare.hidden = false;
    compare.textContent = 'Compare file sizes';
  }
  compare.onclick = async () => {
    if (job) return reset();
    if (!source) return;
    const file = source;
    const params = settings;
    job = new AbortController();
    const { signal } = job;
    compare.textContent = 'Cancel comparison';
    let retained = 0;
    let ready = 0;
    // Encode serially and cap retained results on memory-constrained devices.
    for (const button of buttons) {
      const format = button.dataset['output'] as Format;
      const label = button.querySelector('strong')!;
      status.textContent = 'Measuring ' + button.firstChild!.textContent + '…';
      button.disabled = true;
      try {
        const encoded = await encode(file, { ...params, format }, signal);
        if (signal.aborted) return;
        if (retained + encoded.blob.size <= 24_000_000) {
          cache.set(format, encoded);
          retained += encoded.blob.size;
        }
        label.textContent = size(encoded.blob.size);
        button.disabled = false;
        ready++;
      } catch {
        if (signal.aborted) return;
        label.textContent = 'Unavailable';
      }
    }
    job = undefined;
    const focused = document.activeElement === compare;
    compare.hidden = ready > 0;
    choices.hidden = !ready;
    status.textContent = ready
      ? 'Select a format to preview it. JPEG and WebP use ' + params.quality + '% quality.'
      : 'Sizes unavailable. Try converting one format.';
    if (ready && focused)
      choices.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
  };
  for (const button of buttons) {
    const format = button.dataset['output'] as Format;
    button.onclick = () => {
      if (choices.getAttribute('aria-busy') !== 'true') select(format, cache.get(format));
    };
  }
  return (file: File | undefined, options: Options, busy: boolean, result: boolean) => {
    if (
      file !== source ||
      options.quality !== settings?.quality ||
      options.conversionBackground !== settings?.conversionBackground ||
      (busy && job)
    )
      reset();
    source = file;
    settings = options;
    get('format-comparison').hidden = !file;
    compare.disabled = busy;
    choices.setAttribute('aria-busy', String(busy));
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(button.dataset['output'] === options.format));
    for (const color of colors)
      color.setAttribute('aria-pressed', String(color.dataset['fill'] === fill.value));
    get('fill-hex').textContent = fill.value.toUpperCase();
    photo.classList.toggle('preview-fill', !!file && !result && options.format === 'image/jpeg');
    if (file) {
      photo.style.setProperty('--matte', fill.value);
      photo.style.setProperty('--photo-ratio', String(photo.naturalWidth / photo.naturalHeight));
    }
  };
}
