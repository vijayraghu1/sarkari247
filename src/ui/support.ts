export function attachSupport(shared: () => boolean) {
  const get = (id: string) => document.getElementById(id)!;
  const offline = get('offline') as HTMLButtonElement;
  const status = get('offline-status');
  const text = get('report-text') as HTMLTextAreaElement;
  const report = get('report-note');
  const notice = () => (get('offline-notice').hidden = navigator.onLine);
  window.addEventListener('online', notice);
  window.addEventListener('offline', notice);
  get('report').onclick = async () => {
    text.value = [
      'Sarkari247 issue',
      'Page ' + location.pathname,
      'What I tried',
      'What I expected',
      'What happened',
      'Please omit personal data and filenames.',
    ].join('\n');
    text.hidden = false;
    try {
      await navigator.clipboard.writeText(text.value);
      report.textContent = 'Template copied. Nothing has been submitted.';
    } catch {
      text.select();
      report.textContent = 'Copy this template to record the issue. Nothing has been submitted.';
    }
  };
  let enabled = false;
  const update = async () => {
    if (!('serviceWorker' in navigator) || shared()) {
      offline.hidden = true;
      return;
    }
    try {
      enabled = !!(await navigator.serviceWorker.getRegistration('/'));
      offline.hidden = shared();
      offline.textContent = enabled ? 'Remove offline access' : 'Enable offline access';
    } catch {
      offline.hidden = true;
    }
  };
  get('support').ontoggle = () => {
    if ((get('support') as HTMLDetailsElement).open) void update();
  };
  offline.onclick = async () => {
    if (shared()) return;
    offline.disabled = true;
    try {
      if (enabled) {
        await (await navigator.serviceWorker.getRegistration('/'))?.unregister();
        status.textContent = 'Removed. Close all site tabs to finish.';
      } else {
        status.textContent = 'Preparing offline access…';
        const registration = await navigator.serviceWorker.register('/offline.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        const worker = registration.installing;
        if (worker)
          await new Promise<void>((resolve, reject) => {
            worker.onstatechange = () => {
              if (worker.state === 'activated' || worker.state === 'installed') resolve();
              if (worker.state === 'redundant') reject();
            };
          });
        status.textContent = 'Ready. Reopen the homepage to use basic tools offline.';
      }
      await update();
    } catch {
      status.textContent =
        'Offline storage is unavailable. Check your connection and browser settings.';
    } finally {
      offline.disabled = false;
    }
  };
  return () => {
    notice();
    (get('support') as HTMLDetailsElement).open = false;
    status.textContent = report.textContent = text.value = '';
    text.hidden = true;
    offline.hidden = shared();
  };
}
