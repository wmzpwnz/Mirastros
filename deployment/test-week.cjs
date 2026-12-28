const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const dates = Array.from({ length: 7 }, (_, i) => '2026-03-0' + (i + 1));
const week = {
  start: dates[0],
  end: dates[6],
  timezone: 'Europe/Moscow',
  counts: { dreams: 2, tarot: 1 },
  calendar: Object.fromEntries(
    dates.map((day, i) => [day, [1, 0, 0, 2, 0, 0, 0][i]])
  ),
  records: [
    {
      day: dates[3],
      type: 'tarot',
      id: 'two',
      excerpt: 'Как найти дорогу к маяку?',
    },
    {
      day: dates[3],
      type: 'dreams',
      id: 'three',
      excerpt: 'Приснился старый дом.',
    },
    { day: dates[0], type: 'dreams', id: 'one', excerpt: 'Вдали мерцал маяк.' },
  ],
};
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion,
      });
      p.setDefaultTimeout(9000);
      let requests = 0;
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript(() => {
        localStorage.accessToken = 'local';
        sessionStorage.mirastros_visited = 'true';
      });
      await p.route('**/api/**', (r) => {
        const path = new URL(r.request().url()).pathname;
        const json = path.endsWith('/history/week')
          ? ++requests === 1
            ? week
            : { ...week, records: [] }
          : path.endsWith('/stats')
          ? null
          : { items: [], total_pages: 1 };
        return r.fulfill({
          contentType: 'application/json',
          body: JSON.stringify(json),
        });
      });
      await p.goto(
        (process.env.WEEK_TEST_URL || 'http://127.0.0.1:3196') + '/history',
        { waitUntil: 'domcontentloaded' }
      );
      const open = p.getByText('Моя неделя', { exact: true });
      await open.waitFor();
      assert.equal(requests, 0);
      await open.click();
      const report = p.getByRole('region', { name: 'Личный отчёт за неделю' });
      await report.getByText('Образ недели · Маяк').waitFor();
      const canvas = report.locator('canvas');
      if (reducedMotion === 'no-preference')
        await report.locator('canvas[style*="opacity: 1"]').waitFor();
      else assert.equal(await canvas.evaluate((el) => el.style.opacity), '0');
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [1440, 900],
        [390, 844],
      ]) {
        await p.setViewportSize({ width, height });
        assert.ok(
          await report.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth + 1 &&
              el.getBoundingClientRect().right <= innerWidth + 1
          ),
          String(width)
        );
      }
      if (process.env.WEEK_SCREENSHOT && reducedMotion === 'no-preference')
        await report.screenshot({ path: process.env.WEEK_SCREENSHOT });
      await report.getByLabel('01.03, записей 1').press('Enter');
      await report.locator('a[href="/history/dreams/one"] mark').waitFor();
      if (reducedMotion === 'no-preference')
        await canvas.evaluate((el) =>
          el
            .getContext('webgl2')
            .getExtension('WEBGL_lose_context')
            .loseContext()
        );
      await report.locator('svg circle').first().waitFor();
      assert.equal(
        await report
          .getByLabel('01.03, записей 1')
          .getAttribute('aria-pressed'),
        'true'
      );
      await p.getByText('Закрыть сводку').click();
      await open.click();
      await p.getByText('За этот период записей пока нет.').waitFor();
      assert.deepEqual(errors, []);
      await p.close();
      console.log('Weekly report OK', reducedMotion);
    }
  } finally {
    await browser.close();
  }
})();
