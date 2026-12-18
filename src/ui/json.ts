import { jsonLimit, processJson, type JsonAction } from '../core/json';
import { recipeFor, tools } from '../core/registry';
export function attachJson() {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('json-' + id) as T;
  const input = get<HTMLTextAreaElement>('input'),
    output = get<HTMLTextAreaElement>('output');
  const file = get<HTMLInputElement>('file'),
    indent = get<HTMLSelectElement>('indent');
  const status = get('status'),
    feedback = get('feedback'),
    locate = get('locate');
  const copy = get<HTMLButtonElement>('copy'),
    save = get<HTMLButtonElement>('save');
  let revision = 0,
    offset = 0;
  function invalidate() {
    revision++;
    output.value = status.textContent = feedback.textContent = get('size').textContent = '';
    status.classList.remove('issue');
    input.removeAttribute('aria-invalid');
    locate.hidden = save.disabled = copy.disabled = true;
  }
  function run(action: JsonAction) {
    invalidate();
    const result = processJson(
      input.value,
      action,
      indent.value === 'tab' ? 'tab' : indent.value === '4' ? '4' : '2',
    );
    status.textContent = result.message;
    status.classList.toggle('issue', !result.ok || !!result.duplicates);
    input.setAttribute('aria-invalid', String(!result.ok));
    offset = result.position ?? 0;
    locate.hidden = result.position === undefined;
    if (!result.output) return;
    output.value = result.output;
    get('size').textContent = new Blob([result.output]).size / 1000 + ' KB';
    copy.disabled = save.disabled = false;
  }
  for (const action of ['format', 'minify', 'validate'] as const)
    get(action).onclick = () => run(action);
  input.oninput = invalidate;
  indent.onchange = () => {
    if (output.value) run('format');
  };
  locate.onclick = () => {
    input.focus();
    input.setSelectionRange(offset, Math.min(offset + 1, input.value.length));
  };
  function reset() {
    invalidate();
    input.value = file.value = '';
    indent.value = '2';
  }
  get('clear').onclick = () => {
    reset();
    input.focus();
  };
  function replace(text: string) {
    if (input.value && !window.confirm('Replace the current JSON input?')) return;
    input.value = text;
    run('format');
  }
  get('example').onclick = () =>
    replace(
      '{"id":9007199254740993,"name":"Sarkari247","tools":["Format","Validate","Minify"],"free":true}',
    );
  get('open').onclick = () => file.click();
  async function load(item: File) {
    const current = ++revision;
    try {
      if (item.size > jsonLimit) throw new Error();
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await item.arrayBuffer());
      if (current === revision) replace(text);
    } catch {
      if (current === revision) feedback.textContent = 'Choose a UTF-8 file up to 500 KB.';
    }
  }
  file.onchange = () => {
    const item = file.files?.[0];
    file.value = '';
    if (item) void load(item);
  };
  input.ondrop = (event) => {
    const item = event.dataTransfer?.files[0];
    if (item) {
      event.preventDefault();
      void load(item);
    }
  };
  copy.onclick = async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(output.value);
      if (current === revision) feedback.textContent = 'JSON copied.';
    } catch {
      if (current === revision) {
        output.select();
        feedback.textContent = 'Use your device’s Copy command.';
      }
    }
  };
  save.onclick = () => {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([output.value], { type: 'application/json' }));
    link.href = url;
    link.download = 'result.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  tools.validate('text', 1, recipeFor(['T17']));
  window.addEventListener('pagehide', reset);
  reset();
  return { reset };
}
