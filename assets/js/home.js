(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Theme
  const theme = $('.theme');
  const name = () => theme.setAttribute('aria-label', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`);
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
    name();
    fields.forEach(f => f.paint());
  });
  name();

  // Mobile menu
  const menu = $('.menu');
  const setMenu = open => {
    root.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
    menu.textContent = open ? 'Close' : 'Menu';
  };
  menu.addEventListener('click', () => setMenu(!root.classList.contains('open')));
  $$('nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('open')) { setMenu(false); menu.focus(); } });
  matchMedia('(min-width: 900px)').addEventListener('change', () => setMenu(false));

  // Reveal on scroll, and current section in the nav
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach(el => seen.observe(el));
  const spy = new IntersectionObserver(es => es.forEach(e => {
    const link = $(`nav a[href="#${e.target.id}"]`);
    if (link) link.classList.toggle('on', e.isIntersecting);
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('section[id]').forEach(s => spy.observe(s));
  $$('.case').forEach((c, i) => c.style.setProperty('--i', i));

  // Headline word resolves from code characters
  const word = $('[data-scramble]');
  if (word && !still) {
    const text = word.textContent, chars = '01<>/{}[]=+*#';
    const start = performance.now() + 250;
    const tick = now => {
      const done = Math.max(0, Math.floor((now - start) / 75));
      word.textContent = [...text].map((c, i) => i < done ? c : chars[Math.floor(Math.random() * chars.length)]).join('');
      if (done < text.length) setTimeout(() => requestAnimationFrame(tick), 40);
    };
    requestAnimationFrame(tick);
    setTimeout(() => { word.textContent = text; }, 2200);
  }

  // Selection label on the portrait changes role, and the box resizes to match
  const tag = $('[data-roles]');
  if (tag && !still) {
    const roles = tag.dataset.roles.split(','), slot = $('i', tag), box = tag.parentElement;
    const fit = () => { tag.style.width = 'auto'; return tag.offsetWidth; };
    let r = 0;
    setInterval(() => {
      if (document.hidden || scrollY > innerHeight) return;
      const before = tag.offsetWidth;
      r = (r + 1) % roles.length; slot.textContent = roles[r];
      const after = fit();
      tag.style.width = `${before}px`; tag.offsetWidth; tag.style.width = `${after}px`;
      slot.classList.remove('swap'); slot.offsetWidth; slot.classList.add('swap');
      box.dispatchEvent(new Event('nudge'));
    }, 2800);
  }

  // Selection boxes: every corner moves on its own, so all four sides change length and angle separately.
  // The box also floats, and stretches towards the cursor.
  class Box {
    constructor(el, i) {
      this.el = el; this.i = i; this.t = 0; this.m = null; this.on = false;
      this.x = Array(8).fill(0); this.v = Array(8).fill(0); // x, y for top left, top right, bottom right, bottom left
      this.tag = $('b', el); this.dots = $$('s', el);
      el.insertAdjacentHTML('afterbegin', '<svg><polygon/></svg>'); this.line = $('polygon', el);
      el.classList.add('live');
      this.size(); new ResizeObserver(() => { this.size(); this.draw(); }).observe(el);
      new IntersectionObserver(([e]) => { this.on = e.isIntersecting; this.go(); }).observe(el.parentElement);
      document.addEventListener('visibilitychange', () => this.go());
      el.addEventListener('nudge', () => { this.v = this.v.map(v => v + (Math.random() - .5) * 2.4); });
      if (mouse) {
        addEventListener('pointermove', e => { this.m = { x: e.clientX, y: e.clientY }; }, { passive: true });
        root.addEventListener('pointerleave', () => { this.m = null; });
      }
    }
    size() { this.w = this.el.offsetWidth; this.h = this.el.offsetHeight; }
    go() {
      if (this.busy || !this.on || document.hidden) return;
      this.busy = true; let last = performance.now();
      const step = now => {
        if (!this.on || document.hidden) { this.busy = false; return; }
        const dt = Math.min(34, now - last) / 16.7; last = now;
        this.move(dt); this.draw(); requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    move(dt) {
      const { x, v, m, w, h } = this, big = innerWidth > 899;
      const reach = !big ? 6 : this.el.parentElement.matches('.portrait') ? 26 : 17;
      const t = this.t += dt * .0167, o = this.i * 2;
      const pace = [1.1, .83, .74, 1.27, 1.33, .69, .91, 1.18], out = [-1, -1, 1, -1, 1, 1, -1, 1];
      const goal = pace.map((a, n) => {
        const s = (Math.sin(t * a + n * 1.9 + o) + Math.sin(t * a * 1.7 + n * 3.1) * .55) / 1.55;
        const drift = n % 2 ? Math.cos(t * .63 + o) * (big ? 6 : 3) : Math.sin(t * .8 + o) * (big ? 6 : 2);
        return s * reach * (s * out[n] > 0 ? .4 : 1) + drift; // reaches further in than out, to stay clear of the text
      });
      if (m) {
        const r = this.el.getBoundingClientRect(), px = m.x - r.left, py = m.y - r.top, near = 90;
        if (px > -near && px < w + near && py > -near && py < h + near) {
          const u = Math.min(1, Math.max(0, px / w)), k = Math.min(1, Math.max(0, py / h));
          const lean = [(px / w - .5) * 30, (py / h - .5) * 26];
          goal.forEach((g, n) => { goal[n] += lean[n % 2]; });
          const pull = d => Math.abs(d) < near ? d * .75 * (1 - Math.abs(d) / near) : 0;
          const top = pull(py), right = pull(px - w), foot = pull(py - h), left = pull(px);
          goal[1] += top * (1 - u); goal[3] += top * u; goal[7] += foot * (1 - u); goal[5] += foot * u;
          goal[0] += left * (1 - k); goal[6] += left * k; goal[2] += right * (1 - k); goal[4] += right * k;
        }
      }
      goal[0] = Math.max(goal[0], -14); goal[6] = Math.max(goal[6], -14); // never reaches the headline
      goal.forEach((g, n) => { v[n] = (v[n] + (g - x[n]) * .035 * dt) * Math.pow(.84, dt); x[n] += v[n] * dt; });
    }
    draw() {
      const { x, w, h } = this, at = [[x[0], x[1]], [w + x[2], x[3]], [w + x[4], h + x[5]], [x[6], h + x[7]]];
      this.line.setAttribute('points', at.map(p => p.map(n => n.toFixed(2)).join()).join(' '));
      const mid = (a, b) => [(x[a] + x[b]) / 2, (x[a + 1] + x[b + 1]) / 2];
      [[x[0], x[1]], mid(0, 2), [x[2], x[3]], mid(0, 6), mid(2, 4), [x[6], x[7]], mid(6, 4), [x[4], x[5]]].forEach((p, n) => {
        this.dots[n].style.transform = `translate(${p[0].toFixed(2)}px,${p[1].toFixed(2)}px)`;
      });
      const tilt = Math.atan2(at[1][1] - at[0][1], at[1][0] - at[0][0]);
      this.tag.style.transform = `translate(${x[0].toFixed(2)}px,${x[1].toFixed(2)}px) rotate(${tilt.toFixed(4)}rad)`;
    }
  }
  if (!still) $$('.sel').forEach((el, i) => new Box(el, i));

  // Accordions open and close smoothly, and can be reversed halfway
  if (!still) $$('.fold details').forEach(d => {
    const head = $('summary', d), body = $('.body', d);
    let run;
    head.addEventListener('click', e => {
      e.preventDefault();
      const from = d.offsetHeight, open = !d.open || d.classList.contains('closing');
      run?.cancel();
      d.classList.toggle('closing', !open);
      if (open && !d.open) { d.classList.add('opening'); d.open = true; body.offsetHeight; }
      d.classList.remove('opening');
      const edge = d.offsetHeight - d.clientHeight, to = head.offsetHeight + edge + (open ? body.offsetHeight : 0);
      d.style.overflow = 'hidden';
      run = d.animate({ height: [`${from}px`, `${to}px`] }, { duration: Math.min(560, 340 + Math.abs(to - from) * .7), easing: 'cubic-bezier(.45,0,.15,1)' });
      run.onfinish = () => { d.style.overflow = ''; if (!open) { d.open = false; d.classList.remove('closing'); } };
    });
  });

  // AI workflow tabs
  const tabs = $$('[role=tab]');
  const pick = (t, focus) => {
    tabs.forEach(x => {
      const on = x === t;
      x.setAttribute('aria-selected', on);
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).classList.toggle('on', on);
    });
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  if (tabs.length) pick(tabs[0]);

  // Copy email
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const label = b.textContent;
    let msg = 'Copied';
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { msg = b.dataset.copy; }
    b.textContent = msg;
    $('[role=status]').textContent = msg;
    setTimeout(() => { b.textContent = label; }, 2500);
  }));

  // Drag to scroll the gallery (touch uses native scrolling)
  const g = $('.gallery');
  let from = null;
  g?.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, s: g.scrollLeft, moved: false }; });
  addEventListener('pointermove', e => {
    if (!from) return;
    if (Math.abs(e.clientX - from.x) > 5) { from.moved = true; g.classList.add('drag'); }
    if (from.moved) g.scrollLeft = from.s - (e.clientX - from.x);
  });
  addEventListener('pointerup', () => {
    if (from && from.moved) {
      const stop = e => { e.preventDefault(); e.stopPropagation(); };
      g.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => g.removeEventListener('click', stop, true), 50);
    }
    from = null; g?.classList.remove('drag');
  });

  // YouTube video links play in a pop-up. New-tab clicks, and browsers without dialog, still use the plain link
  const videoId = a => (a.href.match(/(?:youtu\.be\/|youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/) || [])[1];
  const videos = $$('a[href*="youtu"]').filter(videoId);
  if (videos.length && window.HTMLDialogElement) {
    const box = document.createElement('dialog');
    box.className = 'video';
    box.innerHTML = '<button type="button" aria-label="Close video"><span>Close</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg></button><div></div><a target="_blank" rel="noopener">Watch on YouTube</a>';
    document.body.append(box);
    const slot = $('div', box), out = $('a', box);
    let hadCursor = false;
    videos.forEach(a => {
      a.setAttribute('aria-haspopup', 'dialog');
      a.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const title = a.textContent.trim() || $('img', a)?.alt || 'Video';
        const frame = document.createElement('iframe'); // created on click, so YouTube loads only when wanted
        frame.title = title;
        frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.src = `https://www.youtube-nocookie.com/embed/${videoId(a)}?autoplay=1&playsinline=1&rel=0`;
        slot.replaceChildren(frame); out.href = a.href; box.setAttribute('aria-label', title);
        hadCursor = root.classList.contains('cur'); root.classList.remove('cur'); // the native cursor is needed above a dialog
        box.showModal();
      });
    });
    out.addEventListener('click', () => box.close());
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('button')) box.close(); });
    box.addEventListener('close', () => { slot.replaceChildren(); if (hadCursor) root.classList.add('cur'); });
  }

  // Pointer effects: cursor, magnetic buttons, card light, project preview, portrait drift
  if (mouse && !still) {
    root.classList.add('cur');
    const cur = $('.cursor'), txt = $('.cursor span'), peek = $('.peek'), pic = peek && $('img', peek), face = $('.portrait');
    const p = { x: -100, y: -100 }, c = { x: -100, y: -100 }, k = { x: 0, y: 0 };
    let running = false;
    const move = () => {
      c.x += (p.x - c.x) * .35; c.y += (p.y - c.y) * .35;
      k.x += (p.x - k.x) * .12; k.y += (p.y - k.y) * .12;
      cur.style.transform = `translate(${c.x}px,${c.y}px)`;
      if (peek) peek.style.transform = `translate(${Math.min(k.x + 28, innerWidth - 300)}px,${Math.min(k.y - 105, innerHeight - 220)}px)`;
      running = Math.hypot(p.x - k.x, p.y - k.y) > .3;
      if (running) requestAnimationFrame(move);
    };
    const shape = el => {
      const lab = el?.closest?.('[data-cursor]');
      cur.classList.toggle('label', !!lab);
      cur.classList.toggle('link', !lab && !!el?.closest?.('a,button'));
      if (lab) txt.textContent = lab.dataset.cursor;
    };
    addEventListener('scroll', () => shape(document.elementFromPoint(p.x, p.y)), { passive: true });
    addEventListener('pointermove', e => {
      p.x = e.clientX; p.y = e.clientY;
      if (!running) { running = true; requestAnimationFrame(move); }
      shape(e.target);
      if (face && scrollY < innerHeight) face.style.transform = `translate(${(e.clientX / innerWidth - .5) * -18}px,${(e.clientY / innerHeight - .5) * -8 + 4}px)`;
    }, { passive: true });
    $$('[data-magnet]').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .22}px,${(e.clientY - r.top - r.height / 2) * .3}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
    $$('.box').forEach(b => b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--x', `${e.clientX - r.left}px`); b.style.setProperty('--y', `${e.clientY - r.top}px`);
    }));
    $$('[data-img]').forEach(a => {
      a.addEventListener('pointerenter', () => { pic.src = a.dataset.img; peek.classList.add('on'); });
      a.addEventListener('pointerleave', () => peek.classList.remove('on'));
    });
  }

  // Moving backgrounds. funnel: scattered points settle into clean lanes. network: linked nodes.
  class Field {
    constructor(cv) {
      this.cv = cv; this.ctx = cv.getContext('2d'); this.kind = cv.dataset.field;
      this.m = { x: -999, y: -999 }; this.on = false; this.t = 0;
      new ResizeObserver(() => this.size()).observe(cv);
      new IntersectionObserver(([e]) => { this.on = e.isIntersecting; this.go(); }).observe(cv);
      document.addEventListener('visibilitychange', () => this.go());
      if (mouse) cv.parentElement.addEventListener('pointermove', e => {
        const r = cv.getBoundingClientRect(); this.m = { x: e.clientX - r.left, y: e.clientY - r.top };
      }, { passive: true });
      if (mouse) cv.parentElement.addEventListener('pointerleave', () => { this.m = { ...this.m, out: true }; });
    }
    size() {
      const d = Math.min(devicePixelRatio || 1, 1.75);
      this.w = this.cv.clientWidth; this.h = this.cv.clientHeight;
      this.cv.width = this.w * d; this.cv.height = this.h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0);
      const area = this.w * this.h;
      if (this.kind === 'funnel') {
        const n = Math.round(Math.min(620, Math.max(170, area / 2100)));
        this.p = Array.from({ length: n }, (_, i) => {
          const z = i % 12 === 0 ? 2 : i % 3 === 0 ? 0 : 1; // far, middle, near
          return { s: Math.random(), y: Math.random(), lane: Math.random() * 2 - 1, o: Math.random() * 6.28, z,
            v: [.00042, .0006, .00085][z] * (.8 + Math.random() * .4) };
        });
      } else if (this.kind !== 'network') {
        this.p = [];
      } else {
        this.p = Array.from({ length: Math.round(Math.min(95, area / 13000)) }, () => ({
          x: Math.random(), y: Math.random(), dx: (Math.random() - .5) * .3, dy: (Math.random() - .5) * .3 }));
      }
      this.paint();
    }
    paint() { if (this.p) this[this.kind](0); }
    go() {
      if (this.busy || !this.on || still || document.hidden) return;
      this.busy = true; let last = performance.now();
      const step = now => {
        if (!this.on || document.hidden) { this.busy = false; return; }
        const dt = Math.min(50, now - last) / 16.7; last = now;
        if (this.p) this[this.kind](dt);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    // Where a particle sits at progress s. Drawing the same path a moment earlier gives a true motion trail.
    at(q, s, out) {
      const { w, h, t } = this;
      const k = Math.min(1, Math.max(0, (s - .16) / .5)), e = k * k * k * (k * (k * 6 - 15) + 10);
      const x = (s * .72 + s * s * .36 - .04) * w; // speeds up as it finds its lane
      const loose = q.y * h + (Math.sin(s * 9 + q.o + t * .5) + Math.sin(s * 17 - q.o * 2 + t * .35) * .45) * h * .035;
      const mid = h * this.base + Math.sin(s * 5.2 - t * .45) * h * .035;
      const twist = .35 + .65 * Math.abs(Math.cos(s * 4.4 - t * .22)); // the ribbon turns in depth
      const lane = mid + q.lane * h * (w < 900 ? .055 : .1) * twist;
      let y = loose + (lane - loose) * e, px = x;
      const dx = x - this.mx, dy = y - this.my, f = Math.exp(-(dx * dx + dy * dy) / 15000) * this.force;
      if (f > .004) { const d = Math.hypot(dx, dy) || 1; px += dx / d * f * 26; y += dy / d * f * 62; }
      out[0] = px; out[1] = y; out[2] = e;
    }
    funnel(dt) {
      const { ctx, w, h, m } = this, dark = root.dataset.theme === 'dark';
      this.t += dt * .016; this.base = w > 899 && (w > h || this.cv.closest('.contact')) ? .4 : this.cv.closest('.contact') ? .9 : .24;
      if (this.mx === undefined) { this.mx = m.x; this.my = m.y; this.force = 0; }
      const ease = 1 - Math.pow(.9, dt), inside = m.x > -900 && !m.out;
      if (this.force < .02) { this.mx = m.x; this.my = m.y; }
      this.mx += (m.x - this.mx) * ease; this.my += (m.y - this.my) * ease;
      this.force += ((inside ? 1 : 0) - this.force) * ease * .6;
      ctx.clearRect(0, 0, w, h); ctx.lineCap = 'round';
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      const N = 7, paths = Array.from({ length: 3 * 2 * N }, () => new Path2D()), a = [0, 0, 0], b = [0, 0, 0], glow = [];
      for (const q of this.p) {
        q.s += q.v * dt * 1.6;
        if (q.s > 1.04) { q.s = -.02; q.y = Math.random(); q.lane = Math.random() * 2 - 1; }
        this.at(q, q.s, a);
        const tail = [.03, .042, .055][q.z] * (.25 + a[2] * .95), fast = a[2] > .5 ? 1 : 0;
        if (q.z === 2) glow.push(a[0], a[1], a[2]);
        for (let i = 0; i < N; i++) {
          this.at(q, q.s - tail * (i + 1) / N, b);
          const path = paths[(q.z * 2 + fast) * N + i];
          path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]);
          a[0] = b[0]; a[1] = b[1];
        }
      }
      const width = [.8, 1.25, 1.9], alpha = dark ? [.2, .42, .62] : [.2, .42, .6];
      for (let z = 0; z < 3; z++) for (let f = 0; f < 2; f++) for (let i = 0; i < N; i++) {
        const fade = Math.pow(1 - i / N, 1.7);
        ctx.strokeStyle = dark ? (z === 2 ? '#b9dcff' : '#4aa2f5') : (z === 2 ? '#0b7be6' : '#0563bb');
        ctx.globalAlpha = alpha[z] * fade * (f ? 1 : .5); ctx.lineWidth = width[z] * (.5 + fade * .5);
        ctx.stroke(paths[(z * 2 + f) * N + i]);
      }
      const spot = this.spot(dark);
      for (let i = 0; i < glow.length; i += 3) {
        const r = 7 + glow[i + 2] * 9; ctx.globalAlpha = (dark ? .5 : .28) * (.35 + glow[i + 2] * .65);
        ctx.drawImage(spot, glow[i] - r, glow[i + 1] - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    spot(dark) {
      const key = dark ? 'd' : 'l'; this.spots ??= {};
      if (!this.spots[key]) {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32), rgb = dark ? '120,190,255' : '20,120,225';
        g.addColorStop(0, `rgba(${rgb},.95)`); g.addColorStop(.25, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = g; x.fillRect(0, 0, 64, 64); this.spots[key] = c;
      }
      return this.spots[key];
    }
    // Shared set-up for the lighter section backgrounds
    begin(dt) {
      const { ctx, w, h, m } = this, dark = root.dataset.theme === 'dark';
      this.t += dt * .016; this.heat ??= 0;
      this.heat += ((m.x > -900 && !m.out ? 1 : 0) - this.heat) * (1 - Math.pow(.93, dt));
      ctx.clearRect(0, 0, w, h); ctx.globalAlpha = 1;
      ctx.strokeStyle = ctx.fillStyle = dark ? '#58aefc' : '#0563bb';
      return dark ? 1 : .8;
    }
    near(x, y, r) { const dx = x - this.m.x, dy = y - this.m.y; return Math.exp(-(dx * dx + dy * dy) / (r * r)) * this.heat; }
    // grid: a field of points with slow waves of activity passing through it
    grid(dt) {
      const k = this.begin(dt), { ctx, w, h, t } = this, gap = w < 900 ? 28 : 36, off = (w % gap) / 2;
      const sets = Array.from({ length: 6 }, () => new Path2D());
      for (let y = gap / 2; y < h; y += gap) for (let x = off; x < w; x += gap) {
        const a = Math.sin(x * .0052 + y * .0031 - t * .75) + Math.sin(x * -.0027 + y * .0068 - t * .5);
        const s = Math.min(1, Math.max(0, a * .5 - .12) + this.near(x, y, 150)), r = .8 + s * 2;
        sets[Math.min(5, Math.floor(s * 6))].rect(x - r, y - r, r * 2, r * 2);
      }
      sets.forEach((p, i) => { ctx.globalAlpha = (.13 + i * .085) * k; ctx.fill(p); });
    }
    // wave: an editing timeline, with a playhead lighting up the sound as it passes
    wave(dt) {
      const k = this.begin(dt), { ctx, w, h, t } = this, gap = 9, mid = h * .24, side = w > 899 ? .34 : -.2, head = (t * 62) % (w + 240) - 120;
      const sets = Array.from({ length: 5 }, () => new Path2D());
      for (let x = 0, i = 0; x < w; x += gap, i++) {
        const loud = .5 + .5 * Math.sin(i * .061 + 1.3) * Math.sin(i * .023), beat = Math.abs(Math.sin(i * 1.7) * .55 + Math.sin(i * .83 + 2) * .45);
        const near = this.near(x, this.m.y, 130), rise = Math.min(1, Math.max(0, (x / w - side) / .3)), len = h * .19 * rise * (.05 + loud * beat) * (.82 + .18 * Math.sin(t * 1.6 + i * .5)) * (1 + near * .7);
        const lit = Math.max(near, x < head ? Math.exp(-(head - x) / 170) : 0);
        const p = sets[Math.min(4, Math.floor(lit * 5))]; if (rise) { p.moveTo(x, mid - len); p.lineTo(x, mid + len); }
      }
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      sets.forEach((p, i) => { ctx.globalAlpha = (.26 + i * .16) * k; ctx.stroke(p); });
      ctx.globalAlpha = .6 * k * Math.min(1, Math.max(0, (head / w - side) / .2)); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(head, mid - h * .15); ctx.lineTo(head, h); ctx.stroke();
      ctx.fillRect(head - 4, mid - h * .15 - 8, 8, 8);
    }
    // trend: performance lines climbing from left to right, with readings travelling along them
    trend(dt) {
      const k = this.begin(dt), { ctx, w, h, t } = this, N = 5;
      for (let n = 0; n < N; n++) {
        const y = x => {
          const u = x / w, rise = h * (.9 - n * .09) - Math.pow(u, 1.5) * h * (.34 + n * .09);
          const wob = Math.sin(u * 7 + n * 1.4 - t * .5) * 15 + Math.sin(u * 16 - n + t * .32) * 6, d = rise + wob;
          return d - this.near(x, d, 170) * 34;
        };
        ctx.globalAlpha = (.18 + n * .07) * k; ctx.lineWidth = n === N - 1 ? 1.8 : 1.1; ctx.beginPath();
        for (let x = 0; x <= w + 12; x += 12) x ? ctx.lineTo(x, y(x)) : ctx.moveTo(0, y(0));
        ctx.stroke();
        for (let i = 0; i < 2; i++) {
          const x = ((t * (.03 + n * .006) + i * .5 + n * .23) % 1) * w; ctx.globalAlpha = .75 * k;
          ctx.fillRect(x - 3, y(x) - 3, 6, 6);
        }
      }
    }
    network(dt) {
      const { ctx, w, h, m, p } = this; ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = ctx.fillStyle = '#58aefc'; ctx.lineWidth = 1;
      for (const q of p) {
        q.x += q.dx * dt / w; q.y += q.dy * dt / h;
        if (q.x < 0 || q.x > 1) q.dx *= -1; if (q.y < 0 || q.y > 1) q.dy *= -1;
        q.x = Math.min(1, Math.max(0, q.x)); q.y = Math.min(1, Math.max(0, q.y));
      }
      p.forEach((a, i) => {
        const ax = a.x * w, ay = a.y * h, near = Math.max(0, 1 - Math.hypot(ax - m.x, ay - m.y) / 260);
        ctx.globalAlpha = .5 + near * .5; ctx.fillRect(ax - 1, ay - 1, 2 + near * 2, 2 + near * 2);
        for (let j = i + 1; j < p.length; j++) {
          const bx = p[j].x * w, by = p[j].y * h, d = Math.hypot(ax - bx, ay - by);
          if (d < 150) { ctx.globalAlpha = (1 - d / 150) * (.32 + near * .6); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
        }
      });
      ctx.globalAlpha = 1;
    }
  }
  const fields = $$('[data-field]').map(c => new Field(c));
})();
