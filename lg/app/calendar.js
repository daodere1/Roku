'use strict';
(function () {
  const translate = typeof window !== 'undefined' && window.t || (value => value);
  const labels = ['TV','Movies','Library'];
  const releases = {digitalRelease:translate('Digital release'), physicalRelease:translate('Physical release'), inCinemas:translate('In cinemas')};
  const zone = new Intl.DateTimeFormat('en-GB', {timeZone:'America/New_York',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZoneName:'short'});
  function eastern(date) {
    const p = {};
    zone.formatToParts(date).forEach(part => p[part.type] = part.value);
    return [p.year+'-'+p.month+'-'+p.day, p.hour+':'+p.minute, p.timeZoneName];
  }
  function shift(day,n) {
    return new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  }
  async function load(index,start,end) {
    const library = index === 2;
    const result = library ? await api.list('/Items',{
      UserId:api.uid, IncludeItemTypes:'Movie,Episode', Recursive:true,
      MinPremiereDate:start+'T00:00:00Z', MaxPremiereDate:end+'T23:59:59Z',
      SortBy:'PremiereDate', SortOrder:'Ascending', Limit:1000, EnableTotalRecordCount:false,
      Fields:'PremiereDate,SeriesName,Overview,ProviderIds,ParentBackdropItemId,ParentBackdropImageTags'
    }) : await api.list('/Moonfin/Seerr/'+(index ? 'Radarr':'Sonarr')+'/Calendar',
      {start:shift(start,-1),end:shift(end,1)});
    const items = library ? result.Items : result;
    if (!Array.isArray(items)) throw Error();
    const rows = [];
    for (const item of items) {
      if (!item || item.IsVirtualItem || item.IsMissing || item.LocationType === 'Virtual') continue;
      const tv = library ? item.Type === 'Episode' : index === 0;
      const title = library ? item.SeriesName || item.Name : tv ? item.series && item.series.title : item.title;
      if (!title) continue;
      const episode = tv && String(item.moonfinEpisodeId || '').trim();
      const id = episode || String(item.moonfinItemId || '').trim();
      const local = library ? item : id ? {Id:id,Name:title,Type:episode?'Episode':tv?'Series':'Movie'} : null;
      const season = library ? item.ParentIndexNumber : item.seasonNumber;
      const number = library ? item.IndexNumber : item.episodeNumber;
      function add(iso,info,timed) {
        if (!/^\d{4}-\d\d-\d\d/.test(iso)) return;
        let day = iso.slice(0,10), time = '99:99', clock = translate('Time unavailable');
        if (timed) {
          const date = new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : iso+'Z');
          if (!isFinite(date)) return;
          const parts = eastern(date);
          day = parts[0]; time = parts[1]; clock = time+' '+parts[2];
        }
        if (day < start || day >= end) return;
        const key = title.toLowerCase()+'|'+(tv && number != null ? [season,number].join('|') : day+'|'+info);
        rows.push({day,key,title,tv,local,info,clock,sort:day+time,library});
      }
      if (library) add(item.PremiereDate, (tv ? item.Name+' · ' : '')+translate('Library'));
      else if (tv) {
        const timed = /T\d\d:\d\d/.test(item.airDateUtc);
        add(timed ? item.airDateUtc : item.airDate,translate('S{0} · E{1}').replace('{0}',season).replace('{1}',number)+' · '+(item.title || ''),timed);
      } else Object.keys(releases).forEach(k => add(item[k],releases[k]));
    }
    return rows;
  }

  window.openCalendar = function () {
    const main = screen(translate('Calendar'));
    const controls = el(main,'div','','row calendar-controls');
    const status = el(main,'p','','calendar-status');
    const agenda = el(main,'section','','calendar-agenda');
    let filter = 'All', revision = 0, groups, states, start, dirty = false;
    const filters = ['All'].concat(labels).map(label => button(controls,translate(label),() => {
      filter = label;
      draw();
    }));
    button(controls,translate('Refresh'),refresh);
    function draw() {
      if (!main.current()) { dirty = true; return; }
      dirty = false;
      const focused = document.activeElement;
      const key = agenda.contains(focused) && focused.dataset.entry;
      const entries = new Map();
      groups.forEach((group,i) => {
        if (filter === 'Library' && i !== 2) return;
        group.forEach(row => {
          if ((filter === 'TV' && !row.tv) || (filter === 'Movies' && row.tv)) return;
          const prior = entries.get(row.key);
          if (!prior) entries.set(row.key,Object.assign({},row));
          else if (row.local && (!prior.local || row.local.Type === 'Episode')) prior.local = row.local;
        });
      });
      filters.forEach((b,i) => b.setAttribute('aria-pressed',String(labels.indexOf(filter)+1 === i)));
      status.textContent = start+' – '+shift(start,89)+' · '+translate('Eastern time · {0} events').replace('{0}',entries.size)+' · '+
        labels.map((label,i) => translate(label)+' '+(states[i] == null ? translate('loading…') : states[i])).join(' · ');
      agenda.textContent = '';
      let day, restore;
      Array.from(entries.values()).sort((a,b) => a.sort.localeCompare(b.sort)).forEach(row => {
        if (day !== row.day) el(agenda,'h2',day = row.day);
        const local = row.local;
        const badge = local ? local.Type === 'Series' ? translate('Series available') : translate('Available') : '';
        const title = [row.clock,row.title,row.info,badge].filter(Boolean).join(' · ');
        const b = button(el(agenda,'div'),title,async () => {
          if (!local) return notice(translate('Unavailable in library'));
          const version = revision;
          let item = local;
          if (!row.library) {
            try { item = await api.list('/Users/'+api.uid+'/Items/'+encodeURIComponent(local.Id)); }
            catch (_) {
              if (version === revision && main.current()) notice(translate('Unavailable in library'));
              return;
            }
          }
          if (version === revision && main.current() && item && item.Id) return detail(item);
        });
        b.dataset.entry = row.key;
        if (key === row.key) restore = b;
      });
      if (!entries.size) el(agenda,'p',states.includes(null) ? translate('Loading…') : translate('No events'));
      if (key) (restore || filters[0]).focus();
    }
    // Back restores the original screen and focuses its saved button.
    main.addEventListener('focusin',() => { if (dirty) draw(); });
    function refresh() {
      const version = ++revision;
      start = eastern(new Date())[0];
      groups = [[],[],[]];
      states = labels.map(() => null);
      draw();
      return Promise.all(labels.map(async (_,i) => {
        let rows;
        try { rows = await load(i,start,shift(start,90)); } catch (_) { rows = null; }
        if (version !== revision) return;
        groups[i] = rows || [];
        states[i] = rows ? String(rows.length) : translate('unavailable');
        draw();
      }));
    }
    filters[0].focus();
    return refresh();
  };
})();
