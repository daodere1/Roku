const test = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const {pathToFileURL} = require('node:url');
test('TV PIN, Kids Mode, account scope, remote routes, rating inheritance, playback and restart',async()=>{
  const browser = await chromium.launch({channel:process.env.BROWSER || 'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1920,height:1080}});
    const errors = [], requests = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(6000);
    const items = [
      {Id:'a',Type:'Movie',Name:'Safe',OfficialRating:'PG'},
      {Id:'b',Type:'Movie',Name:'Mature',OfficialRating:'R'},
      {Id:'c',Type:'Episode',Name:'Inherited',SeriesId:'s',SeriesName:'Restricted'},
      {Id:'d',Type:'Movie',Name:'Missing'},
      {Id:'e',Type:'Episode',Name:'Lost parent',SeriesId:'lost'},
      {Id:'f',Type:'Movie',Name:'Teen',OfficialRating:'TV-14'}
    ];
    await page.route('https://example.invalid/**',r=>{
      const path = new URL(r.request().url()).pathname;
      requests.push(path);
      const data = path==='/Users/AuthenticateByName'?{User:{Id:'u'},AccessToken:'dummy'}:
        path==='/Users/Me'?{Id:'u'}:path==='/ParentalRatings'?[]:
        path.endsWith('/Items/s')?{Id:'s',OfficialRating:'TV-MA'}:
        path.endsWith('/Items/a')?items[1]:path.includes('/Shows/series/')?{Items:[items[0],items[1]]}:
        {Items:items,TotalRecordCount:items.length};
      return r.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await page.goto(pathToFileURL(__dirname+'/app/index.html').href);
    const click = name=>page.getByRole('button',{name,exact:true}).first().click();
    await page.fill('input[type=url]','https://example.invalid');
    await page.fill('input[type=text]','viewer');
    await click('Sign in');
    await click('Settings');
    await click('Parental controls');
    const fields = page.locator('.parent-pin input');
    await fields.first().fill('7246');
    await fields.last().fill('7246');
    await click('Continue');
    await click('Enable Kids Mode');
    await page.locator('.parent-ratings button:text-is("PG-13")').click();
    await page.locator('.parent-settings button:has-text("Block unrated")').click();
    // Count protected requests from the point Kids Mode is applied.
    requests.length=0;
    await click('Save');
    await page.waitForSelector('.card');
    await page.reload();
    await page.waitForSelector('.card');
    assert.deepEqual(await page.locator('nav button').allTextContents(),['Home','Search','Favorites','Parental controls']);
    assert.deepEqual([...new Set(await page.locator('.card span').allTextContents())],['Safe']);
    assert.equal(await page.evaluate(()=>localStorage.getItem('spesh.lg.family.v1').includes('7246')),false);
    await click('Favorites');
    await page.waitForSelector('.card');
    assert.equal(await page.locator('.card').count(),1);
    await click('Search');
    await page.fill('main input','test');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.card');
    assert.equal(await page.locator('.card').count(),1);
    await page.evaluate(async()=>{
      await play({Id:'a',Type:'Movie',OfficialRating:'PG'});
      await offerNext({Id:'a',Type:'Episode',SeriesId:'series'});
      openRequests();
      openGuide();
      openCalendar();
    });
    assert.equal(await page.locator('.up-next,video:visible,.requests,.tvGuide,.calendar-controls').count(),0);
    assert.ok(!requests.some(path=>/PlaybackInfo|LiveTv|Seerr/.test(path)));
    await click('Parental controls');
    await fields.first().fill('1234');
    await click('Continue');
    await page.waitForSelector('.parent-pin [role=status]:has-text("Incorrect PIN")');
    await fields.first().fill('7246');
    await click('Continue');
    await click('Exit Kids Mode');
    await click('Save');
    await page.waitForSelector('.card');
    assert.equal(await page.locator('nav button:text-is("Live TV")').count(),0);
    await click('Settings');
    await page.click('main button:text-is("Profiles")');
    await page.waitForSelector('.parent-pin');
    assert.equal(await page.locator('.auth-options').count(),0);
    await fields.first().fill('7246');
    await click('Continue');
    await page.waitForSelector('main .auth-options');
    assert.deepEqual(await page.evaluate(()=>{
      api.use({base:'https://example.invalid',uid:'v',token:'dummy'});
      return family.rules();
    }),{ratings:[],unrated:false});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('discard stale responses after reauthentication and honor inherited custom ratings',async()=>{
  const account={base:'https://tv',uid:'u',token:'one'};
  const api={session:()=>({...account}),uid:'u',list:async()=>({Id:'s',OfficialRating:'G',CustomRating:'R'})};
  const ctx={api,localStorage:{getItem(){},setItem(){}},home(){},t:s=>s};
  ctx.window=ctx;
  require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/app/family.js','utf8'),ctx);
  const pending=api.list('/Items');
  account.token='two';
  await assert.rejects(pending,/Restricted/);
  ctx.family.save({ratings:['R']},false,'hash');
  const episodes=[{Type:'Episode',SeriesId:'s'}];
  assert.equal((await ctx.family.allowed(episodes)).length,0);
  const filtered=ctx.family.allowed(episodes);
  account.token='three';
  await assert.rejects(filtered,/Restricted/);
});
