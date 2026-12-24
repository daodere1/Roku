const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/app/spotlight.js', 'utf8');

function item(Id, Type = 'Movie', fields = {}) {
  return { Id, Name: Id, Type, BackdropImageTags: ['wide'], UserData: {}, ...fields };
}

function trend(title, id) {
  return {
    mediaType: title.Type === 'Series' ? 'tv' : 'movie',
    id,
    mediaInfo: { jellyfinMediaId: title.Id }
  };
}

function select(trending, library, current) {
  const window = {};
  vm.runInNewContext(source, { window }, { filename: 'app/spotlight.js' });
  const result = window.spotlightTitles.select(trending, library, current);
  assert.ok(Array.isArray(result));
  assert.ok(result.length <= 8);
  const ids = Array.from(result, title => title.Id);
  assert.equal(new Set(ids).size, ids.length);
  for (const title of result) {
    assert.deepEqual(title, library.find(entry => entry.Id === title.Id));
  }
  return ids;
}

test('matched titles lead in trending order even when the library already fills eight slots', () => {
  const movie = item('film');
  const series = item('show', 'Series');
  const library = Array.from({ length: 10 }, (_, i) => item('extra' + i));
  library.push(movie, series);
  const ids = select([item('absent'), series, series, movie].map(trend), library);
  assert.deepEqual(ids, ['show', 'film']);
});

test('trending and fallback both skip watched, started and unavailable titles and episodes', () => {
  const excluded = [
    item('watched', 'Movie', { UserData: { Played: true } }),
    item('partial', 'Series', { UserData: { PlayedPercentage: 25 } }),
    item('started', 'Movie', { UserData: { PlaybackPositionTicks: 10000000 } }),
    item('episode', 'Episode'),
    item('missing', 'Movie', { IsMissing: true }),
    item('virtual', 'Series', { LocationType: 'Virtual' })
  ];
  const library = [...excluded, item('fresh')];
  assert.deepEqual(select(excluded.map(trend), library), ['fresh']);
  assert.deepEqual(select([], library), ['fresh']);
});

for (const first of ['Movie', 'Series']) {
  test('fallback mixes both types and fills eight unique slots with ' + first + ' first', () => {
    const other = first === 'Movie' ? 'Series' : 'Movie';
    const library = [first, other].flatMap(type =>
      Array.from({ length: 10 }, (_, i) => item(type + i, type)));
    library.unshift({ ...library[0] });
    const ids = select([], library);
    assert.equal(ids.length, 8);
    assert.deepEqual(ids, Array.from({length:4},(_,i)=>[first+i,other+i]).flat());
    assert.deepEqual(select(library.slice(1,9).map(trend),library,library[15]),
      [other+4,first+0,other+0,first+1,other+1,first+2,other+2,first+3]);
  });
}

test('a short library returns each available title once across trending and fallback', () => {
  const movie = item('film');
  const series = item('show', 'Series');
  assert.deepEqual(select([movie, movie].map(trend), [series, { ...series }, movie]), ['film', 'show']);
  assert.deepEqual(select([], []), []);
});
