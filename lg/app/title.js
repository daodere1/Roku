'use strict';
window.styleTitle = function (main, box, item, series) {
  if (family.kids() || !['Movie','Episode','Series'].includes(item.Type) ||
      main.classList.contains('title-view')) return;

  const controls = box.querySelector('.actions');
  const heading = box.querySelector('h1');
  const stats = box.querySelector('.metadata');
  const overview = box.querySelector('p');
  const close = box.querySelector('button');
  const shell = main.parentNode;
  shell.classList.add('title-shell');
  main.classList.add('title-view');
  box.style.backgroundImage = 'none';

  function art(parent, width, wide) {
    const image = el(parent,'img','','title-art');
    image.alt = '';
    const paths = api.landscape(item,width,wide);
    image.onerror = () => {
      if (paths.length) image.src = paths.shift();
      else image.hidden = true;
    };
    image.onerror();
  }
  art(main,1920,true);
  if (item.Taglines && item.Taglines[0]) {
    const line = el(box,'div','','title-tag');
    line.textContent = item.Taglines[0];
    box.insertBefore(line,heading);
  }
  const src = api.logo(item);
  if (src) {
    const logo = el(box,'img','','title-logo');
    box.insertBefore(logo,heading);
    logo.hidden = true;
    logo.alt = item.SeriesName || item.Name;
    logo.onload = () => {
      logo.hidden = false;
      if (item.Type !== 'Episode') heading.hidden = true;
      else heading.classList.add('episode-name');
    };
    logo.src = src;
  }
  const minutes = Math.round(item.RunTimeTicks / 600000000);
  const duration = minutes && (minutes >= 60 ? Math.floor(minutes/60)+'h ' : '') + minutes%60+'m';
  stats.textContent = [item.ProductionYear,item.OfficialRating,duration,
    (item.Genres || []).slice(0,3).join(' · ')].filter(Boolean).join('  ·  ');
  if(series){
    main.classList.add('series-view');
    stats.textContent=[item.ProductionYear,item.OfficialRating,series.rows.length+' '+t('Seasons'),(item.Genres||[]).slice(0,3).join(' · ')].filter(Boolean).join('  ·  ');
    if(item.Status)el(stats,'small',item.Status);
  }
  const ratings = el(box,'div','','title-ratings');
  box.insertBefore(ratings,overview);
  function rating(value,label) {
    const chip = el(ratings,'div');
    el(chip,'b').textContent = value;
    el(chip,'small',label);
  }
  if (item.CommunityRating != null) rating('★ '+Number(item.CommunityRating).toFixed(1),'Community Rating');
  if (item.CriticRating != null) rating(item.CriticRating+'%','Critic Rating');
  overview.textContent = item.Overview || overview.textContent;

  // Keep button text and listeners intact, including labels changed by progress updates.
  const caption = el(box,'div','','title-caption');
  caption.setAttribute('aria-live','polite');
  function describe() {
    const active = document.activeElement;
    caption.textContent = controls.contains(active) ? active.textContent : '';
  }
  controls.addEventListener('focusin',describe);
  controls.addEventListener('focusout',() => { caption.textContent = ''; });
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(describe).observe(controls,{subtree:true,childList:true,characterData:true});
  }
  close.classList.add('title-close');
  close.dataset.symbol = '×';
  controls.children[0].dataset.symbol = '▶';
  controls.children[1].classList.add('restart-icon');
  Array.from(main.children).forEach(node => {
    if (node.tagName === 'BUTTON') {
      node.dataset.symbol = node.textContent.indexOf(t('Subtitles')+':') === 0 ? 'CC' : '♫';
      controls.appendChild(node);
    } else if (node.classList.contains('actions')) {
      Array.from(node.children).forEach((btn,i) => {
        btn.dataset.symbol = series && i===1 ? '⇄' : ['♥','✓'][i] || '…';
        controls.appendChild(btn);
      });
      node.remove();
    }
  });
  describe();
  addTrailerButton(main,controls,item);
  if(item.Type==='Episode' && item.SeriesId && item.SeasonId){
    const season=button(controls,'Episodes',()=>detail({
      Type:'Season',Id:item.SeasonId,SeriesId:item.SeriesId,SeriesName:item.SeriesName,
      Name:item.SeasonName || t('Season')+' '+item.ParentIndexNumber
    }));
    season.dataset.symbol='≡';
  }
  const cards = el(main,'div','','title-cards');
  main.insertBefore(cards,box.nextSibling);
  function card(label,detail,symbol,action,wide) {
    const tile = button(cards,'',action);
    art(tile,720,wide);
    const icon = el(tile,'span',symbol);
    if(symbol==='♙'){icon.textContent='';icon.classList.add('people-icon');}
    icon.setAttribute('aria-hidden','true');
    el(tile,'b',label);
    el(tile,'small').textContent = detail;
  }
  if(series){
    if(item.Overview && item.Overview.length>175){
      const more=button(controls,'Read more',()=>{
        const open=overview.classList.toggle('expanded');
        more.textContent=t(open?'Show less':'Read more');
        describe();
      });
      more.dataset.symbol='…';
    }
    card('Seasons',[series.rows.length+' '+t('Seasons'),item.RecursiveItemCount && item.RecursiveItemCount+' '+t('Episodes')].filter(Boolean).join(' · '),'▷',series.open,true);
    card('Cast, Crew, and Studios',[item.People && item.People.length+' people',item.Studios && item.Studios.length+' studios'].filter(Boolean).join(' · '),'♙',()=>showCredits(item),false);
    return;
  }
  const file = (item.MediaSources || [])[0] || item;
  const size = file.Size || item.Size;
  card('Cast, Crew, and Studios',[
    item.People && item.People.length+' people',item.Studios && item.Studios.length+' studios'
  ].filter(Boolean).join(' · '),'♙',() => showCredits(item),true);
  card('Chapters and Extras',item.Chapters ? item.Chapters.length+' chapters' : '',
    '▷',() => showChapters(item),true);
  card('File Details',[(file.Container || item.Container || '').toUpperCase(),
    size && (size/1000000000).toFixed(2)+' GB'].filter(Boolean).join(' · '),
    'ⓘ',() => showFile(item),false);
  main.scrollTop = 0;
};
