const assert = require('node:assert/strict');
const calls = [], storage = new Map();
let result;
global.window = global;
global.localStorage = {removeItem:k=>storage.delete(k),getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v)};
global.button = (box,textContent,click) => {
  const node = {textContent,click};
  box.push(node);
  return node;
};
global.fetch = async (path, options) => {
  const url = new URL(path);
  calls.push({url,...options});
  if (path.includes('Stream.vtt')) return new Response('WEBVTT\n\n');
  return Response.json(path.includes('PlaybackInfo') ? result : {ok:true});
};
require('./app/api.js');
require('./app/tracks.js');
(async () => {
  const saved = {base:'https://test.invalid/jellyfin',token:'secret',uid:'abc'};
  api.use({base:saved.base,uid:'child',token:'temporary',owner:saved});
  assert.deepEqual(JSON.parse(storage.get('spesh.lg.session')),saved);
  assert.equal(api.uid,'child');
  api.use(saved);
  api.session().uid = 'changed';
  assert.equal(api.uid,'abc');
  assert.deepEqual(JSON.parse(storage.get('spesh.lg.session')),saved);
  await api.verifySession({...saved,uid:'other',token:'candidate'});
  const check=calls.at(-1);
  assert.match(check.headers.Authorization,/Token="candidate"/);
  assert.doesNotMatch(check.headers.Authorization,/secret/);
  assert.equal(check.redirect,'error');
  assert.equal(check.cache,'no-store');
  assert.equal(api.uid,'abc');
  await api.connect(saved.base+'/', '/Public');
  assert.doesNotMatch(calls.at(-1).headers.Authorization,/secret/);
  assert.ok(calls.at(-1).headers.Authorization.includes('Version="'+require('./app/appinfo.json').version+'"'));
  await api.post('/Test',undefined,{a:0});
  assert.equal(calls.at(-1).method,'POST');
  await api.remove('/Test',{a:0});
  assert.equal(calls.at(-1).method,'DELETE');
  const item = {Id:'m',MediaSources:[{Id:'s',MediaStreams:[
    {Type:'Audio',Index:0},{Type:'Audio',Index:3,IsExternal:true},
    {Type:'Subtitle',Index:7,IsExternal:true,Language:'en'}
  ]}]};
  const box = [];
  addTracks(box,item);
  assert.equal(item.SubtitleStreamIndex,-1);
  const video = Object.assign(new EventTarget(),{
    play(){this.dispatchEvent(new Event('playing'));},pause(){},load(){},removeAttribute(){},
    canPlayType(){return 'probably';}
  });
  result = {MediaSources:[{Id:'s',SupportsDirectPlay:true}]};
  await api.play(item,video);
  assert.match(video.src,/stream\?/);
  await api.stop();
  let attached;
  global.document={createElement:()=>({track:{},remove(){attached=null;}})};
  video.appendChild=t=>{attached=t;};
  await api.play({Id:'m',MediaSources:[{Id:'s',DefaultSubtitleStreamIndex:2,MediaStreams:[
    {Type:'Video',Codec:'hevc',VideoRange:'HDR'},{Type:'Audio',Index:1,Codec:'aac',Channels:6},
    {Type:'Subtitle',Index:2,Codec:'subrip'}]}]},video);
  await new Promise(resolve=>setImmediate(resolve));
  const hdr=calls.filter(c=>c.url.pathname.endsWith('PlaybackInfo')).at(-1);
  assert.equal(hdr.url.searchParams.get('SubtitleStreamIndex'),'-1');
  assert.equal(hdr.url.searchParams.get('AllowVideoStreamCopy'),'true');
  assert.equal(JSON.parse(hdr.body).AlwaysBurnInSubtitleWhenTranscoding,false);
  assert.match(video.src,/Static=true/);
  assert.match(video.src,/SubtitleStreamIndex=-1/);
  assert.equal(attached.track.mode,'showing');
  await api.stop();
  assert.equal(attached,null);
  const profile=api.deviceProfile(video);
  assert.match(profile.DirectPlayProfiles[0].VideoCodec,/hevc/);
  assert.match(profile.DirectPlayProfiles[0].AudioCodec,/eac3/);
  assert.match(profile.DirectPlayProfiles[0].Container,/mkv/);
  assert.equal(profile.MaxStreamingBitrate,120000000);
  assert.equal(api.deviceProfile({canPlayType:()=>''}).DirectPlayProfiles[0].VideoCodec,'h264');
  result={MediaSources:[{Id:'s',SupportsDirectPlay:false,TranscodingUrl:'/Videos/m/master.m3u8?VideoCodec=copy&AudioCodec=aac'}]};
  await api.play({...item,AudioStreamIndex:3},video);
  const remux=calls.filter(c=>c.url.pathname.endsWith('PlaybackInfo')).at(-1);
  assert.equal(remux.url.searchParams.get('AllowVideoStreamCopy'),'true');
  assert.equal(JSON.parse(remux.body).DeviceProfile.TranscodingProfiles[0].Container,'mp4');
  assert.match(video.src,/VideoCodec=copy/);
  await api.stop();
  box.forEach(b=>b.click());
  assert.match(box[1].textContent,/external/);
  result = {PlaySessionId:'ps',MediaSources:[{Id:'s',TranscodingUrl:'/Videos/m/master.m3u8?x=1'}]};
  await api.play(item,video);
  const request = calls.filter(c=>c.url.pathname.endsWith('PlaybackInfo')).at(-1);
  assert.equal(request.url.searchParams.get('EnableDirectPlay'),'false');
  assert.equal(request.url.searchParams.get('AudioStreamIndex'),'3');
  assert.equal(request.url.searchParams.get('SubtitleStreamIndex'),'7');
  assert.equal(JSON.parse(request.body).AlwaysBurnInSubtitleWhenTranscoding,true);
  assert.match(video.src,/jellyfin\/Videos\/m\/master.m3u8\?x=1/);
  video.dispatchEvent(new Event('error'));
  assert.match(video.src,/SubtitleMethod=Encode/);
  await api.stop();
  box[1].click();
  assert.equal(item.SubtitleStreamIndex,-1);
  result = {MediaSources:[{Id:'channel',LiveStreamId:'live'}]};
  await api.play({Id:'tv',Type:'TvChannel'},video);
  assert.match(video.src,/LiveStreamId=live/);
  const liveProfile=JSON.parse(calls.find(c=>c.url.pathname.endsWith('/tv/PlaybackInfo')).body).DeviceProfile.TranscodingProfiles[0];
  assert.equal(liveProfile.SegmentLength,2);
  assert.equal(liveProfile.MinSegments,1);
  assert.equal(api.deviceProfile(video).TranscodingProfiles[0].SegmentLength,undefined);
  video.dispatchEvent(new Event('loadedmetadata'));
  const baseline=calls.length;
  for(let i=0;i<5;i++)video.dispatchEvent(new Event('pause'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.slice(baseline).filter(c=>c.url.pathname.endsWith('/Progress')).length,1);
  await api.stop();
  assert.match(calls.at(-1).url.href,/LiveStreams\/Close\?LiveStreamId=live/);
  const originalFetch=global.fetch;
  let unblock;
  const closing=new Promise(resolve=>{unblock=resolve;});
  global.fetch=async (path,options)=>{
    if(path.includes('LiveStreams/Close'))await closing;
    return originalFetch(path,options);
  };
  await api.play({Id:'first',Type:'TvChannel'},video);
  api.stop();
  const skipped=api.play({Id:'skip',Type:'TvChannel'},video);
  const final=api.play({Id:'last',Type:'TvChannel'},video);
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.ok(!calls.some(c=>/Items\/(skip|last)\//.test(c.url.pathname)));
  unblock();
  await Promise.all([skipped,final]);
  assert.ok(calls.some(c=>c.url.pathname.includes('/last/PlaybackInfo')));
  assert.ok(!calls.some(c=>c.url.pathname.includes('/skip/PlaybackInfo')));
  await api.stop();
  global.fetch=originalFetch;
  result={MediaSources:[{LiveStreamId:'retry',TranscodingUrl:'/Videos/retry/master.m3u8'}]};
  await api.play({Id:'retry',Type:'TvChannel'},video);
  video.dispatchEvent(new Event('loadedmetadata'));
  video.currentTime=42;
  video.dispatchEvent(new Event('timeupdate'));
  video.error={code:3};
  video.dispatchEvent(new Event('error'));
  video.error=null;
  assert.match(video.src,/AllowVideoStreamCopy=false/);
  video.currentTime=0;
  video.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(video.currentTime,0);
  await api.stop();
  assert.equal(calls.filter(c=>c.url.searchParams.get('LiveStreamId')==='retry').length,1);

  result={ErrorCode:'NoCompatibleStream',MediaSources:[{LiveStreamId:'failed'}]};
  await assert.rejects(api.play({Id:'bad',Type:'TvChannel'},video),/NoCompatibleStream/);
  assert.equal(calls.at(-1).url.searchParams.get('LiveStreamId'),'failed');

  result={MediaSources:[{RequiresOpening:true,OpenToken:'open'}]};
  let respond, opening;
  const opened=new Promise(resolve=>{respond=resolve;});
  const requested=new Promise(resolve=>{opening=resolve;});
  global.fetch=(path,options)=>{
    if(path.includes('LiveStreams/Open')){
      opening();
      return opened;
    }
    return originalFetch(path,options);
  };
  const tune=api.play({Id:'late',Type:'TvChannel'},video);
  await requested;
  video.dispatchEvent(new Event('playing'));
  const logout=api.logout();
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!calls.some(c=>c.url.pathname.endsWith('/Sessions/Logout')));
  respond(Response.json({MediaSource:{LiveStreamId:'late-tuner'}}));
  await Promise.all([tune,logout]);
  assert.equal(calls.filter(c=>c.url.searchParams.get('LiveStreamId')==='late-tuner').length,1);
  assert.match(calls.at(-2).url.href,/LiveStreams\/Close\?LiveStreamId=late-tuner/);
  assert.match(calls.at(-1).url.pathname,/Sessions\/Logout$/);
  assert.ok(!calls.some(c=>c.url.pathname.includes('/Sessions/Playing') && JSON.parse(c.body).ItemId==='late'));
  console.log('Passed API, tracks, direct play, negotiated HLS, fallback and live cleanup');
})().catch(e=>{console.error(e);process.exit(1);});
