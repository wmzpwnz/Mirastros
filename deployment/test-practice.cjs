// Run only against the local standalone web, disposable API and test user.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');

const web = 'http://127.0.0.1:3196';
const api = 'http://127.0.0.1:18200';

async function run() {
  const accessToken = readFileSync(process.env.TEST_TOKEN_FILE, 'utf8').trim();
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  async function tab(token) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.on('dialog', (dialog) => dialog.accept());
    await page.addInitScript((value) => {
      if (value) localStorage.setItem('accessToken', value);
      sessionStorage.setItem('mirastros_visited', 'true');
    }, token);
    await page.route(web + '/api/**', async (route) => {
      const url = route
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    return page;
  }
  try {
    const owner = await tab(accessToken);
    await owner.goto(web + '/practice');
    await owner.locator('input[type=date]').fill('1984-10-31');
    await owner.locator('input[type=checkbox]').check();
    await owner.getByText('Создать закрытый отчёт').click();
    await owner.getByText('Сверено 19').waitFor();
    await owner.getByText('Управление доступом').click();
    await owner.getByText('Создать ссылку').click();
    const url = await owner.locator('input[readonly]').inputValue();
    const secret = new URL(url).hash.slice(1);
    assert.equal(secret.length, 43);
    const guest = await tab();
    await guest.goto(url);
    await guest.getByText('Сверено 19').waitFor();
    assert.equal(await guest.locator('article section').count(), 19);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await guest.setViewportSize({ width, height });
      assert.equal(
        await guest.evaluate(() => document.documentElement.scrollWidth),
        width
      );
    }
    const [download] = await Promise.all([
      guest.waitForEvent('download'),
      guest.getByText('Скачать JSON').click(),
    ]);
    const exported = readFileSync(await download.path(), 'utf8');
    assert.equal(JSON.parse(exported).atlas.positions.length, 19);
    assert(!exported.includes(secret));
    const input = await guest.pdf({ format: 'A4' });
    const text = execFileSync('pdftotext', ['-', '-'], {
      input,
      encoding: 'utf8',
    });
    const info = execFileSync('pdfinfo', ['-'], { input, encoding: 'utf8' });
    assert(info.includes('Мирастрос'));
    assert(!info.includes(secret) && !text.includes(secret));
    assert(text.includes('19.') && text.includes('Сформулируй одну мысль'));
    assert((await guest.evaluate(() => location.href)) === url);
    await owner.getByText('Отозвать ссылку').click();
    await owner.getByText('Ссылка отозвана').waitFor();
    await guest.reload();
    await guest.getByText('Отчёт недоступен').waitFor();
    await owner.getByText('Удалить отчёт').click();
    await owner.getByText('Создать закрытый отчёт').waitFor();
    console.log('Practice flow passed');
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error.message.replace(/#[A-Za-z0-9_-]{43}/g, '#…'));
  process.exitCode = 1;
});
