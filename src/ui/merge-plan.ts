import { mergeOrder, pageList, sourceSelection, type MergeOrder } from '../core/merge-plan';
import type { Sheet } from '../core/pdf-pages';

export function editMerge(
  files: File[],
  counts: WeakMap<File, number>,
  pages: Sheet[],
  apply: (sheets: Sheet[]) => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(name: string) =>
    document.getElementById('merge-' + name) as T;
  const dialog = get<HTMLDialogElement>('dialog'),
    order = get<HTMLSelectElement>('order'),
    submit = get<HTMLButtonElement>('apply'),
    preview = get('preview'),
    status = get('status');
  const fields = files.map((file, i) => {
    const row = document.createElement('div'),
      label = document.createElement('label'),
      name = document.createElement('bdi'),
      input = document.createElement('input'),
      tools = document.createElement('div'),
      error = document.createElement('small');
    row.className = 'merge-source';
    const count = counts.get(file)!;
    input.id = 'merge-source-' + i;
    input.type = 'text';
    input.autocomplete = 'off';
    input.maxLength = 2000;
    input.spellcheck = false;
    label.htmlFor = input.id;
    name.textContent = file.name;
    label.append(
      'File ' + (i + 1) + ' · ',
      name,
      ' · ' + count + (count === 1 ? ' page' : ' pages'),
    );
    const current = pages.filter((p) => p.file === i).map((p) => p.index);
    input.value = pageList(current);
    input.placeholder = 'e.g. 1-3, 5';
    error.id = input.id + '-error';
    input.setAttribute('aria-describedby', error.id);
    const all = Array.from({ length: count }, (_, n) => n);
    tools.className = 'merge-tools';
    for (const [title, indices] of [
      ['All', all],
      ['Odd', all.filter((n) => n % 2 === 0)],
      ['Even', all.filter((n) => n % 2 === 1)],
    ] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.setAttribute('aria-label', title + ' pages from file ' + (i + 1));
      button.disabled = !indices.length;
      button.onclick = () => {
        input.value = pageList(indices);
        update();
      };
      tools.append(button);
    }
    input.oninput = update;
    row.append(label, input, tools, error);
    return { input, row, error, count };
  });
  let draft: Sheet[] = [];
  function update() {
    preview.replaceChildren();
    submit.disabled = true;
    const groups = fields.map(({ input, count, error }, i) => {
      try {
        const group = sourceSelection(pages, i, count, input.value);
        input.removeAttribute('aria-invalid');
        error.textContent = '';
        return group;
      } catch (e) {
        error.textContent = (e as Error).message;
        input.setAttribute('aria-invalid', 'true');
        return [];
      }
    });
    try {
      draft = mergeOrder(groups, order.value as MergeOrder);
      const extra = order.value !== 'files' && groups[0]!.length !== groups[1]!.length;
      status.textContent =
        draft.length +
        (draft.length === 1 ? ' page' : ' pages') +
        (extra ? ' · Unpaired pages go at the end.' : '');
      for (const p of draft.slice(0, 8)) {
        const chip = document.createElement('span');
        chip.textContent = 'F' + (p.file + 1) + ' · p' + (p.index + 1);
        chip.title = 'File ' + (p.file + 1) + ', page ' + (p.index + 1);
        preview.append(chip);
      }
      if (draft.length > 8) preview.append('+' + (draft.length - 8) + ' more');
      submit.disabled = false;
    } catch (e) {
      status.textContent = (e as Error).message;
    }
  }
  get('sources').replaceChildren(...fields.map((f) => f.row));
  get('order-wrap').hidden = files.length !== 2;
  order.value = 'files';
  if (files.length === 2) {
    const groups = [0, 1].map((i) => pages.filter((p) => p.file === i));
    if (
      groups.every((g) => g.length) &&
      pages.some((p, i) => i > 0 && p.file < pages[i - 1]!.file) &&
      mergeOrder(groups, 'alternate').every((p, i) => p === pages[i])
    )
      order.value = 'alternate';
  }
  order.onchange = update;
  get('dismiss').onclick = () => dialog.close();
  submit.onclick = () => {
    update();
    if (submit.disabled) return;
    dialog.close();
    apply(draft);
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    get('sources').replaceChildren();
    preview.replaceChildren();
    submit.onclick = order.onchange = dialog.onclose = null;
  };
  update();
  dialog.showModal();
  dialog.scrollTop = 0;
}
