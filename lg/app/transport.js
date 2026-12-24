'use strict';
function clockLabel(seconds) {
  const n=Math.max(0,Math.floor(seconds || 0));
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map((v,i)=>i?String(v).padStart(2,'0'):v).join(':');
}
function fileLines(item) {
  const source=(item.MediaSources || [])[0] || {};
  return [item.Name,[source.Container || item.Container,source.Size && (source.Size/1073741824).toFixed(2)+' GB',
    source.Bitrate && (source.Bitrate/1000000).toFixed(1)+' Mbps'].filter(Boolean).join(' · ')]
    .concat((source.MediaStreams || item.MediaStreams || []).map(s=>[s.Type,s.DisplayTitle || s.Codec,s.Language,s.VideoRangeType,s.Width && s.Width+' × '+s.Height].filter(Boolean).join(' · '))).filter(Boolean);
}
function showFile(item) {
  const main=screen('File Details',true);
  button(main,'Back',back).focus();
  fileLines(item).forEach(line=>el(main,'p',line,'file-line'));
}
async function showChapters(item) {
  const main=screen('Chapters and Extras',true);
  button(main,'Back',back).focus();
  const grid=el(main,'div','','chapter-grid');
  (item.Chapters || []).forEach((chapter,i)=>{
    const pos=chapter.StartPositionTicks || 0;
    button(grid,clockLabel(pos/1e7)+'   '+(chapter.Name || '#'+(i+1)),()=>play(item,false,false,pos));
  });
  if (!family.restricted()) await Promise.all(['LocalTrailers','SpecialFeatures'].map(async kind=>{
    try {
      const data=await api.list('/Items/'+encodeURIComponent(item.Id)+'/'+kind,{UserId:api.uid});
      if(main.current()) (data.Items || data).forEach(x=>button(grid,x.Name,()=>kind==='LocalTrailers'?playLocalTrailer(x):play(x)));
    } catch (_) { if(main.current()) notice('Unable to load extras'); }
  }));
  if(main.current() && !grid.children.length) el(main,'p','No results.');
}
const transport=(()=>{
  let ui;
  const paths={
    play:'M7 4L20 12L7 20Z', pause:'M8 5V19M16 5V19',
    next:'M5 5L16 12L5 19ZM19 5V19', previous:'M19 5L8 12L19 19ZM5 5V19',
    heart:'M12 21L3 12C-2 4 8 1 12 7C16 1 26 4 21 12Z',
    bookmark:'M6 3H18V21L12 17L6 21Z',sub:'M2 5H22V19H2ZM5 12H9M12 12H19M5 15H14M17 15H19',
    audio:'M10 17V5L19 3V8L10 10M10 17A3 3 0 1 1 4 17A3 3 0 1 1 10 17',
    sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',
    fit:'M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15',
    info:'M12 11V17M12 7V8M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
    back:'M20 12H4M11 5L4 12L11 19',list:'M4 6H20M4 12H20M4 18H20'
  };
  function icon(b,key){
    b.textContent='';
    if(!paths[key]) {b.textContent=key;return;}
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[key]);
    if(['play','next','previous'].includes(key)) path.setAttribute('fill','currentColor');
    svg.appendChild(path);b.appendChild(svg);
  }
  // Stream negotiation can finish after the visibilitychange pause.
  function pauseIfHidden(){if(document.hidden) player.pause();}
  function close(){
    player.removeEventListener('playing',pauseIfHidden);
    if(ui) ui.dispose();
    ui=null;
  }
  function open(item){
    close();
    player.addEventListener('playing',pauseIfHidden);
    if(player.classList.contains('preview') || item.IsLive || item.Type==='TvChannel') {player.controls=true;return;}
    player.controls=false;
    if(item.Type==='Trailer' || item.ExtraType==='Trailer') return;
    const host=el(document.body,'div','','cinema');
    const header=el(host,'div','','cinema-header');
    const middle=el(host,'div','','transport');
    const footer=el(host,'div','','cinema-footer');
    const times=el(footer,'div','','times');
    const elapsed=el(times,'span'),end=el(times,'span'),duration=el(times,'span');
    const timeline=el(footer,'input');timeline.type='range';timeline.min=0;timeline.step=1;
    timeline.setAttribute('aria-label',t('Seek'));
    const tools=el(footer,'div','','tools');
    const caption=el(footer,'div','','tool-label');
    const synopsis=el(host,'div','','pause-info');
    el(synopsis,'strong').textContent=item.Name;
    el(synopsis,'p').textContent=item.Overview || '';
    const sheet=el(host,'div','','play-menu');
    sheet.hidden=true;
    const listeners=[];
    let hideTimer,returnTo,busy=false;
    function listen(target,event,fn){target.addEventListener(event,fn);listeners.push(()=>target.removeEventListener(event,fn));}
    function action(parent,label,key,fn){
      const b=button(parent,'',fn);icon(b,key);
      b.setAttribute('aria-label',t(label));
      b.onfocus=()=>{caption.textContent=parent===tools?b.getAttribute('aria-label'):'';};
      return b;
    }
    function lengthSeconds(){
      return Number.isFinite(player.duration) && player.duration>0 ? player.duration : item.RunTimeTicks/1e7;
    }
    function seek(n){
      const length=lengthSeconds();
      if(length && player.readyState>0) player.currentTime=Math.max(0,Math.min(n,length));
    }
    function skip(delta){
      seek(player.currentTime+delta);
      show();
      update();
    }
    function toggle(){if(player.readyState<1)return; if(player.paused) return player.play().catch(e=>notice(e.message));player.pause();}
    function chapter(dir){
      const points=(item.Chapters || []).map(c=>c.StartPositionTicks/1e7);
      const n=dir>0?points.find(x=>x>player.currentTime+1):points.reverse().find(x=>x<player.currentTime-3);
      if(n!=null) seek(n);else if(dir<0) seek(0);else notice('No next chapter');
    }
    action(header,'Back','back',()=>stop());
    const logo=api.logo(item);
    const name=el(header,'strong');name.textContent=item.SeriesName || item.Name;
    if(logo){const img=el(header,'img');img.hidden=true;img.onload=()=>{img.hidden=false;name.hidden=true;};img.src=logo;}
    const chapters=item.Chapters || [];
    if(chapters.length) action(middle,'Previous chapter','previous',()=>chapter(-1));
    action(middle,'Rewind 10 seconds','−10',()=>skip(-10));
    const center=action(middle,'Pause','pause',toggle);
    action(middle,'Forward 30 seconds','+30',()=>skip(30));
    if(chapters.length) action(middle,'Next chapter','next',()=>chapter(1));
    function hide(){
      if(!host.isConnected || !sheet.hidden) return;
      host.classList.add('quiet');host.classList.toggle('paused',player.paused);
      player.focus();
    }
    function show(){
      clearTimeout(hideTimer);
      host.classList.remove('quiet','paused');
      if(!host.contains(document.activeElement)) center.focus();
      clearTimeout(hideTimer);
      if(sheet.hidden) hideTimer=setTimeout(hide,player.paused?2000:4000);
    }
    function state(){
      icon(center,player.paused?'play':'pause');
      center.setAttribute('aria-label',t(player.paused?'Play':'Pause'));
      show();
    }
    function dismiss(){
      sheet.hidden=true;sheet.textContent='';
      (returnTo || center).focus();show();
    }
    function menu(label,entries){
      returnTo=document.activeElement;clearTimeout(hideTimer);
      sheet.textContent='';sheet.hidden=false;el(sheet,'h2',label);
      entries.forEach(([text,fn])=>button(sheet,text,()=>{dismiss();return fn();}));
      button(sheet,'Back',dismiss);sheet.querySelector('button').focus();
    }
    function tracks(type){
      const src=(item.MediaSources || [])[0] || {};
      const streams=(src.MediaStreams || item.MediaStreams || []).filter(x=>x.Type===type);
      if(!streams.length) return;
      if(type==='Subtitle') streams.unshift({Index:-1,DisplayTitle:t('Off')});
      const field=type+'StreamIndex';
      const label=type==='Subtitle'?'Subtitles':'Audio';
      action(tools,label,type==='Subtitle'?'sub':'audio',()=>menu(label,streams.map(s=>[
        (s.Index===item[field]?'✓ ':'')+(s.DisplayTitle || s.Language || s.Codec || type)+' #'+s.Index,
        async()=>{
          if(s.Index===item[field] || busy) return;
          busy=true;
          const paused=player.paused;
          const pos=Math.round(player.currentTime*1e7);
          item[field]=s.Index;
          stop();
          await play(item,false,false,pos);
          if(paused && playingItem===item) player.pause();
        }
      ])));
    }
    if(!family.kids()){
      const favorite=action(tools,'Favorite','heart',async()=>{
        if(busy)return;
        busy=true;
        try{
          const data=item.UserData || (item.UserData={});
          const path=user()+'/FavoriteItems/'+encodeURIComponent(item.Id);
          if(data.IsFavorite) await api.remove(path); else await api.post(path);
          data.IsFavorite=!data.IsFavorite;
          favorite.setAttribute('aria-pressed',String(data.IsFavorite));
          refreshCards(item);
          const main=beforePlay.closest('main');
          if(main && main.dataset.item===item.Id) main.dispatchEvent(new Event('favoritechange'));
        } finally {busy=false;}
      });
      favorite.setAttribute('aria-pressed',String(!!(item.UserData && item.UserData.IsFavorite)));
    }
    const speed=action(tools,'Playback speed','1×',()=>menu('Playback speed',[0.5,0.75,1,1.25,1.5,2].map(rate=>[rate+'×',()=>{player.playbackRate=rate;speed.textContent=rate+'×';}])));
    const mark='spesh.mark.'+api.uid+'.'+item.Id;
    action(tools,'Bookmark','bookmark',()=>{
      const rows=[['Save position',()=>localStorage.setItem(mark,String(player.currentTime))]];
      const saved=localStorage.getItem(mark);
      if(saved!=null) rows.push([clockLabel(+saved),()=>seek(+saved)],['Remove bookmark',()=>localStorage.removeItem(mark)]);
      menu('Bookmark',rows);
    });
    tracks('Subtitle');tracks('Audio');
    if(chapters.length) action(tools,'Chapters','list',()=>menu('Chapters',chapters.map((c,i)=>[clockLabel(c.StartPositionTicks/1e7)+'  '+(c.Name || '#'+(i+1)),()=>seek(c.StartPositionTicks/1e7)])));
    const mute=action(tools,'Mute','sound',()=>{player.muted=!player.muted;mute.setAttribute('aria-pressed',String(player.muted));mute.setAttribute('aria-label',t(player.muted?'Unmute':'Mute'));caption.textContent=mute.getAttribute('aria-label');});
    action(tools,'Aspect ratio','fit',()=>menu('Aspect ratio',[['Fit','contain'],['Zoom','cover'],['Stretch','fill']].map(([label,mode])=>[label,()=>{player.style.objectFit=mode;}])));
    if(!family.restricted() && item.People && item.People.length) {
      action(tools,'Cast','Cast',()=>{
        menu('Cast',[]);
        item.People.slice().reverse().forEach(p=>{
          if(!p || !p.Name)return;
          const row=document.createElement('p');
          row.textContent=[p.Name,p.Role || p.Type].filter(Boolean).join(' · ');
          sheet.insertBefore(row,sheet.children[1]);
        });
        sheet.scrollTop=0;
      });
    }
    action(tools,'Information','info',()=>{
      menu('Information',[]);
      fileLines(item).reverse().forEach(line=>{const p=document.createElement('p');p.textContent=line;sheet.insertBefore(p,sheet.children[1]);});
      sheet.scrollTop=0;
    });
    let displaySecond,displayMinute,displayLength,displayRate;
    function update(){
      const total=lengthSeconds(),now=player.currentTime || 0;
      if(!Number.isFinite(total) || !total) return;
      const second=Math.floor(now),minute=Math.floor(Date.now()/60000);
      if(displaySecond===second && displayMinute===minute && displayLength===total && displayRate===player.playbackRate)return;
      displaySecond=second;displayMinute=minute;displayLength=total;displayRate=player.playbackRate;
      timeline.max=total;timeline.value=now;
      timeline.style.background='linear-gradient(to right,#ffcf70 '+100*now/total+'%,#777 '+100*now/total+'%)';
      elapsed.textContent=clockLabel(now);duration.textContent=clockLabel(total);
      end.textContent=t('Ends at')+' '+new Date(Date.now()+(total-now)*1000/(player.playbackRate || 1)).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    }
    timeline.oninput=()=>{seek(+timeline.value);show();};
    listen(player,'timeupdate',update);
    listen(player,'ratechange',update);
    listen(player,'durationchange',update);
    listen(player,'seeked',update);
    listen(player,'loadedmetadata',update);
    update();
    listen(player,'pause',state);listen(player,'playing',state);
    listen(host,'mousemove',show);listen(host,'click',e=>{if(e.target===host || e.target.closest('.pause-info'))show();});
    listen(host,'focusin',()=>{if(sheet.hidden && !host.classList.contains('quiet')) show();});
    function key(k){
      if(k===461 || k===27){if(!sheet.hidden)dismiss();else stop();return;}
      if(k===413)return stop();
      if([415,19,10252].includes(k)){if(k===19)player.pause();else if(k===415)player.play().catch(e=>notice(e.message));else toggle();return;}
      const active=document.activeElement;
      const quiet=host.classList.contains('quiet');
      // Only the tools row uses horizontal arrows for navigation.
      if(k===412 || k===417 || ((k===37 || k===39) && sheet.hidden && (quiet || !tools.contains(active)))){
        skip(k===37 || k===412 ? -10 : 30);
        return;
      }
      if(quiet){
        if(k===13)return toggle();
        show();return;
      }
      if(k===13){if(active===timeline)toggle();else if(host.contains(active))active.click();return;}
      if(!sheet.hidden){
        const buttons=Array.from(sheet.querySelectorAll('button'));
        if(buttons.length===1){sheet.scrollTop+=k===40?140:-140;return;}
        const target=buttons[buttons.indexOf(active)+(k===40?1:-1)];if(target)target.focus();return;
      }
      show();
      const rows=[header,middle,timeline,tools];
      const i=rows.findIndex(r=>r.contains(active));
      if(k===37 || k===39){
        const b=k===37?active.previousElementSibling:active.nextElementSibling;
        if(b && b.tagName==='BUTTON')b.focus();
      }else{
        const row=rows[i+(k===38?-1:1)];
        if(row)(row===middle?center:row===timeline?timeline:row.querySelector('button')).focus();
      }
    }
    ui={key,dispose(){
      clearTimeout(hideTimer);listeners.forEach(fn=>fn());host.remove();
      player.style.objectFit='';player.playbackRate=1;player.muted=false;
    }};
    state();
  }
  return {open,close,handle(k){
    if(!ui || ![13,19,27,37,38,39,40,412,413,415,417,461,10252].includes(k))return false;
    ui.key(k);return true;
  }};
})();
