'use strict';
const root = document.querySelector('#root');
const player = document.querySelector('#video');
const toast = document.querySelector('#toast');
let timer, generation = 0, playing = false, historyStack = [];
function notice(message) {
  clearTimeout(timer);
  toast.textContent = t(message);
  toast.hidden = !message;
  timer = setTimeout(() => toast.hidden = true, 4500);
}
function el(parent, tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = t(text);
  if (cls) node.className = cls;
  parent.appendChild(node);
  return node;
}
function button(parent, title, action) {
  const node = el(parent, 'button', title);
  node.type = 'button';
  node.onclick = () => Promise.resolve().then(action).catch(e => notice(e.message));
  return node;
}
function logo(parent) {
  const img = el(parent,'img');
  img.src = 'icon.png';
  img.alt = 'SpeshTV';
}
function unlockStartup(callback) {
  if (!family.pin()) return callback();
  // Never expose navigation or the previous account behind a startup PIN.
  const locked = () => {
    root.textContent = '';
    historyStack = [];
    const panel = el(el(root,'div','','login'),'form');
    panel.onsubmit = e=>e.preventDefault();
    button(panel,'Unlock',prompt).focus();
  };
  function prompt() {
    parentGate(callback);
    const nav = root.querySelector('nav');
    if (nav) nav.remove();
    const main = root.querySelector('main');
    if (main) {
      main.dataset.locked='true';
      main.querySelectorAll('button').forEach(b=>{
        if (b.textContent===t('Back')) b.onclick=locked;
      });
    }
  }
  prompt();
}
function login(verified=false) {
  if (!verified && family.pin()) return unlockStartup(()=>login(true));
  if (playing) stop();
  generation++;
  historyStack = [];
  root.textContent = '';
  const form = el(el(root,'div','','login'),'form');
  logo(form);
  el(form,'h1','SpeshTV');
  const fields = ['Server URL (https://…)','Username','Password'].map((label,i) => {
    const n = el(form,'input');
    n.placeholder = t(label);
    n.setAttribute('aria-label',t(label));
    n.type = ['url','text','password'][i];
    n.required = i !== 2;
    return n;
  });
  const submit = el(form,'button','Sign in');
  const status = el(form,'p','Connect to your Jellyfin server.');
  form.onsubmit = async e => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    status.textContent = t('Connecting…');
    try {
      await api.login(fields[0].value.trim(), fields[1].value.trim(), fields[2].value);
      fields[2].value = '';
      home();
    } catch (err) {
      status.textContent = t(err.message);
      submit.disabled = false;
    }
  };
  addLoginOptions(form,fields[0]);
  fields[0].focus();
}
function screen(title, nested = false) {
  if (playing) stop();
  cancelNext();
  if (nested) {
    historyStack.push({node:root.firstChild, focus:document.activeElement,
      offsets:Array.from(root.querySelectorAll('main,.row')).map(n => [n,n.scrollTop,n.scrollLeft])});
  } else historyStack = [];
  generation++;
  root.textContent = '';
  const shell = el(root,'div','','shell');
  const nav = el(shell,'nav');
  logo(nav);
  el(nav,'strong','SpeshTV');
  button(nav,'Home',home);
  button(nav,'Search',search);
  button(nav,'Favorites',() => browse('Favorites',{IsFavorite:true}));
  if (!family.restricted()) button(nav,'Discover',discover);
  if (!family.restricted()) {
    button(nav,'Live TV',()=>openGuide('hub'));
    button(nav,'Requests',openRequests);
  }
  if (family.kids()) {
    button(nav,'Parental controls',openParental);
  } else {
    button(nav,'Settings',settings);
  }
  const main = el(shell,'main');
  main.current = () => root.contains(main);
  main.dataset.home = String(!title && !nested);
  if (title) el(main,'h1').textContent = nested && !['Results','Profiles','Seerr'].includes(title) ? title : t(title);
  if (!nested) Array.from(nav.querySelectorAll('button')).forEach(n => {
    if (n.textContent === t(title || 'Home')) n.setAttribute('aria-current','page');
  });
  nav.querySelector('button').focus();
  return main;
}
function usable(node) {
  return node && node.isConnected && !node.matches(':disabled') &&
    node.getClientRects().length && getComputedStyle(node).visibility==='visible';
}
function firstUsable(selector) {
  return Array.from(root.querySelectorAll(selector)).find(usable);
}
function restorePlaybackFocus(previous) {
  const target=usable(previous) && previous!==document.body ? previous :
    Array.from(root.querySelectorAll('main button,main input,main select')).find(usable) ||
    root.querySelector('nav button');
  if(target)target.focus();
}
function back() {
  if (root.querySelector('main[data-locked]')) return window.close();
  if (playing) return stop();
  if (cancelNext()) return;
  const last = historyStack.pop();
  if (last) {
    generation++;
    root.textContent = '';
    root.appendChild(last.node);
    restorePlaybackFocus(last.focus);
    last.offsets.forEach(([n,y,x]) => { n.scrollTop = y; n.scrollLeft = x; });
  } else if (root.querySelector('main') && root.querySelector('main').dataset.home !== 'true') home();
  else if (root.querySelector('.spotlight .is-previewing')) root.querySelector('main').dispatchEvent(new Event('stoppreview'));
  else if (window.webOS && webOS.platformBack) webOS.platformBack();
  else window.close();
}
const user = () => '/Users/' + api.uid;
const options = {Fields:'Overview,Genres',EnableUserData:true,Limit:30};
async function homeDetails(item) {
  if (item.Type!=='Episode' && item.Type!=='Season') return detail(item);
  const view=generation;
  const source=item.SeriesId ? item : await api.list(user()+'/Items/'+encodeURIComponent(item.Id),{});
  if (view!==generation) return;
  const id=source.SeriesId || (source.Type==='Season' && source.ParentId);
  if (!id) return detail(source);
  const show=family.restricted() ? await api.list(user()+'/Items/'+encodeURIComponent(id),{}) :
    {Type:'Series',Id:id,Name:source.SeriesName || item.SeriesName || item.Name};
  if (view===generation && show && show.Type==='Series' && show.Id===id) return detail(show);
}
function cards(main,items,title) {
  const fromHome=!!main.closest('main[data-home="true"]');
  if (title) el(main,'h2',title);
  const row = el(main,'div','',title ? 'row' : 'grid');
  items.forEach(item => {
    const b = button(row,'',() => ['music','photos','homevideos','musicvideos'].includes(item.CollectionType)
      ? openMediaFolder(item) : item.Type === 'CollectionFolder' || item.Type === 'UserView'
      ? browse(item.Name,{ParentId:item.Id},null,true) : fromHome ? homeDetails(item) : detail(item));
    b.className = 'card';
    const img = el(b,'img');
    img.loading = 'lazy';
    img.alt = '';
    const sources = api.landscape(item,640);
    img.onerror = () => {
      if (sources.length) img.src = sources.shift();
      else { img.onerror=null; img.style.visibility='hidden'; }
    };
    img.src = sources.shift();
    const episode = item.Type==='Episode' && item.SeriesName;
    el(b,'span').textContent = episode || item.Name;
    if (fromHome) {
      const subtitle = episode ? (item.IndexNumber!=null ? 'S'+(item.ParentIndexNumber || 0)+':E'+item.IndexNumber+' · ' : '')+item.Name : item.ProductionYear;
      if (subtitle) el(b,'small').textContent=subtitle;
      const remaining=item.UserData && item.UserData.UnplayedItemCount;
      if (remaining>0) el(b,'strong','','badge').textContent=remaining;
    }
    b.dataset.id = item.Id;
    paintProgress(b,item);
    if (item.Type==='Episode' || item.Type==='Movie') {
      bindHold(b,()=>{
        const panel = screen('',true);
        el(panel,'h1').textContent = item.Name;
        button(panel,'Back',back);
        button(panel,'Play',()=>play(item)).focus();
        addActions(panel,item,true);
        button(panel,'View details',()=>fromHome?homeDetails(item):detail(item));
      });
    }
  });
  return row;
}
function hero(main,item) {
  const box = el(main,'div','','hero');
  const spot=main.classList.contains('spotlight');
  if (!spot) box.style.backgroundImage = 'linear-gradient(90deg,#080b12 0%,transparent 95%),url("' +
    api.artwork(item,1600,true).replace(/["\\]/g,'') + '")';
  const info=spot ? el(box,'div','','spot-info') : box;
  if (spot) el(info,'img','','spot-logo').hidden=true;
  el(info,'h1').textContent = item.Name;
  if (family.kids()) return box;
  el(info,'div',metadata(item),'metadata');
  el(info,'p',(item.Overview || '').slice(0,230));
  return box;
}
async function home() {
  if (!api.session()) return login();
  const start = generation;
  if (!await accessCheck() || generation!==start) return;
  const main = screen();
  const loading = el(main,'h2','Loading your library…');
  const sections = [
    ['Continue watching',user()+'/Items/Resume',{MediaTypes:'Video'}],
    ['Up next','/Shows/NextUp',{UserId:api.uid}],
    ['Recently added',user()+'/Items/Latest',{IncludeItemTypes:'Movie,Episode',GroupItems:false}],
    ['Libraries',user()+'/Views',{}]
  ];
  const spotlight = el(main,'section','','spotlight');
  const slides = [], recentTitles=[];
  let selection;

  let active=0, rotation, feature, previewTimer, deadline, clip, revision=0, started=false;
  const visible=()=>main.current() && !root.hidden && !document.hidden && !playing &&
    main.scrollTop<180 && !document.body.classList.contains('still');
  const enabled=()=>visible() && !family.restricted() && !family.kids() &&
    localStorage.getItem('spesh.trailers')!=='off';
  function stopClip() {
    revision++;
    started=false;
    clearTimeout(rotation);
    clearTimeout(previewTimer);
    clearTimeout(deadline);
    window.removeEventListener('message',onTrailer);
    feature.classList.remove('is-previewing');
    feature.style.removeProperty('--preview-width');
    feature.style.removeProperty('--preview-height');
    if (!clip) return;
    const old=clip;
    clip=null;
    if (old.tagName==='VIDEO') {
      old.onloadedmetadata=old.onresize=old.onplaying=old.onended=old.onerror=null;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    old.remove();
  }
  function advance() {
    stopClip();
    if (visible() && slides.length>1) draw(active+1);
    else if (visible()) started=true;
  }
  function fitSpotlight(node,width,height) {
    if (!width || !height || node!==clip) return;
    // Fit the frame to the source, keeping the navigation and focus ring visible.
    const border=10;
    const availableHeight=main.clientHeight-44;
    const scale=Math.min((spotlight.clientWidth-border)/width,(availableHeight-border)/height);
    if(scale<=0)return;
    feature.style.setProperty('--preview-width',(width*scale+border)+'px');
    feature.style.setProperty('--preview-height',(height*scale+border)+'px');
  }
  function showClip() {
    if (!enabled()) return stopClip();
    clearTimeout(deadline);
    feature.classList.add('is-previewing');
  }
  function onTrailer(e) {
    if (!clip || e.source!==clip.contentWindow || e.origin!=='https://apps.oriemplx.cc') return;
    if (e.data==='speshtv:playing') showClip();
    if (['speshtv:ended','speshtv:error','speshtv:blocked'].includes(e.data)) advance();
  }
  function preview(item) {
    stopClip();
    if (!visible()) return;
    started=true;
    const request=revision;
    const current=()=>request===revision && enabled();
    rotation=setTimeout(advance,9000);
    if (!enabled()) return;
    previewTimer=setTimeout(async()=>{
      if (!current()) return;
      const id=item.SeriesId || item.Id;
      const list=await api.list('/Items/'+encodeURIComponent(id)+'/LocalTrailers',{UserId:api.uid}).catch(()=>[]);
      if (!current()) return;
      const local=((list && list.Items) || list || [])[0];
      let media=item;
      if ((!local || !local.Id) && !(item.RemoteTrailers || []).length)
        media=await api.list(user()+'/Items/'+encodeURIComponent(id),{}).catch(()=>null);
      if (!current()) return;
      const urls=[];
      for (const entry of (media && media.RemoteTrailers) || []) {
        try {
          const url=new URL(entry.Url);
          if (url.protocol==='https:' && !url.username && !url.password) urls.push(url.href);
        } catch (_) {}
      }
      const src=local && local.Id ? api.trailerUrl(local.Id) : urls[0];
      if (!src) return;
      clearTimeout(rotation);
      deadline=setTimeout(advance,20000);
      const key=local && local.Id ? '' : youtubeId(src);
      if (key) {
        clip=el(feature,'iframe','','spot-preview');
        fitSpotlight(clip,16,9);
        window.addEventListener('message',onTrailer);
        youtubeFrame(clip,key,true);
      } else {
        const video=clip=el(feature,'video','','spot-preview');
        video.muted=false;
        video.playsInline=true;
        video.onloadedmetadata=video.onresize=()=>fitSpotlight(video,video.videoWidth,video.videoHeight);
        video.onplaying=showClip;
        video.onended=video.onerror=advance;
        video.src=src;
        try { await video.play(); } catch (_) { if (clip===video) advance(); }
      }
    },3000);
  }
  function describe(item,summary) {
    const minutes=Math.round(item.RunTimeTicks/600000000);
    const time=minutes ? (minutes>=60 ? Math.floor(minutes/60)+'h ' : '')+minutes%60+'m' : '';
    feature.querySelector('.metadata').textContent=[item.ProductionYear,item.OfficialRating,time].concat((item.Genres || []).slice(0,3)).filter(Boolean).join('  ·  ');
    const ratings=feature.querySelector('.spot-ratings');
    ratings.textContent='';
    function rating(value,label) {
      const badge=el(ratings,'div');
      el(badge,'b').textContent=value;
      el(badge,'small',label);
    }
    if (item.CommunityRating!=null) rating('★ '+Number(item.CommunityRating).toFixed(1),'Community Rating');
    if (item.CriticRating!=null) rating('🍅 '+item.CriticRating+'%','Rotten Tomatoes');
    summary.textContent=item.Overview || '';
  }
  function indicators() {
    const count=feature.querySelector('.slide-count');
    count.textContent='';
    count.setAttribute('aria-label',(active+1)+' / '+slides.length);
    slides.forEach((_,i)=>el(count,'i','',i===active?'active':''));
  }
  const draw = index => {
    active = (index+slides.length)%slides.length;
    const item = slides[active];
    const title=feature.querySelector('h1');
    title.textContent=item.Name;
    feature.querySelector('.spot-controls button').setAttribute('aria-label',t('View details')+' · '+item.Name);
    title.hidden=false;
    const logo=feature.querySelector('.spot-logo');
    logo.hidden=true;
    const src=api.logo(item);
    logo.onload=()=>{logo.hidden=false;title.hidden=true;};
    if (src) logo.src=src;
    else logo.removeAttribute('src');
    const summary = feature.querySelector('p');
    if (summary) describe(item,summary);
    preview(item);
    indicators();
    const paths = api.landscape(item,1920,true);
    const banner = new Image();
    const requested = active;
    banner.onload = () => {
      if (active===requested) feature.style.backgroundImage = 'url("'+banner.src+'")';
    };
    banner.onerror = () => {
      if (active!==requested) return;
      if (paths.length) banner.src = paths.shift();
      else feature.style.backgroundImage='none';
    };
    banner.src = paths.shift();
  };
  function syncPreview() {
    if (!visible()) stopClip();
    else if (!started) preview(slides[active]);
  }
  function addSlides(items) {
    recentTitles.push(...items.filter(x=>x.Type==='Movie' || x.Type==='Series'));
    if (!selection) return;
    const next=spotlightTitles.select(selection.rows,selection.library.concat(recentTitles),slides[active]);
    if (!next.length) return;
    if (feature) {
      // A delayed response must never replace a title under the viewer's cursor.
      active=Math.min(active,next.length-1);
      const split=next.length-active;
      slides.splice(0,slides.length,...next.slice(split),...next.slice(0,split));
    } else slides.push(...next);
    if (!feature) {
      feature=hero(spotlight,slides[0]);
      const info=feature.querySelector('.spot-info');
      feature.insertBefore(info.querySelector('.spot-logo'),info);
      feature.insertBefore(info.querySelector('h1'),info);
      const summary=info.querySelector('p');
      if (summary) info.insertBefore(el(info,'div','','spot-ratings'),summary);
      else info.hidden=true;
      const bar=el(feature,'div','','spot-controls');
      const frame=button(bar,'View details',()=>detail(slides[active]));
      frame.onkeydown=e=>{
        if (playing || e.defaultPrevented || (e.keyCode!==37 && e.keyCode!==39)) return;
        e.preventDefault();
        if (slides.length>1) draw(active+(e.keyCode===37?-1:1));
      };
      el(bar,'span','','slide-count');
      draw(0);
      main.addEventListener('stoppreview',()=>{
        stopClip();
        started=true;
        rotation=setTimeout(advance,9000);
      });
      main.addEventListener('scroll',syncPreview);
      document.addEventListener('visibilitychange',syncPreview);
      const observer=new MutationObserver(()=>{
        if (!main.isConnected || root.hidden) {
          stopClip();
          if (!historyStack.some(x=>x.node.contains(main)) && !main.isConnected) {
            observer.disconnect();
            document.removeEventListener('visibilitychange',syncPreview);
          }
        } else syncPreview();
      });
      observer.observe(root,{childList:true,attributes:true,attributeFilter:['hidden']});
    }
    indicators();
    feature.querySelector('.slide-count').hidden=slides.length<2;

  }
  const slots = sections.map(() => el(main,'section'));
  main.insertBefore(slots[3],slots[0]);
  let separated=false;
  async function libraryRows(views) {
    const queue=views.filter(v=>['movies','tvshows','mixed'].includes(v.CollectionType) ||
      (!v.CollectionType && ['CollectionFolder','UserView'].includes(v.Type)))
      .map(view=>({view,slot:el(main,'section')}));
    const available=()=>main.current() || historyStack.some(x=>x.node.contains(main));
    async function worker() {
      while (queue.length && available()) {
        const {view,slot}=queue.shift();
        const params=Object.assign({},options,{Limit:14,ParentId:view.Id,GroupItems:true});
        let list=[];
        for (const path of [user()+'/Items/Latest','/Items']) {
          if (!available()) return;
          try {
            const data=await api.list(path,path==='/Items' ? Object.assign({},params,{
              Recursive:true,UserId:api.uid,IncludeItemTypes:'Movie,Series',SortBy:'DateCreated',SortOrder:'Descending'
            }) : params);
            list=data.Items || data;
            if (Array.isArray(list) && list.length) break;
          } catch (_) { list=[]; }
        }
        if (!available() || !Array.isArray(list) || !list.length) continue;
        separated=true;
        if (slots[2].contains(document.activeElement)) {
          slots[2].addEventListener('focusout',()=>setTimeout(()=>{
            if (!slots[2].contains(document.activeElement)) slots[2].hidden=true;
          },0));
        } else slots[2].hidden=true;
        addSlides(list);
        cards(slot,list,t('Recently added')+' '+view.Name);
        if (!moved && main.current() && feature) feature.querySelector('button').focus();
      }
    }
    await Promise.all([worker(),worker()]);
  }
  const ids = new Set();
  let rendered = false;
  const initialFocus = document.activeElement;
  let moved = false;
  main.parentNode.addEventListener('focusin',()=>{ moved=true; },{once:true});
  function recommend(data) {
    if (!main.current() && !historyStack.some(x=>x.node.contains(main))) return;
    selection=data;
    addSlides([]);
    if (feature && !moved && main.current() && document.activeElement===initialFocus)
      feature.querySelector('button').focus();
  }
  const ready=new Promise(resolve=>{
    const fallback=setTimeout(()=>{
      recommend({rows:[],library:[]});
      resolve();
    },1800);
    function publish(data) {
      clearTimeout(fallback);
      recommend(data);
      resolve();
    }
    spotlightTitles.load(publish).then(publish);
  });
  await Promise.all(sections.map(async ([title,path,p],index) => {
    let items = [];
    const queries = [[path,Object.assign({},options,p,{Limit:14,Fields:'Overview,Genres,RemoteTrailers'})]];
    if (index===2) queries.push(['/Items',{
      UserId:api.uid,Recursive:true,IncludeItemTypes:'Movie,Episode,Series',SortBy:'DateCreated',
      SortOrder:'Descending',Fields:'Overview,Genres,RemoteTrailers',EnableUserData:true,Limit:16
    }]);
    if (index===0) queries.push(['/UserItems/Resume',{UserId:api.uid,MediaTypes:'Video',Limit:14}]);
    if (index===3) queries.push(['/UserViews',{UserId:api.uid}]);
    let failed = false;
    for (const [endpoint,params] of queries) {
      if (!main.isConnected && !historyStack.some(x=>x.node.contains(main))) return;
      try {
        const data = await api.list(endpoint,params);
        items = data.Items || data;
        failed = false;
        if (Array.isArray(items) && items.length) break;
      } catch (error) {
        failed = true;
        console.warn('Home row unavailable',title,error.status || 'network');
      }
    }
    if (failed && index===2 && main.current()) {
      el(slots[index],'h2',title);
      button(slots[index],'Retry',home);
    }
    if (!main.current() && !historyStack.some(x=>x.node.contains(main))) return;
    if (!Array.isArray(items)) return;
    if (index<2) items = items.filter(item=>{
      if (ids.has(item.Id)) return false;
      ids.add(item.Id);
      return true;
    });
    if (!items.length) return;
    loading.remove();
    if (index===2) addSlides(items);
    if (index===2 && separated) return;
    if (index===3) {
      if (t('Libraries')==='Libraries') title='My Media';
      libraryRows(items).catch(error=>console.warn('Library rows unavailable',error.name));
    }
    if (index<2 && family.kids()) {
      const existing = slots[0].querySelector('.row');
      const row = cards(slots[0],items,sections[0][0]);
      if (existing) {
        while (row.firstChild) existing.appendChild(row.firstChild);
        row.previousElementSibling.remove();
        row.remove();
      }
    } else cards(slots[index],items,title);
    rendered=true;
    if (!moved && main.current() && document.activeElement===initialFocus && feature)
      main.querySelector('button').focus();
  }));
  await ready;
  if (!main.current()) return;
  loading.remove();
  if (!feature && !rendered && !slots[2].children.length) {
    el(main,'p','No media loaded. Check your server connection or library access.');
    button(main,'Retry',home);
  }
  if (!moved && document.activeElement===initialFocus) main.querySelector('button').focus();
}
function search() {
  const main = screen('Search');
  const field = el(main,'input');
  field.placeholder = t('Movies and series');
  const run = () => { if (field.value.trim()) browse('Results',{SearchTerm:field.value.trim()},null,true); };
  field.onkeydown = e => { if (e.keyCode === 13) { e.preventDefault(); run(); } };
  el(main,'div');
  button(main,'Search',run);
  field.focus();
}
async function browse(title,filters,path,nested) {
  const main = screen(title,nested);
  let start = 0, order = 0, unseen = false, revision = 0;
  const modes = [['Name','SortName'],['Date added','DateCreated'],['Release date','PremiereDate'],['Rating','CommunityRating']];
  const toolbar = el(main,'div','','actions');
  const sort = button(toolbar,'',()=>{ order=(order+1)%modes.length; return reset(); });
  const filter = button(toolbar,'',()=>{ unseen=!unseen; return reset(); });
  button(toolbar,'Shuffle',async()=>{
    const serial = revision;
    const data = await api.list(user()+'/Items',Object.assign({},options,filters,{
      Recursive:true,IncludeItemTypes:filters.IncludeItemTypes==='Series'?'Episode':filters.IncludeItemTypes==='Movie'?'Movie':'Movie,Episode',
      SortBy:'Random',IsPlayed:unseen?false:undefined
    }));
    if (!main.current() || revision!==serial) return;
    if (!data.Items.length) return notice('No results');
    return detail(data.Items[0]);
  });
  function reset() {
    revision++;
    start=0;
    main.querySelectorAll('.grid,.empty').forEach(n=>n.remove());
    sort.textContent=t('Sort by')+' · '+t(modes[order][0]);
    filter.textContent=t(unseen?'Unplayed':'All');
    more.hidden=false;
    return load();
  }
  const more = button(main,'Load more',load);
  async function load() {
    const serial = revision;
    more.disabled = true;
    more.textContent = t('Loading…');
    try {
      const data = await api.list(path || user()+'/Items',Object.assign({},options,
        path ? {UserId:api.uid} : {Recursive:true,IncludeItemTypes:'Movie,Series',SortBy:'SortName'},filters,{StartIndex:start,SortBy:modes[order][1],SortOrder:order?'Descending':'Ascending',IsPlayed:unseen?false:undefined}));
      if (!main.current() || serial!==revision) return;
      const row = cards(main,data.Items);
      main.insertBefore(row,more);
      const count = data.unfilteredCount == null ? data.Items.length : data.unfilteredCount;
      start += count;
      more.hidden = !count || start >= data.TotalRecordCount;
      if (!main.querySelector('.card') && more.hidden) el(main,'p','No results','empty');
      else if (!row.firstChild && !more.hidden) { more.disabled=false; more.focus(); }
      else if (row.firstChild) row.firstChild.focus();
    } catch (e) { notice(e.message); }
    finally { if (serial===revision) { more.disabled = false; more.textContent = t('Load more'); } }
  }
  await reset();
}
async function detail(item,replace=false) {
  if (family.restricted()) {
    const view = generation;
    const safe = await family.allowed([item]);
    if (view!==generation) return;
    if (!safe.length) return notice('Restricted by parental controls');
  }
  const main = screen('',true);
  if (replace) historyStack.pop();
  main.dataset.item=item.Id;
  try {
    if(item.Type==='Series')return await shows.series(main,item);
    if(item.Type==='Season')return await shows.season(main,item);
    const box = hero(main,item);
    button(box,'Back',back).focus();
    {
      const full = replace ? item : await api.list(user()+'/Items/'+item.Id,{});
      if (!main.current()) return;
      const actions = el(box,'div','','actions');
      const primary = button(actions,'',() => play(full));
      const restart = button(actions,'Start over',() => play(full,true));
      function updatePlayButtons() {
        const resume = full.UserData && full.UserData.PlaybackPositionTicks>0;
        primary.textContent = t(resume ? 'Resume' : 'Play');
        restart.hidden = !resume;
        if (restart.hidden && document.activeElement===restart) primary.focus();
      }
      main.addEventListener('progresschange',updatePlayButtons);
      updatePlayButtons();
      primary.focus();
      item = full;
      if (!family.kids()) addTracks(main,full);
    }
    addActions(main,item);
    if (!family.restricted() && ['Movie','Episode','Video'].includes(item.Type)) styleTitle(main,box,item);
  } catch (e) { notice(e.message); }
}
let beforePlay, playingItem, tuningStatus;
function clearTuningStatus(){
  if(tuningStatus)tuningStatus.remove();
  tuningStatus=null;
}
function stop(completed=false) {
  if (!playing) return;
  playing = false;
  playSerial++;
  const item = playingItem;
  playingItem = null;
  clearTuningStatus();
  const position = player.currentTime;
  // A decoder or overlay failure must not leave the library hidden.
  try { window.channelStrip.close(); transport.close(); } catch (error) {
    console.warn('Player controls cleanup failed',error.name);
    const overlay=document.querySelector('.cinema');
    if (overlay) overlay.remove();
  }
  try { api.stop(); } catch (error) {
    console.warn('Playback cleanup failed',error.name);
    player.pause();
    player.removeAttribute('src');
  } finally {
    root.hidden=false;
    player.hidden=true;
  }
  player.classList.remove('preview');
  player.onclick=null;
  const main = beforePlay && beforePlay.closest('main');
  if (item && item.Type!=='TvChannel' && !item.IsLive &&
      (completed || (position>0 && Number.isFinite(position)))) {
    const data = item.UserData || (item.UserData={});
    data.PlaybackPositionTicks = completed ? 0 : Math.round(position*10000000);
    data.PlayedPercentage = completed ? 100 : 100*data.PlaybackPositionTicks/(item.RunTimeTicks || Infinity);
    data.Played = completed;
    refreshCards(item);
    if (main && main.dataset.item===item.Id) main.dispatchEvent(new Event('progresschange'));
  }
  restorePlaybackFocus(beforePlay);
}
async function play(item,restart=false,preview=false,startTicks=null) {
  if (playing) return;
  cancelNext();
  playing = true;
  playingItem = item;
  beforePlay = document.activeElement;
  root.hidden = !preview;
  player.classList.toggle('preview',preview);
  if (preview) {
    notice('OK · Full screen    Back · Stop preview');
    player.onclick = expandPreview;
  }
  player.hidden = false;
  player.focus();
  const session = ++playSerial;
  const source = restart || startTicks!=null ? Object.assign({},item,{UserData:{PlaybackPositionTicks:startTicks || 0}}) : item;
  transport.open(item);
  if(!preview && (item.IsLive || item.Type==='TvChannel')){
    tuningStatus=el(document.body,'div','','tuning-status');
    tuningStatus.setAttribute('role','status');
    tuningStatus.textContent=[item.ChannelNumber || item.Number,item.Name,t('Loading…')].filter(Boolean).join(' · ');
  }
  try { await api.play(source,player,error => {
    if (session !== playSerial) return;
    stop(!error);
    if (error) return notice(error.message);
    if (!item.IsLive) offerNext(item);
  });
    if(session===playSerial)clearTuningStatus();
  }
  catch (e) { if (session === playSerial) { stop(); notice(e.message); } }
}
function expandPreview() {
  player.classList.remove('preview');
  root.hidden = true;
  player.onclick = null;
  player.focus();
  notice('');
}
// A TV wheel sends vertical ticks even when pointed at a horizontal list.
root.addEventListener('wheel',e=>{
  if(playing || e.ctrlKey || !e.deltaY || e.deltaX || e.defaultPrevented)return;
  const row=e.target.closest('.row, nav, .tvGuideRow');
  if(!row || row.scrollWidth<=row.clientWidth)return;
  const old=row.scrollLeft;
  const card=row.querySelector('button');
  row.scrollLeft+=Math.sign(e.deltaY)*(card && card.offsetWidth || 160);
  if(row.scrollLeft!==old)e.preventDefault();
},{passive:false});
// Only physical pointer movement should take focus back from the D-pad.
let pointerX, pointerY;
root.addEventListener('mousemove',e=>{
  if (pointerX===e.clientX && pointerY===e.clientY) return;
  pointerX=e.clientX;
  pointerY=e.clientY;
  if (playing || e.buttons || countdown) return;
  const target=e.target.closest('button');
  if (target && target!==document.activeElement && usable(target))
    target.focus({preventScroll:true});
});
root.addEventListener('click',e=>{
  const target=e.target.closest('button');
  if (!playing && target && usable(target)) target.focus({preventScroll:true});
},true);
document.addEventListener('keydown',e => {
  if (e.defaultPrevented) return;
  const k = e.keyCode;
  if (e.repeat && (k===461 || k===27 || (k===13 && (playing || e.target.tagName==='BUTTON')))) { e.preventDefault(); return; }
  if (playing && window.channelStrip.handle(k,e.repeat)) { e.preventDefault(); return; }
  if ([461,27].includes(k)) {
    e.preventDefault();
    if (playing && transport.handle(k)) return;
    return back();
  }
  if (playing && transport.handle(k)) { e.preventDefault(); return; }
  if (playing) {
    const seekKey=k===37 || k===39 || k===412 || k===417;
    if (!seekKey && ![13,415,19,413,10252].includes(k)) return;
    e.preventDefault();
    if (k===13 && player.classList.contains('preview')) return expandPreview();
    if (k === 413) return stop();
    if (seekKey && (playingItem.IsLive || playingItem.Type==='TvChannel')) return;
    if (seekKey) player.currentTime = Math.max(0,player.currentTime+((k===37 || k===412)?-10:30));
    else if (k === 415 || (k !== 19 && player.paused)) player.play().catch(err => notice(err.message));
    else player.pause();
    return;
  }
  if (k===13 && e.target.tagName==='BUTTON') {
    e.preventDefault();
    if (usable(e.target)) e.target.click();
    return;
  }
  if (e.target.tagName==='SELECT' && k!==37 && k!==39) return;
  if (k < 37 || k > 40) return;
  const current = document.activeElement;
  if (current.tagName === 'INPUT' && ((k===37 && current.selectionStart !== 0) || (k===39 && current.selectionEnd !== current.value.length))) return;
  e.preventDefault();
  if (current===document.body || !usable(current)) return restorePlaybackFocus(null);
  if (current.closest('.spot-controls') && (k===38 || k===40)) {
    const target=firstUsable(k===38 ? 'nav button' : 'main section:not([hidden]) .row button');
    if (target) { target.focus(); target.scrollIntoView({block:'nearest',inline:'nearest'}); }
    return;
  }
  const rect = n => n.getBoundingClientRect();
  const a = rect(current);
  let best, score = Infinity;
  const horizontal = k===37 || k===39;
  if (horizontal && current.classList.contains('card') && current.closest('.row')) {
    const direction=k===37 ? 'previousElementSibling' : 'nextElementSibling';
    let sibling=current[direction];
    while (sibling && (!sibling.matches('button,input,select') || !usable(sibling)))
      sibling=sibling[direction];
    if (sibling) { sibling.focus(); sibling.scrollIntoView({block:'nearest',inline:'nearest'}); }
    return;
  }
  document.querySelectorAll('button:enabled,input:enabled,select:enabled').forEach(n => {
    const b = rect(n);
    if (!b.width || !b.height || n === current || !usable(n)) return;
    const dx = (b.left+b.right-a.left-a.right)/2;
    const dy = (b.top+b.bottom-a.top-a.bottom)/2;
    if ([ -dx,-dy,dx,dy ][k-37] <= 0) return;
    if (horizontal && !!current.closest('nav') !== !!n.closest('nav')) return;
    if (horizontal && Math.abs(dy)>Math.max(a.height,b.height)/2) return;
    if (!horizontal && (Math.abs(dy)<18 || current.closest('nav'))) return;
    if (!horizontal && !!current.closest('nav') !== !!n.closest('nav')) return;
    const value = horizontal ? Math.abs(dx)+Math.abs(dy)*4 : Math.abs(dy)+Math.abs(dx)*2;
    if (value < score) { score = value; best = n; }
  });
  if (!best && k===38 && !current.closest('nav')) best = firstUsable('nav button');
  if (!best && k===40 && current.closest('nav')) best = firstUsable('main input,main button,main select');
  if (best) { best.focus(); best.scrollIntoView({block:'nearest',inline:'nearest'}); }
});
document.addEventListener('visibilitychange',() => { if (document.hidden && playing) player.pause(); });
window.addEventListener('DOMContentLoaded',startApp);
async function startApp(){
  root.textContent='';
  const panel=el(el(root,'div','','login'),'form');
  panel.onsubmit=e=>e.preventDefault();
  logo(panel);
  const status=el(panel,'p','Connecting…');
  status.setAttribute('role','status');
  let restored;
  try { restored=await api.restore(); }
  catch(_){
    if(!panel.isConnected)return;
    status.textContent=t('Unable to connect to server');
    button(panel,'Retry',startApp).focus();
    button(panel,'Sign in',()=>login());
    return;
  }
  if(!panel.isConnected)return;
  if(!restored)return login();
  const start = async () => {
    if (!await accessCheck()) return;
    if (family.kids() || family.pin()) return home();
    return profileStartup();
  };
  if (family.pin() && localStorage.getItem('spesh.lg.profileActive')) return unlockStartup(start);
  return start();
}
