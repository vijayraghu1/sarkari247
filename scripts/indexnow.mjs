// Manual release command only. Never imported by the site or the build.
import assert from 'node:assert/strict';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { proof, urls } from './check-live.mjs';

const root = 'https://sarkari247.com';
const send = argv[2] === '--send';
const paths = new Set(argv.slice(send ? 3 : 2));
assert(paths.size, 'Supply changed page paths, for example /tools/merge-pdf/');
const log = '.cache/indexnow.json';
const receipts = existsSync(log) ? JSON.parse(readFileSync(log, 'utf8')) : {};
const changes = {};
for (const path of paths) {
  const url = root + path;
  assert(
    /^\/(?:[a-z0-9-]+\/)*$/.test(path) && urls.includes(url),
    'Expected a public canonical path in the current sitemap',
  );
  const html = readFileSync('dist' + path + 'index.html', 'utf8');
  const content = html.match(/<article [^>]*id="guide"[^>]*>[\s\S]*?<\/article>/)?.[0];
  const main = html.match(/<main[\s\S]*?<\/main>/)?.[0];
  assert(main);
  const hash = createHash('sha256')
    .update(
      JSON.stringify([
        html.match(/<title>.*?<\/title>/)?.[0],
        html.match(/<meta name="description".*?>/)?.[0],
        path.startsWith('/tools/') && path !== '/tools/' ? (content ?? main) : main,
      ]),
    )
    .digest('hex');
  if (receipts[url] !== hash) changes[url] = hash;
}
const urlList = Object.keys(changes);
assert(urlList.length <= 10000);
console.log('New or changed public URLs', urlList.length, urlList);
if (send && urlList.length) {
  const response = await globalThis.fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(45000),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: 'sarkari247.com',
      key: proof,
      keyLocation: root + '/indexnow.txt',
      urlList,
    }),
  });
  assert([200, 202].includes(response.status), 'IndexNow returned HTTP ' + response.status);
  mkdirSync('.cache', { recursive: true });
  writeFileSync(log, JSON.stringify({ ...receipts, ...changes }, null, 2));
  console.log(
    'IndexNow HTTP',
    response.status,
    response.status === 202 ? 'Accepted pending verification' : 'Received',
  );
} else if (!send) console.log('Dry run. No URLs submitted.');
