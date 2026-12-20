import { sheets, photoPDF, type Layout, type Page } from '../core/photo-pdf';

export type Photo = Page & { name: string; turns: number; thumb: HTMLCanvasElement };

async function samples() {
  const { sampleImage } = await import('./image-sample');
  const card = document.createElement('canvas');
  card.width = 960;
  card.height = 640;
  const ctx = card.getContext('2d')!;
  ctx.fillStyle = '#103d4c';
  ctx.fillRect(0, 0, 960, 640);
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(740, 390, 100 + 27 * i, 0, Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = i < 4 ? '#ffb88f' : '#69d6c4';
    ctx.stroke();
  }
  ctx.fillStyle = '#f5fcfa';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('SARKARI247', 60, 90);
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText('Colour', 60, 310);
  ctx.fillText('study', 60, 392);
  ctx.font = '28px sans-serif';
  ctx.fillText('02   /   PRINT SERIES', 60, 570);
  const blob = await new Promise<Blob>((resolve, reject) =>
    card.toBlob((b) => (b ? resolve(b) : reject(new Error('No sample')))),
  );
  return [await sampleImage(), new File([blob], 'colour-study.png', { type: blob.type })];
}

export function attachSheets(
  photos: Photo[],
  layout: () => Layout & { perPage: number },
  refresh: () => void,
) {
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById('pdf-' + id) as T;
  const list = get<HTMLOListElement>('pages'),
    canvas = get<HTMLCanvasElement>('sheet');
  const undo: { photos: Photo[]; selected: number }[] = [];
  let selected = 0;
  function draw() {
    if (!photos.length) return;
    const options = layout();
    const pages = sheets(photos, options);
    const index = Math.floor(selected / options.perPage);
    const page = pages[index]!;
    const label = 'Page ' + (index + 1) + ' of ' + pages.length;
    get('position').textContent = label;
    get('prev').disabled = index === 0;
    get('next').disabled = index === pages.length - 1;
    canvas.setAttribute(
      'aria-label',
      label + ' — ' + page.cells.map((c) => c.image.name).join(', '),
    );
    const factor = 1000 / Math.max(page.width, page.height);
    canvas.width = Math.round(factor * page.width);
    canvas.height = Math.round(factor * page.height);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(canvas.width / page.width, canvas.height / page.height);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, page.width, page.height);
    for (const { image, left, top, innerWidth, innerHeight, x, y, w, h } of page.cells) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, innerWidth, innerHeight);
      ctx.clip();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate((image.turns * Math.PI) / 2);
      const [width, height] = image.turns % 2 ? ([h, w] as const) : ([w, h] as const);
      ctx.drawImage(image.thumb, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
    Array.from(list.children).forEach((row, i) => {
      row.classList.toggle('on-sheet', Math.floor(i / options.perPage) === index);
    });
  }
  function change(edit: () => void, index: number) {
    undo.push({ photos: photos.slice(), selected });
    if (undo.length > 20) undo.shift();
    edit();
    selected = Math.max(0, Math.min(index, photos.length - 1));
    refresh();
  }
  get('prev').onclick = () => {
    selected -= layout().perPage;
    draw();
  };
  get('next').onclick = () => {
    const count = layout().perPage;
    selected = (Math.floor(selected / count) + 1) * count;
    draw();
  };
  get('reverse').onclick = () => change(() => photos.reverse(), 0);
  get('sort').onclick = () =>
    change(
      () =>
        photos.sort((a, b) =>
          a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }),
        ),
      0,
    );
  get('undo').onclick = () => {
    const state = undo.pop();
    if (!state) return;
    photos.splice(0, photos.length, ...state.photos);
    selected = state.selected;
    refresh();
  };
  function render(busy: boolean) {
    get('preview').hidden = !photos.length;
    get('tools').hidden = !photos.length && !undo.length;
    get('sort').disabled = get('reverse').disabled = busy || photos.length < 2;
    get('undo').disabled = busy || !undo.length;
    list.replaceChildren();
    photos.forEach((photo, i) => {
      const row = document.createElement('li'),
        show = document.createElement('button'),
        label = document.createElement('bdi'),
        actions = document.createElement('div');
      label.textContent = i + 1 + '. ' + photo.name;
      show.className = 'sheet-show';
      show.append(photo.thumb, label);
      show.disabled = busy;
      photo.thumb.style.transform = 'rotate(' + photo.turns * 90 + 'deg)';
      show.title = 'Show in preview';
      show.onclick = () => {
        selected = i;
        draw();
        get('preview').scrollIntoView({ block: 'nearest' });
      };
      const single = layout().perPage === 1;
      for (const [action, text, step] of [
        ['Rotate', '↻', 0],
        ['Move up', '↑', -1],
        ['Move down', '↓', 1],
        ['Remove', 'Remove', 0],
      ] as const) {
        const button = document.createElement('button'),
          next = i + step;
        button.textContent = text;
        button.title = action + (single ? ' page ' : ' image ') + (i + 1);
        button.setAttribute('aria-label', button.title);
        button.disabled = busy || next < 0 || next >= photos.length;
        button.onclick = () => {
          change(() => {
            if (action === 'Rotate') photos[i] = { ...photo, turns: (photo.turns + 1) % 4 };
            else {
              photos.splice(i, 1);
              if (step) photos.splice(next, 0, photo);
            }
          }, next);
          const target = list.children[selected];
          const focus =
            target?.querySelector<HTMLButtonElement>(
              'button[data-action="' + action + '"]:enabled',
            ) ?? target?.querySelector<HTMLButtonElement>('button');
          (focus ?? get('undo')).focus({ preventScroll: true });
        };
        button.dataset['action'] = action;
        actions.append(button);
      }
      row.append(show, actions);
      list.append(row);
    });
    if (!photos.length) {
      canvas.width = canvas.height = 1;
      get('position').textContent = '';
      canvas.setAttribute('aria-label', 'PDF page preview');
    } else draw();
  }
  return {
    render,
    samples,
    reset(index: number) {
      undo.length = 0;
      selected = index;
    },
    exportPdf: () => photoPDF(photos, layout()),
  };
}
