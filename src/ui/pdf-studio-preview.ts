import { getDocument, GlobalWorkerOptions, type RenderTask } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export function view(file: File) {
  const el = (id: string) => document.getElementById(id)!;
  const button = (id: string) => el('q-' + id) as HTMLButtonElement;
  const paper = el('q-paper'),
    tools = el('quick-tools'),
    status = el('studio-status');
  const input = el('q-page') as HTMLInputElement;
  let dead = false,
    version = 0,
    page = 1,
    zoom = 1,
    rotation = 0;
  let task: ReturnType<typeof getDocument> | undefined, paint: RenderTask | undefined;
  let resize = 0,
    timer = 0;
  const png = button('png');
  function waiting() {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      status.textContent = 'Still loading. Reopen the PDF to retry or choose Edit PDF.';
    }, 15000);
  }
  let observer: ResizeObserver | undefined;
  async function load() {
    waiting();
    try {
      const data = await file.arrayBuffer();
      if (dead) return;
      GlobalWorkerOptions.workerSrc = worker;
      task = getDocument({
        data,
        disableFontFace: true,
        useWasm: false,
        disableWorkerRendering: true,
        enableXfa: false,
      });
      const pdf = await task.promise;
      if (dead) return;
      tools.hidden = false;
      input.max = String(pdf.numPages);
      el('q-count').textContent = '/ ' + pdf.numPages;
      async function draw() {
        if (dead) return;
        const id = ++version;
        paint?.cancel();
        png.disabled = true;
        input.value = String(page);
        button('prev').disabled = page === 1;
        button('next').disabled = page === pdf.numPages;
        button('minus').disabled = zoom <= 0.5;
        button('plus').disabled = zoom >= 4;
        status.textContent = 'Rendering page ' + page + '…';
        waiting();
        paper.querySelector('canvas')?.remove();
        try {
          const p = await pdf.getPage(page);
          if (dead || id !== version) return;
          const angle = (p.rotate + rotation) % 360;
          const base = p.getViewport({ scale: 1, rotation: angle });
          const width = Math.min(1100, Math.max(1, paper.clientWidth - 20)) * zoom;
          const ratio = Math.min(window.devicePixelRatio || 1, 2);
          const scale = Math.min(
            (width * ratio) / base.width,
            Math.sqrt(8000000 / (base.width * base.height)),
            8192 / Math.max(base.width, base.height),
          );
          const viewport = p.getViewport({ scale, rotation: angle });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          canvas.style.width = Math.round(width) + 'px';
          canvas.setAttribute('aria-label', 'Page ' + page + ' of ' + pdf.numPages);
          paint = p.render({ canvas, viewport });
          try {
            await paint.promise;
          } finally {
            // The canvas keeps the pixels. Release decoded images from this page.
            p.cleanup();
          }
          if (dead || id !== version) return;
          paper.append(canvas);
          paper.scrollTo(0, 0);
          png.disabled = false;
          png.onclick = () =>
            canvas.toBlob((blob) => {
              if (!blob || dead || version !== id) return;
              const link = document.createElement('a');
              link.href = URL.createObjectURL(blob);
              link.download = file.name.replace(/\.pdf$/i, '') + '-page-' + page + '.png';
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            });
          status.textContent = file.name;
        } catch {
          if (!dead && id === version)
            status.textContent = 'Page unavailable. Try another page or Edit PDF.';
        } finally {
          if (id === version) clearTimeout(timer);
        }
      }
      button('prev').onclick = () => {
        page = Math.max(1, page - 1);
        void draw();
      };
      button('next').onclick = () => {
        page = Math.min(pdf.numPages, page + 1);
        void draw();
      };
      input.onchange = () => {
        if (input.validity.valid && input.value) page = input.valueAsNumber;
        void draw();
      };
      button('plus').onclick = () => {
        zoom = Math.min(4, zoom + 0.25);
        void draw();
      };
      button('minus').onclick = () => {
        zoom = Math.max(0.5, zoom - 0.25);
        void draw();
      };
      button('fit').onclick = () => {
        zoom = 1;
        void draw();
      };
      button('turn').onclick = () => {
        rotation = (rotation + 90) % 360;
        void draw();
      };
      let size = paper.clientWidth;
      observer = new ResizeObserver(() => {
        if (size === paper.clientWidth) return;
        size = paper.clientWidth;
        clearTimeout(resize);
        resize = window.setTimeout(() => void draw(), 160);
      });
      observer.observe(paper);
      await draw();
    } catch {
      clearTimeout(timer);
      if (!dead)
        status.textContent = 'Preview unavailable. Try Edit PDF for protected or complex files.';
    }
  }
  void load();
  return () => {
    dead = true;
    clearTimeout(timer);
    clearTimeout(resize);
    observer?.disconnect();
    paint?.cancel();
    void task?.destroy().catch(() => {});
    tools.hidden = true;
    paper.querySelector('canvas')?.remove();
    input.onchange = null;
    tools.querySelectorAll('button').forEach((b) => (b.onclick = null));
  };
}
