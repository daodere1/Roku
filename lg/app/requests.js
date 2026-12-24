(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);
  const base = '/Moonfin/Seerr/Api/';
  const statuses = ['', translate('Unknown'), translate('Pending'), translate('Processing'), translate('Partially available'), translate('Available'), translate('Deleted')];
  const requestStates = ['', translate('Pending'), translate('Approved'), translate('Declined'), translate('Failed'), translate('Completed')];
  function numeric(value) {
    const n = Number(value);
    return /^\d+$/.test(String(value)) && Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  async function get(path, params) {
    const data = await api.list(base + path, params);
    const encoded = data && (data.FileContents || data.fileContents);
    if (!encoded) return data;
    // Avoid materializing an intermediate array of characters on low-memory TVs.
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function title(item) {
    const year = (item.releaseDate || item.firstAirDate || '').slice(0, 4);
    return (item.title || item.name || '') + (year ? ' (' + year + ')' : '');
  }
  function artwork(node,item,width='w500'){
    const path=item.backdropPath || item.posterPath;
    if(!path || !/^\/[a-zA-Z0-9_.-]+$/.test(path))return;
    const image=el(node,'img');
    image.alt='';
    image.onerror=()=>image.remove();
    image.src='https://image.tmdb.org/t/p/'+width+path;
  }
  function availability(row){
    const media=row && (row.media || row);
    const info=media && (media.mediaInfo || media);
    const status=info ? [Number(info.status),Number(info.status4k)] : [];
    return status.includes(5)?0:status.includes(4)?1:2;
  }
  async function libraryFirst(panel,name){
    const slot=el(panel,'div','','service-library');
    const filters={Studios:name,IncludeItemTypes:'Movie,Series',Recursive:true,IsMissing:false};
    try {
      const data=await api.list('/Items',Object.assign({},filters,{UserId:api.uid,Limit:14,
        Fields:'ProviderIds,Overview,Genres',EnableUserData:true,SortBy:'DateCreated',SortOrder:'Descending'}));
      const items=(data.Items || []).filter(x=>x && x.Id && !x.IsVirtualItem && !x.IsMissing);
      if(!items.length || !panel.isConnected)return;
      const row=cards(slot,items,'In your library');
      if(data.TotalRecordCount>items.length){
        const more=button(row,'View All',()=>window.browse(name,filters,null,true));
        more.className='card';
      }
      return row.firstChild;
    } catch (_) { return null; }
  }
  function browse(network, name, category) {
    const main = screen(network ? name || translate('TV network') : translate('Requests'), true);
    const panel = el(main, 'section', '', 'requests');
    const bar = el(panel, 'div');
    let serial = 0;
    let fallback;
    if (network) fallback = button(bar, translate('Back'), back);
    else {
      const input = el(bar, 'input');
      input.placeholder = translate('Movies and TV shows');
      input.setAttribute('aria-label', translate('Search Seerr'));
      function search() {
        const query = input.value.trim();
        if (query) return load(translate('Search results'), 'search', {query});
        input.focus();
      }
      input.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          search();
        }
      };
      fallback = button(bar, translate('Search Seerr'), search);
      for (const [label, path] of [
        [translate('Requests'),'request'], [translate('Trending'),'discover/trending'], [translate('Movies'),'discover/movies'],
        [translate('TV'),'discover/tv'], [translate('Upcoming movies'),'discover/movies/upcoming'],
        [translate('Upcoming TV'),'discover/tv/upcoming'], [translate('Watchlist'),'discover/watchlist']
      ]) button(bar, label, () => load(label, path, {}));
    }
    const initial=document.activeElement;
    const local=network ? libraryFirst(panel,name) : null;
    if(local)local.then(first=>{
      if(first && panel.isConnected && document.activeElement===initial) first.focus();
    });
    const list = el(panel, 'div');
    async function load(label, path, options, page = 1) {
      const ticket = ++serial;
      const requests = path === 'request';
      const params = path==='issue'?{take:20,skip:(page-1)*20}:requests ? {take:20, skip:(page-1)*20, sort:'modified', filter:'all'} :
        Object.assign({page}, options);
      const reload = () => load(label, path, options, page);
      list.textContent = '';
      el(list, 'h2', label + ' · ' + translate('Page {0}').replace('{0}', page));
      const message = el(list, 'p', translate('Loading…'));
      try {
        const data = await get(path, params);
        if (ticket !== serial || !panel.isConnected) return;
        const rows = Array.isArray(data) ? data : data && data.results;
        if (!Array.isArray(rows)) throw Error(translate('Unexpected Seerr response'));
        if(network) rows.sort((a,b)=>availability(a)-availability(b));
        const pages = data.totalPages || (data.pageInfo && data.pageInfo.pages);
        message.textContent = '';
        const grid = el(list, 'div', '', 'request-grid');
        const missing = [];
        for (const row of rows) {
          if (!row) continue;
          if(path==='issue'){
            button(grid,'#'+row.id+' · '+(row.problemTitle || row.message || translate('Issues')),async()=>{
              const view=screen(translate('Issues'),true);
              button(view,'Back',back).focus();
              const issue=await get('issue/'+numeric(row.id));
              for(const comment of issue.comments || [])el(view,'p').textContent=comment.message;
            });
            continue;
          }
          const media = row.media || row;
          const type = media.mediaType || row.mediaType ||
            (path.startsWith('discover/tv') ? 'tv' : path.startsWith('discover/movies') ? 'movie' : '');
          const id = numeric(media.tmdbId || row.tmdbId || (!requests && media.id));
          if (!id || !['movie','tv'].includes(type)) continue;
          const prefix = (type === 'tv' ? translate('TV') : translate('Movie')) + ' · ';
          const suffix = requests ? ' · ' + (row.is4k ? translate('4K') : translate('HD')) + ' · ' +
            (requestStates[row.status] || translate('Requested')) : '';
          const update = value => {
            node.textContent = prefix + (title(value) || translate('TMDB {0}').replace('{0}', id)) + suffix;
            if(network && availability(row)<2) node.textContent+=' · '+statuses[availability(row)===0?5:4];
            artwork(node,value);
          };
          const node = button(grid, '', () => detail(type, id, requests ? row : null, reload));
          update(media);
          if (!media.title && !media.name) missing.push(async () => {
            const value = await get(type + '/' + id);
            if (ticket === serial) update(value);
          });
        }
        if (!grid.firstChild) message.textContent = translate('No results.');
        const pager = el(list, 'div');
        if (page > 1) button(pager, translate('Previous'), () => load(label, path, options, page-1));
        if (pages ? page < pages : rows.length === 20)
          button(pager, translate('Next'), () => load(label, path, options, page+1));
        if(network && ticket===1){
          const first=await local;
          if(ticket===serial && panel.isConnected && document.activeElement===initial)
            (first || grid.firstChild || pager.firstChild || fallback).focus();
        } else if (panel.isConnected && !bar.contains(document.activeElement))
          (grid.firstChild || pager.firstChild || fallback).focus();
        // Request summaries often omit titles. Limit concurrent detail lookups.
        async function worker() {
          while (missing.length && ticket === serial && panel.isConnected) {
            try { await missing.shift()(); } catch (_) { /* Keep the TMDB label. */ }
          }
        }
        for (let i = 0; i < 4; i++) worker();
      } catch (err) {
        if (ticket !== serial || !panel.isConnected) return;
        message.textContent = translate('Could not load Seerr. {0}').replace('{0}', () => err && err.message || String(err));
        const retry = button(list, translate('Retry'), reload);
        if (!bar.contains(document.activeElement)) retry.focus();
      }
    }
    if(category){
      if(category[1]==='search'){bar.firstChild.focus();return;}
      return load(category[0],category[1],category[2] || {});
    }
    return network ? load(translate('TV shows'),'discover/tv',{network}) : load(translate('Requests'),'request',{});
  }

  function advanced(panel,type,is4k) {
    const fields = {};
    const service = 'service/' + (type==='tv'?'sonarr':'radarr');
    const container = el(panel,'div');
    const quality = is4k?translate('4K'):translate('HD');
    let ticket = 0;
    const choose = button(container,quality+' · '+translate('Advanced options'),async () => {
      const run = ++ticket;
      const servers = await get(service);
      if (!container.isConnected || run!==ticket) return;
      choices.textContent = '';
      const reset = button(choices,translate('Server defaults'),()=>{
        ticket++;
        Object.keys(fields).forEach(k=>delete fields[k]);
        choices.textContent = '';
        choose.textContent = quality+' · '+translate('Advanced options');
        choose.focus();
      });
      reset.focus();
      for (const server of servers) {
        if (!!server.is4k!==is4k || !Number.isInteger(server.id)) continue;
        button(choices,server.name,async ()=>{
          const request = ++ticket;
          const data = await get(service+'/'+server.id);
          if (!container.isConnected || request!==ticket) return;
          Object.keys(fields).forEach(k=>delete fields[k]);
          fields.serverId = server.id;
          choose.textContent = quality+' · '+server.name;
          choices.textContent = '';
          function group(title,key,rows,label,value) {
            if (!rows || !rows.length) return;
            el(choices,'h3',title);
            const buttons = rows.map(row=>button(choices,row[label],()=>{
              fields[key] = row[value];
              buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===row[label])));
            }));
          }
          group(translate('Quality profile'),'profileId',data.profiles,'name','id');
          group(translate('Root folder'),'rootFolder',data.rootFolders,'path','path');
          choose.focus();
        });
      }
    });
    const choices = el(container,'div');
    return fields;
  }

  async function detail(mediaType, mediaId, request, reload) {
    const panel = el(screen(translate('Seerr'), true), 'section', '', 'requests');
    button(panel, translate('Back'), back).focus();
    const message = el(panel, 'p', translate('Loading…'));
    let busy = false;
    async function change(action, success, done) {
      if (busy) return;
      busy = true;
      try {
        await action();
        if (panel.isConnected) {
          notice(success);
          done();
        }
      } catch (err) {
        if (panel.isConnected) notice(err.message);
      } finally { busy = false; }
    }
    function finish() { back(); reload(); }
    try {
      const item = await get(mediaType + '/' + mediaId);
      if (!panel.isConnected) return;
      message.textContent = '';
      panel.className='requests request-detail';
      artwork(panel,item,'w1280');
      el(panel, 'h2', title(item));
      const info = item.mediaInfo || {};
      el(panel, 'p', translate('HD') + ' · ' + (statuses[info.status] || translate('Not requested')) +
        '    ' + translate('4K') + ' · ' + (statuses[info.status4k] || translate('Not requested')));
      let watched = !!item.onUserWatchlist;
      const watchLabel = () => watched ? translate('Remove from watchlist') : translate('Add to watchlist');
      const watch = button(panel, watchLabel(), () => change(() => watched ?
        api.remove(base + 'watchlist/' + mediaId + '?mediaType=' + mediaType) :
        api.post(base + 'watchlist', {tmdbId:mediaId, mediaType}), translate('Watchlist updated'), () => {
          watched = !watched;
          watch.textContent = watchLabel();
          reload();
        }));
      watch.focus();
      if (request && numeric(request.id) && Number(request.status) === 1)
        button(panel, translate('Cancel pending request'), () => {
          if (window.confirm(translate('Cancel this pending request?')))
            return change(() => api.remove(base + 'request/' + numeric(request.id)), translate('Request cancelled'), finish);
        });
      const selected = new Set();
      if (mediaType === 'tv') {
        const hint = el(panel, 'h3', translate('All seasons'));
        const group = el(panel, 'div');
        for (const season of item.seasons || []) {
          const n = numeric(season.seasonNumber);
          if (!n) continue;
          const toggle = button(group, translate('Season {0}').replace('{0}', n), () => {
            if (busy) return;
            if (selected.has(n)) selected.delete(n);
            else selected.add(n);
            toggle.setAttribute('aria-pressed', String(selected.has(n)));
            hint.textContent = selected.size ? translate('Selected seasons · {0}').replace('{0}', Array.from(selected).join(', ')) : translate('All seasons');
          });
          toggle.setAttribute('aria-pressed','false');
        }
      }
      for (const is4k of [false,true]) {
        const status = Number(is4k ? info.status4k : info.status);
        if (status === 5 || (mediaType === 'movie' && [2,3].includes(status))) continue;
        const quality = is4k ? translate('4K') : translate('HD');
        const overrides = advanced(panel,mediaType,is4k);
        button(panel, translate('Request {0}').replace('{0}', quality), () => {
          const body = Object.assign({mediaType, mediaId, is4k},overrides);
          if (mediaType === 'tv') body.seasons = selected.size ? Array.from(selected).sort((a,b) => a-b) : 'all';
          const scope = body.seasons ? ' · ' + translate('Seasons {0}').replace('{0}', body.seasons === 'all' ? translate('all') : body.seasons) : '';
          if (window.confirm(translate('Request {0} in {1}{2}?').replace(/\{([012])\}/g, (_,i) => [title(item), quality, scope][i])))
            return change(() => api.post(base + 'request', body), translate('Request submitted'), finish);
        });
      }
      el(panel, 'p', item.overview);
    } catch (err) { message.textContent = translate('Could not load details. {0}').replace('{0}', () => err.message); }
  }
  const studios=[[2,"Disney","/wdrCwmRnLFJhEoH8GSfymY85KHT.png"],[127928,"20th Century Studios","/h0rjX5vjW5r8yEnUBStFarjcLT4.png"],[34,"Sony Pictures","/GagSvqWlyPdkFHMfQ3pNq6ix9P.png"],[174,"Warner Bros. Pictures","/ky0xOc5OrhzkZ1N6KyUxacfQsCk.png"],[33,"Universal","/8lvHyhjr8oUKOOy2dKXoALWKdp0.png"],[4,"Paramount","/fycMZt242LVjagMByZOLUGbCvv3.png"],[3,"Pixar","/1TjvGVDMYsj6JBxOAkUHpPEwLf7.png"],[521,"DreamWorks","/kP7t6RwGz2AvvTkvnI1uteEwHet.png"],[420,"Marvel Studios","/hUzeosd33nzE5MCNsZxCGEKTXaQ.png"],[9993,"DC","/2Tc1P3Ac8M479naPp1kYT3izLS5.png"],[41077,"A24","/1ZXsGaFPgrgS6ZZGS37AqD5uU12.png"]];
  const networks=[[213,"Netflix","/wwemzKWzjKYJFfCeiB57q3r4Bcm.png"],[2739,"Disney+","/gJ8VX6JSu3ciXHuC2dDGAo2lvwM.png"],[1024,"Prime Video","/ifhbNuuVnlwYy5oXA5VIb2YR8AZ.png"],[2552,"Apple TV+","/4KAy34EHvRM25Ih8wb82AuGU7zJ.png"],[453,"Hulu","/pqUTCleNUiTLAVlelGxUgWn1ELh.png"],[49,"HBO","/tuomPhY2UtuPTqqFnKMVHvSb724.png"],[4353,"Discovery+","/1D1bS3Dyw4ScYnFWTlBOvJXC3nb.png"],[2,"ABC","/ndAvF4JLsliGreX87jAc9GdjmJY.png"],[19,"FOX","/1DSpHrWyOORkL9N2QHX7Adt31mQ.png"],[359,"Cinemax","/6mSHSquNpfLgDdv6VnOOvC5Uz2h.png"],[174,"AMC","/pmvRmATOCaDykE6JrVoeYxlFHw3.png"],[67,"Showtime","/Allse9kbjiP6ExaQrnSpIhkurEi.png"],[318,"Starz","/8GJjw3HHsAJYwIWKIPBPfqMxlEa.png"],[71,"The CW","/ge9hzeaU7nMtQ4PjkFlc68dGAJ9.png"],[6,"NBC","/o3OedEP0f9mfZr33jz2BfXOUK5.png"],[16,"CBS","/nm8d7P7MJNiBLdgIzUK0gkuEA4r.png"],[4330,"Paramount+","/fi83B1oztoS47xxcemFdPMhIzK.png"],[4,"BBC One","/mVn7xESaTNmjBUyUtGNvDQd3CT1.png"],[56,"Cartoon Network","/c5OC6oVCg6QP4eqzW6XIq17CQjI.png"],[80,"Adult Swim","/9AKyspxVzywuaMuZ1Bvilu8sXly.png"],[13,"Nickelodeon","/ikZXxg6GnwpzqiZbRPhJGaZapqB.png"],[3353,"Peacock","/gIAcGTjKKr0KOHL5s4O36roJ8p7.png"]];
  function landing(){
    const main=screen(translate('Requests'));
    const panel=el(main,'section','','request-home');
    const short=el(panel,'div','','row shortcuts');
    const shortcuts=[['Movies','discover/movies'],['TV Shows','discover/tv'],['Requests','request'],['Issues','issue'],['Search','search']];
    const buttons=shortcuts.map(([label,path])=>{
      const b=button(short,'',()=>browse(null,null,[translate(label),path]));
      b.className='card';
      el(b,'strong',label);
      return b;
    });
    buttons[0].focus();
    const sections=[
      ['Recent Requests','request',{take:12,skip:0,sort:'modified',filter:'all'}],
      ['Watchlist','discover/watchlist'],['Recently added','media',{filter:'allavailable',sort:'mediaAdded',take:12}],
      ['Trending','discover/trending'],['Popular Movies','discover/movies'],['Movie Genres','discover/genreslider/movie'],
      ['Upcoming movies','discover/movies/upcoming'],['Studios','studios'],
      ['Popular Series','discover/tv'],['TV Genres','discover/genreslider/tv'],
      ['Upcoming TV','discover/tv/upcoming'],['Networks','networks']
    ];
    const slots=sections.map(()=>el(panel,'section'));
    const active=()=>main.isConnected || historyStack.some(x=>x.node.contains(main));
    const missing=[];
    let pending=0;
    function pump(){
      while(pending<3 && missing.length && active()){
        pending++;
        missing.shift()().catch(()=>{}).then(()=>{pending--;pump();});
      }
    }
    async function render(index){
      const [label,path,params]=sections[index],slot=slots[index];
      const oldCards=Array.from(slot.children);
      const oldRow=oldCards[1];
      const previous=oldRow?Array.from(oldRow.children):[];
      const brand=path==='studios'||path==='networks';
      const genre=path.includes('genreslider');
      const requests=path==='request';
      const data=brand ? (path==='studios'?studios:networks) : await get(path,params || (genre?{}:{page:1}));
      if(!active())return;
      const rows=Array.isArray(data)?data:data && data.results;
      if(!rows || !rows.length)return;
      if(path==='discover/trending'){
        const pool=rows.filter(x=>x && x.backdropPath);
        buttons.forEach((b,i)=>{
          let n=pool.findIndex(x=>i===0?x.mediaType==='movie':i===1?x.mediaType==='tv':true);
          if(n<0)n=0;
          if(pool.length)artwork(b,pool.splice(n,1)[0]);
        });
      }
      const restore=previous.indexOf(document.activeElement);
      slot.textContent='';
      el(slot,'h2',label);
      const row=el(slot,'div','','row'+(brand?' brands':''));
      for(const entry of rows.slice(0,brand?24:12)){
        if(!entry)continue;
        if(brand || genre){
          const tv=path==='networks'||path.endsWith('/tv');
          const id=numeric(brand?entry[0]:entry.id);
          if(!id)continue;
          const name=brand?entry[1]:entry.name;
          const route=genre?(tv?'discover/tv':'discover/movies'):tv?'discover/tv':'discover/movies/studio/'+id;
          const b=button(row,'',()=>browse(null,null,[name,route,genre?{genre:id}:tv?{network:id}:{}]));
          b.className='card';
          artwork(b,brand?{posterPath:entry[2]}:{backdropPath:entry.backdropPath || entry.backdrops && entry.backdrops[0]});
          el(b,'strong').textContent=name;
          continue;
        }
        const media=entry.media || entry;
        const type=media.mediaType || entry.mediaType || (path.startsWith('discover/tv')?'tv':'movie');
        const id=numeric(media.tmdbId || entry.tmdbId || (!requests && media.id));
        if(!id || !['tv','movie'].includes(type))continue;
        const b=button(row,'',()=>detail(type,id,requests?entry:null,()=>render(index).catch(()=>{})));
        b.className='card';
        const draw=value=>{
          b.textContent='';
          artwork(b,value);
          el(b,'strong').textContent=title(value) || 'TMDB '+id;
          const status=requests?requestStates[entry.status]:statuses[(value.mediaInfo || media).status];
          el(b,'small').textContent=[translate(type==='tv'?'TV':'Movie'),requests && (entry.is4k?'4K':'HD'),status].filter(Boolean).join(' · ');
        };
        draw(media);
        if(!media.title && !media.name)missing.push(async()=>{
          const value=await get(type+'/'+id);
          if(active() && value)draw(value);
        });
      }
      if(!row.firstChild){slot.textContent='';return;}
      if(!brand && !genre && path!=='media'){
        const more=button(row,'View all',()=>browse(null,null,[translate(label),path]));
        more.className='card more';
      }
      if(restore>=0 && main.current())row.children[Math.min(restore,row.children.length-1)].focus();
      pump();
    }
    const queue=[3,0,1,2,4,5,6,7,8,9,10,11];
    async function worker(){
      while(queue.length && active()){
        const index=queue.shift();
        try{await render(index);}catch(_){
          if(index===3 && active())button(slots[index],'Retry',()=>render(index));
        }
      }
    }
    return Promise.all([worker(),worker(),worker()]);
  }
  window.trendingMedia=async()=>{
    const data=await get('discover/trending',{page:1});
    return data && Array.isArray(data.results)?data.results:[];
  };
  window.openRequests = landing;
  window.openNetwork = (id, name) => numeric(id) ? browse(numeric(id), name) : notice(translate('Invalid network ID'));
})();
