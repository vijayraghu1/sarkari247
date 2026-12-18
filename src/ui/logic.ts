export function matches(query: string, haystack: string) {
  const normalized = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9%]+/g, ' ')
      .trim();
  if (!query.trim()) return true;
  const term = normalized(query);
  return term !== '' && term.split(' ').every((word) => normalized(haystack).includes(word));
}
export function fileSize(bytes: number) {
  const mb = bytes >= 1_000_000;
  const value = bytes / (mb ? 1_000_000 : 1000);
  return (
    value.toLocaleString('en-US', { maximumFractionDigits: mb ? 2 : 3 }) + (mb ? ' MB' : ' KB')
  );
}
export { byteLimit } from '../core/byte-limit';
export function storedIds(raw: string | null, allowed: string[]) {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(list)) return allowed.filter((id) => list.includes(id));
  } catch {
    /* Invalid browser preferences can be discarded. */
  }
  return [];
}
