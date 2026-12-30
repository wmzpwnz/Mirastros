// Local disposable API only. Supply a fixture token with access to all five modules.
const { webkit, chromium } = require('playwright');
const assert = require('node:assert/strict');
const web = 'http://127.0.0.1:3196';
async function main() {
  assert(process.env.SCENARIO_TOKEN);
  const browser = await (process.env.WEBKIT_PATH ? webkit : chromium).launch({
    executablePath: process.env.WEBKIT_PATH || process.env.CHROMIUM_PATH,
  });
  try {
    const p = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(7500);
    await p.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
    }, process.env.SCENARIO_TOKEN);
    await p.route(web + '/api/**', async (r) => {
      const url = r
        .request()
        .url()
        .replace(web + '/api/', 'http://127.0.0.1:18200/');
      if (url.includes('/auth/onboarding/places'))
        return r.fulfill({
          json: [
            {
              label: 'Лондон, Великобритания',
              city: 'Лондон',
              country: 'GB',
              latitude: 51.507,
              longitude: -0.128,
            },
          ],
        });
      await r.fulfill({ response: await r.fetch({ url }) });
    });
    for (const kind of [
      'solar-return',
      'horary',
      'mandala',
      'karmic',
      'chakra',
    ]) {
      async function measure(step) {
        for (const [width, height] of [
          [320, 568],
          [844, 390],
          [1440, 900],
          [390, 844],
        ]) {
          await p.setViewportSize({ width, height });
          // WebKit can report the previous layout before the resize has painted.
          await p.waitForFunction(
            ([w, h]) => innerWidth === w && innerHeight === h,
            [width, height]
          );
          await p.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve))
            );
          });
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1
            ),
            kind + ' ' + step + ' ' + width
          );
          if (process.env.DESK_SHOTS && kind === 'solar-return')
            await p.screenshot({
              path:
                process.env.DESK_SHOTS +
                '/Solar-' +
                step +
                '-' +
                width +
                '.png',
            });
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.goto(web + '/services/' + kind, {
        waitUntil: 'domcontentloaded',
      });
      try {
        await p.locator('form button[type=submit]').waitFor();
        await measure('form');
        for (const [type, value] of [
          ['date', '1990-04-13'],
          ['time', '05:00'],
        ]) {
          const el = p.locator('form input[type=' + type + ']');
          if (await el.count()) await el.fill(value);
        }
        for (const city of await p.locator('form input:not([type])').all()) {
          await city.fill('Лондон');
          await p
            .getByRole('button', { name: 'Найти город', exact: true })
            .filter({ visible: true })
            .first()
            .click();
          await p
            .getByRole('button', { name: 'Лондон, Великобритания' })
            .click();
        }
        const q = p.locator('form textarea');
        if (await q.count()) await q.fill('Что важно в новом проекте?');
        await p.locator('form button[type=submit]').click();
        await p.getByText('Скачать JSON').waitFor();
        await measure('result');
        console.log(kind, 'passed');
      } catch (e) {
        console.error((await p.locator('body').innerText()).slice(-800));
        throw e;
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
