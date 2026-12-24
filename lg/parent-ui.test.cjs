'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const source = require('node:fs').readFileSync(require.resolve('./app/parent-ui.js'), 'utf8');
let nodes, active, saved, message, now = 100, calls = 0;
const storage = new Map();
function el(parent, tag, textContent) {
  const node = {tag, textContent, focus() {}, setAttribute(k,v) { this[k]=v; }, getAttribute(k) { return this[k]; }};
  nodes.push(node);
  return node;
}
function load() {
  const env = {
    crypto, TextEncoder, Date:{now:()=>now}, t:s=>s, notice:s=>message=s, back(){},
    localStorage:{getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)},
    el, button:(p,s,click)=>Object.assign(el(p,'button',s),{click}),
    screen(title,nested) {
      assert.equal(nested,false);
      nodes=[];
      const main={current:()=>active===main};
      return active=main;
    },
    api:{list:async path=>{
      assert.equal(path,'/ParentalRatings');
      return [{Name:'Local'},{Name:'local'}];
    }},
    family:{
      kids:()=>saved ? saved.kids : false, pin:()=>saved && saved.record,
      rules:()=>saved ? saved.rules : {ratings:[],unrated:false},
      severity:r=>({PG:2,R:4,'NC-17':5}[r] || 500),
      save:(rules,kids,record)=>{ saved=JSON.parse(JSON.stringify({rules,kids,record})); }
    }
  };
  env.window=env;
  vm.runInNewContext(source,env);
  return env;
}
const find=s=>nodes.find(n=>n.textContent===s);
function enter(pin, confirmation) {
  const inputs=nodes.filter(n=>n.tag==='input');
  inputs[0].value=pin;
  if(inputs[1]) inputs[1].value=confirmation;
  return find('Continue').click();
}
require('node:test')('PIN setup, settings, persistent gate and exit',async()=>{
  let app=load();
  const pass=()=>calls++;
  app.parentGate(pass);
  assert.equal(calls,1);
  app.openParental();
  await enter('0123','1111');
  assert.equal(message,'PINs do not match.');
  await enter('0123','0123');
  find('Enable Kids Mode').click();
  assert.equal(find('PG')['aria-pressed'],'false');
  find('PG').click();
  assert.equal(find('R')['aria-pressed'],'true');
  find('R').click();
  assert.equal(find('PG')['aria-pressed'],'true');
  find('Local').click();
  find('Block unrated').click();
  find('Save').click();
  assert.deepEqual(saved.rules,{ratings:['PG','Local'],unrated:true});
  assert.equal(saved.kids,true);
  assert.equal(saved.record.hash.length,32);
  assert.equal(saved.record.salt.length,16);
  app.openParental();
  assert.ok(!find('Save'));
  for(let i=0;i<5;i++) await enter('9999');
  app=load();
  app.parentGate(pass);
  await enter('0123');
  assert.equal(calls,1);
  now+=60001;
  await enter('0123');
  assert.equal(calls,2);
  app.openParental();
  await enter('0123');
  find('Exit Kids Mode').click();
  find('Save').click();
  assert.equal(saved.kids,false);
  assert.deepEqual(saved.rules.ratings,['PG','Local']);
});
