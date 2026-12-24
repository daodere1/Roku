'use strict';
function youtubeId(url){
  const u=new URL(url);
  const parts=u.pathname.split('/');
  let key='';
  if(u.hostname==='youtu.be') key=parts[1];
  else if(/^(www\.|m\.|music\.)?youtube(-nocookie)?\.com$/.test(u.hostname))
    key=['embed','shorts','live','v'].includes(parts[1])?parts[2]:u.searchParams.get('v');
  return /^[a-zA-Z0-9_-]{11}$/.test(key || '')?key:'';
}

function youtubeFrame(frame,id,spotlight=false){
  frame.title='YouTube';
  frame.tabIndex=-1;
  frame.allow='autoplay; encrypted-media';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
  frame.src='https://apps.oriemplx.cc/trailer/'+(spotlight?'?spotlight=1':'')+'#'+id;
}
(function(){
  const host='https://apps.oriemplx.cc';
  let active=false;
  window.playRemoteTrailer=function(url,id){
    if(active || playing || family.restricted())return;
    active=true;
    const previous=document.activeElement;
    const view=el(document.body,'section','','remote-trailer');
    view.setAttribute('role','dialog');
    view.setAttribute('aria-label',t('Play Trailer'));
    const media=el(view,id?'iframe':'video');
    media.tabIndex=-1;
    const bar=el(view,'div');
    const exit=button(bar,'Back',close);
    const toggle=button(bar,'Play',()=>send(paused?'play':'pause'));
    const status=el(bar,'span','Loading…');
    let paused=true,closed=false;
    const timeout=setTimeout(fail,20000);
    function close(){
      if(closed)return;
      closed=true;
      clearTimeout(timeout);
      window.removeEventListener('message',message);
      window.removeEventListener('keydown',key,true);
      document.removeEventListener('visibilitychange',visibility);
      if(!id){media.pause();media.removeAttribute('src');media.load();}
      view.remove();
      active=false;
      if(previous && previous.isConnected)previous.focus();
    }
    function fail(){
      if(closed)return;
      close();
      notice('Unable to play this video');
    }
    function state(value){
      if(closed)return;
      if(value==='ended')return close();
      if(value==='error')return fail();
      if(!['playing','paused','blocked'].includes(value))return;
      clearTimeout(timeout);
      paused=value!=='playing';
      toggle.textContent=t(paused?'Play':'Pause');
      status.textContent=value==='blocked'?t('Play Trailer'):'';
    }
    function message(e){
      if(e.origin!==host || e.source!==media.contentWindow || typeof e.data!=='string' || !e.data.startsWith('speshtv:'))return;
      state(e.data.slice(8));
    }
    function send(action){
      if(closed)return;
      if(id)return media.contentWindow.postMessage(action,host);
      if(action==='play')media.play().catch(fail);
      else if(action==='pause')media.pause();
      else if(media.readyState)media.currentTime=Math.max(0,media.currentTime+(action==='forward'?30:-10));
    }
    function visibility(){if(document.hidden)send('pause');}
    function key(e){
      const k=e.keyCode;
      e.preventDefault();
      e.stopImmediatePropagation();
      if([461,27,413].includes(k) || (k===13 && document.activeElement===exit))close();
      else if(k===38)exit.focus();
      else if(k===40)toggle.focus();
      else if(k===37 || k===412)send('rewind');
      else if(k===39 || k===417)send('forward');
      else if(!e.repeat && [13,415,19,10252,32].includes(k))
        send(k===415?'play':k===19?'pause':paused?'play':'pause');
    }
    window.addEventListener('keydown',key,true);
    document.addEventListener('visibilitychange',visibility);
    toggle.focus();
    if(id){
      window.addEventListener('message',message);
      youtubeFrame(media,id);
    }else{
      media.onplaying=()=>state('playing');
      media.onpause=()=>state('paused');
      media.onended=close;
      media.onerror=fail;
      media.src=url;
      send('play');
    }
  };
})();
