(function () {
  'use strict';

  const key = 'spesh.lg.session';
  const ticks = 10000000;
  const device = localStorage.getItem(key + '.device') ||
    'lg-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  localStorage.setItem(key + '.device', device);
  let session = null;
  let active = null;

  function url(s, path, params) {
    const query = [];
    Object.keys(params || {}).forEach(k => {
      if (params[k] != null) query.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    return s.base + '/' + path.replace(/^\/+/, '') +
      (query.length ? (path.includes('?') ? '&' : '?') + query.join('&') : '');
  }

  async function request(s, path, params, body) {
    if (!s) throw new Error('Sign in to Jellyfin first');
    const headers = {
      Authorization: 'MediaBrowser Client="SpeshTV", Device="LG webOS", DeviceId="' +
        device + '", Version="0.1.0"' + (s.token ? ', Token="' + s.token + '"' : '')
    };
    const options = { headers };
    if (body !== undefined) {
      options.method = 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const controller = new AbortController();
    options.signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response;
    try { response = await fetch(url(s, path, params), options); }
    finally { clearTimeout(timeout); }
    if (!response.ok) {
      const error = new Error('Jellyfin returned HTTP ' + response.status);
      error.status = response.status;
      throw error;
    }
    if (response.status !== 204 && body !== null) return response.json();
  }

  async function login(server, user, password) {
    const base = server.trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/i.test(base)) throw new Error('Enter an HTTP or HTTPS server URL');
    const result = await request({ base }, '/Users/AuthenticateByName', null, {
      Username: user, Pw: password
    });
    if (!result.AccessToken || !result.User || !result.User.Id) throw new Error('Invalid Jellyfin login response');
    stop();
    session = { base, token: result.AccessToken, uid: result.User.Id };
    localStorage.setItem(key, JSON.stringify(session));
    return result.User;
  }

  async function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || !saved.base || !saved.token || !saved.uid) return false;
      const user = await request(saved, '/Users/Me');
      if (user.Id !== saved.uid) return false;
      session = saved;
      return true;
    } catch (error) {
      if (error.status === 401 || error instanceof SyntaxError) localStorage.removeItem(key);
      return false;
    }
  }

  async function logout() {
    const old = session;
    const finished = stop();
    session = null;
    localStorage.removeItem(key);
    await finished;
    if (old) await request(old, '/Sessions/Logout', null, null).catch(() => {});
  }

  function artwork(item, width, backdrop) {
    if (!session || !item) return '';
    let id = item.Id;
    let type = 'Primary';
    let tag = item.ImageTags && item.ImageTags.Primary;
    if (backdrop && item.BackdropImageTags && item.BackdropImageTags.length) {
      type = 'Backdrop/0';
      tag = item.BackdropImageTags[0];
    } else if (backdrop && item.ParentBackdropItemId) {
      type = 'Backdrop/0';
      id = item.ParentBackdropItemId;
      tag = item.ParentBackdropImageTags && item.ParentBackdropImageTags[0];
    } else if (!tag && (item.SeriesId || item.ParentPrimaryImageItemId)) {
      id = item.SeriesId || item.ParentPrimaryImageItemId;
      tag = item.SeriesPrimaryImageTag || item.ParentPrimaryImageTag;
    }
    return url(session, '/Items/' + id + '/Images/' + type, { maxWidth: width, tag, quality: 90 });
  }

  function stop() {
    if (active) return active.finish(false);
  }

  function play(item, video, endedCallback) {
    stop();
    const s = session;
    if (!s) return Promise.reject(new Error('Sign in to Jellyfin first'));
    const source = item.MediaSources && item.MediaSources[0];
    const info = {
      ItemId: item.Id, MediaSourceId: source && source.Id || item.Id,
      PlaySessionId: Date.now().toString(16) + Math.random().toString(16).slice(2),
      CanSeek: true, PlayMethod: 'DirectPlay'
    };
    let position = item.UserData && item.UserData.PlaybackPositionTicks || 0;
    let started = false, ready = false, fallback = false, timer, hls;
    let pending = Promise.resolve();
    const listeners = [];
    const player = { finish };
    active = player;
    let resolve, reject;
    const playback = new Promise((ok, fail) => { resolve = ok; reject = fail; });

    function on(event, handler) {
      listeners.push([event, handler]);
      video.addEventListener(event, handler);
    }

    function report(path, complete) {
      if (ready && Number.isFinite(video.currentTime)) position = Math.round(video.currentTime * ticks);
      if (complete) position = item.RunTimeTicks || (Number.isFinite(video.duration) && Math.round(video.duration * ticks)) || position;
      const body = Object.assign({}, info, { PositionTicks: position, IsPaused: video.paused, IsMuted: video.muted });
      pending = pending.then(() => request(s, '/Sessions/Playing' + path, null, body)).catch(() => {});
    }

    function progress() {
      if (started && ready) report('/Progress');
    }

    function finish(complete, error) {
      if (active !== player) return;
      active = null;
      clearInterval(timer);
      listeners.forEach(pair => video.removeEventListener(pair[0], pair[1]));
      if (started) report('/Stopped', complete);
      if (hls) hls.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (error && started) endedCallback(error);
      else if (error) reject(error);
      else resolve();
      if (complete && endedCallback) endedCallback();
      return pending;
    }

    function failed(error) {
      if (active !== player) return;
      if (fallback || (error && error.name === 'NotAllowedError')) {
        finish(false, error instanceof Error ? error : new Error('Unable to play this video'));
        return;
      }
      fallback = true;
      ready = false;
      info.PlayMethod = 'Transcode';
      loadSource();
    }

    function loadSource() {
      const attempt = fallback;
      const params = {
        api_key: s.token, DeviceId: device, MediaSourceId: info.MediaSourceId,
        PlaySessionId: info.PlaySessionId
      };
      const path = '/Videos/' + item.Id;
      const src = fallback
        ? url(s, path + '/master.m3u8', Object.assign(params, {
            VideoCodec: 'h264', AudioCodec: 'aac', MaxAudioChannels: 2,
            VideoBitRate: 12000000, AudioBitRate: 192000, SegmentContainer: 'ts',
            AllowVideoStreamCopy: false, AllowAudioStreamCopy: false
          }))
        : url(s, path + '/stream', Object.assign(params, { Static: true }));
      function start() {
        if (active !== player || attempt !== fallback) return;
        try {
          Promise.resolve(video.play()).catch(error => {
            if (attempt === fallback) failed(error);
          });
        } catch (error) { failed(error); }
      }
      if (fallback && !video.canPlayType('application/vnd.apple.mpegurl') &&
          window.Hls && window.Hls.isSupported()) {
        hls = new window.Hls();
        hls.on(window.Hls.Events.ERROR, (_, data) => { if (data.fatal) failed(); });
        hls.on(window.Hls.Events.MANIFEST_PARSED, start);
        hls.loadSource(src);
        hls.attachMedia(video);
      } else {
        video.src = src;
        start();
      }
    }

    on('loadedmetadata', () => {
      if (position > 0 && !(position >= video.duration * ticks)) video.currentTime = position / ticks;
      ready = true;
    });
    on('playing', () => {
      if (!started) {
        started = true;
        report('');
        timer = setInterval(() => { if (!video.paused) progress(); }, 10000);
      } else progress();
      resolve();
    });
    on('timeupdate', () => {
      if (ready && !video.seeking) position = Math.round(video.currentTime * ticks);
    });
    on('pause', progress);
    on('seeked', progress);
    on('ended', () => finish(true));
    on('error', failed);
    loadSource();
    return playback;
  }

  window.api = {
    get uid() { return session && session.uid; },
    login, restore, logout, artwork, play, stop,
    list: (path, params) => request(session, path, params)
  };
})();