export function attachSupport(shared: () => boolean) {
  const get = (id: string) => document.getElementById(id)!;
  const offline = get('offline') as HTMLButtonElement;
  const status = get('offline-status');
  const text = get('report-text') as HTMLTextAreaElement;
  const report = get('report-note');
  const choice = get('offline-choice'),
    documents = get('offline-documents') as HTMLInputElement;
  const notice = () => {
    const banner = get('offline-notice');
    banner.hidden = navigator.onLine;
    if (!banner.hidden)
      banner.textContent = navigator.serviceWorker?.controller?.scriptURL.endsWith(
        '/offline-documents.js',
      )
        ? 'Offline · PDF, Hindi and English OCR, text, calculators and basic images are available.'
        : 'Offline · Use calculators, text, JSON and basic images. To add PDF and OCR, enable the larger offline pack when connected.';
  };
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
    choice.hidden = true;
    offline.disabled = true;
    if (!('serviceWorker' in navigator) || shared()) {
      offline.hidden = true;
      return;
    }
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      enabled = !!registration;
      documents.checked = !!registration?.active?.scriptURL.endsWith('/offline-documents.js');
      choice.hidden = shared() || enabled;
      offline.disabled = false;
      if (enabled && !status.textContent)
        status.textContent = documents.checked
          ? 'Installed with PDF and OCR.'
          : 'Basic pack installed. Remove it to change packs.';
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
        const full = documents.checked;
        choice.hidden = true;
        const registration = await navigator.serviceWorker.register(
          full ? '/offline-documents.js' : '/offline.js',
          {
            scope: '/',
            updateViaCache: 'none',
          },
        );
        const worker = registration.installing;
        if (worker)
          await new Promise<void>((resolve, reject) => {
            worker.onstatechange = () => {
              if (worker.state === 'activated' || worker.state === 'installed') resolve();
              if (worker.state === 'redundant') reject();
            };
          });
        status.textContent =
          'Ready. Reopen the homepage for offline ' +
          (full ? 'tools including PDF and OCR.' : 'basic tools.');
      }
      await update();
    } catch {
      status.textContent =
        'Offline storage is unavailable. Check your connection and browser settings.';
    } finally {
      offline.disabled = false;
      choice.hidden = shared() || enabled;
    }
  };
  return () => {
    notice();
    (get('support') as HTMLDetailsElement).open = false;
    status.textContent = report.textContent = text.value = '';
    text.hidden = true;
    offline.hidden = shared();
    choice.hidden = true;
  };
}
