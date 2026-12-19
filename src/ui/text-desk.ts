import { Session, textArtifact } from '../core/session';
import { problem } from '../core/errors';
import { type Counts, checkText } from '../core/text';
import { runText } from './text-job';

export function attachTextDesk() {
  const session = new Session<ReturnType<typeof textArtifact>>();
  let draft = document.querySelector<HTMLTextAreaElement>('#draft')!;
  const status = document.querySelector<HTMLElement>('#job-message')!;
  const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!;
  let version = 0;
  const cells = document.querySelectorAll<HTMLElement>('.metrics td');
  function stats(before?: Counts, after?: Counts) {
    for (const [index, key] of (['words', 'characters', 'points'] as const).entries()) {
      cells[index * 2]!.textContent = before?.[key].toLocaleString('en-US') ?? '—';
      cells[index * 2 + 1]!.textContent = after?.[key].toLocaleString('en-US') ?? '—';
    }
  }
  function refresh() {
    const busy = session.busy;
    const empty = !draft.value;
    draft.readOnly = busy;
    button('example').hidden = !empty || busy;
    button('clean').disabled = button('count').disabled = busy || empty;
    button('copy-text').disabled = busy || empty;
    button('cancel').hidden = !busy;
    button('undo').disabled = !session.canUndo || busy;
    button('empty-text').disabled = empty && !session.canUndo && !busy;
  }
  let timer = 0,
    live: AbortController | undefined;
  function stopLive() {
    window.clearTimeout(timer);
    live?.abort();
    live = undefined;
  }
  function liveCount() {
    stopLive();
    if (!draft.value) return;
    const ticket = version;
    timer = window.setTimeout(async () => {
      live = new AbortController();
      try {
        const result = await runText(draft.value, false, live.signal);
        if (version === ticket) stats(result.before, result.after);
      } catch (error) {
        if (version === ticket) status.textContent = problem(error);
      }
    }, 240);
  }
  function load(value: string) {
    version++;
    session.reset();
    draft.value = value;
    status.textContent = '';
    stats();
    liveCount();
    refresh();
  }
  async function run(cleaning: boolean) {
    if (session.busy) return;
    stopLive();
    const ticket = ++version;
    try {
      checkText(draft.value);
      if (!session.current || session.current.value !== draft.value)
        session.start(textArtifact(draft.value));
      const job = session.run(
        (input, signal) => runText(input.value, cleaning, signal),
        cleaning ? (out) => textArtifact(out.text) : undefined,
      );
      status.textContent = cleaning ? 'Cleaning and counting…' : 'Counting…';
      refresh();
      const result = await job;
      if (ticket !== version) return;
      if (draft.value !== result.text) draft.value = result.text;
      stats(result.before, result.after);
      status.textContent = cleaning
        ? 'Cleanup complete. Counts reflect the text shown.'
        : 'Counts updated.';
    } catch (error) {
      if (ticket === version) status.textContent = problem(error);
    } finally {
      if (ticket === version) refresh();
    }
  }
  function edited() {
    version++;
    session.reset();
    status.textContent = '';
    stats();
    liveCount();
    refresh();
  }
  draft.oninput = edited;
  button('copy-text').onclick = async () => {
    const ticket = version;
    try {
      await navigator.clipboard.writeText(draft.value);
      if (ticket === version)
        status.textContent = 'Copied. Clearing this tab leaves the system clipboard unchanged.';
    } catch {
      if (ticket !== version) return;
      draft.select();
      status.textContent = 'Text selected. Use your device’s Copy command.';
    }
  };
  button('example').onclick = () => {
    load('  One   small   step.  \n\n\nनमस्ते   दुनिया  👩‍💻');
    draft.focus();
  };
  button('count').onclick = () => void run(false);
  button('clean').onclick = () => void run(true);
  button('cancel').onclick = () => {
    session.cancel();
    draft.focus();
  };
  button('undo').onclick = () => {
    const previous = session.undo();
    if (!previous) return;
    version++;
    draft.value = previous.value;
    stats();
    liveCount();
    refresh();
    status.textContent = 'Original text restored.';
  };
  button('empty-text').onclick = () => {
    load('');
    draft.focus();
  };
  load('');
  return {
    load,
    reset: () => {
      // Discard native editor history as well as the application undo stack.
      load('');
      const fresh = draft.cloneNode(false) as HTMLTextAreaElement;
      draft.replaceWith(fresh);
      draft = fresh;
      draft.oninput = edited;
    },
    hasWork: () => Boolean(draft.value || session.canUndo || session.busy),
  };
}
