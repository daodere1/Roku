'use strict';
let playSerial = 0;
let countdown;
let hideCount = 0;
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) return;
  hideCount++;
  cancelNext();
});
function cancelNext() {
  if (!countdown) return false;
  clearInterval(countdown.timer);
  countdown.panel.remove();
  const previous = countdown.focus;
  countdown = null;
  if (previous.isConnected) previous.focus();
  return true;
}
async function nextEpisode(item,current) {
  if (!current() || !item.Id || !item.SeriesId) return;
  const base='/Shows/'+encodeURIComponent(item.SeriesId);
  const params={UserId:api.uid,IsMissing:false,EnableUserData:true,Fields:options.Fields};
  const playable=x=>x && x.Id && x.Id!==item.Id && (!x.Type || x.Type==='Episode') &&
    (!x.SeriesId || x.SeriesId===item.SeriesId) && !x.IsMissing && !x.IsVirtualItem &&
    x.LocationType!=='Virtual' && x.PlayAccess!=='None';
  const number=item.ParentIndexNumber;
  const last=item.IndexNumberEnd || item.IndexNumber;
  const seasonId=item.SeasonId || item.ParentId;
  const later=x=>last==null || x.IndexNumber==null || x.IndexNumber>last;
  // A series-wide page normally includes the current episode and its successor.
  const page=await api.list(base+'/Episodes',Object.assign({},params,{StartItemId:item.Id,Limit:8})).catch(()=>null);
  if (!current()) return;
  const rows=page && page.Items || [];
  const at=rows.findIndex(x=>x.Id===item.Id);
  if (at>=0) {
    const next=rows.slice(at+1).find(x=>{
      if(!playable(x))return false;
      if(number!=null && x.ParentIndexNumber!=null && number!==x.ParentIndexNumber)
        return x.ParentIndexNumber>number;
      if(seasonId && x.SeasonId && seasonId!==x.SeasonId)return false;
      return later(x);
    });
    if(next)return next;
  }
  if (!seasonId && number==null) return;
  const result=await api.list(base+'/Seasons',params);
  if(!current())return;
  const seasons=(result.Items || []).filter(s=>s.Id && !s.IsMissing && !s.IsVirtualItem &&
    s.LocationType!=='Virtual' && (!s.SeriesId || s.SeriesId===item.SeriesId))
    .sort((a,b)=>a.IndexNumber-b.IndexNumber);
  const index=seasons.findIndex(s=>s.Id===seasonId);
  const start=index>=0?index:seasons.findIndex(s=>number!=null && s.IndexNumber>=number);
  if(start<0)return;
  for(let i=start;i<seasons.length && current();i++){
    const season=seasons[i];
    const same=season.Id===seasonId || (number!=null && season.IndexNumber===number);
    // A short page anchored at this episode already exhausted this season.
    if(same && at>=0 && rows.length<8)continue;
    if(!same && season.IndexNumber===0)continue;
    const data=await api.list(base+'/Episodes',Object.assign({},params,{SeasonId:season.Id}));
    if (!current()) return;
    const episodes=(data.Items || []).filter(x=>playable(x) &&
      (!x.SeasonId || x.SeasonId===season.Id) &&
      (x.ParentIndexNumber==null || season.IndexNumber==null || x.ParentIndexNumber===season.IndexNumber))
      .sort((a,b)=>a.IndexNumber-b.IndexNumber);
    const next=episodes.find(x=>!same || (last!=null && x.IndexNumber!=null && later(x)));
    if(next)return next;
  }
}
async function offerNext(item) {
  if (item.Type !== 'Episode' || !item.SeriesId || localStorage.getItem('spesh.autoplay')==='off') return;
  const serial = playSerial, view = generation, uid=api.uid;
  const hides = hideCount;
  const active = () => serial===playSerial && uid===api.uid && hides===hideCount && !document.hidden;
  const current = () => active() && view===generation;
  try {
    const next=await nextEpisode(item,current);
    if(!current() || !next || localStorage.getItem('spesh.autoplay')==='off')return;
    const panel = el(document.body,'div','','up-next');
    panel.setAttribute('role','dialog');
    let seconds = 10;
    el(panel,'strong',t('Up next')+' · '+next.Name);
    const start = button(panel,'',async () => {
      if (!cancelNext() || !current()) return;
      const full = await api.list(user()+'/Items/'+next.Id,{});
      if (!current() || !full || full.Id!==next.Id || full.Type!=='Episode' || full.SeriesId!==item.SeriesId || full.IsMissing || full.IsVirtualItem || full.LocationType==='Virtual' || full.PlayAccess==='None') return;
      // Replace the finished episode while retaining the season's Back target.
      if (root.querySelector('.hero .actions')) {
        await detail(full,true);
        const main=root.querySelector('main');
        if (playing || !active() || !main || main.dataset.item!==full.Id || !main.querySelector('.hero .actions')) return;
      }
      play(full);
    });
    start.textContent = t('Play ({0})',10);
    button(panel,'Cancel',cancelNext);
    countdown = {panel,focus:document.activeElement,timer:setInterval(()=>{
      if (!current()) return cancelNext();
      start.textContent = t('Play ({0})',--seconds);
      if (!seconds) start.click();
    },1000)};
    start.focus();
  } catch (e) { if (current()) notice(e.message); }
}
document.addEventListener('keydown',event=>{
  if (!countdown) return;
  if ([37,38,39,40,461,27].includes(event.keyCode)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if ([461,27].includes(event.keyCode)) cancelNext();
    else countdown.panel.querySelectorAll('button')[event.keyCode>=39?1:0].focus();
  }
},true);
