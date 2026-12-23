'use strict';
const root = document.querySelector('#root');
const player = document.querySelector('#video');
const toast = document.querySelector('#toast');
let timer, generation = 0, playing = false, historyStack = [];
function notice(message) {
  clearTimeout(timer);
  toast.textContent = message;
  toast.hidden = !message;
  timer = setTimeout(() => toast.hidden = true, 4500);
}
function el(parent, tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}
function button(parent, title, action) {
  const node = el(parent, 'button', title);
  node.onclick = () => Promise.resolve().then(action).catch(e => notice(e.message));
  return node;
}
function logo(parent) {
  const img = el(parent,'img');
  img.src = 'icon.png';
  img.alt = 'SpeshTV';
}
function login() {
  generation++;
  historyStack = [];
  root.textContent = '';
  const form = el(el(root,'div','','login'),'form');
  logo(form);
  el(form,'h1','SpeshTV');
  const fields = ['Server URL (https://…)','Username','Password'].map((label,i) => {
    const n = el(form,'input');
    n.placeholder = label;
    n.setAttribute('aria-label',label);
    n.type = ['url','text','password'][i];
    n.required = i !== 2;
    return n;
  });
  const submit = el(form,'button','Sign in');
  const status = el(form,'p','Connect to your Jellyfin server.');
  form.onsubmit = async e => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    status.textContent = 'Connecting…';
    try {
      await api.login(fields[0].value.trim(), fields[1].value.trim(), fields[2].value);
      fields[2].value = '';
      home();
    } catch (err) {
      status.textContent = err.message;
      submit.disabled = false;
    }
  };
  fields[0].focus();
}
function screen(title, nested = false) {
  if (nested) {
    historyStack.push({node:root.firstChild, focus:document.activeElement,
      offsets:Array.from(root.querySelectorAll('main,.row')).map(n => [n,n.scrollTop,n.scrollLeft])});
  } else historyStack = [];
  const id = ++generation;
  root.textContent = '';
  const shell = el(root,'div','','shell');
  const nav = el(shell,'nav');
  logo(nav);
  el(nav,'strong','SpeshTV');
  button(nav,'Home',home);
  button(nav,'Search',search);
  button(nav,'Favorites',() => browse('Favorites',{IsFavorite:true}));
  button(nav,'Live TV',() => browse('Live TV',{},'/LiveTv/Channels'));
  button(nav,'Sign out',async () => {
    if (window.confirm('Sign out of SpeshTV?')) {
      try { await api.logout(); } finally { login(); }
    }
  });
  const main = el(shell,'main');
  main.current = () => generation === id;
  if (title) el(main,'h1',title);
  if (!nested) Array.from(nav.querySelectorAll('button')).forEach(n => {
    if (n.textContent === (title || 'Home')) n.setAttribute('aria-current','page');
  });
  nav.querySelector('button').focus();
  return main;
}
function back() {
  if (playing) return stop();
  const last = historyStack.pop();
  if (last) {
    generation++;
    root.textContent = '';
    root.appendChild(last.node);
    last.focus.focus();
    last.offsets.forEach(([n,y,x]) => { n.scrollTop = y; n.scrollLeft = x; });
  } else if (root.querySelector('main') && !root.querySelector('.hero')) home();
  else if (window.webOS && webOS.platformBack) webOS.platformBack();
  else window.close();
}
const user = () => '/Users/' + api.uid;
const options = {Fields:'Overview,RunTimeTicks,UserData',Limit:30};
function cards(main,items,title) {
  if (title) el(main,'h2',title);
  const row = el(main,'div','',title ? 'row' : 'grid');
  items.forEach(item => {
    const b = button(row,'',() => item.Type === 'CollectionFolder' || item.Type === 'UserView'
      ? browse(item.Name,{ParentId:item.Id},null,true) : detail(item));
    b.className = 'card';
    const img = el(b,'img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = api.artwork(item,360,false);
    const name = item.Type === 'Episode' ? item.SeriesName + ' · ' + item.Name : item.Name;
    el(b,'span',name);
  });
  return row;
}
function hero(main,item) {
  const box = el(main,'div','','hero');
  box.style.backgroundImage = 'linear-gradient(90deg,#080b12 0%,transparent 95%),url("' +
    api.artwork(item,1600,true).replace(/["\\]/g,'') + '")';
  el(box,'h1',item.Name);
  el(box,'p',(item.Overview || '').slice(0,230));
  return box;
}
async function home() {
  const main = screen();
  const loading = el(main,'h2','Loading your library…');
  const sections = [
    ['Continue watching',user()+'/Items/Resume',{MediaTypes:'Video'}],
    ['Up next','/Shows/NextUp',{UserId:api.uid}],
    ['Recently added',user()+'/Items/Latest',{IncludeItemTypes:'Movie,Episode',GroupItems:false}],
    ['Libraries',user()+'/Views',{}]
  ];
  const rows = await Promise.all(sections.map(async ([title,path,p]) => {
    try {
      const data = await api.list(path,Object.assign({},options,p,{Limit:14}));
      return data.Items || data;
    } catch (e) { return []; }
  }));
  if (!main.current()) return;
  loading.remove();
  const item = rows.slice(0,3).find(r => r.length);
  if (item) button(hero(main,item[0]),'View details',() => detail(item[0]));
  rows.forEach((r,i) => { if (r.length) cards(main,r,sections[i][0]); });
  if (!main.children.length) {
    el(main,'p','No media loaded. Check your server connection or library access.');
    button(main,'Retry',home);
  }
  if (document.activeElement === root.querySelector('nav button')) main.querySelector('button').focus();
}
function search() {
  const main = screen('Search');
  const field = el(main,'input');
  field.placeholder = 'Movies and series';
  const run = () => { if (field.value.trim()) browse('Results',{SearchTerm:field.value.trim()},null,true); };
  field.onkeydown = e => { if (e.keyCode === 13) { e.preventDefault(); run(); } };
  el(main,'div');
  button(main,'Search',run);
  field.focus();
}
async function browse(title,filters,path,nested) {
  const main = screen(title,nested);
  let start = 0;
  const more = button(main,'Load more',load);
  async function load() {
    more.disabled = true;
    more.textContent = 'Loading…';
    try {
      const data = await api.list(path || user()+'/Items',Object.assign({},options,
        path ? {UserId:api.uid} : {Recursive:true,IncludeItemTypes:'Movie,Series',SortBy:'SortName'},filters,{StartIndex:start}));
      if (!main.current()) return;
      const row = cards(main,data.Items);
      main.insertBefore(row,more);
      start += data.Items.length;
      more.hidden = !data.Items.length || start >= data.TotalRecordCount;
      if (!start) el(main,'p','No results');
      else if (row.firstChild) row.firstChild.focus();
    } catch (e) { notice(e.message); }
    finally { more.disabled = false; more.textContent = 'Load more'; }
  }
  await load();
}
async function detail(item) {
  const main = screen('',true);
  const box = hero(main,item);
  button(box,'Back',back).focus();
  try {
    if (item.Type === 'Series' || item.Type === 'Season') {
      const series = item.SeriesId || item.Id;
      const path = '/Shows/'+series+(item.Type === 'Series' ? '/Seasons' : '/Episodes');
      const params = {UserId:api.uid,Fields:options.Fields};
      if (item.Type === 'Season') params.SeasonId = item.Id;
      const data = await api.list(path,params);
      if (!main.current()) return;
      if (data.Items.length) cards(main,data.Items,'Browse').firstChild.focus();
      else el(main,'p','No episodes available');
    } else {
      const full = await api.list(user()+'/Items/'+item.Id,{});
      if (!main.current()) return;
      const resume = full.UserData && full.UserData.PlaybackPositionTicks > 0;
      button(box,resume ? 'Resume' : 'Play',() => play(full)).focus();
      if (resume) button(box,'Start over',() => play(Object.assign({},full,{UserData:{PlaybackPositionTicks:0}})));
    }
  } catch (e) { notice(e.message); }
}
let beforePlay;
function stop() {
  if (!playing) return;
  playing = false;
  api.stop();
  player.hidden = true;
  root.hidden = false;
  beforePlay.focus();
}
async function play(item) {
  if (playing) return;
  playing = true;
  beforePlay = document.activeElement;
  root.hidden = true;
  player.hidden = false;
  player.focus();
  try { await api.play(item,player,error => { stop(); if (error) notice(error.message); }); }
  catch (e) { stop(); notice(e.message); }
}
document.addEventListener('keydown',e => {
  const k = e.keyCode;
  if ([461,27].includes(k)) { e.preventDefault(); return back(); }
  if (playing) {
    if (![13,415,19,413,37,39,10252].includes(k)) return;
    e.preventDefault();
    if (k === 413) return stop();
    if (k === 37 || k === 39) player.currentTime = Math.max(0,player.currentTime+(k===37?-10:10));
    else if (k === 415 || (k !== 19 && player.paused)) player.play().catch(err => notice(err.message));
    else player.pause();
    return;
  }
  if (k < 37 || k > 40) return;
  const current = document.activeElement;
  if (current.tagName === 'INPUT' && (k===37 || k===39)) return;
  e.preventDefault();
  const rect = n => n.getBoundingClientRect();
  const a = rect(current);
  let best, score = Infinity;
  const horizontal = k===37 || k===39;
  document.querySelectorAll('button:enabled,input').forEach(n => {
    const b = rect(n);
    if (!b.width || n === current) return;
    const dx = (b.left+b.right-a.left-a.right)/2;
    const dy = (b.top+b.bottom-a.top-a.bottom)/2;
    if ([ -dx,-dy,dx,dy ][k-37] <= 0) return;
    if (horizontal && !!current.closest('nav') !== !!n.closest('nav')) return;
    if (horizontal && Math.abs(dy)>Math.max(a.height,b.height)/2) return;
    if (!horizontal && (Math.abs(dy)<18 || current.closest('nav'))) return;
    if (!horizontal && !!current.closest('nav') !== !!n.closest('nav')) return;
    const value = horizontal ? Math.abs(dx)+Math.abs(dy)*4 : Math.abs(dy)+Math.abs(dx)*2;
    if (value < score) { score = value; best = n; }
  });
  if (!best && k===38 && !current.closest('nav')) best = document.querySelector('nav button');
  if (!best && k===40 && current.closest('nav')) best = document.querySelector('main input,main button');
  if (best) { best.focus(); best.scrollIntoView({block:'nearest',inline:'nearest'}); }
});
document.addEventListener('visibilitychange',() => { if (document.hidden && playing) player.pause(); });
api.restore().then(ok => ok ? home() : login()).catch(login);
