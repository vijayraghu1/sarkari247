import { readFile, writeFile, readdir } from 'node:fs/promises';
import { URL } from 'node:url';
import { gzipSync } from 'node:zlib';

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
  const documents = [];
  for (const file of await readdir(new URL('_astro/', dir))) {
    if (file.startsWith('decode.')) continue;
    if (/^(?:pdf|ocr|eng\.|hin\.)/.test(file)) documents.push('_astro/' + file);
    else files.push('_astro/' + file);
  }
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'application/javascript',
    mjs: 'application/javascript',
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
  const imports = [];
  for (const pack of [false, true]) {
    for (const file of pack ? documents : files) {
      const type = types[file.split('.').at(-1)];
      if (!type) throw new Error(file);
      const key = file === 'index.html' ? '/' : '/' + file;
      const bytes = await read(file);
      const data = (pack ? gzipSync(bytes) : bytes).toString('base64');
      if (!pack) assets[key] = [type, data];
      else {
        assets[key] = [type, '', true];
        // Separate immutable scripts keep the worker entry small, including in private tabs.
        for (let start = 0; start < data.length; start += 800000) {
          const url = '_astro/offline-' + file.slice(7) + '-' + start + '.js';
          await writeFile(
            new URL(url, dir),
            'assets[' +
              JSON.stringify(key) +
              '][1]+=' +
              JSON.stringify(data.slice(start, start + 800000)) +
              ';',
          );
          imports.push('/' + url);
        }
      }
    }
    const script =
      'const assets=' +
      JSON.stringify(assets) +
      ',routes=' +
      JSON.stringify(pages) +
      ',security=' +
      JSON.stringify(security) +
      ';\n' +
      (pack ? 'importScripts(...' + JSON.stringify(imports) + ');\n' : '') +
      `
function decode(data){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data);
 const bytes=atob(data),out=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)out[i]=bytes.charCodeAt(i);
 return out;
}
self.addEventListener('fetch',event=>{
 const {request}=event;
 if(self.navigator.onLine||request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.search)return;
 const key=request.mode==='navigate'&&routes.includes(url.pathname)?'/':url.pathname;
 if(!Object.hasOwn(assets,key))return;
 const [type,data,compressed]=assets[key];
 const bytes=decode(data);
 const body=compressed?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
 event.respondWith(new Response(body,{headers:{...security,'Content-Type':type,'Cache-Control':'no-store'}}));
});`;
    if (script.length > 900000) throw new Error('Offline shell too large');
    await writeFile(new URL(pack ? 'offline-documents.js' : 'offline.js', dir), script);
  }
}
