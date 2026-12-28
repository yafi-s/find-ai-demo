/* The story. One sticky stage, one timeline in "units" (1 unit = one viewport of
   scroll). Every visual is a pure function of u, so it plays the same forwards,
   backwards and frame by frame; a damped follower eases toward the scroll target.

   Debug: window.__seek(u) jumps there instantly; ?u=5.6 does it on load. */

(function () {
  'use strict';
  const FA = window.FA;
  const { clamp, span, lerp, E, setO, setT, setS, setTxt } = FA.u;

  const BRAND = 'find.ai'; // tentative name: change it here
  const SHOP = 'northwick-studio.shop';
  const URL_FULL = SHOP + '/products/field-overshirt';
  const TOTAL = 15.4;
  // The link lands in the search bar, a single dot drops out,
  // then unfurls into a spiral. The scan isolates three listings and opens their frames.
  const TL = {
    box: [6.28, 6.58], // the written link tightens into a glass box
    barIn: [6.5, 6.8], // find.ai's search bar rises in under it
    fall: [6.82, 7.06], // the box falls into the bar
    adopt: [7.06, 7.16], // the bar takes the link
    glint: [7.06, 7.34],
    pan: [7.3, 7.72],
    drop: [7.69, 8.04],
    burstAt: 8.04,
    settle: 8.94,
    scan: [8.96, 10.0],
    collect: [10.04, 10.76],
    expand: [10.76, 11.0],
    rank: [11.0, 11.6],
    spotIn: [11.7, 12.05], // the closest opens into the side-by-side
    spot: [12.0, 13.2],
    spotOut: [13.25, 13.6],
    results: [13.4, 13.8],
    diffs: [13.95, 14.4],
    burst: [14.2, 15.1],
  };
  /* Pacing: the story runs in story units (u, 0..TOTAL); the page scrolls in screens. js/pace.js maps one to the
     other from measured on-screen change, so busy moments get more scroll and a steady scroll keeps a steady
     tempo. PACE_SCALE stretches (>1) or tightens (<1) the whole page evenly. A screen is at least 900px, so a
     short window doesn't play faster per wheel notch. */
  const PACE_SCALE = 0.55;
  const PACE = FA.PACE && FA.PACE.total === TOTAL ? FA.PACE : null;
  // Give manual scrolling a little more distance at lock-on and during the push.
  const PACE_S = PACE ? PACE.s.map((v, i) => {
    const u = i * PACE.du;
    return v * PACE_SCALE + .10 * E.smooth(span(u, 9.86, 10.08))
      + .18 * E.smooth(span(u, 10.04, 10.44));
  }) : [0, TOTAL * PACE_SCALE];
  const PACE_DU = PACE ? PACE.du : TOTAL;
  const S_TOTAL = PACE_S[PACE_S.length - 1];
  // story unit -> scroll position in screens
  function unwarp(u) {
    const x = clamp(u, 0, TOTAL) / PACE_DU;
    const i = Math.min(PACE_S.length - 2, Math.floor(x));
    return PACE_S[i] + (PACE_S[i + 1] - PACE_S[i]) * (x - i);
  }
  // scroll position in screens -> story unit
  function warp(sc) {
    const v = clamp(sc, 0, S_TOTAL);
    let lo = 0;
    let hi = PACE_S.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (PACE_S[m] <= v) lo = m;
      else hi = m;
    }
    const d = PACE_S[hi] - PACE_S[lo];
    return Math.min(TOTAL, (lo + (d > 0 ? (v - PACE_S[lo]) / d : 0)) * PACE_DU);
  }

  const $ = (id) => document.getElementById(id);
  const setV = (e, name, v) => {
    const k = '_v_' + name;
    if (e[k] !== v) {
      e[k] = v;
      e.style.setProperty(name, v);
    }
  };
  const bump = (u, c, w) => 1 - clamp(Math.abs(u - c) / w);
  const fade = (u, a, b, c, d) => span(u, a, b) * (1 - span(u, c, d));
  const f2 = (v) => v.toFixed(2);
  /** Run a scene while u is inside [a, b], and once more whenever u crosses to a new side. */
  const gate = (o, u, a, b) => {
    const k = u <= a ? 'lo' : u >= b ? 'hi' : 'on';
    if (k !== 'on' && o._gk === k) return false;
    o._gk = k;
    return true;
  };

  document.querySelectorAll('[data-brand]').forEach((e) => (e.textContent = BRAND));
  document.title = `${BRAND} — Sold out? Find it anyway.`;

  /* -------------------------------------------------------------- refs */
  const story = $('story');
  const stage = $('stage');
  const art = $('art');
  const island = $('island');
  const islMid = $('islMid');
  const islLinks = $('islLinks');
  const islCh = $('islCh');
  const islHl = $('islHl');
  const islProg = $('islProg');
  const heroBg = $('heroBg');
  const shop = $('shop');
  const shopHead = $('shopHead');
  const shopRule = $('shopRule');
  const shopTitle = $('shopTitle');
  const pdpItems = [...document.querySelectorAll('[data-pdp]')];
  const buy = $('buy');
  const buyIn = $('buyIn');
  const buyNote = $('buyNote');
  const soTag = $('soTag');
  const sizes = [...document.querySelectorAll('[data-sz]')];
  const prodsEl = $('prods');
  const omni = $('omni');
  const omniRing = omni.querySelector('.omni-ring');
  const omniHero = $('omniHero');
  const omniAddr = $('omniAddr');
  const heroInput = $('heroInput');
  const addrText = $('addrText');
  const addrCaret = $('addrCaret');
  const fav = $('fav');
  const fx = $('fx');
  const fctx = fx.getContext('2d');
  const bigUrl = $('bigUrl');
  const seedDot = $('seedDot');
  const galaxyCv = $('galaxy');
  // ?cpucanvas draws the galaxy on the CPU, which is pixel-exact (for checks); normally it's on the GPU
  const octx = galaxyCv.getContext('2d', { willReadFrequently: /[?&]cpucanvas/.test(location.search) });
  const linkBox = $('linkBox');
  const lbCore = $('lbCore');
  const lbThumb = $('lbThumb');
  const lbUrl = $('lbUrl');
  const fbar = $('fbar');
  const fbPh = $('fbPh');
  const fbThumb = $('fbThumb');
  const fbUrl = $('fbUrl');
  const fbGo = $('fbGo');
  const fbGlint = $('fbGlint');
  const fbStatus = $('fbStatus');
  const matchesEl = $('matches');
  const confetti = $('confetti');
  const cctx = confetti.getContext('2d');
  const cursor = $('cursor');
  const cArrow = cursor.querySelector('.c-arrow');
  const cGrab = cursor.querySelector('.c-grab');
  const ring = $('ring');
  const prompt = $('prompt');
  const promptText = $('promptText');
  const keycap = $('keycap');
  const heroUi = $('heroUi');
  const heroMark = $('heroMark');
  const captionsEl = $('captions');

  bigUrl.textContent = URL_FULL;
  lbUrl.textContent = URL_FULL;
  fbUrl.textContent = URL_FULL;

  /* -------------------------------------------------------------- the rack + the drawings */
  const PRODUCTS = [
    { n: 'Everyday Tee', p: '$38', img: 'tee' },
    { n: 'Loopback Hoodie', p: '$96', img: 'hoodie' },
    { n: 'Field Overshirt', p: '$148', img: 'overshirt' },
    { n: 'Merino Crew', p: '$128', img: 'crew' },
    { n: 'Pleated Chino', p: '$110', img: 'chino', clip: true },
  ];
  const TARGET = 2;
  const RACK = { y: 262, xs: [300, 510, 720, 930, 1140] };
  const HOOK = 30; // hanger height above the garment, at rack scale
  const NSV = 'http://www.w3.org/2000/svg';
  const rack = $('rack');
  const rackFrame = $('rackFrame');
  const tagsEl = $('tags');
  const buybox = $('buybox');
  const cards = PRODUCTS.map((p, i) => {
    const [w, h] = FA.IMG[p.img];
    const ar = w / h;
    let gw = 180;
    let gh = gw / ar;
    if (gh > 190) {
      gh = 190;
      gw = gh * ar;
    }
    const el = document.createElement('div');
    el.className = 'prod';
    el.style.width = gw + 'px';
    el.style.height = gh + HOOK + 'px';
    // the hanger sits behind the garment; only its hook shows above the collar
    const c = gw / 2;
    const hg = document.createElementNS(NSV, 'svg');
    hg.setAttribute('class', 'hanger');
    hg.setAttribute('width', gw);
    hg.setAttribute('height', HOOK + gh * 0.4);
    hg.setAttribute('viewBox', `0 0 ${gw} ${HOOK + gh * 0.4}`);
    const hookD = `M${c},${HOOK - 2} L${c},16 C${c},3 ${c + 14},2 ${c + 13},12`;
    const bodyD = p.clip
      ? `M${c - gw / 2 - 10},${HOOK - 2} L${c + gw / 2 + 10},${HOOK - 2} M${c - gw / 2 - 4},${HOOK - 2} L${c - gw / 2 - 4},${HOOK + 8} M${c + gw / 2 + 4},${HOOK - 2} L${c + gw / 2 + 4},${HOOK + 8}`
      : `M${c},${HOOK - 2} L${c - gw * 0.26},${HOOK + gw * 0.13} L${c + gw * 0.26},${HOOK + gw * 0.13} Z`;
    hg.innerHTML = `<path d="${hookD}"/><path d="${bodyD}"/>`;
    hg.querySelectorAll('path').forEach((q) => (q.style.strokeWidth = '1.4'));
    el.appendChild(hg);
    const im = document.createElement('img');
    im.src = `img/${p.img}.webp`;
    im.alt = '';
    im.draggable = false;
    im.style.top = (p.clip ? HOOK + 4 : HOOK - 6) + 'px';
    im.style.width = gw + 'px';
    im.style.height = gh + 'px';
    el.appendChild(im);
    prodsEl.appendChild(el);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.innerHTML = `${p.n}<span>${p.p}</span>`;
    tag.style.left = RACK.xs[i] + 'px';
    tag.style.top = RACK.y + HOOK + 190 + 18 + 'px'; // one even line of tags under the rack
    tagsEl.appendChild(tag);
    return { ...p, el, im, hg, tag, ar, gw, gh };
  });
  // the rolling rack itself: rail, posts, feet and turning wheels
  const WHEELS = [148, 196, 1244, 1292].map((x) => ({ x, y: 607 }));
  rackFrame.innerHTML =
    `<path d="M150,${RACK.y} L1290,${RACK.y}"/>` +
    `<path d="M172,${RACK.y} L172,592 M1268,${RACK.y} L1268,592"/>` +
    `<path d="M136,592 L208,592 M1232,592 L1304,592"/>` +
    `<path class="thin" d="M172,560 L1268,560"/>` +
    WHEELS.map((w) => `<g class="wheel"><circle cx="${w.x}" cy="${w.y}" r="11"/><path class="thin" d="M${w.x - 11},${w.y} L${w.x + 11},${w.y} M${w.x},${w.y - 11} L${w.x},${w.y + 11}"/></g>`).join('');
  const wheelEls = [...rackFrame.querySelectorAll('.wheel')];
  const offRight = () => (L.vw - L.ox) / L.s - 136 + 80; // how far right the rack must sit to be off-screen
  const rackIn = (u) => (1 - E.out(span(u, 1.84, 2.34))) * offRight();
  const rackOut = (u) => E.in(span(u, 3.45, 3.9)) * (offRight() + 200);

  /* -------------------------------------------------------------- the matches: dots that become boxes */
  const RESULTS = [
    { img: 'match-1', name: 'Utility Overshirt', store: 'Kestrel Goods', price: '$132', stock: 'In stock: S, M, L', diffs: ['Heavier twill, 260 gsm', 'Horn buttons', '2 cm longer'], tag: 'Closest' },
    { img: 'match-2', name: 'Twill Shirt Jacket', store: 'Ferro & Pine', price: '$118', stock: 'In stock: M, L, XL', diffs: ['Patch pockets, no flaps', 'Cotton-linen blend'] },
    { img: 'match-3', name: 'Chore Overshirt', store: 'Common Cloth', price: '$96', stock: 'In stock: XS to XL', diffs: ['Slimmer, regular fit', 'Five buttons, not six', 'A shade darker'] },
  ];
  // A swipeable, full-size reading of the same results for narrow screens.
  const phoneResults = $('phoneResults');
  phoneResults.innerHTML = RESULTS.map(r =>
    `<article class="lg" tabindex="0"><img src="img/${r.img}.webp" alt="">
       <h3>${r.name} <b>${r.price}</b></h3><small>${r.store} · ${r.stock}</small>
       <h4>What’s different</h4><ul>${r.diffs.map(d=>`<li>${d}</li>`).join('')}</ul>
     </article>`).join('');
  // the galaxy releases matches in spatial order; PROD[i] is the result that dot turns out to be,
  // which is also the place it ranks into
  const PROD = [2, 0, 1];
  const SLOT_X = [400, 720, 1040];
  const SLOT_Y = 482;
  const BOX = { w: 280, h: 340 };
  const CARD = { y: 214, w: 356, h: 520, x0: 154, dx: 388 };
  const PANEL = { x: 310, y: 214, w: 820, h: 520 };
  const mboxes = PROD.map((k, i) => {
    const r = RESULTS[k];
    const el = document.createElement('div');
    el.className = 'lg thick mbox' + (k === 0 ? ' first' : '');
    el.innerHTML =
      `<span class="mb-core"></span>` +
      `<div class="mb-img"><img src="img/${r.img}.webp" alt="" /></div>` +
      `<div class="mb-cap"><b>${r.name}</b><span>${r.store} · ${r.price}</span></div>` +
      `<div class="rc-body"><div class="rc-t"><h5>${r.name}</h5><span>${r.price}</span></div><div class="rc-store">${r.store}</div>` +
      `<div class="rc-stock"><i></i>${r.stock}</div><div class="rc-dl">What’s different</div>` +
      `<ul class="rc-diffs">${r.diffs.map((d) => `<li>${d}</li>`).join('')}</ul>` +
      `<span class="rc-btn">View at ${r.store}<span>↗</span></span></div>` +
      `<span class="lg mb-rank">${k + 1}</span>` +
      (r.tag ? `<span class="lg rc-tag">${r.tag}</span>` : '');
    matchesEl.appendChild(el);
    return {
      el,
      k,
      i,
      core: el.querySelector('.mb-core'),
      img: el.querySelector('.mb-img'),
      cap: el.querySelector('.mb-cap'),
      body: el.querySelector('.rc-body'),
      rank: el.querySelector('.mb-rank'),
      tag: el.querySelector('.rc-tag'),
      diffs: [...el.querySelectorAll('.rc-diffs li')],
    };
  });
  // the closest one opens into the side-by-side with yours (the Spot the difference scene)
  const closest = mboxes.find((m) => m.k === 0);
  const spotScene = document.createElement('div');
  spotScene.className = 'scene spot-scene';
  closest.el.appendChild(spotScene);
  FA.lineupFocus = { x: PANEL.w / 2, y: PANEL.h / 2 };
  const spotUpdate = FA.buildSpot(spotScene);
  const scanAt = u => span(u, ...TL.scan);
  const matchU = i => lerp(TL.scan[0], TL.scan[1], FA.galaxy.matchScan(i));

  /* -------------------------------------------------------------- captions */
  const CAPS = [
    { a: 2.42, b: 3.3, h: 'You found <m>the one</m>.' },
    { a: 4.52, b: 5.3, h: 'Sold out. <m>In every size.</m>' },
    { a: 5.4, b: 6.48, h: 'But every product is <m>just a link</m>.' },
    { a: 6.56, b: 7.28, h: `So it drops into <m>${BRAND}</m>.` },
    { a: 7.4, b: 8.04, h: 'It reads the <m>shape, fabric and fit.</m>' },
    { a: 8.04, b: 8.96, h: 'One dot. <m>One listing.</m>' },
    { a: 8.96, b: 10.06, h: 'Scanning for <m>the closest matches.</m>' },
    { a: 10.08, b: 10.96, h: 'Three stand out. <m>All in stock.</m>' },
    { a: 11.0, b: 11.66, h: 'It ranks them by <m>how close</m> they are.' },
    { a: 11.74, b: 13.22, h: 'Then it circles <m>every difference</m>.' },
    { a: 13.5, b: 99, h: 'Three in stock. <m>Every difference spelled out.</m>' },
  ];
  const caps = CAPS.map((c) => {
    const d = document.createElement('div');
    d.className = 'cap' + (c.m ? ' mobile-only' : '');
    d.innerHTML = `<h2>${c.h.replace(/<m>/g, '<span class="mark">').replace(/<\/m>/g, '</span>')}</h2>`;
    captionsEl.appendChild(d);
    return { ...c, el: d, mark: d.querySelector('.mark') };
  });

  /* -------------------------------------------------------------- the island: chapters */
  const CHAPTERS = [
    ['Browse', 0, 2.5],
    ['Sold out', 3.35, 4.0],
    ['Link', 5.25, 6.1],
    ['Search', 6.5, 6.56],
    ['Matches', 10.0, 10.95],
    ['Results', 13.3, 14.45],
  ];
  const chBtns = CHAPTERS.map(([n, , jump]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = n;
    b.addEventListener('click', () => goTo(jump));
    islCh.appendChild(b);
    return b;
  });
  const hlFill = document.createElement('i');
  islHl.appendChild(hlFill);
  const ISL = { linksW: 0, chW: 0, rects: [] };
  function measureIsland() {
    ISL.linksW = islLinks.scrollWidth;
    ISL.chW = islCh.scrollWidth;
    ISL.rects = chBtns.map((b) => ({ x: b.offsetLeft, w: b.offsetWidth }));
  }
  function sceneIsland(u) {
    const cm = E.io(span(u, 0.75, 1.05) * (1 - span(u, TOTAL - 0.6, TOTAL - 0.3)));
    setS(islMid, 'width', f2(lerp(ISL.linksW, ISL.chW, cm)) + 'px');
    setO(islLinks, 1 - span(cm, 0, 0.5));
    setO(islCh, span(cm, 0.4, 1));
    setS(islLinks, 'visibility', cm < 0.5 ? 'visible' : 'hidden');
    setS(islCh, 'visibility', cm > 0.4 ? 'visible' : 'hidden');
    let i = 0;
    CHAPTERS.forEach(([, a], k) => {
      if (u >= a) i = k;
    });
    const next = Math.min(i + 1, CHAPTERS.length - 1);
    const end = i + 1 < CHAPTERS.length ? CHAPTERS[i + 1][1] : TOTAL;
    const k = next !== i ? E.io(span(u, end - 0.16, end)) : 0;
    const A = ISL.rects[i];
    const B = ISL.rects[next];
    if (A && B) {
      setS(islHl, 'left', f2(lerp(A.x, B.x, k)) + 'px');
      setS(islHl, 'width', f2(lerp(A.w, B.w, k)) + 'px');
    }
    setT(hlFill, `scaleX(${span(u, CHAPTERS[i][1], end).toFixed(3)})`);
    const active = k > 0.5 ? next : i;
    chBtns.forEach((b, j) => {
      const cls = j === active ? 'on' : j < active ? 'done' : '';
      if (b._c !== cls) {
        b._c = cls;
        b.className = cls;
      }
    });
    setT(islProg, `scaleX(${(u / TOTAL).toFixed(4)})`);
    setO(islProg, cm);
  }

  /* -------------------------------------------------------------- layout */
  const L = { s: 1, ox: 0, oy: 0, vw: 0, vh: 0, portrait: false, cardCX: 940, stackDX: 200, dpr: 1 };
  let UH = window.innerHeight;
  const SU = () => Math.max(UH, 900); // pixels of scroll per screen of pacing
  let lastW = window.innerWidth;
  const G = {};

  function relPos(el, anc) {
    let x = 0;
    let y = 0;
    let e = el;
    while (e && e !== anc) {
      x += e.offsetLeft;
      y += e.offsetTop;
      e = e.offsetParent;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }
  function fit(box, ar, pad = 0) {
    const bw = box.w - pad * 2;
    const bh = box.h - pad * 2;
    let w = bw;
    let h = w / ar;
    if (h > bh) {
      h = bh;
      w = h * ar;
    }
    return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
  }

  function measure() {
    // the overshirt's place in the buy box: image rect, its scale, and where its hook hangs
    const T = cards[TARGET];
    G.pdp = fit({ x: 200, y: 262, w: 470, h: 450 }, T.ar);
    G.sP = G.pdp.w / T.gw;
    G.hook = { x: G.pdp.x + G.pdp.w / 2, y: G.pdp.y - (HOOK - 12) * G.sP };
    G.box = { x: 130, y: 160, w: 1180, h: 600 };
    const b = relPos(buy, art);
    G.buy = { x: b.x + b.w * 0.55, y: b.y + b.h * 0.56 };
    // the link bar sits just under the island nav, whatever the viewport height
    const islBottom = island.getBoundingClientRect().bottom || 62;
    G.addr = { x: 460, y: Math.max(78, (islBottom + 8 - L.oy) / L.s), w: 520, h: 40 };
    // the link box and find.ai's bar: where the thumbnail and link sit in each, so the box lands exactly
    G.fbThumb = relPos(fbThumb, art);
    G.lbUrlW = lbUrl.offsetWidth || 380;
    const lw = Math.round(LB.tx + G.lbUrlW + 26);
    G.lb = { x: 720 - lw / 2, y: 452 - LB.h / 2, w: lw, h: LB.h };
    buildPath();
    measureIsland();
  }

  function layout() {
    L.vw = window.innerWidth;
    L.vh = stage.clientHeight || window.innerHeight;
    L.portrait = L.vw / L.vh < 1;
    if (L.portrait) {
      L.s = L.vw / 1160;
      L.ox = L.vw / 2 - 720 * L.s;
      L.oy = L.vh * 0.42 - 450 * L.s;
      L.cardCX = 720;
      L.stackDX = 0;
    } else {
      L.s = Math.min(L.vw / 1440, L.vh / 900);
      L.ox = (L.vw - 1440 * L.s) / 2;
      L.oy = (L.vh - 900 * L.s) / 2;
      L.cardCX = 940;
      L.stackDX = 200;
    }
    art.style.transform = `translate(${L.ox}px, ${L.oy}px) scale(${L.s})`;
    story.style.height = Math.round(S_TOTAL * SU() + UH) + 'px';
    L.dpr = Math.min(2, (window.devicePixelRatio || 1) * L.s) / L.s;
    for (const [cv, ctx] of [
      [fx, fctx],
      [galaxyCv, octx],
      [confetti, cctx],
    ]) {
      cv.width = Math.round(1440 * L.s * L.dpr);
      cv.height = Math.round(900 * L.s * L.dpr);
      ctx.setTransform(L.s * L.dpr, 0, 0, L.s * L.dpr, 0, 0);
    }
    fxDirty = true;
    confDirty = true;
    galaxyKey = '';
    if (L.portrait) {
      captionsEl.style.top = Math.round(L.oy + 900 * L.s + 34) + 'px';
      captionsEl.style.fontSize = '22px';
    } else {
      captionsEl.style.top = Math.round(L.oy + 812 * L.s) + 'px';
      captionsEl.style.fontSize = Math.max(18, 34 * L.s).toFixed(1) + 'px';
    }
  }

  /* -------------------------------------------------------------- the hand */
  let KF = [];
  const CLICKS = [1.3, 3.33, 4.46];
  const KEYS = [{ a: 1.74, b: 1.96, k: ['↵'] }];
  const PROMPTS = [
    { a: 1.1, b: 1.3, t: 'Scroll to type' },
    { a: 2.92, b: 3.33, t: 'Scroll to grab it' },
    { a: 3.37, b: 3.66, t: 'Keep scrolling to pull' },
    { a: 4.14, b: 4.46, t: 'Scroll to buy' },
  ];
  function buildPath() {
    const A = { x: G.addr.x + 150, y: G.addr.y + 22 };
    KF = [
      [0.96, 1330, 900],
      [1.26, A.x, A.y],
      [1.96, A.x, A.y],
      [2.5, 800, 640],
      [2.9, 820, 600],
      [3.18, RACK.xs[TARGET] + 4, RACK.y + 2],
      [3.33, RACK.xs[TARGET] + 4, RACK.y + 2],
      [3.92, G.hook.x + 4, G.hook.y + 2],
      [3.95, G.hook.x + 4, G.hook.y + 2],
      [4.1, 930, 620],
      [4.4, G.buy.x, G.buy.y],
      [4.74, G.buy.x, G.buy.y],
      [5.12, 1250, 620],
      [5.6, 1250, 620],
    ];
  }
  // while it's held, the hand rides the overshirt's hook
  function hookTarget(u) {
    const lift = E.out(span(u, 3.33, 3.4)) * 12;
    const e = E.io(span(u, 3.4, 3.9));
    const x0 = RACK.xs[TARGET] + rackIn(u);
    return { x: lerp(x0, G.hook.x, e), y: lerp(RACK.y - lift, G.hook.y, e) - Math.sin(e * Math.PI) * 50 };
  }
  const grabbing = (u) => u >= 3.31 && u < 3.93;
  function cursorAt(u) {
    if (u > 3.33 && u < 3.92) {
      const h = hookTarget(u);
      return { x: h.x + 4, y: h.y + 2 };
    }
    if (u <= KF[0][0]) return { x: KF[0][1], y: KF[0][2] };
    for (let i = 1; i < KF.length; i++) {
      if (u <= KF[i][0]) {
        const [a, ax, ay] = KF[i - 1];
        const [b, bx, by] = KF[i];
        const t = E.io((u - a) / (b - a));
        const arc = Math.sin(t * Math.PI) * Math.min(40, Math.hypot(bx - ax, by - ay) * 0.08);
        return { x: lerp(ax, bx, t), y: lerp(ay, by, t) - arc };
      }
    }
    const l = KF[KF.length - 1];
    return { x: l[1], y: l[2] };
  }

  /* -------------------------------------------------------------- the shirt becomes its link */
  let PT = null;
  let fxOn = false;
  let fxDirty = false;
  function rand(seed) {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  function initParticles() {
    const R0 = G.pdp;
    const ink = FA.SHIRT_INK;
    const N = ink.length / 2;
    const src = [];
    for (let i = 0; i < N; i++) src.push([R0.x + ink[i * 2] * R0.w, R0.y + ink[i * 2 + 1] * R0.h]);
    const cv = document.createElement('canvas');
    cv.width = 1440;
    cv.height = 160;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff';
    c.font = '600 34px "Geist", ui-sans-serif, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(URL_FULL, 720, 80);
    G.urlW = c.measureText(URL_FULL).width;
    const data = c.getImageData(0, 0, 1440, 160).data;
    const tg = [];
    for (let y = 0; y < 160; y += 2) for (let x = 0; x < 1440; x += 2) if (data[(y * 1440 + x) * 4 + 3] > 110) tg.push([x, 373 + y]);
    const R = rand(4321);
    for (let i = tg.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [tg[i], tg[j]] = [tg[j], tg[i]];
    }
    const tgt = [];
    for (let i = 0; i < N; i++) {
      const t = tg[i % tg.length];
      tgt.push(i < tg.length ? t : [t[0] + (R() - 0.5) * 1.5, t[1] + (R() - 0.5) * 1.5]);
    }
    src.sort((a, b) => a[0] - b[0]);
    tgt.sort((a, b) => a[0] - b[0]);
    PT = { N, sx: new Float32Array(N), sy: new Float32Array(N), tx: new Float32Array(N), ty: new Float32Array(N), d: new Float32Array(N), h: new Float32Array(N) };
    for (let i = 0; i < N; i++) {
      PT.sx[i] = src[i][0];
      PT.sy[i] = src[i][1];
      PT.tx[i] = tgt[i][0];
      PT.ty[i] = tgt[i][1];
      PT.d[i] = (i / N) * 0.4 + R() * 0.14;
      PT.h[i] = (R() < 0.5 ? -1 : 1) * (30 + R() * 120);
    }
  }
  const waveX = (y, amp, ph) => amp * Math.sin(y * 0.034 - ph) * (0.35 + 0.65 * span(y, G.pdp.y, G.pdp.y + G.pdp.h));
  function drawFx(u) {
    const on = PT && u > 5.34 && u < 6.32;
    if (!on) {
      if (fxOn || fxDirty) {
        fctx.clearRect(0, 0, 1440, 900);
        fxOn = false;
        fxDirty = false;
      }
      return;
    }
    fxOn = true;
    fctx.clearRect(0, 0, 1440, 900);
    const R0 = G.pdp;
    const rip = span(u, 5.36, 5.95);
    const amp = 18 * E.smooth(span(rip, 0, 0.45));
    const ph = rip * 16;
    // 1) the drawing itself, sliced into strips that wave like fabric
    const imgA = (u > 5.38 ? 1 : 0) * (1 - span(u, 5.66, 5.74));
    const im = cards[TARGET].im;
    if (imgA > 0 && im.complete && im.naturalWidth) {
      fctx.globalAlpha = imgA;
      const strips = 90;
      const sh = im.naturalHeight / strips;
      const dh = R0.h / strips;
      for (let i = 0; i < strips; i++) {
        const y = R0.y + i * dh;
        fctx.drawImage(im, 0, i * sh, im.naturalWidth, sh + 0.6, R0.x + waveX(y, amp, ph), y, R0.w, dh + 0.6);
      }
    }
    // 2) it lets go as ink that writes its own link
    const pa = span(u, 5.64, 5.72) * (1 - span(u, 6.22, 6.3));
    if (pa > 0) {
      const F = span(u, 5.7, 6.22);
      const { N, sx, sy, tx, ty, d, h } = PT;
      fctx.globalAlpha = pa;
      fctx.fillStyle = '#f5f5f7';
      for (let i = 0; i < N; i++) {
        const f = E.io(clamp((F - d[i]) / 0.44));
        const x0 = sx[i] + waveX(sy[i], amp, ph) * (1 - f);
        const arc = Math.sin(f * Math.PI) * h[i];
        const x = x0 + (tx[i] - x0) * f;
        const y = sy[i] + (ty[i] - sy[i]) * f + arc;
        const s = 2 - f * 0.4;
        fctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    fctx.globalAlpha = 1;
  }

  /* -------------------------------------------------------------- confetti (scrubbed) */
  let CF = null;
  let confOn = false;
  let confDirty = false;
  // the palette, read from the page's tokens (so the canvases follow the theme)
  const PAL = { ink: '#eee8da', rb: ['#eee8da', '#d2d9e3', '#a9c0e8', '#7fa2e6'], deep: '#5b8ff0' };
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    const light = document.documentElement.dataset.theme === 'light';
    PAL.ink = v('--ink') || PAL.ink;
    PAL.rb = ['--rb1', '--rb2', '--rb3', '--rb4'].map((n, i) => v(n) || PAL.rb[i]);
    PAL.deep = light ? '#3f63a8' : '#5b8ff0';
    FA.galaxy.setPalette({
      depth: PAL.rb,
      scan: [light ? '#2a2925' : '#fbf7ee', PAL.rb[1], PAL.rb[2], PAL.rb[3], PAL.deep],
      glow: light ? '94, 127, 184' : '255, 250, 240',
    });
  }
  function initConfetti() {
    const R = rand(99);
    const COLS = [PAL.ink, PAL.ink, PAL.ink, 'o', 'o', PAL.rb[1], PAL.rb[2], PAL.rb[3], PAL.deep];
    CF = Array.from({ length: 150 }, () => ({
      // from the stars behind the cards, so the glass frosts them as they fly past
      x: 720 + (R() - 0.5) * 900,
      y: 560 + (R() - 0.5) * 60,
      vx: (R() - 0.5) * 1100,
      vy: -520 - R() * 620,
      r: R() * 6,
      vr: (R() - 0.5) * 14,
      w: 5 + R() * 5,
      h: 5 + R() * 5,
      c: COLS[Math.floor(R() * COLS.length)],
      round: R() < 0.5,
    }));
  }
  function drawConfetti(u) {
    const tau = span(u, TL.burst[0], TL.burst[1]);
    const on = CF && tau > 0 && tau < 1;
    if (!on) {
      if (confOn || confDirty) {
        cctx.clearRect(0, 0, 1440, 900);
        confOn = false;
        confDirty = false;
      }
      return;
    }
    confOn = true;
    cctx.clearRect(0, 0, 1440, 900);
    const s = tau * 1.8;
    const a = 1 - span(tau, 0.7, 1);
    for (const p of CF) {
      const drag = 1 - Math.exp(-s * 1.4);
      const x = p.x + (p.vx / 1.4) * drag;
      const y = p.y + (p.vy / 1.4) * drag + 0.5 * 900 * s * s;
      cctx.save();
      cctx.globalAlpha = a;
      cctx.translate(x, y);
      cctx.rotate(p.r + p.vr * s);
      if (!p.round) cctx.scale(1, Math.cos(p.vr * s * 1.3));
      if (p.c === 'o') {
        cctx.strokeStyle = PAL.ink;
        cctx.lineWidth = 1.4;
        if (p.round) {
          cctx.beginPath();
          cctx.arc(0, 0, p.h * 0.5, 0, Math.PI * 2);
          cctx.stroke();
        } else cctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else {
        cctx.fillStyle = p.c;
        if (p.round) {
          cctx.beginPath();
          cctx.arc(0, 0, p.h * 0.6, 0, Math.PI * 2);
          cctx.fill();
        } else cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      cctx.restore();
    }
  }

  /* -------------------------------------------------------------- scenes */
  function heroRect() {
    const w = Math.min(640, L.vw * .88);
    const h = L.vw < 600 ? 58 : 68;
    const fs = L.vw < 600 ? 16 : 19;
    const y = L.vh * (L.vh < 600 ? .56 : .5);
    return { x: (L.vw / 2 - w / 2 - L.ox) / L.s, y: (y - h / 2 - L.oy) / L.s, w: w / L.s, h: h / L.s, fs: fs / L.s };
  }

  let heroActive;
  function sceneHero(u) {
    const m = E.io(span(u, 0.25, 1.0));
    const H = heroRect();
    const A = G.addr;
    setS(omni, 'left', f2(lerp(H.x, A.x, m)) + 'px');
    setS(omni, 'top', f2(lerp(H.y, A.y, m)) + 'px');
    setS(omni, 'width', f2(lerp(H.w, A.w, m)) + 'px');
    setS(omni, 'height', f2(lerp(H.h, A.h, m)) + 'px');
    setS(omni, 'borderRadius', f2(lerp(H.h / 2, A.h / 2, m)) + 'px');
    setS(omni, 'fontSize', f2(lerp(H.fs, 14, m)) + 'px');
    const ringO = 1 - span(u, 0.06, 0.4);
    setO(omniRing, ringO);
    setS(omniRing, 'display', ringO > 0 ? '' : 'none'); // stop its spin animation once it's gone
    setO(omniHero, 1 - span(m, 0, 0.35));
    setO(omniAddr, span(m, 0.62, 1));
    // the shop's link bar leaves with the shop, as the link becomes a box
    setO(omni, 1 - span(u, 6.3, 6.46));
    const active = u < 0.12;
    if (active !== heroActive) {
      heroActive = active;
      omniHero.inert = !active;
      heroUi.inert = !active;
      omni.style.pointerEvents = active ? 'auto' : 'none';
      if (!active) heroInput.blur();
    }
    const h = 1 - span(u, 0.12, 0.36); // full strength through the first nudge of scrolling
    setO(heroUi, h);
    heroUi.style.visibility = h <= 0 ? 'hidden' : 'visible';
    setT(heroUi, `translateY(${f2(-span(u, 0, 0.4) * 36)}px)`);
    setO(heroBg, 1 - span(u, 0.1, 0.8));
    setV(heroMark, '--hl', f2(1 - span(u, 0.12, 0.3)));
  }

  function addrState(u) {
    if (u < 1.34) return { t: '', empty: true, caret: u > 1.28 };
    if (u < 1.74) return { t: SHOP.slice(0, Math.round(span(u, 1.34, 1.72) * SHOP.length)), caret: true };
    if (u < 5.46) return { t: SHOP };
    // the shirt is turning into its own link, so the bar lets go of the shop name
    return { t: '' };
  }
  let addrKey = '';
  function sceneAddr(u) {
    const a = addrState(u);
    const key = `${a.t}|${a.sel}|${a.empty}|${a.caret}`;
    if (key !== addrKey) {
      addrKey = key;
      addrText.textContent = a.t;
      addrText.classList.toggle('sel', !!a.sel);
      addrText.classList.toggle('empty', !!a.empty && !a.t);
      addrCaret.classList.toggle('on', !!a.caret);
    }
    const fv = u >= 1.96 && u < 5.46 ? 'shop' : '';
    const letGo = u < 5.46 ? span(u, 5.36, 5.46) : 0;
    setO(addrText, 1 - letGo);
    setO(fav, 1 - letGo);
    setT(addrText, `translateY(${f2(letGo * -5)}px)`);
    if (fav._f !== fv) {
      fav._f = fv;
      fav.className = 'fav ' + fv;
    }
  }

  // swing (degrees) of a garment hanging on the moving rack
  function swing(u, i) {
    let th = 0;
    if (u < 2.34) th = -9 * span(u, 1.84, 1.96); // trailing while the rack rolls in
    else {
      const tau = Math.max(0, u - 2.34 - i * 0.015);
      th = -9 * Math.exp(-5 * tau) * Math.cos(18 * tau); // settles after it stops
    }
    th += 12 * span(u, 3.45, 3.6); // trailing the other way as it rolls off
    return th;
  }
  function prodPose(c, i, u) {
    const R = rackIn(u) + rackOut(u);
    let hx = RACK.xs[i] + R;
    let hy = RACK.y;
    let th = swing(u, i);
    let s = 1;
    let o = span(u, 1.8, 1.86);
    if (i !== TARGET) {
      // make room when you reach for the overshirt
      hx += (i < TARGET ? -1 : 1) * 18 * span(u, 3.05, 3.2);
      if (u > 3.93) o = 0;
    } else {
      const hov = span(u, 3.05, 3.2);
      s = 1 + 0.04 * hov;
      if (u >= 3.33) {
        const h = hookTarget(u);
        hx = h.x;
        hy = h.y;
        // it trails behind the hand, then swings to rest on its hanger
        const vx = (hookTarget(u + 0.01).x - hookTarget(u - 0.01).x) / 0.02;
        th = clamp(-vx / 60, -16, 16);
        const tau = u - 3.9;
        if (tau > 0) th += 7 * Math.exp(-5 * tau) * Math.sin(16 * tau);
        s = lerp(1.04, G.sP, E.io(span(u, 3.42, 3.95)));
      }
      // the hanger goes with the shirt: it fades in the same moment the shirt dissolves into ink
      o *= 1 - span(u, 5.64, 5.74);
    }
    o *= 1 - span(u, 7.8, 7.92);
    return { hx, hy, s, th, o };
  }
  function renderProds(u) {
    cards.forEach((c, i) => {
      const p = prodPose(c, i, u);
      setO(c.el, p.o);
      setT(c.el, `translate(${f2(p.hx - c.gw / 2)}px, ${f2(p.hy - 6)}px) rotate(${f2(p.th)}deg) scale(${p.s.toFixed(4)})`);
      if (i === TARGET) setO(c.im, u >= 5.38 ? 0 : 1);
    });
    // rack rolls on turning wheels
    const R = rackIn(u) + rackOut(u);
    setT(rack, `translateX(${f2(R)}px)`);
    setO(rack, span(u, 1.8, 1.86) * (u < 3.93 ? 1 : 0));
    const deg = f2((R / 11) * (180 / Math.PI));
    wheelEls.forEach((w, k) => {
      const v = `rotate(${deg} ${WHEELS[k].x} ${WHEELS[k].y})`;
      if (w._r !== v) {
        w._r = v;
        w.setAttribute('transform', v);
      }
    });
  }

  function sceneShop(u) {
    if (!gate(shop, u, 1.78, 6.62)) return;
    const on = u > 1.78 && u < 6.62;
    setS(shop, 'visibility', on ? 'visible' : 'hidden');
    const out = span(u, 6.4, 6.6);
    const dim = 1 - 0.88 * span(u, 5.25, 5.45);
    setO(shop, (1 - out) * dim);
    setT(shop, `translateX(${f2(-out * 60)}px)`);
    const hd = E.out(span(u, 1.8, 2.0)) * (1 - span(u, 3.5, 3.72));
    setO(shopHead, hd);
    setT(shopHead, `translateY(${f2((1 - E.out(span(u, 1.8, 2.0))) * -10)}px)`);
    setT(shopRule, `scaleX(${E.io(span(u, 1.82, 2.12)).toFixed(4)})`);
    setO(shopTitle, E.out(span(u, 1.9, 2.12)) * (1 - span(u, 3.38, 3.52)));
    cards.forEach((c, i) => setO(c.tag, i === TARGET ? 1 - span(u, 3.3, 3.4) : 1));
    // the buy box opens around the shirt as it arrives
    const bk = E.out(span(u, 3.72, 4.02));
    const P = G.pdp;
    const B0 = { x: P.x - 30, y: P.y - 70, w: P.w + 60, h: P.h + 100 };
    const B = G.box;
    setO(buybox, span(u, 3.72, 3.78));
    setS(buybox, 'left', f2(lerp(B0.x, B.x, bk)) + 'px');
    setS(buybox, 'top', f2(lerp(B0.y, B.y, bk)) + 'px');
    setS(buybox, 'width', f2(lerp(B0.w, B.w, bk)) + 'px');
    setS(buybox, 'height', f2(lerp(B0.h, B.h, bk)) + 'px');
    pdpItems.forEach((e, j) => {
      const t = E.out(span(u, 3.86 + j * 0.035, 4.06 + j * 0.035));
      setO(e, t);
      if (e !== buy) setT(e, `translateX(${f2((1 - t) * 26)}px)`);
    });
    // buy: the button flips over to "Sold out", then a polite "no" shake
    const press = bump(u, 4.46, 0.03);
    const bt = E.out(span(u, 3.86 + 5 * 0.035, 4.06 + 5 * 0.035));
    const sk = span(u, 4.62, 4.8);
    const no = Math.sin(sk * Math.PI * 6) * 10 * (1 - sk) * (sk > 0 ? 1 : 0);
    setT(buy, `translateX(${f2((1 - bt) * 26 + no)}px) scale(${(1 - press * 0.04).toFixed(4)})`);
    setT(buyIn, `rotateX(${f2(180 * E.io(span(u, 4.48, 4.62)))}deg)`);
    const nt = E.out(span(u, 4.72, 4.84));
    setO(buyNote, nt);
    setT(buyNote, `translateY(${f2((1 - nt) * -6)}px)`);
    const tg = E.out(span(u, 4.64, 4.74));
    setO(soTag, tg);
    setT(soTag, `translateX(${f2((1 - tg) * -8)}px)`);
    sizes.forEach((s, i) => {
      const g = E.out(span(u, 4.66 + i * 0.05, 4.78 + i * 0.05));
      setS(s.firstElementChild, 'clipPath', `inset(0 ${f2((1 - g) * 100)}% 0 0)`);
      setS(s, 'color', g > 0.5 ? 'var(--ink4)' : '');
    });
  }

  /* -------------------------------------------------------------- the link lands in find.ai */
  const LB = { pad: 16, tx: 72, h: 76 }; // the link box: inner padding, where its text starts, height
  const BAR_Y = 610; // find.ai's bar, where it waits for the box
  const BAR_TOP = 84; // the bar docks above the galaxy
  function barDy(u) {
    const rise = (1 - E.out(span(u, TL.barIn[0], TL.barIn[1]))) * 160;
    return rise + (BAR_TOP - BAR_Y) * E.io(span(u, TL.pan[0], TL.pan[1]));
  }
  const rect = (el, x, y, w, h) => {
    setS(el, 'left', f2(x) + 'px');
    setS(el, 'top', f2(y) + 'px');
    setS(el, 'width', f2(w) + 'px');
    setS(el, 'height', f2(h) + 'px');
  };
  const lerpR = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });

  function sceneLink(u) {
    drawFx(u);
    // the link the ink wrote shrinks into the box forming around it, landing exactly on the box's own text
    setO(bigUrl, span(u, 6.2, 6.28) * (1 - span(u, TL.box[1] - 0.06, TL.box[1])));
    const k = E.io(span(u, TL.box[0], TL.box[1] - 0.02));
    const sc = G.lbUrlW / G.urlW;
    const tx = G.lb.x + LB.tx + G.lbUrlW / 2 - 720;
    const ty = G.lb.y + LB.h / 2 - 453;
    setT(bigUrl, `translate(${f2(lerp(0, tx, k))}px, ${f2(lerp(0, ty, k))}px) scale(${lerp(1, sc, k).toFixed(4)})`);
  }

  function sceneBox(u) {
    if (!gate(linkBox, u, TL.box[0], TL.adopt[1])) return;
    const on = u > TL.box[0] && u < TL.adopt[1];
    setS(linkBox, 'visibility', on ? 'visible' : 'hidden');
    if (!on) return;
    const B = G.lb;
    let R;
    let r = 22;
    let o = 1;
    let core = 0;
    let z = 12;
    if (u < TL.fall[0]) {
      // it forms around the big link and tightens into a box
      const k = E.io(span(u, TL.box[0], TL.box[1]));
      const R0 = { x: 720 - G.urlW / 2 - 30, y: 453 - 36, w: G.urlW + 60, h: 72 };
      R = lerpR(R0, B, k);
      r = lerp(36, 22, k);
      o = span(u, TL.box[0], TL.box[0] + 0.08);
    } else if (u < TL.adopt[0] + 0.03) {
      // it falls into find.ai's bar: thumbnail and link land exactly on the bar's own
      const t = span(u, TL.fall[0], TL.fall[1]);
      const land = { x: G.fbThumb.x - LB.pad, y: G.fbThumb.y + barDy(u) - LB.pad };
      R = { x: lerp(B.x, land.x, E.io(t)), y: lerp(B.y, land.y, t * t), w: B.w, h: B.h };
      const sq = bump(u, TL.fall[1] + 0.025, 0.05); // a little squash as it lands
      R = { x: R.x - (sq * 0.04 * R.w) / 2, y: R.y + sq * 4, w: R.w * (1 + sq * 0.04), h: R.h * (1 - sq * 0.1) };
    } else {
      // Once the thumbnail is in the bar, absorb the frame around it.
      const t = span(u, TL.adopt[0] + .03, TL.adopt[1]);
      const cx = G.fbThumb.x - LB.pad + B.w / 2;
      const cy = G.fbThumb.y + barDy(u) - LB.pad + B.h / 2;
      R = {x:cx-B.w/2, y:cy-B.h/2, w:B.w, h:B.h};
      z = 8;
      o = 1 - t;
    }
    rect(linkBox, R.x, R.y, R.w, R.h);
    const tf = span(u, ...TL.fall);
    const rx = Math.sin(tf * Math.PI) * 24;
    const rz = Math.sin(tf * Math.PI) * -4;
    setT(linkBox, rx || rz ? `perspective(900px) rotateX(${f2(rx)}deg) rotateZ(${f2(rz)}deg)` : 'none');
    setV(linkBox, '--r', f2(r) + 'px');
    setO(linkBox, o);
    setS(linkBox, 'zIndex', String(z));
    setO(lbCore, core);
    // inside: the thumbnail pops in, the link takes over from the big one; both hand over to the bar
    const inside = u < TL.adopt[0] + 0.03 ? 1 : 0;
    const th = span(u, TL.box[1] - 0.14, TL.box[1] - 0.04);
    setO(lbThumb, span(th, 0, 0.4) * inside);
    setT(lbThumb, `scale(${Math.max(0.0001, E.back(th)).toFixed(3)})`);
    setO(lbUrl, span(u, TL.box[1] - 0.06, TL.box[1]) * inside);
  }

  function sceneBar(u) {
    const vis = span(u, TL.barIn[0], TL.barIn[0] + 0.12);
    setS(fbar, 'visibility', vis > 0 ? 'visible' : 'hidden');
    setS(fbStatus, 'visibility', vis > 0 ? 'visible' : 'hidden');
    if (vis <= 0) return;
    setO(fbar, vis);
    const tip = Math.sin(span(u, TL.pan[0], TL.pan[1]) * Math.PI) * 16;
    setT(fbar, `translateY(${f2(barDy(u))}px)` + (tip > 0.01 ? ` perspective(1200px) rotateX(${f2(tip)}deg)` : ''));
    // the placeholder steps aside as the box comes down; the link and thumbnail land in its place
    setO(fbPh, 1 - span(u, TL.fall[1] - 0.06, TL.fall[1] - 0.01));
    const got = span(u, TL.adopt[0], TL.adopt[0] + 0.03);
    setO(fbThumb, got);
    setO(fbUrl, got);
    // light runs across the glass as it takes the link
    const gl = span(u, TL.glint[0], TL.glint[1]);
    setO(fbGlint, gl > 0 && gl < 1 ? 1 : 0);
    if (gl > 0 && gl < 1) setT(fbGlint.firstElementChild, `translateX(${f2(lerp(-200, 900, E.io(gl)))}px) skewX(-18deg)`);
    setT(fbGo, `scale(${(1 - bump(u, TL.adopt[1] + 0.06, 0.04) * 0.08).toFixed(3)})`);
    // what it's doing, in one line under the bar
    let txt = '';
    if (u >= TL.burstAt) {
      if (u < TL.scan[0]) {
        const n = E.out(span(u, TL.burstAt, TL.settle));
        txt = Math.round(n * FA.galaxy.count).toLocaleString('en-US') + ' listings across ' + Math.round(n * 312) + ' stores';
      } else if (u < TL.scan[1]) {
        const n = [0, 1, 2].filter(i => u >= matchU(i)).length;
        txt = 'Scanning ' + Math.round(scanAt(u)*100) + '%' + (n ? ' · ' + n + ' close match' + (n>1?'es':'') : '');
      } else txt = '3 close matches, in stock';
    }
    setTxt(fbStatus, txt);
    setO(fbStatus, span(u, TL.burstAt, TL.burstAt + .16));
  }

  // The dot detaches from the underside of the docked bar, accelerating
  // to the galaxy origin. Its tail stretches slightly before the release.
  let galaxyKey = '';
  function sceneGalaxy(u) {
    const drop = span(u, ...TL.drop);
    const on = drop > 0 && u < TL.burstAt + .065;
    seedDot.hidden = !on;
    if (on) {
      const y = lerp(BAR_TOP + 76, FA.galaxy.center.y, drop*drop);
      const stretch = Math.sin(Math.PI * drop) * .27;
      const size = (1 - span(u, TL.burstAt, TL.burstAt + .065));
      setT(seedDot, 'translateY(' + f2(y) + 'px) scale(' + f2(size*(1-stretch*.55)) + ',' + f2(size*(1+stretch)) + ')');
      setV(seedDot, '--tail', f2(drop*drop*47) + 'px');
    }
    const key = u <= TL.burstAt || u >= TL.expand[1] ? '' : u.toFixed(5);
    if (key === galaxyKey) return;
    galaxyKey = key;
    octx.clearRect(0, 0, 1440, 900);
    if (!key) return;
    FA.galaxy.draw(octx, {
      burst: span(u, TL.burstAt, TL.settle),
      scan: scanAt(u),
      drift: span(u, TL.burstAt, TL.collect[0]),
      collect: span(u, ...TL.collect),
      slots: SLOT_X,
      imageY: SLOT_Y - BOX.h/2 + 22 + 115,
      ranks: PROD,
      px: L.s * L.dpr
    });
  }

  const slotRect = (s) => ({ x: SLOT_X[s] - BOX.w / 2, y: SLOT_Y - BOX.h / 2, w: BOX.w, h: BOX.h });
  const cardRect = (k) => ({ x: CARD.x0 + k * CARD.dx, y: CARD.y, w: CARD.w, h: CARD.h });
  function sceneMatches(u) {
    if (!gate(matchesEl, u, TL.expand[0], TOTAL + 1)) return;
    const on = u > TL.expand[0];
    setS(matchesEl, 'visibility', on ? 'visible' : 'hidden');
    if (!on) return;
    const spotIn = E.io(span(u, TL.spotIn[0], TL.spotIn[1]));
    const spotOut = E.io(span(u, TL.spotOut[0], TL.spotOut[1]));
    const toCard = E.io(span(u, TL.results[0], TL.results[1]));
    for (const m of mboxes) {
      const { i, k } = m;
      // The particle drawing is already in register. Build the frame around it.
      const open = span(u, TL.expand[0] + i*.025, TL.expand[1] - (2-i)*.025);
      const ex = E.smooth(open);
      const mv = E.io(span(u, TL.rank[0] + 0.15, TL.rank[1] - 0.05));
      let R = slotRect(i);
      // 3) ranked: each slides to its place; the one going furthest dips behind the others
      const far = Math.abs(k - i) > 1;
      if (mv > 0) {
        const A = slotRect(i);
        const Bk = slotRect(k);
        R = { x: lerp(A.x, Bk.x, mv), y: A.y + Math.sin(mv * Math.PI) * (far ? 40 : -30), w: BOX.w, h: BOX.h };
      }
      setS(m.el, 'zIndex', far && mv > 0 && mv < 1 ? '1' : k === 0 ? '3' : '2');
      // 4) the closest opens into the side-by-side and comes back as the first result; the others wait
      // The product card takes over the scan at the same image coordinates.
      setS(m.el, 'clipPath', ex === 1 ? 'none' : `inset(${f2(50*(1-ex))}% 0 round 28px)`);
      let o = open > 0 ? 1 : 0;
      let cardness = toCard;
      if (k === 0) {
        if (spotIn > 0) R = lerpR(R, PANEL, spotIn);
        if (spotOut > 0) R = lerpR(PANEL, cardRect(0), spotOut);
        cardness = spotOut;
      } else {
        o *= 1 - span(u, TL.spotIn[0] - 0.02, TL.spotIn[0] + 0.12) * (1 - span(u, TL.results[0], TL.results[0] + 0.14));
        if (toCard > 0) R = lerpR(slotRect(k), cardRect(k), toCard);
      }
      rect(m.el, R.x, R.y, R.w, R.h);
      setO(m.el, o);
      // Preserve the original tilt as the three cards exchange places.
      const swing = Math.sin(mv * Math.PI) * (k > i ? -1 : 1) * (far ? 22 : 16);
      const sIn = k === 0 ? Math.sin(spotIn * Math.PI) * -14 + Math.sin(spotOut * Math.PI) * 12 : Math.sin(toCard * Math.PI) * (k === 1 ? 0 : k === 2 ? -10 : 10);
      const ry = swing + sIn;
      setS(m.el, 'transformOrigin', '50% 88%');
      setT(m.el, Math.abs(ry) > .01 ? `perspective(1100px) rotateY(${f2(ry)}deg)` : 'none');
      setO(m.core, 0);
      const inSpot = k === 0 ? span(spotIn, 0, 0.35) * (1 - span(spotOut, 0.8, 1)) : 0;
      const showImg = 1 - inSpot;
      setO(m.img, showImg);
      setS(m.img, 'height', f2(lerp(230, 190, cardness)) + 'px');
      setO(m.cap, span(ex, 0.7, 1) * (1 - span(cardness, 0, 0.3)) * (1 - inSpot));
      setO(m.body, span(cardness, 0.7, 1));
      const rk = E.back(span(u, TL.rank[0] + i * 0.05, TL.rank[0] + i * 0.05 + 0.1));
      setO(m.rank, span(rk, 0, 0.3) * (1 - inSpot) * (1 - span(cardness, 0, 0.4)));
      setT(m.rank, `scale(${Math.max(0.0001, rk).toFixed(3)})`);
      if (m.tag) {
        const tg = span(u, TL.diffs[0] + 0.15, TL.diffs[0] + 0.25);
        setO(m.tag, tg);
        setT(m.tag, `rotate(-4deg) scale(${Math.max(0.0001, lerp(2, 1, E.out(tg))).toFixed(3)})`);
      }
      m.diffs.forEach((li, j) => {
        const q = E.out(span(u, TL.diffs[0] + k * 0.08 + j * 0.05, TL.diffs[0] + 0.12 + k * 0.08 + j * 0.05));
        setO(li, q);
        setT(li, `translateX(${f2((1 - q) * 10)}px)`);
      });
      if (k === 0) {
        const so = span(spotIn, 0.85, 1) * (1 - span(u, TL.spotOut[0] - 0.06, TL.spotOut[0] + 0.02));
        setO(spotScene, so);
        setS(spotScene, 'visibility', so > 0 ? 'visible' : 'hidden');
        if (so > 0) spotUpdate(span(u, TL.spot[0], TL.spot[1]), 0, false, span(u, TL.spotIn[1] - 0.12, TL.spotIn[1] + 0.25));
      }
    }
  }

  let lastKey = -1;
  function sceneCursor(u) {
    const vis = span(u, 0.96, 1.1) * (1 - span(u, 5.3, 5.45));
    setO(cursor, vis);
    if (vis <= 0) {
      setO(ring, 0);
      setO(keycap, 0);
      setO(prompt, 0);
      return;
    }
    const c = cursorAt(u);
    let press = 0;
    for (const t of CLICKS) press = Math.max(press, bump(u, t, 0.025));
    setT(cursor, `translate(${f2(c.x - 3)}px, ${f2(c.y - 2.5)}px) scale(${(1 - press * 0.16).toFixed(3)})`);
    const g = grabbing(u);
    if (cursor._g !== g) {
      cursor._g = g;
      cArrow.style.opacity = g ? 0 : 1;
      cGrab.style.opacity = g ? 1 : 0;
    }
    let ck = -1;
    for (const t of CLICKS) if (u >= t && u < t + 0.14) ck = t;
    if (ck >= 0) {
      const k = (u - ck) / 0.14;
      const p = cursorAt(ck);
      setO(ring, (1 - k) * 0.9);
      setT(ring, `translate(${f2(p.x)}px, ${f2(p.y)}px) scale(${(0.3 + E.out(k) * 1.1).toFixed(3)})`);
    } else setO(ring, 0);
    // "scroll to ..." prompts: scrolling is the click
    let pr = null;
    for (const P of PROMPTS) if (u >= P.a && u < P.b) pr = P;
    if (pr) {
      setTxt(promptText, pr.t);
      const a = span(u, pr.a, pr.a + 0.05);
      const below = c.y < 170;
      setO(prompt, a * (1 - span(u, pr.b - 0.015, pr.b)));
      setT(prompt, `translate(${f2(c.x + 18)}px, ${f2(below ? c.y + 34 : c.y - 46)}px) scale(${(0.7 + 0.3 * E.back(a)).toFixed(3)})`);
    } else setO(prompt, 0);
    let kc = null;
    KEYS.forEach((K, i) => {
      if (u >= K.a && u <= K.b) kc = { K, i };
    });
    if (kc) {
      if (lastKey !== kc.i) {
        lastKey = kc.i;
        keycap.innerHTML = kc.K.k.map((k) => `<b>${k}</b>`).join('');
      }
      const a = span(u, kc.K.a, kc.K.a + 0.06);
      setO(keycap, a * (1 - span(u, kc.K.b - 0.06, kc.K.b)));
      setT(keycap, `translate(${f2(c.x + 24)}px, ${f2(c.y + 28)}px) scale(${(0.5 + 0.5 * E.back(a)).toFixed(3)})`);
    } else setO(keycap, 0);
  }

  function sceneCaptions(u) {
    for (const c of caps) {
      const o = span(u, c.a, c.a + 0.12) * (1 - span(u, c.b - 0.12, c.b));
      setO(c.el, o);
      if (o <= 0 && c.el._hidden) continue;
      c.el._hidden = o <= 0;
      setS(c.el, 'visibility', o > 0 ? 'visible' : 'hidden');
      setT(c.el, `translateY(${f2((1 - E.out(span(u, c.a, c.a + 0.2))) * 14 - span(u, c.b - 0.12, c.b) * 8)}px)`);
      if (c.mark) setV(c.mark, '--hl', f2(E.io(span(u, c.a + 0.1, c.a + 0.32))));
    }
  }

  /* -------------------------------------------------------------- render + scroll engine */
  let U = 0;
  function render(u) {
    U = u;
    sceneIsland(u);
    sceneHero(u);
    sceneAddr(u);
    sceneShop(u);
    renderProds(u);
    sceneLink(u);
    sceneBox(u);
    sceneBar(u);
    sceneGalaxy(u);
    sceneMatches(u);
    const phone = L.vw < 660 && L.portrait;
    const detail = phone ? E.smooth(span(u,13.83,14.17)) : 0;
    if (phoneResults.hidden !== (detail === 0)) phoneResults.hidden = detail === 0;
    if (detail) {
      setO(phoneResults, detail);
      setT(phoneResults, 'translateY(' + f2((1-detail)*35) + 'px)');
    }
    setO(matchesEl, 1-detail);
    setO(galaxyCv, 1-detail);
    if (phone && u > 13.8) {
      setO(fbar, 1-detail);
      setO(fbStatus, 1-detail);
    }
    drawConfetti(u);
    sceneCursor(u);
    sceneCaptions(u);
    captionsEl.classList.toggle('phone-caption',detail>0);
  }

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = 0;
  let cur = 0;
  let raf = 0;
  let last = 0;
  const STIFF = 7.5;
  const storyTop = () => story.getBoundingClientRect().top + window.scrollY;
  const toU = () => warp((window.scrollY - storyTop()) / SU());
  function tick(now) {
    // rAF timestamps can predate the scroll event that started the loop; never step backwards
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = Math.max(last, now);
    cur = clamp(cur + (target - cur) * (1 - Math.exp(-STIFF * dt)), 0, TOTAL);
    if (Math.abs(target - cur) < 0.0005) cur = target;
    render(cur);
    raf = cur === target ? 0 : requestAnimationFrame(tick);
  }
  function kick() {
    const previous = target;
    target = toU();
    // Play through the scan after a forward scroll settles on the search scene.
    if (!reduce && !playing && !paused && target > previous && previous < 7.25 && target >= 7.25 && target < 8.04) {
      pending = true;
    }
    if (pending) {
      clearTimeout(startTimer);
      if (target < previous || target >= 8.04) pending = false;
      else startTimer = setTimeout(() => startSearch(target), 220);
    }
    if (reduce) {
      cur = target;
      render(cur);
      return;
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }
  window.__seek = function (u) {
    stopSearch();
    const y = storyTop() + unwarp(u) * SU();
    window.scrollTo({ top: y, behavior: 'instant' });
    target = toU();
    cur = target;
    cancelAnimationFrame(raf);
    raf = 0;
    render(cur);
    return +cur.toFixed(4);
  };
  window.__state = () => ({ u: +U.toFixed(4), target: +target.toFixed(4), total: TOTAL, screens: S_TOTAL, s: L.s });
  // Keep scroll as the single source of truth, including during the guided scan.
  // Manual input always wins, so a visitor can reverse or stop on any frame.
  const pauseScan = $('pauseScan');
  let playing = false, paused = false, pending = false;
  let startTimer, playFrame, clock, lastPlay;
  const cues = [
    [0,6.56], [.65,6.82], [1.22,7.06], [1.7,7.30], [2.55,7.69],
    [3.31,8.04], [5.36,8.96], [9.02,10.0], [9.56,10.04],
    [10.72,10.30], [11.45,10.44], [12.29,10.66], [12.65,10.76], [13.40,11], [14.80,11.58],
  ];
  function stopSearch() {
    playing = paused = pending = false;
    clearTimeout(startTimer);
    cancelAnimationFrame(playFrame);
    pauseScan.hidden = true;
  }
  function searchFrame(now) {
    if (!playing) return;
    clock += clamp((now - lastPlay) / 1000, 0, .1);
    lastPlay = now;
    const i = cues.findIndex(([time]) => time > clock);
    const [end, b] = cues[i < 0 ? cues.length-1 : i];
    const [start, a] = cues[i < 0 ? cues.length-2 : i-1];
    const u = lerp(a,b,span(clock,start,end));
    window.scrollTo({top:storyTop() + unwarp(u)*SU(),behavior:'instant'});
    if (i < 0) stopSearch();
    else playFrame = requestAnimationFrame(searchFrame);
  }
  function startSearch(u) {
    stopSearch();
    const i = cues.findIndex(([,at]) => at > u);
    if (i < 1) return;
    const [t0,a] = cues[i-1], [t1,b] = cues[i];
    clock = lerp(t0,t1,span(u,a,b));
    playing = true;
    lastPlay = performance.now();
    pauseScan.textContent = 'Pause scan';
    pauseScan.hidden = false;
    playFrame = requestAnimationFrame(searchFrame);
  }
  pauseScan.addEventListener('click', () => {
    if (playing) {
      playing = false;
      paused = true;
      cancelAnimationFrame(playFrame);
      pauseScan.textContent = 'Resume scan';
    } else startSearch(Math.max(6.56, target));
  });
  window.addEventListener('wheel', () => { if (playing || paused) stopSearch(); }, {passive:true});
  window.addEventListener('touchmove', () => { if (playing || paused) stopSearch(); }, {passive:true});
  window.addEventListener('keydown', e => {
    if (['Escape','ArrowDown','ArrowUp','PageUp','PageDown','End','Home'].includes(e.key)) stopSearch();
  });
  document.querySelectorAll('a[href="#try"],[data-top]').forEach(el => el.addEventListener('click',stopSearch));
  function goTo(u, smooth = true) {
    stopSearch();
    if (u === 6.56 && !reduce) {
      // Avoid racing a native smooth-scroll animation with the guided playback.
      window.__seek(6.56);
      startSearch(6.56);
      return;
    }
    if (u === 6.56 && reduce) { window.__seek(9.88); return; }

    window.scrollTo({ top: storyTop() + unwarp(u) * SU(), behavior: smooth && !reduce ? 'smooth' : 'instant' });
  }

  /* -------------------------------------------------------------- hero input + CTA */
  const portfolio = document.documentElement.hasAttribute('data-portfolio');
  const offline = portfolio || location.protocol === 'file:';
  const openSearch = $('openSearch');
  const heroGo = omni.querySelector('.omni-go');
  const tryForm = $('tryForm');
  const tryInput = $('tryInput');
  let draft;
  if (offline) {
    $('omniPh').textContent = 'Play the search demo';
    openSearch.textContent = 'Play demo';
    openSearch.removeAttribute('aria-haspopup');
    heroGo.setAttribute('aria-label', 'Play the search demo');
    heroInput.readOnly = true;
    tryInput.readOnly = true;
    $('heroPhoto').hidden = true;
    $('tryPhoto').hidden = true;
    $('heroSub').textContent = portfolio
      ? 'Follow a sold-out product through visual search and compare three alternatives.'
      : 'Offline demo with sample listings. Start the find.ai server to search for real products.';
    tryInput.placeholder = 'Offline demo';
    tryForm.querySelector('[type="submit"]').textContent = 'Play demo';
    document.querySelector('.try-inner p').textContent = $('heroSub').textContent;
  }
  function submitLink(input) {
    if (offline) {
      input?.blur();
      goTo(6.56);
      return;
    }
    stopSearch();
    window.openProductSearch({ link: input?.value.trim() });
    draft = null;
  }
  function uploadProductPhoto() {
    stopSearch();
    draft = null;
    window.openProductSearch({ upload: true });
  }
  if (portfolio) heroInput.addEventListener('click', () => submitLink());
  // The header Search button should use the link the shopper just entered.
  for (const input of [heroInput, tryInput]) {
    input.addEventListener('input', () => { draft = input; });
  }
  openSearch.addEventListener('click', () => submitLink(draft));
  heroInput.addEventListener('input', () => omni.classList.toggle('has-value', !!heroInput.value));
  heroGo.addEventListener('click', () => submitLink(heroInput));
  $('heroPhoto').addEventListener('click', uploadProductPhoto);
  $('tryPhoto').addEventListener('click', uploadProductPhoto);
  heroInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submitLink(heroInput);
    }
  });
  tryForm.addEventListener('submit', e => {
    e.preventDefault();
    submitLink(tryInput);
  });
  document.querySelectorAll('[data-jump]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      goTo(parseFloat(a.dataset.jump));
    })
  );
  document.querySelectorAll('[data-top]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
    })
  );

  /* -------------------------------------------------------------- boot */
  function boot() {
    layout();
    measure();
    initParticles();
    readPalette();
    initConfetti();
    const q = new URLSearchParams(location.search).get('u');
    if (q !== null) window.__seek(parseFloat(q));
    else {
      target = toU();
      cur = target;
      render(cur);
    }
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', () => {
      const keep = U;
      if (window.innerWidth !== lastW) {
        lastW = window.innerWidth;
        UH = window.innerHeight;
        layout();
        measure();
        window.__seek(keep);
      } else {
        layout();
        render(U);
      }
    });
  }
  const fontsReady =
    document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('600 34px "Geist"'), document.fonts.load('400 16px "Geist"')]).catch(() => {})
      : Promise.resolve();
  Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]).then(boot);
})();
