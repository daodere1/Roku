'use strict';

function settings() {
  const main = screen('Settings');
  const list = el(main,'div','','preferences');
  addLanguage(list).focus();
  function toggle(key,label,apply) {
    const control = button(list,'',() => {
      localStorage.setItem(key,localStorage.getItem(key)==='off' ? 'on' : 'off');
      update();
    });
    function update() {
      const enabled = localStorage.getItem(key)!=='off';
      control.textContent = t(label)+' · '+t(enabled?'On':'Off');
      control.setAttribute('aria-pressed',String(enabled));
      if (apply) apply(enabled);
    }
    update();
  }
  toggle('spesh.autoplay','Play next episode automatically');
  toggle('spesh.motion','Animations',enabled => document.body.classList.toggle('still',!enabled));
  toggle('spesh.badges','Show progress',enabled => document.body.classList.toggle('clean',!enabled));
  button(list,'Profiles',openProfiles);
  el(main,'p','SpeshTV 0.2.0 · support@oriemplx.cc','metadata');
}
document.body.classList.toggle('still',localStorage.getItem('spesh.motion')==='off');
document.body.classList.toggle('clean',localStorage.getItem('spesh.badges')==='off');

function metadata(item) {
  return [item.ProductionYear,item.OfficialRating,item.RunTimeTicks && Math.round(item.RunTimeTicks/600000000)+' min',
    item.CommunityRating && '★ '+Number(item.CommunityRating).toFixed(1),
    (item.Genres || []).slice(0,3).join(' • ')].filter(Boolean).join('   ·   ');
}
function paintProgress(b,item) {
  const data = item.UserData || {};
  const pct = data.PlayedPercentage || 100*data.PlaybackPositionTicks/item.RunTimeTicks;
  b.classList.toggle('watched',!!data.Played);
  b.classList.toggle('favorite',!!data.IsFavorite);
  b.style.setProperty('--progress',(data.Played ? 100 : Math.min(100,pct || 0))+'%');
}
function refreshCards(item) {
  [root,...historyStack.map(state=>state.node)].forEach(parent=>{
    parent.querySelectorAll('.card[data-id]').forEach(b=>{
      if (b.dataset.id===item.Id) paintProgress(b,item);
    });
  });
}
function addActions(main,item) {
  const row = el(main,'div','','actions');
  const data = item.UserData || (item.UserData={});
  function toggle(field,type,add,remove) {
    const path = user()+'/'+type+'/'+encodeURIComponent(item.Id);
    let busy = false;
    const btn = button(row,'',async () => {
      if (busy) return;
      busy = true;
      const next = !data[field];
      try {
        if (next) await api.post(path); else await api.remove(path);
        data[field] = next;
        if (field==='Played') { data.PlaybackPositionTicks=0; data.PlayedPercentage=0; main.dispatchEvent(new Event('progresschange')); }
        refreshCards(item);
        update();
      } finally { busy=false; }
    });
    function update() {
      btn.textContent = t(data[field]?remove:add);
      btn.setAttribute('aria-pressed',String(!!data[field]));
    }
    update();
    if (field==='Played') main.addEventListener('progresschange',update);
  }
  toggle('IsFavorite','FavoriteItems','Add to favorites','Remove from favorites');
  toggle('Played','PlayedItems','Mark as watched','Mark as unwatched');
  addExtras(main,item);
}
function discover() {
  const main = screen('Discover');
  const row = el(main,'div','','actions');
  button(row,'Movies',()=>browse('Movies',{IncludeItemTypes:'Movie'},null,true)).focus();
  button(row,'TV Shows',()=>browse('TV Shows',{IncludeItemTypes:'Series'},null,true));
  button(row,'Genres',()=>directory('Genres'));
  button(row,'Studios',()=>directory('Studios'));
  button(row,'Today & upcoming',openCalendar);
  button(row,'Music & photos',openMedia);
  el(main,'h2','Studios & streaming services');
  const grid = el(main,'div','','networks');
  const services = [
    [213,'Netflix','netflix'],[2739,'Disney+','disneyplus'],[1024,'Prime Video','amazonprime'],
    [2552,'Apple TV+','appletv'],[453,'Hulu','hulu'],[3186,'HBO Max','hbo'],
    [4330,'Paramount+','paramountplus'],[3353,'Peacock','peacock'],[4353,'Discovery+','discoveryplus']
  ];
  services.forEach(([id,name,icon])=>{
    const b = button(grid,'',()=>openNetwork(id,name));
    const img = el(b,'img');
    img.alt = name;
    img.src = 'networks/'+icon+'.png';
  });
}
async function directory(kind) {
  const main = screen(kind,true);
  button(main,'Back',back).focus();
  const list = el(main,'div','','actions');
  const more = button(main,'Load more',load);
  let offset = 0;
  async function load() {
    more.disabled = true;
    try {
      const page = await api.list('/'+kind,{UserId:api.uid,Recursive:true,IncludeItemTypes:'Movie,Series',
        SortBy:'SortName',Limit:60,StartIndex:offset});
      if (!main.current()) return;
      const buttons = page.Items.map(item=>button(list,item.Name,()=>browse(item.Name,
        kind==='Genres'?{GenreIds:item.Id}:{StudioIds:item.Id},null,true)));
      offset+=buttons.length;
      more.hidden = !buttons.length || offset>=page.TotalRecordCount;
      if (buttons.length) buttons[0].focus();
      else if (!offset) el(list,'p','No results');
    } finally { more.disabled=false; }
  }
  await load();
}
