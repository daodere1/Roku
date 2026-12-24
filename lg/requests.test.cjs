const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const calls = [], stack = [], document = {};
let root;
function el(parent, tag, text) {
  const node = {tag,parent, value:'', children:[], isConnected:true, setAttribute(){},
    get firstChild(){ return this.children[0]; },
    get textContent(){ return text; },
    set textContent(t){ text=t; this.children=[]; },
    contains(n){ return this === n || this.children.some(c=>c.contains(n)); },
    focus(){ document.activeElement=this; }};
  if (parent) parent.children.push(node);
  return node;
}
function find(text,node=root) {
  if (node.textContent === text) return node;
  for (const child of node.children) {
    const result=find(text,child);
    if (result) return result;
  }
}
const window = {confirm:()=>true};
const base='/Moonfin/Seerr/Api/';
const api = {
  async list(path,params){
    calls.push([path,params]);
    if(path==='/Items') return {Items:[]};
    if (path===base+'service/sonarr') return [{id:0,name:'TV server',is4k:false}];
    if (path===base+'service/sonarr/0') return {profiles:[{id:9,name:'High quality'}],rootFolders:[{path:'/shows'}]};
    if (path===base+'tv/42') return {name:'Show',seasons:[{seasonNumber:'2'}]};
    const row={id:'42',mediaType:'tv',name:'Show'};
    const results=path===base+'request' ? [{id:91,status:1,media:{...row,id:7,tmdbId:'42'}}] : [row];
    return {FileContents:Buffer.from(JSON.stringify({results,totalPages:2})).toString('base64')};
  },
  post:(...args)=>calls.push(args), remove:path=>calls.push([path])
};
vm.runInNewContext(fs.readFileSync(__dirname+'/app/requests.js','utf8'), {
  window, document, api, el, atob, TextDecoder, notice(){},
  screen(title,nested){ if(nested) stack.push(root); return root=el(null,'main',title); },
  back(){ root=stack.pop(); },
  button(parent,text,click){ return Object.assign(el(parent,'button',text),{click}); }
});
function check(path,params) {
  assert.ok(calls.some(c=>JSON.stringify(c)===JSON.stringify([base+path,params])),path);
}
(async()=>{
  await window.openNetwork('8','Studio');
  await find('Next').click();
  check('discover/tv',{page:2,network:8});
  await find('TV · Show').click();
  await find('Add to watchlist').click();
  check('watchlist',{tmdbId:42,mediaType:'tv'});
  await find('Remove from watchlist').click();
  assert.ok(calls.some(c=>c[0]===base+'watchlist/42?mediaType=tv'));
  find('Season 2').click();
  await find('Request 4K').click();
  check('request',{mediaType:'tv',mediaId:42,is4k:true,seasons:[2]});
  await window.openRequests();
  await find('Requests',root.children[0]).parent.click();
  await find('Next').click();
  check('request',{take:20,skip:20,sort:'modified',filter:'all'});
  await find('TV · Show · HD · Pending').click();
  await find('Request HD').click();
  check('request',{mediaType:'tv',mediaId:42,is4k:false,seasons:'all'});
  find('Search Seerr').click();
  document.activeElement.value=' A & B ';
  await find('Search Seerr').click();
  check('search',{page:1,query:'A & B'});
  await find('TV · Show').click();
  await find('HD · Advanced options').click();
  await find('TV server').click();
  find('High quality').click();
  find('/shows').click();
  await find('Request HD').click();
  check('request',{mediaType:'tv',mediaId:42,is4k:false,serverId:0,profileId:9,rootFolder:'/shows',seasons:'all'});
  await new Promise(resolve=>setImmediate(resolve));
  api.list=async path=>path==='/Items'?{Items:[]}:{results:[
    {mediaType:'tv',id:1,name:'Pending'},
    {mediaType:'tv',id:2,name:'Partial',mediaInfo:{status:4}},
    {mediaType:'tv',id:3,name:'Ready',mediaInfo:{status4k:5}},
    {mediaType:'tv',id:4,name:'HD',mediaInfo:{status:5}}
  ]};
  await window.openNetwork(213,'Netflix');
  const ranked=find("TV · Ready · Available").parent.children.map(b=>b.textContent);
  assert.deepEqual(ranked,['TV · Ready · Available','TV · HD · Available','TV · Partial · Partially available','TV · Pending']);
  api.list = async () => ({results:[]});
  await window.openRequests();
  await find('Requests',root.children[0]).parent.click();
  assert.ok(find('No results.'));
  assert.equal(document.activeElement,find('Search Seerr'), 'empty list must not open the TV keyboard');
  api.list = async () => null;
  await window.openRequests();
  await find('Requests',root.children[0]).parent.click();
  assert.equal(document.activeElement,find('Retry'));
  const results = [null,{id:1,media:{tmdbId:7,mediaType:'movie',title:'Café 東京'}}];
  api.list = async () => ({fileContents:Buffer.from(JSON.stringify({results})).toString('base64')});
  await find('Retry').click();
  assert.ok(find('Movie · Café 東京 · HD · Requested'));
  console.log('Seerr tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
