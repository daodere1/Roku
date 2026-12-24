(function () {
  'use strict';

  const retryKey = 'spesh.lg.pin.retry';
  const iterations = 600000;
  let checking = false;

  async function digest(pin, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin),
      'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations, salt: new Uint8Array(salt)
    }, key, 256);
    return Array.from(new Uint8Array(bits));
  }

  function promptPin(record, done) {
    const main = screen('Parental controls', false);
    const panel = el(main, 'div', '', 'parent-pin');
    if (!window.crypto || !crypto.subtle || !window.TextEncoder) {
      el(panel, 'p', 'Secure PIN entry is unavailable.');
      button(panel, 'Back', back).focus();
      return;
    }
    function field(label) {
      const input = el(el(panel, 'label', label), 'input');
      input.type = 'password';
      input.setAttribute('inputmode', 'numeric');
      input.autocomplete = 'off';
      input.maxLength = 8;
      return input;
    }
    const first = field(record ? 'Enter device PIN' : 'Create device PIN');
    const confirm = record ? null : field('Confirm device PIN');
    el(panel, 'p', 'Use 4 to 8 digits.');
    const status = el(panel, 'p');
    status.setAttribute('role', 'status');
    function retry() {
      const state = JSON.parse(localStorage.getItem(retryKey) || '{"count":0,"until":0}');
      const seconds = Math.ceil((state.until - Date.now()) / 1000);
      if (seconds > 0) {
        status.textContent = t('Try again in {seconds} seconds.').replace('{seconds}', seconds);
        return null;
      }
      return state;
    }
    const submit = button(panel, 'Continue', async () => {
      if (checking || !main.current()) return;
      const pin = first.value;
      if (!/^[0-9]{4,8}$/.test(pin)) {
        first.focus();
        return notice('Use 4 to 8 digits.');
      }
      if (confirm && confirm.value !== pin) {
        confirm.value = '';
        confirm.focus();
        return notice('PINs do not match.');
      }
      first.value = '';
      if (confirm) confirm.value = '';
      checking = true;
      let result;
      try {
        const state = record && retry();
        if (record && !state) return;
        status.textContent = t('Checking PIN…');
        const salt = record ? record.salt : Array.from(crypto.getRandomValues(new Uint8Array(16)));
        const hash = await digest(pin, salt);
        if (record && JSON.stringify(hash) !== JSON.stringify(record.hash)) {
          state.count++;
          if (state.count >= 5) {
            state.until = Date.now() + 60000;
            state.count = 0;
          }
          localStorage.setItem(retryKey, JSON.stringify(state));
          if (main.current()) {
            if (retry()) status.textContent = t('Incorrect PIN.');
            first.focus();
          }
          return;
        }
        localStorage.removeItem(retryKey);
        result = record || {salt, hash, iterations};
      } catch (_) {
        status.textContent = t('Secure PIN entry is unavailable.');
        return;
      } finally {
        checking = false;
      }
      if (main.current()) {
        panel.textContent = '';
        return done(result);
      }
    });
    button(panel, 'Back', back);
    first.onkeydown = e => {
      if (e.key === 'Enter') confirm ? confirm.focus() : submit.click();
    };
    if (confirm) confirm.onkeydown = e => { if (e.key === 'Enter') submit.click(); };
    first.focus();
  }

  window.parentGate = function (callback) {
    const record = family.pin();
    return record ? promptPin(record, () => callback()) : callback();
  };

  window.openParental = function () {
    promptPin(family.pin(), edit);
  };

  function edit(record) {
    const main = screen('Parental controls', false);
    const panel = el(main, 'div', '', 'parent-settings');
    const rules = family.rules();
    let kids = family.kids(), unrated = rules.unrated;
    const severity = name => family.severity(name);
    const ranked = n => n !== 500 && n !== 999;
    let ratings = rules.ratings.slice();
    const mode = button(panel, '', () => { kids = !kids; refresh(); });
    el(panel, 'p', 'Kids Mode hides external catalogs, account switching and Live TV. Set rating limits separately.');
    const save = button(panel, 'Save', () => {
      if (main.current()) return family.save({ratings, unrated}, kids, record);
    });
    button(panel, 'Cancel', back);
    el(panel, 'h2', 'Blocked ratings for this account');
    el(panel, 'p', 'Blocking a ranked rating also blocks stronger ratings.');
    const unknown = button(panel, '', () => { unrated = !unrated; refresh(); });
    const grid = el(panel, 'div', '', 'parent-ratings');
    const entries = new Map();
    function refresh() {
      mode.textContent = t(kids ? 'Exit Kids Mode' : 'Enable Kids Mode');
      unknown.textContent = t('Block unrated');
      unknown.setAttribute('aria-pressed', String(unrated));
      const limit = Math.min(...ratings.map(severity).filter(ranked));
      entries.forEach(({node, level, name}) => {
        const blocked = ranked(level) ? level >= limit :
          ratings.some(r => r.toUpperCase() === name.toUpperCase());
        node.setAttribute('aria-pressed', String(blocked));
      });
    }
    function add(value) {
      if (typeof value !== 'string') return;
      const name = value.trim(), key = name.toUpperCase();
      if (!name || entries.has(key)) return;
      const level = severity(name);
      if (level === 999) return;
      const node = button(grid, '', () => {
        const blocked = node.getAttribute('aria-pressed') === 'true';
        if (blocked && ranked(level) && ratings.some(r => ranked(severity(r)) && severity(r) < level)) {
          return notice('Unblock the lower rating first.');
        }
        if (blocked) {
          ratings = ratings.filter(r => ranked(level) ? severity(r) !== level : r.toUpperCase() !== key);
        } else ratings.push(name);
        refresh();
      });
      node.textContent = name;
      entries.set(key, {node, name, level});
    }
    ['G','PG','PG-13','R','NC-17','TV-Y','TV-Y7','TV-G','TV-PG','TV-14','TV-MA']
      .concat(ratings).forEach(add);
    refresh();
    mode.focus();
    api.list('/ParentalRatings', {}).then(data => {
      if (!main.current()) return;
      data.forEach(item => add(typeof item === 'string' ? item : item.Name));
      refresh();
    }).catch(() => { if (main.current()) notice('Could not load server ratings.'); });
  }
})();
