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

    const headers = { Authorization: 'Bearer ' + token };
    const save = async (question, previous_id) => {
      const r = await client.post('/tarot/rituals/reading', {
        headers,
        data: {
          request_id: randomUUID(),
          spread_id: 'one-question',
          question,
          choices: [3],
          previous_id,
        },
      });
      assert.equal(r.status(), 200);
      return (await r.json()).reading_id;
    };
    const first = await save('Стоит ли менять работу?');
    const last = await save('Что я хочу узнать на собеседовании?', first);
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(30000);
    const errors = [];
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
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    try {
      await page.goto(web + '/services/tarot?reading=' + first, {
        waitUntil: 'domcontentloaded',
      });
      const button = (name) => page.getByRole('button', { name, exact: true });
      await button('История вопроса ↗').click();
      const panel = page.getByRole('dialog');
      await panel.getByText('Что я хочу узнать на собеседовании?').waitFor();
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
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r))
            )
        );
        assert(
          await panel.evaluate(
            (e) =>
              e.scrollWidth <= e.clientWidth + 1 &&
              e.getBoundingClientRect().right <= innerWidth + 1
          )
        );
        if (process.env.TAROT_PREVIEW)
          await page.screenshot({
            path: process.env.TAROT_PREVIEW + width + '.png',
          });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await button('Продолжить вопрос').click();
      const input = page.locator('#tarot-question');
      assert.equal(
        await input.inputValue(),
        'Что я хочу узнать на собеседовании?'
      );
      await input.fill('Какие условия важно обсудить?');
      await page.getByText('Перейти к выбору карт').click();
      await button('Перемешать колоду').last().press('Enter');
      await button('Выбрать карту 2').press('Enter');
      const sent = page.waitForRequest(
        (r) => r.method() === 'POST' && r.url().endsWith('/rituals/reading')
      );
      await button('Сохранить и открыть расклад').click();
      assert.equal((await sent).postDataJSON().previous_id, last);
      await button('Открыть карту 1').click();
      await button('История вопроса ↗').click();
      await panel.getByText('Какие условия важно обсудить?').waitFor();
      assert.equal(await panel.locator('li').count(), 3);
      await page.goto(web + '/services/tarot', {
        waitUntil: 'domcontentloaded',
      });
      await button('Колода · 78 карт ↗').click();
      await page.getByLabel('Масть', { exact: true }).selectOption('major');
      await page
        .getByLabel('Позиция в раскладе')
        .selectOption({ label: 'Мой ресурс' });
      await page.locator('#card-search').fill('Колесница');
      await page.locator('summary').filter({ hasText: 'Колесница' }).click();
      await page
        .getByText(/Ваша опора здесь — умение выбрать одно направление/)
        .waitFor();
      const spread = await client.post('/tarot/rituals/reading', {
        headers,
        data: {
          request_id: randomUUID(),
          spread_id: 'career',
          question: 'Как обсудить новый проект?',
          choices: [0, 1, 2],
          reversed_cards: true,
        },
      });
      assert.equal(spread.status(), 200);
      const reading = await spread.json();
      await page.goto(web + '/services/tarot?reading=' + reading.reading_id, {
        waitUntil: 'domcontentloaded',
      });
      await page.getByText('Общая нить расклада', { exact: true }).click();
      const reasons = page.getByText('Почему такая связь?', { exact: true });
      assert.equal(await reasons.count(), 2);
      await reasons.first().click();
      await reasons.first().locator('..')
        .getByText(reading.cards[0].pair.orientation, { exact: false })
        .waitFor();
      const combinations = reasons.first().locator('../..');
      await combinations.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      if (process.env.TAROT_PREVIEW)
        await page.screenshot({
          path: process.env.TAROT_PREVIEW + 'pairs.png',
        });
      assert.deepEqual(errors, []);
      console.log('Question timeline and deck passed');
    } catch (e) {
      await page.screenshot({
        path: process.env.WEBKIT_PATH ? '/tmp/t20wk.png' : '/tmp/t20ch.png',
      });
      throw e;
    }
  } finally {
    await client.dispose();
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
