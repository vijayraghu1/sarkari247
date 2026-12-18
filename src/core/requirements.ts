import { byteLimit } from './byte-limit';
export type Facts = { bytes: number; format: string; width: number; height: number };
export type Rules = {
  maximum: string;
  unit: number;
  format: string;
  width: string;
  height: string;
};
export function requirementReport(file: Facts, rules: Rules) {
  const maximum = byteLimit(Number(rules.maximum), rules.unit);
  const pixels = (input: string, actual: number) => {
    if (!input) return 'Skipped';
    const n = Number(input);
    if (!Number.isSafeInteger(n) || n < 1) return 'Invalid';
    return !actual ? 'Unknown' : n === actual ? 'Pass' : 'Fail';
  };
  const size = !rules.maximum
    ? 'Skipped'
    : maximum === null
      ? 'Invalid'
      : file.bytes <= maximum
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
      status: pixels(rules.width, file.width),
    },
    {
      label: 'Height',
      actual: file.height ? file.height + ' px' : 'Unavailable',
      status: pixels(rules.height, file.height),
    },
  ];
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
