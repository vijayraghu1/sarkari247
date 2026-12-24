// A native close event can arrive after the next page change. Resolve Done in the
// same task so the reader stores the revision before navigation or export.
export function editorSession(dialog: HTMLDialogElement) {
  dialog.onkeydown = (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) dialog.close('cancel');
  };
  let finish!: () => void;
  const closed = new Promise<void>((resolve) => {
    finish = resolve;
    dialog.addEventListener('close', finish, { once: true });
  });
  return {
    closed,
    accept() {
      dialog.close('done');
      finish();
    },
  };
}

// Keep the point under the cursor (or between the fingers) fixed inside the viewport.
export function localZoom(
  view: HTMLElement,
  page: HTMLElement,
  enabled: () => boolean,
  cancel: () => void,
  setWidth: (pixels: number) => void,
  scope: HTMLElement,
  signal?: AbortSignal,
) {
  function anchored(action: () => void, x?: number, y?: number) {
    const box = view.getBoundingClientRect(),
      old = page.getBoundingClientRect();
    if (!old.width || !old.height) {
      action();
      return;
    }
    const px = x ?? box.left + view.clientWidth / 2,
      py = y ?? box.top + view.clientHeight / 2;
    const u = (px - old.left) / old.width,
      v = (py - old.top) / old.height;
    action();
    const current = page.getBoundingClientRect();
    view.scrollBy(current.left + current.width * u - px, current.top + current.height * v - py);
  }
  const opts = signal ? { signal } : {};
  view.addEventListener(
    'wheel',
    (e) => {
      if (!enabled() || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const step = Math.max(-0.32, Math.min(0.32, -e.deltaY * (e.deltaMode ? 0.06 : 0.0025)));
      anchored(
        () => setWidth(page.getBoundingClientRect().width * Math.exp(step)),
        e.clientX,
        e.clientY,
      );
    },
    { ...opts, passive: false },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        !enabled() ||
        !scope.getClientRects().length ||
        !(e.ctrlKey || e.metaKey) ||
        !['+', '=', '-', '0'].includes(e.key) ||
        e.altKey
      )
        return;
      if (document.querySelector('dialog[open]') && !scope.matches('dialog[open]')) return;
      e.preventDefault();
      anchored(() =>
        setWidth(
          e.key === '0'
            ? view.clientWidth - parseFloat(getComputedStyle(view).paddingLeft) * 2
            : page.getBoundingClientRect().width * (e.key === '-' ? 0.8 : 1.25),
        ),
      );
    },
    opts,
  );
  const fingers = new Map<number, PointerEvent>();
  let pinch = 0;
  function distance() {
    const [a, b] = Array.from(fingers.values());
    if (!a || !b) return;
    return {
      length: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
    };
  }
  view.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch' || !enabled()) return;
      fingers.set(e.pointerId, e);
      if (fingers.size < 2) return;
      e.stopPropagation();
      cancel();
      pinch = page.getBoundingClientRect().width / distance()!.length;
      for (const id of fingers.keys()) view.setPointerCapture(id);
    },
    { ...opts, capture: true },
  );
  view.addEventListener(
    'pointermove',
    (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, e);
      if (!pinch || !enabled()) return;
      e.stopPropagation();
      const d = distance();
      if (d) anchored(() => setWidth(pinch * d.length), d.x, d.y);
    },
    { ...opts, capture: true },
  );
  for (const type of ['pointerup', 'pointercancel'] as const)
    view.addEventListener(
      type,
      (e) => {
        if (!fingers.delete(e.pointerId)) return;
        if (pinch) e.stopPropagation();
        if (!fingers.size) pinch = 0;
      },
      { ...opts, capture: true },
    );
  return anchored;
}

export function dialogZoom(
  dialog: HTMLDialogElement,
  view: HTMLElement,
  paper: HTMLElement,
  signal: AbortSignal,
  cancel: () => void,
) {
  const out = dialog.querySelector<HTMLButtonElement>('[data-out]')!;
  const reset = dialog.querySelector<HTMLButtonElement>('[data-fit]')!;
  const more = dialog.querySelector<HTMLButtonElement>('[data-in]')!;
  let normal = 0;
  function resize(px: number) {
    const width = Math.round(Math.min(normal * 8, Math.max(normal * 0.25, px)));
    paper.style.width = width + 'px';
    reset.textContent = Math.round((width / normal) * 100) + '%';
    reset.setAttribute('aria-label', reset.textContent + ' · Reset zoom');
    out.disabled = width <= normal * 0.25;
    more.disabled = width >= normal * 8;
  }
  const zoom = localZoom(
    view,
    paper,
    () => dialog.open && normal > 0,
    cancel,
    resize,
    dialog,
    signal,
  );
  const init = () => {
    normal = Math.max(
      1,
      Math.min(
        view.clientWidth - parseFloat(getComputedStyle(view).paddingLeft) * 2,
        Math.max(320, (800 * paper.clientWidth) / (paper.clientHeight || 1)),
      ),
    );
    resize(normal);
  };
  out.addEventListener('click', () => zoom(() => resize(paper.clientWidth * 0.8)), { signal });
  reset.addEventListener('click', () => zoom(init), { signal });
  more.addEventListener('click', () => zoom(() => resize(paper.clientWidth * 1.25)), { signal });
  return init;
}
