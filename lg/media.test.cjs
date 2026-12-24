const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/app/media.js','utf8');

function fixture() {
  let main, observe, tick;
  const nodes = [], calls = [];
  function screen() {
    if (main) main.isConnected = false;
    if (observe) observe();
    return main = {isConnected:true};
  }
  function el(parent, tag, textContent) {
    const node = {tag, textContent, focus(){}, play(){this.paused=false}, pause(){this.paused=true},
      removeAttribute(key){delete this[key]}, load(){}};
    nodes.push(node);
    return node;
  }
  const window = {addEventListener(){}, removeEventListener(){}};
  const api = {uid:'u', session:()=>({base:'https://tv',token:'a+b',uid:'u'}),
    async post(path,body){calls.push([path,body])},
    async list(path,q) {
      calls.push([path,q]);
      const Type = q.IncludeItemTypes ? q.IncludeItemTypes.split(',')[0] : 'Audio';
      return {Items:[1,2].map(Id=>({Id,Type,Name:Type+Id})),TotalRecordCount:2};
    }};
  vm.runInNewContext(source,{window,document:{},screen,el,api,back:screen,
    button(p,t,click){return Object.assign(el(p,'button',t),{click})},
    MutationObserver:class {constructor(cb){observe=cb} observe(){} disconnect(){observe=null}},
    setInterval(cb){tick=cb}, clearInterval(){tick=null},play:item=>calls.push(item.Id)});
  return {window,calls,click:t=>nodes.slice().reverse().find(n=>n.textContent===t).click(),
    last:()=>nodes.at(-1),timer:()=>tick,screen};
}

test('album order, audio advance and cleanup',async()=>{
  const f=fixture();
  f.window.openMediaFolder({CollectionType:'music',Id:'lib'});
  await f.click('Albums');
  assert.equal(f.calls[0][1].ParentId,'lib');
  await f.click('MusicAlbum1');
  assert.match(f.calls[1][1].SortBy,/ParentIndexNumber/);
  f.click('Audio1');
  const audio=f.last();
  audio.onplaying();
  audio.onended();
  audio.onplaying();
  assert.match(audio.src,/Audio\/2\/.*api_key=a%2Bb/);
  f.click('Stop');
  assert.equal(f.calls.at(-1)[0],'/Sessions/Playing/Stopped');
  assert.equal(f.calls.at(-1)[1].ItemId,2);
  assert.ok(audio.paused && !audio.src);
});

test('playlist preserves server order',async()=>{
  const f=fixture();
  f.window.openMedia();
  await f.click('Playlists');
  await f.click('Playlist1');
  assert.equal(f.calls[1][0],'/Playlists/1/Items');
  assert.equal(f.calls[1][1].SortBy,undefined);
});

test('photo timer pauses and clears when navigating away',async()=>{
  const f=fixture();
  await f.window.openMediaFolder({CollectionType:'photos',Id:'p'});
  f.click('Photo1');
  f.timer()();
  assert.match(f.last().src,/Items\/2\/Images/);
  f.click('Pause');
  assert.equal(f.timer(),null);
  f.click('Play');
  f.screen();
  assert.equal(f.timer(),null);
  assert.equal(f.last().src,undefined);
});

test('video delegates to existing player',async()=>{
  const f=fixture();
  await f.window.openMediaFolder({CollectionType:'musicvideos',Id:'v'});
  f.click('MusicVideo2');
  assert.equal(f.calls[1],2);
});
