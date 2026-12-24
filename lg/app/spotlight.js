'use strict';
(function(){
  const normalize=id=>String(id || '').replace(/-/g,'').toLowerCase();
  const ids=row=>[row.mediaInfo && row.mediaInfo.jellyfinMediaId,row.mediaInfo && row.mediaInfo.jellyfinMediaId4k].filter(Boolean);
  function eligible(item){
    if(!item || !item.Id || !['Movie','Series'].includes(item.Type) || item.IsMissing ||
       item.IsVirtualItem || item.LocationType==='Virtual' || item.PlayAccess==='None')return false;
    const data=item.UserData || {};
    if(data.Played || data.PlayCount>0 || data.PlaybackPositionTicks>0 || data.PlayedPercentage>0)return false;
    if(item.Type==='Series' && (item.RecursiveItemCount===0 || item.ChildCount===0 ||
        data.UnplayedItemCount===0 || data.UnplayedItemCount<item.RecursiveItemCount))return false;
    return true;
  }
  function select(trending,library){
    const pool=library.filter(eligible);
    const result=[],seen=new Set();
    function add(item){
      if(!item || result.length>=8)return;
      const key=item.Type+':'+(item.ProviderIds && item.ProviderIds.Tmdb || item.Id);
      if(seen.has(key) || result.some(x=>x.Id===item.Id))return;
      seen.add(key);
      result.push(item);
    }
    const ranked=[];
    for(const row of trending){
      if(!row || !['movie','tv'].includes(row.mediaType))continue;
      const type=row.mediaType==='tv'?'Series':'Movie';
      const keys=ids(row).map(normalize);
      const match=pool.find(x=>x.Type===type && (keys.includes(normalize(x.Id)) ||
        (row.id && x.ProviderIds && String(x.ProviderIds.Tmdb)===String(row.id))));
      if(match)ranked.push(match);
    }
    const ordered=ranked.concat(pool);
    add(ordered[0]);
    if(result.length)add(ordered.find(x=>x.Type!==result[0].Type));
    ordered.forEach(add);
    return result;
  }
  async function load(onTrending){
    const settings={UserId:api.uid,Recursive:true,IsPlayed:false,IsMissing:false,EnableUserData:true,
      Fields:'Overview,Genres,ProviderIds,RecursiveItemCount,ChildCount,RemoteTrailers',EnableTotalRecordCount:false};
    async function fetchItems(params){
      try{
        const data=await api.list('/Items',Object.assign({},settings,params));
        return Array.isArray(data.Items)?data.Items:[];
      }catch(_){return [];}
    }
    const recent=type=>fetchItems({IncludeItemTypes:type,SortBy:'DateCreated',SortOrder:'Descending',Limit:12});
    const trends=async()=>{
      if(family.restricted() || family.kids())return [[],[]];
      try{
        const rows=await window.trendingMedia();
        const keys=new Set();
        rows.filter(x=>x && ['movie','tv'].includes(x.mediaType)).forEach(x=>ids(x).forEach(id=>{
          if(/^[a-f0-9]{32}$/i.test(normalize(id)))keys.add(normalize(id));
        }));
        const matches=keys.size?await fetchItems({Ids:Array.from(keys).join(','),IncludeItemTypes:'Movie,Series'}):[];
        if(matches.some(eligible))onTrending({rows,library:matches});
        return [rows,matches];
      }catch(_){return [[],[]];}
    };
    const [[rows,matches],movies,shows]=await Promise.all([trends(),recent('Movie'),recent('Series')]);
    return {rows,library:matches.concat(movies,shows)};
  }
  window.spotlightTitles={select,load};
})();
