'use strict';
// Device-wide lock and per-server/user rules. Never persist credentials here.
window.family = (() => {
  const storageKey = 'spesh.lg.family.v1';
  function read() {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {profiles:{},kids:false,pin:null};
    const data = JSON.parse(raw);
    if (!data || !data.profiles || (data.kids && !data.pin)) throw Error('Invalid parental settings');
    return data;
  }
  let state = read();
  function scope() {
    const session = api.session();
    if (!session) return '';
    return JSON.stringify([session.base.replace(/\/+$/,''),session.uid.toLowerCase().replace(/-/g,'')]);
  }
  function snapshot() {
    const id = scope(), version = state;
    const session = api.session();
    const token = session && session.token;
    return () => {
      const current = api.session();
      return version === state && id === scope() && token === (current && current.token);
    };
  }
  function rules() {
    const entry = state.profiles[scope()] || {};
    return {ratings:(entry.ratings || []).slice(),unrated:!!entry.unrated};
  }
  const normalize = s => String(s || '').trim().toUpperCase();
  const table = new Map();
  [
    [10,'G|TV-G|TV-Y|Y|E|EC|U|AL|APPROVED|PASSED'],
    [20,'PG|TV-Y7|TV-Y7-FV|E10+|6|7'],
    [30,'TV-PG|PG-12|10|12|12A'],
    [40,'PG-13|TV-14|T|13|14|14A|15|15A|16'],
    [50,'R|TV-MA|M|MA|MA15+|18|18+|R18'],
    [60,'NC-17|R-18|AO|X|XXX'],
    [999,'|UNRATED|NOT RATED|NR|UR|UNKNOWN|OTHER']
  ].forEach(([rank,labels])=>labels.split('|').forEach(label=>table.set(label,rank)));
  function severity(label) {
    const key = normalize(label);
    if (table.has(key)) return table.get(key);
    if (key.includes('Y7')) return 20;
    if (key.includes('TV-Y')) return 10;
    if (/TV-MA|RESTRICTED/.test(key)) return 50;
    const digits = key.match(/\d+/);
    if (!digits) return 500;
    const age = Number(digits[0]);
    return age<=6 ? 15 : age<=10 ? 25 : age<=12 ? 32 : age<=15 ? 42 : age<=17 ? 52 : 62;
  }
  function save(rule,kids,pin) {
    const id = scope();
    if (!id) throw Error('Sign in first');
    const profiles = Object.assign({},state.profiles);
    const ratings = [...new Set(rule.ratings.map(normalize).filter(Boolean))];
    if (ratings.length || rule.unrated) profiles[id] = {ratings,unrated:!!rule.unrated};
    else delete profiles[id];
    const protectedDevice = kids || Object.keys(profiles).length;
    const next = {profiles,kids:!!kids,pin:protectedDevice ? pin || state.pin : null};
    if (protectedDevice && !next.pin) throw Error('Enter PIN');
    localStorage.setItem(storageKey,JSON.stringify(next));
    state = next;
    return home();
  }
  function restricted() { return state.kids || !!state.profiles[scope()]; }
  function policy() {
    const rule = rules();
    const literals = new Set(rule.ratings);
    const ceiling = Math.min(Infinity,...rule.ratings.map(severity).filter(n=>n<500));
    return value => {
      const rank = severity(value);
      return literals.has(normalize(value)) || (rank===999 && rule.unrated) ||
        (rank<500 && rank>=ceiling);
    };
  }
  const external = /^\/(LiveTv|Moonfin\/Seerr)(\/|$)/i;
  const itemPath = /^\/(?:Users\/[^/]+\/)?Items\/[^/]+$/i;
  const mediaList = /^\/(?:UserItems\/Resume|UserViews)$|^\/(?:Users\/[^/]+\/)?(?:Items(?:\/(?:Resume|Latest|[^/]+\/(?:Similar|LocalTrailers|SpecialFeatures)))?|Views|Shows\/(?:NextUp|[^/]+\/(?:Episodes|Seasons))|Playlists\/[^/]+\/Items)$/i;
  const raw = api.list;
  const denied = () => Error(t('Restricted by parental controls'));
  function checkRoute(path) {
    if (restricted() && external.test(path)) throw denied();
  }
  async function allowed(items) {
    if (!restricted()) return items;
    const blocked = policy();
    const valid = snapshot();
    const series = new Map();
    const lookup = key => {
      if (!series.has(key)) series.set(key,raw('/Users/'+api.uid+'/Items/'+encodeURIComponent(key))
        .then(parent=>parent && parent.Id===key ? parent : null).catch(()=>null));
      return series.get(key);
    };
    const keep = new Array(items.length);
    let offset = 0;
    async function worker() {
      while (offset<items.length && valid()) {
        const i = offset++, item = items[i];
        if (!item || /^(tvchannel|program|recording|livetvchannel)$/i.test(item.Type) ||
            /^livetv$/i.test(item.CollectionType)) continue;
        if (['UserView','CollectionFolder','Folder'].includes(item.Type)) {
          keep[i] = !state.kids || !item.CollectionType || /^(movies|tvshows|mixed)$/i.test(item.CollectionType);
          continue;
        }
        let rating = item.OfficialRating;
        if (!normalize(rating) && item.SeriesId && ['Season','Episode'].includes(item.Type)) {
          const parent = await lookup(item.SeriesId);
          if (!parent || (parent.CustomRating && blocked(parent.CustomRating))) continue;
          rating = parent.OfficialRating;
        }
        keep[i] = !blocked(rating) && !(item.CustomRating && blocked(item.CustomRating));
      }
    }
    await Promise.all(Array.from({length:Math.min(items.length,4)},worker));
    if (!valid()) throw denied();
    return items.filter((_,i)=>keep[i]);
  }
  api.list = async (path,params) => {
    checkRoute(path);
    const valid = snapshot();
    const data = await raw(path,params);
    if (!valid()) throw denied();
    if (!restricted() || !data) return data;
    if (itemPath.test(path) && !/\/(Latest|Resume)$/i.test(path)) {
      if (!(await allowed([data])).length) throw denied();
    } else if (mediaList.test(path)) {
      if (Array.isArray(data)) return allowed(data);
      if (Array.isArray(data.Items)) return Object.assign({},data,{
        Items:await allowed(data.Items), unfilteredCount:data.Items.length
      });
    }
    return data;
  };
  for (const method of ['post','put','remove']) {
    const original = api[method];
    api[method] = async (path,...args) => { checkRoute(path); return original(path,...args); };
  }
  // Refuse alternate entry points, including stale buttons left by a previous screen.
  for (const name of ['openGuide','openRequests','openNetwork','openCalendar','openMedia','openMediaFolder']) {
    const show = window[name];
    window[name] = (...args) => restricted() ? notice('Restricted by parental controls') : show(...args);
  }
  const stream = api.play;
  let attempt = 0;
  const stop = api.stop;
  api.stop = () => { attempt++; return stop(); };
  api.play = async (item,...args) => {
    const serial = ++attempt;
    const valid = snapshot();
    if (restricted()) {
      if (!(await allowed([item])).length || !item.Id || !valid() || serial!==attempt) throw denied();
      const current = await api.list('/Users/'+api.uid+'/Items/'+encodeURIComponent(item.Id));
      if (!current || current.Id!==item.Id || !valid() || serial!==attempt) throw denied();
    }
    return stream(item,...args);
  };
  return {kids:()=>state.kids, rules, severity, save, pin:()=>state.pin, restricted, allowed};
})();
