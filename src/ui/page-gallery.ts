import { zipAvif } from './results';
import { imageName } from '../core/page-image';
import type { Sheet } from '../core/pdf-pages';
import { fileSize } from './logic';
import { renderPdf } from './pdf-render';
import { zipSync } from 'fflate';

export async function exportImages(
  files: File[],
  pages: Sheet[],
  selected: number[],
  signal: AbortSignal,
  note: (s: string) => void,
) {
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById('export-' + id) as T;
  const format = (document.getElementById('pages-type') as HTMLSelectElement).value;
  const resolution = get<HTMLSelectElement>('resolution').value;
  const quality = get<HTMLInputElement>('quality').valueAsNumber / 100;
  const custom = resolution === 'custom';
  const { blob, images } = await renderPdf(
    files,
    pages,
    'pdfImages',
    signal,
    (i) => note('Rendering page ' + (selected[i]! + 1) + '…'),
    quality,
    format,
    undefined,
    custom ? 0 : Number(resolution),
    custom ? get<HTMLInputElement>('edge').valueAsNumber : 0,
    selected,
  );
  signal.throwIfAborted();
  if (!blob) throw new Error('No images were exported.');
  const gallery = get('gallery'),
    img = get<HTMLImageElement>('image'),
    frame = img.parentElement!;
  const save = get<HTMLAnchorElement>('save'),
    prev = get('prev'),
    next = get('next'),
    zoom = get('zoom'),
    all = get<HTMLAnchorElement>('all');
  let current = 0;
  let url = '',
    preview = '';
  function zoomTo(actual: boolean) {
    zoom.setAttribute('aria-pressed', String(actual));
    zoom.textContent = actual ? 'Fit image' : 'Actual size';
    frame.classList.toggle('zoom', actual);
    frame.scrollTo(0, 0);
  }
  function show(i: number) {
    current = i;
    if (url) URL.revokeObjectURL(url);
    const image = images[i]!;
    url = URL.createObjectURL(image.blob);
    if (preview) URL.revokeObjectURL(preview);
    const display = image.preview;
    preview = display ? URL.createObjectURL(display) : '';
    img.src = preview || url;
    img.alt = 'Exported page ' + (selected[i]! + 1);
    save.href = url;
    save.download = imageName(selected[i]!, format);
    prev.disabled = i === 0;
    next.disabled = i === images.length - 1;
    get('index').textContent =
      'Page ' + (selected[i]! + 1) + ' · Image ' + (i + 1) + ' of ' + images.length;
    get('size').textContent =
      save.download +
      ' · ' +
      image.pixelsWide +
      ' × ' +
      image.pixelsHigh +
      ' px · ' +
      fileSize(image.blob.size) +
      (image.limited ? ' · Scaled down' : '');
    zoomTo(false);
  }
  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  zoom.onclick = () => zoomTo(!frame.classList.contains('zoom'));
  // Some browsers hand WebP links to an image viewer. Offer a ZIP as well.
  const single = images.length === 1;
  const zipped = single && (format === 'webp' || format === 'avif');
  const archive = zipped
    ? new Blob(
        [
          new Uint8Array(
            zipSync(
              { [imageName(selected[0]!, format)]: new Uint8Array(await blob.arrayBuffer()) },
              { level: 0 },
            ),
          ),
        ],
        { type: 'application/zip' },
      )
    : blob;
  signal.throwIfAborted();
  all.href = URL.createObjectURL(archive);
  all.download = single && !zipped ? imageName(selected[0]!, format) : 'pdf-to-images.zip';
  prev.hidden = next.hidden = single;
  all.textContent = single && !zipped ? 'Download image' : 'Download ZIP';
  save.hidden = (single && !zipped) || (format === 'avif' && zipAvif);
  show(0);
  gallery.hidden = false;
  gallery.scrollIntoView({ block: 'start' });
  function clear() {
    if (preview) URL.revokeObjectURL(preview);
    gallery.hidden = true;
    prev.onclick = next.onclick = zoom.onclick = null;
    URL.revokeObjectURL(all.href);
    all.removeAttribute('href');
    img.removeAttribute('src');
    save.removeAttribute('href');
    URL.revokeObjectURL(url);
  }
  const summary =
    images.length +
    (single ? ' image' : ' images') +
    ' · ' +
    fileSize(blob.size) +
    (images.some((p) => p.limited) ? ' · Resolution capped' : '');
  return { blob: format === 'avif' && zipAvif ? archive : blob, clear, summary };
}
