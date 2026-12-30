// Disposable API with external AI, email and video providers disabled.
const { chromium, request } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const api = 'http://127.0.0.1:18200',
  web = 'http://127.0.0.1:3196';
async function run() {
  const client = await request.newContext({ baseURL: api });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const creds = {
      email: randomUUID() + '@example.org',
      password: randomUUID() + 'Q1!a',
    };
    assert.equal(
      (
        await client.post('/auth/register', {
          data: { ...creds, full_name: 'Тест' },
        })
      ).status(),
      201
    );
    const token = (
      await (await client.post('/auth/login', { data: creds })).json()
    ).access_token;
    const { cards } = await (await client.get('/lenormand/cards')).json();
    assert.equal(cards.length, 36);
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'no-preference',
    });
    const errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(13000);
    await p.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
    }, token);
    await p.route(web + '/api/**', async (r) => {
      const url = r
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      if (url.endsWith('/lenormand/reading')) {
        // Fixed draw so the visual test always exercises both directions.
        return r.fulfill({
          json: {
            cards: [27, 3, 22].map((n, i) => ({
              ...cards[n - 1],
              prompt: cards[n - 1].combinations.question,
              position: ['Истоки', 'Сейчас', 'Возможное продолжение'][i],
            })),
            interpretation: 'Тестовая пара',
          },
        });
      }
      await r.fulfill({ response: await r.fetch({ url }) });
    });
    await p.goto(web + '/services/lenormand', {
      waitUntil: 'domcontentloaded',
    });
    await p
      .locator('textarea')
      .first()
      .fill('Как подготовиться к путешествию?');
    await p.getByRole('button', { name: 'Получить расклад' }).click();
    const letter = p.getByRole('button', { name: /Письмо/ }),
      ship = p.getByRole('button', { name: /Корабль/ });
    await letter.click();
    await ship.click();
    await p.getByText(/Какую весть/).waitFor();
    const canvas = p.locator('[data-ready=true] canvas');
    await canvas.waitFor();
    await p.waitForTimeout(2700);
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(300);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1
        )
      );
      if (process.env.ROUTE_PREVIEW)
        await letter
          .locator('xpath=../..')
          .screenshot({ path: process.env.ROUTE_PREVIEW + width + '.png' });
    }
    await canvas.evaluate((el) =>
      el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
    );
    await p.locator('svg[viewBox="0 0 360 78"]').waitFor();
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await letter.click();
    await letter.click();
    await p.getByText(/весть издалека/).waitFor();
    assert.equal(await canvas.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Lenormand 3D, SVG and order passed');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
