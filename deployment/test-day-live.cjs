// Disposable local database only. Start the API with external AI and mail disabled.
const { chromium, request } = require('playwright');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const api = 'http://127.0.0.1:18200';
const web = 'http://127.0.0.1:3196';
async function run() {
  const client = await request.newContext({ baseURL: api });
  let token;
  const call = async (method, path, data) => {
    const response = await client.fetch(path, {
      method,
      data,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      maxRedirects: 0,
    });
    console.log(method, path, response.status());
    assert(response.ok(), path);
    return response.json();
  };
  const creds = {
    email: randomUUID() + '@example.org',
    password: randomUUID() + 'Xa1!',
  };
  await call('POST', '/auth/register', { ...creds, full_name: 'Анна' });
  token = (await call('POST', '/auth/login', creds)).access_token;
  const user = await call('PUT', '/auth/me', { birth_date: '1990-04-13' });
  const consent = { account: user.id, consent: true };
  const empty = await call('POST', '/history/day-links', consent);
  assert.equal(empty.pair, null);
  assert.equal(empty.natal_moon, null);
  const natalInput = {
    birth_data: {
      name: 'Анна',
      birth_date: '1990-04-13',
      birth_time: '05:00',
      city: 'Дашогуз',
      country: 'TM',
      latitude: 41.836,
      longitude: 59.966,
    },
    generate_interpretation: false,
  };
  const natal = await call('POST', '/natal/calculate', natalInput);
  const catalog = await call('GET', '/tarot/rituals/catalog');
  const draw = async (spread_id, question) =>
    call('POST', '/tarot/rituals/reading', {
      spread_id,
      question,
      request_id: randomUUID(),
      include_natal: true,
      choices: catalog.spreads
        .find((v) => v.id === spread_id)
        .positions.map((_, i) => i),
    });
  const daily = await draw('daily', '');
  const reading = await draw('relationship', 'Куда ведёт мост между нами?');
  const path = '/tarot/rituals/natal-links';
  const lookup = {
    calculated_at: natal.calculated_at,
    planet: 'venus',
    consent: true,
  };
  const denied = await client.post(path, {
    data: { ...lookup, consent: false },
    headers: { Authorization: 'Bearer ' + token },
  });
  assert.equal(denied.status(), 403);
  const saved = await call('POST', path, lookup);
  assert.deepEqual(
    saved.map((item) => item.id),
    [reading.reading_id]
  );
  assert.deepEqual(Object.keys(saved[0]).sort(), ['date', 'id']);
  assert.deepEqual(
    await call('POST', path, { ...lookup, planet: 'mercury' }),
    []
  );
  assert.deepEqual(
    await call('POST', path, {
      ...lookup,
      calculated_at: '2020-01-01T00:00:00',
    }),
    []
  );
  await call('POST', '/dreams/interpret', {
    dream_description: 'Я переходила мост в тумане.',
    reading_id: reading.reading_id,
  });
  async function checkWeek(dreams) {
    const week = await call('GET', '/history/week');
    assert.equal(Object.keys(week.calendar).length, 7);
    assert.equal(week.counts.dreams, dreams);
    assert.equal(week.counts.tarot, 2);
    assert.equal(
      Object.values(week.calendar).reduce((a, b) => a + b, 0),
      2 + dreams
    );
    for (const record of week.records) assert(week.calendar[record.day] > 0);
  }
  await checkWeek(1);
  const links = await call('POST', '/history/day-links', consent);
  assert.equal(links.pair.reading, reading.reading_id);
  assert(links.pair.selected && !links.pair.daily);
  assert.deepEqual(links.pair.labels, ['Мост']);
  assert(Number.isInteger(links.natal_moon));
  assert.equal(links.pair.natal.planet, 'Венера');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    await p.addInitScript((t) => {
      localStorage.setItem('accessToken', t);
      sessionStorage.setItem('mirastros_visited', 'true');
    }, token);
    let count = 0,
      lookups = 0;
    await p.route(web + '/api/**', async (route) => {
      const url = route
        .request()
        .url()
        .replace(web + '/api/', api + '/');
      if (url.endsWith('/natal-links')) {
        lookups++;
        if (lookups === 1)
          return route.fulfill({ status: 503, json: { detail: 'test' } });
      }
      if (url.endsWith('/history/day-links')) count++;
      const response = await route.fetch({ url });
      assert(response.status() < 500, new URL(url).pathname);
      await route.fulfill({ response });
    });
    if (process.env.NATAL_3D_TEST) {
      p.setDefaultTimeout(14000);
      await p.goto(web + '/services/natal', { waitUntil: 'domcontentloaded' });
      await p.getByText('3D · Сфера').click();
      await p.getByLabel('Выбрать планету').selectOption('venus');
      await p.getByText('Почему подсвечены эти связи?').click();
      assert.equal(lookups, 0);
      await p.getByText('Сопоставить с моими раскладами').click();
      await p
        .getByText('Не удалось загрузить связи. Попробуйте ещё раз.')
        .waitFor();
      await p.getByText('Сопоставить с моими раскладами').click();
      const linked = p
        .getByRole('region', { name: 'Связь с Таро' })
        .getByRole('link');
      await linked.waitFor();
      assert.equal(
        await linked.getAttribute('href'),
        '/services/tarot?reading=' + reading.reading_id
      );
      assert.equal(lookups, 2);
      for (const [width, height] of [
        [390, 844],
        [844, 390],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height });
        await linked.scrollIntoViewIfNeeded();
        if (process.env.NATAL_PREVIEW)
          await p.screenshot({
            path: process.env.NATAL_PREVIEW + width + '.png',
          });
      }
      await p.getByText('2D · Градусы').click();
      await p.setViewportSize({ width: 390, height: 844 });
    }
    await p.goto(web + '/dashboard', { waitUntil: 'domcontentloaded' });
    await p.getByRole('button', { name: 'Связи дня' }).click();
    const d = p.locator('dialog[open]');
    assert.equal(count, 0);
    await d.getByText('Сопоставить мои записи').click();
    await d.getByText(/Венера/).waitFor({ timeout: 10000 });
    await d.locator('svg:visible').waitFor({ timeout: 10000 });
    assert((await d.innerText()).includes(daily.cards[0].name));
    assert.equal(count, 1);
    assert.equal(
      await d.getByText(/Сон ·/).getAttribute('href'),
      '/history/dreams/' + links.pair.dream
    );
    if (process.env.DAY_PREVIEW)
      await p.screenshot({ path: process.env.DAY_PREVIEW });
    const readingHref = await d.getByText(/Таро ·/).getAttribute('href');
    const natalHref = await d
      .getByText('Натальная карта', { exact: true })
      .getAttribute('href');
    const dailyHref = await d
      .getByText('Гороскоп', { exact: true })
      .getAttribute('href');
    assert.equal(readingHref, '/services/tarot?reading=' + reading.reading_id);
    assert.equal(natalHref, '/services/natal');
    assert(dailyHref.includes('date=' + links.date));
    await d.getByText(/Сон ·/).click();
    await p
      .getByText(/Я переходила мост/)
      .first()
      .waitFor({ timeout: 10000 });
    for (const [href, endpoint] of [
      [readingHref, '/tarot/rituals/reading/' + reading.reading_id],
      [natalHref, '/natal/me'],
      [dailyHref, '/horoscope/daily/aries'],
    ]) {
      const response = p.waitForResponse(
        (res) => new URL(res.url()).pathname === '/api' + endpoint,
        { timeout: 15000 }
      );
      await p.goto(web + href, { waitUntil: 'domcontentloaded' });
      const reply = await response;
      assert(reply.ok(), endpoint);
      const payload = await reply.json();
      if (href === readingHref) assert.deepEqual(payload.cards, reading.cards);
      if (href === natalHref)
        assert.equal(
          payload.chart_data.planets.moon.sign_num,
          links.natal_moon
        );
      if (href === dailyHref) assert.equal(payload.date, links.date);
    }
    assert.deepEqual(
      (await call('GET', '/tarot/rituals/daily')).cards,
      daily.cards
    );
    const removed = await client.delete('/history/dreams/' + links.pair.dream, {
      headers: { Authorization: 'Bearer ' + token },
    });
    assert(removed.ok());
    await checkWeek(0);
    assert.equal(
      (await call('POST', '/history/day-links', consent)).pair,
      null
    );
    const revised = await call('POST', '/natal/calculate', {
      ...natalInput,
      birth_data: { ...natalInput.birth_data, birth_time: '06:00' },
    });
    assert.deepEqual(
      await call('POST', path, {
        ...lookup,
        calculated_at: revised.calculated_at,
      }),
      []
    );
    assert.deepEqual(await call('POST', path, lookup), []);
    console.log('Day links live flow passed');
  } finally {
    await browser.close();
    await client.dispose();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
