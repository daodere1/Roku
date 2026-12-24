const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname+'/app/calendar.js','utf8');
test('Eastern range, independent sources, matching and refresh races',async () => {
  const document = {};
  function el(parent,tag,text='') {
    const node = {children:[],dataset:{},text,focus(){document.activeElement=this},
      setAttribute(){},contains(){return false},addEventListener(){},
      set textContent(value){this.children=[];this.text=value}};
    if (parent) parent.children.push(node);
    return node;
  }
  const main = el();
  let current = true, opened;
  main.current = () => current;
  const requests = [];
  const api = {uid:'u',list:(path,params)=>new Promise((resolve,reject)=>requests.push({path,params,resolve,reject}))};
  const window = {};
  class Fixed extends Date { constructor(value){super(value || '2026-03-08T03:00:00Z')} }
  vm.runInNewContext(source,{Date:Fixed,window,document,api,screen:()=>main,el,detail:i=>opened=i,
    button:(parent,label,click)=>Object.assign(el(parent,'button',label),{click})});
  const done = window.openCalendar();
  const [controls,status,agenda] = main.children;
  const buttons = () => agenda.children.flatMap(n=>n.children);
  assert.equal(requests[0].params.start,'2026-03-06');
  assert.equal(requests[2].params.MinPremiereDate,'2026-03-07T00:00:00Z');
  requests[2].resolve({Items:[{Name:'Pilot',SeriesName:'Show',Type:'Episode',Id:'a',ParentIndexNumber:1,IndexNumber:1,PremiereDate:'2026-03-08'},
    {Name:'Missing',IsMissing:true,PremiereDate:'2026-03-09'}]});
  await new Promise(setImmediate);
  assert.equal(buttons().length,1);
  requests[0].resolve([{series:{title:'Show'},seasonNumber:1,episodeNumber:1,airDateUtc:'2026-03-08T07:30:00Z',moonfinItemId:'s'}]);
  requests[1].reject(Error());
  await done;
  assert.match(status.text,/Movies unavailable/);
  assert.equal(buttons().length,1);
  assert.match(buttons()[0].text,/03:30/);
  const click = buttons()[0].click();
  assert.equal(requests[3].path,'/Users/u/Items/a');
  requests[3].resolve({Id:'a'});
  await click;
  assert.equal(opened.Id,'a');
  const old = controls.children[4].click();
  const fresh = controls.children[4].click();
  requests[7].resolve([]);
  requests[8].resolve([{title:'Film',digitalRelease:'2026-06-04',physicalRelease:'2026-06-05',inCinemas:'2026-03-07'}]);
  requests[9].resolve({Items:[]});
  await fresh;
  requests.slice(4,7).forEach(r=>r.reject(Error()));
  await old;
  assert.equal(buttons().length,2);
  controls.children[1].click();
  assert.equal(buttons().length,0);
  controls.children[2].click();
  assert.equal(buttons().length,2);
  const last = controls.children[4].click();
  current=false;
  requests.slice(10).forEach(r=>r.reject(Error()));
  await last;
  assert.match(status.text,/loading/);
});
