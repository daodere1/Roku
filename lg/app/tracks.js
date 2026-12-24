(function () {
  'use strict';
  const translate = typeof window !== 'undefined' && window.t || (value => value);

  window.addTracks = function (box, item) {
    const source = item.MediaSources && item.MediaSources[0] || {};
    const streams = source.MediaStreams && source.MediaStreams.length ? source.MediaStreams : item.MediaStreams || [];
    ['Audio', 'Subtitle'].forEach(type => {
      const tracks = streams.filter(t => t.Type === type && Number.isInteger(t.Index) && t.Index >= 0);
      if (!tracks.length) return;
      const key = type + 'StreamIndex';
      const choices = tracks.map(t => ({
        index: t.Index,
        label: (t.DisplayTitle || t.Title || [t.Language, t.Codec].filter(Boolean).join(' ') || translate(type)) +
          (t.IsExternal ? ' ' + translate('(external)') : '') + ' #' + t.Index
      }));
      if (type === 'Subtitle') choices.unshift({ index: -1, label: translate('Off') });
      const current = item[key] == null ? source['Default' + key] : item[key];
      let at = choices.findIndex(c => c.index === current);
      if (at < 0) at = Math.max(0, choices.findIndex(c => tracks.some(t => t.IsDefault && t.Index === c.index)));
      const title = () => translate(type === 'Subtitle' ? 'Subtitles' : type) + ': ' + choices[at].label;
      const control = button(box, title(), () => {
        at = (at + 1) % choices.length;
        item[key] = choices[at].index;
        control.textContent = title();
      });
      item[key] = choices[at].index;
    });
  };
})();
