const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/app/auth.js','utf8');
function fixture() {
  const buttons = [], storage = {}, timers = [];
  const el = (_,tag) => ({remove(){},insertBefore(){},set value(v){ctx.input=this;this.name=v},get value(){return this.name},isConnected:true,focus(){},setAttribute(){},addEventListener(){},classList:{add(){}}});
  const ctx = {
    el, screen(_,nested){ctx.nested=nested;return el()}, back(){}, notice:assert.fail, confirm:()=>true,
    home(){ctx.homeShown=true}, login(){ctx.loginShown=true},
    button(_,title,action){const b={title,action,textContent:title,style:{},setAttribute(){},focus(){ctx.focus=title}}; buttons.push(b);return b},
    localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},
    AbortController, setTimeout(fn,ms){if(ms===3000) timers.push(fn)},clearTimeout(){},
    api:{verifySession:async()=>ctx.user,session:()=>ctx.saved,use:s=>ctx.saved=s},
    fetch:async()=>({ok:true,json:async()=>ctx.user})
  };
  ctx.window=ctx;
  vm.runInNewContext(source,ctx);
  ctx.click = name=>buttons.find(b=>b.title.startsWith(name)).action();
  ctx.start = ()=>ctx.addLoginOptions(el(),{...el(),value:'https://tv/jf/'});
  ctx.tick = async()=>{await new Promise(setImmediate); timers.shift()()};
  return ctx;
}
for (const cancel of [true,false]) test('Quick Connect ' + (cancel?'cancel':'approval'), async()=>{
  const c=fixture(), paths=[];
  c.api.connect=async(base,path,params,body)=>{
    assert.equal(base,'https://tv/jf');
    paths.push(path);
    if(paths.length===1)return {Secret:'secret',Code:'123456'};
    if(paths.length===2){assert.equal(params.secret,'secret');return {Authenticated:true}}
    assert.equal(body.Secret,'secret');
    return {AccessToken:'t',User:{Id:'u'}};
  };
  c.start();
  const pending=c.click('Quick');
  await new Promise(setImmediate);
  if(cancel)await c.click('Quick');
  await c.tick();
  await pending;
  assert.equal(paths.length,cancel?1:3);
  assert.equal(c.saved?.uid,cancel?undefined:'u');
});
test('save and restore a different server, then forget',async()=>{
  const c=fixture();
  c.saved={base:'https://a',uid:'1',token:'t'};
  c.user={Id:'1',Name:'Sam'};
  await c.openProfiles();
  await c.click('Add account');
  c.saved={base:'https://b',uid:'1',token:'other'};
  c.start();
  await c.click('Sam');
  assert.equal(c.saved.base,'https://a');
  c.forgetActiveAccount();
  assert.equal(c.localStorage.getItem('spesh.lg.accounts.v1'),'[]');
});
test('Core checks child permissions before switching',async()=>{
  const c=fixture(), id='a'.repeat(32);
  c.saved={base:'https://a',uid:'1',token:'t'};
  c.api.list=async()=>({profiles:[{id,name:'Kid'}]});
  c.api.post=async()=>({profile:{id},userId:'2',accessToken:'child'});
  c.user={Id:'2',Policy:{IsAdministrator:true}};
  await c.openProfiles();
  await assert.rejects(c.click('Kid'),/permissions/);
  assert.equal(c.saved.uid,'1');
  c.user.Policy.IsAdministrator=false;
  await c.click('Kid');
  assert.equal(c.saved.owner.uid,'1');
  assert.equal(c.saved.uid,'2');
});

for (const edit of [false,true]) test(edit?'PUT profile':'POST profile',async()=>{
  const c=fixture();
  c.saved={base:'https://tv',uid:'1',token:'t'};
  let request, reads=0;
  c.api.list=async()=>{reads++;return {profiles:[{id:'main',name:'Sam',avatar:'gold'}]}};
  c.api.post=async(path,body)=>{request=[path,JSON.stringify(body)]};
  c.api.put=async(path,body)=>{request=[path,'PUT',JSON.stringify(body)]};
  await c.openProfiles();
  await c.click(edit?'Edit Sam':'Create profile');
  c.input.value='  ';
  let warning;
  c.notice=m=>warning=m;
  await c.click('Save profile');
  assert.match(warning,/24/);
  assert.equal(request,undefined);
  c.input.value='  Alex ';
  await c.click('teal');
  await c.click('Save profile');
  const body=JSON.stringify({name:'Alex',avatar:'teal'});
  assert.deepEqual(request,edit?['/Spesh/Profiles/main','PUT',body]:['/Spesh/Profiles',body]);
  assert.equal(reads,2);
});
test('launch defaults on and remembers off per server and owner',async()=>{
  const c=fixture();
  c.saved={base:'https://tv',uid:'1',token:'t'};
  c.api.list=async()=>({Profiles:[null,{Id:'bad'},{Id:'main',Name:'Sam'}]});
  await c.profileStartup();
  assert.equal(c.nested,false);
  assert.equal(c.focus,'Sam');
  c.click('Show profiles at launch: On');
  await c.profileStartup();
  assert.ok(c.homeShown);
  for(const change of [{uid:'2'},{uid:'1',base:'https://other'}]){
    Object.assign(c.saved,change);
    c.homeShown=false;
    c.focus=null;
    await c.profileStartup();
    assert.equal(c.focus,'Sam');
    assert.ok(!c.homeShown);
  }
});
test('missing or invalid Core skips only at startup',async()=>{
  for(const profiles of [undefined,[],[{id:'bad'}]]){
    const c=fixture();
    c.saved={base:'https://tv',uid:'1',token:'t'};
    c.api.list=async()=>{if(!profiles) throw Error('404');return {profiles}};
    await c.profileStartup();
    assert.ok(c.homeShown);
    c.homeShown=false;
    await c.openProfiles(true);
    assert.ok(!c.homeShown);
    assert.equal(c.focus,'Back');
  }
});
test('Kids and PIN skip the picker',async()=>{
  for(const kids of [true,false]){
    const c=fixture();
    c.saved={base:'https://tv',uid:'1',token:'t'};
    c.family={kids:()=>kids,pin:()=>!kids};
    await c.profileStartup();
    assert.ok(c.homeShown);
    assert.equal(c.focus,undefined);
  }
});
test('three profiles hide creation',async()=>{
  const c=fixture();
  c.saved={base:'https://tv',uid:'1',token:'t'};
  c.api.list=async()=>({profiles:['main','a'.repeat(32),'b'.repeat(32)].map(id=>({id}))});
  await c.openProfiles();
  assert.throws(()=>c.click('Create profile'),TypeError);
});

test('profile hides saved accounts and sign out forgets both identities only on this server',async()=>{
  const c=fixture(), key='spesh.lg.accounts.v1';
  const owner={base:'https://tv',uid:'A-B',token:'one'};
  c.saved={base:owner.base,uid:'child',token:'two',owner};
  const other={...owner,base:'https://other',name:'Private'};
  c.localStorage.setItem(key,JSON.stringify([other,{...owner,base:'https://tv/',uid:'ab'},{...c.saved,owner:null}]));
  await c.openProfiles();
  for(const label of ['Private','Add account','Show profiles']) assert.throws(()=>c.click(label),TypeError);
  c.forgetActiveAccount();
  assert.deepEqual(JSON.parse(c.localStorage.getItem(key)),[other]);
});

test('forgetting during verification cancels passwordless restore',async()=>{
  const c=fixture(), key='spesh.lg.accounts.v1';
  c.saved={base:'https://tv',uid:'u',name:'Sam',token:'one'};
  c.user={Id:'u'};
  c.localStorage.setItem(key,JSON.stringify([c.saved]));
  c.start();
  const pending=c.click('Sam');
  c.forgetActiveAccount();
  await pending;
  assert.ok(!c.homeShown);
});
