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
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    let posts = 0,
      extra = false;
    p.setDefaultTimeout(15500);
    await p.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
    }, token);
    await p.route(web + '/api/**', async (r) => {
      const url = r
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      if (url.endsWith('/film') && r.request().method() === 'POST') posts++;
      const response = await r.fetch({ url });
      if (extra && url.includes('/dreams/history')) {
        const data = await response.json();
        data.dreams.push(
          ...[
            'Маяк на скале',
            'У маяка стоял корабль.',
            'На маяке горел свет.',
          ].map((dream_description, i) => ({
            id: randomUUID(),
            dream_description,
            created_at: '2026-03-0' + (4 - i),
          }))
        );
        return r.fulfill({ json: data });
      }
      await r.fulfill({ response });
    });
    await p.goto(web + '/services/dream', { waitUntil: 'domcontentloaded' });
    const click = (name) =>
      p.getByRole('button', { name, exact: true }).first().click();
    await click('Мой дневник');
    await p.getByText(/После первого/).waitFor();
    await click('Записать сон');
    await p
      .locator('textarea')
      .first()
      .fill('Вдали мерцал маяк, над рекой был мост. У воды стоял дом.');
    await click('Получить толкование');
    const film = p.getByRole('region', { name: 'Кино сна' });
    await film.waitFor();
    await film.getByText('Мост', { exact: true }).click();
    await film.locator('canvas[aria-label*="Мост"]').waitFor();
    await click('Маяк');
    await click('Записать клип');
    const download = film.getByText('Скачать клип');
    await download.waitFor();
    const pending = p.waitForEvent('download');
    await download.click();
    const file = await pending;
    if (process.env.DREAM_PREVIEW)
      await file.saveAs(process.env.DREAM_PREVIEW + file.suggestedFilename());
    await click('Мой дневник');
    await p.getByText(/Пока нет повторяющихся/).waitFor();
    await click('Разбор сна');
    extra = true;
    await click('Мой дневник');
    await p.getByLabel('Сравнить пару 2').press('Enter');
    assert.equal(await p.locator('mark').count(), 2);
    const journal = p
      .locator('section')
      .filter({ hasText: 'Созвездие снов' })
      .first();
    if (process.env.DREAM_PREVIEW)
      await p.evaluate(() => document.activeElement.blur());
    if (process.env.DREAM_PREVIEW)
      await journal.screenshot({
        path: process.env.DREAM_PREVIEW + 'stars.png',
      });
    await click('Кино сна');
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await film.locator('canvas').waitFor();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1
        ),
        String(width)
      );
      if (process.env.DREAM_PREVIEW)
        await film.screenshot({
          path: process.env.DREAM_PREVIEW + width + '.png',
        });
    }
    await click('← К дневнику');
    await p.getByText('2 из 3').waitFor();
    await click('Старше →');
    await click('← Новее');
    await click('← Новее');
    await p.getByRole('link', { name: 'Вся запись →' }).first().click();
    await p.locator('[data-copy]').waitFor();
    assert.equal(posts, 0);
    assert.deepEqual(errors, []);
    await p.unrouteAll({ behavior: 'wait' });
    console.log('Dream cinema OK');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
