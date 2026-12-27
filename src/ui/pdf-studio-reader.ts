import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
const el = <T extends HTMLElement = HTMLElement>(name: string) =>
  document.getElementById(name) as T;
const reader = el('studio-reader'),
  select = el<HTMLSelectElement>('sr-file'),
  query = el<HTMLInputElement>('sr-query'),
  info = el('sr-info'),
  body = el('sr-text');
let stop = () => {},
  speaking = false;
function silence() {
  if (speaking) window.speechSynthesis.cancel();
  speaking = false;
}
export function show(files: Map<string, File>) {
  if (!reader.hidden) {
    query.focus();
    query.select();
    return;
  }
  reader.hidden = false;
  select.replaceChildren(
    ...Array.from(files.keys())
      .reverse()
      .map((name) => new Option(name, name)),
  );
  type Run = { start: number; end: number; x: number; y: number; w: number; h: number };
  const locations: Run[][] = [],
    highlights: { page: number; start: number; end: number }[] = [],
    marks: { page: number; box: number[] }[] = [];
  const exportBtn = el<HTMLButtonElement>('sr-export');
  let exporter: Worker | undefined,
    exportTimer = 0;
  function resetMarks() {
    exporter?.terminate();
    clearTimeout(exportTimer);
    exporter = undefined;
    marks.length = locations.length = 0;
    highlights.length = 0;
    exportBtn.disabled = true;
  }
  el('sr-highlight').onmousedown = (e) => e.preventDefault();
  el('sr-highlight').onclick = () => {
    const sel = window.getSelection();
    if (
      !sel?.rangeCount ||
      sel.isCollapsed ||
      !body.contains(sel.anchorNode) ||
      !body.contains(sel.focusNode)
    ) {
      info.textContent = 'Select text in this reading view first.';
      return;
    }
    const range = sel.getRangeAt(0),
      prefix = range.cloneRange();
    prefix.selectNodeContents(body);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length,
      end = start + range.toString().length;
    const runs = locations[page]?.filter((r) => r.end > start && r.start < end) ?? [];
    if (highlights.some((h) => h.page === page && h.start === start && h.end === end)) {
      info.textContent = 'This selection is already highlighted.';
      return;
    }
    if (!runs.length || runs.length + marks.length > 500) {
      info.textContent = 'Choose a shorter selection of horizontal text.';
      return;
    }
    for (const r of runs) {
      const step = r.w / (r.end - r.start);
      marks.push({
        page,
        box: [
          r.x + step * Math.max(0, start - r.start),
          r.y - 0.2 * r.h,
          r.x + step * Math.min(r.end - r.start, end - r.start),
          r.y + 0.85 * r.h,
        ],
      });
    }
    highlights.push({ page, start, end });
    sel.removeAllRanges();
    render();
    exportBtn.disabled = !!exporter;
    info.textContent =
      'Highlight queued for separate download. Check alignment in the exported copy. Changing files or closing this view clears highlights.';
  };
  exportBtn.onclick = () => {
    if (!marks.length || exporter) return;
    const worker = (exporter = new Worker(new URL('./pdf.worker.ts', import.meta.url), {
      type: 'module',
    }));
    exportBtn.disabled = true;
    const finish = (blob?: Blob) => {
      if (exporter !== worker) return;
      worker.terminate();
      clearTimeout(exportTimer);
      exporter = undefined;
      exportBtn.disabled = false;
      if (!blob) {
        info.textContent =
          'Export needs a static PDF without forms or existing annotations. Try the PDF Editor.';
        return;
      }
      const a = document.createElement('a');
      a.download = 'highlighted.pdf';
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    exportTimer = window.setTimeout(() => finish(), 60000);
    worker.onerror = () => finish();
    worker.onmessage = (e) => finish(e.data.blob);
    worker.postMessage({ highlight: available.get(select.value), marks });
  };
  let pages: string[] = [],
    page = 0,
    hits: { page: number; offset: number }[] = [],
    index = 0;
  function render() {
    silence();
    body.replaceChildren();
    const line = pages[page] ?? '';
    let last = 0,
      active: HTMLElement | undefined;
    const ranges = highlights.filter((h) => h.page === page).map((h) => ({ ...h, active: false }));
    for (const hit of hits)
      if (hit.page === page)
        ranges.push({
          page,
          start: hit.offset,
          end: hit.offset + query.value.trim().length,
          active: hit === hits[index],
        });
    ranges.sort((a, b) => a.start - b.start);
    for (const hit of ranges) {
      if (hit.end <= last) continue;
      const mark = document.createElement('mark');
      mark.textContent = line.slice(Math.max(last, hit.start), hit.end);
      if (hit.active) {
        mark.className = 'active';
        active = mark;
      }
      body.append(line.slice(last, hit.start), mark);
      last = hit.end;
    }
    body.append(
      line.slice(last) || (!line ? 'No selectable text. Use OCR for a scanned page.' : ''),
    );
    info.textContent =
      'Page ' +
      (page + 1) +
      ' of ' +
      pages.length +
      ' · ' +
      (query.value.trim()
        ? hits.length
          ? index + 1 + ' of ' + hits.length + ' matches'
          : 'No matches'
        : 'Text view') +
      (highlights.length
        ? ' · ' + highlights.length + ' highlights. Download before closing.'
        : '') +
      ' · Opened or saved copy only. Clear search to browse pages.';
    active?.scrollIntoView({ block: 'nearest' });
  }
  function find() {
    if (!pages.length) return;
    const q = query.value.trim().toLowerCase();
    hits = [];
    index = 0;
    if (q)
      for (const [i, text] of pages.entries()) {
        const s = text.toLowerCase();
        for (
          let at = s.indexOf(q);
          at >= 0 && hits.length < 10000;
          at = s.indexOf(q, at + q.length)
        )
          hits.push({ page: i, offset: at });
      }
    page = hits[0]?.page ?? page;
    render();
  }
  function move(delta: number) {
    if (!pages.length) return;
    if (hits.length) {
      index = (index + delta + hits.length) % hits.length;
      page = hits[index]!.page;
    } else page = (page + delta + pages.length) % pages.length;
    render();
  }
  async function load() {
    stop();
    resetMarks();
    silence();
    pages = [];
    page = el('quick').hidden
      ? 0
      : Math.max(0, el<HTMLInputElement>('q-page').valueAsNumber - 1) || 0;
    el('sr-find').textContent = 'Find';
    body.replaceChildren();
    info.textContent = 'Reading text…';
    const file = available.get(select.value);
    if (!file) {
      info.textContent = 'This copy is unavailable. Close the reader and reopen the PDF.';
      return;
    }
    let dead = false,
      task: ReturnType<typeof getDocument> | undefined;
    const timedOut = () => {
      stop();
      info.textContent = 'Reading timed out. Press Retry.';
      el('sr-find').textContent = 'Retry';
    };
    let timer = setTimeout(timedOut, 60000);
    stop = () => {
      dead = true;
      clearTimeout(timer);
      void task?.destroy().catch(() => {});
      task = undefined;
    };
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
      page = Math.min(page, pdf.numPages - 1);
      const lines: string[] = [];
      let length = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (dead) return;
        clearTimeout(timer);
        timer = setTimeout(timedOut, 60000);
        info.textContent = 'Reading page ' + i + ' of ' + pdf.numPages;
        const p = await pdf.getPage(i);
        const content = await p.getTextContent();
        let line = '';
        const runs: Run[] = [];
        for (const t of content.items) {
          if (!('str' in t)) continue;
          const [a, b, , , x, y] = t.transform;
          if (
            t.str.trim() &&
            t.width > 0 &&
            t.height > 0 &&
            a > 0 &&
            Math.abs(b) < 0.01 &&
            t.dir === 'ltr'
          )
            runs.push({
              start: line.length,
              end: line.length + t.str.length,
              x,
              y,
              w: t.width,
              h: t.height,
            });
          line += t.str + (t.hasEOL ? '\n' : '');
        }
        if (dead) return;
        locations.push(runs);
        if ((length += line.length) > 5000000) throw new Error();
        lines.push(line);
        p.cleanup();
      }
      if (dead) return;
      pages = lines;
      el('sr-find').textContent = 'Find';
      find();
    } catch {
      if (!dead) {
        info.textContent = 'Unable to extract text. Check protection or try a smaller PDF.';
        el('sr-find').textContent = 'Retry';
      }
    } finally {
      clearTimeout(timer);
      void task?.destroy().catch(() => {});
      task = undefined;
    }
  }
  el('sr-close').onclick = () => {
    stop();
    silence();
    resetMarks();
    reader.hidden = true;
    available.clear();
    body.replaceChildren();
    pages = [];
    el(el('quick').hidden ? 'pdfcraft' : 'q-paper').focus();
  };
  select.onchange = () => void load();
  const available = new Map(files);
  query.value = '';
  query.oninput = find;
  query.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) move(e.shiftKey ? -1 : 1);
    if (e.key === 'Escape' && !query.value) el('sr-close').click();
  };
  el('sr-find').onclick = () => {
    if (pages.length) {
      if (hits.length) move(1);
      else find();
    } else if (el('sr-find').textContent === 'Retry') void load();
  };
  el('sr-prev').onclick = () => move(-1);
  el('sr-next').onclick = () => move(1);
  el('sr-stop').onclick = silence;
  el('sr-speak').onclick = () => {
    silence();
    const voice = window.speechSynthesis?.getVoices().find((v) => v.localService);
    if (!voice || !pages[page]) {
      info.textContent = 'Read aloud needs selectable text and an installed local voice.';
      return;
    }
    const speech = new SpeechSynthesisUtterance(pages[page]);
    speech.voice = voice;
    speaking = true;
    window.speechSynthesis.speak(speech);
  };
  query.focus();
  void load();
}
