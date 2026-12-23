import type { ComposeResult } from '../core/pdf-compose';
import type { FormField } from '../core/pdf-form';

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
  const data =
    roots.length === 1
      ? Array.from(roots[0]!.children).find((n) => n.localName === 'data')
      : undefined;
  if (!data) throw new Error('This PDF has no supported XFA datasets section.');
  const leaves = Array.from(data.getElementsByTagName('*')).filter(
    (n) =>
      !n.children.length &&
      !Array.from(n.attributes).some((a) => a.localName === 'dataNode' && a.value === 'dataGroup'),
  );
  if (!leaves.length || leaves.length > 250)
    throw new Error('Use an XFA template with 1–250 existing data fields.');
  const nodes: (Element | undefined)[] = Array(packet.widgets).fill(undefined);
  const specs = meta.fields.slice(0, packet.widgets);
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
    const matches = fields.filter((f) => f.getAttribute('name') === node.localName);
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
    specs.push(one);
    nodes.push(node);
  }
  if (nodes.some((n) => !n))
    throw new Error('This PDF has unmapped AcroForm and XFA fields. Use an XFA reader.');
  return { nodes, xml, specs };
}
export function exposeXfa(meta: ComposeResult) {
  if (meta.xfa) meta.fields = bindings(meta).specs;
  return meta;
}
export function updateXfa(meta: ComposeResult, values: string[]) {
  const { nodes, xml } = bindings(meta);
  nodes.forEach((node, i) => {
    const old = meta.fields[i]!,
      value = values[i]!;
    if (!node || old.value === value) return;
    if (
      old.readOnly ||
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
  return new XMLSerializer().serializeToString(xml);
}
