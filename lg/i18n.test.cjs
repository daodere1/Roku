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
console.log('i18n passed');
