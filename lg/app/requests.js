(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);
  const base = '/Moonfin/Seerr/Api/';
  const statuses = ['', 'Unknown', 'Pending', 'Processing', 'Partially available', 'Available', 'Deleted'];
  const requestStates = ['', 'Pending', 'Approved', 'Declined', 'Failed', 'Completed'];
  function numeric(value) {
    const n = Number(value);
    return /^\d+$/.test(String(value)) && Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  async function get(path, params) {
    const data = await api.list(base + path, params);
    const encoded = data && (data.FileContents || data.fileContents);
    if (!encoded) return data;
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0))));
  }
  function title(item) {
    const year = (item.releaseDate || item.firstAirDate || '').slice(0, 4);
    return (item.title || item.name || '') + (year ? ' (' + year + ')' : '');
  }
  function browse(network, name) {
    const main = screen(network ? name || 'TV network' : 'Requests', !!network);
    const panel = el(main, 'section', '', 'requests');
    const bar = el(panel, 'div');
    let serial = 0;
    if (network) button(bar, 'Back', back);
    else {
      const input = el(bar, 'input');
      input.placeholder = translate('Movies and TV shows');
      input.setAttribute('aria-label', 'Search Seerr');
      function search() {
        const query = input.value.trim();
        if (query) return load('Search results', 'search', {query});
        input.focus();
      }
      input.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          search();
        }
      };
      button(bar, 'Search Seerr', search);
      for (const [label, path] of [
        ['Requests','request'], ['Trending','discover/trending'], ['Movies','discover/movies'],
        ['TV','discover/tv'], ['Upcoming movies','discover/movies/upcoming'],
        ['Upcoming TV','discover/tv/upcoming'], ['Watchlist','discover/watchlist']
      ]) button(bar, label, () => load(label, path, {}));
    }
    const list = el(panel, 'div');
    async function load(label, path, options, page = 1) {
      const ticket = ++serial;
      const requests = path === 'request';
      const params = requests ? {take:20, skip:(page-1)*20, sort:'modified', filter:'all'} :
        Object.assign({page}, options);
      const reload = () => load(label, path, options, page);
      list.textContent = '';
      const heading = el(list, 'h2', label + ' · Page ' + page);
      const message = el(list, 'p', 'Loading…');
      try {
        const data = await get(path, params);
        if (ticket !== serial) return;
        const rows = Array.isArray(data) ? data : data.results;
        if (!Array.isArray(rows)) throw Error('Unexpected Seerr response');
        const pages = data.totalPages || (data.pageInfo && data.pageInfo.pages);
        message.textContent = '';
        const grid = el(list, 'div', '', 'request-grid');
        const missing = [];
        for (const row of rows) {
          const media = row.media || row;
          const type = media.mediaType || row.mediaType ||
            (path.startsWith('discover/tv') ? 'tv' : path.startsWith('discover/movies') ? 'movie' : '');
          const id = numeric(media.tmdbId || row.tmdbId || (!requests && media.id));
          if (!id || !['movie','tv'].includes(type)) continue;
          const prefix = type === 'tv' ? 'TV · ' : 'Movie · ';
          const suffix = requests ? ' · ' + (row.is4k ? '4K' : 'HD') + ' · ' +
            (requestStates[row.status] || 'Requested') : '';
          const update = value => { node.textContent = prefix + (title(value) || 'TMDB ' + id) + suffix; };
          const node = button(grid, '', () => detail(type, id, requests ? row : null, reload));
          update(media);
          if (!media.title && !media.name) missing.push(async () => {
            const value = await get(type + '/' + id);
            if (ticket === serial) update(value);
          });
        }
        if (!grid.firstChild) message.textContent = translate('No results.');
        const pager = el(list, 'div');
        if (page > 1) button(pager, 'Previous', () => load(label, path, options, page-1));
        if (pages ? page < pages : rows.length === 20)
          button(pager, 'Next', () => load(label, path, options, page+1));
        if (panel.isConnected && !bar.contains(document.activeElement))
          (grid.firstChild || pager.firstChild || bar.firstChild).focus();
        // Request summaries often omit titles. Limit concurrent detail lookups.
        async function worker() {
          while (missing.length && ticket === serial && panel.isConnected) {
            try { await missing.shift()(); } catch (_) { /* Keep the TMDB label. */ }
          }
        }
        for (let i = 0; i < 4; i++) worker();
      } catch (err) {
        if (ticket !== serial) return;
        message.textContent = translate('Could not load Seerr. ') + err.message;
        button(list, 'Retry', reload);
      }
    }
    return network ? load('TV shows','discover/tv',{network}) : load('Requests','request',{});
  }

  function advanced(panel,type,is4k) {
    const fields = {};
    const service = 'service/' + (type==='tv'?'sonarr':'radarr');
    const container = el(panel,'div');
    const quality = is4k?'4K':'HD';
    let ticket = 0;
    const choose = button(container,quality+' · '+translate('Advanced options'),async () => {
      const run = ++ticket;
      const servers = await get(service);
      if (!container.isConnected || run!==ticket) return;
      choices.textContent = '';
      const reset = button(choices,'Server defaults',()=>{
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
          group('Quality profile','profileId',data.profiles,'name','id');
          group('Root folder','rootFolder',data.rootFolders,'path','path');
          choose.focus();
        });
      }
    });
    const choices = el(container,'div');
    return fields;
  }

  async function detail(mediaType, mediaId, request, reload) {
    const panel = el(screen('Seerr', true), 'section', '', 'requests');
    button(panel, 'Back', back).focus();
    const message = el(panel, 'p', 'Loading…');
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
      el(panel, 'h2', title(item));
      const info = item.mediaInfo || {};
      el(panel, 'p', 'HD · ' + (statuses[info.status] || 'Not requested') +
        '    4K · ' + (statuses[info.status4k] || 'Not requested'));
      let watched = !!item.onUserWatchlist;
      const watchLabel = () => watched ? 'Remove from watchlist' : 'Add to watchlist';
      const watch = button(panel, watchLabel(), () => change(() => watched ?
        api.remove(base + 'watchlist/' + mediaId + '?mediaType=' + mediaType) :
        api.post(base + 'watchlist', {tmdbId:mediaId, mediaType}), 'Watchlist updated', () => {
          watched = !watched;
          watch.textContent = translate(watchLabel());
          reload();
        }));
      watch.focus();
      if (request && numeric(request.id) && Number(request.status) === 1)
        button(panel, 'Cancel pending request', () => {
          if (window.confirm(translate('Cancel this pending request?')))
            return change(() => api.remove(base + 'request/' + numeric(request.id)), 'Request cancelled', finish);
        });
      const selected = new Set();
      if (mediaType === 'tv') {
        const hint = el(panel, 'h3', 'All seasons');
        const group = el(panel, 'div');
        for (const season of item.seasons || []) {
          const n = numeric(season.seasonNumber);
          if (!n) continue;
          const toggle = button(group, 'Season ' + n, () => {
            if (busy) return;
            if (selected.has(n)) selected.delete(n);
            else selected.add(n);
            toggle.setAttribute('aria-pressed', String(selected.has(n)));
            hint.textContent = selected.size ? 'Selected seasons · ' + Array.from(selected).join(', ') : 'All seasons';
          });
          toggle.setAttribute('aria-pressed','false');
        }
      }
      for (const is4k of [false,true]) {
        const status = Number(is4k ? info.status4k : info.status);
        if (status === 5 || (mediaType === 'movie' && [2,3].includes(status))) continue;
        const quality = is4k ? '4K' : 'HD';
        const overrides = advanced(panel,mediaType,is4k);
        button(panel, 'Request ' + quality, () => {
          const body = Object.assign({mediaType, mediaId, is4k},overrides);
          if (mediaType === 'tv') body.seasons = selected.size ? Array.from(selected).sort((a,b) => a-b) : 'all';
          const scope = body.seasons ? ' · Seasons ' + body.seasons : '';
          if (window.confirm('Request ' + title(item) + ' in ' + quality + scope + '?'))
            return change(() => api.post(base + 'request', body), 'Request submitted', finish);
        });
      }
      el(panel, 'p', item.overview);
    } catch (err) { message.textContent = translate('Could not load details. ') + err.message; }
  }
  window.openRequests = () => browse();
  window.openNetwork = (id, name) => numeric(id) ? browse(numeric(id), name) : notice('Invalid network ID');
})();
