const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');

test('Series opens the current season and in-progress episode despite earlier gaps, then restores focus', async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER || 'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1920,height:1080}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const show = {Id:'s',Type:'Series',Name:'Show'};
    const seasons = [1,2].map(n => ({
      Id:'s'+n, Type:'Season', Name:'Season '+n, SeriesId:'s', SeriesName:'Show',
      IndexNumber:n, UserData:{Played:false,UnplayedItemCount:n===1 ? 1 : 3}
    }));
    const episodes = seasons.flatMap(season => [1,2,3,4,5].map(n => {
      const id = season.Id+'e'+n;
      return {
        Id:id, Type:'Episode', Name:'Episode '+n, SeriesId:'s', SeriesName:'Show',
        SeasonId:season.Id, ParentIndexNumber:season.IndexNumber, IndexNumber:n,
        RunTimeTicks:18000000000,
        UserData:{
          Played:!['s1e2','s2e2','s2e4','s2e5'].includes(id),
          PlaybackPositionTicks:id==='s2e4' ? 9000000000 : 0
        }
      };
    }));
    const current = episodes.find(item => item.Id==='s2e4');
    await page.route('https://example.invalid/**', route => {
      const {pathname,searchParams} = new URL(route.request().url());
      const headers = {'Access-Control-Allow-Origin':'*'};
      if (pathname.includes('/Images/')) return route.fulfill({path:__dirname+'/app/icon.png',headers});
      let items = [];
      if (pathname==='/Shows/s/Seasons') items = seasons;
      if (pathname==='/Shows/s/Episodes') {
        const season = searchParams.get('SeasonId');
        items = episodes.filter(ep => !season || ep.SeasonId===season);
      }
      if (pathname==='/Shows/NextUp' && searchParams.get('SeriesId')==='s') items = [current];
      if (pathname==='/Users/u/Items/Resume') items = [current];
      if(pathname==='/Users/Me' && !route.request().headers().authorization) return route.fulfill({status:401,headers});
      const json = pathname==='/Users/Me'? {Id:'u',Name:'Sam'} :
        pathname==='/Spesh/Profiles/main/Select'?{profile:{id:'main'},userId:'u'} :
        pathname==='/Spesh/Profiles' ? {profiles:[{id:'main',name:'Sam',avatar:'gold'},{id:'a'.repeat(32),name:'Kim',avatar:'blue'}]} : pathname.endsWith('/AuthenticateByName') ? {AccessToken:'dummy',User:{Id:'u'}} :
        pathname==='/Users/u/Items/s' ? {...show,ChildCount:2,People:[],Studios:[]} :
        pathname.endsWith('/Items/Latest') ? [] : {Items:items,TotalRecordCount:items.length};
      return route.fulfill({json,headers});
    });
    await page.goto(pathToFileURL(__dirname+'/app/index.html').href);
    await page.fill('input[type=url]','https://example.invalid');
    await page.fill('input[type=text]','viewer');
    await page.click('form button');
    await page.waitForSelector('.card[data-id="s2e4"]:focus');
    assert.equal(await page.locator('.spotlight .hero').count(),0);
    await page.keyboard.press('Enter');
    await page.waitForSelector('main.series-view[data-item="s"]');
    const opener = page.locator('.title-cards button').first();
    await opener.click();
    async function checkFocus(id) {
      await page.locator('.grid .card[data-id="'+id+'"]').waitFor();
      assert.equal(await page.locator('.grid .card:focus').evaluate(card => card.dataset.id),id);
    }
    await checkFocus('s2');
    await page.keyboard.press('Enter');
    await checkFocus('s2e4');
    await page.keyboard.press('ArrowLeft');
    await checkFocus('s2e3');
    await page.keyboard.press('ArrowRight');
    await checkFocus('s2e4');
    await page.keyboard.press('Escape');
    await checkFocus('s2');
    await page.keyboard.press('Escape');
    assert.ok(await opener.evaluate(button => button===document.activeElement));
    await page.keyboard.press('Escape');
    await page.waitForSelector('main[data-home=true] .card[data-id="s2e4"]:focus');
    await page.evaluate(()=>openProfiles(true));
    assert.equal(await page.locator('.viewer-tile:focus').textContent(),'Sam');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.viewer-tile:focus').textContent(),'Kim');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.auth-editor input:focus');
    await page.keyboard.press('Escape');
    await page.click('.viewer-controls button');
    await page.waitForSelector('.viewers .auth-row button:last-child');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.viewer-tile:focus').textContent(),'Sam');
    await page.keyboard.press('Enter');
    await page.waitForSelector('main[data-home=true] .card[data-id="s2e4"]:focus');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
