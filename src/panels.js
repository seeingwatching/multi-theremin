function panelsModule(app) {
  const ROW = 34;
  const opts = (list) => list.map((v) => (Array.isArray(v) ? v : [v, v]));
  const sec = (label) => ({ t: 'sec', label });
  const range = (key, label, min, max, step) => ({ t: 'slider', key, label, min, max, step });
  const flag = (key, label) => ({ t: 'toggle', key, label });
  const pick = (key, label, list) => ({ t: 'choice', key, label, list: opts(list) });
  const color = (key, label) => ({ t: 'color', key, label });
  const act = (label, run) => ({ t: 'button', label, run });
  const SWATCHES = ['#00F3FF', '#7CFF6B', '#FFD23F', '#FF8A3D', '#FF2D75', '#B57BFF', '#4D7CFF', '#FFFFFF', '#2A0A6B', '#FFF3B0'];

  const LEFT = [
    sec('Play'),
    pick('perf', 'Performance', [['eco', 'Eco 30 fps'], ['full', 'Smooth 60 fps']]),
    pick('inputMode', 'Input', [['touch', 'Touch + keys'], ['hand', 'Hand camera']]),
    flag('hold', 'Hold notes (tap again off)'),
    act('Stop all notes', () => app.audio.panic()),
    sec('Hearing safety'),
    range('volume', 'Master volume', 0, 1, 0.01),
    range('compThreshold', 'Comp. threshold dB', -40, -12, 1),
    range('compRatio', 'Comp. ratio', 2, 20, 1),
    range('ceiling', 'Limiter ceiling dB', -24, -3, 1),
    sec('Tuning'),
    pick('scale', 'Scale', [['continuous', 'Continuous'], ['minor_pentatonic', 'Minor pent.'], ['major_pentatonic', 'Major pent.'], ['natural_minor', 'Natural minor'], ['dorian', 'Dorian'], ['phrygian', 'Phrygian'], ['blues', 'Blues'], ['chromatic', 'Chromatic']]),
    pick('rootNote', 'Root note', app.NOTE_NAMES),
    range('baseOctave', 'Base octave', 1, 4, 1),
    range('portamento', 'Pitch glide', 0, 0.5, 0.01),
    pick('yMapping', 'Y axis', [['filter_only', 'Filter'], ['filter_resonance', 'Filter + reso'], ['volume_filter', 'Volume + filter'], ['distortion_filter', 'Drive + filter']]),
    sec('Tone'),
    pick('oscShape', 'Wave', [['triangle', 'Triangle'], ['sawtooth', 'Sawtooth'], ['square', 'Square'], ['sine', 'Sine']]),
    range('subBass', 'Sub bass', 0, 1, 0.05),
    range('growl', 'Growl', 0, 1, 0.02),
    sec('Effects'),
    range('distortion', 'Distortion', 0, 1, 0.02),
    range('bitcrush', 'Bitcrush', 0, 1, 0.02),
    range('delay', 'Delay', 0, 1, 0.02),
    range('reverb', 'Reverb', 0, 1, 0.02)
  ];
  const RIGHT = [
    sec('Export'),
    act('Settings + state (JSON)', () => app.exporter.json()),
    act('PNG (transparent)', () => app.exporter.png()),
    act('JPG', () => app.exporter.jpg()),
    act('SVG', () => app.exporter.saveSvg()),
    pick('clipLength', 'Clip length', [['5', '5 s'], ['10', '10 s'], ['20', '20 s'], ['60', '60 s']]),
    act('WebM (transparent) rec / stop', () => app.exporter.record('webm')),
    act('MP4 rec / stop', () => app.exporter.record('mp4')),
    act('Reactive HTML', () => app.exporter.saveHtml('bass-theremin-reactive.html')),
    act('Backup index.html', () => app.exporter.saveHtml('index.html')),
    act('Code inspector  ( ` )', () => app.inspector.open()),
    sec('Visuals'),
    color('themeColor', 'Theme color'),
    flag('showWaveform', 'Waveform'),
    flag('showParticles', 'Sparks'),
    act('Reset all settings', () => { app.audio.panic(); Object.assign(app.settings, app.DEFAULTS); app.apply('inputMode'); app.visuals.clearHeat(); }),
    sec('Hand tracking'),
    pick('handCount', 'Hands', ['2', '1']),
    pick('playGate', 'Notes from', [['fingers', 'Raised fingers'], ['pinch', 'Pinch'], ['index', 'Index tips']]),
    range('trackSmoothing', 'Smoothing', 0, 0.9, 0.05),
    range('confidence', 'Confidence', 0.3, 0.9, 0.05),
    range('cameraOpacity', 'Camera opacity', 0, 1, 0.05),
    flag('mirrorFeed', 'Mirror feed'),
    flag('showSkeleton', 'Hand skeleton'),
    sec('Thermal trail'),
    flag('thermalTrail', 'Thermal trail'),
    pick('heatPalette', 'Palette', [['fire', 'Fire'], ['viridis', 'Viridis'], ['coolwarm', 'Cool-warm'], ['mono', 'Mono'], ['custom', 'Custom']]),
    color('heatLow', 'Low heat (custom)'),
    color('heatMid', 'Mid heat (custom)'),
    color('heatHigh', 'High heat (custom)'),
    range('heatSize', 'Brush size', 10, 90, 2),
    range('heatStrength', 'Brush strength', 0.1, 1, 0.05),
    range('heatDecay', 'Cooling', 0.1, 2, 0.05),
    range('heatDiffusion', 'Diffusion', 0, 1, 0.05),
    act('Clear heat', () => app.visuals.clearHeat())
  ];

  let hits = [];
  const heights = { left: 0, right: 0 };
  const rowHeight = (item) => (item.t === 'slider' ? 40 : item.t === 'color' ? 44 : ROW);

  function layout(side, items) {
    let y = 46 - app.panels.scroll[side];
    let closed = false;
    const x = side === 'left' ? 0 : app.canvas.width - app.PANEL_W;
    const out = [];
    items.forEach((item) => {
      if (item.t === 'sec') closed = !!app.panels.closed[item.label];
      else if (closed) return;
      out.push({ side, item, x: x + 12, y, w: app.PANEL_W - 24, h: rowHeight(item) });
      y += rowHeight(item);
    });
    heights[side] = y + app.panels.scroll[side];
    return out;
  }

  function box(g, x, y, w, h, fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
  function label(g, text, x, y, fill, align, max) { g.fillStyle = fill; g.textAlign = align || 'left'; g.fillText(text, x, y, max); }

  function drawRow(g, r) {
    const { item, x, y, w, h } = r;
    const value = app.settings[item.key];
    const theme = app.settings.themeColor;
    g.font = '12px system-ui, sans-serif';
    if (item.t === 'sec') {
      g.font = '700 12px system-ui, sans-serif';
      label(g, (app.panels.closed[item.label] ? '▸ ' : '▾ ') + item.label.toUpperCase(), x, y + h / 2 + 3, '#ffffff');
      box(g, x, y + h - 5, w, 1, '#34343e');
    } else if (item.t === 'slider') {
      label(g, item.label, x, y + 14, '#c9c9d2');
      label(g, String(Number(value.toFixed(2))), x + w, y + 14, '#ffffff', 'right');
      box(g, x, y + 25, w, 4, '#34343e');
      const t = (value - item.min) / (item.max - item.min);
      box(g, x, y + 25, w * t, 4, theme);
      box(g, x + (w - 8) * t, y + 19, 8, 16, '#ffffff');
    } else if (item.t === 'toggle') {
      label(g, item.label, x, y + h / 2 + 4, '#c9c9d2');
      box(g, x + w - 34, y + 9, 34, 16, value ? theme : '#34343e');
      box(g, x + w - (value ? 15 : 32), y + 11, 13, 12, value ? '#111115' : '#9a9aa6');
    } else if (item.t === 'choice') {
      label(g, item.label, x, y + h / 2 + 4, '#c9c9d2', 'left', 88);
      box(g, x + 92, y + 4, w - 92, h - 8, '#26262f');
      const found = item.list.find((o) => o[0] === value);
      label(g, '‹  ' + (found ? found[1] : value) + '  ›', x + 92 + (w - 92) / 2, y + h / 2 + 4, '#ffffff', 'center', w - 100);
    } else if (item.t === 'color') {
      label(g, item.label, x, y + 14, '#c9c9d2');
      SWATCHES.forEach((c, i) => {
        const sx = x + i * (w / SWATCHES.length);
        if (c.toLowerCase() === String(value).toLowerCase()) box(g, sx, y + 19, 22, 22, '#ffffff');
        box(g, sx + 3, y + 22, 16, 16, c);
      });
    } else {
      box(g, x, y + 3, w, h - 6, '#26262f');
      label(g, item.label, x + w / 2, y + h / 2 + 4, '#ffffff', 'center', w - 10);
    }
  }

  function draw(g) {
    const W = app.canvas.width;
    const H = app.canvas.height;
    hits = [];
    g.textBaseline = 'alphabetic';
    ['left', 'right'].forEach((side) => {
      const open = app.panels[side];
      const px = side === 'left' ? 0 : W - app.PANEL_W;
      if (open) {
        box(g, px, 0, app.PANEL_W, H, '#18181e');
        const rows = layout(side, side === 'left' ? LEFT : RIGHT);
        g.save();
        g.beginPath();
        g.rect(px, 44, app.PANEL_W, H - 44);
        g.clip();
        rows.forEach((r) => { if (r.y < H && r.y + r.h > 44) { drawRow(g, r); hits.push(r); } });
        g.restore();
        g.font = '700 13px system-ui, sans-serif';
        label(g, side === 'left' ? 'SOUND' : 'STAGE + EXPORT', px + (side === 'left' ? 12 : 52), 27, app.settings.themeColor);
      }
      const bx = side === 'left' ? (open ? app.PANEL_W - 40 : 6) : (open ? px + 6 : W - 40);
      box(g, bx, 6, 34, 32, '#2e2e39');
      g.font = '700 15px system-ui, sans-serif';
      label(g, open ? (side === 'left' ? '‹' : '›') : '☰', bx + 17, 27, '#ffffff', 'center');
      hits.push({ item: { t: 'tab', side }, x: bx, y: 6, w: 34, h: 32 });
    });
  }

  const sideAt = (p) => (app.panels.left && p.x < app.PANEL_W ? 'left' : app.panels.right && p.x > app.canvas.width - app.PANEL_W ? 'right' : null);

  function scroll(side, dy) {
    const max = Math.max(0, heights[side] - app.canvas.height + 12);
    app.panels.scroll[side] = Math.max(0, Math.min(max, app.panels.scroll[side] + dy));
    app.dirty = true;
  }

  function slide(r, p) {
    const { item } = r;
    const t = Math.max(0, Math.min(1, (p.x - r.x) / r.w));
    const v = item.min + Math.round(t * (item.max - item.min) / item.step) * item.step;
    app.settings[item.key] = Number(v.toFixed(3));
    app.apply(item.key);
  }

  function tap(r, p) {
    const { item } = r;
    if (item.t === 'tab') app.panels[item.side] = !app.panels[item.side];
    else if (item.t === 'sec') app.panels.closed[item.label] = !app.panels.closed[item.label];
    else if (item.t === 'toggle') { app.settings[item.key] = !app.settings[item.key]; app.apply(item.key); }
    else if (item.t === 'choice') {
      const i = item.list.findIndex((o) => o[0] === app.settings[item.key]);
      const dir = p.x < r.x + 92 + (r.w - 92) / 3 ? -1 : 1;
      app.settings[item.key] = item.list[(i + dir + item.list.length) % item.list.length][0];
      app.apply(item.key);
    } else if (item.t === 'color') {
      const i = Math.max(0, Math.min(SWATCHES.length - 1, Math.floor((p.x - r.x) / r.w * SWATCHES.length)));
      app.settings[item.key] = SWATCHES[i];
      app.apply(item.key);
    } else if (item.t === 'button') item.run();
    app.persist();
    app.dirty = true;
  }

  const drags = new Map();
  app.ui = {
    draw, scroll, sideAt,
    down: (id, p) => {
      const tab = hits.find((r) => r.item.t === 'tab' && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
      const side = sideAt(p);
      if (!tab && !side) return false;
      const hit = tab || hits.find((r) => r.side === side && p.y >= 44 && p.y >= r.y && p.y < r.y + r.h);
      if (hit && hit.item.t === 'slider') { drags.set(id, { slider: hit }); slide(hit, p); }
      else drags.set(id, { hit, side, start: p, last: p.y, moved: false });
      return true;
    },
    move: (id, p) => {
      const d = drags.get(id);
      if (!d) return false;
      if (d.slider) slide(d.slider, p);
      else if (d.side && (d.moved || Math.abs(p.y - d.start.y) > 8)) {
        d.moved = true;
        scroll(d.side, d.last - p.y);
        d.last = p.y;
      }
      return true;
    },
    up: (id) => {
      const d = drags.get(id);
      if (!d) return false;
      drags.delete(id);
      // buttons fire on release, so a drag can scroll the panel instead
      if (!d.slider && !d.moved && d.hit) tap(d.hit, d.start);
      else app.persist();
      return true;
    }
  };
}