(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);

  function categories(title, parent) {
    const main = screen(title, !!parent);
    const row = el(main, 'div', '', 'media-actions');
    function add(label, type, id) {
      return button(row, label, () => browseMedia(label, type, id));
    }
    add(translate('Albums'), 'MusicAlbum', parent).focus();
    add(translate('Songs'), 'Audio', parent);
    add(translate('Playlists'), 'Playlist');
    if (!parent) {
      add(translate('Photos'), 'Photo');
      add(translate('Music videos'), 'MusicVideo');
    }
  }

  window.openMedia = () => categories(translate('Media'));
  window.openMediaFolder = item => {
    switch (String(item.CollectionType).toLowerCase()) {
      case 'music': return categories(item.Name, item.Id);
      case 'photos':
      case 'homevideos': return browseMedia(item.Name, 'Photo,Video', item.Id);
      case 'musicvideos': return browseMedia(item.Name, 'MusicVideo,Video', item.Id);
      default: return false;
    }
  };

  function label(item) {
    const artist = (item.Artists || []).join(', ') || item.AlbumArtist;
    return [item.Name || translate('Untitled'), artist].filter(Boolean).join(' · ');
  }

  function browseMedia(title, types, parent, source) {
    const main = screen(title, true);
    const status = el(main, 'p', translate('Loading…'));
    const grid = el(main, 'div', '', 'media-list');
    const items = [];
    const playlist = source === 'Playlist';
    const path = playlist ? '/Playlists/' + parent + '/Items' : '/Users/' + api.uid + '/Items';
    const more = button(main, translate('Load more'), load);
    let offset = 0;
    async function load() {
      more.hidden = true;
      status.textContent = translate('Loading…');
      const query = { StartIndex: offset, Limit: 60, UserId: api.uid };
      if (!playlist) {
        query.Recursive = true;
        query.IncludeItemTypes = types;
        query.SortBy = source === 'MusicAlbum'
          ? 'ParentIndexNumber,IndexNumber,SortName' : 'SortName';
        if (parent) query.ParentId = parent;
      }
      let result;
      try {
        result = await api.list(path, query);
      } catch (error) {
        if (!main.isConnected) return;
        status.textContent = error.message || translate('Could not load media.');
        more.textContent = translate('Retry');
        more.hidden = false;
        more.focus();
        return;
      }
      const page = result.Items || [];
      offset += page.length;
      let first;
      page.forEach(item => {
        const index = items.length;
        items.push(item);
        const node = button(grid, label(item), () => {
          switch (item.Type) {
            case 'MusicAlbum': return browseMedia(item.Name, 'Audio', item.Id, item.Type);
            case 'Playlist': return browseMedia(item.Name, '', item.Id, item.Type);
            case 'Photo':
            case 'Audio': {
              const queue = items.filter(entry => entry.Type === item.Type);
              return present(queue, queue.indexOf(items[index]));
            }
            default:
              if (item.MediaType === 'Video' || ['Video','MusicVideo','Movie','Episode'].includes(item.Type)) return play(item);
              notice(translate('Unsupported playlist item.'));
          }
        });
        if (!first) first = node;
      });
      status.textContent = items.length ? '' : translate('No items found.');
      more.textContent = translate('Load more');
      more.hidden = !page.length || offset >= (result.TotalRecordCount == null ? Infinity : result.TotalRecordCount);
      if (first && main.isConnected) first.focus();
    }
    return load();
  }

  function present(queue, index) {
    const photos = queue[index].Type === 'Photo';
    const session = api.session && api.session();
    if (!session) return notice(translate('Media session unavailable.'));
    const main = screen(photos ? translate('Slideshow') : translate('Now playing'), true);
    const caption = el(main, 'p');
    const controls = el(main, 'div', '', 'media-actions');
    button(controls, translate('Previous'), () => step(-1));
    const toggle = button(controls, translate('Pause'), pause);
    button(controls, translate('Next'), () => step(1));
    button(controls, translate('Stop'), back);
    toggle.focus();
    const media = el(main, photos ? 'img' : 'audio', '', 'media-stage');
    let timer, paused = false, disposed = false;
    let activeId, progress;
    function report(event) {
      if (!activeId) return;
      const body = {ItemId: activeId, PositionTicks: Math.round((media.currentTime || 0) * 1e7),
        IsPaused: media.paused, CanSeek: false};
      api.post('/Sessions/Playing' + event, body).catch(() => {});
    }
    function stopped() {
      clearInterval(progress);
      report('/Stopped');
      activeId = null;
    }
    if (!photos) {
      media.onplaying = () => {
        if (disposed || !main.isConnected) return;
        if (activeId) return report('/Progress');
        activeId = queue[index].Id;
        report('');
        progress = setInterval(() => { if (!media.paused) report('/Progress'); }, 10000);
      };
      media.onpause = () => report('/Progress');
    }
    function cleanup() {
      stopped();
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      window.removeEventListener('pagehide', cleanup);
      clearInterval(timer);
      media.onerror = media.onended = null;
      if (!photos) media.pause();
      media.removeAttribute('src');
      if (!photos) media.load();
    }
    const observer = new MutationObserver(() => { if (!main.isConnected) cleanup(); });
    observer.observe(document.body, {childList:true, subtree:true});
    window.addEventListener('pagehide', cleanup);

    function setPaused(value) {
      paused = value;
      toggle.textContent = translate(value ? 'Play' : 'Pause');
      clearInterval(timer);
      if (photos) {
        if (!paused && queue.length > 1) timer = setInterval(() => step(1), 6000);
      } else if (paused) media.pause();
      else Promise.resolve(media.play()).catch(error => {
        if (!disposed && error.name !== 'AbortError') failed();
      });
    }
    function pause() { setPaused(!paused); }
    function failed() {
      if (disposed || !main.isConnected) return;
      stopped();
      setPaused(true);
      notice(photos ? translate('Could not display photo.') : translate('Could not play song.'));
    }
    function step(delta) {
      if (disposed || !main.isConnected) return;
      stopped();
      index = (index + delta + queue.length) % queue.length;
      const item = queue[index];
      caption.textContent = (index + 1) + ' / ' + queue.length + '  ·  ' + label(item);
      const id = encodeURIComponent(item.Id);
      const path = photos ? '/Items/' + id + '/Images/Primary?maxWidth=1920'
        : '/Audio/' + id + '/stream.mp3?AudioCodec=mp3&AudioBitRate=320000';
      media.src = session.base + path + '&api_key=' + encodeURIComponent(session.token);
      setPaused(photos && paused);
    }
    media.onerror = failed;
    if (!photos) media.onended = () => {
      stopped();
      if (index + 1 < queue.length) step(1);
      else setPaused(true);
    };
    step(0);
  }
})();
