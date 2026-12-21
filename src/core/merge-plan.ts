import { maxPdfPages, pageNumbers, type Sheet } from './pdf-pages';

export type MergeOrder = 'files' | 'alternate' | 'backs';

export function pageList(indices: number[]) {
  const ranges: string[] = [];
  for (let i = 0; i < indices.length; i++) {
    const first = indices[i]!;
    while (indices[i + 1] === indices[i]! + 1) i++;
    ranges.push(first === indices[i] ? String(first + 1) : first + 1 + '-' + (indices[i]! + 1));
  }
  return ranges.join(', ');
}

// A repeated source page can have different rotation or draft marks on each copy.
export function sourceSelection(current: Sheet[], file: number, count: number, input: string) {
  if (!input.trim()) throw new Error('Choose at least one page or use All.');
  if (input.length > 2000) throw new Error('Shorten the page list using ranges.');
  const copies = new Map<number, Sheet[]>();
  for (const sheet of current) {
    if (sheet.file !== file) continue;
    const group = copies.get(sheet.index) ?? [];
    group.push(sheet);
    copies.set(sheet.index, group);
  }
  const chosen: Sheet[] = [];
  for (const part of input.split(',')) {
    if (!part.trim()) throw new Error('Enter a page after each comma.');
    for (const index of pageNumbers(part, count)) {
      if (chosen.length >= maxPdfPages) throw new Error('Choose up to ' + maxPdfPages + ' pages.');
      const group = copies.get(index);
      const old = group?.length === 1 ? group[0] : group?.shift();
      chosen.push(old ? { ...old } : { file, index, turn: 0 });
    }
  }
  return chosen;
}

export function mergeOrder(groups: Sheet[][], order: MergeOrder) {
  if (groups.some((group) => !group.length))
    throw new Error('Choose pages from every listed file.');
  if (groups.reduce((n, g) => n + g.length, 0) > maxPdfPages)
    throw new Error('Choose up to ' + maxPdfPages + ' pages in total.');
  if (order === 'files') return groups.flat();
  if (groups.length !== 2) throw new Error('Alternating pages requires two PDFs.');
  const first = groups[0]!,
    second = order === 'backs' ? [...groups[1]!].reverse() : groups[1]!;
  const result: Sheet[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i++) {
    if (first[i]) result.push(first[i]!);
    if (second[i]) result.push(second[i]!);
  }
  return result;
}
