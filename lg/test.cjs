const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER || 'chrome'});
  try {
    const p = await browser.newPage({ viewport:{width:1920,height:1080} });
    p.setDefaultTimeout(4500);
    const errors = [], reports = [];
    p.on('pageerror', e => errors.push(e.message));
    const clip = require('node:child_process').execFileSync('ffmpeg',[
      '-loglevel','error','-f','lavfi','-i','color=c=gold:s=320x180:d=1',
      '-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'
    ]);
    const movie = {Name:'Test film',Type:'Movie',Id:'m',RunTimeTicks:10000000};
    await p.route('https://example.invalid/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path === '/Videos/m/stream') return r.fulfill({body:clip,contentType:'video/mp4'});
      if (path.includes('/Sessions/Playing')) reports.push(r.request().postDataJSON());
      const data = path.endsWith('AuthenticateByName') ? {AccessToken:'dummy',User:{Id:'u'}} :
        path.endsWith('/Me') ? {Id:'u'} : path.endsWith('/Items/m') ? movie :
        {Items:[movie,{...movie,Name:'Second'}],TotalRecordCount:2};
      await r.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await p.goto(pathToFileURL(__dirname+'/app/index.html').href);
    const key = k => p.keyboard.press(k);
    await p.fill('input[type=url]','https://example.invalid');
    await p.fill('input[type=text]','demo');
    await p.click('form button');
    await p.waitForSelector('.hero button:focus');
    await key('ArrowDown');
    await p.waitForSelector('.card:focus');
    await key('ArrowRight');
    assert.equal(await p.textContent(':focus'),'Second');
    await key('Enter');
    await p.waitForSelector('button:focus:text-is("Play")');
    await key('Enter');
    await p.waitForSelector('video:visible');
    await p.waitForResponse('**/Sessions/Playing/Stopped',{timeout:7000});
    await p.waitForSelector('main');
    await key('Escape');
    assert.equal(await p.textContent(':focus'),'Second');
    await p.reload();
    await p.waitForSelector('.hero button:focus');
    await key('ArrowUp');
    await key('ArrowRight');
    assert.equal(await p.textContent(':focus'),'Search');
    await key('Enter');
    await p.fill('main input','film');
    await key('Enter');
    await p.waitForSelector('.grid .card:focus');
    await key('Escape');
    await p.waitForSelector('main input');
    assert.equal(reports.at(-1).PositionTicks,movie.RunTimeTicks);
    p.once('dialog',d=>d.accept());
    await p.click('text=Sign out');
    await p.waitForSelector('form');
    assert.deepEqual(errors,[]);
    console.log('Passed mock Jellyfin sign-in, D-pad, real H.264 playback, completion, Back, restore, search and logout');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
