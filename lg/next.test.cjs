const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/app/next.js', 'utf8');

function season(n) {
  return { Type: 'Season', Id: 's' + n, SeriesId: 'show', IndexNumber: n };
}

function episode(s, n, fields = {}) {
  return {
    Type: 'Episode', Id: 's' + s + 'e' + n, SeriesId: 'show', SeasonId: 's' + s,
    ParentIndexNumber: s, IndexNumber: n, ...fields
  };
}

const item = episode(1, 8);
const episodes = '/Shows/show/Episodes';
const seasons = '/Shows/show/Seasons';
const fast = [episodes, 'StartItemId', item.Id];
const fallback = [fast, [seasons], [episodes, 'SeasonId', 's2']];

async function lookup([page, seasonList, nextSeason], expectedCalls, { cancelAt = Infinity, optionalSeasons = false } = {}) {
  const calls = [];
  const context = {
    document: { addEventListener() {} },
    options: { Fields: 'Overview' },
    api: {
      uid: 'user',
      async list(path, query = {}) {
        const call = [path];
        for (const key of ['StartItemId', 'SeasonId']) {
          if (query[key] != null) call.push(key, query[key]);
        }
        calls.push(call);
        const items = path === seasons ? seasonList : query.SeasonId ? nextSeason : page;
        return { Items: items || [] };
      }
    }
  };
  vm.runInNewContext(source, context, { filename: 'app/next.js' });
  const result = await context.nextEpisode(item, () => calls.length < cancelAt);
  if (optionalSeasons && calls.length === 2) expectedCalls = [...expectedCalls, [seasons]];
  assert.deepEqual(calls, expectedCalls);
  return result;
}

test('same-season successor needs only the StartItemId request', async () => {
  const next = episode(1, 9);
  assert.deepEqual(await lookup([[item, next]], [fast]), next);
});

test('a finale continues with the first playable episode of the next regular season', async () => {
  const next = episode(2, 4);
  const result = await lookup([
    [item],
    [season(0), season(1), season(2)],
    [episode(2, 1, { IsVirtualItem: true }), episode(2, 2, { IsMissing: true }),
      episode(2, 3, { SeriesId: 'other' }), next]
  ], fallback);
  assert.deepEqual(result, next);
});

test('series end stops without wrapping to specials or earlier episodes', async () => {
  assert.ok(!await lookup([[item], [season(1), season(0)]], [fast, [seasons]]));
});

for (const [label, candidate] of [
  ['special', episode(0, 1)],
  ['virtual episode', episode(1, 9, { IsVirtualItem: true })],
  ['missing episode', episode(1, 9, { IsMissing: true })],
  ['different show', episode(1, 9, { SeriesId: 'other' })]
]) {
  test('fast path ignores ' + label, async () => {
    assert.ok(!await lookup([[item, candidate], [season(1)]], [fast], { optionalSeasons: true }));
  });
}

test('current() becoming false discards a ready successor', async () => {
  assert.ok(!await lookup([[item, episode(1, 9)]], [fast], { cancelAt: 1 }));
});

test('an already cancelled lookup makes no requests', async () => {
  assert.ok(!await lookup([], [], { cancelAt: 0 }));
});

for (const count of [1, 2, 3]) {
  const stage = ['initial episode page', 'season list', 'next season episodes'][count - 1];
  test('cancellation after the ' + stage + ' stops finale lookup', async () => {
    const responses = [[item], [season(1), season(2)], [episode(2, 1)]];
    assert.ok(!await lookup(responses, fallback.slice(0, count), { cancelAt: count }));
  });
}
