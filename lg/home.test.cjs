const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
test('Empty watch history and unavailable Latest still produce landscape cards and a navigable spotlight',async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER || 'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:1920,height:1080}});
    page.setDefaultTimeout(5000);
    await page.clock.install();
    const items=['A','B'].map(Id=>({Type:'Movie',Name:Id,Id,BackdropImageTags:['wide'],ImageTags:{Logo:'logo'}}));
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://example.invalid/**',r=>{
      const u=new URL(r.request().url());
      const headers={'Access-Control-Allow-Origin':'*'};
      if (u.pathname.endsWith('/Latest')) return r.fulfill({status:400,headers});
      if (u.pathname.includes('/Images/')) return r.fulfill({path:__dirname+'/app/icon.png'});
      const data=u.pathname==='/Users/AuthenticateByName'?{AccessToken:'dummy',User:{Id:'u'}}:
        u.pathname==='/Items' && u.searchParams.get('SortBy')==='DateCreated' && u.searchParams.get('Fields')==='Overview,Genres,RemoteTrailers'?
          {Items:items}:{Items:[]};
      return r.fulfill({json:data,headers});
    });
    await page.goto(pathToFileURL(__dirname+'/app/index.html').href);
    await page.fill('input[type=url]','https://example.invalid');
    await page.fill('input[type=text]','viewer');
    await page.click('form button');
    await page.waitForSelector('.spotlight .hero button:focus');
    assert.equal(await page.textContent('main h2'),'Recently added');
    const size=await page.locator('.card img').first().boundingBox();
    assert.ok(Math.abs(size.width/size.height-16/9)<0.05);
    assert.match(await page.getAttribute('.card img','src'),/Backdrop/);
    const logo=page.locator('.spot-logo');
    await logo.waitFor();
    const mark=await logo.boundingBox();
    const info=await page.locator('.spot-info').boundingBox();
    await page.clock.fastForward(3000);
    const frame=page.locator('.spot-controls button');
    assert.equal(await frame.count(),1);
    await frame.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.textContent('.spotlight h1'),'B');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.textContent('.spotlight h1'),'A');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.textContent('.spotlight h1'),'B');
    assert.ok(await frame.evaluate(n=>n===document.activeElement && getComputedStyle(n).borderRadius==='30px' && getComputedStyle(n.closest('.hero')).borderRadius==='30px'));
    await page.clock.fastForward(7000);
    assert.equal(await page.textContent('.spotlight h1'),'B','Next should reset the timer');
    await page.clock.fastForward(2000);
    assert.deepEqual({
      titleAfterNineSeconds:await page.textContent('.spotlight h1'),
      infoSpansHalfScreen:info.width>=page.viewportSize().width/2,
      logoAboveInfo:mark.y+mark.height<=info.y
    },{titleAfterNineSeconds:'A',infoSpansHalfScreen:true,logoAboveInfo:true});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
