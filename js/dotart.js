/* Dot art: random little clusters of dots sprinkled across the dark, the way a halftone sky looks
   up close. Singles, pairs, short rows, tiny squares, pluses and loose scatters; cream up top,
   bluish lower down; they twinkle, some fade in and out, and they brighten near the pointer.

   Among them, a few celestial bodies done in halftone: a small crescent moon, a big banded planet
   with a ring rising from a corner, a tiny far planet. Every body is a grid of dots whose size
   follows the light on a sphere, cream where it's lit and blue in its shadow.

   The hero, FAQ and footer share the renderer. Only visible scenes animate.
   Reduced motion keeps the initial frame. */
(function () {
  'use strict';
  const FA = (window.FA = window.FA || {});
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rand(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hex = (c) => {
    const m = /^#?([0-9a-f]{6})$/i.exec((c || '').trim());
    const n = m ? parseInt(m[1], 16) : 0xeee8da;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
  let C0 = [238, 232, 218];
  let C1 = [127, 162, 230];
  function palette() {
    const cs = getComputedStyle(document.documentElement);
    C0 = hex(cs.getPropertyValue('--rb1'));
    C1 = hex(cs.getPropertyValue('--rb4'));
  }

  // cluster shapes, in grid steps
  const SHAPES = [
    [[0, 0]],
    [[0, 0], [1, 0]],
    [[0, 0], [0, 1]],
    [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]],
    [[0, 0], [1, 1], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1]],
  ];
  function sprinkle(seed, count, singles) {
    const R = rand(seed);
    const out = [];
    for (let k = 0; k < count; k++) {
      let shape = SHAPES[Math.floor(R() * SHAPES.length)];
      if (R() < 0.18) {
        // a loose scatter in a 4 x 4 patch
        shape = [];
        const n = 4 + Math.floor(R() * 5);
        for (let j = 0; j < n; j++) shape.push([Math.floor(R() * 4), Math.floor(R() * 4)]);
      }
      out.push({
        x: R(),
        y: R(),
        shape,
        a: 0.3 + R() * 0.55,
        s: 2 + R() * 1.1,
        ph: R() * Math.PI * 2,
        sp: 0.4 + R() * 1.2,
        blink: R() < 0.35, // some come and go
      });
    }
    for (let k = 0; k < singles; k++) out.push({ x: R(), y: R(), shape: SHAPES[0], a: 0.12 + R() * 0.35, s: 1.2 + R() * 0.8, ph: R() * 6.28, sp: 0.5 + R(), blink: false });
    return out;
  }

  /* one canvas: el is the element it fills, sky is its dots, kind picks its bodies ('hero' or 'end') */
  function makeScene(cv, el, opts) {
    const ctx = cv.getContext('2d');
    const sc = { cv, el, ctx, W: 1, H: 1, dpr: 1, sky: sprinkle(opts.seed, opts.clusters, opts.singles), kind: opts.kind, px: -1e4, py: -1e4, shown: opts.shown || (() => true) };
    const src = opts.pointerEl || el;
    src.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      sc.px = e.clientX - r.left;
      sc.py = e.clientY - r.top;
      kick();
    });
    src.addEventListener('pointerleave', () => {
      sc.px = sc.py = -1e4;
    });
    return sc;
  }
  function size(sc) {
    const r = sc.el.getBoundingClientRect();
    sc.W = Math.max(1, Math.round(r.width));
    sc.H = Math.max(1, Math.round(r.height));
    sc.dpr = Math.min(2, window.devicePixelRatio || 1);
    sc.cv.width = Math.round(sc.W * sc.dpr);
    sc.cv.height = Math.round(sc.H * sc.dpr);
    sc.ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
    renderBodies(sc);
  }

  /* ---------- celestial bodies, in halftone ----------
     b: { x, y, R, light: [x, y, z] towards the light (y down, z towards you), grid, bands,
          ring: { rx, ry, tilt, rows }, glow (faint dots on the dark side) } */
  function sphereDot(b, x, y) {
    const R = b.R;
    const nx = x / R;
    const ny = y / R;
    const d2 = nx * nx + ny * ny;
    if (d2 > 1) return null;
    const nz = Math.sqrt(1 - d2);
    if (b.crescent) {
      // a crescent: the disk minus an offset circle; thickest in the middle, thinning to the tips
      const { ox, oy, r } = b.crescent;
      const e = Math.hypot(nx - ox, ny - oy) - r;
      if (e <= 0) return null;
      return Math.pow(Math.min(1, e / 0.34), 0.6) * (0.55 + 0.45 * nz);
    }
    const [lx, ly, lz] = b.light;
    let lum = Math.max(0, nx * lx + ny * ly + nz * lz);
    if (b.bands) lum *= 0.86 + 0.14 * Math.sin((ny * b.bands + 0.3 * Math.sin(nx * 3)) * Math.PI); // a softly banded giant
    if (b.spots) lum *= 1 - 0.35 * b.spots(nx, ny); // craters on the moon
    return lum;
  }
  function drawBody(ctx, b) {
    const g = b.grid;
    const dot = (x, y, lum, faint) => {
      const r = faint ? g * 0.16 : (g / 2) * 0.92 * Math.pow(lum, 0.75);
      if (r < 0.3) return;
      const col = mix(C1, C0, Math.min(1, lum * 1.15));
      ctx.fillStyle = rgb(col, faint ? 0.22 : 0.3 + 0.7 * lum);
      ctx.beginPath();
      ctx.arc(b.x + x, b.y + y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const ringDots = (front) => {
      if (!b.ring) return;
      const { rx, ry, tilt, rows } = b.ring;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      for (let k = 0; k < rows; k++) {
        const s = 1 + k * 0.075;
        const n = Math.round((2 * Math.PI * rx * s) / g);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const isFront = Math.sin(a) > 0;
          if (isFront !== front) continue;
          const ex = Math.cos(a) * rx * s;
          const ey = Math.sin(a) * ry * s;
          const x = ex * ct - ey * st;
          const y = ex * st + ey * ct;
          if (!front && x * x + y * y < b.R * b.R) continue; // the planet hides the far side of its ring
          const lum = (0.35 + 0.5 * Math.max(0, -Math.cos(a) * 0.6 + 0.5)) * (k % 2 ? 0.7 : 1);
          dot(x, y, lum, false);
        }
      }
    };
    ringDots(false);
    // dots on a grid fixed to the body's centre, so the pattern is the same every time
    const n = Math.ceil(b.R / g) + 1;
    const m = Math.ceil(b.R / (g * 0.87)) + 1; // rows are closer than columns, so there are more of them
    for (let j = -m; j <= m; j++) {
      for (let i = -n; i <= n; i++) {
        const x = i * g + (j % 2 ? g / 2 : 0);
        const y = j * g * 0.87;
        const lum = sphereDot(b, x, y);
        if (lum == null) continue;
        if (lum > 0.04) dot(x, y, lum, false);
        else if (b.glow) dot(x, y, 0, true); // the dark side, just there
      }
    }
    ringDots(true);
  }
  // where the bodies sit, for a scene of a given size
  function bodiesFor(sc) {
    const { W, H } = sc;
    const k = Math.min(W, H);
    if (sc.kind === 'hero') {
      const R = k * (W < 760 ? .19 : .156);
      return [
        {x: W * .84, y: H * (W < 760 ? .17 : .22), R: k * .057, grid: W < 760 ? 2.6 : 4,
         crescent: {ox:-.42,oy:-.13,r:.9}},
        {x:R*.72,y:H-R*.39,R,grid:W < 760 ? 4 : 6.4,light:[.62,-.55,.56],bands:2,
         ring:{rx:R*1.62,ry:R*.33,tilt:.27,rows:3}}
      ];
    }
    const list = [
      // a small crescent moon, high on the left
      { x: W * (W < 760 ? 0.16 : 0.13), y: H * 0.22, R: k * 0.08, grid: 4.4, crescent: { ox: 0.42, oy: -0.1, r: 0.9 } },
      // a far planet, a speck with a lit edge
      { x: W * 0.8, y: H * 0.14, R: k * 0.022, light: [-0.7, -0.4, 0.6], grid: 3.6 },
    ];
    // a banded planet with a ring, rising from the bottom-right corner
    if (W >= 760) {
      const R = k * 0.2;
      // kept simple: coarse dots, plain shading, a two-row ring
      list.push({ x: W - R * 0.55, y: H - R * 0.35, R, light: [-0.62, -0.55, 0.56], grid: 9, ring: { rx: R * 1.6, ry: R * 0.34, tilt: -0.3, rows: 2 } });
    }
    return list;
  }
  // the bodies are drawn once into two layers, as they are and a bluer copy; the frame crossfades them
  function renderBodies(sc) {
    sc.bodies = bodiesFor(sc);
    const keep = [C0, C1];
    const paint = (key, warm) => {
      const c = sc[key] || (sc[key] = document.createElement('canvas'));
      c.width = sc.cv.width;
      c.height = sc.cv.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
      x.clearRect(0, 0, sc.W, sc.H);
      C0 = warm ? keep[0] : mix(keep[0], keep[1], 0.55);
      C1 = keep[1];

      for (const b of sc.bodies) drawBody(x, b);
    };
    paint('layer', true);
    paint('layerBlue', false);
    [C0, C1] = keep;
  }

  function draw(sc, t) {
    const { ctx, W, H } = sc;
    ctx.clearRect(0, 0, W, H);
    if (sc.layer) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // cream, slowly to blue, and back: a true crossfade (the two layers have the same dots, so adding
      // (1 - b) of one to b of the other keeps the brightness steady)
      const blue = 0.85 * (0.5 - 0.5 * Math.cos(t * 0.18));
      ctx.globalAlpha = 1 - blue;
      ctx.drawImage(sc.layer, 0, 0);
      if (blue > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = blue;
        ctx.drawImage(sc.layerBlue, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
    }
    const top = H;
    // ---------- the sprinkle
    for (const c of sc.sky) {
      const x = c.x * W;
      const y = c.y * top;
      if (sc.kind === 'hero' && (y < 58 || (Math.abs(x-W/2) < Math.min(360,W*.45) && c.y > .12 && c.y < .8))) continue;
      if (sc.bodies && sc.bodies.some((b) => Math.hypot(x - b.x, y - b.y) < b.R * 1.25 + (b.ring ? b.R * 0.2 : 0))) continue;
      if (sc.kind === 'end' && Math.abs(c.x-.5)<.32 && Math.abs(c.y-.5)<.27) continue;
      const near = Math.max(0, 1 - Math.hypot(x - sc.px, y - sc.py) / 160);
      let a = c.a * (0.6 + 0.4 * Math.sin(t * c.sp + c.ph));
      if (c.blink) a *= Math.max(0, Math.sin(t * c.sp * 0.35 + c.ph * 2)); // fades out and back
      a = Math.min(1, a + near * 0.55);
      if (a <= 0.01) continue;
      // each cluster drifts slowly between cream and blue, on its own rhythm
      const drift = 0.5 + 0.5 * Math.sin(t * 0.22 * c.sp + c.ph * 1.7);
      const col = mix(C0, C1, Math.min(1, c.y * 0.6 + drift * 0.55));
      ctx.fillStyle = rgb(col, a);
      const s = c.s + near * 0.6;
      const g = s + 2.4; // grid step
      for (const [dx, dy] of c.shape) ctx.fillRect(x + dx * g - s / 2, y + dy * g - s / 2, s, s);
    }
  }

  const scenes = [];
  let raf = 0;
  function loop(now) {
    raf = 0;
    if (now - (loop.last || 0) < 48) { kick(); return; }
    loop.last = now;
    let any = false;
    for (const sc of scenes) {
      if (!sc.visible || !sc.shown()) continue;
      draw(sc, now / 1000);
      any = true;
    }
    if (any && !reduce) raf = requestAnimationFrame(loop);
  }
  function kick() {
    if (!raf && !reduce) raf = requestAnimationFrame(loop);
  }
  function init() {
    palette();

    const tryCv = document.getElementById('dotart');
    if (tryCv && !reduce) {
      const section = tryCv.parentElement;
      section.classList.add('dots-pending');
      const reveal = new IntersectionObserver(entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        section.classList.remove('dots-pending');
        reveal.disconnect();
      }, {threshold:.18});
      reveal.observe(section);
    }
    if (tryCv) scenes.push(makeScene(tryCv, tryCv.parentElement, { seed: 1206, clusters: 54, singles: 170, kind: 'end' }));
    const heroCv = document.getElementById('heroDots');
    const heroBg = document.getElementById('heroBg');
    if (heroCv && heroBg) {
      // the hero's background only draws while the hero is still showing (the story fades it out)
      const shown = () => parseFloat(heroBg.style.opacity === '' ? '1' : heroBg.style.opacity) > 0.01;
      const sc = makeScene(heroCv, heroBg, { seed: 77, clusters: 118, singles: 205, shown, pointerEl: document, kind: 'hero' });
      scenes.push(sc);
      window.addEventListener('scroll', kick, { passive: true });
    }
    for (const sc of scenes) {
      size(sc);
      draw(sc, 0);
      new IntersectionObserver((es) => {
        sc.visible = es.some((e) => e.isIntersecting);
        if (sc.visible) kick();
      }).observe(sc.el);
    }
    window.addEventListener('resize', () => {
      for (const sc of scenes) {
        size(sc);
        draw(sc, performance.now() / 1000);
      }
    });
  }
  if (document.readyState === 'complete') init();
  else window.addEventListener('load', init);
  function refresh() {
    palette();
    for (const sc of scenes) {
      renderBodies(sc);
      draw(sc, performance.now() / 1000);
    }
  }
  FA.dotart = { draw: (i, t) => scenes[i] && draw(scenes[i], t), palette, refresh }; // refresh after a theme change
})();
