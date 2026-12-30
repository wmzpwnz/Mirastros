// Disposable API with external AI, email and video providers disabled.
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
    const headers = { Authorization: 'Bearer ' + token };
    async function post(url, data) {
      const res = await client.post(url, { headers, data });
      assert(res.ok(), url + ' ' + res.status());
      return res.json();
    }
    const tarot = await post('/tarot/rituals/reading', {
      spread_id: 'daily',
      request_id: randomUUID(),
      choices: [5],
    });
    await post('/dreams/interpret', {
      dream_description: 'Я шла по длинной дороге к дому.',
    });
    const history = await (
      await client.get('/dreams/history', { headers })
    ).json();
    const dream = history.dreams[0];
    await post('/observations/dreams/' + dream.id, {
      theme: 'Переезд',
      text: 'Дом во сне',
    });
    await post('/observations/tarot/' + tarot.reading_id, {
      theme: 'переезд',
      text: 'Нашли жильё',
      remind: true,
    });
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    let reads = 0;
    p.on('pageerror', (err) => errors.push(err.message));
    await p.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
    }, token);
    await p.route(web + '/api/**', async (r) => {
      const url = r
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      if (url.endsWith('/observations/month')) reads++;
      await r.fulfill({ response: await r.fetch({ url }) });
    });
    p.setDefaultTimeout(9500);
    await p.goto(web + '/journal', { waitUntil: 'networkidle' });
    const sheet = p.getByRole('region', { name: 'Темы месяца' });
    assert.equal(reads, 0);
    await sheet.getByText('Сопоставить мои наблюдения').click();
    await sheet.getByText(/переезд · записей 2/i).click();
    assert.equal(reads, 1);
    assert.equal(await sheet.getByRole('link').count(), 2);
    if (process.env.THEME_PREVIEW)
      await sheet.screenshot({ path: process.env.THEME_PREVIEW });
    await sheet.getByText('Отключить напоминание').click();
    await sheet
      .getByText('Отключить напоминание')
      .waitFor({ state: 'detached' });
    await sheet.getByText('Закрыть сводку').click();
    assert.equal(await sheet.getByRole('link').count(), 0);
    assert.equal(
      (await post('/observations/month', { consent: true })).rows.some(
        (row) => row.remind
      ),
      false
    );
    assert.deepEqual(errors, []);
    console.log('Tarot and dream observations passed');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
