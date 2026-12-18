export function sharedMode() {
  try {
    return sessionStorage.getItem('s247.shared') === 'on';
  } catch {
    return history.state?.shared === true;
  }
}
type Action = 'start' | 'next' | 'end' | 'idle';
const actions = {
  start: [
    'Start shared session?',
    'Start with an empty workspace and hide personal favorites. Changes stay in this tab. Shared sessions reset after 10 minutes of inactivity, with a warning at 9 minutes.',
    'Start shared session',
  ],
  next: [
    'Ready for the next customer?',
    'This discards unsaved text, files, results, history and temporary favorites. Shared mode stays on.',
    'Clear this session',
  ],
  end: [
    'Exit shared mode?',
    'This discards unsaved work and shows personal preferences and favorites again.',
    'Clear and exit',
  ],
  idle: [
    'Still working?',
    'After 10 minutes of inactivity your shared workspace will be cleared. Extend the session to keep working.',
    'Keep working',
  ],
} as const;
export function attachShared(reset: (enabled: boolean) => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#session-dialog')!;
  const bar = document.querySelector<HTMLElement>('#shared-bar')!;
  const confirm = document.querySelector<HTMLButtonElement>('#mode-confirm')!;
  const back = document.querySelector<HTMLButtonElement>('#mode-back')!;
  let enabled = sharedMode(),
    action: Action = 'start';
  const minute = 60_000;
  let last = Date.now(),
    timer: number | undefined;
  function show(which: Action) {
    action = which;
    const [title, message, label] = actions[action];
    dialog.querySelector('h2')!.textContent = title;
    dialog.querySelector('p')!.textContent = message;
    confirm.textContent = label;
    back.textContent = which === 'idle' ? 'Clear now' : 'Cancel';
    if (!dialog.open) dialog.showModal();
    if (which === 'idle') confirm.focus();
  }
  function display() {
    document.documentElement.toggleAttribute('data-shared', enabled);
    bar.hidden = !enabled;
  }
  function transition(shared: boolean) {
    enabled = shared;
    try {
      if (enabled) sessionStorage.setItem('s247.shared', 'on');
      else sessionStorage.removeItem('s247.shared');
    } catch {
      /* Navigation also carries a non-sensitive shared flag for restricted browsers. */
    }
    if (dialog.open) dialog.close();
    display();
    reset(enabled);
    last = Date.now();
    schedule();
  }
  function schedule() {
    window.clearTimeout(timer);
    if (!enabled) return;
    const elapsed = Date.now() - last;
    if (elapsed >= 10 * minute) {
      transition(true);
      return;
    }
    if (elapsed >= 9 * minute) {
      show('idle');
      timer = window.setTimeout(schedule, 10 * minute - elapsed);
    } else timer = window.setTimeout(schedule, 9 * minute - elapsed);
  }
  function touch() {
    if (!enabled) return;
    if (Date.now() - last >= 10 * minute) {
      transition(true);
      return;
    }
    if (dialog.open && action === 'idle') return;
    last = Date.now();
  }
  confirm.onclick = () => {
    if (action === 'idle') {
      dialog.close();
      last = Date.now();
      schedule();
    } else transition(action !== 'end');
  };
  back.onclick = () => {
    if (action === 'idle') transition(true);
    else dialog.close();
  };
  dialog.oncancel = (e) => {
    if (action === 'idle') {
      e.preventDefault();
      confirm.click();
    }
  };
  document
    .querySelectorAll<HTMLButtonElement>('[data-share]')
    .forEach((button) => (button.onclick = () => show('start')));
  document.querySelector<HTMLButtonElement>('#next-customer')!.onclick = () => show('next');
  document.querySelector<HTMLButtonElement>('#exit-shared')!.onclick = () => show('end');
  for (const type of ['pointerdown', 'keydown', 'input', 'wheel'])
    document.addEventListener(type, touch, { capture: true, passive: true });
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  display();
  schedule();
}
