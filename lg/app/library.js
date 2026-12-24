'use strict';

function signOut(){
  if(window.confirm(t('Sign out of SpeshTV?'))) return parentGate(async()=>{
    try { forgetActiveAccount(); await api.logout(); } finally { login(true); }
  });
}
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
  toggle('spesh.trailers','Spotlight trailers with sound');
  toggle('spesh.motion','Animations',enabled => document.body.classList.toggle('still',!enabled));
  toggle('spesh.badges','Show progress',enabled => document.body.classList.toggle('clean',!enabled));
  button(list,'Parental controls',openParental);
  button(list,'Profiles',()=>parentGate(()=>openProfiles(true)));
  button(list,'Sign out',signOut);
  button(list,'Privacy',()=>{
    const info=screen('Privacy',true);
    button(info,'Back',back).focus();
    el(info,'p',"This TV saves sign-in tokens, bookmarks and settings. Sign out to remove the current account. Use Forget to remove other saved accounts.");
    el(info,'p',"Your server receives sign-in details, searches and playback progress. Choose HTTPS to protect this information in transit.");
    el(info,'p',"Artwork and trailers can connect to TMDB, YouTube and apps.oriemplx.cc. These services receive your IP address. You can turn off Spotlight trailers in Settings.");
    el(info,'p','support@oriemplx.cc','metadata');
  });
  el(main,'p','SpeshTV '+api.version+' · support@oriemplx.cc','metadata');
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
function addActions(main,item,compact=false) {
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
    if (field==='IsFavorite') main.addEventListener('favoritechange',update);
    if (field==='Played') main.addEventListener('progresschange',update);
  }
  toggle('IsFavorite','FavoriteItems','Add to favorites','Remove from favorites');
  if (item.Type==='Season' || item.Type==='Series') {
    button(row,'Shuffle',async()=>{
      const episodes=await api.list('/Shows/'+(item.SeriesId || item.Id)+'/Episodes',{
        UserId:api.uid,SeasonId:item.Type==='Season'?item.Id:undefined,IsMissing:false,Fields:options.Fields
      });
      if (!main.current()) return;
      const choices=episodes.Items.filter(ep=>!ep.IsMissing && !ep.IsVirtualItem);
      if (!choices.length) return notice('No episodes available');
      return play(choices[Math.floor(Math.random()*choices.length)]);
    });
  }
  if (family.kids()) return;
  toggle('Played','PlayedItems','Mark as watched','Mark as unwatched');
  if (!compact && !family.restricted()) addExtras(main,item);
}
function discover() {
  const main = screen('Discover');
  const row = el(main,'div','','actions');
  if (family.restricted()) return;
  button(row,'Today & upcoming',openCalendar);
  el(main,'h2','Streaming services');
  const grid = el(main,'div','','networks');
  const services = [
    [213,'Netflix','netflix'],[2739,'Disney+','disneyplus'],[1024,'Prime Video','amazonprime'],
    [2552,'Apple TV+','appletv'],[453,'Hulu','hulu'],[3186,'HBO Max','hbo'],
    [4330,'Paramount+','paramountplus'],[3353,'Peacock','peacock'],[4353,'Discovery+','discoveryplus']
  ];
  services.forEach(([id,name,icon])=>{
    const b = button(grid,'',()=>openNetwork(id,name));
    const img = el(b,'img');
    b.setAttribute('aria-label',name);
    img.alt = name;
    img.src = 'networks/'+icon+'.png';
  });
  grid.firstChild.focus();
}
async function directory(kind,nested=true) {
  const main = screen(kind,nested);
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

function bindHold(control,open) {
  let hold, handled=false;
  function clear() { clearTimeout(hold); hold=null; }
  control.addEventListener('keydown',e=>{
    if (e.key==='*' || e.key==='ContextMenu') {
      e.preventDefault();
      if (!e.repeat) open();
      return;
    }
    if (e.keyCode!==13) return;
    e.preventDefault();
    if (e.repeat || hold) return;
    handled=false;
    hold=setTimeout(()=>{
      handled=true;
      if (control.isConnected && document.activeElement===control) open();
    },550);
  });
  control.addEventListener('keyup',e=>{
    if (e.keyCode!==13 || !hold) return;
    e.preventDefault();
    clear();
    if (!handled) control.click();
  });
  control.addEventListener('blur',clear);
  control.addEventListener('contextmenu',e=>{e.preventDefault();clear();open();});
}
