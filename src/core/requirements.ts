import { byteLimit } from './byte-limit';
export type Facts = {
  dpi?: number | undefined;
  bytes: number;
  format: string;
  width: number;
  height: number;
};
export type Rules = {
  minimum?: string;
  dpi?: string;
  maxWidth?: string;
  maxHeight?: string;
  maximum: string;
  unit: number;
  format: string;
  width: string;
  height: string;
};
export function requirementReport(file: Facts, rules: Rules) {
  const maximum = byteLimit(Number(rules.maximum), rules.unit);
  const minimum = byteLimit(Number(rules.minimum), rules.unit);
  const pixels = (input: string, actual: number, upper = '') => {
    if (upper) {
      const low = Number(input || 1),
        high = Number(upper);
      if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || low < 1 || low > high)
        return 'Invalid';
      return !actual ? 'Unknown' : actual >= low && actual <= high ? 'Pass' : 'Fail';
    }
    if (!input) return 'Skipped';
    const n = Number(input);
    if (!Number.isSafeInteger(n) || n < 1) return 'Invalid';
    return !actual ? 'Unknown' : n === actual ? 'Pass' : 'Fail';
  };
  const size =
    !rules.maximum && !rules.minimum
      ? 'Skipped'
      : (rules.maximum && maximum === null) ||
          (rules.minimum && minimum === null) ||
          (minimum ?? 0) > (maximum ?? Infinity)
        ? 'Invalid'
        : file.bytes <= (maximum ?? Infinity) && file.bytes >= (minimum ?? 0)
          ? 'Pass'
          : 'Fail';
  const format = !rules.format
    ? 'Skipped'
    : !file.format
      ? 'Unknown'
      : file.format === rules.format
        ? 'Pass'
        : 'Fail';
  const rows = [
    { label: 'Size', actual: file.bytes.toLocaleString('en-US') + ' bytes', status: size },
    {
      label: 'Format',
      actual: file.format === 'PDF' ? 'PDF signature' : file.format || 'Unverified',
      status: format,
    },
    {
      label: 'Width',
      actual: file.width ? file.width + ' px' : 'Unavailable',
      status: pixels(rules.width, file.width, rules.maxWidth),
    },
    {
      label: 'Height',
      actual: file.height ? file.height + ' px' : 'Unavailable',
      status: pixels(rules.height, file.height, rules.maxHeight),
    },
  ];
  if (rules.dpi)
    rows.push({
      label: 'JPEG DPI',
      actual: file.dpi ? String(file.dpi) : 'Unavailable',
      status: pixels(rules.dpi, file.dpi ?? 0),
    });
  const active = rows.filter((row) => row.status !== 'Skipped');
  const invalid = active.some((row) => row.status === 'Invalid');
  const passed = active.filter((row) => row.status === 'Pass').length;
  return { rows, maximum, invalid, passed, count: active.length, format, size };
}
export async function pdfSignature(file: Blob) {
  if (file.size < 16) return false;
  const head = await file.slice(0, 10).text();
  if (!/^%PDF-[12]\.\d[\r\n]/.test(head)) return false;
  return /%%EOF\s*$/.test(await file.slice(-1024).text());
}
