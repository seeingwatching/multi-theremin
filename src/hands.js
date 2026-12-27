function handsModule(app) {
  const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18';
  const TIPS = [8, 12, 16, 20, 4];
  let stream = null;
  let starting = false;
  let model = null;
  let loading = false;
  let lastDetect = 0;
  let optionKey = '';
  let generation = 0;
  const H = app.hands = /** @type {any} */ ({ list: [], frame: null, status: '' });

  H.rect = () => {
    const src = H.frame.canvas;
    const c = app.canvas;
    const s = Math.max(c.width / src.width, c.height / src.height);
    return { x: (c.width - src.width * s) / 2, y: (c.height - src.height * s) / 2, w: src.width * s, h: src.height * s };
  };

  function releaseHandNotes(keep) {
    Array.from(app.voices.keys()).forEach((id) => {
      if (String(id).startsWith('hand') && !(keep && keep.has(id))) app.audio.noteOff(id);
    });
  }

  H.stop = () => {
    generation++;
    if (stream) app.env.api.stopCamera(stream);
    stream = null;
    starting = false;
    H.frame = null;
    H.list = [];
    H.status = '';
    releaseHandNotes();
  };

  H.start = async () => {
    if (stream || starting) return;
    starting = true;
    const mine = ++generation;
    H.status = 'Starting camera...';
    app.dirty = true;
    try {
      const next = await app.env.api.requestCamera({ video: true });
      if (mine !== generation) return app.env.api.stopCamera(next);
      stream = next;
      app.env.api.onCameraFrame((frame) => { if (stream) H.frame = frame; });
    } catch (e) {
      H.status = 'Camera unavailable. Allow access, then switch input again.';
      starting = false;
      app.dirty = true;
      return;
    }
    starting = false;
    if (model || loading) return;
    loading = true;
    H.status = 'Loading hand model...';
    try {
      const lib = await import(VISION + '/+esm');
      const files = await lib.FilesetResolver.forVisionTasks(VISION + '/wasm');
      model = await lib.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 2
      });
      H.status = '';
    } catch (e) {
      H.status = 'Hand model could not load. Switch input to retry.';
    }
    loading = false;
    app.dirty = true;
  };

  H.update = (now) => {
    const s = app.settings;
    const gap = s.perf === 'eco' ? 66 : 33;
    if (s.inputMode !== 'hand' || !model || !H.frame || now - lastDetect < gap) return;
    lastDetect = now;
    const key = s.handCount + ':' + s.confidence;
    if (key !== optionKey) {
      optionKey = key;
      model.setOptions({ numHands: Number(s.handCount), minHandDetectionConfidence: s.confidence, minHandPresenceConfidence: s.confidence, minTrackingConfidence: s.confidence });
    }
    const result = model.detectForVideo(H.frame.canvas, now);
    const r = H.rect();
    const previous = H.list;
    const alpha = 1 - s.trackSmoothing;
    const active = new Set();
    H.list = (result.landmarks || []).map((lm, index) => {
      // handedness keeps note ids stable when the two hands swap order
      const side = result.handednesses && result.handednesses[index] ? result.handednesses[index][0].categoryName : String(index);
      const old = previous.find((p) => p.side === side);
      const pts = lm.map((p, i) => {
        const x = r.x + (s.mirrorFeed ? 1 - p.x : p.x) * r.w;
        const y = r.y + p.y * r.h;
        return old ? { x: old.pts[i].x + (x - old.pts[i].x) * alpha, y: old.pts[i].y + (y - old.pts[i].y) * alpha } : { x, y };
      });
      const dist = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      const palm = dist(0, 9) || 1;
      const pinching = dist(4, 8) / palm < (old && old.pinching ? 0.55 : 0.38);
      let fingers = [8];
      if (s.playGate === 'pinch') fingers = pinching ? [8] : [];
      if (s.playGate === 'fingers') {
        fingers = TIPS.filter((t) => (t === 4 ? dist(4, 17) > palm * 1.25 : dist(t, 0) > dist(t - 2, 0) * 1.2));
      }
      fingers.forEach((t) => {
        const id = 'hand-' + side + '-' + t;
        const nx = Math.max(0, Math.min(1, pts[t].x / app.canvas.width));
        const ny = Math.max(0, Math.min(1, pts[t].y / app.canvas.height));
        active.add(id);
        if (app.audio.has(id)) app.audio.move(id, nx, ny);
        else app.audio.noteOn(id, nx, ny);
      });
      return { side, pts, pinching, fingers };
    });
    releaseHandNotes(active);
    app.dirty = true;
  };
}