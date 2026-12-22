import type { ToolId } from '../content/launch';
import { ToolError } from './errors';

const ports = ['image', 'pdf', 'text', 'date', 'number', 'report', 'docx', 'protectedPdf'] as const;
type Port = (typeof ports)[number];
export type Contract = Readonly<{
  id: ToolId;
  version: 1;
  accepts: readonly Port[];
  output: Port;
  minimum: number;
  status: 'planned' | 'pilot';
}>;
const definitions = {
  T01: ['image', 'image'],
  T02: ['image', 'image'],
  T03: ['image', 'image'],
  T04: ['image', 'image'],
  T05: ['pdf', 'pdf'],
  T06: ['pdf', 'pdf'],
  T07: ['image', 'pdf'],
  T08: ['pdf', 'pdf'],
  T09: ['text', 'report'],
  T10: ['text', 'text'],
  T11: ['image', 'report'],
  T12: ['number', 'number'],
  T13: ['date', 'report'],
  T14: ['date', 'report'],
  T15: ['number', 'number'],
  T16: ['text', 'image'],
  T17: ['text', 'text'],
  T18: ['text', 'report'],
  T19: ['pdf', 'pdf'],
  T20: ['pdf', 'image'],
  T21: ['pdf', 'text'],
  T22: ['pdf', 'pdf'],
  T25: ['pdf', 'text'],
  T26: ['pdf', 'docx'],
  T27: ['docx', 'pdf'],
  T28: ['pdf', 'pdf'],
  T29: ['pdf', 'protectedPdf'],
  T30: ['pdf', 'pdf'],
  T24: ['pdf', 'pdf'],
  T23: ['pdf', 'pdf'],
} as const satisfies Record<ToolId, readonly [Port, Port]>;
export const contracts: readonly Contract[] = (Object.keys(definitions) as ToolId[]).map((id) => {
  const [input, output] = definitions[id];
  return {
    id,
    version: 1,
    accepts: id === 'T11' ? ['image', 'pdf'] : [input],
    output,
    minimum: id === 'T05' || id === 'T12' || id === 'T14' ? 2 : 1,
    status: [
      'T01',
      'T02',
      'T03',
      'T04',
      'T07',
      'T09',
      'T10',
      'T11',
      'T12',
      'T13',
      'T14',
      'T15',
      'T17',
      'T05',
      'T06',
      'T08',
      'T19',
      'T20',
      'T21',
      'T22',
      'T25',
      'T26',
      'T27',
      'T28',
      'T29',
      'T30',
      'T24',
      'T23',
    ].includes(id)
      ? 'pilot'
      : 'planned',
  };
});
export type Step = Readonly<{ id: ToolId; version: 1; settings: Readonly<Record<string, never>> }>;
function exact(data: unknown, keys: string[]): data is Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Object.getPrototypeOf(data) !== Object.prototype)
    return false;
  const names = Reflect.ownKeys(data);
  return names.length === keys.length && keys.every((k) => Object.hasOwn(data, k));
}
export function registry(items: readonly Contract[]) {
  const byId = new Map<string, Contract>();
  for (const item of items) {
    if (byId.has(item.id)) throw new ToolError('duplicate');
    if (
      !Object.hasOwn(definitions, item.id) ||
      item.version !== 1 ||
      !Array.isArray(item.accepts) ||
      !item.accepts.length ||
      !item.accepts.every((input) => ports.includes(input)) ||
      !ports.includes(item.output) ||
      !Number.isSafeInteger(item.minimum) ||
      item.minimum < 1 ||
      !['pilot', 'planned'].includes(item.status)
    )
      throw new ToolError('invalid');
    byId.set(item.id, Object.freeze({ ...item, accepts: Object.freeze([...item.accepts]) }));
  }
  function lookup(id: string) {
    const tool = byId.get(id);
    if (!tool) throw new ToolError('invalid');
    return tool;
  }
  // Accept only declarative, versioned steps. No engine accepts custom settings yet.
  function validate(
    input: Port,
    count: number,
    recipe: unknown,
    executable = true,
  ): readonly Contract[] {
    if (
      !Array.isArray(recipe) ||
      recipe.length < 1 ||
      recipe.length > 12 ||
      !Number.isSafeInteger(count) ||
      count < 1
    )
      throw new ToolError('invalid');
    const plan: Contract[] = [];
    for (const step of recipe) {
      if (
        !exact(step, ['id', 'version', 'settings']) ||
        typeof step['id'] !== 'string' ||
        !exact(step['settings'], [])
      )
        throw new ToolError('invalid');
      const tool = lookup(step['id']);
      if (step['version'] !== tool.version || plan.includes(tool)) throw new ToolError('invalid');
      if (!tool.accepts.includes(input) || count < tool.minimum)
        throw new ToolError('incompatible');
      if (executable && tool.status !== 'pilot') throw new ToolError('unavailable');
      plan.push(tool);
      input = tool.output;
      count = 1;
    }
    return Object.freeze(plan);
  }
  return { lookup, validate };
}
export const tools = registry(contracts);
export const recipeFor = (ids: readonly ToolId[]): Step[] =>
  ids.map((id) => ({ id, settings: {}, version: 1 }));
