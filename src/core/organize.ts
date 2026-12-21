import { maxPdfPages, type Sheet } from './pdf-pages';

export type GroupEdit = 'left' | 'flip' | 'reverse' | 'copy' | 'keep';

export function editGroup(pages: Sheet[], selected: ReadonlySet<Sheet>, edit: GroupEdit) {
  const group = pages.filter((p) => selected.has(p));
  if (!group.length) throw new Error('Select at least one page.');
  if (edit === 'keep') return group;
  if (edit === 'copy') {
    if (pages.length + group.length > maxPdfPages) throw new Error('Too many pages to duplicate.');
    const end = pages.indexOf(group[group.length - 1]!) + 1;
    return [...pages.slice(0, end), ...structuredClone(group), ...pages.slice(end)];
  }
  if (edit === 'reverse') return pages.map((p) => (selected.has(p) ? group.pop()! : p));
  const delta = edit === 'left' ? 270 : 180;
  return pages.map((p) => (selected.has(p) ? { ...p, turn: (p.turn + delta) % 360 } : p));
}

export function positionList(positions: number[]) {
  const ranges: string[] = [];
  for (let i = 0; i < positions.length; i++) {
    const first = positions[i]!;
    while (positions[i + 1] === positions[i]! + 1) i++;
    const last = positions[i]!;
    ranges.push(first === last ? String(first) : first + '-' + last);
  }
  return ranges.join(', ');
}
