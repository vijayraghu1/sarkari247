import { readFile, writeFile, readdir } from 'node:fs/promises';
import { URL } from 'node:url';

// The document and worker both keep connect-src 'none'. Package only the small static
// shell in the opt-in service worker rather than fetching or caching workspace requests.
export async function buildOffline(dir) {
  const read = (path) => readFile(new URL(path, dir));
  const header = (await read('_headers')).toString().split(/\r?\n\r?\n/)[0];
  const security = Object.fromEntries(
    header
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const i = line.indexOf(':');
        return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
      }),
  );
  const files = [
    'index.html',
    'theme.js',
    'mark.svg',
    'calculator.svg',
    'toolbox.svg',
    'app.webmanifest',
  ];
  for (const file of await readdir(new URL('_astro/', dir))) {
    if (!/^(?:pdf|ocr|eng\.|hin\.|decode\.)/.test(file)) files.push('_astro/' + file);
  }
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'application/javascript',
    css: 'text/css',
    woff2: 'font/woff2',
    svg: 'image/svg+xml',
    webmanifest: 'application/manifest+json',
  };
  const pages = Array.from(
    (await read('sitemap.xml'))
      .toString()
      .matchAll(/<loc>https:\/\/sarkari247\.com(\/tools\/[^<]*)<\/loc>/g),
    (m) => m[1],
  );
  const assets = {};
  for (const file of files) {
    const type = types[file.split('.').at(-1)];
    if (!type) throw new Error(file);
    assets[file === 'index.html' ? '/' : '/' + file] = [
      type,
      (await read(file)).toString('base64'),
    ];
  }
  const script =
    'const assets=' +
    JSON.stringify(assets) +
    ',routes=' +
    JSON.stringify(pages) +
    ',security=' +
    JSON.stringify(security) +
    ';\n' +
    `
self.addEventListener('fetch',event=>{
 const {request}=event;
 if(self.navigator.onLine||request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.search)return;
 const key=request.mode==='navigate'&&routes.includes(url.pathname)?'/':url.pathname;
 if(!Object.hasOwn(assets,key))return;
 const [type,data]=assets[key];
 event.respondWith(new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{...security,'Content-Type':type,'Cache-Control':'no-store'}}));
});`;
  if (script.length > 900000) throw new Error('Offline shell too large');
  await writeFile(new URL('offline.js', dir), script);
}
