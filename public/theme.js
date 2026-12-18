try {
  if (
    globalThis.sessionStorage.getItem('s247.shared') !== 'on' &&
    globalThis.localStorage.getItem('s247.theme') === 'dark'
  )
    globalThis.document.documentElement.dataset.theme = 'dark';
} catch {
  // Private browsing may disallow storage.
}
