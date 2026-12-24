(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);
  const key = 'spesh.lg.accounts.v1';
  const id = value => String(value || '').replace(/-/g, '').toLowerCase();
  const server = s => String(s.base).replace(/\/+$/, '');
  const same = (a,b) => a && b && server(a) === server(b) && id(a.uid) === id(b.uid);
  let storageFailed = false;
  function accounts() {
    if (storageFailed) return [];
    try {
      return JSON.parse(localStorage.getItem(key)).filter(s => s && !s.owner && [s.uid,s.token,s.base].every(v => typeof v === "string" && v.trim()));
    } catch (_) { return []; }
  }
  function save(s, remove) {
    const rows = accounts().filter(row => !same(row,s));
    if (!remove) rows.unshift(s);
    localStorage.setItem(key, JSON.stringify(rows));
  }
  window.forgetActiveAccount = function () {
    const s = api.session();
    try {
      if (s) {
        const rows = accounts().filter(row => !same(row,s) && !same(row,s.owner));
        localStorage.setItem(key, JSON.stringify(rows));
      }
      if (localStorage.removeItem) localStorage.removeItem('spesh.lg.profileActive');
    } catch (_) {
      // A failed storage write must not prevent the caller from logging out.
      storageFailed = true;
      notice(translate('Could not clear saved accounts on this TV.'));
    }
  };

  // Validate without exposing a candidate session to other screens.
  async function verify(s, restricted) {
    let user;
    try {
      user=await api.verifySession(s);
    } catch (error) {
      if(error.status===401) throw new Error(translate('Account unavailable. Sign in again.'));
      throw error;
    }
    if (!user || !s.uid || id(user.Id) !== id(s.uid)) throw new Error(translate('Unexpected Jellyfin user.'));
    const flags = ['IsAdministrator','EnableContentDeletion','EnableCollectionManagement',
      'EnableSubtitleManagement','EnableLiveTvManagement','EnableRemoteControlOfOtherUsers','EnableSharedDeviceControl'];
    if (restricted && (!user.Policy || flags.some(k => user.Policy[k])))
      throw new Error(translate('Unsafe viewing profile permissions.'));
    return user.Name;
  }

  function picker(parent,cancel,live) {
    let selection = 0;
    accounts().forEach(s => {
      const row = el(parent,'div','','auth-row');
      const label = (s.name || s.uid) + ' · ' + s.base;
      button(row,label,async () => {
        const attempt = ++selection;
        const valid = cancel && cancel();
        await verify(s,false);
        if (!live() || selection !== attempt || (valid && !valid()) ||
            !accounts().some(row => same(row,s) && row.token === s.token)) return;
        api.use(s);
        home();
      }).type = 'button';
      button(row,translate('Forget'),() => {
        if (!window.confirm(translate('Forget {0} on this TV?').replace('{0}', () => label))) return;
        selection++;
        save(s,true);
        row.remove();
        parent.querySelector('button').focus();
      }).type = 'button';
    });
  }

  window.addLoginOptions = function (form,input) {
    form.classList.add('auth-form');
    const box = el(form,'div','','auth-options');
    const status = el(box,'div');
    status.setAttribute('role','status');
    let attempt = 0;
    function reset() {
      attempt++;
      status.textContent = '';
      quick.textContent = translate('Quick Connect');
    }
    const quick = button(box,translate('Quick Connect'),async () => {
      if (attempt % 2) return reset();
      const base = input.value.trim().replace(/\/+$/,'');
      if (!/^https?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/i.test(base)) {
        input.focus();
        return notice(translate('Enter an HTTP or HTTPS server URL.'));
      }
      const run = ++attempt;
      const live = () => form.isConnected && run === attempt;
      quick.textContent = translate('Cancel Quick Connect');
      status.textContent = translate('Requesting code…');
      try {
        const result = await api.connect(base,'/QuickConnect/Initiate',null,{});
        if (!live()) return;
        if (!result || !result.Secret || !result.Code) throw new Error(translate('Quick Connect unavailable.'));
        status.textContent = translate('In Jellyfin, open Quick Connect and enter {0}').replace('{0}', () => result.Code);
        const end = Date.now() + 180000;
        while (live() && Date.now() < end) {
          await new Promise(resolve => setTimeout(resolve,3000));
          if (!live()) return;
          const state = await api.connect(base,'/QuickConnect/Connect',{secret:result.Secret});
          if (!live() || !state.Authenticated) continue;
          const auth = await api.connect(base,'/Users/AuthenticateWithQuickConnect',null,{Secret:result.Secret});
          if (!live()) return;
          if (!auth.AccessToken || !auth.User || !auth.User.Id) throw new Error(translate('Invalid Jellyfin login.'));
          api.use({base,uid:auth.User.Id,token:auth.AccessToken,name:auth.User.Name});
          return home();
        }
        if (live()) notice(translate('Code expired. Try Quick Connect again.'));
      } catch (e) {
        if (live()) notice(e.status === 401 || e.status === 403 ? translate('Quick Connect disabled or expired.') : e.message);
      } finally { if (live()) reset(); }
    });
    quick.type = 'button';
    const cancel = () => { if (attempt % 2) reset(); };
    input.addEventListener('input',cancel);
    form.addEventListener('submit',cancel,true);
    let revision = 0;
    const invalidate = () => { revision++; };
    input.addEventListener('input',invalidate);
    form.addEventListener('submit',invalidate,true);
    picker(box,() => {
      cancel();
      const start = revision, run = attempt;
      return () => start === revision && run === attempt;
    },() => form.isConnected);
  };

  const colors = {blue:'#427AC7', gold:'#B88729', teal:'#237E82', purple:'#7955A8',
    coral:'#E67662', green:'#3D8657', pink:'#AD537C', slate:'#596778'};
  const startupKey = s => 'spesh.lg.profileStartup.' + JSON.stringify([s.base,id((s.owner || s).uid)]);
  window.profileStartup = function () {
    const s = api.session();
    if (!s || s.owner || localStorage.getItem(startupKey(s)) === '0') return home();
    if (typeof family !== 'undefined' && (family.kids() || family.pin())) return home();
    return window.openProfiles(true,true);
  };

  async function updateProfile(pid,body) {
    if (!pid) return api.post('/Spesh/Profiles',body);
    return api.put('/Spesh/Profiles/' + pid,body);
  }

  window.openProfiles = async function (root,atLaunch = false) {
    const s = api.session();
    if (!s) return login();
    const main = screen(translate('Profiles'),root !== true);
    const live = () => main.isConnected && same(api.session(),s) && api.session().token === s.token;
    const box = el(main,'section','','auth-options');
    button(box,translate('Back'),back).focus();
    if (s.owner) {
      button(box,translate('Return to main account'),async () => {
        await verify(s.owner,false);
        if (live()) { api.use(s.owner); home(); }
      });
      return;
    }
    const pref = startupKey(s);
    const enabled = () => localStorage.getItem(pref) !== '0';
    const label = () => enabled() ? translate('Show profiles at launch: On') : translate('Show profiles at launch: Off');
    const toggle = button(box,label(),() => {
      localStorage.setItem(pref,enabled() ? '0' : '1');
      toggle.textContent = label();
    });
    el(box,'h2',translate('Viewing profiles'));
    const profiles = el(box,'div');
    el(box,'h2',translate('Accounts'));
    el(box,'p',(s.name || s.uid) + ' · ' + s.base);
    button(box,translate('Add account or server'),async () => {
      const name = await verify(s,false);
      if (!live() || !window.confirm(translate('Keep {0} available without a password on this TV?').replace('{0}', () => name))) return;
      save({base:s.base,uid:s.uid,token:s.token,name});
      login();
    });
    picker(box,null,live);
    function decorate() {
      if (!main.parentNode) return;
      const shell=main.parentNode;
      profiles.classList.add('viewers');
      const first=profiles.querySelector('.auth-row button');
      if (!first) return;
      if(!box.querySelector('.viewer-controls')){
        const brand=el(main,'div','','viewer-brand');
        logo(brand);
        el(brand,'strong','SpeshTV');
        box.insertBefore(el(box,'div',translate("Who’s watching?"),'viewer-heading'),profiles);
        const controls=el(box,'div','','viewer-controls');
        const manage=button(controls,translate('Manage profiles'),()=>{
          const managing=shell.classList.toggle('managing');
          manage.textContent=translate(managing?'Done':'Manage profiles');
          if(managing) toggle.focus();
          else profiles.querySelector('button').focus();
        });
        shell.classList.add('viewer-shell');
        main.addEventListener('keydown',e=>{
          if(![27,461].includes(e.keyCode))return;
          const cancel=box.querySelector('.auth-editor > button:last-child');
          if(cancel || shell.classList.contains('managing')){
            e.preventDefault();e.stopPropagation();
            if(cancel)cancel.click();else manage.click();
          }
        });
      }
      first.focus();
    }
    function edit(trigger,pid,name,avatar) {
      profiles.hidden = true;
      box.classList.add('editing');
      const panel = el(box,'div','','auth-editor');
      box.insertBefore(panel,profiles);
      el(panel,'h3',pid ? translate('Edit profile') : translate('Create profile'));
      const input = el(panel,'input');
      input.setAttribute('aria-label',translate('Profile name'));
      input.placeholder = translate('Profile name');
      input.maxLength = 24;
      input.value = name;
      let chosen = avatar, saving = false;
      const choices = el(panel,'div');
      const swatches = Object.keys(colors).map(color => {
        const b = button(choices,translate(color),() => { chosen = color; mark(); });
        b.style.borderLeft = '14px solid ' + colors[color];
        return b;
      });
      function mark() {
        swatches.forEach((b,i) => b.setAttribute('aria-pressed',String(Object.keys(colors)[i] === chosen)));
      }
      mark();
      const close = () => {
        panel.remove();
        profiles.hidden = false;
        if(box.classList.remove)box.classList.remove('editing');
        trigger.focus();
      };
      const submit = button(panel,translate('Save profile'),async () => {
        if (saving || !live() || !panel.isConnected) return;
        const value = input.value.trim();
        if (!value || value.length > 24) {
          input.focus();
          return notice(translate('Use 1–24 characters for the profile name.'));
        }
        saving = true;
        submit.disabled = true;
        try {
          await updateProfile(pid,{name:value,avatar:chosen});
          if (!live()) return;
          close();
          await loadProfiles();
          if (live()) (profiles.querySelector && profiles.querySelector('button') || toggle).focus();
        } catch (e) {
          if (live()) notice(e.status === 409 ? translate('Profile unavailable or three profiles already exist.') : e.message);
        } finally { saving = false; submit.disabled = false; }
      });
      button(panel,translate('Cancel'),() => { if (!saving) close(); });
      input.focus();
    }
    async function loadProfiles(initial = false) {
      profiles.textContent = '';
      try {
        const data = await api.list('/Spesh/Profiles');
        if (!live()) return;
        const rows = data.profiles || data.Profiles;
        if (!Array.isArray(rows) || !rows.length || rows.length > 3) throw new Error();
        let first;
        rows.forEach(row => {
          if (!row) return;
          const pid = row.id || row.Id;
          if (typeof pid !== 'string' || !/^(main|[a-fA-F0-9]{32})$/.test(pid)) return;
          const name = row.name || row.Name || pid;
          const color = row.avatar || row.Avatar;
          const avatar = Object.keys(colors).includes(color) ? color : 'blue';
          const line = el(profiles,'div','','auth-row');
          const select = button(line,name,async () => {
            if (!live()) return;
            const result = await api.post('/Spesh/Profiles/' + pid + '/Select',{});
            if (!live()) return;
            const profile = result.profile || result.Profile || {};
            const uid = result.userId || result.UserId;
            const token = result.accessToken || result.AccessToken;
            const primary = pid === 'main';
            if ((profile.id || profile.Id) !== pid || !uid ||
                (primary ? token || id(uid) !== id(s.uid) : !token || token === s.token || id(uid) === id(s.uid)))
              throw new Error(translate('Invalid viewing profile.'));
            const next = primary ? s : {base:s.base,uid,token,owner:s,name:profile.name || profile.Name};
            await verify(next,!primary);
            if (live()) { api.use(next); home(); }
          });
          if (!first) first = select;
          if(select.classList){
            select.classList.add('viewer-tile');
            select.style.setProperty('--avatar',colors[avatar]);
            select.dataset.face=pid==='main'?'owner':'member';
          }
          const change = button(line,translate('Edit {0}').replace('{0}', () => name),() => edit(change,pid,name,avatar));
        });
        if (!first) throw new Error();
        if (initial) first.focus();
        if (rows.length < 3) {
          const add = button(profiles,translate('Create profile'),() => edit(add,null,'','blue'));
          if(add.classList){
            add.classList.add('viewer-tile','viewer-add');
            add.textContent=translate('Add profile');
          }
        }
        decorate();
      } catch (_) {
        if (!live()) return;
        if (initial) return home();
        if (main.parentNode) main.parentNode.classList.remove('viewer-shell');
        el(profiles,'p',translate('Viewing profiles unavailable. Check SpeshTV Core on this server.'));
      }
    }
    await loadProfiles(atLaunch);
  };
})();
