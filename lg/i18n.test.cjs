'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const script = new vm.Script(require('node:fs').readFileSync(__dirname + '/app/i18n.js','utf8'));
function boot(language, saved) {
  const panel = [];
  const ctx = {
    navigator:{language}, document:{documentElement:{}}, panel,
    localStorage:{getItem:()=>saved,setItem:(key,value)=>{ctx.saved=value;}},
    location:{reload:()=>{ctx.reloaded=true;}},
    screen(title,nested){assert.ok(nested); return panel;},
    back(){ctx.closed=true;},
    button(parent,textContent,click){
      const node = {textContent,click,focus(){ctx.focus=node;},setAttribute(k,v){this[k]=v;}};
      parent.push(node);
      return node;
    }
  };
  ctx.window=ctx;
  script.runInNewContext(ctx);
  return ctx;
}
for (const [device,lang] of Object.entries({'en-AU':'en-US','en_GB':'en-GB','de-AT':'de-DE','es-MX':'es-ES','fr-FR':'fr-CA','it':'it-IT','pt-PT':'pt-BR','zh-CN':'zh-Hans','ja':'en-US'})) {
  const ctx=boot(device,'invalid');
  assert.equal(ctx.document.documentElement.lang,lang);
  assert.equal(ctx.t('Unknown title'),'Unknown title');
  if (!lang.startsWith('en')) assert.notEqual(ctx.t('Load more'),'Load more');
}
assert.equal(boot('en-GB').t('Favorites'),'Favourites');
const ctx=boot('es','zh_Hans');
assert.equal(ctx.t('Sign in'),'登录');
assert.equal(ctx.t('Subtitles'),'字幕');
ctx.addLanguage([]).click();
assert.equal(ctx.panel.length,10);
assert.equal(ctx.focus,ctx.panel[9]);
ctx.focus.click();
assert.ok(ctx.closed && !ctx.reloaded);
ctx.panel[1].click();
assert.equal(ctx.saved,'auto');
assert.ok(ctx.reloaded);
assert.equal(boot('es',ctx.saved).t('Home'),'Inicio');
const es = boot('es');
assert.equal(es.t('hOmE'),'hOmE');
assert.equal(es.t('Play ({0})',0),'Reproducir (0)');
assert.equal(boot('en').t('{1}/{0}/{1}/{2}','A$&','MiXeD'),'MiXeD/A$&/MiXeD/{2}');
assert.equal(es.t('Try again in {seconds} seconds.').includes('{seconds}'),true);
assert.equal(es.t(null),null);
for (const language of ['de','es','fr','it','pt','zh']) {
  const {t} = boot(language);
  for (const label of ['Parental controls','Kids Mode','Restricted by parental controls',
    'Enter PIN','Unlock','Unable to verify rating','OK · Full screen    Back · Stop preview',
    'Shuffle','Sort by','Date added','Release date','Rating','Unplayed','All','Continue watching',
    'Up next','Checking PIN…','Block unrated','Create device PIN','Enable Kids Mode']) {
    assert.notEqual(t(label),label,language+' '+label);
  }
}
assert.equal(es.t('Name'),'Nombre');
const fs = require('node:fs');
const rows = new Map();
const {extend} = require('./localize.cjs');
const files = {'labels-example.json':['Example','Missing'],
  'translations.json':{Example:'a|b|c|d|e|f'},
  'module-translations.json':{Module:'g|h|i|j|k|l'}};
const mock = require('node:test').mock;
try {
  mock.method(fs,'readdirSync',()=>Object.keys(files));
  mock.method(fs,'existsSync',()=>true);
  mock.method(fs,'readFileSync',file=>JSON.stringify(files[require('node:path').basename(file)]));
  const warn = mock.method(console,'warn',()=>{});
  extend(rows,'.');
  assert.deepEqual(rows.get('Example'),['Example','Example','a','b','c','d','e','f']);
  assert.equal(rows.get('Module')[7],'l');
  assert.equal(rows.get('Missing')[5],'Missing');
  assert.ok(warn.mock.calls.some(call=>call.arguments[0].includes('Missing')));
  files['translations.json'].Example = 'invalid';
  assert.throws(()=>extend(rows,'.'),/Example/);
} finally { mock.restoreAll(); }
console.log('i18n passed');
