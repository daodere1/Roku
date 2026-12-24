'use strict';
(function () {
  const translate = window.t || (value => value);
  const tabs = [translate('Guide'), translate('Favorite channels'), translate('Recordings'), translate('Scheduled')];
  const limit = 12, span = 7200000;
  const time = value => new Date(value).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
  const stamp = value => new Date(value).toLocaleDateString([], {weekday:'short', month:'short', day:'numeric'}) + ' ' + time(value);
  const live = '/LiveTv/';
  const number = c => String(c.ChannelNumber || c.Number || '');
  const tags = c => Array.isArray(c.Tags) ? c.Tags : [];
  const text = c => [c.Name,...tags(c)].join(' ').toLowerCase();
  const labeled = (c,key) => text(c).split(/[^a-z0-9]+/).includes(key.toLowerCase());
  let tuning;
  function tune(channel,lineup,small=false) {
    const result = play(channel,false,small);
    if (typeof playSerial !== 'undefined') tuning = {serial:playSerial,channel,lineup};
    return result;
  }
  if (typeof document !== 'undefined') document.addEventListener('keydown',e => {
    if (!tuning || !playing || tuning.serial !== playSerial) return;
    const step = e.keyCode===427 || e.key==='ChannelUp' ? 1 :
      e.keyCode===428 || e.key==='ChannelDown' ? -1 : 0;
    if (!step || tuning.lineup.length<2) return;
    e.preventDefault();
    if (e.repeat) return;
    const {channel,lineup} = tuning;
    const next = lineup[(lineup.indexOf(channel)+step+lineup.length)%lineup.length];
    stop();
    notice(number(next)+' '+next.Name);
    tune(next,lineup);
  });

  window.openGuide = function () {
    const main = screen(translate('Live TV'));
    const panel = el(main,'section','','tvGuide');
    const toolbar = el(panel,'div','','tvGuideBar');
    let mode = 0, page = 0, offset = 0, revision = 0;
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
    panel.onkeydown = e => {
      if (mode>1 || e.target===search || e.target.tagName==='SELECT') return;
      const k = e.keyCode;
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
    controls[0].focus();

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
      mutation(parent,translate('Cancel recording'),async () => {
        if (!window.confirm(translate('Cancel recording of {0}?').replace('{0}', () => name))) return false;
        await api.remove(live+'Timers/'+encodeURIComponent(id),{});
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
      const row = el(body,'div','','tvGuideRow');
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
      if (!programs.length) el(row,'span',translate('No listings'));
      programs.forEach(p => {
        button(row,(p.TimerId?'● ':'')+time(p.StartDate)+' · '+p.Name,() => details(channel,p)).onfocus = () => show(channel,p);
      });
    }

    async function load() {
      const id = ++revision;
      const current = () => id === revision && root.contains(main);
      controls.forEach((b,i) => b.setAttribute('aria-pressed',String(i===mode)));
      body.textContent = '';
      filters.hidden = preview.hidden = mode>=2;
      preview.textContent = '';
      const bar = el(body,'div','','tvGuideBar');
      const start = Date.now()+offset*span, end = start+span;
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
          await api.list(live+(mode===2?'Recordings':'Timers'),mode===3?{}:params);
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
          status.textContent = translate(['No channels available','No favorites yet. Select ☆ beside a channel.','No recordings','No scheduled recordings'][mode]);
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
        if (current()) items.forEach(c => channelRow(c,programs.filter(p => p.ChannelId===c.Id &&
          Date.parse(p.EndDate)>start && Date.parse(p.StartDate)<end)));
      } catch (error) {
        if (current()) { status.hidden = false; status.textContent = error.message; }
      }
    }
    return load();
  };
})();
