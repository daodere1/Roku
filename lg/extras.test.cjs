const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const buttons = [], calls = [];
let active = true, field;
function el(parent, tag, textContent) {
  assert.ok(parent);
  const node = {textContent, setAttribute() {}};
  if (tag === 'input') field = node;
  return node;
}
const api = {
  uid:'user',
  async list(path, params) {
    assert.ok(path.startsWith('/Items/m/'));
    if (path.includes('/RemoteSearch/')) {
      calls.push(path);
      return [{Id:'a/b?',Name:'Release'}];
    }
    assert.equal(params.UserId,'user');
    if (path.endsWith('/Similar')) return {Items:[{Id:'s',Name:'Similar film'}]};
    if (path.endsWith('/SpecialFeatures')) return [{Id:'x',Name:'Behind scenes'}];
    if (path.endsWith('/LocalTrailers')) return [{Id:'t',Name:'Trailer'}];
    throw Error(path);
  },
  async post(...args) { calls.push(args); }
};
const window = {};
vm.runInNewContext(['trailer','extras'].map(name=>fs.readFileSync(require.resolve('./app/'+name+'.js'),'utf8')).join('\n'),{
  window, api, el, notice() {},
  button(parent,label,run) { assert.ok(parent); buttons.push({label,run}); },
  play:x=>{if(x.Id==='t')assert.equal(x.Type,'Trailer');return x.Id;}, detail:x=>x.Id, browse:(name,params)=>params.PersonIds
});
const click = label => buttons.find(b=>b.label.startsWith(label)).run();
(async () => {
  const item = {Id:'m',Type:'Movie',People:[{Type:'Actor',Name:'Actor',Id:'p'}],
    AudioStreamIndex:3, MediaStreams:[{Index:3,Type:'Audio',Language:'Spanish'}]};
  const main = {current:()=>active};
  await window.addExtras(main,item);
  assert.equal(click('Trailer'),'t');
  assert.equal(click('Behind'),'x');
  assert.equal(click('Similar'),'s');
  assert.equal(click('Actor'),'p');
  assert.equal(field.value,'spa');
  field.value = 'en,spa,eng';
  await click('Search');
  await Promise.all([click('Download'),click('Download')]);
  const base = '/Items/m/RemoteSearch/Subtitles/';
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[base+'eng',base+'spa',[base+'a%2Fb%3F',null,{}]]);
  assert.equal(buttons.filter(b=>b.label.startsWith('Download')).length,1);
  const task = window.addExtras(main,item);
  const count = buttons.length;
  active = false;
  await task;
  assert.equal(buttons.length,count);
  console.log('extras passed');
})().catch(error=>{ console.error(error); process.exitCode=1; });
