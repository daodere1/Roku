const assert = require('node:assert/strict');
require('node:test')('guide playback, favorites and timers after Back', async () => {
  let active, previous, played, scheduled=false;
  const channel={Id:'c',Name:'News'}, calls=[];
  const program={Id:'p',ChannelId:'c',Name:'Report',StartDate:new Date().toISOString(),EndDate:new Date(Date.now()+3600000).toISOString()};
  function el(parent,tag,label) {
    const node={label,children:[],focus(){},setAttribute(){},set textContent(v){this.children=[]}};
    if(parent) parent.children.push(node);
    return node;
  }
  const context={window:{confirm:()=>true},el,root:{contains:n=>active===n},
    screen(){previous=active; const n=active=el(); n.current=()=>active===n; return n},
    back(){active=previous; active.current=()=>false},
    button(parent,label,run){return Object.assign(el(parent,'button',label),{run})},
    play(item){played=item},notice(){},
    api:{uid:'u',async list(path){
      if(path.endsWith('Defaults')) return {Priority:3};
      if(path.endsWith('Channels')) return {Items:[channel]};
      if(path.endsWith('Recordings')) return {Items:[{Name:'Replay'}]};
      return {Items:[{...program,TimerId:scheduled?'t':undefined}]};
    },post(path,body){calls.push([path,body]);scheduled=!!body},remove(path){calls.push([path])}}};
  require('vm').runInNewContext(require('fs').readFileSync(__dirname+'/app/guide.js','utf8'),context);
  function nodes(n){return [n,...n.children.flatMap(nodes)]}
  const click=s=>nodes(active).find(n=>n.run && n.label.endsWith(s)).run();
  await context.window.openGuide();
  await click('News'); assert.equal(played,channel);
  await click('☆'); assert.equal(calls[0][0],'/UserFavoriteItems/c');
  await click('Report'); await click('Record');
  assert.equal(calls[1][0],'/LiveTv/Timers');
  assert.equal(calls[1][1].Priority,3);
  assert.equal(calls[1][1].ProgramId,'p');
  await click('Report'); await click('Cancel recording');
  assert.equal(calls[2][0],'/LiveTv/Timers/t');
  await click('Recordings'); await click('Replay'); assert.equal(played.Name,'Replay');
});

require('node:test')('cross-page filters, numeric entry, preview and scoped channel switching',async () => {
  const list = [
    {Id:'a',Number:'120',Name:'AUS NFL',Tags:['Local']},
    {Id:'b',ChannelNumber:'12',Name:'US: NBA',Tags:['Local'],ImageTags:{Primary:'img'}},
    {Id:'c',Number:'13',Name:'US News',Tags:['National']}
  ];
  let handler, focused, played;
  function el(parent,tag,label,cls) {
    const node={tagName:tag.toUpperCase(),label,cls,children:[],focus(){focused=this; if(this.onfocus)this.onfocus()},
      setAttribute(k,v){this[k]=v},get firstChild(){return this.children[0]},set textContent(v){this.children=[]}};
    if(parent) parent.children.push(node);
    return node;
  }
  const main=el(null,'main');
  const ctx={window:{},el,screen:()=>main,root:{contains:()=>true},notice(){},
    document:{addEventListener(k,f){handler=f}},playSerial:0,playing:false,
    play(c){played=c; ctx.playSerial++; ctx.playing=true},stop(){ctx.playing=false; ctx.playSerial++},
    button(parent,label,run){return Object.assign(el(parent,'button',label),{run})},
    api:{artwork:()=> 'logo',async list(path,p){
      if(path.endsWith('Channels')) return {Items:[list[p.StartIndex]],TotalRecordCount:3};
      return {Items:[]};
    }}};
  require('vm').runInNewContext(require('fs').readFileSync(__dirname+'/app/guide.js','utf8'),ctx);
  await ctx.window.openGuide();
  function nodes(n){return [n,...n.children.flatMap(nodes)]}
  const find=label=>nodes(main).find(n=>n.label===label || n['aria-label']===label);
  const rows=()=>nodes(main).filter(n=>n.className==='tvGuideChannel').map(n=>n.label);
  const select=async (key,v)=>{const field=find(key); field.value=v; await field.onchange()};
  await select('Country','US');
  assert.deepEqual(rows(),['12 US: NBA','13 US News']);
  await select('Sports package','NBA');
  assert.deepEqual(rows(),['12 US: NBA']);
  assert.equal(nodes(main).find(n=>n.tagName==='IMG').src,'logo');
  await select('Tags','National');
  assert.deepEqual(rows(),[]);
  await find('Clear').run();
  find('Channel, number or tag').value='local';
  await find('Search').run();
  assert.deepEqual(rows(),['120 AUS NFL','12 US: NBA']);
  for(const keyCode of [49,50]) await main.firstChild.onkeydown({keyCode,target:focused,preventDefault(){}});
  assert.equal(focused.label,'12 US: NBA');
  await focused.run();
  handler({keyCode:427,preventDefault(){}});
  assert.equal(played,list[0]);
  handler({keyCode:428,preventDefault(){}});
  assert.equal(played,list[1]);
  ctx.playSerial++;
  handler({keyCode:427,preventDefault(){}});
  assert.equal(played,list[1]);
});
