function brikEntry() {
  if (window['__bassThereminCleanup']) window['__bassThereminCleanup']();
  const files = [
    ['src/config.js', configModule],
    ['src/audio.js', audioModule],
    ['src/hands.js', handsModule],
    ['src/visuals.js', visualsModule],
    ['src/export.js', exportModule],
    ['src/panels.js', panelsModule],
    ['src/inspector.js', inspectorModule],
    ['src/main.js', mainModule],
    ['src/app.js', startApp],
    ['src/standalone.js', standaloneBoot],
    ['src/brik-entry.js', brikEntry]
  ];
  const app = startApp({ canvas, ctx, controls, api: CanvasRuntimeAPI, standalone: false, files });
  window['__bassThereminCleanup'] = app.destroy;
  window['__brikCleanFrame'] = () => app.visuals.draw(app.ctx, { clean: true, transparent: app.clean ? app.clean.transparent : false });
  window['renderHighResolution'] = (target) => {
    const g = target.getContext('2d');
    g.save();
    g.scale(target.width / app.canvas.width, target.height / app.canvas.height);
    app.visuals.draw(g, { clean: true, transparent: app.clean ? app.clean.transparent : false });
    g.restore();
  };
  if (CanvasRuntimeAPI.provideVector) CanvasRuntimeAPI.provideVector(() => app.exporter.svg());
}