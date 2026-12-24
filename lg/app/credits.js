(function () {
  'use strict';

  function people(rows, cast) {
    const grouped = new Map();
    rows.forEach(person => {
      if (!person || !person.Name) return;
      const actor = !person.Type || ['Actor','GuestStar','VoiceActor'].includes(person.Type);
      if (actor !== cast) return;
      const key = person.Id || person.Name;
      if (!grouped.has(key)) grouped.set(key, {person, roles:new Set()});
      const entry = grouped.get(key);
      if (person.PrimaryImageTag) entry.person = person;
      const role = person.Role || (!actor && person.Type);
      if (role) entry.roles.add(role);
    });
    return Array.from(grouped.values());
  }

  function portrait(tile, person) {
    const circle = el(tile,'span','','credit-photo');
    const tag = person.PrimaryImageTag || (person.ImageTags && person.ImageTags.Primary);
    if (!person.Id || !tag) return;
    const image = el(circle,'img');
    image.alt = '';
    image.onerror = () => image.remove();
    image.src = api.artwork({Id:person.Id,ImageTags:{Primary:tag}},320);
  }

  function section(main, title, entries, studios) {
    const heading = el(main,'h2',title);
    el(heading,'span',String(entries.length));
    const grid = el(main,'div','',studios ? 'credit-studios' : 'credit-people');
    entries.forEach(entry => {
      const item = studios ? entry : entry.person;
      const filters = studios ? (item.Id ? {StudioIds:item.Id} : {Studios:item.Name})
        : (item.Id ? {PersonIds:item.Id} : {Person:item.Name});
      const tile = button(grid,'',() => browse(item.Name,filters,null,true));
      if (!studios) portrait(tile,item);
      el(tile,'strong').textContent = item.Name;
      if (!studios) el(tile,'small').textContent = Array.from(entry.roles).join(' · ');
    });
  }

  window.showCredits = async function (item) {
    const main = screen('',true);
    main.parentNode.classList.add('credits-shell');
    main.classList.add('credits-view');
    const header = el(main,'header');
    el(header,'h1','Cast, Crew, and Studios');
    const close = button(header,'×',back);
    close.setAttribute('aria-label',t('Back'));
    close.onkeydown = e => { if (e.keyCode === 38) e.preventDefault(); };
    close.focus();
    if (item.BackdropImageTags && item.BackdropImageTags.length) {
      main.style.backgroundImage = 'linear-gradient(#050505f5,#050505f5),url("' +
        api.artwork(item,1920,true).replace(/["\\]/g,'') + '")';
    }
    let rows = item.People, studios = item.Studios;
    if (item.Id && (!Array.isArray(rows) || !Array.isArray(studios))) {
      const loading = el(main,'p','Loading…');
      try {
        const full = await api.list(user()+'/Items/'+item.Id,{Fields:'People,Studios'});
        if (!Array.isArray(rows)) rows = full.People;
        if (!Array.isArray(studios)) studios = full.Studios;
      } catch (error) {
        if (main.isConnected) notice(error.message);
      } finally { loading.remove(); }
    }
    if (!main.isConnected) return;
    if (!Array.isArray(rows)) rows = [];
    section(main,'Cast',people(rows,true),false);
    section(main,'Crew',people(rows,false),false);
    section(main,'Studios',Array.isArray(studios) ? studios.filter(s => s && s.Name) : [],true);
  };
})();
