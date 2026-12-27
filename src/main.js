function mainModule(app) {
  const canvas = app.canvas;
  const controls = app.env.controls;
  const KEY_ROWS = [
    ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
    ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
    ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight']
  ];
  const listeners = [];
  const touches = new Set();
  let toast = { text: '', until: 0 };
  let frameId = 0;
  let last = performance.now();
  let lastDraw = 0;
  let size = '';
  let applied = '';

  const on = (target, type, fn, options) => { target.addEventListener(type, fn, options); listeners.push([target, type, fn, options]); };

  app.toast = (text) => { toast = { text, until: performance.now() + 3500 }; app.dirty = true; };
  app.apply = (key) => {
    if (key === 'inputMode') {
      app.audio.panic();
      if (app.settings.inputMode === 'hand') app.hands.start();
      else app.hands.stop();
    }
    if (key === 'hold' || key === 'scale' || key === 'rootNote' || key === 'baseOctave') app.audio.panic();
    if (key === 'thermalTrail') app.visuals.clearHeat();
    app.audio.update();
    app.dirty = true;
  };
  app.persist = () => {
    const snapshot = JSON.parse(JSON.stringify(app.exporter.state()));
    applied = JSON.stringify(snapshot);
    controls.set('canvasState', snapshot);
  };

  function applyState(snapshot) {
    if (!snapshot || snapshot.version !== 1 || JSON.stringify(snapshot) === applied) return;
    applied = JSON.stringify(snapshot);
    const mode = app.settings.inputMode;
    Object.assign(app.settings, app.DEFAULTS, snapshot.settings || {});
    if (snapshot.panels) Object.assign(app.panels, JSON.parse(JSON.stringify(snapshot.panels)));
    if (mode !== app.settings.inputMode) app.apply('inputMode');
    app.audio.update();
    app.dirty = true;
  }

  // Every finger is its own pointer id, so each one gets its own voice
  function point(e) {
    const area = app.playArea();
    const p = app.env.api.getMousePos(e);
    return { p, nx: Math.max(0, Math.min(1, (p.x - area.x) / area.w)), ny: Math.max(0, Math.min(1, p.y / canvas.height)) };
  }

  on(canvas, 'pointerdown', (e) => {
    e.preventDefault();
    canvas.focus();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    app.audio.init();
    const { p, nx, ny } = point(e);
    app.dirty = true;
    if (app.view.open) return app.inspector.down(p);
    if (!app.clean && app.ui.down(e.pointerId, p)) return;
    if (app.settings.inputMode === 'hand') return;
    if (app.settings.hold) {
      const lane = app.pitchAt(nx);
      const held = Array.from(app.voices.values()).find((v) => (lane.lane >= 0 ? v.lane === lane.lane : Math.abs(v.nx - nx) < 0.025));
      if (held) return app.audio.noteOff(held.id);
      return app.audio.noteOn('held-' + Math.round(nx * 1000), nx, ny);
    }
    touches.add(e.pointerId);
    app.audio.noteOn('touch-' + e.pointerId, nx, ny);
  });

  on(canvas, 'pointermove', (e) => {
    const { p, nx, ny } = point(e);
    if (app.view.open) return app.inspector.move(p);
    if (app.ui.move(e.pointerId, p)) return;
    if (touches.has(e.pointerId)) app.audio.move('touch-' + e.pointerId, nx, ny);
  });

  const release = (e) => {
    if (app.view.open) return app.inspector.up();
    if (app.ui.up(e.pointerId)) return;
    touches.delete(e.pointerId);
    app.audio.noteOff('touch-' + e.pointerId);
  };
  on(canvas, 'pointerup', release);
  on(canvas, 'pointercancel', release);
  on(canvas, 'contextmenu', (e) => e.preventDefault());

  on(canvas, 'wheel', (e) => {
    const p = app.env.api.getMousePos(e);
    if (app.view.open) {
      e.preventDefault();
      app.inspector.scroll(Math.sign(e.deltaY) * (e.shiftKey ? 0 : 3), Math.sign(e.shiftKey ? e.deltaY : e.deltaX) * 6);
    } else if (app.ui.sideAt(p)) {
      e.preventDefault();
      e.stopPropagation();
      app.ui.scroll(app.ui.sideAt(p), e.deltaY);
    }
  }, { passive: false });

  on(window, 'keydown', (e) => {
    if (e.code === 'Backquote') { e.preventDefault(); app.inspector.toggle(); return; }
    if (app.view.open) {
      const mod = e.ctrlKey || e.metaKey;
      const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -4], ArrowRight: [0, 4], PageUp: [-35, 0], PageDown: [35, 0], Home: [-1e6, -1e6], End: [1e6, 0] };
      if (e.code === 'Escape') app.inspector.close();
      else if (mod && e.code === 'KeyC') { e.preventDefault(); app.inspector.copySelection(); }
      else if (mod && e.code === 'KeyA') { e.preventDefault(); app.inspector.selectAll(); }
      else if (moves[e.code]) { e.preventDefault(); app.inspector.scroll(moves[e.code][0], moves[e.code][1]); }
      return;
    }
    if (e.code === 'Escape') { app.exporter.stop(); app.audio.panic(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const row = KEY_ROWS.findIndex((r) => r.includes(e.code));
    if (row < 0) return;
    e.preventDefault();
    const lanes = app.lanes().length || 24;
    const degree = (KEY_ROWS[row].indexOf(e.code) + row * 6) % lanes;
    const id = 'key-' + e.code;
    if (app.settings.hold && app.voices.has(id)) app.audio.noteOff(id);
    else app.audio.noteOn(id, (degree + 0.5) / lanes, 0.62 - row * 0.12);
  });
  on(window, 'keyup', (e) => { if (!app.settings.hold) app.audio.noteOff('key-' + e.code); });
  on(window, 'blur', () => { if (!app.settings.hold) app.audio.panic(); });

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    const eco = app.settings.perf === 'eco';
    if (now - last < (eco ? 30 : 0)) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    app.hands.update(performance.now());
    app.visuals.step(dt);
    app.exporter.frame();
    if (size !== canvas.width + 'x' + canvas.height) { size = canvas.width + 'x' + canvas.height; app.dirty = true; }
    const moving = app.visuals.busy() || (app.voices.size && app.settings.showWaveform) || (app.hands.frame !== null);
    // Idle stage: nothing moves, so nothing is repainted (a slow refresh covers host clears)
    if (!app.dirty && !moving && now - lastDraw < 1000) return;
    app.dirty = false;
    lastDraw = now;
    render();
  }

  function render() {
    const g = app.ctx;
    if (app.view.open) app.inspector.draw(g);
    else if (app.clean) app.visuals.draw(g, { clean: true, transparent: app.clean.transparent });
    else {
      app.visuals.draw(g, { clean: false, transparent: false });
      app.ui.draw(g);
    }
    if (!app.clean && performance.now() < toast.until) {
      g.font = '600 13px system-ui, sans-serif';
      const w = g.measureText(toast.text).width + 32;
      g.fillStyle = '#ffffff';
      g.fillRect((canvas.width - w) / 2, canvas.height - 84, w, 32);
      g.fillStyle = '#111115';
      g.textAlign = 'center';
      g.fillText(toast.text, canvas.width / 2, canvas.height - 63);
    }
  }

  canvas.tabIndex = 0;
  canvas.style.outline = 'none';
  canvas.style.touchAction = 'none';
  // hidden host switch: false starts with both panels collapsed
  const showPanels = (value) => { if (value === false) app.panels.left = app.panels.right = false; app.dirty = true; };
  controls.onChange('showPanels', showPanels);
  controls.onChange('canvasState', applyState);
  applyState(controls.get('canvasState'));
  showPanels(controls.get('showPanels'));
  if (app.settings.inputMode === 'hand') app.hands.start();
  render();
  frameId = requestAnimationFrame(frame);

  app.destroy = () => {
    cancelAnimationFrame(frameId);
    listeners.forEach(([t, type, fn, options]) => t.removeEventListener(type, fn, options));
    app.exporter.stop();
    app.hands.stop();
    app.audio.close();
  };
}