export const calculations = {
  of: ['Percentage of a number', 'Percentage (%)', 'Number', '15', '200'],
  share: ['What percent is it?', 'Part or marks scored', 'Total or maximum marks', '425', '500'],
  change: ['Percentage change', 'Original value', 'New value', '80', '100'],
  increase: ['Increase by a percentage', 'Original value', 'Increase (%)', '200', '15'],
  decrease: ['Discount or decrease', 'Original value', 'Discount (%)', '800', '20'],
} as const;
export type Calculation = keyof typeof calculations;

// Keep decimal arithmetic exact until the final division.
const scale = 1000000n;
function parse(value: string) {
  const match = /^([+-]?)(\d{0,15})(?:\.(\d{0,6}))?$/.exec(value.trim());
  if (!match || !(match[2] || match[3])) return null;
  return BigInt(match[2] + (match[3] ?? '').padEnd(6, '0')) * (match[1] === '-' ? -1n : 1n);
}
function display(n: bigint, d: bigint) {
  const sign = n < 0n !== d < 0n ? '-' : '';
  const a = n < 0n ? -n : n;
  const b = d < 0n ? -d : d;
  const rounded = (a * 100000000n + b / 2n) / b;
  if (a && !rounded) return sign ? '> -0.00000001' : '< 0.00000001';
  return (
    sign +
    String(rounded)
      .padStart(9, '0')
      .replace(/(.{8})$/, '.$1')
      .replace(/\.?0+$/, '')
  );
}
export function percentage(mode: Calculation, first: string, second: string) {
  const a = parse(first),
    b = parse(second);
  if (a === null || b === null)
    return {
      field: a === null ? 0 : 1,
      error: 'Use up to 15 whole digits and 6 decimal places, without commas.',
    };
  const x = display(a, scale),
    y = display(b, scale);
  const hundred = 100n * scale;
  if (mode === 'share') {
    if (!b) return { field: 1, error: 'The total cannot be zero.' };
    return { value: display(a * 100n, b) + '%', formula: x + ' ÷ ' + y + ' × 100' };
  }
  if (mode === 'change') {
    if (!a)
      return { field: 0, error: 'Percentage change is undefined when the original value is zero.' };
    return {
      value: display((b - a) * 100n, a) + '%',
      formula: '(' + y + ' − ' + x + ') ÷ ' + x + ' × 100',
      detail: 'Difference in value ' + display(b - a, scale),
    };
  }
  if (mode === 'of')
    return { value: display(a * b, scale * hundred), formula: x + ' ÷ 100 × ' + y };
  const add = mode === 'increase';
  return {
    value: display(a * (add ? hundred + b : hundred - b), scale * hundred),
    formula: x + ' × (1 ' + (add ? '+' : '−') + ' ' + y + ' ÷ 100)',
    detail: (add ? 'Amount added ' : 'Amount deducted ') + display(a * b, scale * hundred),
  };
}
