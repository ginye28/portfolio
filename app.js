(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* replay consoles: one per finding, defence off or on */
  $$('.console').forEach((c) => {
    c.dataset.mode = 'off';
    const segs = $$('.seg-btn', c);
    const replay = () => {
      c.removeAttribute('data-sent');
      void c.offsetWidth;
      c.setAttribute('data-sent', '');
    };
    segs.forEach((b) => b.addEventListener('click', () => {
      segs.forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      c.dataset.mode = b.dataset.mode;
      if (c.hasAttribute('data-sent')) replay();
    }));
    $('.send', c).addEventListener('click', replay);
  });

  /* ---------- screens: one section per screen on wide displays ---------- */
  const root = document.documentElement;
  const doc = $('.doc');
  const pages = $$('.deck > section');
  const ids = pages.map((p) => p.id);
  const links = $$('.toc a');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pagedMq = matchMedia('(min-width: 901px) and (min-height: 540px)');
  let paged = root.classList.contains('paged');
  let cur = 0;
  let anim = 0;

  /* entrances: each block rises once as it arrives */
  const targets = [
    ...$$('.digest > div'),
    ...$$('.docinfo > div'),
    ...$$('.finding'),
    ...$$('.sys'),
    ...$$('.logtab'),
    ...$$('.about-text, .traits > div, .tools > div'),
    ...$$('.clinks li'),
  ];
  targets.forEach((el) => el.classList.add('rise'));
  $$('.rise').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('rise'));
    el.style.transitionDelay = Math.min(sibs.indexOf(el), 4) * 70 + 'ms';
  });
  const show = (el) => {
    el.classList.add('in');
    setTimeout(() => { el.classList.remove('rise', 'in'); el.style.transitionDelay = ''; }, 1200);
  };
  let io = null;
  const watchEntrances = () => {
    if (io || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    $$('.rise').forEach((el) => io.observe(el));
  };

  /* table of contents follows the section in view (narrow layout) */
  let spy = null;
  const watchToc = () => {
    if (spy || !('IntersectionObserver' in window)) return;
    spy = new IntersectionObserver((entries) => {
      if (paged) return;
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('is-on', a.getAttribute('href') === '#' + e.target.id));
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    pages.forEach((s) => spy.observe(s));
  };

  const markCurrent = (i) => {
    links.forEach((a) => {
      const on = a.getAttribute('href') === '#' + ids[i];
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  };
  const activate = (i) => {
    cur = i;
    markCurrent(i);
    $$('.rise', pages[i]).forEach(show);
    if (ids[i] && location.hash !== '#' + ids[i]) history.replaceState(null, '', '#' + ids[i]);
  };

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const goTo = (i, instant) => {
    i = Math.max(0, Math.min(pages.length - 1, i));
    if (!paged) { pages[i].scrollIntoView(); return; }
    activate(i);
    cancelAnimationFrame(anim);
    anim = 0;
    const from = doc.scrollTop;
    const to = pages[i].offsetTop;
    if (instant || reduce.matches || Math.abs(to - from) < 2) {
      doc.classList.remove('is-moving');
      doc.scrollTop = to;
      return;
    }
    doc.classList.add('is-moving');
    const dur = Math.min(950, 600 + (Math.abs(to - from) / doc.clientHeight) * 70);
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      doc.scrollTop = from + (to - from) * ease(p);
      if (p < 1) { anim = requestAnimationFrame(step); return; }
      anim = 0;
      doc.scrollTop = to;
      doc.classList.remove('is-moving');
    };
    anim = requestAnimationFrame(step);
  };
  const pageNow = () => {
    let best = 0;
    pages.forEach((p, k) => { if (Math.abs(p.offsetTop - doc.scrollTop) < Math.abs(pages[best].offsetTop - doc.scrollTop)) best = k; });
    return best;
  };
  let sraf = 0;
  doc.addEventListener('scroll', () => {
    if (!paged || anim) return;
    cancelAnimationFrame(sraf);
    sraf = requestAnimationFrame(() => {
      if (doc.scrollLeft) doc.scrollLeft = 0;
      const k = pageNow();
      if (k !== cur) activate(k);
    });
  }, { passive: true });

  /* ---------- carousels: one case per slide, sideways ---------- */
  const sliders = $$('.slides').map((track) => {
    const slides = $$(':scope > .slide', track);
    const page = track.closest('section');
    const head = $('.page-head', page);
    const label = track.dataset.label || '';
    let idx = 0;
    let busy = 0;
    track.setAttribute('role', 'group');
    track.setAttribute('aria-roledescription', 'carousel');
    track.setAttribute('aria-label', label);
    slides.forEach((sl, k) => {
      sl.setAttribute('role', 'group');
      sl.setAttribute('aria-roledescription', 'slide');
      sl.setAttribute('aria-label', (k + 1) + ' / ' + slides.length);
    });

    const mk = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
    const pager = mk('div', 'pager');
    const prev = mk('button', '', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', '이전');
    const count = mk('span', 'count'); count.setAttribute('aria-live', 'polite');
    const next = mk('button', '', '›'); next.type = 'button'; next.setAttribute('aria-label', '다음');
    pager.append(prev, count, next);
    head.append(pager);

    const foot = mk('div', 'slide-foot');
    const dots = mk('div', 'dots');
    const dotBtns = slides.map((_, k) => {
      const b = mk('button'); b.type = 'button'; b.setAttribute('aria-label', (k + 1) + '번째로 이동');
      b.addEventListener('click', () => to(k));
      dots.append(b);
      return b;
    });
    foot.append(dots, mk('span', '', '← → 키, 가로 스와이프, 버튼으로 넘길 수 있습니다'));
    track.after(foot);

    const paint = () => {
      count.textContent = (idx + 1) + ' / ' + slides.length;
      prev.disabled = idx === 0;
      next.disabled = idx === slides.length - 1;
      dotBtns.forEach((b, k) => { b.classList.toggle('is-on', k === idx); if (k === idx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    };
    const nearest = () => {
      let best = 0;
      slides.forEach((sl, k) => { if (Math.abs(sl.offsetLeft - track.scrollLeft) < Math.abs(slides[best].offsetLeft - track.scrollLeft)) best = k; });
      return best;
    };
    const to = (k, instant) => {
      k = Math.max(0, Math.min(slides.length - 1, k));
      idx = k;
      paint();
      busy = performance.now() + 700;
      track.scrollTo({ left: slides[k].offsetLeft, behavior: instant || reduce.matches ? 'auto' : 'smooth' });
    };
    let settle = 0;
    track.addEventListener('scroll', () => {
      clearTimeout(settle);
      settle = setTimeout(() => { const k = nearest(); if (k !== idx) { idx = k; paint(); } }, 120);
      if (performance.now() < busy) return;
      const k = nearest();
      if (k !== idx) { idx = k; paint(); }
    }, { passive: true });
    prev.addEventListener('click', () => to(idx - 1));
    next.addEventListener('click', () => to(idx + 1));
    paint();
    return { page, track, slides, to, step: (d) => to(idx + d), realign: () => { track.scrollLeft = slides[idx].offsetLeft; } };
  });
  const sliderOf = (page) => sliders.find((s) => s.page === page);

  /* ---------- wheel, keys, links ---------- */
  const innerScroll = (el, vertical, dir) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n === doc || n === root) break;
      const cs = getComputedStyle(n);
      const ov = vertical ? cs.overflowY : cs.overflowX;
      if (ov !== 'auto' && ov !== 'scroll') continue;
      const room = vertical ? n.scrollHeight - n.clientHeight : n.scrollWidth - n.clientWidth;
      if (room < 16) continue;
      const pos = vertical ? n.scrollTop : n.scrollLeft;
      if (dir > 0 ? pos < room - 1 : pos > 1) return n;
    }
    return null;
  };
  let lockUntil = 0;
  let lastT = 0;
  let lastAbs = 0;
  window.addEventListener('wheel', (e) => {
    if (!paged || e.ctrlKey) return;
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? doc.clientHeight : 1;
    const dx = e.deltaX * unit;
    const dy = e.deltaY * unit;
    const horizontal = e.shiftKey || Math.abs(dx) > Math.abs(dy);
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    const abs = Math.abs(d);
    if (!abs) return;
    const dir = d > 0 ? 1 : -1;
    if (innerScroll(e.target, !horizontal, dir)) { lastT = performance.now(); lastAbs = abs; return; }
    const slider = sliderOf(pages[cur]);
    if (horizontal && !slider) return;
    e.preventDefault();
    const now = performance.now();
    const fresh = now - lastT > 100 || abs > lastAbs * 1.15 + 3;
    lastT = now;
    lastAbs = abs;
    if (now < lockUntil || !fresh || abs < 6) return;
    if (horizontal) {
      lockUntil = now + 480;
      slider.step(dir);
    } else {
      lockUntil = now + (reduce.matches ? 80 : 820);
      goTo(cur + dir);
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (!paged || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    const slider = sliderOf(pages[cur]);
    const k = e.key;
    let used = true;
    if (k === 'ArrowDown' || k === 'PageDown') goTo(cur + 1);
    else if (k === 'ArrowUp' || k === 'PageUp') goTo(cur - 1);
    else if (k === ' ' && !(t && /^(A|BUTTON)$/.test(t.tagName))) goTo(cur + (e.shiftKey ? -1 : 1));
    else if (k === 'Home') goTo(0);
    else if (k === 'End') goTo(pages.length - 1);
    else if (k === 'ArrowRight' && slider) slider.step(1);
    else if (k === 'ArrowLeft' && slider) slider.step(-1);
    else used = false;
    if (used) e.preventDefault();
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || !paged || e.defaultPrevented) return;
    const id = a.getAttribute('href').slice(1);
    const i = id === 'top' ? 0 : ids.indexOf(id);
    if (i < 0) return;
    e.preventDefault();
    goTo(i);
  });
  window.addEventListener('hashchange', () => {
    if (!paged) return;
    const i = ids.indexOf(location.hash.slice(1));
    if (i >= 0 && i !== cur) goTo(i);
  });
  /* keyboard focus moving to another screen brings that screen in */
  document.addEventListener('focusin', (e) => {
    if (!paged) return;
    const p = e.target.closest && e.target.closest('.deck > section');
    const k = pages.indexOf(p);
    if (k >= 0 && k !== cur && !anim) activate(k);
  });

  let rz = 0;
  window.addEventListener('resize', () => {
    if (!paged) return;
    clearTimeout(rz);
    rz = setTimeout(() => { doc.scrollTop = pages[cur].offsetTop; sliders.forEach((s) => s.realign()); }, 120);
  });

  const applyMode = () => {
    paged = pagedMq.matches;
    root.classList.toggle('paged', paged);
    if (paged) {
      if (io) { io.disconnect(); io = null; }
      const i = ids.indexOf(location.hash.slice(1));
      requestAnimationFrame(() => { goTo(i >= 0 ? i : cur, true); sliders.forEach((s) => s.realign()); });
    } else {
      $$('.rise').forEach((el) => { el.classList.remove('rise', 'in'); el.style.transitionDelay = ''; });
      setTimeout(() => pages[cur].scrollIntoView({ behavior: 'instant' }), 80);
    }
  };
  pagedMq.addEventListener('change', applyMode);

  watchToc();
  if (paged) {
    const i = ids.indexOf(location.hash.slice(1));
    goTo(i >= 0 ? i : 0, true);
  } else {
    watchEntrances();
  }
})();
