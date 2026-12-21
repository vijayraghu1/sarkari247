import { maxPdfPages, pageNumbers } from './pdf-pages';

export type SplitMode = 'single' | 'pages' | 'fixed' | 'ranges';

// Partition the selected sequence, not the source PDF. Ranges can be out of order.
export function splitPlan(input: string, count: number, mode: SplitMode, step: number) {
  const selected = pageNumbers(input, count);
  if (!selected.length) throw new Error('Choose a PDF first.');
  if (mode === 'ranges' && input.trim()) {
    return { selected, lengths: input.split(',').map((part) => pageNumbers(part, count).length) };
  }
  const size = mode === 'fixed' ? step : mode === 'pages' ? 1 : selected.length;
  if (!Number.isInteger(size) || size < 1 || size > maxPdfPages)
    throw new Error('Enter a whole number from 1 to ' + maxPdfPages + '.');
  const lengths: number[] = [];
  for (let i = 0; i < selected.length; i += size) lengths.push(Math.min(size, selected.length - i));
  return { selected, lengths };
}
