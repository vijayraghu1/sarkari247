import { requirementReport, pdfSignature, type Facts, type Rules } from '../core/requirements';
import { density } from '../core/print-size';
import { oriented } from '../core/image';
import { prepareImage } from './import-image';
import { fileSize } from './logic';

function detail(file: Facts, r: Rules) {
  const report = requirementReport(file, r);
  const range = (lo: string, hi = '') => (hi ? (lo ? lo + '–' + hi : 'Up to ' + hi) : lo);
  const unit = r.unit === 1000 ? ' KB' : ' MB';
  const expected = [
    (r.maximum ? range(r.minimum || '', r.maximum) : 'At least ' + r.minimum) + unit,
    r.format,
    range(r.width, r.maxWidth) + ' px',
    range(r.height, r.maxHeight) + ' px',
    r.dpi,
  ];
  const rows = report.rows.map((row, i) => {
    const actual = i === 0 ? fileSize(file.bytes) + ' (' + row.actual + ')' : row.actual;
    let target = row.status === 'Skipped' ? '' : 'Required · ' + expected[i];
    if (row.status === 'Invalid') target = 'Check the entered limit or range.';
    if (i === 0 && row.status === 'Fail') {
      target +=
        report.maximum !== null && file.bytes > report.maximum
          ? ' · ' + fileSize(file.bytes - report.maximum) + ' over'
          : ' · ' + fileSize(report.minimum! - file.bytes) + ' short';
    }
    return { ...row, actual, target };
  });
  const score = report.invalid
    ? 'Invalid rules'
    : !report.count
      ? 'No rules set'
      : report.count === report.passed
        ? 'All ' + report.count + ' met'
        : report.passed + ' of ' + report.count + ' met';
  let advice = '';
  if (!file.format)
    advice =
      'Only the byte count is available. Choose a supported image or a PDF with a valid header and end marker.';
  else if (report.invalid) advice = 'Correct the highlighted requirements before using the result.';
  else if (file.format === 'PDF')
    advice =
      'Only the PDF signature and file size can be checked. Leave image rules blank for PDFs.';
  else if (r.dpi && r.format && r.format !== 'JPEG')
    advice = 'This DPI check only applies to JPEG. Clear the DPI field or choose JPEG.';
  else if (rows.slice(2).some((row) => row.status === 'Fail' || row.status === 'Unknown'))
    advice =
      'Open Image Resizer to review the suggested dimensions and JPEG DPI. Padding keeps the full image visible.';
  else if (report.format === 'Fail')
    advice = ['JPEG', 'PNG', 'WEBP'].includes(r.format)
      ? 'Open Format Converter to create a ' + r.format + ' copy.'
      : 'Choose a file in the required format. Changing its extension will not convert it.';
  else if (report.size === 'Fail')
    advice =
      file.bytes < (report.minimum ?? 0)
        ? 'Use a higher-quality source to meet the minimum size.'
        : r.format === 'PNG'
          ? 'Try a smaller image and convert it back to PNG.'
          : 'Use Image Compressor to reduce the file size.';
  return { rows, score, advice };
}

async function read(file: File, signal: AbortSignal): Promise<Facts> {
  const base = { bytes: file.size, width: 0, height: 0, format: '' };
  try {
    if (await pdfSignature(file)) return { ...base, format: 'PDF' };
    const source = await prepareImage(file, signal, () => {});
    signal.throwIfAborted();
    const bitmap = await createImageBitmap(source.file, { imageOrientation: 'from-image' });
    try {
      const { width, height } = bitmap;
      if (oriented(source.header, width, height))
        return { bytes: file.size, width, height, format: source.kind, dpi: await density(file) };
    } finally {
      bitmap.close();
    }
  } catch {
    signal.throwIfAborted();
  }
  return base;
}

export function attachReports(rules: () => Rules, inspect: (file: File) => Promise<void>) {
  const get = (id: string) => document.getElementById('check-' + id)!;
  const group = get('group'),
    list = get('list'),
    stop = get('stop'),
    save = get('save') as HTMLButtonElement;
  const facts = new Map<File, Facts>();
  save.hidden = false;
  let files: File[] = [],
    selected: File | undefined,
    current: Facts | undefined;
  let job: AbortController | undefined;
  function draw() {
    const r = rules();
    const total = files.length;
    const checked = files.filter((file) => facts.has(file)).length;
    save.disabled = !!job || !current;
    save.textContent = total ? 'Save all results' : 'Save report';
    if (!total) return;
    stop.hidden = !job;
    get('progress').textContent = checked + ' of ' + total + ' checked' + (job ? '…' : '');
    for (const [i, file] of files.entries()) {
      const button = list.children[i]!.firstElementChild as HTMLButtonElement;
      const data = facts.get(file);
      button.disabled = !!job;
      button.setAttribute('aria-pressed', String(selected === file));
      button.querySelector('strong')!.textContent = data
        ? detail(data, r).score
        : job
          ? 'Waiting'
          : 'Not checked';
    }
  }
  function clear() {
    job?.abort();
    job = undefined;
    files = [];
    selected = current = undefined;
    facts.clear();
    group.hidden = true;
    list.replaceChildren();
    get('report').replaceChildren();
    get('name').textContent = '';
    get('advice').textContent = get('score').textContent = '';
  }
  stop.onclick = () => {
    job?.abort();
    job = undefined;
    draw();
  };
  async function start(inputs: File[]) {
    files = inputs;
    if (selected && current) facts.set(selected, current);
    group.hidden = false;
    const controller = new AbortController();
    job = controller;
    for (const file of files) {
      const item = document.createElement('li'),
        button = document.createElement('button');
      const name = document.createElement('bdi');
      name.textContent = file.name;
      button.append(name, document.createElement('strong'));
      button.onclick = async () => {
        if (selected !== file) await inspect(file);
        if (selected === file) get('review').click();
      };
      item.append(button);
      list.append(item);
    }
    draw();
    for (const file of files) {
      if (facts.has(file)) continue;
      const data = await read(file, controller.signal).catch(() => undefined);
      if (controller.signal.aborted) return;
      if (data) facts.set(file, data);
      draw();
    }
    job = undefined;
    draw();
  }
  function update(data?: Facts, file?: File) {
    selected = file;
    current = data;
    if (file && data && files.includes(file)) facts.set(file, data);
    draw();
    if (!data) return;
    get('name').textContent = file?.name ?? '';
    const { rows, score, advice } = detail(data, rules());
    get('score').textContent = score;
    get('advice').textContent = advice;
    for (const row of rows) {
      const item = document.createElement('li'),
        info = document.createElement('span'),
        badge = document.createElement('strong');
      info.textContent = row.label + ' · ' + row.actual;
      if (row.target) {
        const target = document.createElement('small');
        target.textContent = row.target;
        info.append(target);
      }
      badge.textContent = row.status;
      badge.dataset['status'] = row.status;
      item.append(info, badge);
      get('report').append(item);
    }
  }
  save.onclick = () => {
    if (!selected || !current) return;
    const lines = [
      'Sarkari247 · Document Requirement Checker',
      'Only the entered rules are checked. Portal acceptance is not guaranteed. PDF checks cover size and signature only.',
    ];
    for (const file of files.length ? files : [selected]) {
      const item = file === selected ? current : facts.get(file);
      lines.push('', file.name.replace(/[\r\n]/g, ' '));
      if (!item) {
        lines.push('Not checked');
        continue;
      }
      const report = detail(item, rules());
      lines.push(
        report.score,
        ...report.rows.map((row) =>
          [row.label, row.actual, row.target, row.status].filter(Boolean).join(' · '),
        ),
        report.advice,
      );
    }
    const link = document.createElement('a');
    link.download = 'requirements.txt';
    link.href = URL.createObjectURL(
      new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return { start, update, clear };
}
