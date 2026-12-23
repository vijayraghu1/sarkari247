import type { ComposeResult } from '../core/pdf-compose';
import { xfaLayouts } from './pdf-render';

// Some unsigned packets have page masters but no NeedsRendering flag. Provide
// PDF.js with a disposable XDP-only document. Never change the source PDF.
function layoutCopy(packet: NonNullable<ComposeResult['xfa']>) {
  const parser = new DOMParser();
  const xml = parser.parseFromString(packet.xml, 'application/xml');
  const tpl = packet.template ? parser.parseFromString(packet.template, 'application/xml') : xml;
  const master = tpl.getElementsByTagNameNS('*', 'template')[0];
  if (!master) throw new Error('Missing template');
  for (const script of Array.from(master.getElementsByTagNameNS('*', 'script'))) script.remove();
  const serializer = new XMLSerializer();
  const records = xml.getElementsByTagNameNS('*', 'datasets')[0];
  const body =
    '<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/">' +
    serializer.serializeToString(master) +
    (records ? serializer.serializeToString(records) : '') +
    '</xdp:xdp>';
  const encode = (v: string) => new TextEncoder().encode(v);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /NeedsRendering true /AcroForm << /Fields [] /XFA 4 0 R >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> >>',
    '<< /Length ' + encode(body).length + ' >>\nstream\n' + body + '\nendstream',
  ];
  let pdf = '%PDF-1.7\n',
    xref = 'xref\n0 5\n0000000000 65535 f \n';
  objects.forEach((v, i) => {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += i + 1 + ' 0 obj\n' + v + '\nendobj\n';
  });
  return new File(
    [
      pdf,
      xref,
      'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + encode(pdf).length + '\n%%EOF\n',
    ],
    'layout.pdf',
    { type: 'application/pdf' },
  );
}

type Layout = {
  name?: string;
  value?: string;
  attributes?: { class?: string[]; style?: Record<string, unknown>; xfaName?: string };
  children?: Layout[];
};
const dimensions =
  /^(?:width|height|maxWidth|maxHeight|minWidth|minHeight|left|top|right|bottom|fontSize|lineHeight|letterSpacing|padding(?:Left|Top|Right|Bottom)?|margin(?:Left|Top|Right|Bottom)?|borderWidth)$/;
const lengthValue = /^-?(?:\d{1,4}(?:\.\d+)?|\.\d+)(?:px|pt|%|em)?$/;
const colors = /^(?:#[0-9a-f]{3,8}|rgb[a]?\([\d,. ]{3,30}\)|black|white|transparent)$/i;
function styles(el: HTMLElement, data: Layout) {
  const attrs = data.attributes,
    s = el.style;
  for (const c of attrs?.class ?? []) {
    if (c === 'xfaPrintOnly') el.hidden = true;
    if (['xfaContentarea', 'xfaPosition', 'xfaWrapper'].includes(c)) s.position = 'relative';
    if (['xfaLrTb', 'xfaRlTb', 'xfaRow', 'xfaLabel'].includes(c)) {
      s.display = 'flex';
      s.alignItems = 'center';
    }
    if (c === 'xfaRlTb') s.flexDirection = 'row-reverse';
    if (c === 'xfaLrTb' || c === 'xfaRlTb') s.flexWrap = 'wrap';
    if (c === 'xfaTable' || c === 'xfaTb') {
      s.display = 'flex';
      s.flexDirection = 'column';
    }
    if (c === 'xfaRow' || c === 'xfaRlRow') {
      s.display = 'flex';
      s.alignItems = 'stretch';
      if (c === 'xfaRlRow') s.flexDirection = 'row-reverse';
    }
    if (c === 'xfaCaption') s.flexShrink = '0';
  }
  for (const [k, v] of Object.entries(attrs?.style ?? {})) {
    if (typeof v !== 'string' || v.length > 80) continue;
    if (
      (dimensions.test(k) && v.split(' ').every((f) => lengthValue.test(f))) ||
      (['color', 'backgroundColor', 'borderColor'].includes(k) && colors.test(v))
    )
      s.setProperty(
        k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()),
        v,
      );
    if (k === 'borderStyle' && /^(solid|dashed|dotted|double)$/.test(v)) s.borderStyle = v;
    if (k === 'position' && ['relative', 'absolute'].includes(v)) s.position = v;
    if (k === 'fontWeight' && /^(bold|[1-9]00)$/.test(v)) s.fontWeight = v;
    if (k === 'textAlign' && ['center', 'left', 'right', 'justify'].includes(v)) s.textAlign = v;
    if (
      k === 'alignItems' &&
      ['flex-start', 'center', 'flex-end', 'stretch', 'baseline'].includes(v)
    )
      s.alignItems = v;
    if (k === 'fontStyle' && ['normal', 'italic', 'oblique'].includes(v)) s.fontStyle = v;
    if (k === 'textDecoration' && ['underline', 'line-through'].includes(v)) s.textDecoration = v;
    if (k === 'whiteSpace' && ['pre', 'pre-wrap', 'normal'].includes(v)) s.whiteSpace = v;
    if (k === 'display' && ['none', 'flex', 'block', 'inline', 'inline-block'].includes(v))
      s.display = v;
    if (k === 'flexDirection' && ['column', 'row', 'row-reverse', 'column-reverse'].includes(v))
      s.flexDirection = v;
    if (k === 'justifyContent' && ['center', 'flex-start', 'flex-end'].includes(v))
      s.justifyContent = v;
  }
}
function points(v: string | null) {
  const m = /^(\d{1,4}(?:\.\d+)?)(pt|in|mm|cm|px)?$/.exec(v ?? '');
  if (!m) return 0;
  return Math.min(
    2500,
    Number(m[1]) * ({ in: 72, cm: 72 / 2.54, mm: 72 / 25.4, px: 0.75 }[m[2] ?? ''] ?? 1),
  );
}
export function formPreview(
  host: HTMLElement,
  meta: ComposeResult,
  signal: AbortSignal,
  focus: (i: number) => void,
) {
  const banner = document.createElement('div'),
    stack = document.createElement('div');
  banner.className = 'dc-form-note';
  stack.className = 'dc-sheets';
  host.replaceChildren(banner, stack);
  const names = new Map<string, number[]>();
  for (const [i, f] of meta.fields.entries()) {
    const name = f.name
      .replace(/\[\d+\]/g, '')
      .split('.')
      .at(-1)!;
    const indices = names.get(name) ?? [];
    indices.push(i);
    names.set(name, indices);
  }
  const fields = new Map<number, { value: HTMLElement; box: HTMLElement }>();
  const sheets: HTMLElement[] = [];
  let values = meta.fields.map((f) => f.value),
    hidden = new Map<number, boolean>(),
    closed = false;
  function size() {
    if (closed) return;
    for (const paper of sheets) {
      const scale = Math.min(1, stack.clientWidth / (paper.offsetWidth || 1));
      paper.style.transform = 'scale(' + scale + ')';
      const parent = paper.parentElement!;
      parent.style.width = paper.offsetWidth * scale + 'px';
      parent.style.height = paper.offsetHeight * scale + 'px';
    }
  }
  const resize = new ResizeObserver(size);
  resize.observe(stack);
  function sheet(w: number, h: number) {
    const frame = document.createElement('div'),
      paper = document.createElement('div');
    frame.className = 'dc-paper-frame';
    paper.className = 'dc-paper';
    paper.style.width = Math.min(2500, Math.max(180, w || 595)) + 'px';
    paper.style.minHeight = Math.min(3000, Math.max(180, h || 780)) + 'px';
    stack.append(frame);
    frame.append(paper);
    sheets.push(paper);
    return paper;
  }
  function reset() {
    fields.clear();
    stack.replaceChildren();
    sheets.length = 0;
  }
  function bind(box: HTMLElement, i: number) {
    const value = document.createElement('span');
    value.className = 'dc-answer';
    value.dir = 'auto';
    value.dataset['answer'] = String(i);
    const control = document.getElementById('dc-field-' + i);
    if (control && !control.matches(':disabled')) {
      value.role = 'button';
      value.tabIndex = 0;
      value.onclick = () => focus(i);
      value.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          focus(i);
        }
      };
    } else value.style.cursor = 'default';
    box.append(value);
    fields.set(i, { value, box });
    return value;
  }
  function update(next: string[], invisible: Map<number, boolean>) {
    if (closed) return;
    values = next;
    hidden = invisible;
    for (const [i, { value, box }] of fields) {
      box.hidden = hidden.get(i) ?? false;
      const v = values[i] ?? '';
      value.textContent = meta.fields[i]!.kind === 'check' ? (v ? '☑' : '☐') : v || '\u00a0';
      if (value.role === 'button')
        value.setAttribute(
          'aria-label',
          value.textContent.trim() + ' · Edit ' + meta.fields[i]!.label,
        );
    }
    size();
  }
  // Rebuild inert text and geometry. No document markup, URLs or handlers
  // are transferred to the page.
  function native(pages: Layout[]) {
    reset();
    let budget = 18000;
    const seen = new Map<string, number>();
    function draw(node: Layout, parent: HTMLElement, depth: number, owner?: number) {
      if (depth > 60 || --budget < 0) throw new Error('Layout limit');
      if (node.name === '#text') {
        parent.append(document.createTextNode(node.value ?? ''));
        return;
      }
      if (node.name === 'br') {
        parent.append(document.createElement('br'));
        return;
      }
      if (
        ![
          'div',
          'span',
          'p',
          'label',
          'b',
          'i',
          'strong',
          'em',
          'input',
          'textarea',
          'select',
          'li',
          'ul',
          'ol',
          'table',
          'tr',
          'td',
          'a',
        ].includes(node.name ?? '')
      )
        return;
      const el = document.createElement('div');
      parent.append(el);
      styles(el, node);
      const n = node.attributes?.xfaName;
      if (n && names.has(n)) {
        const pos = seen.get(n) ?? 0;
        owner = names.get(n)![pos];
        seen.set(n, pos + 1);
      }
      if (['input', 'textarea', 'select'].includes(node.name ?? '')) {
        if (owner !== undefined) {
          bind(el, owner);
          fields.get(owner)!.box = el.closest<HTMLElement>('.dc-field') ?? el;
        }
        return;
      }
      if (node.attributes?.class?.includes('xfaField')) el.className = 'dc-field';
      if (node.value) el.append(document.createTextNode(node.value));
      for (const child of node.children ?? []) draw(child, el, depth + 1, owner);
    }
    for (const p of pages) {
      const style = p.attributes?.style;
      const paper = sheet(
        parseFloat(String(style?.['width'])),
        parseFloat(String(style?.['height'])),
      );
      for (const c of p.children ?? []) draw(c, paper, 0);
    }
    if (fields.size !== meta.fields.length) throw new Error('Incomplete bindings');
    banner.textContent =
      'XFA page layout · ' + pages.length + (pages.length === 1 ? ' page' : ' pages');
    update(values, hidden);
  }
  function fallback() {
    reset();
    const packet = meta.xfa!;
    const xml = new DOMParser().parseFromString(packet.template || packet.xml, 'application/xml');
    const template = xml.getElementsByTagNameNS('*', 'template')[0];
    const first = meta.sizes[0]!;
    const medium = template?.getElementsByTagNameNS('*', 'medium')[0];
    const paper = sheet(
      points(medium?.getAttribute('short') ?? null) || first.width,
      points(medium?.getAttribute('long') ?? null) || first.height,
    );
    const elements = template ? Array.from(template.getElementsByTagNameNS('*', 'field')) : [];
    const positioned =
      elements.length > 0 &&
      elements.every(
        (f) =>
          f.hasAttribute('x') &&
          f.hasAttribute('y') &&
          f.hasAttribute('w') &&
          names.get(f.getAttribute('name') ?? '')?.length === 1,
      ) &&
      elements.length === meta.fields.length &&
      elements.every((f) => f.parentElement === elements[0]?.parentElement);
    if (!positioned) paper.style.padding = '22px';
    function locate(el: HTMLElement, f: Element) {
      el.style.position = 'absolute';
      el.style.left = points(f.getAttribute('x')) + 'px';
      el.style.top = points(f.getAttribute('y')) + 'px';
      const width = points(f.getAttribute('w')),
        height = points(f.getAttribute('h'));
      if (width) el.style.width = width + 'px';
      if (height) el.style.minHeight = height + 'px';
    }
    if (template) {
      for (const draw of Array.from(template.getElementsByTagNameNS('*', 'draw')).slice(0, 60)) {
        if (draw.getAttribute('presence') === 'hidden') continue;
        const label = draw.getElementsByTagNameNS('*', 'text')[0]?.textContent?.trim();
        if (!label) continue;
        const text = document.createElement('div');
        text.textContent = label.slice(0, 1500);
        text.className = 'dc-static';
        const font = draw.getElementsByTagNameNS('*', 'font')[0];
        text.style.fontSize = (points(font?.getAttribute('size') ?? null) || 15) + 'px';
        if (positioned) locate(text, draw);
        paper.append(text);
      }
    }
    for (const [i, f] of meta.fields.entries()) {
      const row = document.createElement('div');
      row.className = 'dc-row';
      const caption = document.createElement('span');
      caption.textContent = f.label;
      const field = elements.find((e) => e.getAttribute('name') === f.name.split('.').at(-1));
      if (positioned && field) locate(row, field);
      row.append(caption);
      bind(row, i);
      paper.append(row);
    }
    banner.textContent = positioned
      ? 'XFA template preview · approximate positions'
      : 'Live answer preview · simplified layout';
    update(values, hidden);
    return !!template?.getElementsByTagNameNS('*', 'pageArea').length;
  }
  if (fallback()) {
    void xfaLayouts(meta.file, signal)
      .then((pages) =>
        pages.length || closed || signal.aborted || meta.xfa?.widgets
          ? pages
          : xfaLayouts(layoutCopy(meta.xfa!), signal),
      )
      .then((pages) => {
        if (!closed && pages.length) native(pages as Layout[]);
      })
      .catch(() => {
        if (!closed && !signal.aborted) fallback();
      });
  }
  return {
    update,
    close() {
      closed = true;
      resize.disconnect();
    },
  };
}
