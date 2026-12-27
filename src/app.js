function startApp(env) {
  const app = { env, canvas: env.canvas, ctx: env.ctx, dirty: true, clean: null, heatActive: false };
  env.files.forEach((file) => { if (file[1] !== startApp && file[1].name.endsWith('Module')) file[1](app); });
  return app;
}