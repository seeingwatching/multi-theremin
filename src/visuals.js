function visualsModule(app) {
  const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  const HW = 120;
  const HH = 80;
  let heat = new Float32Array(HW * HH);
  let next = new Float32Array(HW * HH);
  const heatCanvas = new OffscreenCanvas(HW, HH);
  const heatCtx = heatCanvas.getContext('2d');
  const image = heatCtx.createImageData(HW, HH);
  let sparks = [];
  app.BONES = BONES;

  const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };

  function step(dt) {
    const s = app.settings;
    const area = app.playArea();
    const c = app.canvas;
    if (s.showParticles) {
      app.voices.forEach((v) => {
        if (sparks.length < 80) sparks.push({ nx: v.nx, ny: v.ny, vx: (Math.random() - 0.5) * 0.15, vy: -Math.random() * 0.2, life: 0.6 });
      });
    }
    sparks = sparks.filter((p) => { p.life -= dt; p.nx += p.vx * dt; p.ny += p.vy * dt; return p.life > 0; });
    if (!s.thermalTrail) return;
    const radius = Math.max(1, s.heatSize / c.width * HW);
    app.voices.forEach((v) => {
      const gx = (area.x + v.nx * area.w) / c.width * HW;
      const gy = v.ny * HH;
      for (let j = Math.max(0, Math.floor(gy - radius)); j <= Math.min(HH - 1, gy + radius); j++) {
        for (let i = Math.max(0, Math.floor(gx - radius)); i <= Math.min(HW - 1, gx + radius); i++) {
          const f = 1 - Math.hypot(i - gx, j - gy) / radius;
          if (f > 0) heat[j * HW + i] = Math.min(1, heat[j * HW + i] + f * s.heatStrength * 0.3);
        }
      }
    });
    const keep = Math.exp(-s.heatDecay * dt * 1.6);
    let hot = false;
    for (let j = 0; j < HH; j++) {
      for (let i = 0; i < HW; i++) {
        const k = j * HW + i;
        const blur = (heat[i ? k - 1 : k] + heat[i < HW - 1 ? k + 1 : k] + heat[j ? k - HW : k] + heat[j < HH - 1 ? k + HW : k]) / 4;
        next[k] = (heat[k] + (blur - heat[k]) * s.heatDiffusion) * keep;
        if (next[k] > 0.012) hot = true;
      }
    }
    const swap = heat; heat = next; next = swap;
    app.heatActive = hot;
  }

  function drawHeat(g) {
    const s = app.settings;
    const stops = (s.heatPalette === 'custom' ? [s.heatLow, s.heatMid, s.heatHigh] : app.PALETTES[s.heatPalette]).map(rgb);
    for (let k = 0; k < heat.length; k++) {
      const t = Math.min(1, heat[k] * 1.25);
      const a = stops[t < 0.5 ? 0 : 1];
      const b = stops[t < 0.5 ? 1 : 2];
      const u = t < 0.5 ? t * 2 : t * 2 - 1;
      for (let c = 0; c < 3; c++) image.data[k * 4 + c] = a[c] + (b[c] - a[c]) * u;
      image.data[k * 4 + 3] = heat[k] < 0.012 ? 0 : Math.min(225, heat[k] * 650);
    }
    heatCtx.putImageData(image, 0, 0);
    g.drawImage(heatCanvas, 0, 0, app.canvas.width, app.canvas.height);
  }

  // options.clean = artwork only, full width; options.transparent = no backdrop
  function draw(g, options) {
    const s = app.settings;
    const W = app.canvas.width;
    const H = app.canvas.height;
    const area = options.clean ? { x: 0, w: W } : app.playArea();
    g.clearRect(0, 0, W, H);
    if (!options.transparent) {
      g.fillStyle = '#111115';
      g.fillRect(0, 0, W, H);
      if (s.inputMode === 'hand' && app.hands.frame) {
        const r = app.hands.rect();
        g.save();
        g.globalAlpha = s.cameraOpacity;
        if (s.mirrorFeed) { g.translate(W, 0); g.scale(-1, 1); }
        g.drawImage(app.hands.frame.canvas, r.x, r.y, r.w, r.h);
        g.restore();
      }
    }
    const lanes = app.lanes();
    const count = lanes.length || 8;
    const laneW = area.w / count;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = (laneW > 40 ? 12 : 9) + 'px system-ui, sans-serif';
    for (let i = 0; i < count; i++) {
      const x = area.x + i * laneW;
      const root = lanes[i] && lanes[i].midi % 12 === app.rootMidi() % 12;
      g.fillStyle = root ? s.themeColor : '#8a8a96';
      g.globalAlpha = root ? 0.45 : 0.18;
      g.fillRect(Math.round(x), 48, 1, H - 100);
      g.globalAlpha = 1;
      if (lanes[i]) g.fillText(lanes[i].name, x + laneW / 2, H - 30);
    }
    if (s.thermalTrail && app.heatActive) drawHeat(g);
    app.voices.forEach((v) => {
      const x = area.x + v.nx * area.w;
      const y = v.ny * H;
      g.fillStyle = s.themeColor;
      if (v.lane >= 0) {
        g.globalAlpha = 0.14;
        g.fillRect(area.x + v.lane * laneW, 48, laneW, H - 100);
        g.globalAlpha = 1;
      }
      g.fillRect(x - 11, y - 11, 22, 22);
      g.fillStyle = '#ffffff';
      g.font = '600 13px system-ui, sans-serif';
      g.fillText(v.name, x, y - 18);
    });
    g.fillStyle = s.themeColor;
    sparks.forEach((p) => g.fillRect(area.x + p.nx * area.w, p.ny * H, 3, 3));
    if (s.showWaveform) {
      const wave = app.audio.wave();
      if (wave) {
        g.strokeStyle = s.themeColor;
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < wave.length; i += 2) g.lineTo(area.x + i / (wave.length - 1) * area.w, H / 2 + (wave[i] - 128) / 128 * H * 0.25);
        g.stroke();
      }
    }
    if (s.inputMode === 'hand' && s.showSkeleton) {
      g.strokeStyle = s.themeColor;
      g.lineWidth = 2;
      app.hands.list.forEach((hand) => {
        g.beginPath();
        BONES.forEach(([a, b]) => { g.moveTo(hand.pts[a].x, hand.pts[a].y); g.lineTo(hand.pts[b].x, hand.pts[b].y); });
        g.stroke();
      });
    }
    if (!options.clean) {
      g.fillStyle = '#c9c9d2';
      g.font = '13px system-ui, sans-serif';
      const msg = s.inputMode === 'hand' && app.hands.status ? app.hands.status
        : app.voices.size ? app.voices.size + ' notes   |   compressor ' + app.audio.reduction().toFixed(0) + ' dB'
        : s.inputMode === 'hand' ? 'Show your hands: raised fingers play notes' : 'Touch with several fingers, or use keys Z–/ A–\' Q–]';
      g.fillText(msg, area.x + area.w / 2, 30, area.w - 90);
      if (app.hands.frame) { g.fillStyle = '#ff4d5e'; g.fillText('● CAMERA', area.x + area.w / 2, H - 9); }
    }
    g.globalAlpha = 1;
  }

  app.visuals = {
    draw, step,
    clearHeat: () => { heat.fill(0); next.fill(0); app.heatActive = false; },
    busy: () => sparks.length > 0 || (app.settings.thermalTrail && app.heatActive)
  };
}