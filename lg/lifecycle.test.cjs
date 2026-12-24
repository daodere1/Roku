const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup(file) {
  const document = new EventTarget();
  document.activeElement = {isConnected:true, focus() {}};
  const context = {document, visibility(hidden) {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }};
  vm.runInNewContext(fs.readFileSync(__dirname+'/app/'+file+'.js','utf8'),context);
  return context;
}

const item = {Type:'Episode', Id:'one', SeriesId:'show'};
const next = {...item, Id:'two'};
function autoplay() {
  const c = setup('next');
  Object.assign(c, {
    generation:1, options:{}, localStorage:{getItem() {}},
    api:{uid:'u', list:async()=>({Items:[item,next]})},
    el:()=>({setAttribute() {},remove() { c.removed=true; }}),
    button:()=>({focus() {}}), t:x=>x,
    setInterval(fn) { c.tick=fn; return 1; },
    clearInterval() { c.tick=null; }
  });
  return c;
}

test('hide cancels Up next even when timers freeze until wake', async()=>{
  const c=autoplay();
  await c.offerNext(item);
  assert.ok(c.tick);
  c.visibility(true);
  c.visibility(false);
  assert.equal(c.tick,null);
  assert.ok(c.removed);
});

test('episode lookup spanning sleep cannot offer autoplay after wake', async()=>{
  const c=autoplay();
  const pending=c.offerNext(item);
  c.visibility(true);
  c.visibility(false);
  await pending;
  assert.equal(c.tick,undefined);
  await c.offerNext(item);
  assert.ok(c.tick);
});

test('late playback pauses while hidden and leaves visible playback alone', ()=>{
  const c=setup('transport');
  let pauses=0;
  c.player=Object.assign(new EventTarget(),{
    classList:{contains:()=>false},pause(){ pauses++; }
  });
  const transport=vm.runInContext('transport',c);
  transport.open({IsLive:true});
  c.visibility(true);
  c.player.dispatchEvent(new Event('playing'));
  assert.equal(pauses,1);
  c.visibility(false);
  c.player.dispatchEvent(new Event('playing'));
  assert.equal(pauses,1);
  transport.close();
  c.visibility(true);
  c.player.dispatchEvent(new Event('playing'));
  assert.equal(pauses,1);
});
