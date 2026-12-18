import assert from 'node:assert/strict';
export async function ageChecks(page) {
  const el = (id) => page.locator('#age-' + id);
  await page.locator('[data-id="T13"] .details').click();
  assert.match(page.url(), /\/tools\/age-calculator\/$/);
  await el('birth').fill('2000-02-29');
  await el('date').fill('2024-02-28');
  await el('go').click();
  assert.equal(await el('years').innerText(), '23');
  assert.equal(await el('left').innerText(), '1 day away');
  assert.equal(await el('next').innerText(), '29 February 2024');
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
    if (width !== 320) await page.screenshot({ path: 'test-results/age-' + width + '.png' });
  }
  await el('date').fill('1999-01-01');
  assert(await el('details').isHidden());
  await el('go').click();
  assert(await el('error').isVisible());
  await el('today').click();
  assert(await el('details').isVisible());
  await el('reset').click();
  assert.equal(await el('birth').inputValue(), '');
  assert(await el('details').isHidden());
  await page.locator('.brand').click();
}
