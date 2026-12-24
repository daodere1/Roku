'use strict';
let playSerial = 0;
let countdown;
function cancelNext() {
  if (!countdown) return false;
  clearInterval(countdown.timer);
  countdown.panel.remove();
  const previous = countdown.focus;
  countdown = null;
  if (previous.isConnected) previous.focus();
  return true;
}
async function offerNext(item) {
  if (item.Type !== 'Episode' || !item.SeriesId || localStorage.getItem('spesh.autoplay')==='off') return;
  const serial = playSerial, view = generation;
  const current = () => serial===playSerial && view===generation && !document.hidden;
  try {
    const result = await api.list('/Shows/'+item.SeriesId+'/Episodes',{
      UserId:api.uid,StartItemId:item.Id,Limit:2,Fields:options.Fields,IsMissing:false
    });
    if (!current() || result.Items.length<2 || result.Items[0].Id!==item.Id) return;
    const next = result.Items[1];
    if (!next.Id || next.Id===item.Id || next.IsMissing || next.IsVirtualItem) return;
    const panel = el(document.body,'div','','up-next');
    panel.setAttribute('role','dialog');
    let seconds = 10;
    el(panel,'strong',t('Up next')+' · '+next.Name);
    const start = button(panel,'',async () => {
      if (!cancelNext() || !current()) return;
      const full = await api.list(user()+'/Items/'+next.Id,{});
      if (!current()) return;
      // Replace the finished episode while retaining the season's Back target.
      if (root.querySelector('.hero .actions')) {
        await detail(full,true);
        if (playing || document.hidden || !root.querySelector('.hero .actions')) return;
      }
      play(full);
    });
    start.textContent = t('Play')+' (10)';
    button(panel,'Cancel',cancelNext);
    countdown = {panel,focus:document.activeElement,timer:setInterval(()=>{
      if (!current()) return cancelNext();
      start.textContent = t('Play')+' ('+(--seconds)+')';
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
