import { maxPdfPages, pageNumbers, type Sheet } from '../core/pdf-pages';
import { editGroup, positionList, type GroupEdit } from '../core/organize';

export function attachOrganizer(
  chosen: Set<Sheet>,
  selection: () => void,
  commit: (next: Sheet[]) => void,
) {
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById(id) as T;
  const input = el<HTMLInputElement>('org-range');
  const grid = el('pages-grid');
  const panel = el('organizer');
  const error = el('org-error');
  const actions: GroupEdit[] = ['left', 'flip', 'copy', 'keep', 'reverse'];
  let pages: Sheet[] = [];
  let anchor = -1;
  function clearError() {
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  }
  function sync() {
    if (!pages.length) return;
    clearError();
    const n = chosen.size;
    const count = pages.length;
    const full = n + count > maxPdfPages;
    input.value = positionList(pages.flatMap((p, i) => (chosen.has(p) ? [i + 1] : [])));
    el('org-count').textContent = n + ' of ' + count + ' selected';
    el('org-copy').disabled = full;
    el('org-keep').disabled = n === count;
    el('org-reverse').disabled = n < 2;
    el('org-note').textContent = full
      ? 'Duplicating this group would exceed ' + maxPdfPages + ' pages.'
      : 'Save PDF includes all remaining pages. Use Keep only to discard the rest.';
  }
  function select(match: (p: Sheet, i: number) => boolean) {
    const next = pages.filter(match);
    chosen.clear();
    for (const p of next) chosen.add(p);
    grid.querySelectorAll('input').forEach((box, i) => (box.checked = chosen.has(pages[i]!)));
    anchor = -1;
    selection();
  }
  el('org-all').onclick = () => select(() => true);
  el('org-odd').onclick = () => select((_, i) => i % 2 === 0);
  el('org-even').onclick = () => select((_, i) => i % 2 === 1);
  el('org-invert').onclick = () => select((p) => !chosen.has(p));
  input.oninput = () => {
    clearError();
    if (!chosen.size) return;
    // Do not apply a group action to the previous selection while a new range is pending.
    const { value, selectionStart, selectionEnd } = input;
    select(() => false);
    input.value = value;
    input.setSelectionRange(selectionStart, selectionEnd);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') el('org-select').click();
  };
  el('org-select').onclick = () => {
    try {
      if (!input.value.trim()) throw new Error('Enter page numbers or choose All.');
      const indices = new Set(pageNumbers(input.value, pages.length));
      select((_, i) => indices.has(i));
    } catch (e) {
      error.textContent = (e as Error).message;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  };
  for (const action of actions)
    el('org-' + action).onclick = () => commit(editGroup(pages, chosen, action));
  grid.addEventListener('click', (e) => {
    if (
      !pages.length ||
      !(e.target instanceof HTMLImageElement || e.target instanceof HTMLInputElement)
    )
      return;
    const row = e.target.closest('li')!;
    const i = Array.from(grid.children).indexOf(row);
    const box = row.querySelector('input')!;
    const check = e.target === box ? box.checked : !box.checked;
    if (e.shiftKey && anchor >= 0) {
      const start = Math.min(i, anchor),
        end = Math.max(i, anchor);
      select((p, j) => (j >= start && j <= end ? check : chosen.has(p)));
    } else if (e.target !== box) box.click();
    anchor = i;
  });
  function render(current: Sheet[]) {
    pages = current;
    anchor = -1;
    panel.hidden = !pages.length;
    for (const action of [...actions, 'note']) el('org-' + action).hidden = panel.hidden;
    el('pages-turn').textContent = panel.hidden ? 'Rotate' : '↷ Right 90°';
    el('org-even').disabled = pages.length < 2;
    input.value = '';
    clearError();
    sync();
  }
  return { sync, render };
}
