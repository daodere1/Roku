const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/app/access.js','utf8');

function setup() {
  const ctx = {
    account: {uid:'a',base:'server',token:'one'},
    calls: [], buttons: {}, generation:0, historyStack:[1], playing:true,
    root:{contains: node => node === ctx.panel},
    el: (_,tag) => tag === 'div' ? ctx.panel = {} : {},
    button: (parent,label,action) => {
      ctx.buttons[label] = action;
      return {focus() {}};
    },
    stop: () => ctx.playing = false, cancelNext() {}, notice() {},
    home: () => ctx.homes++, homes:0,
    forgetActiveAccount: () => ctx.forgot = true,
    login: () => ctx.loginShown = true,
    document:{addEventListener:(name,fn) => ctx[name] = fn},
    setTimeout(fn,ms) { ctx.tick = fn; ctx.delay = ms; },
    clearTimeout() {},
    Date: class extends Date { constructor() { super(2026,11,21,10,30); } },
    policy:{AccessSchedules:[{DayOfWeek:'Weekend',StartHour:10,EndHour:11}]},
    api:{
      session: () => ctx.account && {...ctx.account},
      logout: async () => ctx.account = null,
      async list(path) {
        ctx.calls.push(path);
        if (path === '/Users/Me') {
          if (ctx.status) throw {status:ctx.status};
          return {};
        }
        if (ctx.failure) throw {status:ctx.failure};
        return {Policy:ctx.policy};
      }
    }
  };
  ctx.window = ctx;
  vm.runInNewContext(source,ctx);
  return ctx;
}

test('missing policy, unsupported route and admins pass without probing Me', async () => {
  const c = setup();
  c.policy.IsAdministrator = true;
  assert.equal(await c.accessCheck(),true);
  c.policy = undefined;
  assert.equal(await c.accessCheck(),true);
  c.failure = 404;
  assert.equal(await c.accessCheck(),true);
  assert.deepEqual(c.calls,Array(3).fill('/Users/a'));
});

test('server overrides clock, timer stops playback, retry recovers', async () => {
  const c = setup();
  assert.equal(await c.accessCheck(),true);
  assert.deepEqual(c.calls,['/Users/a','/Users/Me']);
  assert.equal(c.delay,60000);
  c.policy.AccessSchedules[0].DayOfWeek = 'Everyday';
  c.status = 403;
  assert.equal(await c.tick(),false);
  assert.equal(c.playing,false);
  assert.equal(c.historyStack.length,0);
  c.failure = 500;
  await c.buttons.Retry();
  assert.equal(c.homes,0);
  c.failure = c.status = 0;
  await c.buttons.Retry();
  assert.equal(c.homes,1);
});

test('local fallback includes fractional end and resume checks again', async () => {
  const c = setup();
  c.status = 500;
  c.policy.AccessSchedules.push({DayOfWeek:'Weekday',StartHour:9,EndHour:10.5});
  assert.equal(await c.accessCheck(),true);
  c.policy.AccessSchedules.pop();
  c.visibilitychange();
  await new Promise(resolve => setImmediate(resolve));
  await c.buttons['Sign out']();
  assert.ok(c.forgot && c.loginShown && !c.account);
});

test('ignore stale denial after profile change', async () => {
  const c = setup();
  c.failure = 403;
  const previous = c.accessCheck();
  c.account.uid = 'b';
  c.failure = 0;
  assert.equal(await c.accessCheck(),true);
  assert.equal(await previous,false);
  assert.equal(c.generation,0);
});

test('401 blocks both lookups even during allowed hours and disabled users stay blocked',async()=>{
  for(const mode of ['failure','status','disabled']){
    const c=setup();
    c.policy.AccessSchedules[0].DayOfWeek='Everyday';
    if(mode==='disabled') c.policy.IsDisabled=true;
    else c[mode]=401;
    assert.equal(await c.accessCheck(),false);
  }
});

test('storage failure cannot skip logout',async()=>{
  const c=setup();
  c.failure=403;
  await c.accessCheck();
  c.forgetActiveAccount=()=>{throw Error('storage')};
  await assert.rejects(c.buttons['Sign out'](),/storage/);
  assert.ok(c.loginShown && !c.account);
});
