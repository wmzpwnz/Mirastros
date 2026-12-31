// Disposable local API with external AI and mail disabled.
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
    const reg = await client.post('/auth/register', {
      data: { ...creds, full_name: 'Александр' },
    });
    assert.equal(reg.status(), 201);
    const token = (
      await (await client.post('/auth/login', { data: creds })).json()
    ).access_token;
    const birth_date = '1984-10-31';
    const headers = { Authorization: 'Bearer ' + token };
    const saved = await client.post('/destiny-matrix/atlas', {
      headers,
      data: { birth_date },
    });
    assert.equal(saved.status(), 200);
    assert.equal((await saved.json()).positions.length, 19);
    for (const width of [390, 844, 320, 1440]) {
      const page = await browser.newPage({
        viewport: {
          width,
          height: width === 844 ? 390 : width === 320 ? 568 : 900,
        },
        reducedMotion: width === 320 ? 'reduce' : 'no-preference',
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      let comparisons = 0;
      page.setDefaultTimeout(16000);
      await page.addInitScript((t) => {
        localStorage.accessToken = t;
        sessionStorage.mirastros_visited = 'true';
      }, token);
      await page.route(web + '/api/**', async (route) => {
        const url = route
          .request()
          .url()
          .replace(web + '/api/', api + '/');
        if (url.endsWith('/atlas/numerology')) comparisons++;
        await route.fulfill({ response: await route.fetch({ url }) });
      });
      if (width === 390) {
        await page.goto(web + '/services/numerology', {
          waitUntil: 'domcontentloaded',
        });
        await page.getByPlaceholder('Иван Иванович Иванов').fill('Анна');
        await page.locator('input[type=date]').fill(birth_date);
        await page.getByText('Рассчитать нумерологию', { exact: true }).click();
        await page.getByText(/Число пути — 9/).waitFor();
        await page.getByText('Искатель', { exact: true }).waitFor();
      }
      await page.goto(web + '/destiny-matrix', {
        waitUntil: 'domcontentloaded',
      });
      const plate = page.getByRole('region', { name: 'Схема матрицы' });
      await plate.getByText('3D · Рельеф').waitFor();
      assert.equal(await plate.locator('canvas').count(), 0);
      await plate.getByText('3D · Рельеф').click();
      const canvas = plate.locator('[data-depth] canvas');
      await canvas.waitFor();
      await plate.getByLabel('Наклон вправо').click();
      await plate.locator('[data-key="nw"]').press('Enter');
      await page.waitForTimeout(600);
      assert.equal(await plate.locator('[data-source="true"]').count(), 2);
      if (process.env.MATRIX_PREVIEW)
        await plate.screenshot({
          path: process.env.MATRIX_PREVIEW + width + '.png',
        });
      assert.ok(
        await plate.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            document.documentElement.scrollWidth <= innerWidth + 1
        )
      );
      await page.locator('#matrix-position').selectOption('personal');
      assert.equal(await plate.locator('[data-source="true"]').count(), 4);
      assert.equal(comparisons, 0);
      await page.getByText('Сравнить две матрицы').click();
      await page.getByLabel('Вторая дата').fill('1990-04-13');
      await page
        .getByRole('button', { name: 'Сопоставить', exact: true })
        .click();
      const pair = page.getByRole('dialog', { name: 'Две матрицы' });
      await pair.getByText('Как получились числа?').click();
      await pair.getByText(/Вторая формула/).waitFor();
      await pair.getByRole('button', { name: 'Закрыть сравнение' }).click();
      await page.getByText('Сопоставить с нумерологией').click();
      const link = page.getByRole('link', { name: /Открыть расчёт/ });
      await link.waitFor();
      assert.match(await link.getAttribute('href'), /^\/history\/numerology\//);
      assert.equal(comparisons, 1);
      await canvas.evaluate((el) =>
        el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
      );
      await plate.getByRole('status').waitFor();
      assert.equal(
        await page.locator('#matrix-position').inputValue(),
        'personal'
      );
      await plate.locator('[data-key="core"]').click();
      assert.equal(await page.locator('#matrix-position').inputValue(), 'core');
      const historyCalls = ['history', 'observations', 'explanations'].map(
        (path) =>
          page.waitForResponse((r) =>
            r.url().includes('/api/' + path + '/numerology/')
          )
      );
      await link.click();
      await Promise.all(historyCalls);
      await page
        .locator('[data-copy]')
        .filter({ hasText: 'Число пути — 9' })
        .waitFor();
      assert.deepEqual(errors, []);
      await page.waitForLoadState('networkidle');
      await page.unrouteAll({ behavior: 'wait' });
      await page.close();
      console.log(width, 'passed');
    }
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
