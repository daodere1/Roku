'use strict';
(function () {
  const translate = window.t || (value => value);
  const tabs = [translate('Guide'), translate('Favorite channels'), translate('Recordings'), translate('Scheduled'),translate('Series Recordings')];
  const limit = 12, span = 7200000;
  const time = value => new Date(value).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
  const stamp = value => new Date(value).toLocaleDateString([], {weekday:'short', month:'short', day:'numeric'}) + ' ' + time(value);
  const live = '/LiveTv/';
  const number = c => String(c.ChannelNumber || c.Number || '');
  const tags = c => Array.isArray(c.Tags) ? c.Tags : [];
  const text = c => [c.Name,...tags(c)].join(' ').toLowerCase();
  const labeled = (c,key) => text(c).split(/[^a-z0-9]+/).includes(key.toLowerCase());
  let listingsTimer;
  const airing=(p,now)=>p && Date.parse(p.StartDate)<=now && now<Date.parse(p.EndDate);
  function showProgram(card,p){
    card.querySelector('.air-title').textContent=p ? p.Name : translate('No listings');
    card.querySelector('.air-time').textContent=p ? time(p.StartDate)+' – '+time(p.EndDate) : '';
  }
  function loadListings(cards){
    clearTimeout(listingsTimer);
    const missing=cards.filter(({c,card})=>{
      const p=airing(c.CurrentProgram,Date.now()) ? c.CurrentProgram : null;
      if(p)showProgram(card,p);
      return !p;
    });
    if(!missing.length)return;
    listingsTimer=setTimeout(async()=>{
      const now=new Date().toISOString();
      try{
        const data=await api.list(live+'Programs',{UserId:api.uid,ChannelIds:missing.map(x=>x.c.Id).join(','),
          MinEndDate:now,MaxStartDate:now});
        for(const {c,card} of missing){
          const p=(data.Items || []).find(p=>p.ChannelId===c.Id && airing(p,Date.now()));
          if(p)c.CurrentProgram=p;
          if(card.isConnected)showProgram(card,p);
        }
      }catch(_){for(const {card} of missing)if(card.isConnected)showProgram(card,null);}
    },150);
  }
  let lastSurf=0;
  let tuning, strip, cursor, timeout;
  function hideStrip(){
    if(!strip)return;
    clearTimeout(timeout);
    clearTimeout(listingsTimer);
    strip.remove();
    strip=null;
    player.controls=true;
    player.focus();
  }
  function choose(next){
    const {channel,lineup}=tuning;
    hideStrip();
    if(next===channel)return;
    stop();
    notice(number(next)+' '+next.Name);
    tune(next,lineup);
  }
  function renderStrip(){
    const {channel,lineup}=tuning;
    const count=Math.min(5,lineup.length);
    const start=cursor-Math.floor(count/2);
    const cards=[];
    strip.textContent='';
    for(let i=0;i<count;i++){
      const index=(start+i+lineup.length)%lineup.length;
      const c=lineup[index];
      const card=el(strip,'button');
      card.onclick=()=>choose(c);
      card.setAttribute('aria-current',String(c===channel));
      el(card,'span',(c===channel?'▶  ':'')+number(c));
      if(c.ImageTags && c.ImageTags.Primary)el(card,'img').src=api.artwork(c,180);
      el(card,'strong',c.Name);
      el(card,'div',translate('Loading…'),'air-title');
      el(card,'small','','air-time');
      cards.push({c,card});
      if(index===cursor)card.focus();
    }
    loadListings(cards);
    clearTimeout(timeout);
    timeout=setTimeout(hideStrip,10000);
  }
  window.channelStrip={close:hideStrip,handle(k,repeat){
    if(!tuning || tuning.serial!==playSerial || player.classList.contains('preview'))return false;
    const {channel,lineup}=tuning;
    if(!strip){
      if(k!==38 || !lineup.length)return false;
      cursor=lineup.indexOf(channel);
      player.controls=false;
      strip=el(document.body,'section','','channel-strip');
      strip.setAttribute('aria-label',translate('Live TV'));
      strip.addEventListener('wheel',event=>{
        if(!event.deltaY && !event.deltaX)return;
        event.preventDefault();
        window.channelStrip.handle((event.deltaY || event.deltaX)>0 ? 39 : 37,false);
      },{passive:false});
    }else if(k===37 || k===39){
      cursor=(cursor+lineup.length+(k===37?-1:1))%lineup.length;
    }else if(k===13 || k===40 || k===461 || k===27){
      if(!repeat){
        if(k===13)choose(lineup[cursor]);
        else hideStrip();
      }
      return true;
    }else if(k!==38)return false;
    renderStrip();
    return true;
  }};
  function tune(channel,lineup,small=false) {
    const result = play(channel,false,small);
    if (typeof playSerial !== 'undefined') tuning = {serial:playSerial,channel,lineup};
    return result;
  }
  if (typeof document !== 'undefined') document.addEventListener('keydown',e => {
    if (!tuning || !playing || tuning.serial !== playSerial) return;
    const step = [427,33].includes(e.keyCode) || ['ChannelUp','PageUp'].includes(e.key) ? 1 :
      [428,34].includes(e.keyCode) || ['ChannelDown','PageDown'].includes(e.key) ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    // Limit repeated stream starts while the remote rocker is held.
    const now=Date.now();
    if (tuning.lineup.length<2 || (e.repeat && now-lastSurf<850)) return;
    lastSurf=now;
    const {channel,lineup} = tuning;
    const next = lineup[(lineup.indexOf(channel)+step+lineup.length)%lineup.length];
    choose(next);
  },true);

  window.openGuide = function (entry=0, nested=false) {
    if (entry==='hub') {
      const hub=el(screen(translate('Live TV')),'section','','live-hub');
      const icons=['M3 5h18v14H3z M3 12h18 M10 5v14','M12 3a9 9 0 1 0 .01 0 M12 9a3 3 0 1 0 .01 0',
        'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4 M7 15h4','M3 8h18v13H3z M5 5h14 M8 2h8 M10 12l4 2.5-4 2.5z'];
      [0,2,3,4].forEach((i,j)=>{
        const tile=button(hub,i===3?translate('Schedule'):tabs[i],()=>window.openGuide(i,true));
        tile.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[j]+'"/></svg>');
        if (!j) tile.focus();
      });
      return;
    }
    const main = screen(nested?'':translate('Live TV'),nested);
    const panel = el(main,'section','','tvGuide');
    const toolbar = el(panel,'div','','tvGuideBar');
    let mode = entry, page = 0, offset = 0, revision = 0;
    let catalog, lineup = [], query = '', digits = '', lastDigit = 0;
    const controls = tabs.map((name,i) => button(toolbar,name,() => {
      mode = i;
      page = offset = 0;
      return load();
    }));
    const filters = el(panel,'div','','tvGuideBar tvGuideFilters');
    const search = el(filters,'input');
    search.placeholder = translate('Channel, number or tag');
    search.setAttribute('aria-label',search.placeholder);
    function apply() {
      query = (search.value || '').trim().toLowerCase();
      page = 0;
      return load();
    }
    button(filters,translate('Search'),apply);
    search.onkeydown = e => {
      if (e.keyCode===13) { e.preventDefault(); apply(); }
    };
    function selector(label) {
      const field = el(filters,'select');
      field.setAttribute('aria-label',label);
      field.onchange = () => { controls[mode].focus(); return apply(); };
      field.onkeydown = e => {
        if (e.keyCode===37 || e.keyCode===39) {
          e.preventDefault();
          const fields = Array.from(filters.children).filter(n => !n.hidden);
          fields[fields.indexOf(field)+(e.keyCode===37?-1:1)].focus();
        }
      };
      field.populate = values => {
        const old = field.value;
        field.textContent = '';
        el(field,'option',label).value = '';
        values.forEach(v => { el(field,'option',v).value = v; });
        field.value = values.includes(old) ? old : '';
        field.hidden = !values.length;
      };
      field.populate([]);
      return field;
    }
    const country = selector(translate('Country')), sports = selector(translate('Sports package')), tag = selector(translate('Tags'));
    button(filters,translate('Clear'),() => {
      search.value = country.value = sports.value = tag.value = '';
      return apply();
    });
    const preview = el(panel,'div','','tvGuidePreview');
    const body = el(panel,'div');
    let anchor, rows, start;
    function focusRow(index,column) {
      const row=rows.children[index];
      if (!row) return;
      const cells=Array.from(row.querySelectorAll('.tvProgram'));
      const selected=cells.find(b=>b.from<=anchor && anchor<b.until);
      const target=column<3 ? row.children[column] : selected || cells.find(b=>b.from>=anchor) || row.children[1];
      target.focus();
      target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function navigate(e,k) {
      if (!rows || !rows.contains(e.target)) return false;
      const row=e.target.closest('.tvGuideRow');
      if (!row) return false;
      const index=Array.prototype.indexOf.call(rows.children,row);
      const buttons=Array.from(row.querySelectorAll('button'));
      const col=buttons.indexOf(e.target);
      const next=(page+1)*limit<lineup.length;
      function jump(newPage,newOffset,index,column,at) {
        page=newPage;
        offset=newOffset;
        controls[mode].focus();
        load({index,column,at});
      }
      if (k===461 || k===27) {
        if (!page && !offset && !index && (!e.target.from || e.target.from<=Date.now())) return false;
        e.stopPropagation();
        jump(0,0,0,3,Date.now());
      } else if (k===37 || k===39) {
        const dir=k===37?-1:1;
        if (dir<0 && offset && (col===3 || col===0)) jump(page,offset-1,index,3,start-1);
        else if (buttons[col+dir]) {
          const target=buttons[col+dir];
          anchor=target.from || start;
          target.focus();
        } else if (dir>0) jump(page,offset+1,index,3,start+span);
        else return false;
      } else if ([38,40,33,34,427,428].includes(k)) {
        const dir=[38,33,427].includes(k)?-1:1;
        if ((k===38 || k===40) && rows.children[index+dir]) focusRow(index+dir,col);
        else if (dir>0?next:page) jump(page+dir,offset,dir>0?0:limit-1,col,anchor);
        else if (dir<0) return false;
      } else return false;
      e.preventDefault();
      return true;
    }
    panel.onkeydown = e => {
      if (mode>1 || e.target===search || e.target.tagName==='SELECT') return;
      if (typeof playing!=='undefined' && playing) return;
      const k = e.keyCode;
      if (e.target.closest && navigate(e,k)) return;
      const n = k>=96 && k<=105 ? k-96 : k-48;
      if (n<0 || n>9) return;
      e.preventDefault();
      digits = (Date.now()-lastDigit<1800 ? digits : '')+n;
      lastDigit = Date.now();
      controls[mode].focus();
      search.value = digits;
      return apply();
    };
    function show(c,p) {
      preview.textContent = '';
      const art = p && p.ImageTags && p.ImageTags.Primary ? p : c;
      if (api.artwork && art.ImageTags && art.ImageTags.Primary)
        el(preview,'img').src = api.artwork(art,240);
      const info = el(preview,'div');
      el(info,'strong',[number(c),c.Name,p && time(p.StartDate),p && p.Name].filter(Boolean).join(' · '));
      el(info,'div',[p && p.Overview,tags(c).join(' · ')].filter(Boolean).join(' — '));
    }

    async function channels(current) {
      if (!catalog) {
        const list = [], seen = new Set();
        while (current()) {
          const result = await api.list(live+'Channels',{UserId:api.uid,Fields:'Tags',EnableUserData:true,
            StartIndex:list.length,Limit:500});
          if (!current()) return [];
          const count = list.length;
          (result.Items || []).forEach(c => {
            if (!seen.has(c.Id)) { seen.add(c.Id); list.push(c); }
          });
          if (count===list.length || !(list.length<result.TotalRecordCount)) break;
        }
        catalog = list;
        const available = keys => keys.filter(key => list.some(c => labeled(c,key)));
        country.populate(available(['US','PR','DR','CH']));
        sports.populate(available(['NBA','NFL','MLB','NHL','NCAAB','NCAAF','UFC','PPV']));
        const labels = new Map();
        list.forEach(c => tags(c).forEach(t => { if (t) labels.set(t.toLowerCase(),t); }));
        tag.populate(Array.from(labels.values()).sort());
      }
      const matches = catalog.filter(c =>
        (!mode || (c.UserData && c.UserData.IsFavorite)) &&
        (!country.value || labeled(c,country.value)) &&
        (!sports.value || labeled(c,sports.value)) &&
        (!tag.value || tags(c).some(t => t.toLowerCase()===tag.value.toLowerCase())) &&
        (text(c)+' '+number(c)).includes(query));
      if (/^[0-9.]+$/.test(query)) {
        const exact = matches.find(c => number(c)===query);
        if (exact) matches.unshift(matches.splice(matches.indexOf(exact),1)[0]);
      }
      return matches;
    }
    controls[mode].focus();

    function mutation(parent,label,action) {
      let pending = false;
      return button(parent,label,async () => {
        if (pending) return;
        pending = true;
        const id = revision;
        try {
          if (await action() === false) return;
          if (id === revision && root.contains(main)) {
            controls[mode].focus();
            await load();
          }
        } finally { pending = false; }
      });
    }

    function cancel(parent,id,name,view) {
      mutation(parent,translate(mode===4?'Cancel series recording':'Cancel recording'),async () => {
        if (!window.confirm(translate(mode===4?'Cancel series recording of {0}?':'Cancel recording of {0}?').replace('{0}', () => name))) return false;
        await api.remove(live+(mode===4?'SeriesTimers/':'Timers/')+encodeURIComponent(id),{});
        if (view && view.current()) back();
      });
    }

    function details(channel,p) {
      const view = screen(p.Name,true);
      const actions = el(view,'div','','tvGuideBar');
      button(actions,translate('Back'),back).focus();
      button(actions,translate('Watch channel'),() => tune(channel,lineup));
      if (p.TimerId) cancel(actions,p.TimerId,p.Name,view);
      else if (p.Id && Date.parse(p.EndDate)>Date.now()) {
        const record = series => async () => {
          const params = {ProgramId:p.Id};
          const defaults = await api.list(live+'Timers/Defaults',params);
          if (!view.current()) return false;
          await api.post(live+(series?'SeriesTimers':'Timers'),Object.assign({},defaults,params),{});
          return true;
        };
        let busy = false;
        function schedule(label,action) {
          button(actions,label,async () => {
            if (busy) return;
            busy = true;
            try {
              if (await action() && view.current()) {
                back();
                notice(translate('Recording scheduled'));
                controls[mode].focus();
                await load();
              }
            } finally { busy = false; }
          });
        }
        schedule(translate('Record'),record(false));
        if (p.IsSeries && !p.SeriesTimerId) schedule(translate('Record series'),record(true));
      }
      el(view,'h2',channel.Name+' · '+stamp(p.StartDate)+' – '+time(p.EndDate));
      if (p.EpisodeTitle) el(view,'h3',p.EpisodeTitle);
      el(view,'p',p.Overview);
    }

    function channelRow(channel,programs) {
      const row = el(rows,'div','','tvGuideRow');
      const fav = !!(channel.UserData && channel.UserData.IsFavorite);
      const star = mutation(row,fav?'★':'☆',async () => {
        const path = '/UserFavoriteItems/'+encodeURIComponent(channel.Id);
        const params = {UserId:api.uid};
        if (fav) await api.remove(path,params);
        else await api.post(path,null,params);
        channel.UserData = Object.assign({},channel.UserData,{IsFavorite:!fav});
      });
      star.setAttribute('aria-label',(fav ? translate('Unfavorite {0}') : translate('Favorite {0}')).replace('{0}', () => channel.Name));
      const watch = button(row,[number(channel),channel.Name].filter(Boolean).join(' '),() => tune(channel,lineup));
      watch.className = 'tvGuideChannel';
      button(row,translate('Preview'),()=>tune(channel,lineup,true)).className = 'tvGuideMini';
      if (typeof bindHold==='function') bindHold(watch,()=>{
        const menu=screen('',true);
        el(menu,'h1').textContent=channel.Name;
        button(menu,'Back',back);
        button(menu,'Watch channel',()=>tune(channel,lineup)).focus();
        button(menu,'Preview',()=>tune(channel,lineup,true));
        button(menu,fav?'Remove from favorites':'Add to favorites',()=>{back();star.click();});
      });
      watch.onfocus = star.onfocus = () => show(channel,programs[0]);
      if (!preview.firstChild) watch.onfocus();
      if (digits && query===digits && number(channel)===digits && Date.now()-lastDigit<1800) watch.focus();
      const schedule=el(row,'div','','tvSchedule');
      if (!programs.length) el(schedule,'span',translate('No listings'));
      programs.forEach(p => {
        const cell=button(schedule,(p.TimerId?'● ':'')+time(p.StartDate)+' · '+p.Name,() => details(channel,p));
        cell.className='tvProgram';
        cell.from=Math.max(start,Date.parse(p.StartDate));
        cell.until=Math.min(start+span,Date.parse(p.EndDate));
        if (cell.style) {
          cell.style.left=(cell.from-start)*100/span+'%';
          cell.style.width=(cell.until-cell.from)*100/span+'%';
        }
        cell.onfocus=()=>{
          if (!(anchor>=cell.from && anchor<cell.until)) anchor=cell.from;
          show(channel,p);
        };
      });
    }

    async function load(destination) {
      rows=null;
      const id = ++revision;
      const current = () => id === revision && root.contains(main);
      controls.forEach((b,i) => b.setAttribute('aria-pressed',String(i===mode)));
      body.textContent = '';
      filters.hidden = preview.hidden = mode>=2;
      preview.textContent = '';
      const bar = el(body,'div','','tvGuideBar');
      start = Math.floor(Date.now()/(span/4))*(span/4)+offset*span;
      const end = start+span;
      anchor=destination?destination.at:Math.max(start,Date.now());
      function move(label,change) {
        button(bar,label,() => { change(); controls[mode].focus(); return load(); });
      }
      if (mode<2) {
        if (offset) move(translate('−2 hours'),() => offset--);
        move(translate('Now'),() => offset=0);
        move(translate('+2 hours'),() => offset++);
        el(bar,'span',stamp(start)+' – '+time(end));
      }
      if (page) move(translate('Previous'),() => page--);
      const status = el(body,'p',translate('Loading…'));
      try {
        const params = {UserId:api.uid,StartIndex:page*limit,Limit:limit,EnableUserData:true};
        const data = mode<2 ? {Items:await channels(current)} :
          await api.list(live+(mode===2?'Recordings':mode===4?'SeriesTimers':'Timers'),mode>=3?{}:params);
        if (!current()) return;
        const all = data.Items || [];
        if (mode<2) lineup = all;
        const items = mode!==2 ? all.slice(page*limit,(page+1)*limit) : all;
        if (!items.length && page) { page--; return load(); }
        if ((page+1)*limit < (data.TotalRecordCount || all.length)) move(translate('Next'),() => page++);
        status.hidden = !!items.length;
        if (!items.length) {
          if (mode<2 && (query || tag.value || sports.value || country.value)) {
            status.textContent = translate('No matching channels. Clear filters to see all.');
            return;
          }
          status.textContent = translate(['No channels available','No favorites yet. Select ☆ beside a channel.','No recordings','No scheduled recordings','No series recordings'][mode]);
          return;
        }
        if (mode>=2) {
          items.forEach(item => {
            const row = el(body,'div','','tvGuideRow');
            const label = [item.StartDate && stamp(item.StartDate),item.ChannelName,item.Name,item.EpisodeTitle].filter(Boolean).join(' · ');
            if (mode===2) button(row,label,() => play(item));
            else {
              el(row,'span',label);
              cancel(row,item.Id,item.Name);
            }
          });
          return;
        }
        let programs = [];
        try {
          const result = await api.list(live+'Programs',{
            UserId:api.uid,ChannelIds:items.map(c => c.Id).join(','),
            MinEndDate:new Date(start).toISOString(),MaxStartDate:new Date(end).toISOString(),Fields:'Overview'
          });
          programs = (result.Items || []).sort((a,b) => Date.parse(a.StartDate)-Date.parse(b.StartDate));
        } catch (error) {
          if (current()) notice(translate('Listings unavailable. {0}').replace('{0}', () => error.message));
        }
        if (!current()) return;
        for(const c of items){
          const currentProgram=programs.find(p=>p.ChannelId===c.Id && airing(p,Date.now()));
          if(currentProgram)c.CurrentProgram=currentProgram;
        }
        const axis=el(body,'div','','tvAxis');
        for(let i=0;i<4;i++) el(axis,'span',time(start+i*span/4));
        rows=el(body,'div','','tvRows');
        items.forEach(c => channelRow(c,programs.filter(p => p.ChannelId===c.Id &&
          Date.parse(p.EndDate)>start && Date.parse(p.StartDate)<end)));
        if (typeof document!=='undefined' && document.activeElement===controls[mode] &&
            (typeof playing==='undefined' || !playing) && (destination || nested && id===1))
          focusRow(destination?destination.index:0,destination?destination.column:3);
      } catch (error) {
        if (current()) { status.hidden = false; status.textContent = error.message; }
      }
    }
    return load();
  };
})();
