const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

test('LG transport', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'lg-seek-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clip = join(dir, 'clip.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i',
    'color=size=64x36:rate=2:duration=120', '-c:v', 'libx264', '-g', '2',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip]);
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(join(__dirname, 'app/index.html')).href);
    await page.evaluate(src => {
      player.hidden = false;
      player.src = src;
      player.load();
    }, pathToFileURL(clip).href);
    await page.waitForFunction(() => player.readyState >= 2);
    assert.equal(await page.evaluate(() => player.duration), 120);

    async function open(seconds) {
      await page.evaluate(time => {
        playing = true;
        player.pause();
        player.currentTime = time;
        transport.open({ Id: 'clip', Name: 'Clip', Type: 'Movie' });
      }, seconds);
      await checkTime(seconds);
      await page.waitForSelector('.cinema:not(.quiet) .transport button[aria-label="Play"]:focus');
    }

    async function checkTime(expected) {
      await page.waitForFunction(() => !player.seeking);
      const [paused, time] = await page.evaluate(() => [player.paused, player.currentTime]);
      assert.ok(paused);
      assert.ok(Math.abs(time - expected) < 0.1, 'expected ' + expected + 's, got ' + time + 's');
    }

    async function press(key, expected) {
      await page.keyboard.press(key);
      await checkTime(expected);
    }

    await t.test('visible center seeks forward 30 and back 10', async () => {
      await open(20);
      await press('ArrowRight', 50);
      await press('ArrowLeft', 40);
    });

    await t.test('each direction seeks on the first press with hidden controls', async () => {
      await open(20);
      await page.waitForSelector('.cinema.quiet', { state: 'attached' });
      await press('ArrowRight', 50);
      await page.waitForSelector('.cinema.quiet', { state: 'attached' });
      await press('ArrowLeft', 40);
    });

    await t.test('seeking during playback keeps the video running', async () => {
      await open(20);
      await page.evaluate(() => player.play());
      for (const [key, delta] of [['ArrowRight', 30], ['ArrowLeft', -10]]) {
        const before = await page.evaluate(() => player.currentTime);
        await page.keyboard.press(key);
        await page.waitForFunction(() => !player.seeking && !player.paused);
        const after = await page.evaluate(() => player.currentTime);
        assert.ok(Math.abs(after - before - delta) < 1);
      }
    });

    await t.test('rapid presses accumulate', async () => {
      await open(10);
      for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) {
        await page.keyboard.press(key);
      }
      await checkTime(50);
    });

    await t.test('rewind stops at zero', async () => {
      await open(5);
      await press('ArrowLeft', 0);
      await press('ArrowLeft', 0);
    });

    await t.test('horizontal arrows move between tools without seeking', async () => {
      await open(25);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      const focused = () => page.evaluate(() =>
        Array.from(document.querySelectorAll('.tools button')).indexOf(document.activeElement));
      assert.equal(await focused(), 0);
      await press('ArrowRight', 25);
      assert.equal(await focused(), 1);
      await press('ArrowLeft', 25);
      assert.equal(await focused(), 0);
    });

    await t.test('Back restores a visible screen when cleanup fails and the opener is gone', async () => {
      await open(20);
      const restored=await page.evaluate(()=>{
        const original=api.stop;
        try {
          root.hidden=true;
          beforePlay=document.createElement('button');
          beforePlay.hidden=true;
          api.stop=()=>{throw Error('test cleanup failure');};
          const backKey=new KeyboardEvent('keydown',{keyCode:461,bubbles:true,cancelable:true});
          document.activeElement.dispatchEvent(backKey);
          return [backKey.defaultPrevented,!playing,!root.hidden,player.hidden,!document.querySelector('.cinema')];
        } finally { api.stop=original; }
      });
      assert.deepEqual(restored,[true,true,true,true,true]);
    });
    await t.test('Live TV browses across guide pages without tuning until OK', async ()=>{
      await page.evaluate(async()=>{
        api.list=async path=>({Items:path.endsWith('Channels')?Array.from({length:15},(_,i)=>({
          Type:'TvChannel',Id:String(i),Name:'Station '+i,ChannelNumber:String(i+1)
        })):[]});
        const list=api.list;
        api.list=async (path,params)=>path.endsWith('Programs') ?
          {Items:params.ChannelIds.split(',').flatMap(ChannelId=>[-1,0,1].map(offset=>({
            ChannelId,Name:(offset?'Other ':'Now ')+ChannelId,
            StartDate:new Date(Date.now()+offset*3600000-1800000).toISOString(),
            EndDate:new Date(Date.now()+offset*3600000+1800000).toISOString()
          })))} : list(path);
        window.tuned=[];
        api.play=async item=>window.tuned.push(item.Id);
        api.stop=()=>{};
        await openGuide();
      });
      await page.locator('.tvGuideChannel').first().click();
      const keys=async(...list)=>{for(const key of list)await page.keyboard.press(key);};
      await keys('ArrowUp','ArrowLeft');
      assert.equal(await page.locator('.channel-strip button:focus strong').textContent(),'Station 14');
      await page.waitForFunction(()=>document.querySelector('.channel-strip button:focus .air-title').textContent==='Now 14');
      assert.match(await page.locator('.channel-strip button:focus .air-time').textContent(),/ – /);
      await keys('Escape');
      assert.deepEqual(await page.evaluate(()=>[playing,player.controls,...window.tuned]),[true,true,'0']);
      await keys('ArrowUp','ArrowRight','Enter');
      assert.deepEqual(await page.evaluate(()=>window.tuned),['0','1']);
      await keys('ArrowUp','ArrowDown','PageDown','PageDown','PageUp');
      await page.evaluate(()=>{
        const rocker=(keyCode,repeat=false)=>document.activeElement.dispatchEvent(
          new KeyboardEvent('keydown',{keyCode,repeat,bubbles:true,cancelable:true}));
        rocker(427);
        rocker(427,true);
        rocker(428);
      });
      assert.deepEqual(await page.evaluate(()=>window.tuned),['0','1','0','14','0','1','0']);
      await keys('ArrowUp','ArrowDown');
      assert.equal(await page.locator('.channel-strip').count(),0);
      await keys('Escape');
      assert.equal(await page.evaluate(()=>playing),false);
    });
  } finally {
    await browser.close();
  }
});
