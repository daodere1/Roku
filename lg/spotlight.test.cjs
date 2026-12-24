const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');

const movies = ['Arrival', 'Departure'].map((Name, index) => ({
  Id: 'film' + index, Name, Type: 'Movie', Overview: 'A journey home.',
  BackdropImageTags: ['wide'], LocalTrailerCount: 0,
  RemoteTrailers: [{ Url: 'https://www.youtube.com/watch?v=abcdefghij' + index }]
}));

async function openHome(browser, disabled = false) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(5000);
  await page.clock.install();
  if (disabled) await page.addInitScript(() => localStorage.setItem('spesh.trailers', 'off'));
  const trailers = [];
  await page.route('https://apps.oriemplx.cc/trailer/**', route => {
    trailers.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<body>Mock player</body>' });
  });
  await page.route('https://example.invalid/**', route => {
    const { pathname } = new URL(route.request().url());
    const headers = { 'Access-Control-Allow-Origin': '*' };
    let json = { Items: [] };
    if (pathname.includes('/Images/')) return route.fulfill({ path: __dirname + '/app/icon.png', headers });
    if (pathname.endsWith('/AuthenticateByName')) json = { AccessToken: 'dummy', User: { Id: 'u' } };
    else if (pathname.endsWith('/Items/Latest')) json = movies;
    else if (pathname.endsWith('/LocalTrailers')) json = [];
    else json = movies.find(movie => pathname.endsWith('/Items/' + movie.Id)) || json;
    return route.fulfill({ json, headers });
  });
  await page.goto(pathToFileURL(__dirname + '/app/index.html').href);
  await page.fill('input[type=url]', 'https://example.invalid');
  await page.fill('input[type=text]', 'viewer');
  await page.click('form button');
  await page.locator('.slide-count[aria-label="1 / 2"]').waitFor();
  return { page, trailers };
}

test('Spotlight holds the current slide during YouTube playback and advances on ended', async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
  try {
    const { page } = await openHome(browser);
    const hero = page.locator('.spotlight .hero');
    const info = hero.locator('.spot-info');
    await info.waitFor();
    await page.clock.fastForward(4000);
    const player = hero.frameLocator('iframe').locator('body');
    await player.waitFor();
    await player.evaluate(() => parent.postMessage('speshtv:playing', '*'));
    const preview = page.locator('.spotlight .hero.is-previewing');
    await preview.waitFor();
    const frame=await hero.locator('iframe').boundingBox();
    const box=await hero.boundingBox();
    assert.ok(Math.abs(frame.width-(box.width-10))<1);
    assert.ok(box.height>850 && box.y+box.height<=1080);
    assert.ok(Math.abs(frame.height-(box.height-10))<1);
    assert.ok(Math.abs(frame.x+frame.width/2-box.x-box.width/2)<1);
    assert.equal(await hero.locator('iframe').evaluate(f=>getComputedStyle(f).borderRadius),'25px');
    assert.ok(Math.abs(frame.width/frame.height-16/9)<0.01);
    assert.ok(Math.abs(frame.y+frame.height/2-box.y-box.height/2)<1);
    const name=await hero.locator('h1').boundingBox();
    assert.ok(name.x>box.x+box.width/2 && name.y<box.y+100);
    const focus=hero.locator('.spot-controls button:first-child');
    await focus.focus();
    assert.match(await focus.evaluate(b=>getComputedStyle(b).boxShadow),/inset/);
    assert.equal((await focus.boundingBox()).width,box.width);
    const hidden = element => !element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    await page.waitForFunction(hidden, await info.elementHandle());
    await page.clock.fastForward(10000);
    assert.equal(await hero.locator('h1').textContent(), 'Arrival');
    assert.ok(await preview.isVisible());
    assert.ok(await info.evaluate(hidden));
    await player.evaluate(() => parent.postMessage('speshtv:ended', '*'));
    await hero.locator('.slide-count[aria-label="2 / 2"]').waitFor();
    assert.equal(await hero.locator('h1').textContent(), 'Departure');
    assert.equal(await preview.count(), 0);
    await page.clock.fastForward(4000);
    await player.waitFor();
    await player.evaluate(() => parent.postMessage('speshtv:playing','*'));
    await preview.waitFor();
    await page.keyboard.down('Escape');
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    assert.equal(await preview.count(),0);
    assert.equal((await hero.boundingBox()).height,565);
    assert.ok(await info.isVisible());
  } finally {
    await browser.close();
  }
});

test('Turning trailers off prevents spotlight previews across rotation', async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
  try {
    const { page, trailers } = await openHome(browser, true);
    await page.clock.fastForward(4000);
    await page.clock.fastForward(6000);
    await page.locator('.slide-count[aria-label="2 / 2"]').waitFor();
    await page.clock.fastForward(4000);
    assert.deepEqual(trailers, []);
    assert.equal(await page.locator('.spotlight iframe, .spotlight .hero.is-previewing').count(), 0);
    assert.ok(await page.locator('.spot-info').isVisible());
  } finally {
    await browser.close();
  }
});
