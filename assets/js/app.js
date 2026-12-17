(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined';
  const hasBarba = typeof window.barba !== 'undefined';
  let lastScrollY = window.scrollY;
  let scrollVelocity = 0;
  let scrollFrame = 0;
  const $ = (root, selector) => root.querySelector(selector);
  let lenisInstance = null;
  let lenisFrame = 0;
  let cursorBound = false;

  function initSmoothScroll() {
    if (reduced || !window.Lenis || lenisInstance) return;
    try {
      lenisInstance = new window.Lenis({ duration: 1.05, smoothWheel: true, wheelMultiplier: .9, touchMultiplier: 1.05, anchors: true });
      lenisInstance.on('scroll', () => { if (window.ScrollTrigger) window.ScrollTrigger.update(); });
      if (window.gsap && window.gsap.ticker) {
        const tick = time => { if (lenisInstance) lenisInstance.raf(time * 1000); };
        lenisFrame = 1;
        window.gsap.ticker.add(tick);
        window.gsap.ticker.lagSmoothing(0);
        lenisInstance.__pbbTick = tick;
      } else {
        const raf = time => { if (!lenisInstance) return; lenisInstance.raf(time); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
      }
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    } catch (error) {
      lenisInstance = null;
      console.warn('Smooth scrolling unavailable; native scrolling remains active.', error);
    }
  }

  function initCustomCursor() {
    if (cursorBound) return;
    cursorBound = true;
    if (reduced || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const orb = document.createElement('div');
    orb.className = 'cursor-orb'; orb.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span'); orb.append(label); document.body.append(orb);
    document.body.classList.add('has-custom-cursor');
    let raf = 0, x = -100, y = -100;
    document.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      x = event.clientX; y = event.clientY;
      if (!raf) raf = requestAnimationFrame(() => { orb.style.transform = `translate3d(${x - 9}px,${y - 9}px,0)`; orb.classList.add('is-visible'); raf = 0; });
    }, { passive: true });
    document.addEventListener('pointerover', event => {
      const target = event.target.closest('a,button,[data-cursor-label],.gallery-item,.coach-card');
      if (!target) { orb.classList.remove('is-active'); label.textContent = ''; return; }
      const raw = target.dataset.cursorLabel || (target.matches('.gallery-item') ? 'LIHAT' : target.matches('.coach-card') ? 'PROFIL' : target.matches('.nav-cta') ? 'DAFTAR' : target.matches('button') ? 'KLIK' : 'BUKA');
      label.textContent = String(raw).slice(0, 16).toUpperCase(); orb.classList.add('is-active');
    }, { passive: true });
    document.addEventListener('pointerout', event => {
      if (event.target.closest('a,button,[data-cursor-label],.gallery-item,.coach-card')) { orb.classList.remove('is-active'); label.textContent = ''; }
    }, { passive: true });
  }

  function initCommon(container = document) {
    container.querySelectorAll('.year').forEach(el => el.textContent = new Date().getFullYear());
    const toggle = $(container, '.menu-toggle');
    const nav = $(container, '.nav');
    if (toggle && nav && !toggle.dataset.bound) {
      toggle.dataset.bound = '1';
      const setMenu = open => {
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
        nav.classList.toggle('open', open);
        document.documentElement.classList.toggle('menu-open', open);
        if (lenisInstance) { if (open) lenisInstance.stop(); else lenisInstance.start(); }
      };
      toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
      nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); toggle.focus(); } });
      window.matchMedia('(min-width:1101px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
    }

    if (hasGSAP && !reduced) {
      if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
      container.querySelectorAll('.reveal').forEach(el => {
        if (el.dataset.revealBound) return;
        el.dataset.revealBound = '1';
        gsap.fromTo(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .75, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
      });
      const heroTitle = $(container, '.hero h1, .page-hero h1, .contact-copy h1');
      if (heroTitle && !heroTitle.dataset.heroBound && (heroTitle.dataset.heroBound = '1')) gsap.fromTo(heroTitle, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: .85, ease: 'power3.out', delay: .12 });
      container.querySelectorAll('.program-card').forEach(el => {
        if (el.dataset.cardBound) return;
        el.dataset.cardBound = '1';
        el.addEventListener('pointermove', e => {
          const r = el.getBoundingClientRect(), x = (e.clientX-r.left)/r.width-.5, y = (e.clientY-r.top)/r.height-.5;
          gsap.to(el, { rotateY: x*3, rotateX: y*-3, transformPerspective: 700, duration: .3, overwrite: true });
        });
        el.addEventListener('pointerleave', () => gsap.to(el, { rotateY: 0, rotateX: 0, duration: .4 }));
      });
      // Small, restrained interaction cues; avoid applying transforms to every pointer movement.
      container.querySelectorAll('.btn, .nav-cta, .line-link').forEach(el => {
        if (el.dataset.microBound) return;
        el.dataset.microBound = '1';
        el.addEventListener('pointermove', e => {
          if (e.pointerType !== 'mouse') return;
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / Math.max(1, r.width) - .5;
          const y = (e.clientY - r.top) / Math.max(1, r.height) - .5;
          gsap.to(el, { x: x * 3, y: y * 2, duration: .22, ease: 'power2.out', overwrite: true });
        });
        el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: .3, ease: 'power2.out', overwrite: true }));
        el.addEventListener('pointerdown', () => gsap.to(el, { scale: .975, duration: .08, overwrite: true }));
        el.addEventListener('pointerup', () => gsap.to(el, { scale: 1, duration: .16, ease: 'back.out(2)', overwrite: true }));
        el.addEventListener('pointercancel', () => gsap.to(el, { x: 0, y: 0, scale: 1, duration: .2, overwrite: true }));
      });
      container.querySelectorAll('.coach-card').forEach((card, i) => {
        const title = $(card, '.coach-info h2');
        if (title && !card.dataset.parallaxReady) {
          card.dataset.parallaxReady = '1';
          card.style.setProperty('--coach-name', `"${title.textContent.replace(/["\\]/g, '')}"`);
          gsap.fromTo(card.querySelector('.coach-portrait'), { y: 16 }, { y: -8, ease: 'none', scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: .7 } });
          gsap.fromTo(title, { x: i % 2 ? 16 : -16 }, { x: i % 2 ? -16 : 16, ease: 'none', scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: .8 } });
        }
      });
      const ticker = $(container, '.ticker-track');
      if (ticker && !ticker.dataset.marqueeReady) {
        ticker.dataset.marqueeReady = '1';
        gsap.to(ticker, { xPercent: -15, duration: 18, repeat: -1, ease: 'none' });
      }
    } else {
      container.querySelectorAll('.reveal').forEach(el => { el.style.opacity = 1; el.style.transform = 'none'; });
    }

    initRegistration(container);
  }

  // Formulir pendaftaran event: skrip dimuat sekali, lalu dipasang ulang setiap Barba menukar halaman.
  function initRegistration(container) {
    if (!container.querySelector || !container.querySelector('#reg-form')) return;
    if (window.PBBRegister) { window.PBBRegister.init(container); return; }
    if (document.querySelector('script[data-pbb-register]')) return;
    const script = document.createElement('script');
    script.src = '/assets/js/register.js'; script.defer = true; script.dataset.pbbRegister = '1';
    document.head.append(script);
  }

  // Barba hanya menukar kontainer; skrip khusus halaman tidak ikut berjalan, jadi daftar kompetisi dimuat/dirender ulang di sini.
  function initCompetitions() {
    if (!document.querySelector('#competitions')) return;
    if (window.PBBCompetitions) { window.PBBCompetitions.render(); return; }
    if (document.querySelector('script[data-pbb-competitions]')) return;
    const script = document.createElement('script');
    script.src = '/assets/js/competitions.js'; script.defer = true; script.dataset.pbbCompetitions = '1';
    document.head.append(script);
  }

  function initPrefetch() {
    const seen = new Set();
    const warm = e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.origin !== location.origin || seen.has(a.href) || !/(\.html|\/)$/.test(a.pathname) || /^\/admin/.test(a.pathname)) return;
      seen.add(a.href); fetch(a.href, { credentials: 'same-origin' }).catch(() => {});
    };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('touchstart', warm, { passive: true });
  }

  // Konten CMS tiba setelah DOMContentLoaded: pasang ulang animasi agar baris hasil render tidak tetap tersembunyi.
  function revealFailsafe() {
    window.addEventListener('pbb:content', () => {
      const main = document.querySelector('[data-barba="container"]');
      if (main) { initCommon(main); if (window.ScrollTrigger) window.ScrollTrigger.refresh(); }
    });
    setTimeout(() => document.querySelectorAll('.reveal').forEach(el => {
      if (!el.dataset.revealBound && getComputedStyle(el).opacity === '0') { el.style.opacity = '1'; el.style.transform = 'none'; }
    }), 3500);
  }

  // Panggung hero: foto asli + tali ring berfisika pegas (bereaksi pada kursor dan scroll) + timer ronde 3 menit.
  function initHeroStage() {
    const host = document.querySelector('.hero-art[data-scene="stage"]');
    if (!host || host.dataset.stageReady) return;
    host.dataset.stageReady = '1';
    const photo = $(host, '.hero-photo'), svg = $(host, '.ropes'), timer = $(host, '#roundTimer');
    if (photo && hasGSAP && !reduced) gsap.from(photo, { clipPath: 'polygon(9% 0,9% 0,9% 100%,0 100%)', duration: 1.1, ease: 'power4.out', delay: .15 });
    if (timer) {
      let left = 180, round = 1;
      const fmt = () => `RONDE ${round} · ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      timer.textContent = fmt();
      if (!reduced) {
        const id = setInterval(() => {
          if (!timer.isConnected) { clearInterval(id); return; }
          if (--left < 0) { left = 180; round = round % 12 + 1; }
          timer.textContent = fmt();
        }, 1000);
      }
    }
    if (!svg) return;
    const paths = [...svg.querySelectorAll('path')], rest = [.3, .52, .74], s = paths.map(() => ({ y: 0, v: 0 }));
    let W = 0, H = 0, py = 0, near = false, raf = 0, lastY = window.scrollY, kick = 0;
    const draw = () => paths.forEach((p, i) => { const y0 = H * rest[i]; p.setAttribute('d', `M-20 ${y0}Q${W / 2} ${y0 + s[i].y * 2} ${W + 20} ${y0}`); });
    const size = () => {
      if (!host.isConnected) { window.removeEventListener('resize', size); return; }
      const r = host.getBoundingClientRect(); W = r.width; H = r.height; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); draw();
    };
    const step = () => {
      raf = 0;
      if (!host.isConnected) return;
      let moving = false;
      s.forEach((o, i) => {
        const y0 = H * rest[i], t = near && Math.abs(py - y0) < 80 ? (py - y0) * .6 : kick * (i % 2 ? -1 : 1);
        o.v += (t - o.y) * .12; o.v *= .86; o.y += o.v;
        if (Math.abs(o.v) > .04 || Math.abs(o.y - t) > .15) moving = true;
      });
      kick *= .8; draw();
      if (moving || near) raf = requestAnimationFrame(step);
    };
    const wake = () => { if (!raf && !reduced) raf = requestAnimationFrame(step); };
    const onScroll = () => {
      if (!host.isConnected) { window.removeEventListener('scroll', onScroll); return; }
      kick = Math.max(-18, Math.min(18, (window.scrollY - lastY) * .4)); lastY = window.scrollY; wake();
    };
    host.addEventListener('pointermove', e => { py = e.clientY - host.getBoundingClientRect().top; near = true; wake(); }, { passive: true });
    host.addEventListener('pointerleave', () => { near = false; wake(); }, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', size, { passive: true });
    size();
  }

  function runLoader() {
    const loader = document.querySelector('.loader');
    if (!loader) return;
    let seen = false;
    try { seen = !!sessionStorage.getItem('pbb_loaded'); sessionStorage.setItem('pbb_loaded', '1'); } catch {}
    if (seen) { loader.remove(); return; }
    if (hasGSAP && !reduced) {
      gsap.timeline({ onComplete: () => { loader.style.display = 'none'; } })
        .to(loader.querySelector('.loader-line i'), { width: '100%', duration: .35, ease: 'power2.inOut' })
        .to(loader, { yPercent: -100, duration: .5, ease: 'power4.inOut' }, '+=0');
    } else loader.style.display = 'none';
  }

  function initTransitions() {
    if (!hasBarba || window.__pbbBarbaStarted) return;
    window.__pbbBarbaStarted = true;
    const curtain = document.createElement('div');
    curtain.className = 'transition-curtain'; curtain.setAttribute('aria-hidden', 'true'); document.body.append(curtain);
    barba.init({
      prevent: ({ el }) => {
        if (!el || /(^|\/)tiket\.html$/.test(location.pathname) || /(^|\/)tiket\.html$/.test(new URL(el.href, location.href).pathname) || el.hasAttribute('download') || el.target === '_blank' || el.origin !== window.location.origin || el.hasAttribute('data-no-transition') || /^\/(admin|\.netlify|data)(\/|$)/.test(el.pathname) || el.closest('[data-barba-prevent]')) return true;
        // Keep native in-page anchor navigation; Barba should only own document-to-document links.
        const target = new URL(el.href, window.location.href);
        const sameDocument = target.pathname === window.location.pathname && target.search === window.location.search;
        return sameDocument && !!target.hash;
      },
      // If Barba cannot fetch an internal destination, recover with a normal browser navigation.
      // This prevents a failed request from leaving the transition curtain covering the page.
      requestError(trigger, action, url) {
        if (action === 'click' && url && new URL(url, window.location.href).origin === window.location.origin) {
          window.location.assign(url);
          return false;
        }
        return true;
      },
      transitions: [{
        name: 'pbb-soft-crossfade',
        async leave(data) {
          document.body.setAttribute('aria-busy', 'true');
          if (document.querySelector('.mx-curtain.is-on')) return; // Motion+: tirai sudah menutup layar, fade tidak perlu
          if (reduced || !hasGSAP) { data.current.container.style.opacity = '0'; return; }
          await gsap.to(data.current.container, { opacity: 0, y: -8, duration: .22, ease: 'power1.in' });
        },
        async beforeEnter(data) {
          const doc = new DOMParser().parseFromString(data.next.html, 'text/html');
          if (doc.title) document.title = doc.title;
          const incoming = doc.querySelector('meta[name="description"]');
          const current = document.querySelector('meta[name="description"]');
          if (incoming && current) current.content = incoming.content;
          document.querySelectorAll('.site-header .nav a').forEach(a => a.classList.toggle('active', new URL(a.href).pathname === new URL(data.next.url.href).pathname));
        },
        async enter(data) {
          if (lenisInstance) lenisInstance.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0);
          if (document.querySelector('.mx-curtain.is-on')) { data.next.container.style.opacity = ''; return; } // Motion+: tirai yang membuka layar
          data.next.container.style.opacity = '0';
          if (hasGSAP && !reduced) await gsap.fromTo(data.next.container, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .4, ease: 'power2.out', clearProps: 'all' });
          else data.next.container.style.opacity = '1';
        },
        async after(data) {
          document.body.removeAttribute('aria-busy');
          curtain.style.visibility = 'hidden'; if (window.gsap) window.gsap.set(curtain, { clearProps: 'transform,opacity' });
          document.querySelectorAll('.loader').forEach(el => el.remove());
          if (window.PBBContent && typeof window.PBBContent.render === 'function') await window.PBBContent.render();
          const main = document.querySelector('[data-barba="container"]');
          if (main) {
            initCommon(main);
            // Move keyboard/screen-reader context to the new page without causing a second scroll.
            if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
            if (typeof main.focus === 'function') main.focus({ preventScroll: true });
          }
          initHeroStage();
          initCompetitions();
          if (lenisInstance) lenisInstance.resize();
          if (window.ScrollTrigger) { ScrollTrigger.getAll().forEach(t => { if (!t.trigger || !t.trigger.isConnected) t.kill(); }); ScrollTrigger.refresh(); }
        }
      }]
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    runLoader();
    initCommon(document);
    initCustomCursor();
    initSmoothScroll();
    initHeroStage();
    initTransitions();
    initPrefetch();
    revealFailsafe();
  });
})();
