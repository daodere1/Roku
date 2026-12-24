const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER || 'chrome'});
  try {
    const p = await browser.newPage({ viewport:{width:1920,height:1080} });
    p.setDefaultTimeout(4500);
    const errors = [], reports = [], completed = [], watched = [];
    p.on('console', m => { if (/content security policy/i.test(m.text())) errors.push(m.text()); });
    p.on('pageerror', e => errors.push(e.message));
    const clip = require('node:child_process').execFileSync('ffmpeg',[
      '-loglevel','error','-f','lavfi','-i','color=c=gold:s=320x180:d=1',
      '-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'
    ]);
    const movie = {Overview:'Test synopsis',People:[{Name:'Actor',Role:'Hero',Type:'Actor'},{Name:'Director',Type:'Director'}],Studios:[{Name:'Studio'}],Chapters:[{Name:'Opening',StartPositionTicks:0}],Name:'Test film',Type:'Movie',Id:'m',RunTimeTicks:10000000};
    await p.route('https://example.invalid/**', async r => {
      const path = new URL(r.request().url()).pathname;
      if (path.startsWith('/Videos/') && path.endsWith('/stream')) return r.fulfill({body:clip,contentType:'video/mp4'});
      if (path.includes('/Sessions/Playing')) reports.push(r.request().postDataJSON());
      const params=new URL(r.request().url()).searchParams;
      if (path.endsWith('/Sessions/Playing/Stopped')) completed.push(reports.at(-1).ItemId);
      if (path.includes('/PlayedItems/') && r.request().method()==='POST') watched.push(path.split('/').pop());
      const episode = {SeasonId:'s1',ParentIndexNumber:1,IndexNumber:8,Type:'Episode',SeriesId:'series',Id:'ep1',Name:'Pilot',RunTimeTicks:10000000};
      const next = {...episode,Id:'ep2',SeasonId:'s2',ParentIndexNumber:2,IndexNumber:1,Name:'Follow-up',
        UserData:{Played:completed.includes('ep2'),PlaybackPositionTicks:0}};
      const data = path.endsWith('/LiveTv/Channels') ? {Items:[{Id:'a',Name:'News'},{Id:'b',Name:'Sport'}]} :
        path.endsWith('/LiveTv/Programs') ? {Items:['a','b'].map(ChannelId=>({ChannelId,Name:'Show '+ChannelId,
          StartDate:new Date(Date.now()-3600000).toISOString(),EndDate:new Date(Date.now()+14400000).toISOString()}))} :
        path.endsWith('/Items/second/LocalTrailers') ?
        [{Id:'second-trailer',Name:'Second trailer',Type:'Trailer',RunTimeTicks:10000000}] :
        path.endsWith('/LocalTrailers') ? [] :
        path.endsWith('/Items/second') ? {...movie,Id:'second',Name:'Second',LocalTrailerCount:1,RemoteTrailers:[{Url:'https://youtu.be/M7lc1UVf-VE'}]} :
        path.endsWith('/Items/ep1') ? episode : path.endsWith('/Items/ep2') ? next :
        path.endsWith('/Shows/series/Seasons') ? {Items:[{Id:'s1',IndexNumber:1},{Id:'s2',IndexNumber:2}]} :
        path.endsWith('/Shows/series/Episodes') ? {Items:[params.get('SeasonId')==='s2' || params.get('StartItemId')==='ep2'?next:episode]} :
        path.endsWith('/Moonfin/Seerr/Api/request') ? {results:[]} :
        path.endsWith('AuthenticateByName') ? {AccessToken:'dummy',User:{Id:'u'}} :
        path.endsWith('/Me') ? {Id:'u'} : path.endsWith('/Items/m') ? movie :
        {Items:[movie,{...movie,Id:'second',Name:'Second'}],TotalRecordCount:2};
      await r.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await p.goto(pathToFileURL(__dirname+(process.argv.includes('--ipk')?'/out/verified-'+require('./app/appinfo.json').version:'/app')+'/index.html').href);
    const key = k => p.keyboard.press(k);
    await p.fill('input[type=url]','https://example.invalid');
    await p.fill('input[type=text]','demo');
    await p.click('form button');
    await p.waitForSelector('.hero button:focus');
    await key('ArrowDown');
    await p.waitForSelector('.card:focus');
    await key('ArrowRight');
    assert.equal(await p.textContent(':focus'),'Second');
    await p.keyboard.down('Enter');
    await p.waitForSelector('main > h1:text-is("Second")');
    await p.keyboard.up('Enter');
    await key('Escape');
    assert.equal(await p.textContent(':focus'),'Second');
    await key('Enter');
    await p.waitForSelector('button:focus:text-is("Play")');
    await p.waitForSelector('.title-view .trailer-button');
    await p.route('https://apps.oriemplx.cc/trailer/**',r=>r.fulfill({contentType:'text/html',body:
      '<script>parent.postMessage("speshtv:playing","*");onmessage=e=>{document.body.textContent=e.data;parent.postMessage("speshtv:"+(e.data==="pause"?"paused":"playing"),"*")}</script>'}));
    await p.route('https://i.ytimg.com/**',r=>r.abort());
    await p.click('.trailer-button');
    await p.click('.trailer-grid button');
    await p.waitForSelector('.remote-trailer:focus');
    const trailer=p.frameLocator('.remote-trailer iframe').locator('body');
    await trailer.waitFor({state:'attached'});
    assert.equal(await p.locator('.remote-trailer button').count(),0);
    assert.equal((await p.locator('.remote-trailer iframe').boundingBox()).height,1080);
    assert.equal(await p.locator('.remote-trailer iframe').getAttribute('src'),'https://apps.oriemplx.cc/trailer/#M7lc1UVf-VE');
    await key('Enter');
    await p.frameLocator('.remote-trailer iframe').getByText('pause',{exact:true}).waitFor();
    await key('Enter');
    await p.frameLocator('.remote-trailer iframe').getByText('play',{exact:true}).waitFor();
    await key('ArrowLeft');
    await p.frameLocator('.remote-trailer iframe').getByText('rewind',{exact:true}).waitFor();
    await key('ArrowRight');
    await p.frameLocator('.remote-trailer iframe').getByText('forward',{exact:true}).waitFor();
    await key('Escape');
    await p.waitForSelector('.trailer-grid button:focus');
    await p.click('button:text-is("Second trailer")');
    await p.waitForFunction(()=>player.currentTime>0.05 && !player.paused);
    assert.equal(await p.locator('.cinema').count(),0);
    assert.equal(await p.evaluate(()=>player.controls),false);
    await key('Enter');
    await p.waitForFunction(()=>player.paused);
    await p.keyboard.down('Escape');
    await p.keyboard.down('Escape');
    await p.keyboard.up('Escape');
    await p.waitForSelector('button:focus:text-is("Second trailer")');
    await key('Escape');
    await p.waitForSelector('.title-view .trailer-button:focus');
    assert.equal(await p.locator('.title-cards button').count(),3);
    await p.click('.title-cards button');
    await p.waitForSelector('.credit-people small:text-is("Hero")');
    assert.equal(await p.locator('.credit-studios button').count(),1);
    await key('Escape');
    await p.focus('.hero .actions button');

    await key('Enter');
    await p.waitForSelector('video:visible');
    await p.waitForFunction(()=>player.currentTime>0.08 && !player.paused);
    await key('Enter');
    await p.waitForSelector('.pause-info:visible');
    assert.equal(await p.textContent('.pause-info p'),'Test synopsis');
    await key('Enter');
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
    const nav = p.getByRole('navigation');
    const settings = nav.getByRole('button',{name:'Settings',exact:true});
    assert.equal(await nav.getByRole('button',{name:/^(Profiles|Sign out|Studios)$/i}).count(),0);
    for (const label of ['Requests','Live TV','Discover','Settings']) {
      await p.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
      await p.waitForSelector('main h1:text-is("'+label+'")');
      if (label==='Live TV') {
        assert.equal(await p.locator('.live-hub button').count(),4);
        assert.ok(await p.locator('nav').evaluate(n=>{
          const r=n.getBoundingClientRect();
          return Math.abs(r.left+r.right-innerWidth)<2 && Math.abs(r.right-n.lastElementChild.getBoundingClientRect().right-23)<2;
        }));
        await p.locator('.live-hub button:focus').click();
        await p.waitForSelector('.tvProgram:focus');
        await p.keyboard.press('ArrowDown');
        assert.match(await p.locator('.tvProgram:focus').innerText(),/Show b/);
        await p.keyboard.press('ArrowRight');
        await p.waitForSelector('.tvProgram:focus');
        await p.keyboard.press('Escape');
        await p.waitForSelector('.tvProgram:focus');
        assert.match(await p.locator('.tvProgram:focus').innerText(),/Show a/);
        await p.keyboard.press('Escape');
        await p.waitForSelector('.live-hub button:focus');
      }
      if (label==='Discover') {
        const main = p.locator('main');
        for (const name of ['Movies','TV Shows','Genres','Studios','Music & photos']) {
          assert.equal(await main.getByRole('button',{name,exact:true}).count(),0,name+' still appears in Discover');
        }
        await main.getByRole('button',{name:'Today & upcoming',exact:true}).waitFor();
        assert.equal(await main.locator('.networks img').count(),9);
        await p.waitForFunction(()=>Array.from(document.querySelectorAll('.networks img')).every(i=>i.naturalWidth>0));
        assert.equal(await main.locator('.networks button:focus img').getAttribute('alt'),'Netflix');
      }
    }
    await p.click('main button:text-is("Profiles")');
    await p.waitForSelector('main h1:text-is("Profiles")');
    await settings.click();
    await p.click('.preferences button');
    await p.waitForSelector('main button:has-text("简体中文")');
    await key('Escape');
    await p.evaluate(()=>detail({Type:'Episode',Id:'ep1',Name:'Pilot'}));
    await p.click('button:text-is("Play")');
    await p.waitForSelector('.up-next button:focus');
    await p.waitForSelector('button[aria-pressed=true]:text-is("Mark as unwatched")',{state:'attached'});
    // Let the countdown run without a remote press.
    await p.waitForSelector('video:visible',{timeout:14500});
    assert.deepEqual(watched,['ep1']);
    const verified=p.waitForResponse(r=>r.url().includes('/Items/ep2?EnableUserData=true'));
    await p.waitForSelector('main .hero h1:text-is("Follow-up")',{state:'attached'});
    await p.waitForSelector('video',{state:'hidden'});
    await verified;
    assert.equal(reports.at(-1).ItemId,'ep2');
    assert.equal(reports.at(-1).PositionTicks,10000000);
    assert.deepEqual(watched,['ep1'],'do not count a second play when Jellyfin already marked it');
    assert.equal(await p.locator('.up-next').count(),0);
    await key('Escape');
    await p.waitForSelector('.preferences');
    assert.equal(await p.evaluate(()=>document.querySelector('nav').scrollWidth<=1920),true);
    await p.evaluate(()=>detail({Type:'Movie',Id:'m',Name:'Test film'}));
    await p.click('button:text-is("Play")');
    await p.waitForFunction(()=>document.querySelector('video').currentTime>0.2);
    await key('Escape');
    await p.waitForSelector('button:focus:text-is("Resume")');
    await key('Enter');
    await p.waitForResponse('**/Sessions/Playing/Stopped',{timeout:7000});
    await p.waitForSelector('button:focus:text-is("Play")');
    assert.equal(await p.isVisible('button:text-is("Start over")'),false);
    await key('Escape');
    await p.click('.preferences button');
    await p.click('main button:has-text("简体中文")');
    await p.waitForSelector('html[lang="zh-Hans"] nav');
    assert.notEqual(await p.textContent('nav button'),'Home');
    await p.evaluate(()=>localStorage.removeItem('speshtv.language'));
    await p.reload();
    await p.waitForSelector('nav');
    await settings.click();
    assert.ok((await p.locator('main .metadata').last().textContent()).includes(require('./app/appinfo.json').version));
    await p.click('main button:text-is("Privacy")');
    await p.waitForSelector('main p:text("HTTPS")');
    await key('Escape');
    p.once('dialog',d=>d.accept());
    await p.click('main button:text-is("Sign out")');
    await p.waitForSelector('form');
    assert.deepEqual(errors,[]);
    console.log('Passed mock Jellyfin sign-in, D-pad, real H.264 playback, completion, Back, restore, search and logout');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
