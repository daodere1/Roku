(function () {
  'use strict';
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  let current;

  function matches(entry, now) {
    const day = now.getDay();
    const weekend = day === 0 || day === 6;
    const name = entry.DayOfWeek;
    const seconds = now.getHours()*3600 + now.getMinutes()*60 + now.getSeconds();
    return (name === days[day] || name === 'Everyday' ||
      name === (weekend ? 'Weekend' : 'Weekday')) &&
      seconds >= Math.round(entry.StartHour*3600) && seconds <= Math.round(entry.EndHour*3600);
  }

  function same(state, session) {
    return state && session && state.uid === session.uid &&
      state.base === session.base && state.token === session.token;
  }

  function active(state) {
    return current === state && same(state, api.session());
  }

  function block(state) {
    if (state.panel && root.contains(state.panel)) return;
    if (playing) stop();
    cancelNext();
    generation++;
    historyStack = [];
    root.textContent = '';
    // No main or nav here: back() must never route around the gate.
    const panel = state.panel = el(el(root,'div','','login'),'div');
    el(panel,'h1','Access restricted');
    el(panel,'p','Your account cannot use this server right now.');
    button(panel,'Retry',async () => {
      if (active(state) && !await refresh(state) && active(state)) notice('Access is still restricted.');
    }).focus();
    button(panel,'Sign out',async () => {
      if (!active(state)) return;
      clearTimeout(state.timer);
      current = null;
      try { forgetActiveAccount(); }
      finally {
        try { await api.logout(); }
        finally { if (!api.session()) login(); }
      }
    });
  }

  async function evaluate(state) {
    let allowed = !state.panel;
    let delay = 900;
    try {
      const user = await api.list('/Users/' + encodeURIComponent(state.uid));
      if (!active(state)) return false;
      const policy = user && user.Policy;
      const entries = policy && Array.isArray(policy.AccessSchedules) ?
        policy.AccessSchedules.filter(e => e && (days.includes(e.DayOfWeek) ||
          ['Everyday','Weekend','Weekday'].includes(e.DayOfWeek)) &&
          Number.isFinite(e.StartHour) && Number.isFinite(e.EndHour) &&
          e.StartHour >= 0 && e.StartHour <= e.EndHour && e.EndHour <= 24) : [];
      allowed = !(policy && policy.IsDisabled);
      if (allowed && entries.length && !policy.IsAdministrator) {
        delay = 60;
        try { await api.list('/Users/Me'); }
        catch (error) {
          const now = new Date();
          allowed = error.status !== 401 && error.status !== 403 && entries.some(entry => matches(entry, now));
        }
      }
    } catch (error) {
      // A rejected user lookup can itself be the server enforcing access.
      if (error.status === 401 || error.status === 403) allowed = false;
      else if (error.status === 404 || error.status === 405) allowed = true;
      else delay = 15; // Retain the previous decision on transient failures.
      if (!allowed) delay = 15;
    }
    if (!active(state)) return false;
    if (!allowed) block(state);
    else state.panel = null;
    state.timer = setTimeout(() => refresh(state), delay*1000);
    return allowed;
  }

  async function check() {
    const session = api.session();
    if (!same(current, session)) {
      if (current) clearTimeout(current.timer);
      current = session && {uid:session.uid,base:session.base,token:session.token};
    }
    const state = current;
    if (!state || !state.uid) return true;
    if (state.pending) return state.pending;
    clearTimeout(state.timer);
    state.pending = evaluate(state);
    try { return await state.pending; }
    finally { state.pending = null; }
  }

  async function refresh(state) {
    if (!active(state) || document.hidden || state.pending) return false;
    const panel = state.panel;
    const allowed = await check();
    if (allowed && panel && active(state) && root.contains(panel)) await home();
    return allowed;
  }

  window.accessCheck = check;
  document.addEventListener('visibilitychange', () => {
    if (current && !document.hidden) refresh(current);
  });
})();
