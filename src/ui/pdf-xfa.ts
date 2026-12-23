import type { ComposeResult } from '../core/pdf-compose';
import type { FormField } from '../core/pdf-form';
import { calculator, type Formula } from '../core/pdf-calc';

const engines = new WeakMap<ComposeResult, ReturnType<typeof calculator>>();
let compiler: typeof import('../core/pdf-field-js').compile | undefined;
export async function prepare(meta: ComposeResult) {
  if (/javascript/i.test(meta.xfa?.template ?? meta.xfa?.xml ?? ''))
    compiler = (await import('../core/pdf-field-js')).compile;
}
export const formulas = (meta: ComposeResult) => engines.get(meta);
function fieldRules(
  template: Document,
  targets: Map<Element, number[]>,
  specs: FormField[],
  nodes: (Element | undefined)[],
) {
  const scripts = Array.from(template.getElementsByTagNameNS('*', 'script'));
  if (!scripts.length) return;
  const unsupported = () => {
    throw new Error(
      'Unsupported XFA script. Only local field formulas, validation and conditional visibility are supported.',
    );
  };
  const rules: Formula[] = [];
  for (const script of scripts) {
    const event = script.parentElement,
      field = event?.parentElement;
    const indices = field && targets.get(field);
    const language = script.getAttribute('contentType')?.toLowerCase() ?? 'application/x-formcalc';
    if (
      !event ||
      !field ||
      !indices ||
      !field.closest('template') ||
      script.children.length ||
      ![
        'application/x-formcalc',
        'application/x-javascript',
        'text/javascript',
        'application/javascript',
      ].includes(language) ||
      (script.attributes.length &&
        Array.from(script.attributes).some(
          (a) => !['contentType', 'runAt', 'name', 'id'].includes(a.localName),
        )) ||
      (script.getAttribute('runAt') ?? 'client') !== 'client'
    )
      return unsupported();
    const source = (script.textContent ?? '').trim();
    if (event.localName === 'event') {
      const index = indices[0]!;
      if (indices.length !== 1) return unsupported();
      const m = /^([\w.]+)\.presence\s*=(?!=)\s*([\s\S]+)$/.exec(source);
      if (
        !m ||
        !['change', 'exit', 'initialize', 'ready'].includes(event.getAttribute('activity') ?? '')
      )
        return unsupported();
      const ids = specs.flatMap((s, i) =>
        s.name === m[1] || s.name.endsWith('.' + m[1]) ? [i] : [],
      );
      if (m[1] !== 'this' && ids.length !== 1) return unsupported();
      rules.push({ index: m[1] === 'this' ? index : ids[0]!, kind: 'presence', source: m[2]! });
    } else if (event.localName === 'calculate' || event.localName === 'validate') {
      for (const index of indices) {
        if (event.localName === 'calculate' && !['text', 'multiline'].includes(specs[index]!.kind))
          return unsupported();
        rules.push({
          index,
          kind: event.localName,
          source,
          ...(language.includes('javascript') && compiler ? { program: compiler(source) } : {}),
        });
      }
    } else return unsupported();
  }
  return calculator(
    specs.map((f) => f.name.replace(/\[\d+\]/g, '')),
    rules,
    nodes.map((n) => n?.parentElement),
  );
}

function parse(xml: string) {
  if (/<!\s*(?:doctype|entity)/i.test(xml)) throw new Error('This PDF uses unsupported XFA XML.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (
    doc.getElementsByTagNameNS('*', 'parsererror').length ||
    doc.getElementsByTagName('*').length > 20000
  )
    throw new Error('This PDF has malformed or oversized XFA XML.');
  return doc;
}
function bindings(meta: ComposeResult) {
  const packet = meta.xfa!;
  const xml = parse(packet.xml);
  const template = packet.template ? parse(packet.template) : xml;
  const fields = Array.from(template.getElementsByTagNameNS('*', 'field'));
  const roots = xml.getElementsByTagNameNS('*', 'datasets');
  const tpl = template.getElementsByTagNameNS('*', 'template')[0];
  if (!packet.widgets && tpl && !roots.length && xml.documentElement.localName === 'xdp')
    xml.documentElement.append(
      xml.createElementNS('http://www.xfa.org/schema/xfa-data/1.0/', 'xfa:datasets'),
    );
  if (roots.length !== 1) throw new Error('Expected a single XFA datasets packet.');
  const root = roots[0]!;
  let data = Array.from(root.children).find((n) => n.localName === 'data');
  if (!data && !packet.widgets && tpl && !root.children.length)
    data = root.appendChild(
      xml.createElementNS('http://www.xfa.org/schema/xfa-data/1.0/', 'xfa:data'),
    );
  if (!data) throw new Error('This PDF has no supported XFA datasets section.');
  if (!packet.widgets && tpl && !data.children.length) seed(tpl, data);
  // A calculated value can be absent from the initial dataset. Only add a
  // direct, named field when its enclosing subform already has a data group.
  if (!packet.widgets) {
    const groups = Array.from(data.getElementsByTagName('*')).filter((n) => n.children.length);
    let added = 0;
    if (fields.length > 1000 || groups.length > 1000)
      throw new Error('Too many XFA fields or groups.');
    for (const f of fields) {
      const name = f.getAttribute('name'),
        parent = f.parentElement;
      if (
        parent?.localName !== 'subform' ||
        !name ||
        !/^[\p{L}_][\p{L}\d_-]*$/u.test(name) ||
        f.getElementsByTagNameNS('*', 'bind').length ||
        !f.getElementsByTagNameNS('*', 'calculate').length
      )
        continue;
      for (const g of groups) {
        if (
          g.localName !== parent.getAttribute('name') ||
          Array.from(g.children).some((c) => c.localName === name)
        )
          continue;
        if (++added > 250) throw new Error('Too many calculated XFA fields.');
        g.appendChild(xml.createElementNS(g.namespaceURI, name));
      }
    }
  }
  const leaves = Array.from(data.getElementsByTagName('*')).filter(
    (n) =>
      !n.children.length &&
      !Array.from(n.attributes).some((a) => a.localName === 'dataNode' && a.value === 'dataGroup'),
  );
  if (!leaves.length || leaves.length > 250)
    throw new Error('Use an XFA template with 1–250 existing data fields.');
  const nodes: (Element | undefined)[] = Array(packet.widgets).fill(undefined);
  const specs = meta.fields.slice(0, packet.widgets);
  const targets = new Map<Element, number[]>();
  function bind(field: Element | undefined, i: number) {
    if (!field) return;
    const indices = targets.get(field) ?? [];
    indices.push(i);
    targets.set(field, indices);
  }
  for (const node of leaves) {
    const path: string[] = [];
    for (let cur: Element | null = node; cur && cur !== data; cur = cur.parentElement) {
      if (path.length > 32) throw new Error('This PDF contains too many nested XFA groups.');
      path.unshift(cur.localName);
    }
    const raw = node.textContent ?? '';
    if (raw.length > 4000)
      throw new Error('This PDF has an XFA field longer than 4,000 characters.');
    const name = path.join('.');
    const existing = specs
      .slice(0, packet.widgets)
      .map((f, i) => ({ i, name: f.name.replace(/\[\d+\]/g, '') }))
      .filter((f) => f.name === name || f.name.endsWith('.' + name) || name.endsWith('.' + f.name));
    let matches = fields.filter((f) => f.getAttribute('name') === node.localName);
    if (matches.length > 1) {
      matches = matches.filter((f) => {
        const groups: string[] = [];
        for (let p = f.parentElement; p && p !== tpl; p = p.parentElement) {
          if (p.localName === 'subform' && p.getAttribute('name'))
            groups.unshift(p.getAttribute('name')!);
        }
        return groups.length > 0 && path.slice(0, -1).join('.') === groups.join('.');
      });
      if (matches.length !== 1)
        throw new Error(
          'Ambiguous XFA field names. Review the original template in an XFA reader.',
        );
    }
    const field = matches.length === 1 ? matches[0] : undefined;
    const locked =
      ['protected', 'readOnly', 'nonInteractive'].includes(field?.getAttribute('access') ?? '') ||
      ['hidden', 'invisible'].includes(field?.getAttribute('presence') ?? '');
    if (existing.length) {
      const i = existing[0]!.i;
      if (existing.length !== 1 || nodes[i])
        throw new Error('This PDF has ambiguous XFA field bindings.');
      const spec = specs[i]!;
      if (spec.kind === 'check' && !['0', '1', 'yes', 'no', 'true', 'false', ''].includes(raw))
        throw new Error('This PDF uses custom XFA checkbox values.');
      const answer =
        spec.kind === 'check' ? (['1', 'yes', 'true'].includes(raw) ? 'yes' : '') : raw;
      if (answer.replace(/\r\n?/g, '\n') !== spec.value.replace(/\r\n?/g, '\n'))
        throw new Error('The PDF and XFA answers disagree. Check this form in an XFA reader.');
      if (locked) spec.readOnly = true;
      if (field?.getElementsByTagNameNS('*', 'validate')[0]?.getAttribute('nullTest') === 'error')
        spec.required = true;
      nodes[i] = node;
      bind(field, i);
      continue;
    }
    if (packet.widgets) continue;
    const items = field?.getElementsByTagNameNS('*', 'items');
    const options = items?.length
      ? Array.from(items[items.length - 1]!.children).map((o) => o.textContent ?? '')
      : [];
    const choice =
      !!field?.getElementsByTagNameNS('*', 'choiceList').length &&
      options.length &&
      (!raw || options.includes(raw));
    const checkbox =
      !!field?.getElementsByTagNameNS('*', 'checkButton').length &&
      ['', '0', '1', 'yes', 'no', 'true', 'false'].includes(raw);
    const caption = field?.getElementsByTagNameNS('*', 'caption')[0]?.textContent?.trim();
    const one: FormField = {
      name,
      label: caption || path.join(' / '),
      page: 0,
      kind: checkbox
        ? 'check'
        : choice
          ? 'choice'
          : raw.includes('\n') ||
              field?.getElementsByTagNameNS('*', 'textEdit')[0]?.getAttribute('multiLine') === '1'
            ? 'multiline'
            : 'text',
      readOnly: locked,
      required:
        field?.getElementsByTagNameNS('*', 'validate')[0]?.getAttribute('nullTest') === 'error',
      options,
      value: checkbox ? (['1', 'yes', 'true'].includes(raw) ? 'yes' : '') : raw,
      max: 4000,
      width: 240,
      height: 30,
      border: 0,
    };
    bind(field, specs.length);
    specs.push(one);
    nodes.push(node);
  }
  if (nodes.some((n) => !n))
    throw new Error('This PDF has unmapped AcroForm and XFA fields. Use an XFA reader.');
  return { nodes, xml, specs, template, targets };
}
// Only repeat named, flat data groups explicitly declared by the template.
// Hybrid fields have fixed page widgets, so their structure stays locked.
function repeatable(template: Document, xml: Document, nodes: (Element | undefined)[]) {
  const groups = [];
  const data = Array.from(xml.getElementsByTagNameNS('*', 'datasets')[0]!.children).find(
    (n) => n.localName === 'data',
  )!;
  const occurrences = template.getElementsByTagNameNS('*', 'occur');
  if (occurrences.length > 250) return [];
  for (const occur of Array.from(occurrences)) {
    const form = occur.parentElement,
      name = form?.getAttribute('name');
    const maximum = Number(occur.getAttribute('max') ?? '1');
    if (!form || form.localName !== 'subform' || !name || !(maximum === -1 || maximum > 1))
      continue;
    const rows = Array.from(data.getElementsByTagNameNS('*', name));
    const first = rows[0],
      last = rows.at(-1);
    if (!first || !last || !first.children.length || first.children.length > 30) continue;
    const keys = Array.from(first.children, (c) => c.localName);
    if (
      rows.some(
        (r) =>
          r.parentElement !== first.parentElement ||
          r.children.length !== keys.length ||
          Array.from(r.children).some(
            (c, i) => c.children.length || c.localName !== keys[i] || !nodes.includes(c),
          ),
      )
    )
      continue;
    const definitions = Array.from(form.children).filter((c) => c.localName === 'field');
    if (keys.some((key) => !definitions.some((f) => f.getAttribute('name') === key))) continue;
    const min = Math.max(1, Number(occur.getAttribute('min') ?? '1'));
    const max = Math.min(100, maximum === -1 ? 100 : maximum);
    groups.push({
      name,
      count: rows.length,
      canAdd: rows.length < max && nodes.length + keys.length <= 250,
      canRemove: rows.length > min,
      last,
    });
  }
  return groups;
}
type Group = Omit<ReturnType<typeof repeatable>[number], 'last'>;
const groups = new WeakMap<ComposeResult, Group[]>();
export const repeats = (meta: ComposeResult) => groups.get(meta) ?? [];
export function exposeXfa(meta: ComposeResult) {
  if (meta.xfa) {
    const { specs, template, targets, nodes, xml } = bindings(meta);
    if (!meta.xfa.widgets)
      groups.set(
        meta,
        repeatable(template, xml, nodes).map(({ name, count, canAdd, canRemove }) => ({
          name,
          count,
          canAdd,
          canRemove,
        })),
      );
    const engine = fieldRules(template, targets, specs, nodes);
    if (engine) engines.set(meta, engine);
    meta.fields = specs;
  }
  return meta;
}

// Only create missing records in a completely blank data packet. Existing
// datasets, custom bindings and ambiguous instance counts are never guessed.
function seed(template: Element, data: Element) {
  const doc = data.ownerDocument;
  let budget = 1500;
  function copy(src: Element, dest: Element, depth: number) {
    if (depth > 30) throw new Error('Too many XFA subform levels.');
    for (const child of Array.from(src.children)) {
      if (--budget < 0) throw new Error('This XFA template is too large.');
      const kind = child.localName;
      if (!['subform', 'subformSet', 'area', 'field'].includes(kind)) continue;
      const key = child.getAttribute('name');
      const bind = Array.from(child.children).find((c) => c.localName === 'bind');
      if (bind?.getAttribute('match') === 'none') continue;
      if (bind?.hasAttribute('ref') || (key && !/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(key)))
        throw new Error('This blank form needs a custom data binding.');
      if (kind === 'field') {
        if (!key || child.getElementsByTagNameNS('*', 'button').length) continue;
        const node = doc.createElementNS(null, key);
        node.textContent =
          Array.from(child.children).find((c) => c.localName === 'value')?.textContent ?? '';
        dest.append(node);
        continue;
      }
      const occur = Array.from(child.children).find((c) => c.localName === 'occur');
      const count = Number(occur?.getAttribute('initial') ?? occur?.getAttribute('min') ?? 1);
      if (!Number.isInteger(count) || count < 0 || count > 100)
        throw new Error('Unsupported XFA instance count.');
      for (let j = 0; j < count; j++) {
        const branch = key && kind === 'subform' ? doc.createElementNS(null, key) : dest;
        copy(child, branch, depth + 1);
        if (branch !== dest && branch.children.length) dest.append(branch);
      }
    }
  }
  copy(template, data, 0);
}
export function updateXfa(
  meta: ComposeResult,
  values: string[],
  change?: { index: number; add: boolean },
) {
  const { nodes, xml, template } = bindings(meta);
  const computed = formulas(meta);
  if (computed) {
    const { result, failed } = computed.run(values);
    if (failed.length || result.some((v, i) => v !== values[i]))
      throw new Error('Check the form calculations and validation before saving.');
  }
  nodes.forEach((node, i) => {
    const old = meta.fields[i]!,
      value = values[i]!;
    if (!node || old.value === value) return;
    if (
      (old.readOnly && !computed?.calculated.has(i)) ||
      value.length > 4000 ||
      Array.from(value).some((c) => c.charCodeAt(0) < 32 && !'\n\r\t'.includes(c))
    )
      throw new Error('Check the XFA value for ' + old.label);
    const prior = node.textContent ?? '';
    node.textContent =
      old.kind !== 'check'
        ? value
        : ['yes', 'no'].includes(prior)
          ? value
            ? 'yes'
            : 'no'
          : ['true', 'false'].includes(prior)
            ? value
              ? 'true'
              : 'false'
            : value
              ? '1'
              : '0';
  });
  if (change) {
    const group = repeatable(template, xml, nodes)[change.index];
    if (meta.xfa?.widgets || !group || !(change.add ? group.canAdd : group.canRemove))
      throw new Error('This form does not allow the requested row count.');
    const row = group.last;
    if (change.add) {
      const next = xml.createElementNS(row.namespaceURI, row.localName);
      for (const child of Array.from(row.children))
        next.append(xml.createElementNS(child.namespaceURI, child.localName));
      row.after(next);
    } else row.remove();
  }
  return new XMLSerializer().serializeToString(xml);
}
