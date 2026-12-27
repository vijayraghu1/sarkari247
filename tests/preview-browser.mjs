import { journeys } from './journeys.mjs';
import { wordChecks } from './pdf-word.mjs';
import { docxChecks } from './word-pdf.mjs';
import { formChecks } from './pdf-form.mjs';
import { protectChecks } from './protect.mjs';
import { cleanerChecks } from './pdf-cleaner.mjs';
import assert from 'node:assert/strict';
import console from 'node:console';
import { URL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { argv } from 'node:process';
import { chromium, firefox } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { PDFDocument } from 'pdf-lib';
import { compressorChecks } from './compressor.mjs';
import { compareChecks, resizeToFitChecks } from './image-compare.mjs';
import { resizeChecks, frameChecks } from './resizer.mjs';
import { cropChecks, cropFrameChecks } from './crop.mjs';
import { converterChecks, formatChecks } from './converter.mjs';
import { checkerChecks, reportChecks } from './checker.mjs';
import { ocrChecks } from './pdf-ocr.mjs';
import { editingChecks } from './pdf-edit.mjs';
import { mergeChecks } from './merge-plan.mjs';
import { splitChecks } from './split-output.mjs';
import { organizerChecks } from './organizer.mjs';
import { compressionChecks } from './pdf-compression.mjs';
import { pageImageChecks } from './page-images.mjs';
import { objectChecks } from './pdf-objects.mjs';
import { typingChecks } from './pdf-typing.mjs';
import { languageChecks, fontChecks } from './pdf-languages.mjs';
import { documentChecks } from './pdf-compose.mjs';
import { designChecks } from './pdf-design.mjs';
import { advancedChecks } from './pdf-advanced.mjs';
import { ribbonChecks, rotationChecks, blankFormChecks } from './pdf-ribbon.mjs';
import { paragraphChecks, expandedOcrChecks } from './pdf-paragraph.mjs';
import { correctionChecks } from './pdf-corrections.mjs';
import { moveChecks } from './move-marks.mjs';
import { pdfChecks, sheetChecks } from './photo-pdf.mjs';
import { ageChecks } from './age.mjs';
import { nativeStudioChecks, studioChecks, quickStudioChecks } from './pdf-studio.mjs';

// Fulfil every request locally and apply the static headers to the test preview.
const origin = 'https://preview.invalid';
const headers = Object.fromEntries(
  readFileSync('dist/_headers', 'utf8')
    .trim()
    .split(/\r?\n\r?\n/)[0]
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const i = line.indexOf(':');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);
const assets = new Set(
  readdirSync('dist', { recursive: true }).map((file) => file.replaceAll('\\', '/')),
);
const blocked = [];
const browser = argv.includes('--chrome')
  ? await chromium.launch({ channel: 'chrome' })
  : await firefox.launch();
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
    if (url.origin !== origin || request.method() !== 'GET' || url.search || !assets.has(path)) {
      blocked.push(url.href);
      return route.abort();
    }
    return route.fulfill({ headers, path: 'dist/' + path });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const click = async (selector) => page.locator(selector).first().click();
  const visible = async () => page.locator('.card:visible').count();
  const fit = async () =>
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
  const accessibility = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(
      violations.map((v) => [v.id, v.nodes.slice(0, 3).map((node) => node.target)]),
      [],
    );
  };
  await page.setViewportSize({ width: 360, height: 800 });
  const urls = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => m[1],
  );
  await page.goto(origin + '/');
  const eager = await page.evaluate(() =>
    globalThis.performance
      .getEntriesByType('resource')
      .some((r) => /image\.worker-|pdf-(colors|tables)\./.test(r.name)),
  );
  assert.equal(eager, false, 'Pixel processing should only load when requested');
  await journeys(page, origin, fit);
  await fontChecks(page, origin, fit);
  await quickStudioChecks(page, origin);
  await studioChecks(page, origin, fit, accessibility);
  if (argv.includes('--chrome')) {
    await nativeStudioChecks(page, origin);
    await nativeStudioChecks(page, origin, true);
  }
  await compareChecks(page, origin, fit, accessibility, argv.includes('--chrome'));
  await resizeToFitChecks(page, origin, fit, accessibility);
  await frameChecks(page, origin, fit, accessibility);
  await cropFrameChecks(page, origin, fit, accessibility, argv.includes('--chrome'));
  await formatChecks(page, origin, fit, accessibility);
  await sheetChecks(page, origin, fit, accessibility);
  await reportChecks(page, origin, fit, accessibility);
  await mergeChecks(page, origin, fit, accessibility);
  await splitChecks(page, origin, fit, accessibility);
  await organizerChecks(page, origin, fit, accessibility);
  await compressionChecks(page, origin, fit, accessibility);
  await pageImageChecks(page, origin, fit, accessibility);
  await objectChecks(page, origin, fit, accessibility);
  await typingChecks(page, origin, fit, accessibility);
  await languageChecks(page, origin, fit, accessibility);
  await paragraphChecks(page, origin, fit, accessibility);
  await documentChecks(page, origin, fit, accessibility);
  await designChecks(page, origin, fit, accessibility);
  await advancedChecks(page, origin, fit, accessibility);
  await ribbonChecks(page, origin, fit, accessibility);
  await rotationChecks(page, origin);
  await blankFormChecks(page, origin);
  await expandedOcrChecks(page, origin, fit, accessibility);
  await correctionChecks(page, origin, fit, accessibility);
  await wordChecks(page, origin, fit, accessibility);
  await docxChecks(page, origin, fit, accessibility);
  await formChecks(page, origin, fit, accessibility);
  await protectChecks(page, origin, fit, accessibility);
  await cleanerChecks(page, origin, fit, accessibility);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const url of urls) {
    const path = new URL(url).pathname;
    await page.goto(origin + path);
    await fit();
    assert.equal(await page.locator('.footer-credit strong').innerText(), 'Vijay Raghuwanshi');
    assert.equal(await page.locator('h1:visible').count(), 1, path);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), url);
    const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    assert.equal(data.url, url);
    if (path.startsWith('/categories/')) {
      assert.equal(await page.locator('.category-links a').count(), data.mainEntity.numberOfItems);
      await accessibility();
    }
    if (path.startsWith('/workflows/')) await accessibility();
    if (path.startsWith('/tools/') && path !== '/tools/') {
      assert.equal(await page.locator('#guide-summary').innerText(), data.description);
      assert(await page.locator('#guide-input').isVisible());
      assert(await page.locator('#guide-output').isVisible());
      assert.equal(
        new URL(data.relatedLink[0]).pathname,
        await page.locator('#guide-route').getAttribute('href'),
      );
      assert(await page.locator('#guide').isVisible());
      assert(await page.locator('#guide-answer').isVisible());
      assert.equal(
        new URL(data.breadcrumb.itemListElement.at(-2).item).pathname,
        await page.locator('#guide-category').getAttribute('href'),
      );
      assert.equal(
        await page.locator('h1').innerText(),
        await page.locator('#guide-name').innerText(),
        path,
      );
    }
  }
  await page.goto(origin);
  await page.locator('#search').fill('join pdf');
  await click('#clear-search');
  assert.equal(await visible(), 8);
  await page.locator('#search').fill('join pdf');
  await page.keyboard.press('Enter');
  await page.locator('#pages-title').waitFor();
  assert.equal(
    await page.locator('#guide-route').getAttribute('href'),
    '/workflows/combine-documents/',
  );
  await click('#switch-tool');
  await page.locator('#quick-query').fill('json');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.locator('#json-title').waitFor();
  await page.locator('#json-input').fill('{"draft":42}');
  await page.keyboard.press('Control+k');
  await page.locator('#quick-query').fill('compress');
  await fit();
  await page.keyboard.press('Escape');
  await page.locator('#quick-tools').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#json-input').inputValue(), '{"draft":42}');
  console.log('Quick search, keyboard navigation and returning to the draft passed.');
  await page.goto(origin + '/tools/');
  await click('[data-filter="PDF"]');
  await page.keyboard.press('Control+k');
  assert.equal(page.url(), origin + '/tools/');
  await page.locator('#search').fill('compress');
  assert.equal(await visible(), 1);
  await click('.card:visible .details');
  assert.equal(page.url(), origin + '/tools/compress-pdf/');
  await page.goBack();
  await page.locator('#search').waitFor();
  assert.equal(await page.locator('#search').inputValue(), 'compress');
  assert.equal(await page.locator('[data-filter="PDF"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await visible(), 1);
  assert(!JSON.stringify(await page.evaluate(() => globalThis.history.state)).includes('compress'));
  await click('[data-filter="All"]');
  assert((await visible()) > 1);
  await click('#clear-search');
  assert.equal(await visible(), urls.filter((url) => /\/tools\/[^/]+\/$/.test(url)).length);
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]);
  await page.goto(origin);
  await page.locator('#picker').setInputFiles({
    name: 'local.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await click('#workspace-pdf');
  await page.locator('#pages-files li').first().waitFor();
  assert.equal(page.url(), origin + '/tools/pdf-page-organizer/');
  assert.match(await page.locator('#pages-files').innerText(), /local\.pdf/);
  await click('#pages-clear');
  await page.goBack();
  await click('#clear');
  assert(await page.locator('#workspace-pdf').isHidden());
  console.log('Filtered search, history, live directory and PDF handoff passed.');
  await editingChecks(page, origin, fit, accessibility);
  await moveChecks(page, origin, fit, accessibility, argv.includes('--chrome'));
  await ocrChecks(page, origin, fit, accessibility);
  await page.goto(origin + '/tools/');
  assert(await page.locator('#directory-summary').isVisible());
  assert(await page.locator('#site-summary').isHidden());
  assert.equal(await page.evaluate(() => globalThis.scrollY), 0);
  await click('#directory-summary a[href="/tools/unit-converter/"]');
  await page.locator('#unit-title').waitFor();
  await page.evaluate(() => {
    globalThis.dispatchEvent(new globalThis.PageTransitionEvent('pageshow', { persisted: true }));
  });
  assert.equal(page.url(), origin + '/tools/unit-converter/');
  assert(await page.locator('#unit-title').isVisible());
  await click('.brand');
  assert(await page.locator('#site-summary').isVisible());
  assert(await page.locator('#directory-summary').isHidden());
  await click('.bottom [href="#favorites"]');
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  assert.equal(page.url(), origin + '/#favorites');
  assert(await page.locator('#main:focus').count());
  await page.goto(origin + '/#compress');
  await page.locator('#workspace-heading').waitFor();
  assert.equal(page.url(), origin + '/tools/image-compressor/');
  await page.locator('#guide .related a').first().click();
  assert.equal(page.url(), origin + '/tools/image-resizer/');
  await page.goBack();
  await page.getByRole('heading', { level: 1, name: 'Image Compressor' }).waitFor();
  console.log(
    'Checked direct entry for',
    urls.length,
    'pages, old hash routes, related links and history.',
  );
  for (const width of [1536, 390, 320, 768, 800, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 });
    await page.goto(origin);
    await page.mouse.move(0, 0);
    await page.evaluate(() => globalThis.document.fonts.ready);
    assert.equal(await visible(), 8);
    await fit();
    if ([1536, 390].includes(width))
      await page.screenshot({ path: 'test-results/home-' + width + '.png' });
    await click('[data-filter="PDF"]');
    assert.equal(await visible(), 16);
    await click('#expand');
    assert.equal(await visible(), urls.filter((url) => /\/tools\/[^/]+\/$/.test(url)).length);
    await fit();
    await click('[data-opens="more"]');
    await click('#more [data-filter="Developer"]');
    assert.equal(await visible(), 1);
    await click('[data-filter="All"]');
    await page.keyboard.press('Control+k');
    await page.keyboard.type('join pdf');
    assert.equal(await visible(), 1);
    await click('.card:visible .details');
    assert.equal(await page.locator('#pages-title').innerText(), 'Merge PDF');
    await page.keyboard.press('Escape');
    console.log('Preview passed at', width, 'px');
  }
  await page.goto(origin);
  await click('#expand');
  await cropChecks(page);
  await converterChecks(page);
  await checkerChecks(page);
  await pdfChecks(page);
  await ageChecks(page);
  await click('[href="/tools/"]:visible');
  await click('[data-id="T14"] .details');
  assert.match(page.url(), /\/tools\/date-difference-calculator\/$/);
  const diff = (name) => page.locator('#diff-' + name);
  await diff('start').fill('2024-03-11');
  await diff('end').fill('2024-03-08');
  await diff('go').click();
  assert(await diff('error').isVisible());
  await diff('swap').click();
  assert.equal(await diff('days').innerText(), '3 days');
  await diff('inclusive').check();
  assert.equal(await diff('days').innerText(), '4 days');
  assert.equal(await diff('weekends').innerText(), '2');
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
  }
  await diff('reset').click();
  assert(await diff('details').isHidden());
  assert.equal(await diff('start').inputValue(), '');
  assert.equal(await diff('inclusive').isChecked(), false);
  await page.reload();
  assert(await diff('title').isVisible());
  await click('.brand');
  console.log('Date difference, swap, inclusive counting, reset and direct entry passed.');
  await click('[href="/tools/"]:visible');
  await click('[data-id="T17"] .details');
  assert.equal(page.url(), origin + '/tools/json-formatter-validator/');
  const json = (id) => page.locator('#json-' + id);
  await json('example').click();
  await page.setViewportSize({ width: 1366, height: 850 });
  await fit();
  await page.screenshot({ path: 'test-results/json-desktop.png' });
  assert.match(await json('output').inputValue(), /9007199254740993/);
  await json('indent').selectOption('tab');
  assert.match(await json('output').inputValue(), /\n\t"id"/);
  await json('input').fill('{\n"x":1,}');
  assert(await json('save').isDisabled());
  await json('validate').click();
  assert.match(await json('status').innerText(), /Line 2, column 6/);
  await json('locate').click();
  assert.equal(
    await json('input').evaluate((el) => 'selectionStart' in el && el.selectionStart),
    7,
  );
  await json('clear').click();
  const payload = '{"k": 1,"\\u006b": 2}';
  await json('file').setInputFiles({
    name: 'example.json',
    mimeType: 'application/json',
    buffer: Buffer.from(payload),
  });
  await json('locate').waitFor();
  assert.match(await json('status').innerText(), /Duplicate key/);
  await json('minify').click();
  assert.equal(await json('output').inputValue(), payload.replaceAll(' ', ''));
  await page.setViewportSize({ width: 320, height: 800 });
  await fit();
  await accessibility();
  await page.screenshot({ path: 'test-results/json-mobile.png' });
  if (argv.includes('--chrome')) {
    const [download] = await Promise.all([page.waitForEvent('download'), json('save').click()]);
    assert.equal(readFileSync(await download.path(), 'utf8'), payload.replaceAll(' ', ''));
  }
  await json('clear').click();
  await page.reload();
  await json('title').waitFor();
  assert.equal(await json('input').inputValue(), '');
  await click('[href="/tools/"]:visible');
  await click('[data-id="T12"] .details');
  const pct = (id) => page.locator('#pct-' + id);
  assert.equal(page.url(), origin + '/tools/percentage-calculator/');
  assert.equal(await pct('result').innerText(), '30');
  await pct('mode').selectOption('change');
  await pct('a').fill('0');
  await pct('b').fill('100');
  assert(await pct('error').isVisible());
  assert(await pct('copy').isDisabled());
  await pct('a').fill('80');
  assert.equal(await pct('result').innerText(), '25%');
  await pct('mode').selectOption('decrease');
  await pct('example').click();
  assert.equal(await pct('result').innerText(), '640');
  await page.setViewportSize({ width: 320, height: 820 });
  await fit();
  await accessibility();
  await pct('reset').click();
  assert.equal(await pct('a').inputValue(), '');
  await page.reload();
  await pct('title').waitFor();
  await click('[href="/tools/"]:visible');
  await click('[data-id="T15"] .details');
  assert.match(page.url(), /\/tools\/unit-converter\/$/);
  const unit = (id) => page.locator('#unit-' + id);
  assert.equal(await unit('result').innerText(), '2.54 cm');
  await unit('swap').click();
  await unit('amount').fill('2.54');
  assert.equal(await unit('result').innerText(), '1 in');
  await unit('group').selectOption('Temperature');
  await unit('amount').fill('-274');
  assert(await unit('error').isVisible());
  assert(await unit('copy').isDisabled());
  await unit('amount').fill('0');
  assert.equal(await unit('result').innerText(), '32 °F');
  await unit('group').selectOption('Data storage');
  await unit('from').selectOption('MiB');
  await unit('to').selectOption('B');
  await unit('amount').fill('1');
  assert.equal(await unit('result').innerText(), '1048576 B');
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await fit();
    if (width !== 320) await page.screenshot({ path: 'test-results/units-' + width + '.png' });
  }
  await unit('reset').click();
  assert.equal(await unit('result').innerText(), '2.54 cm');
  await accessibility();
  await page.reload();
  await unit('title').waitFor();
  await click('.brand');
  console.log('Unit conversions, validation, reset, accessibility and direct entry passed.');
  await resizeChecks(page);
  await compressorChecks(page);
  await page.setViewportSize({ width: 1440, height: 1024 });
  await click('[data-view="list"]');
  assert(await page.locator('#cards.list').isVisible());
  await click('.favorite');
  await click('#navigation [href="#favorites"]');
  assert.equal(await visible(), 1);
  await page.reload();
  assert.equal(await visible(), 1);
  await click('.card:visible .favorite');
  assert.equal(await visible(), 0);
  await click('.brand');
  await click('.flow');
  assert.match(page.url(), /\/tools\/image-cropper-rotator\/$/);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto(origin);
  await accessibility();
  await click('#theme');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.screenshot({ path: 'test-results/dark.png' });
  await accessibility();
  await click('#theme');
  await page.setViewportSize({ width: 390, height: 844 });
  await accessibility();
  await click('.hamburger');
  await click('#navigation [href="#workspace"]');
  await fit();
  await accessibility();
  const pick = async (bytes) =>
    page.locator('#picker').setInputFiles({
      name: 'private-name.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.alloc(bytes),
    });
  await pick(20000);
  assert.match(await page.locator('#result').innerText(), /Exactly/);
  await pick(20001);
  assert.match(await page.locator('#result').innerText(), /1 byte over/);
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.screenshot({ path: 'test-results/workspace.png' });
  await accessibility();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#unit').selectOption('1000000');
  assert.match(await page.locator('#result').innerText(), /under/);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  await page
    .locator('#picker')
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png });
  await page.locator('#photo').waitFor();
  await click('#clear');
  assert.equal(await page.locator('#filename').textContent(), '');
  assert.equal(await page.locator('#photo').getAttribute('src'), null);
  assert(!JSON.stringify(await context.storageState()).includes('private-name'));
  await click('.bottom [data-search]');
  assert(await page.locator('#quick-query:focus').count());
  assert.equal(page.url(), origin + '/#workspace');
  await click('#quick-close');
  assert(await page.locator('#workspace').isVisible());
  await click('.bottom [data-home]');
  await click('.bottom [data-search]');
  assert(
    await page.locator('#search').evaluate((input) => input === globalThis.document.activeElement),
  );
  await click('.flow[data-steps="T10,T09"]');
  const draft = page.locator('#draft');
  await draft.fill('  नमस्ते   दुनिया  👩‍💻');
  await click('#clean');
  await page.getByText(/Cleanup complete/).waitFor();
  assert.equal(await draft.inputValue(), 'नमस्ते दुनिया 👩‍💻');
  assert.equal(await page.locator('.metrics tbody tr:first-child td:last-child').innerText(), '2');
  await fit();
  await accessibility();
  await page.setViewportSize({ width: 390, height: 1150 });
  await page.screenshot({ path: 'test-results/text-mobile.png' });
  await click('#undo');
  assert.equal(await draft.inputValue(), '  नमस्ते   दुनिया  👩‍💻');
  await click('#empty-text');
  await page.setViewportSize({ width: 1280, height: 820 });
  await click('#navigation [href="#workspace"]');
  const txt = async (value) =>
    page.locator('#picker').setInputFiles({
      name: 'local-test.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(value),
    });
  await txt('  Private   sample A');
  await click('#read-text');
  await draft.waitFor();
  assert.equal(await draft.inputValue(), '  Private   sample A');
  await page.evaluate(() => {
    globalThis.document.querySelector('#clean').click();
    globalThis.document.querySelector('#cancel').click();
  });
  await page.getByText(/Cancelled/).waitFor();
  assert.equal(await draft.inputValue(), '  Private   sample A');
  await click('#clean');
  await page.getByText(/Cleanup complete/).waitFor();
  await fit();
  await accessibility();
  await click('.brand');
  await click('.favorite');
  await click('.actions [data-share]');
  await click('#mode-confirm');
  assert.equal(await draft.inputValue(), '');
  assert.equal(await page.locator('#filename').textContent(), '');
  assert.equal(await page.locator('.favorite[aria-pressed=true]').count(), 0);
  await page.reload();
  await page.locator('#shared-bar').waitFor();
  await click('.favorite');
  await click('#theme');
  await click('[data-filter="Text"]');
  await click('[data-id="T10"] .details');
  await click('#example');
  await click('#clean');
  await page.getByText(/Cleanup complete/).waitFor();
  await page.screenshot({ path: 'test-results/text-desktop.png' });
  await accessibility();
  const second = await context.newPage();
  await second.goto(origin + '/#text');
  await second.locator('#draft').fill('separate tab');
  await click('#next-customer');
  await click('#mode-confirm');
  assert.equal(await second.locator('#draft').inputValue(), 'separate tab');
  await second.close();
  await page.goBack();
  assert.equal(await draft.inputValue(), '');
  assert.equal(await page.locator('.favorite[aria-pressed=true]').count(), 0);
  assert.equal(await page.locator('#theme').getAttribute('aria-pressed'), 'false');
  await page.clock.install();
  await page.reload();
  await click('[data-id="T09"] .details');
  await draft.fill('temporary customer B');
  await click('#count');
  await page.getByText('Counts updated.').waitFor();
  await page.clock.fastForward(541000);
  await page.getByText('Still working?').waitFor();
  await click('#mode-confirm');
  assert.equal(await draft.inputValue(), 'temporary customer B');
  await page.clock.fastForward(601000);
  assert.equal(await draft.inputValue(), '');
  assert.equal(await page.locator('#shared-bar').isVisible(), true);
  await click('#exit-shared');
  await click('#mode-confirm');
  assert.equal(await page.locator('.favorite[aria-pressed=true]').count(), 1);
  await click('.favorite');
  assert(!JSON.stringify(await context.storageState()).includes('Private'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      get() {
        throw new Error('Blocked');
      },
    });
  });
  await page.reload();
  await click('.favorite');
  await click('.bottom [href="#favorites"]');
  assert.equal(await visible(), 1);
  assert.match(await page.locator('#personal').innerText(), /tab only/);
  await page.goto(origin + '/404.html');
  await fit();
  await accessibility();
  await page.getByRole('link', { name: 'Back to home' }).click();
  await page.locator('#cards').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(blocked, []);
  console.log(
    'Search, filters, favorites, theme, file size, accessibility, navigation and network checks passed.',
  );
} finally {
  await browser.close();
}
