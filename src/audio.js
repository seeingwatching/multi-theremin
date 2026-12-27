function audioModule(app) {
  const MAX_VOICES = 10;
  const voices = new Map();
  let ac = null;
  let n = null;
  app.voices = voices;

  function driveCurve(amount) {
    const curve = new Float32Array(1024);
    const k = amount * 30;
    for (let i = 0; i < 1024; i++) {
      const x = i / 511.5 - 1;
      curve[i] = k ? (1 + k) * x / (1 + k * Math.abs(x)) : x;
    }
    return curve;
  }
  function crushCurve(amount) {
    const curve = new Float32Array(4096);
    const levels = Math.pow(2, 12 - amount * 10);
    for (let i = 0; i < 4096; i++) {
      const x = i / 2047.5 - 1;
      curve[i] = amount ? Math.round(x * levels) / levels : x;
    }
    return curve;
  }
  // Brickwall: the output can never exceed the ceiling, whatever comes in
  function ceilingCurve(db) {
    const top = Math.pow(10, Math.min(-3, db) / 20);
    const knee = top * 0.8;
    const curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const x = i / 1024 - 1;
      const a = Math.abs(x);
      const y = a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee));
      curve[i] = Math.sign(x) * Math.min(top, y);
    }
    return curve;
  }

  function init() {
    if (ac) {
      if (ac.state !== 'running') ac.resume();
      return;
    }
    const Ctor = window.AudioContext || window['webkitAudioContext'];
    ac = new Ctor({ latencyHint: 'interactive' });
    n = {
      bus: ac.createGain(), drive: ac.createWaveShaper(), crush: ac.createWaveShaper(),
      delay: ac.createDelay(1), feedback: ac.createGain(), delayWet: ac.createGain(),
      reverbWet: ac.createGain(), reverb: null, master: ac.createGain(),
      comp: ac.createDynamicsCompressor(), limiter: ac.createDynamicsCompressor(),
      clip: ac.createWaveShaper(), analyser: ac.createAnalyser(),
      lfo: ac.createOscillator(), lfoGain: ac.createGain()
    };
    n.analyser.fftSize = 256;
    n.delay.delayTime.value = 0.28;
    n.feedback.gain.value = 0.35;
    n.bus.connect(n.drive);
    n.drive.connect(n.crush);
    n.crush.connect(n.master);
    n.crush.connect(n.delay);
    n.delay.connect(n.feedback);
    n.feedback.connect(n.delay);
    n.delay.connect(n.delayWet);
    n.delayWet.connect(n.master);
    n.reverbWet.connect(n.master);
    n.master.connect(n.comp);
    n.comp.connect(n.limiter);
    n.limiter.connect(n.clip);
    n.clip.connect(n.analyser);
    n.analyser.connect(ac.destination);
    n.limiter.ratio.value = 20;
    n.limiter.knee.value = 0;
    n.limiter.attack.value = 0.001;
    n.limiter.release.value = 0.08;
    n.lfo.frequency.value = 6;
    n.lfo.connect(n.lfoGain);
    n.lfo.start();
    update();
    ac.resume();
  }

  function update() {
    if (!ac) return;
    const s = app.settings;
    const t = ac.currentTime;
    n.master.gain.setTargetAtTime(s.volume, t, 0.02);
    n.comp.threshold.value = s.compThreshold;
    n.comp.ratio.value = s.compRatio;
    n.comp.knee.value = 12;
    n.comp.attack.value = 0.004;
    n.comp.release.value = 0.2;
    n.limiter.threshold.value = Math.min(-3, s.ceiling) - 2;
    n.clip.curve = ceilingCurve(s.ceiling);
    let drive = s.distortion;
    if (s.yMapping === 'distortion_filter') {
      let top = 0;
      voices.forEach((v) => { top = Math.max(top, 1 - v.ny); });
      drive = Math.min(1, drive + top * 0.4);
    }
    const key = Math.round(drive * 20) + ':' + Math.round(s.bitcrush * 20);
    if (key !== n.curveKey) {
      n.curveKey = key;
      n.drive.curve = driveCurve(Math.round(drive * 20) / 20);
      n.crush.curve = crushCurve(s.bitcrush);
    }
    n.delayWet.gain.setTargetAtTime(s.delay * 0.7, t, 0.02);
    // The convolver is only built when reverb is actually used
    if (s.reverb > 0 && !n.reverb) {
      const len = Math.floor(ac.sampleRate * 1.4);
      const ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      n.reverb = ac.createConvolver();
      n.reverb.buffer = ir;
      n.crush.connect(n.reverb);
      n.reverb.connect(n.reverbWet);
    }
    n.reverbWet.gain.setTargetAtTime(s.reverb * 0.6, t, 0.02);
    n.lfoGain.gain.value = s.growl * 80;
    voices.forEach(shape);
  }

  function shape(v) {
    if (!ac) return;
    const s = app.settings;
    const t = ac.currentTime;
    const up = Math.max(0, Math.min(1, 1 - v.ny));
    const glide = 0.005 + s.portamento / 3;
    v.osc.type = s.oscShape;
    v.osc.frequency.setTargetAtTime(v.freq, t, glide);
    v.sub.frequency.setTargetAtTime(v.freq / 2, t, glide);
    v.subGain.gain.setTargetAtTime(s.subBass, t, 0.02);
    v.filter.frequency.setTargetAtTime(150 * Math.pow(2, up * 6), t, 0.02);
    v.filter.Q.value = s.yMapping === 'filter_resonance' ? 1 + up * 9 : 2;
    const level = (s.yMapping === 'volume_filter' ? 0.15 + up * 0.85 : 1) * 0.45 / Math.sqrt(Math.max(1, voices.size));
    v.gain.gain.setTargetAtTime(level, t, 0.015);
  }

  function noteOn(id, nx, ny) {
    if (voices.has(id)) return move(id, nx, ny);
    if (voices.size >= MAX_VOICES) return;
    init();
    const v = Object.assign({ id, nx, ny, osc: ac.createOscillator(), sub: ac.createOscillator(), subGain: ac.createGain(), filter: ac.createBiquadFilter(), gain: ac.createGain() }, app.pitchAt(nx));
    v.filter.type = 'lowpass';
    v.gain.gain.value = 0;
    v.osc.frequency.value = v.freq;
    v.sub.frequency.value = v.freq / 2;
    v.subGain.gain.value = 0;
    v.osc.connect(v.filter);
    v.sub.connect(v.subGain);
    v.subGain.connect(v.filter);
    v.filter.connect(v.gain);
    v.gain.connect(n.bus);
    n.lfoGain.connect(v.osc.detune);
    v.osc.start();
    v.sub.start();
    voices.set(id, v);
    update();
    app.dirty = true;
  }

  function move(id, nx, ny) {
    const v = voices.get(id);
    if (!v) return;
    Object.assign(v, { nx, ny }, app.pitchAt(nx));
    shape(v);
    if (app.settings.yMapping === 'distortion_filter') update();
    app.dirty = true;
  }

  function noteOff(id) {
    const v = voices.get(id);
    if (!v) return;
    voices.delete(id);
    const t = ac.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, 0.05);
    v.osc.stop(t + 0.4);
    v.sub.stop(t + 0.4);
    v.osc.onended = () => { v.gain.disconnect(); };
    voices.forEach(shape);
    app.dirty = true;
  }

  app.audio = {
    init, update, noteOn, noteOff, move,
    has: (id) => voices.has(id),
    panic: () => Array.from(voices.keys()).forEach(noteOff),
    reduction: () => (n ? Math.min(0, n.comp.reduction) : 0),
    wave: () => {
      if (!n) return null;
      const data = new Uint8Array(n.analyser.fftSize);
      n.analyser.getByteTimeDomainData(data);
      return data;
    },
    stream: () => {
      init();
      const out = ac.createMediaStreamDestination();
      n.clip.connect(out);
      return out;
    },
    close: () => { if (ac) ac.close(); ac = null; n = null; voices.clear(); }
  };
}