function inspectorModule(app) {
  const LH = 18;
  const TOP = 52;
  const TREE = 230;
  const view = { open: false, file: 'src/main.js', line: 0, col: 0, from: -1, to: -1, extra: null, drag: null };
  let cache = {};
  let hits = [];
  app.view = view;

  const names = () => {
    const list = ['index.html'].concat(app.env.files.map((f) => f[0]));
    if (view.extra) list.push('export/' + view.extra.name);
    return list;
  };
  function source(name) {
    if (view.extra && name === 'export/' + view.extra.name) return view.extra.content;
    if (name === 'index.html') return app.exporter.html();
    const file = app.env.files.find((f) => f[0] === name);
    return file ? file[1].toString() : '';
  }
  function lines() {
    if (!cache[view.file]) cache[view.file] = source(view.file).split('\n');
    return cache[view.file];
  }

  function copy(content) {
    const onCopy = (e) => { e.clipboardData.setData('text/plain', content); e.preventDefault(); };
    document.addEventListener('copy', onCopy);
    const ok = document.execCommand('copy');
    document.removeEventListener('copy', onCopy);
    if (ok) app.toast('Copied ' + content.split('\n').length + ' lines');
    else if (navigator.clipboard) navigator.clipboard.writeText(content).then(() => app.toast('Copied'), () => app.toast('Clipboard is blocked by the browser'));
  }
  const selection = () => (view.from < 0 ? lines().join('\n') : lines().slice(Math.min(view.from, view.to), Math.max(view.from, view.to) + 1).join('\n'));

  function show(name) {
    view.file = name;
    view.line = view.col = 0;
    view.from = view.to = -1;
    app.dirty = true;
  }

  function draw(g) {
    const W = app.canvas.width;
    const H = app.canvas.height;
    hits = [];
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#0d1117';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#161b22';
    g.fillRect(0, 0, W, TOP);
    g.fillRect(0, TOP, TREE, H - TOP);
    const button = (text, x, w, run) => {
      g.fillStyle = '#2d333b';
      g.fillRect(x, 10, w, 32);
      g.fillStyle = '#e6edf3';
      g.textAlign = 'center';
      g.font = '600 13px system-ui, sans-serif';
      g.fillText(text, x + w / 2, 31);
      hits.push({ x, y: 10, w, h: 32, run });
    };
    button('Close (Esc)', W - 130, 116, () => close());
    button('Copy all files', W - 270, 130, () => copy(names().filter((n) => n !== 'index.html').map((n) => '// ===== ' + n + ' =====\n' + source(n)).join('\n\n')));
    button('Copy file', W - 385, 105, () => copy(lines().join('\n')));
    button('Copy selection', W - 525, 130, () => copy(selection()));
    g.textAlign = 'left';
    g.fillStyle = '#e6edf3';
    g.font = '700 14px system-ui, sans-serif';
    g.fillText(view.file, TREE + 14, 31, W - TREE - 550);

    g.font = '13px ui-monospace, Menlo, Consolas, monospace';
    let y = TOP + 26;
    let folder = '';
    names().forEach((name) => {
      const parts = name.split('/');
      if (parts.length > 1 && parts[0] !== folder) {
        folder = parts[0];
        g.fillStyle = '#8b949e';
        g.fillText('▾ ' + folder + '/', 14, y);
        y += 24;
      }
      const indent = parts.length > 1 ? 32 : 14;
      if (name === view.file) { g.fillStyle = '#264f78'; g.fillRect(0, y - 17, TREE, 24); }
      g.fillStyle = '#e6edf3';
      g.fillText(parts[parts.length - 1], indent, y, TREE - indent - 6);
      hits.push({ x: 0, y: y - 17, w: TREE, h: 24, run: () => show(name) });
      y += 24;
    });

    const code = lines();
    const rows = Math.ceil((H - TOP) / LH);
    g.save();
    g.beginPath();
    g.rect(TREE, TOP, W - TREE, H - TOP);
    g.clip();
    const keyword = /(\/\/.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)|\b(const|let|var|function|return|if|else|for|while|new|async|await|try|catch|import|null|true|false)\b|\b(\d+(?:\.\d+)?)\b/g;
    const colors = ['#8b949e', '#a5d6ff', '#ff7b72', '#79c0ff'];
    const cw = g.measureText('M').width;
    for (let r = 0; r < rows; r++) {
      const i = view.line + r;
      if (i >= code.length) break;
      const ly = TOP + r * LH + 14;
      if (view.from >= 0 && i >= Math.min(view.from, view.to) && i <= Math.max(view.from, view.to)) {
        g.fillStyle = '#264f78';
        g.fillRect(TREE, ly - 13, W - TREE, LH);
      }
      g.fillStyle = '#6e7681';
      g.textAlign = 'right';
      g.fillText(String(i + 1), TREE + 44, ly);
      g.textAlign = 'left';
      const text = code[i].slice(view.col, view.col + 180);
      g.fillStyle = '#e6edf3';
      g.fillText(text, TREE + 58, ly);
      for (const m of text.matchAll(keyword)) {
        g.fillStyle = colors[m[1] ? 0 : m[2] ? 1 : m[3] ? 2 : 3];
        g.fillText(m[0], TREE + 58 + m.index * cw, ly);
      }
    }
    g.restore();
    g.fillStyle = '#8b949e';
    g.textAlign = 'right';
    g.font = '11px system-ui, sans-serif';
    g.fillText('Drag to select lines · Ctrl/Cmd+C copies · wheel or arrows scroll', W - 12, H - 8);
  }

  function scroll(dy, dx) {
    view.line = Math.max(0, Math.min(Math.max(0, lines().length - 5), view.line + dy));
    view.col = Math.max(0, view.col + dx);
    app.dirty = true;
  }
  function open(name, content) {
    app.audio.panic();
    cache = {};
    view.extra = name ? { name, content } : null;
    view.open = true;
    show(name ? 'export/' + name : view.file.startsWith('export/') ? 'src/main.js' : view.file);
  }
  function close() {
    view.open = false;
    view.drag = null;
    app.dirty = true;
  }
  const lineAt = (p) => Math.max(0, Math.min(lines().length - 1, view.line + Math.floor((p.y - TOP) / LH)));

  app.inspector = {
    draw, open, close, scroll,
    toggle: () => (view.open ? close() : open()),
    copySelection: () => copy(selection()),
    selectAll: () => { view.from = 0; view.to = lines().length - 1; app.dirty = true; },
    down: (p) => {
      const hit = hits.find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h);
      view.drag = hit ? { hit } : null;
      if (!hit && p.x > TREE && p.y > TOP) {
        view.from = view.to = lineAt(p);
        view.drag = { select: true };
        app.dirty = true;
      }
    },
    move: (p) => {
      if (!view.drag || !view.drag.select) return;
      view.to = lineAt(p);
      if (p.y > app.canvas.height - 24) scroll(1, 0);
      if (p.y < TOP + 12) scroll(-1, 0);
      app.dirty = true;
    },
    up: () => {
      if (view.drag && view.drag.hit) view.drag.hit.run();
      view.drag = null;
      app.dirty = true;
    }
  };
}