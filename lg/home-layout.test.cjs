const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');

test('Home orders libraries, resume, next up and separate recent rows by library', async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.setDefaultTimeout(5000);
    const views = [
      { Id: 'films', Name: 'Cinema', CollectionType: 'movies' },
      { Id: 'shows', Name: 'Television', CollectionType: 'tvshows' }
    ].map(view => ({ ...view, Type: 'CollectionFolder', ImageTags: { Primary: 'cover' } }));
    const movie = (Id, Name) => ({
      Id, Name, Type: 'Movie', ProductionYear: 2025, Genres: ['Drama'],
      Overview: 'A journey home.', BackdropImageTags: ['wide'], RunTimeTicks: 54000000000
    });
    const episode = (id, name) => ({
      ...movie(id, name), Type: 'Episode', SeriesName: 'Crossroads', SeriesId: 'series',
      ParentIndexNumber: 1, IndexNumber: 2
    });
    const latest = { films: [movie('new-film', 'Arrival')], shows: [episode('new-show', 'Departure')] };
    const parents = new Set(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://example.invalid/**', route => {
      const { pathname, searchParams } = new URL(route.request().url());
      const headers = { 'Access-Control-Allow-Origin': '*' };
      let json = { Items: [] };
      if (pathname.includes('/Images/')) return route.fulfill({ path: __dirname + '/app/icon.png', headers });
      if (pathname.endsWith('/AuthenticateByName')) json = { AccessToken: 'dummy', User: { Id: 'u' } };
      else if (pathname === '/Items' && searchParams.get('IncludeItemTypes')==='Series')
        json.Items = [{...movie('series','Crossroads'),Type:'Series',RecursiveItemCount:4,UserData:{UnplayedItemCount:4}}];
      else if (pathname === '/Users/u/Views') json.Items = views;
      else if (pathname.endsWith('/Items/Resume')) json.Items = [
        { ...movie('resume', 'In progress'), UserData: { PlaybackPositionTicks: 12000000000 } }
      ];
      else if (pathname === '/Shows/NextUp') json.Items = [episode('next', 'Return')];
      else if (pathname.endsWith('/Items/Latest')) {
        const parent = searchParams.get('ParentId');
        if (parent) parents.add(parent);
        json = latest[parent] || [];
      }
      return route.fulfill({ json, headers });
    });
    await page.goto(pathToFileURL(__dirname + '/app/index.html').href);
    await page.fill('input[type=url]', 'https://example.invalid');
    await page.fill('input[type=text]', 'viewer');
    await page.click('form button');
    await page.locator('main .row').nth(4).waitFor();
    assert.deepEqual(parents, new Set(['films', 'shows']));
    const rows = await page.locator('main .row').evaluateAll(nodes =>
      nodes.map(row => Array.from(row.querySelectorAll('.card'), card => card.dataset.id)));
    assert.deepEqual(rows.slice(0, 5), [['films', 'shows'], ['resume'], ['next'], ['new-film'], ['new-show']]);
    const image = await page.locator('.card[data-id="resume"] img').boundingBox();
    assert.ok(Math.abs(image.width / image.height - 16 / 9) < 0.05);
    for (const selector of ['.spot-info', '.card small']) {
      const element = page.locator(selector).first();
      await element.waitFor();
      assert.match(await element.innerText(), /\S/);
    }
    await page.locator('.slide-count i.active').waitFor();
    assert.equal(await page.locator('.slide-count i').count(),2);
    assert.equal(await page.textContent('.spotlight h1'),'Crossroads');
    const frame=page.locator('.spot-controls button');
    assert.equal(await frame.count(),1);
    await frame.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.textContent('.spotlight h1'),'Arrival');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
