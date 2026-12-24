(function () {
  'use strict';

  const message = (key, value) => window.t ? window.t(key,value) : key.replace('{0}',value);
  const key = 'spesh.lg.session';
  const ticks = 10000000;
  const device = localStorage.getItem(key + '.device') ||
    'lg-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  localStorage.setItem(key + '.device', device);
  const version='0.4.1';
  let session = null;
  let active = null;
  let liveQueue = Promise.resolve();

  function url(s, path, params) {
    const query = [];
    Object.keys(params || {}).forEach(k => {
      if (params[k] != null) query.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    return s.base + '/' + path.replace(/^\/+/, '') +
      (query.length ? (path.includes('?') ? '&' : '?') + query.join('&') : '');
  }

  async function request(s, path, params, body, method, liveTune=false) {
    if (!s) throw new Error('Sign in to Jellyfin first');
    const headers = {
      Authorization: 'MediaBrowser Client="SpeshTV", Device="LG webOS", DeviceId="' +
        device + '", Version="'+version+'"' + (s.token ? ', Token="' + s.token + '"' : '')
    };
    const options = { headers, method: method || "GET" };
    if (body !== undefined) {
      options.method = method || 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    if (params && params.EnableUserData && path.startsWith('/Users/') && path.includes('/Items/')) options.cache='no-store';
    if (path==='/Users/Me') {
      options.cache='no-store';
      options.redirect='error';
    }
    const controller = new AbortController();
    options.signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), liveTune ? 45000 : 15000);
    try {
      const response = await fetch(url(s, path, params), options);
      if (!response.ok) {
        let reason;
        try {
          const body = await response.json();
          reason = body.message || body.Message || body.detail || body.title;
        } catch (_) {}
        const error = new Error(typeof reason === 'string' ? reason.slice(0,220) : message('Jellyfin returned HTTP {0}',response.status));
        error.status = response.status;
        throw error;
      }
      if (response.status === 204) return;
      if (!response.text) return await response.json();
      const text = await response.text();
      if (text.trim()) return JSON.parse(text);
    } catch(error) {
      if(liveTune && controller.signal.aborted)throw new Error('Channel took too long to open. Try another channel.');
      throw error;
    } finally { clearTimeout(timeout); }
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
    localStorage.setItem(key, JSON.stringify(session.owner || session));
    return result.User;
  }

  async function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || !saved.base || !saved.token || !saved.uid) return false;
      const user = await request(saved, '/Users/Me');
      if (!user || user.Id !== saved.uid || (user.Policy && user.Policy.IsDisabled)) {
        localStorage.removeItem(key);
        return false;
      }
      session = saved;
      return true;
    } catch (error) {
      if ([401,403].includes(error.status) || error instanceof SyntaxError) {
        try { localStorage.removeItem(key); } catch (_) {}
      } else throw error;
      return false;
    }
  }

  async function logout() {
    const old = session;
    const finished = stop();
    session = null;
    try { localStorage.removeItem(key); }
    catch (_) { if(typeof notice==='function')notice('Could not clear saved accounts on this TV.'); }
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

  function logo(item) {
    const own=item.ImageTags && item.ImageTags.Logo;
    const id=own ? item.Id : item.ParentLogoItemId || item.SeriesId;
    return id ? url(session,'/Items/'+encodeURIComponent(id)+'/Images/Logo',
      {maxWidth:640,maxHeight:160,tag:own || item.ParentLogoImageTag}) : '';
  }

  function landscape(item,width,wide=false) {
    const sources = [];
    const image = (id,type,tag) => {
      if (id) sources.push(url(session,'/Items/'+encodeURIComponent(id)+'/Images/'+type,{maxWidth:width,quality:90,tag}));
    };
    const tags = item.ImageTags || {};
    if (!wide && ['Episode','UserView','CollectionFolder'].includes(item.Type) && tags.Primary) image(item.Id,'Primary',tags.Primary);
    if (!wide && tags.Thumb) image(item.Id,'Thumb',tags.Thumb);
    if (item.BackdropImageTags && item.BackdropImageTags.length) image(item.Id,'Backdrop/0',item.BackdropImageTags[0]);
    if (item.ParentBackdropItemId) image(item.ParentBackdropItemId,'Backdrop/0',(item.ParentBackdropImageTags||[])[0]);
    if (item.SeriesId) image(item.SeriesId,'Backdrop/0');
    if (wide && tags.Thumb) image(item.Id,'Thumb',tags.Thumb);
    if (!sources.length && !['UserView','CollectionFolder'].includes(item.Type)) image(item.Id,'Backdrop/0');
    sources.push(artwork(item,width,false));
    return Array.from(new Set(sources));
  }

  function stop() {
    // Logout must keep credentials valid until late tuner opens are closed.
    const finished = active && active.finish(false);
    return Promise.all([finished, liveQueue]).then(() => {});
  }

  function deviceProfile(video,live=false,force=false) {
    const supports=codec=>!!video.canPlayType && /^(maybe|probably)$/.test(video.canPlayType('video/mp4; codecs="'+codec+'"'));
    const hevc=!live && (supports('hvc1.2.4.L153.B0') || supports('hev1.2.4.L153.B0'));
    const audio=['aac','mp3'];
    if (supports('ac-3')) audio.push('ac3');
    if (supports('ec-3')) audio.push('eac3');
    const codecs=hevc ? 'h264,hevc' : 'h264';
    return {
      Name:'SpeshTV webOS', MaxStreamingBitrate:hevc ? 120000000 : 20000000,
      DirectPlayProfiles:force || live ? [] : [{
        Type:'Video',Container:hevc ? 'mp4,m4v,mkv' : 'mp4,m4v',VideoCodec:codecs,AudioCodec:audio.join(',')
      }],
      CodecProfiles:hevc ? [{Type:'Video',Codec:'hevc',Conditions:[
        {Condition:'LessThanEqual',Property:'VideoBitDepth',Value:'10',IsRequired:false},
        {Condition:'LessThanEqual',Property:'Width',Value:'3840',IsRequired:false}
      ]}] : [],
      TranscodingProfiles:[{Type:'Video',Context:'Streaming',Protocol:'hls',
        Container:hevc ? 'mp4' : 'ts',VideoCodec:codecs,AudioCodec:'aac',MaxAudioChannels:'2'}],
      SubtitleProfiles:[]
    };
  }

  function play(item, video, endedCallback) {
    stop();
    const s = session;
    if (!s) return Promise.reject(new Error('Sign in to Jellyfin first'));
    const live = item.Type === 'TvChannel' || item.IsLive === true;
    const source = item.MediaSources && item.MediaSources[0];
    const listed = source && source.MediaStreams && source.MediaStreams.length ? source.MediaStreams : item.MediaStreams || [];
    const firstAudio = listed.find(t => t.Type === 'Audio');
    const subIndex=item.SubtitleStreamIndex == null && source ? source.DefaultSubtitleStreamIndex : item.SubtitleStreamIndex;
    const subtitle=listed.find(t=>t.Type==='Subtitle' && t.Index===subIndex);
    const separate=!live && subtitle && /^(subrip|srt|ass|ssa|webvtt|vtt|mov_text|text)$/i.test(subtitle.Codec);
    const burn=subIndex>=0 && !separate;
    let track, trackUrl;
    function clearTrack() {
      if (track) { track.onerror=null; track.remove(); track=null; }
      if (trackUrl) { URL.revokeObjectURL(trackUrl); trackUrl=null; }
    }
    async function attachTrack() {
      const path='/Videos/'+encodeURIComponent(item.Id)+'/'+encodeURIComponent(info.MediaSourceId)+'/Subtitles/'+subIndex+'/Stream.vtt';
      const response=await fetch(url(s,path,{api_key:s.token}));
      if (!response.ok) throw new Error('Subtitle download failed');
      const data=await response.text();
      if (!data.trim().startsWith('WEBVTT')) throw new Error('Invalid subtitle file');
      if (active!==player || fallback) return;
      track=document.createElement('track');
      track.kind='subtitles';
      track.label=subtitle.DisplayTitle || subtitle.Language || 'Subtitles';
      track.default=true;
      track.onerror=subtitleError;
      trackUrl=URL.createObjectURL(new Blob([data],{type:'text/vtt'}));
      track.src=trackUrl;
      video.appendChild(track);
      track.track.mode='showing';
    }
    function subtitleError() {
      if (active!==player || fallback) return;
      clearTrack();
      if (typeof notice==='function') notice('Unable to load subtitles');
    }
    const selected = burn || (item.AudioStreamIndex >= 0 &&
      (!firstAudio || firstAudio.IsExternal || firstAudio.Index !== item.AudioStreamIndex));
    const force = live || selected;
    let negotiatedUrl, released = false;
    function release() {
      if (released || !info.LiveStreamId) return;
      released = true;
      return request(s, '/LiveStreams/Close', { LiveStreamId: info.LiveStreamId }, undefined, 'POST').catch(() => {});
    }
    async function negotiate() {
      const profile=deviceProfile(video,live,force);
      // Ask for shorter live segments without changing VOD or the recovery stream.
      if(live)Object.assign(profile.TranscodingProfiles[0],{SegmentLength:2,MinSegments:1});
      const params = {
        UserId: s.uid, IsPlayback: true, AutoOpenLiveStream: true,
        MediaSourceId: !live && source ? source.Id : undefined,
        AudioStreamIndex: item.AudioStreamIndex, SubtitleStreamIndex: separate ? -1 : subIndex,
        EnableDirectPlay: !force, EnableDirectStream: !live && !burn, AllowVideoStreamCopy: !live && !burn, EnableTranscoding: true,
        MaxStreamingBitrate: profile.MaxStreamingBitrate, StartTimeTicks: 0
      };
      // Seek on loadedmetadata so the video timeline and progress reports stay absolute.
      const body = { DeviceProfile: profile, AlwaysBurnInSubtitleWhenTranscoding: !!burn };
      const result = await request(s, '/Items/' + item.Id + '/PlaybackInfo', params, body, 'POST', live);
      if (result.ErrorCode) {
        const failedSource = result.MediaSources && result.MediaSources[0];
        info.LiveStreamId = failedSource && failedSource.LiveStreamId;
        await release();
        throw new Error(message('Jellyfin playback error ({0})',result.ErrorCode));
      }
      let media = result.MediaSources && result.MediaSources[0];
      if (!media && (live || result.MediaSources)) throw new Error('No playable media source');
      media = media || source || {};
      info.PlaySessionId = result.PlaySessionId || info.PlaySessionId;
      if (media.RequiresOpening && !media.LiveStreamId && media.OpenToken && active === player) {
        const opened = await request(s, '/LiveStreams/Open', null, Object.assign({}, body, params, {
          ItemId: item.Id, OpenToken: media.OpenToken, PlaySessionId: info.PlaySessionId
        }), 'POST', live);
        media = opened.MediaSource || opened;
      }
      info.LiveStreamId = media.LiveStreamId;
      if (active !== player) return release();
      info.MediaSourceId = media.Id || info.MediaSourceId;
      info.AudioStreamIndex = item.AudioStreamIndex == null ? media.DefaultAudioStreamIndex : item.AudioStreamIndex;
      info.SubtitleStreamIndex = subIndex == null ? media.DefaultSubtitleStreamIndex : subIndex;
      const streams = media.MediaStreams || item.MediaStreams || [];
      const first = streams.find(t => t.Type === 'Audio');
      const serverStream = force || (!separate && info.SubtitleStreamIndex >= 0) ||
        (first && info.AudioStreamIndex >= 0 && first.Index !== info.AudioStreamIndex) ||
        (media.SupportsDirectPlay !== true && (media.TranscodingUrl || media.SupportsDirectPlay === false));
      if (serverStream) {
        info.PlayMethod = 'Transcode';
        negotiatedUrl = media.TranscodingUrl;
        if (negotiatedUrl && /[?&]VideoCodec=copy(?:&|$)/i.test(negotiatedUrl)) info.PlayMethod='DirectStream';
        fallback = !negotiatedUrl;
      }
      loadSource();
      if (separate && !fallback) attachTrack().catch(subtitleError);
    }
    const info = {
      ItemId: item.Id, MediaSourceId: source && source.Id || item.Id,
      PlaySessionId: Date.now().toString(16) + Math.random().toString(16).slice(2),
      CanSeek: !live, PlayMethod: 'DirectPlay'
    };
    let position = !live && item.UserData && item.UserData.PlaybackPositionTicks || 0;
    let loading = false, started = false, ready = false, fallback = false, timer, hls;
    let pending = Promise.resolve();
    const listeners = [];
    const player = { finish };
    active = player;
    let resolve, reject;
    const playback = new Promise((ok, fail) => { resolve = ok; reject = fail; });

    function on(event, handler) {
      // The shared video element can still dispatch events during negotiation.
      const listener = handler;
      handler = event => {
        if (loading && active === player) listener(event);
      };
      listeners.push([event, handler]);
      video.addEventListener(event, handler);
    }

    let lastProgress;
    function report(path, complete) {
      if (ready && Number.isFinite(video.currentTime)) position = Math.round(video.currentTime * ticks);
      if (complete) position = item.RunTimeTicks || (Number.isFinite(video.duration) && Math.round(video.duration * ticks)) || position;
      const body = Object.assign({}, info, { PositionTicks: position, IsPaused: video.paused, IsMuted: video.muted });
      // Skip superseded progress writes before they reach the network. Never
      // skip start, stopped, or the explicit live-stream release.
      if(live)lastProgress=body;
      pending = pending.then(() => {
        if(live && path==='/Progress' && body!==lastProgress)return;
        return request(s, '/Sessions/Playing' + path, null, body);
      }).catch(() => {});
    }

    function progress() {
      if (started && ready) report('/Progress');
    }

    async function ensureWatched() {
      // Jellyfin may already have counted the play on /Stopped.
      const account='/Users/'+encodeURIComponent(s.uid);
      const id=encodeURIComponent(item.Id);
      const saved=await request(s,account+'/Items/'+id,{EnableUserData:true}).catch(()=>null);
      const data=saved && saved.UserData;
      if(data && data.Played && !data.PlaybackPositionTicks)return;
      await request(s,account+'/PlayedItems/'+id,null,undefined,'POST');
    }

    function finish(complete, error) {
      if (active !== player) return;
      active = null;
      clearInterval(timer);
      clearTrack();
      listeners.forEach(pair => video.removeEventListener(pair[0], pair[1]));
      if (started) report('/Stopped', complete);
      if (started && complete && !live && item.Type==='Episode') {
        pending=pending.then(ensureWatched).catch(error=>{
          if(session===s && typeof notice==='function')notice(error.message);
        });
      }
      if (hls) hls.destroy();
      pending = pending.then(release);
      if(live)liveQueue=Promise.all([liveQueue,pending]).catch(()=>{});
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (error && started && endedCallback) endedCallback(error);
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
      clearTrack();
      fallback = true;
      if (hls) { hls.destroy(); hls = null; }
      ready = false;
      info.PlayMethod = 'Transcode';
      loadSource();
    }

    function loadSource() {
      loading = true;
      const attempt = fallback;
      const params = {
        api_key: s.token, DeviceId: device, MediaSourceId: info.MediaSourceId,
        PlaySessionId: info.PlaySessionId, LiveStreamId: info.LiveStreamId,
        AudioStreamIndex: info.AudioStreamIndex, SubtitleStreamIndex: separate && !fallback ? -1 : info.SubtitleStreamIndex
      };
      const path = '/Videos/' + item.Id;
      const src = fallback
        ? url(s, path + '/master.m3u8', Object.assign(params, {
            SubtitleMethod: info.SubtitleStreamIndex >= 0 ? 'Encode' : undefined,
            VideoCodec: 'h264', AudioCodec: 'aac', MaxAudioChannels: 2,
            VideoBitRate: 12000000, AudioBitRate: 192000, SegmentContainer: 'ts',
            AllowVideoStreamCopy: false, AllowAudioStreamCopy: false
          }))
        : negotiatedUrl ? serverUrl(negotiatedUrl)
        : url(s, path + '/stream', Object.assign(params, { Static: true }));
      function serverUrl(value) {
        const base = new URL(s.base);
        const prefix = base.pathname.replace(/\/+$/, '');
        const target = new URL(value, s.base + '/');
        if (target.origin !== base.origin) throw new Error('Unexpected playback server');
        if (prefix && !target.pathname.startsWith(prefix + '/')) target.pathname = prefix + target.pathname;
        const extra = {};
        Object.keys(params).forEach(k => {
          if (!Array.from(target.searchParams.keys()).some(name => name.toLowerCase() === k.toLowerCase())) extra[k] = params[k];
        });
        return url({base: target.origin}, target.pathname + target.search, extra);
      }
      function start() {
        if (active !== player || attempt !== fallback) return;
        try {
          Promise.resolve(video.play()).catch(error => {
            if (attempt === fallback) failed(error);
          });
        } catch (error) { failed(error); }
      }
      if ((fallback || negotiatedUrl) && !video.canPlayType('application/vnd.apple.mpegurl') &&
          window.Hls && window.Hls.isSupported()) {
        hls = new window.Hls();
        hls.on(window.Hls.Events.ERROR, (_, data) => { if (data.fatal && attempt === fallback) failed(); });
        hls.on(window.Hls.Events.MANIFEST_PARSED, start);
        hls.loadSource(src);
        hls.attachMedia(video);
      } else {
        video.src = src;
        start();
      }
    }

    on('loadedmetadata', () => {
      if (!live && position > 0 && !(position >= video.duration * ticks)) video.currentTime = position / ticks;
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
    // Ignore events from a detached source while the next tuner is opening.
    on('ended', () => { if(!live || (started && video.ended))finish(true); });
    on('error', error=>{ if(!live || video.error)failed(error); });
    const open=()=>active===player ? negotiate() : undefined;
    const task=live ? liveQueue.then(open) : open();
    const settled=task.catch(error=>finish(false,error));
    if(live)liveQueue=settled;
    return playback;
  }

  window.api = {
    version,
    verifySession: candidate=>request(candidate,'/Users/Me'),
    trailerUrl: id=>url(session,'/Videos/'+encodeURIComponent(id)+'/stream',{Static:true,api_key:session.token}),
    get uid() { return session && session.uid; },
    session: () => session && Object.assign({}, session),
    use(saved) {
      stop();
      session = Object.assign({}, saved);
      if (saved.owner) localStorage.setItem('spesh.lg.profileActive','1');
      else localStorage.removeItem('spesh.lg.profileActive');
      localStorage.setItem(key, JSON.stringify(session.owner || session));
    },
    connect: (base, path, params, body) => request({ base: base.trim().replace(/\/+$/, '') }, path, params, body),
    post: (path, body, params) => request(session, path, params, body, 'POST'),
    put: (path,body,params) => request(session,path,params,body,'PUT'),
    remove: (path, params) => request(session, path, params, undefined, 'DELETE'),
    login, restore, logout, logo, deviceProfile, artwork, landscape, play, stop,
    list: (path, params) => request(session, path, params)
  };
})();
