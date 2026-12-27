import { getDocument, PDFWorker, type RenderTask } from 'pdfjs-dist';

export function view(file: File, port: Worker, changed: (dirty: boolean, saved?: File) => void) {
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
  const png = button('png'),
    extract = button('extract'),
    actions = el('q-actions');
  const controller = new AbortController();
  const parser = PDFWorker.create({ port });
  let marks: ReturnType<typeof import('./pdf-studio-marks').setup> | undefined;
  let pageExtent = 1;
  let sheet: HTMLDivElement | undefined;
  function waiting() {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      status.textContent = 'Still loading. Reopen the PDF to retry or choose Advanced editor.';
    }, 15000);
  }
  let observer: ResizeObserver | undefined;
  async function load() {
    waiting();
    try {
      const data = await file.arrayBuffer();
      if (dead) return;

      task = getDocument({
        data,
        worker: parser,
        disableFontFace: true,
        useWasm: false,
        disableWorkerRendering: true,
        enableXfa: false,
      });
      const pdf = await task.promise;
      if (dead) return;
      tools.hidden = false;
      actions.hidden = el('quick').dataset.loading === 'true';
      el('q-tip').textContent = '';
      for (const tool of actions.querySelectorAll<HTMLButtonElement>('[data-mark]')) {
        tool.onclick = async () => {
          try {
            if (!marks) {
              const mod = await import('./pdf-studio-marks');
              if (dead || actions.hidden) return;
              if (!sheet) {
                el('q-tip').textContent = 'Wait for the page to finish rendering.';
                return;
              }
              if (!marks) {
                marks = mod.setup(file, pdf.numPages, controller.signal, changed);
                marks.mount(sheet, page - 1, rotation, pageExtent);
              }
            }
            marks.select(tool.dataset.mark!);
          } catch {
            if (!dead) el('q-tip').textContent = 'Unable to load editing tools. Try again.';
          }
        };
      }
      extract.onclick = async () => {
        const index = page - 1;
        extract.disabled = true;
        try {
          const writer = await import('./pdf-studio-write');
          const result = await writer.write(
            file,
            [marks?.sheet(index) ?? { index, file: 0, turn: 0 }],
            controller.signal,
          );
          if (!dead) writer.download(result, '-page-' + (index + 1));
        } catch {
          if (!dead) status.textContent = 'Extract needs a static PDF. Try Advanced editor.';
        } finally {
          if (!dead) extract.disabled = false;
        }
      };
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
        sheet?.remove();
        sheet = undefined;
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
          sheet = document.createElement('div');
          sheet.className = 'paper-sheet';
          sheet.style.width = canvas.style.width;
          sheet.append(canvas);
          pageExtent = Math.max(p.view[2]! - p.view[0]!, p.view[3]! - p.view[1]!);
          paper.append(sheet);
          marks?.mount(sheet, page - 1, rotation, pageExtent);
          paper.scrollTo(0, 0);
          png.disabled = false;
          png.onclick = () => {
            const output = document.createElement('canvas');
            output.width = canvas.width;
            output.height = canvas.height;
            const ctx = output.getContext('2d')!;
            for (const layer of sheet!.querySelectorAll('canvas')) ctx.drawImage(layer, 0, 0);
            output.toBlob((blob) => {
              if (!blob || dead || version !== id) return;
              const link = document.createElement('a');
              link.href = URL.createObjectURL(blob);
              link.download = file.name.replace(/\.pdf$/i, '') + '-page-' + page + '.png';
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 30000);
            });
          };
          status.textContent = file.name;
        } catch {
          if (!dead && id === version)
            status.textContent = 'Page unavailable. Try another page or Advanced editor.';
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
        status.textContent =
          'Preview unavailable. Try Advanced editor for protected or complex files.';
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
    controller.abort();
    parser.destroy();
    port.terminate();
    sheet?.remove();
    actions.hidden = true;
    extract.disabled = false;
    for (const b of actions.querySelectorAll('button')) b.onclick = null;
    input.onchange = null;
    tools.querySelectorAll('button').forEach((b) => (b.onclick = null));
  };
}
