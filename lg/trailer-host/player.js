'use strict';
(function(){
  const spotlight=location.search==='?spotlight=1';
  const id=location.hash.slice(1);
  if(!/^[A-Za-z0-9_-]{11}$/.test(id) || window===parent)return;
  // The packaged webOS app has an opaque file origin. Only send player state.
  const report=state=>parent.postMessage('speshtv:'+state,'*');
  window.onYouTubeIframeAPIReady=()=>{
    new YT.Player('player',{
      width:'100%',height:'100%',videoId:id,
      playerVars:{controls:spotlight?0:1,playsinline:1,rel:0,origin:location.origin,fs:0},
      events:{
        onReady:event=>{
          const p=event.target;
          window.addEventListener('message',e=>{
            if(e.source!==parent)return;
            switch(e.data){
              case 'play':p.unMute();p.playVideo();break;
              case 'pause':p.pauseVideo();break;
              case 'forward':p.seekTo(p.getCurrentTime()+10,true);break;
              case 'rewind':p.seekTo(Math.max(0,p.getCurrentTime()-10),true);break;
            }
          });
          if(spotlight)p.unMute();
          report('ready');
          p.playVideo();
        },
        onAutoplayBlocked:()=>report('blocked'),
        onError:()=>report('error'),
        onStateChange:e=>{
          const state=['ended','playing','paused'][e.data];
          if(state)report(state);
          if(spotlight && state==='playing')report(e.target.isMuted()?'muted':'unmuted');
        }
      }
    });
  };
  const script=document.createElement('script');
  script.src='https://www.youtube.com/iframe_api';
  script.onerror=()=>report('error');
  document.head.appendChild(script);
})();
