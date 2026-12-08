// lights.js: one string of Christmas lights wound round the homepage blocks, plugged in at the bottom.
//
// The string is one continuous line. It starts at a plug lying on the floor under LI@M, runs up into LI@M, and
// goes round the page block to block: LI@M → WEBPAGES → CONFESSION BOX → GLIMPO → LOCK → LAMP → UNROLL.
// Each block's own wrap flows straight into the link to the next, so there are no loose ends in mid-air.
//   Black blocks: wound like a parcel. The string crosses the front, bends over the bottom edge, goes back up
//   behind the block (hidden), bends over the top edge, and crosses the front again.
//   White blocks: the string braids through the word, in front of one letter and behind the next.
// Parts behind are drawn on a canvas UNDER the page, so the blocks and letters hide them.
// The lights are off until you drag the plug into the outlet.
// Only on the homepage, and only from 1 December to 10 January (add ?lights to the address to see them any other day).
(() => {
  const day = new Date(), mo = day.getMonth();
  if (!(mo === 11 || (mo === 0 && day.getDate() <= 10) || /[?&]lights\b/.test(location.search))) return;
  document.querySelector('main').style.cssText += ';position:relative;z-index:1';   // the page sits between the two light layers
  const PALETTES = {
    multi: ['#ff3b30', '#ffb300', '#2fd16a', '#2f8cff', '#ff5fc8'],
    warm:  ['#ffc46b', '#ffd28a', '#ffb84d'],
    classic: ['#ff3b30', '#2fd16a', '#ff3b30', '#ffb300', '#2fd16a']
  };
  window.WRAP = Object.assign({ wraps: 1.5, lean: 0.2, links: 'on', white: 'weave', colors: 'multi', motion: 'twinkle' }, window.WRAP || {});

  // The route round the page, and how the string enters and leaves each block.
  //   wind (black blocks): dir 1 = winds left to right, -1 = right to left. start/end: 'top', 'bottom' or 'side'.
  //   weave (white words): from/to = the side of the word the string comes in and goes out.
  const CHAIN = [
    { k: 'liam',       dir: -1, start: 'cord',   end: 'side', add: 1 },   // the cord from the plug runs straight up into LI@M's first strand
    { k: 'web',        from: 'right', to: 'left' },
    { k: 'confession', dir: 1,  start: 'side',   end: 'top' },
    { k: 'glimpo',     from: 'right', to: 'left' },
    { k: 'lock',       from: 'left',  to: 'right' },
    { k: 'lamp',       dir: 1,  start: 'side',   end: 'bottom' },
    { k: 'unroll',     from: 'top',   to: null }                   // the far end of the string tucks behind UNROLL
  ];

  const DPR = Math.min(3, window.devicePixelRatio || 1);
  function layer(z) {
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${z}`;
    document.body.appendChild(c);
    return c;
  }
  const back = layer(0), front = layer(3);
  const bx = back.getContext('2d'), fx = front.getContext('2d');
  // The page's own size, not the window's: on a phone the window size shrinks when you pinch-zoom (and changes as the
  // browser bar slides away), which left old frames on the canvas and moved things around.
  let VW = 0, VH = 0;
  function size() {
    VW = back.clientWidth || document.documentElement.clientWidth; VH = back.clientHeight || document.documentElement.clientHeight;
    for (const c of [back, front]) { const w = Math.round(VW * DPR), h = Math.round(VH * DPR); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
  }
  size();

  const byKey = k => document.querySelector('.block-' + k);
  const rnd = i => Math.abs(Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1;
  const dark = () => document.documentElement.classList.contains('dark');

  // ---- curves ----
  const quad = (a, c, b, n = 14) => Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });
  const cubic = (a, c1, c2, b, n = 40) => Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n, u = 1 - t;
    return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * b[i]);
  });
  const span = (a, b, sag) => quad(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag], b, 24);
  // the bend over an edge: pokes out past the edge by `out` and comes back `dx` further along
  const bend = (x, y, dx, out, dir) => quad([x, y], [x + dx / 2, y + dir * out * 1.6], [x + dx, y], 10);

  // ---- black blocks: wound like a parcel ----
  // Returns the runs and two anchors { pt, out } where the string leaves the block (out = direction away from it).
  function wind(q, b, W, s, how) {
    const runs = [], dir = how.dir || 1, w = q.width, h = q.height;
    const top = q.top, bot = q.bottom, edge = 10 * s, out = 4.5 * s, tuck = 5 * s;
    const lean = Math.min(W.lean * h, w * 0.5);
    const n = Math.max(1, Math.round((w / 150) * W.wraps) + (how.add || 0));
    const pitch = n > 1 ? (w - 2 * edge - lean) / (n - 1) : 0;
    const x0 = dir > 0 ? q.left + edge : q.right - edge;
    let x = x0, startA, endA;
    const front = pts => runs.push({ layer: 'front', pts, bulbs: true });
    const deco = pts => runs.push({ layer: 'front', pts, bulbs: false });
    const hidden = pts => runs.push({ layer: 'back', pts, bulbs: false });

    if (how.start === 'cord') {
      // the cord comes up to the bottom of the first strand. Walk each strand bottom to top, over the top edge,
      // down behind the block, under the bottom edge and up the next strand.
      const xs = [], fs = [];
      for (let k = 0; k < n; k++) { fs.push(x0 + dir * k * pitch); xs.push(fs[k] + dir * lean + (rnd(b * 13 + k) - 0.5) * 6); }
      for (let k = 0; k < n; k++) {
        front(span([xs[k], top], [fs[k], bot], 3 * s));
        deco(bend(xs[k], top, dir * tuck, out, -1));
        if (k > 0) deco(bend(fs[k] - dir * tuck, bot, dir * tuck, out, 1));
        if (k < n - 1) runs.push({ layer: 'back', pts: span([xs[k] + dir * tuck, top], [fs[k + 1] - dir * tuck, bot], -2 * s), bulbs: true });
      }
      const xe = xs[n - 1] + dir * tuck;
      if (how.end === 'side') {
        const sx = dir > 0 ? q.right : q.left, sy = top + h * 0.45;
        hidden(span([xe, top], [sx, sy], 0));
        endA = { pt: [sx, sy], out: [dir, 0] };
      }
      const dl = Math.hypot(fs[0] - xs[0], h);
      return { runs, start: { pt: [fs[0], bot], out: [(fs[0] - xs[0]) / dl, h / dl] }, end: endA };
    }
    // how the string gets onto the front for the first time
    if (how.start === 'bottom') {            // comes up under the bottom edge, behind the block, over the top
      const xb = x0 + dir * lean * 0.35;
      hidden(span([xb, bot], [x0 - dir * tuck, top], 0));
      deco(bend(x0 - dir * tuck, top, dir * tuck, out, -1));
      startA = { pt: [xb, bot], out: [0, 1] };
    } else if (how.start === 'side') {       // comes in at the side, behind the block, over the top
      const sx = dir > 0 ? q.left : q.right, sy = top + h * 0.55;
      hidden(span([sx, sy], [x0 - dir * tuck, top], 0));
      deco(bend(x0 - dir * tuck, top, dir * tuck, out, -1));
      startA = { pt: [sx, sy], out: [-dir, 0] };
    } else {                                 // a free start: just comes over the top edge from behind
      deco(bend(x0 - dir * tuck, top, dir * tuck, out, -1));
      startA = null;
    }
    for (let k = 0; k < n; k++) {
      const fEnd = x + dir * lean + (rnd(b * 13 + k) - 0.5) * 6;
      front(span([x, top], [fEnd, bot], 3 * s));
      if (k === n - 1 && how.end === 'bottom') { const dl = Math.hypot(fEnd - x, h); endA = { pt: [fEnd, bot], out: [(fEnd - x) / dl, h / dl] }; break; }
      deco(bend(fEnd, bot, dir * tuck, out, 1));
      const ub = fEnd + dir * tuck;           // now just under the bottom edge, behind the block
      if (k < n - 1) {
        const next = x + dir * pitch;
        runs.push({ layer: 'back', pts: span([ub, bot], [next - dir * tuck, top], -2 * s), bulbs: true });
        deco(bend(next - dir * tuck, top, dir * tuck, out, -1));
        x = next;
      } else if (how.end === 'top') {        // goes back up behind and comes out over the top edge
        const xt = ub - dir * lean * 0.35;
        hidden(span([ub, bot], [xt, top], 0));
        endA = { pt: [xt, top], out: [0, -1] };
      } else if (how.end === 'side') {       // goes behind to the far side and comes out there
        const sx = dir > 0 ? q.right : q.left, sy = top + h * 0.45;
        hidden(span([ub, bot], [sx, sy], 0));
        endA = { pt: [sx, sy], out: [dir, 0] };
      }
    }
    return { runs, start: startA, end: endA };
  }

  // ---- white words: the string braids through the letters ----
  // Letter positions. When you hover a word the site flips its letters to 1s and 0s, which changes their widths;
  // the lights keep using where the real letters were, so the string doesn't jump around.
  const seen = new Map();
  let seenW = 0;
  function letters(el) {
    const t = el.querySelector('.proj-title'), spans = t.querySelectorAll('span[data-char]');
    if (spans.length) {
      const real = [...spans].every(sp => sp.textContent === sp.dataset.char);
      if (!real && seen.has(el)) return seen.get(el);
      const L = [...spans].map(sp => sp.getBoundingClientRect()).filter(q => q.width && q.height);
      if (real) seen.set(el, L);
      return L;
    }
    const node = [...t.childNodes].find(n => n.nodeType === 3), out = [], r = document.createRange();
    if (!node) return out;
    for (let k = 0; k < node.length; k++) {
      if (!node.data[k].trim()) continue;
      r.setStart(node, k); r.setEnd(node, k + 1);
      const q = r.getBoundingClientRect();
      if (q.width && q.height) out.push(q);
    }
    return out;
  }
  function catmull(pts, s) {
    const curve = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
      for (let j = 0; j < 16; j++) {
        const t = j / 16, t2 = t * t, t3 = t2 * t;
        curve.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3) + (c ? Math.sin(t * Math.PI) * 1.5 * s : 0)));
      }
    }
    curve.push(pts[pts.length - 1]);
    return curve;
  }
  function weave(el, b, W, s, how) {
    let L = letters(el);
    if (L.length < 2) return null;
    const across = Math.abs(L[L.length - 1].left - L[0].left) >= Math.abs(L[L.length - 1].top - L[0].top);
    const along = q => across ? q[0] : q[1];
    const cen = q => [q.left + q.width / 2, q.top + q.height / 2];
    L = L.slice().sort((p, q) => along(cen(p)) - along(cen(q)));            // left to right, or top to bottom
    const box = { left: Math.min(...L.map(q => q.left)), right: Math.max(...L.map(q => q.right)), top: Math.min(...L.map(q => q.top)), bottom: Math.max(...L.map(q => q.bottom)) };
    // a letter's box is taller than its ink: trim about 17% off each side
    if (across) { const t = (box.bottom - box.top) * 0.17; box.top += t; box.bottom -= t; }
    else { const t = (box.right - box.left) * 0.17; box.left += t; box.right -= t; }
    box.width = box.right - box.left; box.height = box.bottom - box.top;

    // which end the string comes in at (low = left/top) and how many passes it makes along the word.
    // It goes back and forth, so to leave on the same side it came in it needs an even number of passes.
    const lowStart = how.from ? (how.from === 'left' || how.from === 'top') : true;
    const want = (across ? box.height : box.width) / 200 * W.wraps;
    let n = Math.max(1, Math.round(want));
    if (how.to) {
      const same = (how.to === 'left' || how.to === 'top') === lowStart;
      if (same !== (n % 2 === 0)) n = Math.max(same ? 2 : 1, n + (want > n ? 1 : -1));
      if (same && n < 2) n = 2;
    }
    n = Math.min(3, n);
    if (how.n) n = how.n;
    const amp = how.amp || 0.16;
    const cuts = L.slice(0, -1).map((q, k) => (along(cen(q)) + along(cen(L[k + 1]))) / 2);
    const runs = [], ends = [];
    const inset = q => across ? q.width * 0.05 : q.height * 0.05;
    let prevEnd = null;
    for (let st = 0; st < n; st++) {
      const f = n === 1 ? 0.47 : 0.25 + 0.45 * st / (n - 1);
      const order = (st % 2 === 0) === lowStart ? L : L.slice().reverse();
      const mid = order.map((q, k) => {
        const wave = ((k + st) % 2 ? 1 : -1) * amp;
        return across ? [cen(q)[0], box.top + box.height * (f + wave)] : [box.left + box.width * (f + wave), cen(q)[1]];
      });
      const fwd = order === L ? 1 : -1;     // +1 travelling toward the high end
      const a = order[0], z = order[order.length - 1];
      const pre = across ? [fwd > 0 ? a.left + inset(a) : a.right - inset(a), mid[0][1]] : [mid[0][0], fwd > 0 ? a.top + inset(a) : a.bottom - inset(a)];
      const post = across ? [fwd > 0 ? z.right - inset(z) : z.left + inset(z), mid.at(-1)[1]] : [mid.at(-1)[0], fwd > 0 ? z.bottom - inset(z) : z.top + inset(z)];
      // turning round at the end of the word: loop outside the last letter into the next pass
      if (prevEnd) {
        const o = across ? [-fwd, 0] : [0, -fwd], r = 18 * s;
        runs.push({ near: true, layer: 'front', bulbs: true, pts: cubic(prevEnd, [prevEnd[0] + o[0] * r, prevEnd[1] + o[1] * r + 4 * s], [pre[0] + o[0] * r, pre[1] + o[1] * r], pre, 24) });
      }
      const curve = catmull([pre, ...mid, post], s);
      // in front of every other letter (always in front of the first and last, so the ends show)
      const side = p => { const i = cuts.filter(c => along(p) > c).length; return (i === 0 || i === L.length - 1) ? 'front' : ((i + st) % 2 ? 'back' : 'front'); };
      let cur = { near: true, layer: side(curve[0]), pts: [curve[0]], bulbs: true };
      for (let k = 1; k < curve.length; k++) {
        const sd = side(curve[k]);
        cur.pts.push(curve[k]);
        if (sd !== cur.layer) { runs.push(cur); cur = { near: true, layer: sd, pts: [curve[k]], bulbs: true }; }
      }
      runs.push(cur);
      const dir2 = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
      if (st === 0) ends.push({ pt: pre, out: dir2(curve[2], curve[0]) });
      if (st === n - 1) ends.push({ pt: post, out: dir2(curve.at(-3), curve.at(-1)) });
      prevEnd = post;
    }
    return { runs, box, start: ends[0], end: ends[1], across };
  }
  // a free end on a word: out past the edge, round, and back in behind the letter
  function curl(a, s, across) {
    const p = a.pt, o = a.out, nrm = across ? [0, 1] : [1, 0], r = 4.5 * s, g = 9 * s;
    const bk = [p[0] + nrm[0] * g, p[1] + nrm[1] * g];
    return [
      { near: true, layer: 'front', bulbs: false, pts: quad(p, [p[0] + o[0] * r * 2.2 + nrm[0] * g / 2, p[1] + o[1] * r * 2.2 + nrm[1] * g / 2], bk, 12) },
      { near: true, layer: 'back', bulbs: false, pts: [bk, [bk[0] - o[0] * 14 * s, bk[1] - o[1] * 14 * s]] }
    ];
  }
  // the link from one block to the next: leaves each edge straight out, then droops between them
  function link(A, B, s, seed) {
    const d = Math.hypot(B.pt[0] - A.pt[0], B.pt[1] - A.pt[1]);
    const L = Math.max(24 * s, Math.min(60 * s, d * 0.38)), sag = Math.min(18 * s, d * 0.1);
    const base = cubic(A.pt, [A.pt[0] + A.out[0] * L, A.pt[1] + A.out[1] * L + sag], [B.pt[0] + B.out[0] * L, B.pt[1] + B.out[1] * L + sag], B.pt, 60);
    // hand-strung: the string wanders a little to either side as it goes, more in the middle than at the ends
    const waves = Math.max(2, Math.round(d / (60 * s))), amp = Math.min(7 * s, d * 0.04), ph = rnd(seed) * 6.28;
    const pts = base.map(([x, y], k) => {
      const t = k / (base.length - 1), [px, py] = base[Math.max(0, k - 1)], [nx, ny] = base[Math.min(base.length - 1, k + 1)];
      const l = Math.hypot(nx - px, ny - py) || 1, o = Math.sin(t * Math.PI * waves + ph) * amp * Math.sin(t * Math.PI) * (0.7 + 0.6 * rnd(seed + Math.floor(t * waves)));
      return [x - (ny - py) / l * o, y + (nx - px) / l * o];
    });
    return { layer: 'front', bulbs: true, lead: true, pts };
  }

  // ---- drawing ----
  function path(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); }
  function twist(pts, s) {
    const A = [], B = [];
    let d = 0;
    pts.forEach(([x, y], k) => {
      const [px, py] = pts[Math.max(0, k - 1)], [nx, ny] = pts[Math.min(pts.length - 1, k + 1)];
      const l = Math.hypot(nx - px, ny - py) || 1, ox = -(ny - py) / l, oy = (nx - px) / l;
      if (k) d += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]);
      const o = Math.sin(d / (3.2 * s)) * 0.9 * s;
      A.push([x + ox * o, y + oy * o]); B.push([x - ox * o, y - oy * o]);
    });
    return [A, B];
  }
  function strokeRun(ctx, pts, s, faint, shadow) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (faint) { path(ctx, pts); ctx.strokeStyle = dark() ? '#33423a' : '#8c9a8f'; ctx.lineWidth = 1.6 * s; ctx.stroke(); return; }
    if (shadow) {
      ctx.save(); ctx.translate(1.5 * s, 3 * s); ctx.filter = `blur(${1.6 * s}px)`;
      path(ctx, pts); ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2.6 * s; ctx.stroke();
      ctx.restore();
    }
    path(ctx, pts); ctx.strokeStyle = '#13201a'; ctx.lineWidth = 2.8 * s; ctx.stroke();
    const [A, B] = twist(pts, s);
    path(ctx, A); ctx.strokeStyle = dark() ? '#6f9377' : '#55795c'; ctx.lineWidth = 0.8 * s; ctx.stroke();
    path(ctx, B); ctx.strokeStyle = dark() ? '#3e5a45' : '#2e4834'; ctx.lineWidth = 0.8 * s; ctx.stroke();
  }
  function spaced(pts, gap, offset) {
    const out = [];
    let need = offset;
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], seg = Math.hypot(x1 - x0, y1 - y0);
      let d = 0;
      while (need <= seg - d) { d += need; const f = d / seg; out.push({ x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, a: Math.atan2(y1 - y0, x1 - x0) }); need = gap; }
      need -= seg - d;
    }
    return out;
  }
  function bulb(ctx, p, color, lit, side, s, faint) {
    let a = p.a + Math.PI / 2;
    if (Math.sin(a) < 0) a += Math.PI;
    a += side * 0.4;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a - Math.PI / 2);
    if (faint) s *= 0.8;
    if (lit > 0.05 && !faint) {
      const g = ctx.createRadialGradient(0, 7 * s, 0, 0, 7 * s, 15 * s);
      g.addColorStop(0, color); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = (dark() ? 0.55 : 0.38) * lit; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 7 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = '#1c2b20'; ctx.fillRect(-1.8 * s, -0.5 * s, 3.6 * s, 4 * s);
    // unlit glass is a dull tint of its color; lit glass is full color
    ctx.globalAlpha = (0.3 + 0.7 * lit) * (faint ? 0.45 : 1); ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 7.5 * s, 2.8 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = (faint ? 0.3 : 0.55) * (1 - lit); ctx.fillStyle = dark() ? '#000' : '#6b6b6b';
    ctx.beginPath(); ctx.ellipse(0, 7.5 * s, 2.8 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    if (lit > 0.4 && !faint) { ctx.globalAlpha = 0.7 * lit; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-0.9 * s, 6 * s, 0.8 * s, 1.6 * s, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function brightness(i, t) {
    const m = window.WRAP.motion;
    if (m === 'steady') return 1;
    if (m === 'chase') return ((i - Math.floor(t * 9)) % 4 + 4) % 4 === 0 ? 1 : 0.2;
    // flicker: every bulb is on; now and then one cuts out for a split second, or two quick ones
    const slot = Math.floor(t * 9 + rnd(i) * 9), r = rnd(i * 7.13 + slot * 1.37);
    if (r < 0.035) return 0.08;
    if (r < 0.05) return (Math.floor(t * 30) % 2) ? 1 : 0.1;
    return 1;
  }

  function isWhite(el) { const bg = getComputedStyle(el).backgroundColor; return bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent'; }
  function boxOf(el) { return (isWhite(el) ? el.querySelector('.proj-title') : el).getBoundingClientRect(); }

  // ---- the plug and the outlet ----
  // A wall outlet sits at the bottom under LI@M with the plug lying on the floor beside it. Drag the plug to the
  // outlet and let go: it turns to face the wall, pushes into the top socket with a click, and the lights come on.
  // Grab it again to pull it out.
  const plug = { x: null, y: null, held: false, state: 'loose', t0: 0, from: null, onAt: -1 };
  // it stays plugged in when you go to another page and come back
  const remember = on => { try { localStorage.setItem('lightsOn', on ? '1' : '0'); } catch (e) {} };
  try { if (localStorage.getItem('lightsOn') === '1') { plug.state = 'in'; plug.onAt = -1e9; } } catch (e) {}
  const handle = document.createElement('div');
  handle.setAttribute('role', 'button');
  handle.tabIndex = 0;
  handle.style.cssText = 'position:fixed;width:46px;height:36px;margin:-18px 0 0 -23px;z-index:6;cursor:grab;touch-action:none';
  document.body.appendChild(handle);
  let grabDX = 0, grabDY = 0, S = 1;
  function spot() {
    const liam = byKey('liam').getBoundingClientRect(), foot = document.querySelector('footer').getBoundingClientRect();
    // on a phone the outlet sits a little way under LI@M, by its left edge, not down at the footer
    const narrow = VW < 600;
    const oy = Math.min(narrow ? liam.bottom + 95 : foot.top + foot.height * 0.5, VH - 22 * S), ox = narrow ? liam.left : liam.left + liam.width * 0.55;   // never cut off by the bottom of the window
    const floor = oy + 18 * S;
    return { floor, outlet: [ox, oy], socket: [ox, oy], rest: [Math.min(liam.left + liam.width * 0.84, ox + 70 * S, VW - 24 * S), floor - 7 * S] };
  }
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3);
  handle.addEventListener('pointerdown', e => {
    handle.setPointerCapture(e.pointerId);
    if (plug.state !== 'loose') {               // pulling it out of the wall
      const sp = spot(); plug.x = sp.socket[0] + 40 * S; plug.y = sp.socket[1];
    }
    if (plug.state !== 'loose') remember(false);
    plug.state = 'loose'; plug.held = true; handle.style.cursor = 'grabbing';
    grabDX = plug.x - e.clientX; grabDY = plug.y - e.clientY;
  });
  // the plug (and its cord) always stays inside the window
  // the cord is only just long enough to reach the outlet: you can't pull the plug any further from LI@M than that
  let cordFrom = null;
  const keepIn = () => {
    if (cordFrom) {
      const o = spot().outlet, max = Math.hypot(o[0] - cordFrom[0], o[1] - cordFrom[1]) + 4 * S;   // measured to the prong tips
      const tx = plug.x - 28 * S, d = Math.hypot(tx - cordFrom[0], plug.y - cordFrom[1]);
      if (d > max) { const k = max / d; plug.x = cordFrom[0] + (tx - cordFrom[0]) * k + 28 * S; plug.y = cordFrom[1] + (plug.y - cordFrom[1]) * k; }
    }
    plug.x = Math.max(32 * S, Math.min(VW - 18 * S, plug.x)); plug.y = Math.max(14 * S, Math.min(spot().floor - 7 * S, plug.y));
  };
  handle.addEventListener('pointermove', e => { if (plug.held) { plug.x = e.clientX + grabDX; plug.y = e.clientY + grabDY; keepIn(); } });
  let lastOutlet = null;
  // any part of the plug (blades or body) is over the outlet plate
  function onSocket() {
    const o = spot().outlet, g = 4 * S;
    const px0 = plug.x - 28 * S, px1 = plug.x + 13 * S, py0 = plug.y - 8 * S, py1 = plug.y + 8 * S;
    return px0 < o[0] + 13 * S + g && px1 > o[0] - 13 * S - g && py0 < o[1] + 18 * S + g && py1 > o[1] - 18 * S - g;
  }
  const plugIn = () => { plug.state = 'going'; plug.t0 = performance.now(); plug.from = [plug.x, plug.y]; };
  const drop = () => {
    if (!plug.held) return;
    plug.held = false; handle.style.cursor = 'grab';
    if (onSocket()) plugIn();
  };
  handle.addEventListener('pointerup', drop);
  handle.addEventListener('pointercancel', drop);
  handle.addEventListener('keydown', e => {    // Enter or space plugs it in or out, for keyboards
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (plug.state === 'loose') plugIn(); else { const r = spot().rest; plug.state = 'loose'; plug.x = r[0]; plug.y = r[1]; remember(false); }
  });

  function power(now) {
    if (plug.state !== 'in') return 0;
    const t = now - plug.onAt;
    if (t > 420) return 1;
    return [1, 0, 0, 1, 1, 0, 1][Math.floor(t / 60)] ?? 1;   // it catches with a couple of quick blinks, then stays on
  }
  // a single wall outlet, front on: plate, one socket (two slots and a ground hole), and the screw below.
  function drawOutlet(ctx, o, s) {
    const ink = dark() ? '#e8e8e8' : '#111', paper = dark() ? '#141414' : '#fff', well = dark() ? '#1f1f1f' : '#f1f1f0';
    ctx.save(); ctx.translate(o[0], o[1]);
    ctx.fillStyle = paper; ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-13 * s, -18 * s, 26 * s, 36 * s, 3.5 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = well; ctx.strokeStyle = ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(-9 * s, -7.5 * s, 18 * s, 15 * s, [7 * s, 7 * s, 3 * s, 3 * s]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillRect(-5 * s, -4.5 * s, 1.7 * s, 5.5 * s);           // the wider neutral slot
    ctx.fillRect(3.6 * s, -4 * s, 1.5 * s, 4.5 * s);
    ctx.beginPath(); ctx.arc(0, 3.6 * s, 1.6 * s, Math.PI, 0); ctx.lineTo(1.6 * s, 5 * s); ctx.lineTo(-1.6 * s, 5 * s); ctx.fill();   // ground hole
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, 13 * s, 1.5 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1 * s, 13 * s); ctx.lineTo(1 * s, 13 * s); ctx.stroke();
    ctx.restore();
  }
  const plastic = (ctx, y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#3b5141'); g.addColorStop(0.35, '#1b2a20'); g.addColorStop(1, '#0b130e'); return g; };
  // the plug lying on its side, blades pointing left
  function drawPlugSide(ctx, p, s) {
    ctx.save(); ctx.translate(p[0], p[1]);
    // shadow on the floor
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(-4 * s, 8 * s, 18 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill();
    // two flat brass-silver blades, the far one a little higher and darker
    for (const [y, dim] of [[-4.6 * s, 0.75], [0.6 * s, 1]]) {
      const g = ctx.createLinearGradient(0, y, 0, y + 3 * s);
      g.addColorStop(0, `rgba(${240 * dim | 0},${240 * dim | 0},${236 * dim | 0},1)`); g.addColorStop(1, `rgba(${150 * dim | 0},${150 * dim | 0},${146 * dim | 0},1)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(-28 * s, y, 12 * s, 3 * s, [1.2 * s, 0, 0, 1.2 * s]); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(-24 * s, y + 1.5 * s, 0.9 * s, 0, Math.PI * 2); ctx.fill();
    }
    // the molded body: square face, tapering back to the cord
    ctx.fillStyle = plastic(ctx, -8 * s, 8 * s);
    ctx.beginPath();
    ctx.moveTo(-17 * s, -6.5 * s); ctx.quadraticCurveTo(-17 * s, -8 * s, -15 * s, -8 * s);
    ctx.lineTo(-2 * s, -8 * s); ctx.quadraticCurveTo(3 * s, -7.5 * s, 5 * s, -3.6 * s);
    ctx.lineTo(13 * s, -2.2 * s); ctx.lineTo(13 * s, 2.2 * s); ctx.lineTo(5 * s, 3.6 * s);
    ctx.quadraticCurveTo(3 * s, 7.5 * s, -2 * s, 8 * s); ctx.lineTo(-15 * s, 8 * s); ctx.quadraticCurveTo(-17 * s, 8 * s, -17 * s, 6.5 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(-15 * s, -7 * s, 15 * s, 1.2 * s);   // light along the top
    ctx.fillStyle = '#0b130e'; ctx.fillRect(-17 * s, -6 * s, 1.2 * s, 12 * s);                // the face edge
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 0.8 * s;                               // ribs on the strain relief
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo((6.5 + k * 2.2) * s, -3 * s); ctx.lineTo((6.5 + k * 2.2) * s, 3 * s); ctx.stroke(); }
    ctx.restore();
  }
  // the plug seen from behind, in the socket. z > 1 means it's still coming toward the wall.
  function drawPlugBack(ctx, c, s, z) {
    ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(z, z);
    const lift = (z - 1) * 30;                                                     // further from the wall, softer and further shadow
    ctx.save(); ctx.translate((1.5 + lift * 0.4) * s, (2.5 + lift * 0.7) * s); ctx.filter = `blur(${(1.2 + lift * 0.5) * s}px)`;
    ctx.fillStyle = `rgba(0,0,0,${0.35 - Math.min(0.2, lift * 0.05)})`; ctx.beginPath(); ctx.roundRect(-8.5 * s, -10 * s, 17 * s, 20 * s, 4 * s); ctx.fill();
    ctx.restore();
    ctx.fillStyle = plastic(ctx, -10 * s, 10 * s);
    ctx.beginPath(); ctx.roundRect(-8.5 * s, -10 * s, 17 * s, 20 * s, 4 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 0.8 * s;
    ctx.beginPath(); ctx.roundRect(-6.5 * s, -8 * s, 13 * s, 16 * s, 3 * s); ctx.stroke();       // the molded back
    ctx.fillStyle = plastic(ctx, 8 * s, 16 * s);                                                  // strain relief, cord going down
    ctx.beginPath(); ctx.moveTo(-3.6 * s, 8 * s); ctx.lineTo(3.6 * s, 8 * s); ctx.lineTo(2 * s, 16 * s); ctx.lineTo(-2 * s, 16 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-2.8 * s, (10 + k * 2) * s); ctx.lineTo(2.8 * s, (10 + k * 2) * s); ctx.stroke(); }
    ctx.restore();
  }

  function frame(now) {
    const t = now / 1000, W = window.WRAP, cols = PALETTES[W.colors] || PALETTES.multi;
    size();
    if (VW !== seenW) { seen.clear(); if (seenW && plug.state === 'loose' && !plug.held) plug.x = null; seenW = VW; }   // new width: re-measure, plug back to its spot
    const s = Math.max(0.7, Math.min(1.15, VW / 1000 + 0.3));
    for (const c of [bx, fx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(DPR, 0, 0, DPR, 0, 0); }   // wipe every pixel
    const linked = W.links === 'on';

    // each block's wrap, in chain order, joined end to start
    const runs = [];
    let prev = null, cordAnchor = null;
    CHAIN.forEach((c, b) => {
      const el = byKey(c.k);
      if (!el) return;
      const how = Object.assign({}, c);
      if (!linked) { if (b > 0) { how.start = null; how.from = how.from; } how.end = null; how.to = null; }
      let wd = null;
      if (isWhite(el) && W.white === 'weave') wd = weave(el, b, W, s, how);
      if (!wd) wd = wind(boxOf(el), b, W, s, { dir: how.dir || 1, start: how.start, end: how.end, add: how.add });
      runs.push(...wd.runs);
      if (b === 0) cordAnchor = wd.start;
      else if (linked && prev && wd.start) runs.push(link(prev, wd.start, s, b * 7 + 3));
      else if (wd.start && wd.across !== undefined) runs.push(...curl(wd.start, s, wd.across));
      if (linked && wd.end && b < CHAIN.length - 1) prev = wd.end;
      else if (wd.end && wd.across !== undefined) { runs.push(...curl(wd.end, s, wd.across)); prev = null; }
      else prev = null;
    });

    // the plug: where it is and which way it faces
    S = s;
    const sp = spot();
    if (plug.x === null) { plug.x = sp.rest[0]; plug.y = sp.rest[1]; }
    else if (lastOutlet && !plug.held) { plug.x += sp.outlet[0] - lastOutlet[0]; plug.y += sp.outlet[1] - lastOutlet[1]; }   // scrolls with the page, like the outlet
    lastOutlet = sp.outlet;
    let view = 'side', z = 1, tail;
    if (plug.state === 'going') {
      const e = now - plug.t0, ap = [sp.socket[0] + 28 * s, sp.socket[1] + 1 * s];
      if (e < 120) {                                          // lines up beside the socket
        const k = ease(e / 120); plug.x = plug.from[0] + (ap[0] - plug.from[0]) * k; plug.y = plug.from[1] + (ap[1] - plug.from[1]) * k;
      } else if (e < 400) { view = 'back'; z = 1.38 - 0.42 * ease((e - 120) / 280); }   // turns to face the wall and pushes in
      else if (e < 490) { view = 'back'; z = 0.96 + 0.04 * ease((e - 400) / 90); }    // click
      else { plug.state = 'in'; plug.onAt = now; remember(true); }
    }
    if (plug.state === 'in') { view = 'back'; z = 1; }
    if (plug.state === 'loose' && !plug.held) {
      if (plug.y < sp.floor - 7 * s) plug.y = Math.min(sp.floor - 7 * s, plug.y + 7);   // drops back to the floor
      else plug.y = sp.floor - 7 * s;                                                     // never sinks under it
      plug.x = Math.max(32 * s, Math.min(VW - 18 * s, plug.x));
    }
    if (view === 'back') {
      tail = [sp.socket[0], sp.socket[1] + 16 * s * z];
      Object.assign(handle.style, { left: sp.socket[0] + 'px', top: sp.socket[1] + 'px' });
    } else {
      tail = [plug.x + 13 * s, plug.y];
      Object.assign(handle.style, { left: (plug.x - 6 * s) + 'px', top: plug.y + 'px' });
    }
    handle.setAttribute('aria-label', plug.state === 'loose' ? 'Plug in the Christmas lights' : 'Unplug the Christmas lights');
    // the cord: straight down off LI@M's first strand, then over to the plug
    if (cordAnchor) {
      cordFrom = cordAnchor.pt;
      const a = cordAnchor.pt, d = Math.hypot(tail[0] - a[0], tail[1] - a[1]);
      const c2 = view === 'back' ? [tail[0], tail[1] + Math.min(30 * s, d * 0.4)] : [tail[0] + Math.min(40 * s, d * 0.5), tail[1] + 3 * s];
      const lie = Math.min(sp.floor, VH) - 2 * s;
      runs.push({ layer: 'front', bulbs: false, lead: true, pts: cubic(a, [a[0] + cordAnchor.out[0] * Math.min(60 * s, d * 0.55), a[1] + cordAnchor.out[1] * Math.min(60 * s, d * 0.55)], c2, tail, 60).map(([x, y]) => [x, y > lie - 6 * s ? lie - 6 * s * Math.exp((lie - 6 * s - y) / (6 * s)) : y]) });   // rests on the floor, rounding onto it
    }

    const m = 10 * s, R = VW - m;
    const inside = x => x < m ? m * Math.exp((x - m) / m) : x > R ? VW - m * Math.exp((R - x) / m) : x;
    for (const r of runs) r.pts = r.pts.map(([x, y]) => [inside(x), y]);
    drawOutlet(fx, sp.outlet, s);   // under the cord, so the cord hangs in front of the plate
    if (plug.state === 'loose') {          // a small note beside the outlet until the lights are plugged in
      fx.save(); fx.font = `italic ${Math.max(12, Math.round(13 * s))}px 'Times New Roman', serif`; fx.fillStyle = dark() ? '#e8e8e8' : '#111';
      fx.textAlign = 'right'; fx.textBaseline = 'middle'; fx.fillText('plug me in →', sp.outlet[0] - 19 * s, sp.outlet[1]);
      fx.restore();
    }
    for (const r of runs) strokeRun(r.layer === 'back' ? bx : fx, r.pts, s, r.layer === 'back' && !r.lead && !r.near, r.layer === 'front');
    const pw = power(now);
    let i = 0;
    for (const r of runs) {
      if (!r.bulbs) continue;
      const ctx = r.layer === 'back' ? bx : fx, faint = r.layer === 'back' && !r.lead && !r.near;
      spaced(r.pts, 26 * s, 13 * s).forEach((p, n) => { bulb(ctx, p, cols[i % cols.length], pw * brightness(i, t), n % 2 ? 1 : -1, s, faint); i++; });
    }
    if (view === 'back') drawPlugBack(fx, sp.socket, s, z); else drawPlugSide(fx, [plug.x, plug.y], s);
    requestAnimationFrame(frame);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) window.WRAP.motion = 'steady';
  requestAnimationFrame(frame);
})();
