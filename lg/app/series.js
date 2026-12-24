'use strict';
const shows=(()=>{
  function playable(x){return x && x.Id && !x.IsMissing && !x.IsVirtualItem && x.LocationType!=='Virtual';}
  function partial(x){return x.UserData && !x.UserData.Played && x.UserData.PlaybackPositionTicks>0;}
  function currentEpisode(rows,hints){
    const resumed=rows.filter(partial).sort((a,b)=>
      (Date.parse(b.UserData.LastPlayedDate)||0)-(Date.parse(a.UserData.LastPlayedDate)||0));
    const saved=rows.find(x=>x.Id===(hints.resume && hints.resume.Id) && !(x.UserData && x.UserData.Played));
    if(saved || resumed.length)return saved || resumed[0];
    const next=rows.find(x=>x.Id===(hints.next && hints.next.Id) && !(x.UserData && x.UserData.Played));
    if(next)return next;
    let last=-1;
    rows.forEach((x,i)=>{if(x.UserData && x.UserData.Played)last=i;});
    return rows[last+1] || rows.find(x=>!x.UserData || !x.UserData.Played) || rows[rows.length-1];
  }
  async function hints(id){
    const params={UserId:api.uid,SeriesId:id,EnableUserData:true,Fields:'ParentId',Limit:1};
    const [next,resume]=await Promise.all([
      api.list('/Shows/NextUp',params).catch(()=>null),
      api.list(user()+'/Items/Resume',{ParentId:id,MediaTypes:'Video',IncludeItemTypes:'Episode',EnableUserData:true,Limit:12}).catch(()=>null)
    ]);
    const matches=x=>playable(x) && x.SeriesId===id;
    return {next:((next && next.Items)||[]).find(matches),resume:((resume && resume.Items)||[]).find(x=>matches(x)&&partial(x))};
  }
  function seasonFor(rows,state){
    for(const ep of [state.resume,state.next]){
      if(!ep) continue;
      const row=rows.find(x=>x.Id===ep.SeasonId || x.Id===ep.ParentId) ||
        rows.find(x=>ep.ParentIndexNumber!=null && x.IndexNumber===ep.ParentIndexNumber);
      if(row)return row;
    }
    const regular=rows.filter(x=>x.IndexNumber!==0);
    return regular.find(x=>!x.UserData || (!x.UserData.Played && x.UserData.UnplayedItemCount!==0)) || regular[regular.length-1] || rows[0];
  }
  function header(main,label,exit){
    main.parentNode.classList.add('show-shell');
    const bar=el(main,'header','','show-header');
    const prev=button(bar,'←',back);
    prev.setAttribute('aria-label',t('Back'));
    el(bar,'h1').textContent=label;
    const close=button(bar,'×',exit);
    close.setAttribute('aria-label',t('Close'));
    prev.focus();
    return prev;
  }
  function grid(main,rows,target,prev){
    if(!rows.length)return el(main,'p','No episodes available');
    const group=cards(main,rows);
    Array.from(group.children).forEach((b,i)=>{
      const x=rows[i];
      b.querySelector('span').textContent=(x.Type==='Episode' && x.IndexNumber!=null ? x.IndexNumber+' · ' : '')+x.Name;
      const streams=x.MediaStreams || [];
      const languages=new Set(streams.filter(s=>s.Type==='Audio' && s.Language && s.Language!=='und').map(s=>s.Language));
      if(languages.size>1 && streams.some(s=>s.Type==='Subtitle'))el(b,'small','Subbed + dubbed','show-badge');
    });
    group.addEventListener('keydown',e=>{
      const key=e.keyCode;
      if(key<37 || key>40)return;
      const index=Array.prototype.indexOf.call(group.children,e.target);
      if(index<0)return;
      e.preventDefault();
      if(key===38 && index<4)return prev.focus();
      if(key===37 && index%4===0 || key===39 && index%4===3)return;
      const target=group.children[index+[-1,-4,1,4][key-37]];
      if(target){target.focus();target.scrollIntoView({block:'nearest',inline:'nearest'});}
    });
    const focus=group.children[Math.max(0,rows.indexOf(target))];
    if(document.activeElement===prev){
      focus.focus();
      focus.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  function episodes(series,season){
    return api.list('/Shows/'+encodeURIComponent(series)+'/Episodes',{SeasonId:season.Id,UserId:api.uid,EnableUserData:true,IsMissing:false,Fields:'Overview,Genres,MediaStreams'})
      .then(data=>data.Items.filter(playable).map(x=>Object.assign({Type:'Episode',SeriesId:series,SeasonId:season.Id},x)));
  }
  async function season(main,item){
    const id=item.SeriesId;
    const prev=header(main,[item.SeriesName,item.Name].filter(Boolean).join(' · '),()=>{
      back();
      if(root.querySelector('.season-picker'))back();
    });
    el(main,'h2','Episodes');
    const loading=el(main,'p','Loading…');
    try{
      const [rows,state]=await Promise.all([episodes(id,item),hints(id)]);
      if(main.current())grid(main,rows,currentEpisode(rows,state),prev);
    }finally{loading.remove();}
  }
  function picker(show,rows,state){
    const main=screen('',true);
    main.classList.add('season-picker');
    const prev=header(main,show.Name,back);
    el(main,'h2','Seasons');
    grid(main,rows,seasonFor(rows,state),prev);
  }
  async function series(main,item){
    const close=button(main,'Back',back);
    close.focus();
    const loading=el(main,'p','Loading…');
    let results;
    try{
      results=await Promise.all([
        api.list(user()+'/Items/'+item.Id,{}).catch(()=>item),
        api.list('/Shows/'+item.Id+'/Seasons',{UserId:api.uid,EnableUserData:true,IsMissing:false,Fields:options.Fields}),
        hints(item.Id)
      ]);
    }finally{loading.remove();}
    if(!main.current())return;
    const [full,data,state]=results;
    const show=Object.assign({},item,full && full.Id===item.Id?full:{});
    const rows=data.Items.filter(playable).map(x=>Object.assign({},x,{SeriesId:item.Id,SeriesName:show.Name,Type:'Season'}));
    if(family.restricted()){
      main.parentNode.classList.add('show-shell');
      el(main,'h1',show.Name);
      return grid(main,rows,seasonFor(rows,state),close);
    }
    const box=hero(main,show);
    box.appendChild(close);
    const controls=el(box,'div','','actions');
    const playCurrent=async restart=>{
      const fresh=await hints(item.Id);
      const target=seasonFor(rows,fresh);
      if(!target || !main.current())return;
      const list=await episodes(item.Id,target);
      const ep=currentEpisode(list,fresh);
      if(!main.current())return;
      if(!ep)return notice('No episodes available');
      const video=await api.list(user()+'/Items/'+ep.Id,{});
      if(main.current())return play(video,restart);
    };
    const resume=button(controls,state.resume?'Resume':'Play',()=>playCurrent(false));
    button(controls,'Start over',()=>playCurrent(true));
    if(!rows.length){resume.disabled=true;controls.lastChild.disabled=true;}
    addActions(main,show,true);
    styleTitle(main,box,show,{rows,open:()=>picker(show,rows,state)});
    if(rows.length)main.querySelector('.title-cards button').focus();
    else close.focus();
  }
  return {series,season};
})();
