// Run against the local production build. Uses synthetic profile and journal only.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const reduced of [true, false]) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      const errors = [];
      let asked = 0;
      p.on('pageerror', (e) => errors.push(e.message));
      p.setDefaultTimeout(16000);
      await p.addInitScript(() => {
        sessionStorage.setItem('mirastros_visited', 'true');
        localStorage.setItem('accessToken', 'local-test');
      });
      await p.route('**/api/**', async (r) => {
        const u = new URL(r.request().url()),
          path = u.pathname,
          day =
            u.searchParams.get('target_date') ||
            new Date().toISOString().slice(0, 10);
        let json = {};
        if (path.endsWith('/auth/me'))
          json = {
            id: 'preview',
            full_name: 'Анна',
            timezone: 'UTC',
            zodiac_sign: 'aries',
            birth_date: '1990-04-13',
          };
        if (path.includes('/horoscope/daily/'))
          json = {
            date: day,
            sign: 'aries',
            prediction: 'Выберите одно важное дело.',
            transit_data: {
              method_version: 'mirastros-solar-daily-1',
              interpretation_basis: {
                trigger_sign: 'Libra',
                theme: 'партнёрство',
              },
            },
          };
        if (path.endsWith('/lunar/current'))
          json = {
            date: day,
            phase: 'new_moon',
            phase_name: 'Новолуние',
            illumination: 0,
          };
        if (path.endsWith('/tarot/rituals/daily'))
          json = {
            reading_id: 'demo',
            cards: [{ name: 'Звезда', interpretation: 'Возьмите паузу.' }],
          };
        if (path.endsWith('/history')) json = { items: [], total_pages: 1 };
        if (path.endsWith('/history/day-links')) {
          asked++;
          assert.deepEqual(r.request().postDataJSON(), {
            account: 'preview',
            consent: true,
          });
          json = {
            version: 'day-links-1',
            date: day,
            timezone: 'UTC',
            natal_moon: 2,
            alternatives: [
              {
                reading: 'abc',
                dream: 'other',
                dream_day: day,
                reading_day: day,
                selected: false,
                daily: false,
                labels: ['Мост'],
                natal: null,
              },
            ],
            repeated: [{ label: 'Мост', dreams: 2, readings: 1 }],
            pair: {
              reading: 'abc',
              dream: 'def',
              dream_day: day,
              reading_day: day,
              selected: true,
              daily: false,
              labels: ['Мост'],
              natal: { planet: 'Венера', sign: 'Лев' },
            },
          };
        }
        await r.fulfill({ json });
      });
      await p.goto('http://127.0.0.1:3196/dashboard', {
        waitUntil: 'domcontentloaded',
      });
      const trigger = p.getByRole('button', { name: 'Связи дня' });
      await trigger.click();
      const dialog = p.locator('dialog[open]');
      assert.equal(asked, 0);
      await dialog.getByText('Сопоставить мои записи').click();
      await dialog.getByText(/Венера/).waitFor();
      assert.equal(asked, 1);
      await dialog.getByLabel('Следующая связь').click();
      assert.equal(await dialog.getByText(/Венера/).count(), 0);
      await dialog.getByLabel('Предыдущая связь').click();
      await dialog.getByText(/разных раскладов — 1/).waitFor();
      if (!reduced) {
        await dialog.locator('canvas:visible').waitFor();
        await p.waitForTimeout(800);
      } else await dialog.locator('svg:visible').waitFor();
      for (const [width, height] of [
        [390, 844],
        [320, 568],
        [844, 390],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(200);
        const metrics = await dialog.evaluate((el) => [
          el.clientWidth,
          el.scrollWidth,
          el.getBoundingClientRect().height,
        ]);
        console.log(reduced, width, metrics);
        assert(metrics[1] <= metrics[0] + 1 && metrics[2] <= height);
        const source = dialog.getByText('Источники по образу');
        assert(
          await source.evaluate(
            (el) =>
              el.clientWidth >= 120 &&
              el.scrollHeight <= el.clientHeight + 1 &&
              el.clientHeight < 72
          )
        );
        if (width === 390 || width === 844)
          await p.screenshot({
            path: '/tmp/day-' + width + '-' + reduced + '.png',
          });
      }
      if (!reduced) {
        await dialog
          .locator('canvas')
          .evaluate((el) =>
            el
              .getContext('webgl2')
              .getExtension('WEBGL_lose_context')
              .loseContext()
          );
        await dialog.locator('svg:visible').waitFor();
      }
      await p.keyboard.press('Escape');
      await trigger.focus();
      await p.keyboard.press('Enter');
      await dialog.getByText('Сопоставить мои записи').waitFor();
      assert.equal(asked, 1);
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
