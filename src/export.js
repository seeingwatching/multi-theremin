function exportModule(app) {
  let recording = null;

  function save(blob, name) {
    const a = document['createElement']('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // The Brik preview blocks file downloads, so text exports open as copyable code there
  function text(name, content, type) {
    if (app.env.standalone) save(new Blob([content], { type }), name);
    else app.inspector.open(name, content);
  }
  const state = () => ({ version: 1, settings: app.settings, panels: app.panels });
  const notes = () => Array.from(app.voices.values()).map((v) => ({ note: v.name, freq: v.freq, nx: v.nx, ny: v.ny }));
  const json = () => JSON.stringify(Object.assign(state(), { canvas: { width: app.canvas.width, height: app.canvas.height }, notes: notes() }), null, 2);

  function svg() {
    const W = app.canvas.width;
    const H = app.canvas.height;
    const s = app.settings;
    const lanes = app.lanes();
    const count = lanes.length || 8;
    const w = W / count;
    let out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="sans-serif" text-anchor="middle">\n';
    for (let i = 0; i < count; i++) {
      out += '  <rect x="' + (i * w).toFixed(1) + '" y="48" width="1" height="' + (H - 100) + '" fill="#8a8a96" opacity="0.4"/>\n';
      if (lanes[i]) out += '  <text x="' + ((i + 0.5) * w).toFixed(1) + '" y="' + (H - 30) + '" font-size="12" fill="#8a8a96">' + lanes[i].name + '</text>\n';
    }
    notes().forEach((n) => {
      out += '  <rect x="' + (n.nx * W - 11).toFixed(1) + '" y="' + (n.ny * H - 11).toFixed(1) + '" width="22" height="22" fill="' + s.themeColor + '"/>\n';
    });
    if (s.inputMode === 'hand') {
      app.hands.list.forEach((hand) => {
        const d = app.BONES.map(([a, b]) => 'M' + hand.pts[a].x.toFixed(1) + ' ' + hand.pts[a].y.toFixed(1) + 'L' + hand.pts[b].x.toFixed(1) + ' ' + hand.pts[b].y.toFixed(1)).join('');
        out += '  <path d="' + d + '" stroke="' + s.themeColor + '" stroke-width="2" fill="none"/>\n';
      });
    }
    return out + '</svg>\n';
  }

  function html() {
    const files = app.env.files;
    const tag = 'scr' + 'ipt';
    const sources = files.map((f) => f[1].toString()).join('\n\n');
    const list = files.map((f) => '  [' + JSON.stringify(f[0]) + ', ' + f[1].name + ']').join(',\n');
    const boot = JSON.stringify(JSON.parse(JSON.stringify(state())));
    return [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>Bass Theremin</title>',
      '<style>html,body{margin:0;height:100%;background:#111115}canvas{display:block;width:100vw;height:100vh;object-fit:contain;touch-action:none}</style>',
      '</head>',
      '<body>',
      '<canvas id="stage" width="' + app.canvas.width + '" height="' + app.canvas.height + '"></canvas>',
      '<' + tag + '>',
      sources,
      '',
      'standaloneBoot(' + boot + ', [\n' + list + '\n]);',
      '</' + tag + '>',
      '</body>',
      '</html>',
      ''
    ].join('\n');
  }

  async function image(type, ext) {
    const transparent = ext === 'png';
    if (app.env.standalone) {
      const off = new OffscreenCanvas(app.canvas.width, app.canvas.height);
      app.visuals.draw(off.getContext('2d'), { clean: true, transparent });
      save(await off.convertToBlob({ type, quality: 0.95 }), 'bass-theremin.' + ext);
      return;
    }
    app.clean = { transparent };
    app.visuals.draw(app.ctx, { clean: true, transparent });
    try {
      await app.env.api.capture({ format: ext, resolution: 1, quality: 0.95 });
      app.toast(ext.toUpperCase() + ' sent to Brik export');
    } catch (e) {
      app.toast(ext.toUpperCase() + ' export failed here — use the standalone index.html');
    }
    setTimeout(() => { app.clean = null; app.dirty = true; }, 400);
  }

  function stop() {
    if (!recording) return;
    const current = recording;
    recording = null;
    clearTimeout(current.timer);
    if (current.recorder) current.recorder.stop();
    else {
      app.env.api.stopRecording();
      app.clean = null;
    }
    app.dirty = true;
  }

  function record(format) {
    if (recording) return stop();
    const seconds = Number(app.settings.clipLength);
    const transparent = format === 'webm';
    try {
      if (app.env.standalone) {
        // a detached copy of the stage records the artwork without the panels
        const surface = app.canvas.cloneNode(false);
        const g = surface['getContext']('2d');
        app.visuals.draw(g, { clean: true, transparent });
        const wanted = format === 'mp4' ? ['video/mp4;codecs=avc1,mp4a', 'video/mp4'] : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
        const mimeType = wanted.find((m) => MediaRecorder.isTypeSupported(m));
        if (!mimeType) return app.toast('This browser cannot record ' + format.toUpperCase());
        const stream = surface['captureStream'](30);
        app.audio.stream().stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => save(new Blob(chunks, { type: mimeType }), 'bass-theremin.' + format);
        recorder.start();
        recording = { recorder, g, transparent };
      } else {
        app.clean = { transparent };
        app.visuals.draw(app.ctx, { clean: true, transparent });
        app.env.api.startRecording({ format, transparent });
        recording = { recorder: null };
      }
      recording.timer = setTimeout(stop, seconds * 1000);
      app.toast('Recording ' + seconds + ' s — play now, Esc stops');
    } catch (e) {
      app.clean = null;
      recording = null;
      app.toast('Video recording is not available here');
    }
  }

  app.exporter = {
    state, html, svg, stop, record,
    recording: () => !!recording,
    frame: () => { if (recording && recording.g) app.visuals.draw(recording.g, { clean: true, transparent: recording.transparent }); },
    json: () => text('bass-theremin-settings.json', json(), 'application/json'),
    saveSvg: () => text('bass-theremin.svg', svg(), 'image/svg+xml'),
    saveHtml: (name) => text(name, html(), 'text/html'),
    png: () => image('image/png', 'png'),
    jpg: () => image('image/jpeg', 'jpg')
  };
}