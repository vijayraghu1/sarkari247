import { offerResult } from './results';
import { photoPDF, placement, type Page } from '../core/photo-pdf';
import { tools, recipeFor } from '../core/registry';
import { imageAccept } from '../core/inputs';
import { prepareImage } from './import-image';
import { runImage } from './image-job';
import { fileSize } from './logic';
import { problem, ToolError } from '../core/errors';
export function attachPhotoPdf(send: (file: File) => void) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('pdf-' + id) as T;
  const pages: (Page & { name: string; thumb: HTMLCanvasElement })[] = [];
  const picker = get<HTMLInputElement>('picker'),
    list = get('pages'),
    drop = get('drop'),
    status = get('status');
  const addButton = get<HTMLButtonElement>('add'),
    create = get<HTMLButtonElement>('create'),
    link = get<HTMLAnchorElement>('download');
  const controls = Array.from(get('layout').querySelectorAll('select'));
  const value = (id: string) => get<HTMLSelectElement>(id).value;
  const layout = () => ({
    paper: value('paper'),
    direction: value('direction'),
    margin: Number(value('margin')),
    fit: value('fit'),
  });
  let job: AbortController | undefined;
  function note(text: string, bad = false) {
    status.textContent = text;
    status.dataset['error'] = String(bad);
  }
  function render() {
    offerResult(link);
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    link.hidden = true;
    get('organize').hidden = true;
    get('organize').onclick = null;
    create.hidden = false;
    create.disabled = !!job || !pages.length;
    addButton.disabled = !!job || pages.length >= 20;
    addButton.textContent = pages.length ? 'Add images' : 'Choose images';
    for (const control of controls) control.disabled = !!job;
    list.replaceChildren();
    pages.forEach((page, index) => {
      const row = document.createElement('li'),
        label = document.createElement('bdi'),
        actions = document.createElement('div'),
        canvas = document.createElement('canvas');
      const p = placement(page, layout()),
        factor = 200 / p.width;
      canvas.width = 200;
      canvas.height = Math.round(p.height * factor);
      const ctx = canvas.getContext('2d')!;
      ctx.scale(factor, factor);
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, p.width, p.height);
      ctx.beginPath();
      ctx.rect(p.m, p.m, p.innerWidth, p.innerHeight);
      ctx.clip();
      ctx.drawImage(page.thumb, p.x, p.y, p.w, p.h);
      label.textContent = index + 1 + '. ' + page.name;
      for (const direction of [-1, 1, 0]) {
        const button = document.createElement('button'),
          next = index + direction;
        button.textContent = direction === 0 ? 'Remove' : direction < 0 ? '↑' : '↓';
        button.setAttribute(
          'aria-label',
          (direction === 0 ? 'Remove page ' : direction < 0 ? 'Move up page ' : 'Move down page ') +
            (index + 1),
        );
        button.disabled = !!job || next < 0 || next >= pages.length;
        button.onclick = () => {
          pages.splice(index, 1);
          if (direction) pages.splice(next, 0, page);
          render();
          const focus =
            list.children[Math.min(next, pages.length - 1)]?.querySelector<HTMLButtonElement>(
              'button:enabled',
            );
          (focus ?? addButton).focus();
        };
        actions.append(button);
      }
      row.append(canvas, label, actions);
      list.append(row);
    });
    note(
      pages.length
        ? pages.length +
            (pages.length === 1 ? ' page' : ' pages') +
            ' · ' +
            fileSize(pages.reduce((s, p) => s + p.blob.size, 0)) +
            ' of image data'
        : 'Choose one or more images to begin.',
    );
  }
  async function add(files: File[]) {
    if (job || !files.length) return;
    if (files.length + pages.length > 20) {
      note('Choose up to 20 images in total.', true);
      return;
    }
    const controller = new AbortController();
    job = controller;
    render();
    const signal = controller.signal;
    let count = 0;
    try {
      for (const file of files) {
        note('Preparing image ' + (count + 1) + ' of ' + files.length + '…');
        const source = await prepareImage(file, signal, () =>
          note('Loading the local image decoder…'),
        );
        const image = await runImage(
          source.file,
          { format: 'image/jpeg', quality: 92, cap: 12000000 },
          signal,
        );
        if (signal.aborted) return;
        if (pages.reduce((sum, p) => sum + p.blob.size, image.blob.size) > 50000000)
          throw new ToolError('oversized');
        const bmp = await createImageBitmap(image.blob);
        const thumb = document.createElement('canvas');
        try {
          if (signal.aborted) return;
          const factor = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
          thumb.width = Math.max(1, Math.round(bmp.width * factor));
          thumb.height = Math.max(1, Math.round(bmp.height * factor));
          thumb.getContext('2d')!.drawImage(bmp, 0, 0, thumb.width, thumb.height);
        } finally {
          bmp.close();
        }
        pages.push({ ...image, name: file.name, thumb });
        count++;
      }
      job = undefined;
      render();
    } catch (error) {
      if (signal.aborted) return;
      job = undefined;
      render();
      note(
        'Stopped at image ' +
          (count + 1) +
          ' of ' +
          files.length +
          '. ' +
          (error instanceof ToolError && error.code === 'oversized'
            ? 'Combined JPEG size exceeds 50 MB.'
            : problem(error)) +
          ' Earlier pages were kept.',
        true,
      );
    }
  }
  function reset() {
    job?.abort();
    job = undefined;
    pages.length = 0;
    picker.value = '';
    for (const field of controls) field.selectedIndex = field.id === 'pdf-margin' ? 2 : 0;
    drop.classList.remove('dragging');
    render();
  }
  create.onclick = () => {
    try {
      tools.validate('image', pages.length, recipeFor(['T07']));
      const pdf = photoPDF(pages, layout());
      link.href = URL.createObjectURL(pdf);
      offerResult(link, pdf);
      link.hidden = false;
      get('organize').hidden = pdf.size > 30000000;
      get('organize').onclick = () =>
        send(new File([pdf], 'images.pdf', { type: 'application/pdf' }));
      create.hidden = true;
      note(
        'PDF ready · ' +
          pages.length +
          (pages.length === 1 ? ' page' : ' pages') +
          ' · ' +
          fileSize(pdf.size),
      );
      link.focus();
    } catch (e) {
      note(problem(e), true);
    }
  };
  for (const field of controls) field.onchange = render;
  picker.accept = imageAccept;
  picker.onchange = () => {
    const files = Array.from(picker.files ?? []);
    picker.value = '';
    void add(files);
  };
  addButton.onclick = () => picker.click();
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    void add(Array.from(e.dataTransfer?.files ?? []));
  };
  get('clear').onclick = reset;
  window.addEventListener('pagehide', reset);
  reset();
  return { add, reset };
}
