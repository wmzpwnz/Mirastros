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
    const result = await client.post('/natal/calculate', {
      headers: { Authorization: 'Bearer ' + token },
      data: {
        birth_data: {
          name: 'Александр',
          birth_date: '1990-04-13',
          birth_time: '05:00',
          city: 'Дашогуз',
          country: 'TM',
          latitude: 41.836,
          longitude: 59.966,
        },
        generate_interpretation: false,
      },
    });
    assert(result.ok(), String(result.status()));
    const chart = (await result.json()).chart_data;
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(12500);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((t) => {
      localStorage.accessToken = t;
      sessionStorage.mirastros_visited = 'true';
      window.print = () => {
        window.printTriggered = true;
      };
    }, token);
    await page.route(web + '/api/**', async (r) => {
      const url = r
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      await r.fulfill({ response: await r.fetch({ url }) });
    });
    await page.goto(web + '/services/natal', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Паспорт расчёта' }).click();
    const option = page.getByLabel(/Включить в печатный/);
    for (const personal of [false, true]) {
      assert(!(await option.isChecked()));
      if (personal) await option.check();
      await page.getByText('Печать или сохранение в PDF').click();
      assert(await page.evaluate(() => window.printTriggered));
      await page.emulateMedia({ media: 'print' });
      const report = page.locator('[data-natal-report]');
      await report.waitFor();
      const text = await report.innerText();
      assert.equal(text.includes('41,83600'), personal);
      assert.equal(text.includes('Asia/Ashgabat'), personal);
      assert.equal(text.includes('1990-04-12'), personal);
      assert(!text.includes('Александр'));
      assert.equal(
        await report.locator('tbody').last().locator('tr').count(),
        chart.aspects.length
      );
      assert.equal(
        await report.locator('section').first().locator('div p').count(),
        12
      );
      if (!process.env.WEBKIT_PATH && process.env.REPORT_PATH)
        await page.pdf({
          format: 'A4',
          margin: { left: '14mm', right: '14mm', top: '14mm', bottom: '14mm' },
          path:
            process.env.REPORT_PATH + (personal ? 'full' : 'public') + '.pdf',
        });
      await page.evaluate(() => {
        window.printTriggered = false;
        window.dispatchEvent(new Event('afterprint'));
      });
      await report.waitFor({ state: 'detached' });
      await page.emulateMedia({ media: 'screen' });
    }
    assert.deepEqual(errors, []);
    console.log('Natal print privacy and content passed');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
