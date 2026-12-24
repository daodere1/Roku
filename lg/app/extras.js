(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);

  const codes = {
    english:'eng', en:'eng', spanish:'spa', es:'spa', french:'fra', fr:'fra',
    german:'deu', de:'deu', italian:'ita', it:'ita', japanese:'jpn', ja:'jpn',
    korean:'kor', ko:'kor', chinese:'zho', zh:'zho', dutch:'nld', nl:'nld', dut:'nld'
  };
  function language(value) {
    const key = (value || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(codes,key) ? codes[key] :
      (/^[a-z]{2,3}$/.test(key) ? key : '');
  }
  function guess(item) {
    const source = (item.MediaSources || [])[0] || {};
    const streams = source.MediaStreams && source.MediaStreams.length ? source.MediaStreams : item.MediaStreams || [];
    function selected(type) {
      const key = type + 'StreamIndex';
      const index = item[key] == null ? source['Default' + key] : item[key];
      return streams.find(s => s.Type === type && s.Index === index);
    }
    const candidates = [selected('Subtitle'), selected('Audio'), streams.find(s => s.Type === 'Subtitle')];
    return candidates.map(s => language(s && s.Language)).find(Boolean) || 'eng';
  }
  function rows(data) {
    return Array.isArray(data) ? data : data && data.Items || [];
  }

  function subtitles(parent, item, path, current) {
    const base = path + '/RemoteSearch/Subtitles/';
    const field = el(parent,'input');
    field.value = guess(item);
    field.setAttribute('aria-label',translate('Subtitle languages, up to five comma-separated codes'));
    let searching = false;
    const pending = new Set();
    const downloaded = new Set();
    button(parent,translate('Search subtitles'),async () => {
      if (searching || !current()) return;
      const languages = Array.from(new Set(field.value.split(',').map(language)));
      if (languages.includes('') || languages.length > 5) return notice(translate('Enter up to five language codes, e.g. eng,spa'));
      searching = true;
      results.textContent = '';
      status.textContent = translate('Searching subtitles...');
      let failed = 0;
      const seen = new Set();
      try {
        for (const code of languages) {
          let matches;
          try { matches = rows(await api.list(base + code, {})); }
          catch (_) { failed++; matches = []; }
          if (!current()) return;
          matches.forEach(match => {
            const id = match.Id;
            if (!id || seen.has(id) || id === '.' || id === '..') return;
            seen.add(id);
            const label = [code, match.Name || match.Author, match.ProviderName, match.Format,
              match.IsHashMatch && translate('Hash match'), match.IsHearingImpaired && translate('SDH'),
              match.IsForced && translate('Forced')].filter(Boolean).join(' - ');
            button(results,translate('Download {0}').replace('{0}', () => label),async () => {
              if (!current() || pending.has(id)) return;
              if (downloaded.has(id)) return notice(translate('Already downloaded'));
              pending.add(id);
              try {
                await api.post(base + encodeURIComponent(id), undefined, {});
                downloaded.add(id);
                if (current()) notice(translate('Subtitle downloaded. Reopen details to refresh tracks.'));
              } catch (_) {
                if (current()) notice(translate('Subtitle download failed'));
              } finally { pending.delete(id); }
            });
          });
        }
        status.textContent = failed ? translate('Subtitle search failed for {0} language(s)').replace('{0}', failed) :
          seen.size ? '' : translate('No subtitles found');
      } finally { searching = false; }
    });
    const status = el(parent,'p');
    const results = el(parent,'div');
  }

  function extras(main,id,kind){
    if(!main.extraReads) main.extraReads=new Map();
    const path='/Items/'+encodeURIComponent(id)+'/'+kind;
    if(!main.extraReads.has(path))main.extraReads.set(path,api.list(path,{UserId:api.uid}));
    return main.extraReads.get(path);
  }
  window.addTrailerButton=async function(main,controls,item){
    if(family.restricted())return;
    const local=[],links=[];
    function collect(media){
      for(const entry of media.RemoteTrailers || []){
        try {
          const u=new URL(entry.Url);
          if(u.protocol==='https:' && !u.username && !u.password && !links.includes(u.href))links.push(u.href);
        } catch (_) {}
      }
    }
    collect(item);
    async function lookup(id){
      const sets=await Promise.all(['LocalTrailers','SpecialFeatures'].map(k=>extras(main,id,k).catch(()=>[])));
      sets.forEach((set,i)=>rows(set).forEach(x=>{
        if(x && x.Id && (!i || x.Type==='Trailer' || x.ExtraType==='Trailer') && !local.some(y=>y.Id===x.Id))local.push(x);
      }));
    }
    await lookup(item.Id);
    if(!local.length && item.SeriesId && main.current()){
      await lookup(item.SeriesId);
      if(!local.length && !links.length)try{collect(await api.list(user()+'/Items/'+item.SeriesId,{}));}catch(_){}
    }
    if(!main.current() || (!local.length && !links.length))return;
    function youtubeId(url){
      const u=new URL(url);
      const key=u.hostname==='youtu.be'?u.pathname.slice(1):
        /^(www\.|m\.)?youtube\.com$/.test(u.hostname)?u.searchParams.get('v') || u.pathname.split('/embed/')[1]:'';
      return /^[a-zA-Z0-9_-]{11}$/.test(key || '')?key:'';
    }
    function launch(url){
      const key=youtubeId(url);
      if(window.PalmServiceBridge){
        const bridge=new window.PalmServiceBridge();
        const browser={id:'com.webos.app.browser',params:{target:url}};
        let youtube=!!key;
        b.launchBridge=bridge;
        bridge.onservicecallback=raw=>{
          let ok=false;
          try{ok=JSON.parse(raw).returnValue===true;}catch(_){}
          if(!ok && youtube){
            youtube=false;
            bridge.call('luna://com.webos.applicationManager/launch',JSON.stringify(browser));
            return;
          }
          b.launchBridge=null;
          if(!ok)notice('Unable to open the trailer in the browser');
        };
        bridge.call('luna://com.webos.applicationManager/launch',JSON.stringify(youtube?
          {id:'youtube.leanback.v4',params:{contentId:key}}:browser));
        return;
      }
      const child=window.open(url,'_blank');
      if(child)child.opener=null;
      else notice('Unable to open the trailer in the browser');
    }
    const b=button(controls,'Play Trailer',()=>{
      if(local.length===1)return play(local[0],true);
      if(!local.length && links.length===1)return launch(links[0]);
      const panel=screen('Trailers',true);
      button(panel,'Back',back).focus();
      local.forEach(x=>button(panel,x.Name || 'Trailer',()=>play(x,true)));
      const grid=el(panel,'div','','grid trailer-grid');
      links.forEach((url,i)=>{
        const entry=(item.RemoteTrailers || []).find(x=>x.Url===url);
        const tile=button(grid,'',()=>launch(url));
        tile.className='card';
        const key=youtubeId(url);
        if(key){
          const image=el(tile,'img');
          image.alt='';
          image.onerror=()=>image.remove();
          image.src='https://i.ytimg.com/vi/'+key+'/mqdefault.jpg';
        }
        el(tile,'span').textContent=(entry && entry.Name || t('Trailer')+' '+(i+1))+' · '+(key?'YouTube':new URL(url).hostname);
      });
      if(!local.length && grid.firstChild)grid.firstChild.focus();
    });
    b.className='trailer-button';
    b.title=t('Play Trailer');
    controls.insertBefore(b,controls.children[2] || null);
  };

  window.addExtras = function (main,item) {
    if (!item || !item.Id || !main.current()) return;
    const uid = api.uid;
    const current = () => main.current() && api.uid === uid;
    const path = '/Items/' + encodeURIComponent(item.Id);
    const host = el(main,'div','','extras');
    const tasks = [];
    function section(title,load,action) {
      const slot = el(host,'div');
      tasks.push((async () => {
        let data;
        try { data = await load(); } catch (_) { return; }
        if (!current()) return;
        const entries = rows(data).filter(x => x && x.Id && x.Name);
        if (!entries.length) return;
        el(slot,'h2',title);
        entries.forEach(x => button(slot,x.Role ? translate('{0} as {1}').replace(/\{([01])\}/g, (_,i) => i === '0' ? x.Name : x.Role) : x.Name,() => action(x)));
      })());
    }
    if (['Movie','Episode','Video','MusicVideo'].includes(item.Type)) {
      subtitles(host,item,path,current);
    }
    section(translate('Local trailers'),() => extras(main,item.Id,'LocalTrailers'),play);
    section(translate('Extras'),() => extras(main,item.Id,'SpecialFeatures'),play);
    section(translate('Cast'),async () => {
      const info = item.People ? item : await api.list(path,{UserId:uid,Fields:'People'});
      return (info.People || []).filter(p => !p.Type || p.Type === 'Actor' || p.Type === 'GuestStar');
    },person => browse(person.Name,{PersonIds:person.Id},null,true));
    section(translate('Similar'),() => api.list(path + '/Similar',{UserId:uid,Limit:12}),detail);
    return Promise.all(tasks);
  };
})();
