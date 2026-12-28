const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const catalog = require('../apps/backend/app/data/tarot_rituals.json');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1440, 900],
    ]) {
      const reduce = width === 320;
      const page = await browser.newPage({
        viewport: { width, height },
        reducedMotion: reduce ? 'reduce' : 'no-preference',
      });
      page.setDefaultTimeout(9000);
      const errors = [],
        saved = [];
      page.on('pageerror', (e) => errors.push(e.message));
      // Explicit opt-in for disposable local database only.
      const api = 'http://127.0.0.1:18200';
      const live = process.env.DECK_LOCAL_API === '1' && width === 390;
      let token = 'local-fixture';
      if (live) {
        const { randomUUID } = require('node:crypto');
        const data = {
          email: randomUUID() + '@example.org',
          password: randomUUID() + 'X1!a',
          full_name: 'Тест',
        };
        assert.ok(
          (await page.request.post(api + '/auth/register', { data })).ok()
        );
        const login = await page.request.post(api + '/auth/login', {
          data: { email: data.email, password: data.password },
        });
        token = (await login.json()).access_token;
        assert.ok(token);
      }
      await page.addInitScript((token) => {
        localStorage.accessToken = token;
        sessionStorage.mirastros_visited = 'true';
      }, token);
      if (live) {
        await page.route('http://127.0.0.1:3196/api/**', async (route) => {
          const req = route.request();
          const url = api + new URL(req.url()).pathname.slice(4);
          if (url.endsWith('/tarot/rituals/reading'))
            saved.push(req.postDataJSON().choices);
          await route.fulfill({ response: await route.fetch({ url }) });
        });
      } else {
        let fixture = catalog;
        if (width === 1440) {
          fixture = {
            ...catalog,
            deck: { ...catalog.deck, back: '/test-back.svg' },
          };
          await page.route('**/test-back.svg', (r) =>
            r.fulfill({
              contentType: 'image/svg+xml',
              body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="100"><rect width="60" height="100" fill="maroon" stroke="gold"/></svg>',
            })
          );
        }
        await page.route('**/auth/me', (r) =>
          r.fulfill({ json: { id: 'fixture', full_name: 'Тест' } })
        );
        await page.route('**/tarot/rituals/catalog', (r) =>
          r.fulfill({ json: fixture })
        );
        await page.route('**/tarot/rituals/history', (r) =>
          r.fulfill({ json: { readings: [] } })
        );
        await page.route('**/tarot/rituals/reading', (r) => {
          saved.push(r.request().postDataJSON().choices);
          return r.fulfill({
            json: {
              reading_id: 'demo',
              spread_id: 'day-path',
              question: '',
              cards: catalog.cards.slice(0, 3).map((c, i) => ({
                ...c,
                position: String(i + 1),
                reversed: i === 1,
                interpretation: 'Тест',
              })),
              timestamp: new Date().toISOString(),
              interpretation: 'Тест',
            },
          });
        });
      }
      await page.goto('http://127.0.0.1:3196/services/tarot', {
        waitUntil: 'domcontentloaded',
      });
      await page
        .getByRole('button', { name: 'Ритм моего дня, 3 карты' })
        .click();
      await page

        .getByText('Перейти к выбору карт', { exact: false })
        .first()
        .click();
      const button = (name) => page.getByRole('button', { name, exact: true });
      const slot = (n) => button('Выбрать карту ' + n);
      const canvas = page.locator('canvas[class*="deckCanvas"]');
      if (!reduce) await page.locator('[data-rendered] canvas').waitFor();
      else assert.equal(await canvas.isVisible(), false);
      const box =
        (await canvas.boundingBox()) ||
        (await canvas.locator('..').boundingBox());
      await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, {
        steps: 5,
      });
      await page.mouse.up();
      await slot(3).waitFor();
      assert.equal(
        await page.evaluate(() => window.getSelection().toString()),
        ''
      );
      if (process.env.DECK_PREVIEW) {
        await page.waitForTimeout(900);
        await page.screenshot({
          path: process.env.DECK_PREVIEW + width + '.png',
        });
      }
      await slot(3).click();
      await button('Предыдущие шесть карт').click();
      await slot(78).press('Enter');
      await button('Следующие шесть карт').click();
      assert.ok(await slot(3).isDisabled());
      await button('Вернуть последнюю').click();
      if (!reduce) {
        await canvas.evaluate((el) =>
          el
            .getContext('webgl2')
            .getExtension('WEBGL_lose_context')
            .loseContext()
        );
        await canvas.waitFor({ state: 'hidden' });
      }
      await button('Следующие шесть карт').click();
      await slot(7).click();
      await slot(12).click();
      assert.equal(saved.length, 0);
      await button('Сохранить и открыть расклад').click();
      await button('Раскрыть карту 1').click();
      if (live) {
        const id = new URL(page.url()).searchParams.get('reading');
        const stored = await page.request.get(
          api + '/tarot/rituals/reading/' + id,
          { headers: { Authorization: 'Bearer ' + token } }
        );
        assert.equal((await stored.json()).cards.length, 3);
      }
      assert.equal(saved.length, 1);
      assert.equal(new Set(saved[0]).size, 3);
      assert.ok(saved[0].every((n) => Number.isInteger(n) && n >= 0 && n < 78));
      assert.deepEqual(errors, []);
      console.log(width, 'passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
