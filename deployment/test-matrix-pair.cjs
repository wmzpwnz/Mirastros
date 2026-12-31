// Disposable local API with external AI and mail disabled.
const { webkit, chromium, request } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const api = 'http://127.0.0.1:18200',
  web = 'http://127.0.0.1:3196';
async function run() {
  const client = await request.newContext({ baseURL: api });
  const browser = await (process.env.WEBKIT_PATH ? webkit : chromium).launch({
    executablePath: process.env.WEBKIT_PATH || process.env.CHROMIUM_PATH,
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
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10500);
    const errors = [],
      leaked = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
    }, token);
    await page.route(web + '/api/**', async (route) => {
      const url = route
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      const data = url + (route.request().postData() || '');
      if (data.includes('1990-04-13')) leaked.push(url);
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    await page.goto(web + '/destiny-matrix', { waitUntil: 'domcontentloaded' });
    const open = page.getByText('Сравнить две матрицы', { exact: true });
    await open.click();
    const pair = page.getByRole('dialog', { name: 'Две матрицы' });
    const date = pair.getByLabel('Вторая дата');
    const compare = pair.getByRole('button', {
      name: 'Сопоставить',
      exact: true,
    });
    await date.fill('1990-04-13');
    await compare.click();
    const topic = pair.getByLabel('Тема сравнения');
    await topic.waitFor();
    assert.equal(await topic.locator('option').count(), 19);
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(
        ([w, h]) => innerWidth === w && innerHeight === h,
        [width, height]
      );
      await page.waitForFunction(() => {
        const d = document
          .querySelector('dialog[open]')
          .getBoundingClientRect();
        return (
          d.left >= 0 &&
          d.right <= innerWidth + 1 &&
          d.top >= 0 &&
          d.bottom <= innerHeight + 1
        );
      });
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))
          )
      );
      assert(await pair.evaluate((d) => d.scrollHeight <= d.clientHeight + 1));
      assert(await pair.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      console.log(
        width,
        await pair.evaluate((d) => [d.clientHeight, d.scrollHeight])
      );
      if (process.env.PAIR_PREVIEW)
        await page.screenshot({
          path: process.env.PAIR_PREVIEW + width + '.png',
        });
    }
    const prompts = new Set();
    for (const value of await topic
      .locator('option')
      .evaluateAll((nodes) => nodes.map((n) => n.value))) {
      await topic.selectOption(value);
      prompts.add(await pair.locator('blockquote').innerText());
      assert.equal(await pair.locator('svg text').count(), 18);
    }
    assert.equal(prompts.size, 19);
    await pair.getByText('Как получились числа?').click();
    await pair.getByText(/Вторая формула/).waitFor();
    await pair.getByText('Другая дата').click();
    assert.equal(await date.inputValue(), '');
    await date.fill(birth_date);
    await compare.click();
    await pair.getByText('Один образ на двоих').waitFor();
    assert(await pair.getByRole('button', { name: /Разные/ }).isDisabled());
    await pair.getByRole('button', { name: /Совпали/ }).click();
    assert.equal(await topic.locator('option').count(), 19);
    await page.keyboard.press('Escape');
    await pair.waitFor({ state: 'hidden' });
    await open.click();
    assert.equal(await date.inputValue(), '');
    assert.deepEqual(leaked, []);
    assert(
      await page.evaluate(
        () =>
          ![localStorage, sessionStorage].some((s) =>
            JSON.stringify(s).includes('1990-04-13')
          )
      )
    );
    assert.deepEqual(errors, []);
    console.log('Matrix pair passed');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
