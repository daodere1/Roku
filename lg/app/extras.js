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
    section(translate('Local trailers'),() => api.list(path + '/LocalTrailers',{UserId:uid}),play);
    section(translate('Extras'),() => api.list(path + '/SpecialFeatures',{UserId:uid}),play);
    section(translate('Cast'),async () => {
      const info = item.People ? item : await api.list(path,{UserId:uid,Fields:'People'});
      return (info.People || []).filter(p => !p.Type || p.Type === 'Actor' || p.Type === 'GuestStar');
    },person => browse(person.Name,{PersonIds:person.Id},null,true));
    section(translate('Similar'),() => api.list(path + '/Similar',{UserId:uid,Limit:12}),detail);
    return Promise.all(tasks);
  };
})();
