/* The four steps of the agent, drawn as sketchbook pages (820 x 540 each).
   Each page exposes update(t, exit, preview):
     t        0..1  the step's own scrubbed timeline
     exit     0..1  hand-off into the next step
     preview  bool  quiet state shown while the stack is exploded
   Hand-offs line up across pages: Look condenses into the query pill at the
   page centre, where Hunt starts; Hunt's in-stock stores fly to the centre where
   Line up's deck sits; Line up's closest card is where Spot the difference zooms
   out of. */

window.FA = window.FA || {};

(function (FA) {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const E = {
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    smooth: (t) => t * t * (3 - 2 * t),
    back: (t) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return t <= 0 ? 0 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    spring: (t) => (t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(10 * t)),
  };
  const setO = (e, v) => {
    v = Math.round(clamp(v) * 1000) / 1000;
    if (e._o !== v) {
      e._o = v;
      e.style.opacity = v;
    }
  };
  const setT = (e, s) => {
    if (e._t !== s) {
      e._t = s;
      e.style.transform = s;
    }
  };
  const setS = (e, p, v) => {
    const k = '_s_' + p;
    if (e[k] !== v) {
      e[k] = v;
      e.style[p] = v;
    }
  };
  const setTxt = (e, s) => {
    if (e._x !== s) {
      e._x = s;
      e.textContent = s;
    }
  };
  const f1 = (v) => v.toFixed(1);
  FA.u = { clamp, span, lerp, E, setO, setT, setS, setTxt, f1 };

  const NS = 'http://www.w3.org/2000/svg';
  function mk(tag, cls, parent, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svgEl(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function place(e, x, y, w, h) {
    e.style.left = x + 'px';
    e.style.top = y + 'px';
    if (w != null) e.style.width = w + 'px';
    if (h != null) e.style.height = h + 'px';
  }
  function img(src, parent, cls) {
    const i = mk('img', cls || '', parent);
    i.src = src;
    i.alt = '';
    i.draggable = false;
    return i;
  }
  function drawable(path) {
    const L = path.getTotalLength();
    path.style.strokeDasharray = `${L} ${L}`;
    path.style.strokeDashoffset = L;
    path._L = L;
    return path;
  }
  const draw = (path, f) => {
    const v = f1(path._L * (1 - clamp(f)));
    if (path._d !== v) {
      path._d = v;
      path.style.strokeDashoffset = v;
    }
    // an undrawn stroke still paints its round caps as dots: hide it until it starts
    const vis = f > 0 ? 'visible' : 'hidden';
    if (path._vis !== vis) {
      path._vis = vis;
      path.style.visibility = vis;
    }
  };
  /** A hand-drawn loop around (cx, cy): a little more than one turn, slightly wobbly. */
  function scribbleLoop(cx, cy, rx, ry, seed = 1) {
    let d = '';
    const n = 46;
    for (let i = 0; i <= n; i++) {
      const a = -2.2 + (i / n) * Math.PI * 2.18;
      const w = 1 + 0.05 * Math.sin(i * 0.9 + seed) + 0.03 * Math.sin(i * 2.3 + seed * 2);
      const x = cx + Math.cos(a) * rx * w;
      const y = cy + Math.sin(a) * ry * w;
      d += (i ? ' L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
    }
    return d;
  }
  FA.scribbleLoop = scribbleLoop;
  const CHECK = '<svg viewBox="0 0 16 16"><path d="M3.5 8.5 L6.5 11.5 L12.5 4.5" /></svg>';

  /* ================================================================ 1 · LOOK */
  function look(scene) {
    const S = { x: 48, y: 70, w: 392, h: 403 }; // shirt box (keeps the drawing's 921:946 aspect)
    const shirtWrap = mk('div', '', scene);
    place(shirtWrap, 0, 0, 820, 540);
    const shirt = img('img/overshirt.webp', shirtWrap);
    place(shirt, S.x, S.y, S.w, S.h);
    shirt.style.position = 'absolute';

    const lines = svgEl('svg', { class: 'lines', viewBox: '0 0 820 540' }, scene);
    const ANCH = [
      { fx: 0.5, fy: 0.07, txt: 'Point collar' },
      { fx: 0.21, fy: 0.17, txt: 'Boxy fit, dropped shoulders' },
      { fx: 0.3, fy: 0.335, txt: 'Two flap pockets' },
      { fx: 0.5, fy: 0.47, txt: 'Six buttons' },
      { fx: 0.66, fy: 0.62, txt: 'Cotton twill, 240 gsm', note: 'from the listing' },
      { fx: 0.83, fy: 0.55, txt: 'Olive', olive: true },
      { fx: 0.9, fy: 0.94, txt: 'Buttoned cuffs' },
    ];
    const items = ANCH.map((a, i) => {
      const ax = S.x + a.fx * S.w;
      const ay = S.y + a.fy * S.h;
      const sy = 92 + i * 56;
      const sx = 486;
      const path = drawable(svgEl('path', { d: `M${ax},${ay} C${ax + 70},${ay} ${sx - 70},${sy} ${sx - 6},${sy}` }, lines));
      const dot = svgEl('circle', { cx: ax, cy: ay, r: 4.5, fill: '#f5f5f7', stroke: '#000', 'stroke-width': 2 }, lines);
      const st = mk('div', 'sticker', scene, (a.olive ? '<span class="olive-dot" style="width:13px;height:13px;margin-right:2px"></span>' : '') + a.txt + (a.note ? `<span style="font-weight:400;color:rgba(245,245,247,.45);font-size:12.5px">${a.note}</span>` : ''));
      place(st, sx, sy - 18);
      const rot = ((i * 37) % 7) - 3;
      return { ax, ay, sx, sy, path, dot, st, rot, t0: 0.1 + i * 0.105 };
    });

    // magnifying loupe that travels over the drawing
    const MAG = 2.3;
    const loupeHandle = mk('div', 'loupe-handle', scene);
    const loupe = mk('div', 'loupe', scene);
    const lImg = img('img/overshirt.webp', loupe);
    lImg.style.width = S.w * MAG + 'px';
    lImg.style.height = S.h * MAG + 'px';
    const LR = 75;

    const done = mk('div', 'sticker light', scene, CHECK.replace('<svg', '<svg style="width:14px;height:14px;fill:none;stroke:#000;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"') + 'Product fingerprint ready');
    place(done, 486, 488);

    // the query pill Look condenses into (Hunt starts from the same pill)
    const q = mk('div', 'sticker light', scene, 'olive twill overshirt · boxy · flap pockets');
    q.style.left = '410px';
    q.style.top = '270px';
    q.style.transformOrigin = '50% 50%';

    function loupeAt(t) {
      // between anchors the loupe glides; it rests on each anchor while its sticker pops
      const pts = items.map((it) => [it.ax, it.ay]);
      const start = [S.x + S.w * 0.5, S.y - 40];
      if (t <= items[0].t0) return lerpPt(start, pts[0], E.io(span(t, 0.02, items[0].t0)));
      for (let i = 0; i < items.length - 1; i++) {
        const a = items[i].t0 + 0.035;
        const b = items[i + 1].t0;
        if (t < a) return pts[i];
        if (t < b) return lerpPt(pts[i], pts[i + 1], E.io(span(t, a, b)));
      }
      return pts[pts.length - 1];
    }
    const lerpPt = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

    return function update(t, x = 0, preview = false) {
      const live = !preview;
      // loupe
      const lv = live ? span(t, 0.02, 0.07) * (1 - span(t, 0.86, 0.92)) : 0;
      const [lx, ly] = loupeAt(t);
      setO(loupe, lv);
      setO(loupeHandle, lv);
      setT(loupe, `translate(${f1(lx - LR)}px, ${f1(ly - LR)}px) scale(${(0.6 + 0.4 * E.back(span(t, 0.02, 0.08))).toFixed(3)})`);
      setT(lImg, `translate(${f1(LR - (lx - S.x) * MAG)}px, ${f1(LR - (ly - S.y) * MAG)}px)`);
      setT(loupeHandle, `translate(${f1(lx + 50)}px, ${f1(ly + 50)}px) rotate(45deg)`);
      // stickers + connectors
      for (const it of items) {
        const a = live ? span(t, it.t0, it.t0 + 0.06) : 0;
        const pop = live ? span(t, it.t0 + 0.02, it.t0 + 0.09) : 0;
        draw(it.path, a);
        setO(it.dot, live ? span(t, it.t0 - 0.01, it.t0 + 0.01) : 0);
        const s = pop > 0 ? E.spring(pop) : 0;
        setO(it.st, pop > 0 ? 1 : 0);
        setT(it.st, `rotate(${it.rot}deg) scale(${Math.max(0.0001, s).toFixed(3)})`);
      }
      const dn = live ? span(t, 0.88, 0.95) : 0;
      setO(done, dn);
      setT(done, `scale(${(0.7 + 0.3 * E.back(dn)).toFixed(3)})`);

      // exit: everything it noticed gathers into one query
      if (x > 0) {
        const g = E.in(span(x, 0, 0.6));
        for (const it of items) {
          const dx = 410 - (it.sx + 80);
          const dy = 270 - it.sy;
          setT(it.st, `translate(${f1(dx * g)}px, ${f1(dy * g)}px) rotate(${f1(it.rot * (1 - g))}deg) scale(${(1 - 0.6 * g).toFixed(3)})`);
          setO(it.st, 1 - span(x, 0.45, 0.6));
        }
        setO(lines, 1 - span(x, 0, 0.3));
        setO(done, 1 - span(x, 0, 0.3));
        const sg = E.in(span(x, 0.05, 0.6));
        setT(shirtWrap, `translate(${f1((410 - (S.x + S.w / 2)) * sg)}px, ${f1((270 - (S.y + S.h / 2)) * sg)}px) scale(${(1 - 0.92 * sg).toFixed(3)})`);
        shirtWrap.style.transformOrigin = `${S.x + S.w / 2}px ${S.y + S.h / 2}px`;
        setO(shirtWrap, 1 - span(x, 0.45, 0.62));
      } else {
        setT(shirtWrap, 'none');
        setO(shirtWrap, 1);
        setO(lines, 1);
      }
      const qa = span(x, 0.5, 0.8);
      setO(q, qa);
      setT(q, `translate(-50%, -50%) scale(${(0.5 + 0.5 * E.back(qa)).toFixed(3)})`);
    };
  }

  /* ================================================================ 2 · HUNT */
  const STORES = [
    ['K', 'kestrel-goods.com', 1],
    ['R', 'rowan-supply.com', 0],
    ['F', 'ferroandpine.co', 1],
    ['D', 'drygoods-dept.com', 0],
    ['O', 'outpost-merc.com', 1],
    ['B', 'bayside-vtg.com', 0],
    ['C', 'commoncloth.co', 1],
    ['L', 'loomhouse.co', 0],
    ['S', 'second-cycle.shop', 1],
    ['N', 'nomad-outfit.com', 0],
    ['T', 'tidewater-mkt.com', 0],
    ['W', 'woolen-row.com', 1],
  ];
  FA.STORES = STORES;

  // store tab centres: a frame of 12 around the query pill
  const SLOTS = [
    [116, 92], [312, 92], [508, 92], [704, 92],
    [704, 182], [704, 272], [704, 362],
    [508, 404], [312, 404], [116, 404],
    [116, 272], [116, 182],
  ];

  function hunt(scene) {
    const C = { x: 410, y: 262 };
    const lines = svgEl('svg', { class: 'lines', viewBox: '0 0 820 540' }, scene);
    const wave = svgEl('ellipse', { cx: C.x, cy: C.y, rx: 0, ry: 0, fill: 'none', stroke: '#f5f5f7', 'stroke-width': 1.3, 'stroke-dasharray': '3 6' }, lines);
    const wave2 = svgEl('ellipse', { cx: C.x, cy: C.y, rx: 0, ry: 0, fill: 'none', stroke: '#f5f5f7', 'stroke-width': 1, 'stroke-dasharray': '2 7' }, lines);
    const spokes = [];
    const stores = STORES.map(([m, name, ok], i) => {
      const [x, y] = SLOTS[i];
      const el = mk('div', 'store', scene, `<span class="mono">${m}</span>${name}<span class="badge">${CHECK}</span><i class="strike"></i>`);
      place(el, x - 91, y - 23);
      const sp = drawable(svgEl('path', { d: `M${C.x},${C.y} L${x},${y}` }, lines));
      sp.style.stroke = 'rgba(255,255,255,0.26)';
      spokes.push(sp);
      return { el, x, y, ok, badge: el.querySelector('.badge'), strike: el.querySelector('.strike'), t0: 0.1 + i * 0.034, rot: ((i * 53) % 9) - 4 };
    });
    const q = mk('div', 'sticker light', scene, 'olive twill overshirt · boxy · flap pockets');
    q.style.left = C.x + 'px';
    q.style.top = '270px';
    q.style.transformOrigin = '50% 50%';

    const counts = mk('div', '', scene);
    place(counts, 0, 468, 820);
    counts.style.display = 'flex';
    counts.style.justifyContent = 'center';
    counts.style.gap = '44px';
    const C3 = [
      ['stores searched', 312],
      ['listings read', 18406],
      ['in stock, your size', 47],
    ].map(([lab, v]) => {
      const d = mk('div', '', counts, `<div class="big-num" style="font-size:30px">0</div><div class="small">${lab}</div>`);
      d.style.textAlign = 'center';
      return { n: d.firstElementChild, v };
    });
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    FA.huntDeck = { x: C.x, y: C.y };

    return function update(t, x = 0, preview = false) {
      const live = !preview;
      const keep = 1 - span(x, 0, 0.5);
      const w = live ? span(t, 0.04, 0.5) : 0;
      wave.setAttribute('rx', f1(E.out(w) * 340));
      wave.setAttribute('ry', f1(E.out(w) * 190));
      setO(wave, w > 0 && w < 1 ? (1 - w) * keep : 0);
      const w2 = live ? span(t, 0.14, 0.6) : 0;
      wave2.setAttribute('rx', f1(E.out(w2) * 340));
      wave2.setAttribute('ry', f1(E.out(w2) * 190));
      setO(wave2, w2 > 0 && w2 < 1 ? (1 - w2) * 0.6 * keep : 0);
      stores.forEach((s, i) => {
        draw(spokes[i], live ? span(t, s.t0 - 0.04, s.t0) : 1);
        setO(spokes[i], (s.ok ? 1 : 0.6) * keep);
        const pop = live ? span(t, s.t0, s.t0 + 0.08) : 1;
        const res = live ? span(t, s.t0 + 0.2, s.t0 + 0.26) : 0;
        if (s.el._ok !== (res > 0.5 ? s.ok : -1)) {
          s.el._ok = res > 0.5 ? s.ok : -1;
          s.el.classList.toggle('out', res > 0.5 && !s.ok);
        }
        setO(s.badge, s.ok ? res : 0);
        setT(s.badge, `scale(${Math.max(0.0001, s.ok ? E.back(res) : 0).toFixed(3)})`);
        setT(s.strike, `scaleX(${(!s.ok ? E.out(res) : 0).toFixed(3)})`);
        const jig = res > 0 && res < 1 ? Math.sin(res * Math.PI * 3) * 4 : 0;
        if (x > 0 && s.ok) {
          // in-stock stores fly into a deck at the centre
          const g = E.io(span(x, 0, 0.9));
          const k = stores.filter((o) => o.ok).indexOf(s);
          const tx = C.x + (k - 2.5) * 3 - s.x;
          const ty = C.y + (k - 2.5) * -2 - s.y;
          setT(s.el, `translate(${f1(tx * g)}px, ${f1(ty * g)}px) rotate(${f1((k - 2.5) * 3 * g)}deg) scale(${(1 - 0.15 * g).toFixed(3)})`);
          setO(s.el, 1); // the deck stays on the card as it flips over
        } else {
          setT(s.el, `rotate(${f1((live ? s.rot * (1 - E.out(pop)) : 0) + jig)}deg) scale(${Math.max(0.0001, live ? E.spring(pop) : 0.92).toFixed(3)})`);
          setO(s.el, (pop > 0 ? (live ? 1 : 0.5) : 0) * (s.ok ? 1 : keep));
        }
      });
      setO(q, keep);
      setT(q, `translate(-50%, -50%) scale(${live ? 1 : 0.9})`);
      setO(counts, (live ? span(t, 0.06, 0.12) : 0) * keep);
      C3[0].n.textContent = fmt(C3[0].v * E.out(span(t, 0.08, 0.7)));
      C3[1].n.textContent = fmt(C3[1].v * E.io(span(t, 0.1, 0.75)));
      C3[2].n.textContent = fmt(C3[2].v * E.io(span(t, 0.3, 0.8)));
    };
  }

  /* ================================================================ 3 · LINE UP */
  function lineup(scene) {
    const D = FA.huntDeck || { x: 410, y: 262 };
    const lines = svgEl('svg', { class: 'lines', viewBox: '0 0 820 540' }, scene);
    const CARDS = [
      { src: 'img/match-2.webp', name: 'Twill Shirt Jacket', store: 'ferroandpine.co', keep: 2 },
      { src: 'img/hoodie.webp', name: 'Loopback Hoodie', store: 'outpost-merc.com', keep: 0 },
      { src: 'img/match-1.webp', name: 'Utility Overshirt', store: 'kestrel-goods.com', keep: 1 },
      { src: 'img/crew.webp', name: 'Merino Crew', store: 'woolen-row.com', keep: 0 },
      { src: 'img/match-3.webp', name: 'Chore Overshirt', store: 'commoncloth.co', keep: 3 },
      { src: 'img/tee.webp', name: 'Everyday Tee', store: 'second-cycle.shop', keep: 0 },
    ];
    const W = 156;
    const H = 196;
    // the original, for reference
    const orig = mk('div', 'pcard', scene);
    img('img/overshirt.webp', orig);
    mk('div', 'lbl', orig, 'The original<span>sold out</span>');
    place(orig, 34, 188);
    const origTag = mk('div', 'sticker', scene, '<span class="dot red"></span>Yours');
    place(origTag, 40, 146);
    const vs = drawable(svgEl('path', { d: 'M200,286 C214,270 226,302 240,286' }, lines));

    const cards = CARDS.map((c, i) => {
      const el = mk('div', 'pcard', scene);
      img(c.src, el);
      mk('div', 'lbl', el, `${c.name}<span>${c.store}</span>`);
      place(el, 0, 0);
      const fan = { x: 212 + i * 82, y: 200 + Math.abs(i - 2.5) * 10, r: (i - 2.5) * 5.5 };
      const deck = { x: D.x - W / 2 + (i - 2.5) * 2, y: D.y - H / 2 + (i - 2.5) * -2, r: (i - 2.5) * 2.5 };
      const nope = drawable(svgEl('path', { d: '' }, lines));
      return { ...c, el, fan, deck, nope, rnd: ((i * 71) % 11) - 5 };
    });
    const RANK = { 1: { x: 262, label: 'Closest', cls: 'sticker glow' }, 2: { x: 442, label: 'Runner-up', cls: 'sticker' }, 3: { x: 622, label: 'Also close', cls: 'sticker' } };
    for (const c of cards) {
      if (!c.keep) continue;
      const r = RANK[c.keep];
      c.rank = { x: r.x, y: 200, r: c.keep === 1 ? -2 : c.keep === 2 ? 1.5 : 2.5 };
      c.tag = mk('div', r.cls, scene, r.label);
      place(c.tag, r.x + 10, 150);
    }
    FA.lineupFocus = { x: RANK[1].x + W / 2, y: 200 + H / 2 };

    return function update(t, x = 0, preview = false) {
      const live = !preview;
      const ap = 1;
      setO(orig, live ? span(t, 0.06, 0.14) : 0.6);
      setO(origTag, live ? span(t, 0.1, 0.16) : 0);
      draw(vs, live ? span(t, 0.7, 0.8) : 0);
      cards.forEach((c, i) => {
        const fan = E.out(span(t, 0.12 + i * 0.025, 0.3 + i * 0.025));
        let px = lerp(c.deck.x, c.fan.x, fan);
        let py = lerp(c.deck.y, c.fan.y, fan);
        let r = lerp(c.deck.r, c.fan.r, fan);
        let s = 1;
        let o = ap;
        if (!live) {
          px = c.fan.x;
          py = c.fan.y;
          r = c.fan.r;
          o = 0.55;
        }
        if (!c.keep) {
          // wrong item: a quick scribbled X, then flicked off the page
          const nx = span(t, 0.4 + i * 0.012, 0.48 + i * 0.012);
          const fl = E.in(span(t, 0.5 + i * 0.012, 0.64 + i * 0.012));
          const cx = c.fan.x + W / 2;
          const cy = c.fan.y + H / 2 - 16;
          if (!c.nope._set) {
            c.nope.setAttribute('d', `M${cx - 30},${cy - 30} L${cx + 30},${cy + 30} M${cx + 30},${cy - 30} L${cx - 30},${cy + 30}`);
            c.nope.style.stroke = '#f5f5f7';
            c.nope.style.strokeWidth = '3';
            drawable(c.nope);
            c.nope._set = true;
          }
          draw(c.nope, live ? nx : 0);
          setO(c.nope, live && nx > 0 ? 1 - fl : 0);
          py += fl * 380;
          px += fl * c.rnd * 18;
          r += fl * c.rnd * 9;
          o *= 1 - span(fl, 0.6, 1);
        } else if (live) {
          const k = E.io(span(t, 0.6 + c.keep * 0.03, 0.82 + c.keep * 0.03));
          px = lerp(px, c.rank.x, k);
          py = lerp(py, c.rank.y, k);
          r = lerp(r, c.rank.r, k);
          s = c.keep === 1 ? 1 + 0.06 * k : 1;
          const tg = span(t, 0.78 + c.keep * 0.04, 0.86 + c.keep * 0.04);
          setO(c.tag, tg);
          setT(c.tag, `rotate(-4deg) scale(${Math.max(0.0001, E.back(tg)).toFixed(3)})`);
        } else {
          setO(c.tag, 0);
        }
        setO(c.el, o);
        setT(c.el, `translate(${f1(px)}px, ${f1(py)}px) rotate(${f1(r)}deg) scale(${s.toFixed(3)})`);
        c.el.style.zIndex = c.keep === 1 ? 3 : 2;
      });
    };
  }

  /* ================================================================ 4 · SPOT THE DIFFERENCE */
  function spot(scene) {
    const L = { x: 46, y: 106, w: 262, h: 269 }; // overshirt 921:946
    const R = { x: 340, y: 100, w: 262, h: 274 }; // match-1 726:760
    const hdrL = mk('div', 'sticker', scene, '<span class="dot red"></span>Yours · sold out');
    place(hdrL, 78, 58);
    const hdrR = mk('div', 'sticker glow', scene, 'Closest · in stock');
    place(hdrR, 384, 58);
    const a = img('img/overshirt.webp', scene);
    place(a, L.x, L.y, L.w, L.h);
    const b = img('img/match-1.webp', scene);
    place(b, R.x, R.y, R.w, R.h);
    const lines = svgEl('svg', { class: 'lines', viewBox: '0 0 820 540' }, scene);
    // the pen draws in the page's gradient (cream to blue), across each drawing
    const defs = svgEl('defs', {}, lines);
    [['rbwR', R.x, R.x + R.w], ['rbwL', L.x, L.x + L.w]].forEach(([id, x1, x2]) => {
      const g = svgEl('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1, y1: 0, x2, y2: 0 }, defs);
      [['0', '--rb1'], ['0.34', '--rb2'], ['0.68', '--rb3'], ['1', '--rb4']].forEach(([o, c]) => (svgEl('stop', { offset: o }, g).style.stopColor = `var(${c})`));
    });
    const P = (box, fx, fy) => [box.x + fx * box.w, box.y + fy * box.h];
    const DIFFS = [
      { fx: 0.5, fy: 0.5, rx: 22, ry: 112, txt: 'Horn buttons', sub: 'instead of corozo', ny: 168 },
      { fx: 0.73, fy: 0.62, rx: 30, ry: 30, txt: 'Heavier twill', sub: '260 gsm vs 240', ny: 262 },
      { fx: 0.5, fy: 0.96, rx: 116, ry: 16, txt: '2 cm longer', sub: 'at the hem', ny: 356 },
    ];
    const diffs = DIFFS.map((d, i) => {
      const [cx, cy] = P(R, d.fx, d.fy);
      const [lx, ly] = P(L, d.fx, d.fy);
      const loop = drawable(svgEl('path', { d: scribbleLoop(cx, cy, d.rx, d.ry, i + 1) }, lines));
      loop.style.stroke = 'url(#rbwR)'; // inline, so the shared .lines rule can't override it
      loop.style.strokeWidth = '2.4';
      const ghost = drawable(svgEl('path', { d: scribbleLoop(lx, ly, d.rx, d.ry, i + 4) }, lines));
      ghost.style.stroke = 'url(#rbwL)';
      ghost.style.strokeOpacity = '0.5';
      ghost.style.strokeWidth = '1.4';
      const nx = 640;
      const arrow = drawable(svgEl('path', { d: `M${nx - 8},${d.ny} C${nx - 40},${d.ny} ${cx + d.rx + 30},${cy} ${cx + d.rx + 6},${cy}` }, lines));
      const note = mk('div', '', scene, `<div style="font-size:16px;font-weight:600;letter-spacing:-.01em">${d.txt}</div><div class="small">${d.sub}</div>`);
      place(note, nx, d.ny - 20, 170);
      return { loop, ghost, arrow, note, t0: 0.14 + i * 0.2 };
    });
    const sames = mk('div', '', scene);
    place(sames, 40, 440, 560);
    sames.style.display = 'flex';
    sames.style.gap = '10px';
    sames.style.flexWrap = 'wrap';
    const SAME = ['Same fabric', 'Same colour', 'Same collar', 'Same pockets'].map((s) => {
      const e = mk('div', 'sticker', sames, CHECK.replace('<svg', '<svg style="width:14px;height:14px;fill:none;stroke:var(--ink);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"') + s);
      e.style.position = 'relative';
      e.style.fontSize = '13.5px';
      e.style.boxShadow = 'none';
      return e;
    });
    const sum = mk('div', '', scene, '<div class="big-num">3</div><div class="small">differences, spelled out</div>');
    place(sum, 640, 432, 160);
    FA.spotSum = sum;

    const F = FA.lineupFocus || { x: 340, y: 298 };
    const split = (img, box, e) => {
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      setT(img, `translate(${f1((F.x - cx) * (1 - e))}px, ${f1((F.y - cy) * (1 - e))}px) scale(${lerp(0.7, 1, e).toFixed(3)})`);
    };
    return function update(t, x = 0, preview = false, enter = 1) {
      const live = !preview;
      // entering: the closest card splits into the two shirts, which slide apart side by side
      const e = E.io(clamp(enter));
      split(a, L, e);
      split(b, R, e);
      setO(hdrL, (live ? span(t, 0.02, 0.08) : 0.7) * span(e, 0.7, 1));
      setO(hdrR, (live ? span(t, 0.05, 0.11) : 0.7) * span(e, 0.7, 1));
      diffs.forEach((d) => {
        draw(d.loop, live ? span(t, d.t0, d.t0 + 0.1) : 0);
        draw(d.ghost, live ? span(t, d.t0 + 0.03, d.t0 + 0.12) : 0);
        draw(d.arrow, live ? span(t, d.t0 + 0.08, d.t0 + 0.15) : 0);
        const n = live ? span(t, d.t0 + 0.12, d.t0 + 0.18) : 0;
        setO(d.note, n);
        setT(d.note, `translateX(${f1((1 - E.out(n)) * 14)}px)`);
      });
      SAME.forEach((e, i) => {
        const k = live ? span(t, 0.74 + i * 0.04, 0.8 + i * 0.04) : 0;
        setO(e, k);
        setT(e, `scale(${Math.max(0.0001, E.back(k)).toFixed(3)})`);
      });
      const sm = live ? span(t, 0.84, 0.92) : 0;
      setO(sum, sm);
      setT(sum, `translateY(${f1((1 - E.out(sm)) * 10)}px)`);
    };
  }

  /* ================================================================ panes */
  const STEPS = [
    { n: '1', name: 'Look', sub: 'reads the product', build: look },
    { n: '2', name: 'Hunt', sub: 'searches every store', build: hunt },
    { n: '3', name: 'Line up', sub: 'finds the closest', build: lineup },
    { n: '4', name: 'Spot the difference', sub: 'checks every detail', build: spot },
  ];
  FA.STEPS = STEPS;
  FA.buildSpot = spot; // the side-by-side, mounted on its own inside a glass box

  FA.buildPanes = function (rig) {
    return STEPS.map((L, k) => {
      const pane = document.createElement('div');
      pane.className = 'pane';
      pane.innerHTML = `<div class="pane-tag"><b>${L.n}</b>${L.name}<span>· ${L.sub}</span></div>`;
      const scene = mk('div', 'scene', pane);
      const glow = mk('div', 'pglow', pane, '<i></i>');
      const glint = mk('div', 'glint', pane, '<i></i>');
      rig.appendChild(pane);
      const update = L.build(scene);
      return { el: pane, scene, update, tag: pane.querySelector('.pane-tag'), glow, glowI: glow.firstElementChild, glint, glintI: glint.firstElementChild, k };
    });
  };
})(window.FA);
