const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

test('LG pointer, remote selection and Back', async t => {
  const browser = await chromium.launch({ channel:'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  await page.goto(pathToFileURL(join(__dirname,'app/index.html')).href);
  await page.evaluate(() => {
    root.innerHTML = '<div><nav><button id="homeButton">Home</button></nav>' +
      '<main data-home="true"><div hidden><button>Hidden</button></div>' +
      '<div class="row"><button class="card" id="one">One</button>' +
      '<button disabled>Disabled</button><button class="card" id="two"><span>Two</span></button></div></main></div>';
    window.picks = [];
    const two = document.querySelector('#two');
    two.onclick = () => picks.push(document.activeElement.id);
    bindHold(document.querySelector('#one'), () => picks.push('held'));
    document.querySelector('#homeButton').focus();
  });
  const focus = () => page.evaluate(() => document.activeElement.id);
  const press = key => page.keyboard.press(key);
  await press('ArrowDown');
  assert.equal(await focus(),'one');
  await press('ArrowRight');
  assert.equal(await focus(),'two');
  await press('ArrowLeft');
  assert.equal(await focus(),'one');
  await page.locator('#two span').hover();
  assert.equal(await focus(),'two');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.evaluate(() => {
    document.querySelector('#one').focus();
    document.querySelector('#two span').click();
  });
  assert.deepEqual(await page.evaluate(() => picks),['two','two']);
  await press('ArrowLeft');
  await page.keyboard.down('Enter');
  await page.waitForFunction(() => picks.includes('held'));
  await page.keyboard.up('Enter');
  assert.deepEqual(await page.evaluate(() => picks),['two','two','held']);
  await page.evaluate(() => {
    screen('Results',true);
    historyStack[0].focus.disabled = true;
    document.activeElement.onkeydown = e => e.preventDefault();
  });
  await press('Escape');
  assert.equal(await page.evaluate(() => historyStack.length),1);
  await page.evaluate(() => {
    document.activeElement.onkeydown = null;
    window.lgBack = repeat => document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown',{keyCode:461,bubbles:true,cancelable:true,repeat}));
    lgBack(true);
  });
  assert.equal(await page.evaluate(() => historyStack.length),1);
  assert.equal(await page.evaluate(() => lgBack(false)),false);
  assert.equal(await focus(),'two');
});

test('Offline launch retains the saved session, offers Retry and handles wheel movement',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(4500);
  await page.addInitScript(()=>localStorage.setItem('spesh.lg.session',JSON.stringify({uid:'u',token:'test',base:'https://example.invalid'})));
  let attempts=0;
  await page.route('https://example.invalid/**',r=>{
    if(!attempts++)return r.abort();
    return r.fulfill({status:401,body:'{}',headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto(pathToFileURL(join(__dirname,'app/index.html')).href);
  await page.getByRole('button',{name:'Retry'}).waitFor();
  assert.ok(await page.evaluate(()=>localStorage.getItem('spesh.lg.session')));
  await page.keyboard.press('Enter');
  await page.waitForSelector('input[type=url]');
  assert.equal(await page.evaluate(()=>localStorage.getItem('spesh.lg.session')),null);
  assert.deepEqual(await page.evaluate(()=>{
    const row=el(root,'section','','row');
    row.style.width='210px';
    for(let i=0;i<8;i++)button(row,'Next',()=>{}).style.minWidth='150px';
    const move=deltaY=>row.dispatchEvent(new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true}));
    move(100);
    const right=row.scrollLeft>0;
    move(-100);
    return [right,row.scrollLeft,move(-100)];
  }),[true,0,true]);
});
