// Both halves use the existing decoded previews. Moving the divider never encodes a file.
export function attachComparison() {
  const view = document.getElementById('image-view')!;
  const wipe = document.getElementById('wipe')!;
  const settings = document.getElementById('wipe-settings')!;
  const help = document.getElementById('wipe-help')!;
  const slider = document.getElementById('wipe-range') as HTMLInputElement;
  const buttons = settings.querySelectorAll<HTMLButtonElement>('button');
  let scale = 1,
    x = 0,
    y = 0;
  let active: { id: number; pan: boolean; startX: number; startY: number } | undefined;
  function draw() {
    const value = slider.valueAsNumber;
    slider.setAttribute('aria-valuetext', value + '% original, ' + (100 - value) + '% result');
    view.style.setProperty('--split', value + '%');
    wipe.classList.toggle('no-left', value < 24);
    wipe.classList.toggle('no-right', value > 76);
  }
  function pan(dx: number, dy: number) {
    const bound = (scale - 1) / 2;
    x = Math.max(-bound, Math.min(bound, dx));
    y = Math.max(-bound, Math.min(bound, dy));
    view.style.setProperty(
      '--detail',
      'translate(' + x * 100 + '%,' + y * 100 + '%) scale(' + scale + ')',
    );
  }
  function zoom(next: number) {
    active = undefined;
    const ratio = next / scale;
    scale = next;
    pan(x * ratio, y * ratio);
    wipe.classList.toggle('zoomed', scale > 1);
    for (const option of buttons)
      option.setAttribute('aria-pressed', String(Number(option.dataset['magnify']) === scale));
    help.textContent =
      scale === 1
        ? 'Drag the divider to compare.'
        : 'Drag the image to pan or use Shift + arrow keys.';
  }
  for (const button of buttons) button.onclick = () => zoom(Number(button.dataset['magnify']));
  slider.oninput = draw;
  slider.onkeydown = (event) => {
    if (!event.shiftKey || scale === 1 || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    pan(
      x + (event.key === 'ArrowLeft' ? 0.1 : event.key === 'ArrowRight' ? -0.1 : 0),
      y + (event.key === 'ArrowUp' ? 0.1 : event.key === 'ArrowDown' ? -0.1 : 0),
    );
  };
  function move(e: PointerEvent) {
    if (active?.id !== e.pointerId) return;
    const box = wipe.getBoundingClientRect();
    if (active.pan) {
      pan((e.clientX - active.startX) / box.width, (e.clientY - active.startY) / box.height);
    } else {
      slider.value = String(Math.round((100 * (e.clientX - box.left)) / box.width));
      draw();
    }
  }
  wipe.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    const box = wipe.getBoundingClientRect();
    const panning =
      scale > 1 && Math.abs(e.clientX - box.left - (box.width * slider.valueAsNumber) / 100) > 22;
    active = {
      id: e.pointerId,
      pan: panning,
      startX: e.clientX - x * box.width,
      startY: e.clientY - y * box.height,
    };
    slider.focus({ preventScroll: true });
    wipe.setPointerCapture(e.pointerId);
    move(e);
  };
  wipe.onpointermove = move;
  wipe.onpointerup = move;
  wipe.onlostpointercapture = () => {
    active = undefined;
  };
  return (show: boolean, photo: HTMLImageElement) => {
    wipe.hidden = settings.hidden = !show;
    view.classList.toggle('split', show);
    active = undefined;
    if (!show) return;
    view.style.setProperty('--ratio', String(photo.naturalWidth / photo.naturalHeight));
    slider.value = '50';
    zoom(1);
    draw();
  };
}
