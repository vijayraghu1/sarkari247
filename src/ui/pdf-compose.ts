import { paginate, parseGrid, type Grid, type Section, type Layout } from '../core/pdf-flow';
import type { Alignment } from '../core/pdf-paragraph';
import type { ComposeResult, Widget } from '../core/pdf-compose';
import { runPdfTask } from './pdf-desk';
import { renderPdf } from './pdf-render';
import { textFont, needsScript, scriptLine } from './pdf-font';
import { localFonts, glyphs } from './pdf-languages';
import { fileSize } from './logic';

const template = `
<header><strong id="dc-title">Document editor</strong>
<button id="dc-undo">Undo</button><button id="dc-redo">Redo</button>
<button id="dc-close" aria-label="Close document editor">Close</button></header>
<div class="dc-main">
<section aria-label="Current PDF" class="dc-view" tabindex="0">
<div class="dc-bar"><button id="dc-prev" aria-label="Previous preview page">←</button>
<select id="dc-page" aria-label="Preview page"></select><span id="dc-count"></span><button id="dc-next" aria-label="Next preview page">→</button></div>
<div id="dc-preview" hidden></div>
<div class="dc-canvas"><img id="dc-img" alt="Applied PDF page"><div id="dc-guide" hidden></div></div>
</section>
<section class="dc-edit" aria-label="Layout controls">
<div class="dc-bar"><button id="dc-flow">Reflow</button><button id="dc-design">Keep design</button><button id="dc-table">Table</button><button id="dc-form">Forms</button></div>
<div id="dc-preserve" hidden>
<h3>Reflow the whole document</h3>
<small>Detect and edit aligned body text across pages. Check reading order and fonts before downloading.</small>
<label><input type="checkbox" id="dc-repeat" checked> Continue with the last body page design</label>
<small>New pages repeat all fixed content including artwork, notes and headers. Check page numbers. Uncheck for plain pages.</small>
<div class="dc-bar"><label>First page<input id="dc-first" type="number" min="1" value="1"></label>
<label>Last page<input id="dc-last" type="number" min="1"></label></div>
<button id="dc-analyze">Detect body text</button>
<label id="dc-scope-label" hidden>Reflow area<select id="dc-scope"></select></label>
<small id="dc-locked" hidden>Only the selected block changes. Text must fit inside its original area.</small>
<label>Body text<textarea id="dc-copy" rows="12" maxlength="60000" dir="auto" disabled></textarea></label>
<p role="status" id="dc-fit"></p>
<button class="primary" id="dc-reflow" disabled>Apply to document</button>
</div>
<div id="dc-print">
<div class="dc-bar"><label>From page<input id="dc-start" type="number" min="1"></label>
<label>To page<input id="dc-end" type="number" min="1"></label><button id="dc-load">Read pages</button></div>
<small id="dc-explain">Read selectable text or paste your own. Review columns and line breaks.</small>
<div id="dc-story"><label>Text across pages<textarea dir="auto" id="dc-body" rows="8" maxlength="60000" placeholder="Paste text here or choose Read pages"></textarea></label>
<button id="dc-join">Join soft line breaks</button></div>
<div id="dc-grid" hidden>
<label>Detect tables <select id="dc-detect"><option value="">Selectable text and grid lines</option></select></label>
<label id="dc-pickLabel" hidden>Detected tables<select id="dc-pick"></select></label>
<div class="dc-scroll" id="dc-cells"></div>
<div class="dc-bar"><button id="dc-row">+ Row</button><button id="dc-col">+ Column</button><button id="dc-dropRow">Delete row</button><button id="dc-dropCol">Delete column</button></div>
<div class="dc-bar"><button id="dc-up">Row ↑</button><button id="dc-down">Row ↓</button><button id="dc-left">Column ←</button><button id="dc-right">Column →</button></div>
<div class="dc-bar"><button id="dc-merge">Merge right</button><button id="dc-deeper">Merge down</button><button id="dc-split">Split cell</button><button id="dc-asc">Sort A–Z</button><button id="dc-desc">Sort Z–A</button></div>
<div class="dc-bar"><span id="dc-selected"></span><label>Width share<input type="number" min="1" max="20" id="dc-weight"></label>
<label>Column alignment<select id="dc-column"><option value="auto">Auto</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label></div>
<div class="dc-bar"><label><input type="checkbox" id="dc-head" checked> Repeat header</label>
<label><input type="checkbox" id="dc-stripes" checked> Alternate shading</label></div>
</div>
<label>Placement<select id="dc-place"><option value="after">Insert new pages after From page</option><option value="over">Start on From page and insert overflow</option><option value="replace">Replace the entire selected page range</option></select></label>
<small id="dc-warning"></small>
<div class="dc-bar"><label id="dc-topLabel" hidden>Start from top (pt)<input type="number" id="dc-top" value="100" min="1"></label>
<label>Type (pt)<input id="dc-size" type="number" min="7" max="48" value="12"></label><label>Margin (pt)<input type="number" min="12" id="dc-margin" value="36"></label>
<label>Spacing<select id="dc-step"><option>1.25</option><option selected>1.5</option><option>1.75</option><option>2</option></select></label>
<label id="dc-alignLabel">Alignment<select id="dc-align"><option value="auto">Auto</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label></div>
<p id="dc-summary" aria-live="polite"></p><button class="primary" id="dc-apply">Apply reflow</button>
</div>
<div id="dc-fields" hidden>
<p id="dc-xfa" hidden>XFA form · Select a value in the preview to edit it here. Check the saved form in an XFA reader.</p>
<p id="dc-calculations" role="status" hidden></p>
<div id="dc-fill"><h3>Fill existing fields</h3><div id="dc-groups"></div><div id="dc-answers"></div>
<button class="primary" id="dc-save">Apply answers</button></div>
<div id="dc-create"><h3>Add a fillable field</h3>
<small>Choose a preview page and click where the field should start. Coordinates are measured in points from the top left.</small>
<div class="dc-bar"><label>Field type<select id="dc-kind"><option value="text">Short text</option><option value="multiline">Long text</option><option value="check">Checkbox</option><option value="choice">Dropdown</option><option value="radio">Radio group</option></select></label>
<label>Name and tooltip<input id="dc-name" maxlength="80" placeholder="Full name" autocomplete="off"></label></div>
<label id="dc-optionsLabel" hidden>Options, one per line<textarea id="dc-options" rows="3" maxlength="1200"></textarea></label>
<div class="dc-bar">
<label>Left<input id="dc-x" type="number" value="40"></label><label>Top<input id="dc-y" type="number" value="72"></label><label id="dc-wLabel">Width<input id="dc-w" type="number" value="180"></label><label>Height<input id="dc-h" type="number" value="26"></label>
</div><label><input id="dc-required" type="checkbox"> Required</label>
<button id="dc-add" class="primary">Add field</button>
<small>Fields stay interactive. Labels for radio options and dropdown choices use standard English characters. Required fields may be left empty when creating a template.</small>
</div>
</div>
</section></div>
<div class="dc-footer"><span id="dc-note" role="status"></span><button id="dc-keep">Continue editing</button><a class="primary" id="dc-download" hidden download="edited.pdf">Download PDF</a></div>`;

export async function composeDialog(
  initial: ComposeResult,
  start: number,
  signal: AbortSignal,
  text = '',
) {
  await localFonts();
  const xfa = initial.xfa ? await import('./pdf-xfa') : undefined;
  await xfa?.prepare(initial);
  xfa?.exposeXfa(initial);
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.id = 'dc';
  dialog.setAttribute('aria-labelledby', 'dc-title');
  dialog.innerHTML = template;
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    dialog.querySelector<T>('#dc-' + id)!;
  const input = (id: string) => el<HTMLInputElement>(id),
    val = (id: string) => input(id).value,
    num = (id: string) => input(id).valueAsNumber;
  const btn = (id: string) => el<HTMLButtonElement>(id);
  const status = (s: string) => {
    el('note').textContent = s;
  };
  const img = el<HTMLImageElement>('img'),
    download = el<HTMLAnchorElement>('download'),
    picker = el<HTMLSelectElement>('page');
  let state = initial,
    page = Math.max(0, start),
    mode = 'flow',
    busy = false,
    dirty = false,
    answerDirty = false;
  let saved: ComposeResult | undefined, preview: AbortController | undefined;
  let formView: ReturnType<typeof import('./pdf-xfa-view').formPreview> | undefined;
  let visibleFields = new Map<number, boolean>();
  // Rebuild the latest layout from its pre-edit snapshot when the story grows or shrinks.
  let latest:
    | {
        result: ComposeResult;
        source: ComposeResult;
        mode: string;
        start: number;
        remove: number;
        overlay: boolean;
      }
    | undefined;
  const placement = el<HTMLSelectElement>('place');
  const updateOption = new Option('Update last layout in place', 'update');
  function placementOptions() {
    const selected = latest?.result === state && latest.mode === mode;
    updateOption.remove();
    if (selected) placement.add(updateOption);
    placement.value = selected ? 'update' : 'after';
    placement.querySelector<HTMLOptionElement>('[value=replace]')!.disabled = !!state.fields.length;
  }
  const past: ComposeResult[] = [],
    future: ComposeResult[] = [];
  const spans = new Map<string[], Map<number, number>>();
  const down = new Map<string[], Map<number, number>>();
  const grid: Grid = { rows: [], weights: [], align: [], header: true, stripes: true, spans, down };
  function above(i: number, j: number) {
    for (let k = i - 1; k >= 0; k--) {
      const r = grid.rows[k]!;
      for (const [c, d] of down.get(r) ?? [])
        if (k + d > i && j >= c && j < c + (spans.get(r)?.get(c) ?? 1)) return { r: k, c };
    }
    return undefined;
  }
  let row = 0,
    col = 0;
  const controls: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[] = [];
  const sheets = (n: number) => ({ file: 0, index: n, turn: 0 });
  const detect = el<HTMLSelectElement>('detect');
  for (const o of document.querySelectorAll<HTMLOptionElement>('#pages-language option'))
    detect.add(new Option('Scan · ' + o.text, o.value));
  function guard() {
    return !answerDirty || window.confirm('Discard unapplied field answers?');
  }
  function noteChange() {
    dirty = true;
    download.hidden = true;
    btn('keep').hidden = true;
    status(
      xfa
        ? 'Apply answers to update the downloadable PDF.'
        : 'Apply changes to update the preview and download.',
    );
  }
  const rowDrafts = new WeakSet<ComposeResult>();
  function ready() {
    dirty = answerDirty = false;
    download.hidden = state === initial || rowDrafts.has(state);
    btn('keep').hidden = download.hidden || !!state.fields.length;
    btn('undo').disabled = !past.length;
    btn('redo').disabled = !future.length;
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    el('note').textContent = 'Preparing PDF…';
    dialog.querySelector<HTMLElement>('.dc-main')!.inert = true;
    download.hidden = true;
    btn('keep').hidden = true;
    try {
      await fn();
    } catch (e) {
      if (!signal.aborted) status(e instanceof Error ? e.message : 'Could not apply changes.');
    } finally {
      busy = false;
      dialog.querySelector<HTMLElement>('.dc-main')!.inert = false;
      if (!dirty) ready();
    }
  }
  function guide() {
    const g = el('guide'),
      size = state.sizes[page]!;
    const radio = val('kind') === 'radio',
      square = radio || val('kind') === 'check';
    const n = radio ? Math.max(1, options().length) : 1;
    g.hidden =
      !!xfa ||
      mode !== 'form' ||
      size.rotated ||
      img.hidden ||
      (!!state.fields.length && !val('name'));
    g.style.left = (100 * num('x')) / size.width + '%';
    g.style.top = (100 * num('y')) / size.height + '%';
    g.style.width = (100 * (square ? num('h') : num('w'))) / size.width + '%';
    g.style.height = (100 * ((num('h') + 6) * n - 6)) / size.height + '%';
    el('optionsLabel').hidden = !radio && val('kind') !== 'choice';
    el('wLabel').hidden = square;
  }
  async function show(n: number) {
    page = n;
    preview?.abort();
    const task = (preview = new AbortController());
    picker.selectedIndex = n;
    btn('prev').disabled = n === 0;
    btn('next').disabled = n === state.sizes.length - 1;
    if (img.src) URL.revokeObjectURL(img.src);
    img.hidden = true;
    guide();
    if (xfa) {
      const host = el('preview');
      host.hidden = false;
      picker.parentElement!.hidden = true;
      formView?.close();
      host.textContent = 'Preparing form preview…';
      try {
        const { formPreview } = await import('./pdf-xfa-view');
        task.signal.throwIfAborted();
        formView = formPreview(host, state, task.signal, (i) => {
          const a = controls[i]!;
          a.scrollIntoView({ block: 'center' });
          a.focus({ preventScroll: true });
        });
        formView.update(valuesOfFields(), visibleFields);
      } catch {
        if (!task.signal.aborted)
          host.textContent = 'Form layout unavailable. Use the answer panel.';
      }
      return;
    }
    try {
      const result = await renderPdf(
        [state.file],
        [sheets(n)],
        'formPreview',
        task.signal,
        () => {},
        0.94,
      );
      task.signal.throwIfAborted();
      img.src = URL.createObjectURL(result.images[0]!.blob);
      img.hidden = false;
      guide();
    } catch {
      if (!task.signal.aborted) status('Preview unavailable. Try another page.');
    }
  }
  picker.onchange = () => void show(picker.selectedIndex);
  btn('prev').onclick = () => void show(page - 1);
  btn('next').onclick = () => void show(page + 1);
  img.onclick = (e) => {
    const s = state.sizes[page]!;
    if (mode === 'form') {
      input('x').value = String(Math.round((e.offsetX * s.width) / img.clientWidth));
      input('y').value = String(Math.round((e.offsetY * s.height) / img.clientHeight));
      guide();
    } else if (val('place') === 'over') {
      input('top').value = String(Math.round((e.offsetY * s.height) / img.clientHeight));
      input('start').value = input('end').value = String(page + 1);
      summary();
    }
  };
  function setMode(next: string) {
    el('xfa').hidden = !xfa;
    el('create').hidden = btn('flow').hidden = btn('table').hidden = !!xfa;
    if (next !== mode) {
      mode = next;
      placementOptions();
      dialog.querySelector<HTMLElement>('.dc-edit')!.scrollTop = 0;
    }
    btn('design').hidden = !!state.fields.length;
    el('preserve').hidden = mode !== 'design';
    for (const key of ['flow', 'design', 'table', 'form'])
      btn(key).setAttribute('aria-pressed', String(mode === key));
    el('fields').hidden = mode !== 'form';
    el('print').hidden = mode === 'form' || mode === 'design';
    el('grid').hidden = mode !== 'table';
    el('story').hidden = el('alignLabel').hidden = mode !== 'flow';
    el('explain').textContent =
      mode === 'table'
        ? 'Read pages detects grid lines, blank cells and aligned text. Select a scan language for OCR. Check merged cells and column order before applying.'
        : 'Read selectable text or paste your own. Review columns and line breaks.';
    btn('apply').textContent = mode === 'table' ? 'Apply table' : 'Apply reflow';
    guide();
    summary();
  }
  for (const key of ['flow', 'design', 'table', 'form']) btn(key).onclick = () => setMode(key);
  let design: Awaited<ReturnType<typeof import('./pdf-preserve').analyze>> | undefined;
  let lastDesign: ComposeResult | undefined;
  const scope = el<HTMLSelectElement>('scope');
  let area = 0;
  scope.onchange = () => {
    if (!design) return;
    if (
      val('copy') !== design.scopes[area]!.text &&
      !window.confirm('Switch area and discard the current text edits?')
    ) {
      scope.selectedIndex = area;
      return;
    }
    area = scope.selectedIndex;
    const current = design.scopes[area]!;
    input('copy').value = current.text;
    input('repeat').disabled = !!area;
    el('locked').hidden = !area;
    btn('reflow').disabled = false;
    status(
      area
        ? 'Editing one block. Other content stays in place.'
        : 'Editing the detected text across the selected pages.',
    );
    void show(current.page);
  };
  btn('analyze').onclick = () =>
    void run(async () => {
      if (
        design &&
        dirty &&
        val('copy') !== design.scopes[area]!.text &&
        !window.confirm('Replace your edited text with text from the current document?')
      ) {
        status('Your text is unchanged.');
        return;
      }
      status('Checking text, images and page boundaries…');
      const { analyze } = await import('./pdf-preserve');
      design = await analyze(state, signal, num('first'), num('last'));
      lastDesign = state;
      area = 0;
      scope.replaceChildren(...design.scopes.map((s) => new Option(s.label)));
      el('scope-label').hidden = design.scopes.length <= 2;
      scope.disabled = false;
      el('locked').hidden = true;
      input('repeat').disabled = false;
      input('copy').value = design.text;
      input('copy').disabled = false;
      el('fit').textContent =
        design.description + ' Continuation layout · page ' + (design.template + 1);
      btn('reflow').disabled = false;
      status('Check the detected text before applying.');
      void show(design.first);
    });
  for (const id of ['first', 'last'])
    input(id).oninput = () => {
      btn('reflow').disabled = true;
      input('copy').disabled = true;
      el('fit').textContent = 'Detect body text again to use this range.';
      el('scope-label').hidden = true;
    };
  input('repeat').onchange = () => {
    if (design) noteChange();
  };
  input('copy').oninput = () => {
    noteChange();
    btn('reflow').disabled = !val('copy').trim();
  };
  btn('reflow').onclick = () =>
    void run(async () => {
      if (!design || state !== lastDesign)
        throw new Error('Detect body text again after changing the document.');
      status('Fitting text into the original layout…');
      const result = await design.apply(val('copy'), input('repeat').checked, area);
      if (result === state) {
        status('The detected text is unchanged.');
        ready();
        return;
      }
      lastDesign = area ? undefined : result;
      scope.disabled = true;
      commit(result, design.scopes[area]!.page);
    });

  function valuesOfFields() {
    return controls.map((a) =>
      a instanceof HTMLInputElement && a.type === 'checkbox' ? (a.checked ? 'yes' : '') : a.value,
    );
  }
  function refreshFields() {
    const engine = xfa?.formulas(state);
    const message = el('calculations');
    message.hidden = !engine;
    visibleFields = new Map();
    if (!engine) {
      formView?.update(valuesOfFields(), visibleFields);
      return;
    }
    try {
      const { result, hidden, failed } = engine.run(valuesOfFields());
      visibleFields = hidden;
      for (const [i, a] of controls.entries()) {
        if (engine.calculated.has(i)) a.value = result[i]!;
        a.parentElement!.hidden = hidden.get(i) ?? false;
        a.setAttribute('aria-invalid', String(failed.includes(i)));
      }
      if (failed.length) throw new Error('Check field · ' + state.fields[failed[0]!]!.label);
      message.textContent =
        'Local formulas active · ' +
        engine.calculated.size +
        (engine.calculated.size === 1 ? ' calculated field.' : ' calculated fields.') +
        ' Review totals before saving.';
      btn('save').disabled = false;
    } catch (e) {
      for (const i of engine.calculated.keys()) controls[i]!.value = '';
      message.textContent = (e as Error).message;
      btn('save').disabled = true;
    }
    formView?.update(valuesOfFields(), visibleFields);
  }
  function answers() {
    el('groups').replaceChildren();
    if (xfa)
      for (const [index, g] of xfa.repeats(state).entries()) {
        const bar = document.createElement('div');
        bar.className = 'dc-bar';
        bar.append(g.name + ' · ' + g.count);
        for (const add of [true, false]) {
          const action = document.createElement('button');
          action.textContent = add ? 'Add row' : 'Remove last row';
          action.disabled = !(add ? g.canAdd : g.canRemove);
          action.onclick = () =>
            void run(async () => {
              if (!add && !window.confirm('Remove the last ' + g.name + ' row and its answers?')) {
                status('No rows removed.');
                return;
              }
              const values = valuesOfFields();
              const xml = xfa.updateXfa(state, values, { index, add });
              const result = xfa.exposeXfa(
                await runPdfTask(
                  { composeFile: state.file, xfaEdit: { xml, answers: [], appearances: {} } },
                  signal,
                ),
              );
              rowDrafts.add(result);
              commit(result, 0);
              status('Row count updated. Check the values and apply answers before downloading.');
            });
          bar.append(action);
        }
        el('groups').append(bar);
      }
    controls.length = 0;
    el('answers').replaceChildren();
    el('fill').hidden = !state.fields.length;
    for (const [i, f] of state.fields.entries()) {
      const line = document.createElement('label');
      const a = document.createElement(
        f.kind === 'choice' || f.kind === 'radio'
          ? 'select'
          : f.kind === 'multiline'
            ? 'textarea'
            : 'input',
      );
      if (a instanceof HTMLSelectElement)
        a.replaceChildren(new Option('Select…', ''), ...f.options.map((o) => new Option(o, o)));
      else {
        a.maxLength = f.max;
        a.dir = 'auto';
        a.autocomplete = 'off';
      }
      if (f.kind === 'check' && a instanceof HTMLInputElement) {
        a.type = 'checkbox';
        a.checked = f.value === 'yes';
      } else a.value = f.value;
      a.id = 'dc-field-' + i;
      const computed = xfa?.formulas(state)?.calculated.has(i);
      a.disabled = !!computed || f.readOnly;
      a.required = f.required;
      a.onfocus = () => {
        if (!xfa && page !== f.page) void show(f.page);
      };
      a.oninput = () => {
        answerDirty = true;
        noteChange();
        refreshFields();
      };
      controls.push(a);
      line.append(
        (xfa ? 'Field ' + (i + 1) : 'Page ' + (f.page + 1)) +
          ' · ' +
          f.label +
          (computed ? ' · Calculated' : f.required ? ' *' : ''),
        a,
      );
      el('answers').append(line);
    }
    refreshFields();
  }
  function display(next: ComposeResult, n: number) {
    formView?.close();
    formView = undefined;
    state = next;
    if (state !== lastDesign) {
      input('first').value = '1';
      input('last').value = String(state.sizes.length);
      design = undefined;
      el('scope-label').hidden = el('locked').hidden = true;
      input('repeat').disabled = false;
      lastDesign = undefined;
      input('copy').value = '';
      input('copy').disabled = btn('reflow').disabled = true;
      el('fit').textContent = '';
    }
    btn('design').hidden = !!state.fields.length;
    if (state.fields.length && mode === 'design') setMode('form');
    placementOptions();
    page = Math.min(n, next.sizes.length - 1);
    picker.replaceChildren(
      ...next.sizes.map((_, i) => new Option('Page ' + (i + 1), String(i + 1))),
    );
    el('count').textContent = 'of ' + next.sizes.length;
    for (const id of ['start', 'end']) {
      input(id).max = String(next.sizes.length);
      input(id).value = String(page + 1);
    }
    if (download.href) URL.revokeObjectURL(download.href);
    if (state !== initial) download.href = URL.createObjectURL(next.file);
    download.textContent = 'Download PDF · ' + fileSize(next.file.size);
    answers();
    ready();
    summary();
    void show(page);
    status(
      state === initial
        ? 'Original PDF · Apply changes to preview them.'
        : 'Applied · ' +
            (xfa
              ? 'XFA form'
              : next.sizes.length + (next.sizes.length === 1 ? ' page' : ' pages')) +
            (next.fields.length
              ? ' · ' + next.fields.length + (next.fields.length === 1 ? ' field' : ' fields')
              : ''),
    );
  }
  function commit(result: ComposeResult, n: number) {
    past.push(state);
    future.length = 0;
    while (
      past.length > 1 &&
      (past.length > 10 || past.reduce((a, s) => a + s.file.size, 0) > 50000000)
    )
      past.shift();
    display(result, n);
  }
  function travel(from: ComposeResult[], to: ComposeResult[]) {
    if (!busy && from.length && guard()) {
      to.push(state);
      display(from.pop()!, page);
    }
  }
  btn('undo').onclick = () => travel(past, future);
  btn('redo').onclick = () => travel(future, past);
  const options = () =>
    val('options')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  el('fields').oninput = (e) => {
    if (!el('answers').contains(e.target as Node)) guide();
  };
  input('kind').onchange = () => {
    input('h').value =
      val('kind') === 'multiline' ? '68' : ['check', 'radio'].includes(val('kind')) ? '16' : '26';
    guide();
  };
  btn('add').onclick = () =>
    void run(async () => {
      if (answerDirty) throw new Error('Apply answers before adding a field.');
      const widget: Widget = {
        page,
        name: val('name').trim(),
        required: input('required').checked,
        kind: val('kind') as Widget['kind'],
        choices: options(),
        x: num('x'),
        y: num('y'),
        w: num('w'),
        h: num('h'),
      };
      const result = await runPdfTask({ composeFile: state.file, widget }, signal);
      input('name').value = '';
      input('y').value = String(
        widget.y + (widget.h + 6) * (widget.kind === 'radio' ? widget.choices.length : 1) + 6,
      );
      commit(result, page);
    });
  btn('save').onclick = () =>
    void run(async () => {
      const values = valuesOfFields();
      const appearances: Record<number, Blob> = {};
      for (const [i, f] of state.fields.entries()) {
        if (!controls[i]!.parentElement!.hidden && !f.readOnly && f.required && !values[i]!.trim())
          throw new Error('Complete the required field “' + f.label + '”.');
        if (
          (f.kind === 'text' || f.kind === 'multiline') &&
          (!xfa || !!state.xfa?.widgets) &&
          values[i] !== f.value &&
          needsScript(values[i]!)
        )
          appearances[i] = await glyphs(f, values[i]!);
      }
      if (xfa) {
        const result = xfa.exposeXfa(
          await runPdfTask(
            {
              composeFile: state.file,
              xfaEdit: { xml: xfa.updateXfa(state, values), answers: values, appearances },
            },
            signal,
          ),
        );
        if (
          result.fields.length !== values.length ||
          result.fields.some((f, i) => f.value !== values[i])
        )
          throw new Error('The XFA answers could not be verified. Keep the original.');
        commit(result, page);
        return;
      }
      const { blob } = await runPdfTask(
        { formFile: state.file, answers: values, appearances },
        signal,
      );
      if (!blob) throw new Error('Could not fill this form.');
      commit(
        await runPdfTask(
          { composeFile: new File([blob], 'filled.pdf', { type: 'application/pdf' }) },
          signal,
        ),
        page,
      );
    });

  function choose(r: number, c: number) {
    const parent = above(r, c);
    if (parent) {
      r = parent.r;
      c = parent.c;
    }
    const merged = spans.get(grid.rows[r]!);
    if (merged) for (const [from, length] of merged) if (c > from && c < from + length) c = from;
    const width = merged?.get(c) ?? 1;
    const depth = down.get(grid.rows[r]!)?.get(c) ?? 1;
    btn('merge').disabled =
      c + width >= grid.weights.length ||
      depth > 1 ||
      !!above(r, c + width) ||
      !!down.get(grid.rows[r]!)?.has(c + width);
    btn('deeper').disabled = r + depth >= grid.rows.length;
    btn('split').disabled = width === 1 && depth === 1;
    row = r;
    col = c;
    el('selected').textContent = 'Row ' + (row + 1) + ' · Col ' + (col + 1);
    input('weight').value = String(grid.weights[c]);
    input('column').value = grid.align[c]!;
    for (const id of ['up', 'down', 'left', 'right', 'dropRow', 'dropCol', 'row', 'col'])
      btn(id).disabled = (
        {
          up: r === 0,
          down: r === grid.rows.length - 1,
          left: c === 0,
          right: c === grid.weights.length - 1,
          dropRow: grid.rows.length === 1,
          dropCol: grid.weights.length === 1,
          row: grid.rows.length >= 200,
          col: grid.weights.length >= 12,
        } as Record<string, boolean>
      )[id]!;
  }
  function unmerge() {
    if (!spans.size && !down.size) return true;
    if (
      !window.confirm('Split merged cells before changing the table? All cell text will be kept.')
    )
      return false;
    spans.clear();
    down.clear();
    return true;
  }
  for (const op of ['merge', 'deeper', 'split', 'asc', 'desc'])
    btn(op).onclick = () => {
      const r = grid.rows[row]!;
      if (op === 'asc' || op === 'desc') {
        if (down.size && !unmerge()) return;
        const first = input('head').checked ? 1 : 0;
        const rest = grid.rows.slice(first);
        const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
        rest.sort((a, b) => collator.compare(a[col]!, b[col]!) * (op === 'asc' ? 1 : -1));
        grid.rows.splice(first, rest.length, ...rest);
        row = grid.rows.indexOf(r);
      } else {
        const cells = spans.get(r) ?? new Map<number, number>();
        const right = col + (cells.get(col) ?? 1);
        if (op === 'merge') {
          if (r[right]) {
            status('Move the text from the cell on the right before merging.');
            return;
          }
          cells.set(col, right - col + (cells.get(right) ?? 1));
          cells.delete(right);
        } else if (op === 'deeper') {
          const depths = down.get(r) ?? new Map<number, number>();
          const d = depths.get(col) ?? 1;
          const next = grid.rows[row + d]!;
          for (let k = col; k < right; k++)
            if (next[k] || above(row + d, k) || spans.get(next)?.has(k) || down.get(next)?.has(k)) {
              status(
                'Merge down needs empty, separate cells below. Move their text or split them first.',
              );
              return;
            }
          depths.set(col, d + 1);
          down.set(r, depths);
        } else {
          cells.delete(col);
          const depths = down.get(r);
          depths?.delete(col);
          if (!depths?.size) down.delete(r);
        }
        if (cells.size) spans.set(r, cells);
        else spans.delete(r);
      }
      gridView(true);
      summary();
      noteChange();
    };
  function gridView(focus = false) {
    const table = document.createElement('table');
    table.setAttribute('aria-label', 'Editable table');
    for (const [i, r] of grid.rows.entries()) {
      const tr = table.insertRow();
      let skip = 0;
      for (const [j, v] of r.entries()) {
        if (j < skip || above(i, j)) continue;
        const span = spans.get(r)?.get(j) ?? 1;
        skip = j + span;
        const a = document.createElement('input');
        a.dataset['column'] = String(j);
        a.value = v;
        a.autocomplete = 'off';
        a.dir = 'auto';
        a.maxLength = 4000;
        a.setAttribute('aria-label', 'Row ' + (i + 1) + ' column ' + (j + 1));
        a.onfocus = () => choose(i, j);
        a.oninput = () => {
          r[j] = a.value;
        };
        a.onpaste = (e) => {
          const raw = e.clipboardData?.getData('text/plain');
          if (!raw || !/[\t\n]/.test(raw.trim())) return;
          e.preventDefault();
          try {
            const values = parseGrid(raw);
            if (!i && !j && grid.rows.every((line) => line.every((s) => !s))) {
              init(values);
              noteChange();
              summary();
              return;
            }
            if (i + values.length > 200 || j + values[0]!.length > 12)
              throw new Error('Paste a smaller table.');
            if (!unmerge()) return;
            while (grid.weights.length < j + values[0]!.length) addColumn(grid.weights.length);
            while (grid.rows.length < i + values.length) grid.rows.push(grid.weights.map(() => ''));
            values.forEach((line, n) =>
              line.forEach((s, m) => {
                grid.rows[i + n]![j + m] = s;
              }),
            );
            gridView();
            noteChange();
            summary();
          } catch (err) {
            status((err as Error).message);
          }
        };
        const cell = tr.insertCell();
        cell.colSpan = span;
        cell.rowSpan = down.get(r)?.get(j) ?? 1;
        cell.append(a);
      }
    }
    el('cells').replaceChildren(table);
    choose(row, col);
    if (focus)
      table.rows[row]!.querySelector<HTMLInputElement>('input[data-column="' + col + '"]')!.focus();
  }
  function init(rows: string[][]) {
    spans.clear();
    down.clear();
    grid.rows = rows;
    grid.weights = rows[0]!.map(() => 1);
    grid.align = rows[0]!.map(() => 'auto');
    row = col = 0;
    gridView();
  }
  function addColumn(i: number) {
    grid.weights.splice(i, 0, 1);
    grid.align.splice(i, 0, 'auto');
    grid.rows.forEach((r) => r.splice(i, 0, ''));
  }
  function move<T>(a: T[], i: number, j: number) {
    a.splice(j, 0, a.splice(i, 1)[0]!);
  }
  for (const op of ['up', 'down', 'left', 'right', 'row', 'col', 'dropRow', 'dropCol'])
    btn(op).onclick = () => {
      if ((down.size || ['col', 'dropCol', 'left', 'right'].includes(op)) && !unmerge()) return;
      if (op === 'row')
        grid.rows.splice(
          ++row,
          0,
          grid.weights.map(() => ''),
        );
      if (op === 'col') addColumn(++col);
      if (op === 'dropRow') {
        spans.delete(grid.rows[row]!);
        grid.rows.splice(row, 1);
        row = Math.min(row, grid.rows.length - 1);
      }
      if (op === 'dropCol') {
        for (const a of [...grid.rows, grid.weights, grid.align]) a.splice(col, 1);
        col = Math.min(col, grid.weights.length - 1);
      }
      if (op === 'up' || op === 'down') {
        const n = row + (op === 'up' ? -1 : 1);
        move(grid.rows, row, n);
        row = n;
      }
      if (op === 'left' || op === 'right') {
        const n = col + (op === 'left' ? -1 : 1);
        move(grid.weights, col, n);
        move(grid.align, col, n);
        for (const r of grid.rows) move(r, col, n);
        col = n;
      }
      gridView(true);
      summary();
      noteChange();
    };
  input('weight').oninput = () => {
    grid.weights[col] = num('weight');
  };
  input('column').oninput = () => {
    grid.align[col] = val('column') as Alignment;
  };
  function range() {
    const a = num('start') - 1,
      b = num('end');
    if (!(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a < b && b <= state.sizes.length))
      throw new Error('Choose valid start and end pages.');
    return { a, b };
  }
  btn('load').onclick = () =>
    void run(async () => {
      const { a, b } = range();
      if (mode === 'table') {
        const { combineTables, detectTables } = await import('../core/pdf-tables');
        const pages = Array.from({ length: b - a }, (_, i) => sheets(a + i));
        const scans = detect.value
          ? (
              await (
                await import('./ocr')
              ).recognize([state.file], pages, detect.value, signal, status, true)
            ).positions
          : undefined;
        const tables: import('../core/pdf-tables').Detected[] = [];
        const names: string[] = [];
        await renderPdf(
          [state.file],
          pages,
          scans ? 'ocr' : 'scanEdit',
          signal,
          (i) => status('Detecting tables on page ' + (a + i + 1) + '…'),
          1,
          'png',
          async (canvas, i, _w, _h, words) => {
            const { width, height } = canvas;
            const raw = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
            const gray = new Uint8Array(width * height);
            for (let p = 0; p < gray.length; p++)
              gray[p] = (raw[4 * p]! + raw[4 * p + 1]! + raw[4 * p + 2]!) / 3;
            for (const t of detectTables(scans?.[i] ?? words, gray, width, height)) {
              tables.push(t);
              names.push(
                'Page ' +
                  (a + i + 1) +
                  ' · ' +
                  t.rows.length +
                  ' rows · ' +
                  t.weights.length +
                  ' columns',
              );
            }
            canvas.width = canvas.height = 0;
          },
        );
        const pick = el<HTMLSelectElement>('pick');
        const compatible =
          tables.every((t) => t.weights.length === tables[0]?.weights.length) &&
          tables.length <= pages.length;
        pick.replaceChildren(...names.map((n, i) => new Option(n, String(i))));
        if (compatible && tables.length > 1)
          pick.add(new Option('Join tables across pages', 'all'));
        el('pickLabel').hidden = tables.length < 2;
        function useTable() {
          const t = combineTables(
            pick.value === 'all' || !pick.value ? tables : [tables[Number(pick.value)]!],
          );
          init(t.rows);
          grid.weights = t.weights;
          for (const [r, c, n] of t.down) {
            const line = t.rows[r]!,
              depths = down.get(line) ?? new Map<number, number>();
            depths.set(c, n);
            down.set(line, depths);
          }
          for (const [r, c, n] of t.spans) {
            const row = t.rows[r]!,
              map = spans.get(row) ?? new Map<number, number>();
            map.set(c, n);
            spans.set(row, map);
          }
          gridView();
          void show(a);
          if (val('place') === 'update') placement.value = 'after';
          summary();
          noteChange();
          status(
            t.method +
              ' · ' +
              t.rows.length +
              ' rows · ' +
              t.weights.length +
              ' columns · Review before applying.',
          );
        }
        if (compatible && tables.length > 1) pick.value = 'all';
        pick.onchange = () => {
          try {
            useTable();
          } catch (e) {
            status((e as Error).message);
          }
        };
        useTable();
        return;
      }
      const result = await renderPdf(
        [state.file],
        Array.from({ length: b - a }, (_, i) => sheets(i + a)),
        'pdfWord',
        signal,
        () => {},
      );
      const raw = result.pageText?.join('\n') ?? '';
      if (!raw.trim() || raw.length > 60000)
        throw new Error('Choose a shorter range with selectable text. Use OCR first for scans.');
      input('body').value = raw;
      if (val('place') === 'update') placement.value = 'after';
      summary();
      noteChange();
    });
  btn('join').onclick = () => {
    input('body').value = val('body').replace(/([^\n])\n(?=[^\n])/g, '$1 ');
    summary();
    noteChange();
  };
  const ctx = document.createElement('canvas').getContext('2d')!;
  function plan(): Section {
    const place = val('place'),
      updating = place === 'update' ? latest : undefined;
    const { a, b } = range();
    const overlay = updating?.overlay ?? place === 'over';
    const s = state.sizes[updating?.start ?? a]!;
    const layout: Layout = {
      width: s.width,
      height: s.height,
      size: num('size'),
      margin: num('margin'),
      leading: Number(val('step')),
      align: val('align') as Alignment,
    };
    if (overlay && s.rotated) throw new Error('Use insert mode for a rotated page.');
    grid.header = input('head').checked;
    grid.stripes = input('stripes').checked;
    const pages = paginate(
      mode === 'table' ? grid : val('body'),
      layout,
      (t, bold) => {
        ctx.font = textFont(bold ? 'Helvetica-Bold' : 'Helvetica', 128);
        return ((ctx.measureText(t).width * layout.size) / 128) * 1.015;
      },
      overlay ? num('top') : layout.margin,
    );
    return {
      layout,
      pages,
      overlay,
      start: updating?.start ?? (place === 'after' ? a + 1 : a),
      remove: updating?.remove ?? (place === 'replace' ? b - a : 0),
    };
  }
  function summary() {
    const update = val('place') === 'update' ? latest : undefined;
    el('topLabel').hidden = !update?.overlay && val('place') !== 'over';
    btn('apply').textContent =
      (update ? 'Update ' : 'Apply ') + (mode === 'table' ? 'table' : 'reflow');
    el('warning').textContent = update
      ? 'The last layout grows or shrinks with your edits. Other pages stay intact.'
      : val('place') === 'replace'
        ? 'Replaces entire pages, including images and formatting. Review before download.'
        : val('place') === 'over'
          ? 'Click a blank area in the preview to set the first line. Content may overlap existing text.'
          : 'Existing pages stay intact.';
    if (mode === 'form' || mode === 'design') return;
    try {
      const p = plan();
      el('summary').textContent =
        p.pages.length +
        ' layout pages · ' +
        ((update?.source ?? state).sizes.length + p.pages.length - p.remove - Number(p.overlay)) +
        ' pages in PDF';
      btn('apply').disabled = false;
    } catch (e) {
      el('summary').textContent = (e as Error).message;
      btn('apply').disabled = true;
    }
  }
  let timer = 0;
  el('print').oninput = (event) => {
    if (
      (event.target === input('start') || event.target === input('end')) &&
      val('place') === 'update'
    )
      placement.value = 'after';
    if (event.target === input('start') && num('start') > num('end'))
      input('end').value = val('start');
    noteChange();
    window.clearTimeout(timer);
    timer = window.setTimeout(summary, 120);
  };
  btn('apply').onclick = () =>
    void run(async () => {
      if (answerDirty) throw new Error('Apply answers before changing the page layout.');
      const section = plan();
      if (
        section.remove &&
        val('place') !== 'update' &&
        !window.confirm(
          'Replace entire pages ' +
            val('start') +
            ' to ' +
            val('end') +
            ' with this layout? Other content on those pages will be removed.',
        )
      ) {
        status('Replacement cancelled.');
        return;
      }
      let total = 0,
        runs = 0;
      for (const p of section.pages)
        for (const l of p.lines)
          if (needsScript(l.text)) {
            if (++runs % 8 === 0) {
              await new Promise((resolve) => setTimeout(resolve, 0));
              signal.throwIfAborted();
            }
            l.script = scriptLine(l.text, l.bold ? 'Helvetica-Bold' : 'Helvetica');
            total += l.script.mask.length;
            if (total > 24000000) throw new Error('Use a shorter section of multilingual text.');
          }
      const source = val('place') === 'update' && latest ? latest.source : state;
      const result = await runPdfTask({ composeFile: source.file, section }, signal);
      latest = {
        result,
        source,
        mode,
        start: section.start,
        remove: section.remove,
        overlay: section.overlay,
      };
      commit(result, section.start);
    });
  init([
    ['', '', ''],
    ['', '', ''],
    ['', '', ''],
  ]);
  document.getElementById('ink-panel')!.closest('.pages-layout')!.append(dialog);
  try {
    dialog.show();
    dialog.onkeydown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) btn('close').click();
    };
    const launcher = document.getElementById('ink-layout')!;
    setMode(initial.fields.length ? 'form' : (launcher.dataset.start ?? 'flow'));
    delete launcher.dataset.start;
    display(initial, page);
    if (text) {
      input('body').value = text;
      summary();
      noteChange();
      input('body').focus();
    }
    await new Promise<void>((resolve) => {
      const close = () => {
        if (
          !saved &&
          (dirty || state !== initial) &&
          !window.confirm('Close the document editor? Download or keep changes first.')
        )
          return;
        dialog.close();
      };
      dialog.oncancel = (e) => {
        e.preventDefault();
        close();
      };
      btn('close').onclick = close;
      btn('keep').onclick = () => {
        if (
          !busy &&
          !dirty &&
          !state.fields.length &&
          window.confirm(
            'Continue with this PDF? Earlier edits become page content and the undo history resets.',
          )
        ) {
          saved = state;
          close();
        }
      };
      dialog.onclose = () => resolve();
      signal.addEventListener('abort', () => dialog.close(), { once: true });
    });
    return saved;
  } finally {
    preview?.abort();
    formView?.close();
    window.clearTimeout(timer);
    if (img.src) URL.revokeObjectURL(img.src);
    if (download.href) URL.revokeObjectURL(download.href);
    dialog.remove();
  }
}
