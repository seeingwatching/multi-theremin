function configModule(app) {
  app.NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  app.SCALES = {
    continuous: null,
    minor_pentatonic: [0, 3, 5, 7, 10],
    major_pentatonic: [0, 2, 4, 7, 9],
    natural_minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    blues: [0, 3, 5, 6, 7, 10],
    chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  };
  app.PALETTES = {
    fire: ['#4a0a2e', '#ff4a0d', '#ffe9a3'],
    viridis: ['#440154', '#21918c', '#fde725'],
    coolwarm: ['#3b4cc0', '#b7a9d6', '#b40426'],
    mono: ['#333340', '#9a9aa6', '#ffffff']
  };
  // Defaults are the lightest setup: no camera, no extra visuals, no reverb
  app.DEFAULTS = {
    perf: 'eco', inputMode: 'touch', hold: false,
    scale: 'minor_pentatonic', rootNote: 'C', baseOctave: 2, portamento: 0, yMapping: 'filter_only',
    oscShape: 'triangle', subBass: 0, growl: 0,
    distortion: 0, bitcrush: 0, delay: 0, reverb: 0,
    volume: 0.5, compThreshold: -24, compRatio: 6, ceiling: -8,
    themeColor: '#00F3FF', showWaveform: false, showParticles: false,
    handCount: '2', playGate: 'fingers', trackSmoothing: 0.3, confidence: 0.6,
    cameraOpacity: 0.6, mirrorFeed: true, showSkeleton: true,
    thermalTrail: false, heatPalette: 'fire', heatLow: '#2a0a6b', heatMid: '#ff2d75', heatHigh: '#fff3b0',
    heatSize: 36, heatStrength: 0.6, heatDecay: 0.6, heatDiffusion: 0.5,
    clipLength: '10'
  };
  app.settings = Object.assign({}, app.DEFAULTS);
  app.panels = { left: true, right: true, closed: { Effects: true, 'Hand tracking': true, 'Thermal trail': true }, scroll: { left: 0, right: 0 } };
  app.PANEL_W = 270;

  app.midiFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  app.midiName = (m) => app.NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  app.rootMidi = () => (app.settings.baseOctave + 1) * 12 + Math.max(0, app.NOTE_NAMES.indexOf(app.settings.rootNote));
  app.lanes = () => {
    const steps = app.SCALES[app.settings.scale];
    if (!steps) return [];
    const out = [];
    const count = Math.min(24, steps.length * 3 + 1);
    for (let i = 0; i < count; i++) {
      const midi = app.rootMidi() + Math.floor(i / steps.length) * 12 + steps[i % steps.length];
      out.push({ midi, name: app.midiName(midi), freq: app.midiFreq(midi) });
    }
    return out;
  };
  app.pitchAt = (nx) => {
    const lanes = app.lanes();
    if (lanes.length) {
      const lane = Math.max(0, Math.min(lanes.length - 1, Math.floor(nx * lanes.length)));
      return { lane, freq: lanes[lane].freq, name: lanes[lane].name };
    }
    const midi = app.rootMidi() + Math.max(0, Math.min(1, nx)) * 30;
    return { lane: -1, freq: app.midiFreq(midi), name: app.midiName(Math.round(midi)) };
  };
  // The part of the stage that is not covered by an open panel
  app.playArea = () => {
    const x = app.panels.left ? app.PANEL_W : 0;
    const right = app.panels.right ? app.PANEL_W : 0;
    return { x, w: app.canvas.width - x - right };
  };
}