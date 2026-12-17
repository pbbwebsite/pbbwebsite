/* Persatuan Boxing Bogor — formulir pendaftaran event (halaman contact.html)
   Konfigurasi (biaya, tanggal, kategori, pembayaran) dibaca dari data/content.json (site.reg*).
   Alur: validasi → kirim ke /.netlify/functions/register → tampilkan langkah bayar + tombol WhatsApp berisi data lengkap.
   Tombol WhatsApp selalu tersedia, jadi pendaftaran tetap bisa selesai walau penerima data otomatis belum dikonfigurasi. */
(function () {
  'use strict';

  const DEFAULTS = {
    open: true,
    title: 'PBB Boxing Series',
    date: '2027-03-20',
    dateLabel: '20 Maret 2027',
    venue: 'Lippo Mall Ekalokasari, Sukasari, Kota Bogor · Zoom Sport',
    fee: 350000,
    categories: ['Pelajar (SMP/SMA)', 'Mahasiswa', 'Umum / Camp'],
    payMethod: 'GoPay',
    payNumber: '085863609503',
    payName: 'Alfis Septian Salim',
    qris: 'assets/img/pbb/qris-pbb.webp',
    poster: 'assets/img/pbb/poster-venue-lippo-mall-2027.webp',
    whatsapp: '085863609503'
  };

  const digits = v => String(v == null ? '' : v).replace(/\D/g, '');
  const rupiah = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const waNumber = v => { let d = digits(v); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
  const safeAsset = u => { u = String(u || ''); return u && !u.includes('..') && /^(https:\/\/|\/?assets\/|\/?uploads\/)/.test(u) ? u : ''; };
  const text = (el, v) => { if (el && v != null) el.textContent = v; };

  /* ---- aturan validasi: dipakai klien dan (dengan aturan yang sama) server ---- */
  const RULES = {
    name: v => /^[\p{L}][\p{L}\s.'’-]{2,99}$/u.test(v) ? '' : 'Tulis nama lengkap sesuai identitas (minimal 3 huruf).',
    nik: v => /^\d{16}$/.test(v) ? '' : 'NIK harus 16 digit angka (sekarang ' + digits(v).length + ' digit).',
    category: v => v ? '' : 'Pilih kategori.',
    origin: v => v.length >= 2 && v.length <= 120 ? '' : 'Isi asal universitas, sekolah, atau camp.',
    weight: v => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 25 && n <= 200 ? '' : 'Isi berat badan dalam kg, antara 25 dan 200.'; },
    gender: v => v === 'Laki-laki' || v === 'Perempuan' ? '' : 'Pilih jenis kelamin.',
    whatsapp: v => /^(?:\+?62|0)8\d{7,12}$/.test(String(v).replace(/[\s-]/g, '')) ? '' : 'Isi nomor WhatsApp aktif, contoh 0812xxxxxxxx.',
    city: v => v.length >= 2 && v.length <= 60 ? '' : 'Isi kota domisili.',
    record: v => v.length >= 2 && v.length <= 300 ? '' : 'Isi rekor bertanding, atau tekan "Belum pernah bertanding".'
  };
  const FIELD_ORDER = ['name', 'nik', 'category', 'origin', 'weight', 'gender', 'whatsapp', 'city', 'record'];

  function readConfig(site) {
    const s = site || {};
    const g = (k, d) => (typeof s[k] === 'string' && s[k].trim() ? s[k].trim() : d);
    const cats = g('regCategories', '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const fee = Number(digits(g('regFee', ''))) || DEFAULTS.fee;
    return {
      open: s.regOpen !== false,
      title: g('regTitle', DEFAULTS.title),
      date: g('regDate', DEFAULTS.date),
      dateLabel: g('regDateLabel', DEFAULTS.dateLabel),
      venue: g('regVenue', DEFAULTS.venue),
      fee,
      categories: cats.length ? cats : DEFAULTS.categories,
      payMethod: g('regPayMethod', DEFAULTS.payMethod),
      payNumber: g('regPayNumber', DEFAULTS.payNumber),
      payName: g('regPayName', DEFAULTS.payName),
      qris: safeAsset(g('regQris', DEFAULTS.qris)),
      poster: safeAsset(g('regPoster', DEFAULTS.poster)) || DEFAULTS.poster,
      whatsapp: g('whatsapp', DEFAULTS.whatsapp)
    };
  }

  async function loadSite() {
    try { if (window.PBBSiteReady) return await window.PBBSiteReady; } catch (e) { /* lanjut ke fetch */ }
    try { const r = await fetch('/data/content.json', { cache: 'no-store' }); if (r.ok) return (await r.json()).site || {}; } catch (e) { /* pakai bawaan */ }
    return {};
  }

  function makeRef() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    try { const a = new Uint8Array(6); crypto.getRandomValues(a); a.forEach(n => { out += chars[n % chars.length]; }); }
    catch (e) { for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)]; }
    return 'PBB-' + out;
  }

  function startCountdown(root, cfg) {
    const box = root.querySelector('#regCountdown');
    if (!box) return;
    const target = new Date(cfg.date + 'T00:00:00+07:00').getTime();
    if (!Number.isFinite(target)) { box.hidden = true; return; }
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      if (!box.isConnected) { clearInterval(timer); return; }
      const ms = target - Date.now();
      if (ms <= 0) { box.className = 'reg-countdown is-past'; box.textContent = 'Event sedang atau sudah berlangsung.'; clearInterval(timer); return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
      const cell = (n, l) => '<div><b>' + String(n).padStart(2, '0') + '</b><small>' + l + '</small></div>';
      box.className = 'reg-countdown';
      box.innerHTML = cell(d, 'Hari') + cell(h, 'Jam') + cell(m, 'Menit') + cell(s, 'Detik');
    };
    let timer = setInterval(tick, reduced ? 60000 : 1000);
    tick();
  }

  function applyConfig(root, cfg) {
    text(root.querySelector('#regTitle'), cfg.title.toUpperCase());
    text(root.querySelector('#regDateLabel'), cfg.dateLabel);
    text(root.querySelector('#regVenue'), cfg.venue);
    text(root.querySelector('#regFee'), rupiah(cfg.fee));
    text(root.querySelector('#regPayMethod'), cfg.payMethod);
    text(root.querySelector('#regPayNumber'), cfg.payNumber);
    text(root.querySelector('#regPayName'), cfg.payName);
    text(root.querySelector('#regFormTag'), (cfg.title + ' · ' + cfg.dateLabel).toUpperCase());
    text(root.querySelector('#regStatusLabel'), cfg.open ? 'PENDAFTARAN DIBUKA' : 'PENDAFTARAN DITUTUP');
    const poster = root.querySelector('#regPoster'); if (poster && cfg.poster && poster.getAttribute('src') !== cfg.poster) poster.src = cfg.poster;
    const qrisBox = root.querySelector('#regQrisBox'), qris = root.querySelector('#regQris');
    if (qrisBox) { if (cfg.qris) { if (qris && qris.getAttribute('src') !== cfg.qris) qris.src = cfg.qris; qrisBox.hidden = false; } else qrisBox.hidden = true; }
    const select = root.querySelector('select[name="category"]');
    if (select) {
      const current = select.value;
      select.innerHTML = '<option value="" disabled>Pilih kategori</option>';
      cfg.categories.forEach(c => { const o = document.createElement('option'); o.textContent = c; o.value = c; select.append(o); });
      select.value = cfg.categories.includes(current) ? current : '';
    }
    startCountdown(root, cfg);
  }

  function init(container) {
    const root = container || document;
    const form = root.querySelector('#reg-form');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = '1';

    // QR publik selalu mengarah ke URL produksi resmi, bukan URL preview.
    const qrCanvas = root.querySelector('#regQrCanvas');
    const qrTarget = 'https://persatuanboxingbogorr.netlify.app/contact.html#registrasi';
    const qrOpen = root.querySelector('#regQrOpen');
    if (qrOpen) qrOpen.href = qrTarget;
    if (qrCanvas && window.QRCode && typeof window.QRCode.toCanvas === 'function') {
      window.QRCode.toCanvas(qrCanvas, qrTarget, { width: 240, margin: 2, errorCorrectionLevel: 'M' }).catch(() => {
        const card = root.querySelector('#regQrCard'); if (card) card.hidden = true;
      });
    } else if (qrCanvas) {
      const card = root.querySelector('#regQrCard'); if (card) card.hidden = true;
    }
    const qrDownload = root.querySelector('#regQrDownload');
    if (qrDownload && qrCanvas) qrDownload.addEventListener('click', () => {
      const link = document.createElement('a'); link.download = 'QR-Pendaftaran-PBB.png';
      link.href = qrCanvas.toDataURL('image/png'); link.click();
    });

    let cfg = Object.assign({}, DEFAULTS);
    const status = root.querySelector('#regStatus');
    const done = root.querySelector('#regDone');
    const submit = root.querySelector('#regSubmit');
    const bar = root.querySelector('#regBar');
    const note = root.querySelector('#regProgressNote');
    const fieldBox = name => form.querySelector('[data-field="' + name + '"]');
    const valueOf = name => {
      if (name === 'gender') { const r = form.querySelector('input[name="gender"]:checked'); return r ? r.value : ''; }
      const el = form.elements[name]; return el ? String(el.value).trim() : '';
    };
    const collect = () => { const d = {}; FIELD_ORDER.forEach(n => { d[n] = valueOf(n); }); d.nik = digits(d.nik); d.weight = String(d.weight).replace(',', '.'); d.whatsapp = String(d.whatsapp).replace(/[\s-]/g, ''); return d; };

    function setError(name, message) {
      const box = fieldBox(name); if (!box) return;
      const err = box.querySelector('.reg-err'); if (err) err.textContent = message || '';
      box.classList.toggle('is-invalid', !!message);
      box.classList.toggle('is-valid', !message && !!valueOf(name));
      box.querySelectorAll('input:not([type=radio]),select,textarea').forEach(el => el.setAttribute('aria-invalid', message ? 'true' : 'false'));
    }
    function validateField(name) { const m = RULES[name](name === 'nik' ? digits(valueOf(name)) : valueOf(name)); setError(name, m); return !m; }

    function progress() {
      let filled = FIELD_ORDER.filter(n => !RULES[n](n === 'nik' ? digits(valueOf(n)) : valueOf(n))).length;
      const consent = form.elements.consent && form.elements.consent.checked; if (consent) filled++;
      const total = FIELD_ORDER.length + 1;
      if (bar) bar.style.width = Math.round(filled / total * 100) + '%';
      if (note) note.textContent = filled + ' dari ' + total + ' isian lengkap';
    }

    /* penyimpanan draf non-sensitif di tab ini (NIK tidak pernah disimpan) */
    const DRAFT = 'pbb_reg_draft';
    const saveDraft = () => { try { const d = collect(); delete d.nik; sessionStorage.setItem(DRAFT, JSON.stringify(d)); } catch (e) { /* abaikan */ } };
    const loadDraft = () => {
      try {
        const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (!d) return;
        Object.keys(d).forEach(k => {
          if (k === 'gender') { const r = form.querySelector('input[name="gender"][value="' + d[k] + '"]'); if (r) r.checked = true; }
          else if (form.elements[k] && k !== 'nik' && k !== 'category') form.elements[k].value = d[k];
        });
        const sel = form.elements.category; if (sel && d.category && [...sel.options].some(o => o.value === d.category)) sel.value = d.category;
      } catch (e) { /* abaikan */ }
    };

    FIELD_ORDER.forEach(name => {
      const els = form.querySelectorAll('[name="' + name + '"]');
      els.forEach(el => {
        el.addEventListener('input', () => {
          if (name === 'nik') { el.value = digits(el.value).slice(0, 16); const c = root.querySelector('#nikCount'); if (c) c.textContent = el.value.length + '/16'; }
          if (fieldBox(name) && fieldBox(name).classList.contains('is-invalid')) validateField(name);
          progress(); saveDraft();
        });
        el.addEventListener('change', () => { progress(); saveDraft(); if (name === 'gender' || name === 'category') validateField(name); });
        if (el.type !== 'radio') el.addEventListener('blur', () => { if (valueOf(name)) validateField(name); });
      });
    });
    if (form.elements.consent) form.elements.consent.addEventListener('change', () => { setConsent(true); progress(); });
    function setConsent(show) { const e = root.querySelector('#err-consent'); if (e) e.textContent = show && !form.elements.consent.checked ? '! Centang persetujuan untuk melanjutkan.' : ''; }

    form.querySelectorAll('[data-record]').forEach(b => b.addEventListener('click', () => {
      const t = form.elements.record; t.value = b.dataset.record; t.dispatchEvent(new Event('input', { bubbles: true })); validateField('record');
    }));

    root.querySelectorAll('[data-copy-target]').forEach(btn => btn.addEventListener('click', async () => {
      const src = root.querySelector('#' + btn.dataset.copyTarget); if (!src) return;
      const value = src.textContent.trim(); let ok = false;
      try { await navigator.clipboard.writeText(value); ok = true; }
      catch (e) { try { const ta = document.createElement('textarea'); ta.value = value; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) { ok = false; } }
      const old = btn.dataset.label || btn.textContent; btn.dataset.label = old; btn.textContent = ok ? 'Tersalin ✓' : 'Salin manual';
      setTimeout(() => { btn.textContent = old; }, 1800);
    }));

    function buildWhatsApp(d, ref) {
      const lines = [
        'Halo panitia PBB, saya mendaftar ' + cfg.title + ' (' + cfg.dateLabel + ').',
        'Kode pendaftaran: ' + ref, '',
        'Nama lengkap: ' + d.name, 'Kategori: ' + d.category, 'Asal universitas/sekolah/camp: ' + d.origin,
        'Berat badan: ' + d.weight + ' kg', 'Jenis kelamin: ' + d.gender, 'Nomor WA: ' + d.whatsapp, 'Domisili kota: ' + d.city,
        'Rekor bertanding: ' + d.record, '',
        'Biaya registrasi ' + rupiah(cfg.fee) + ' via ' + cfg.payMethod + ' ' + cfg.payNumber + ' a.n. ' + cfg.payName + '.',
        'Bukti pembayaran saya lampirkan di chat ini.'
      ];
      return 'https://wa.me/' + waNumber(cfg.whatsapp) + '?text=' + encodeURIComponent(lines.join('\n'));
    }

    function showDone(d, ref, saved) {
      const mask = '•'.repeat(12) + d.nik.slice(-4);
      const row = (k, v) => '<div><dt>' + k + '</dt><dd></dd></div>';
      done.innerHTML =
        '<div class="reg-form-top"><span>PENDAFTARAN DITERIMA FORMULIR</span><span>LANGKAH 2 DARI 2</span></div>' +
        '<h2>Satu langkah<br>lagi.</h2>' +
        '<span class="ref" aria-label="Kode pendaftaran"></span>' +
        '<div class="reg-status visible" id="regSaved"></div>' +
        '<ol class="reg-steps"><li><div><strong>Bayar biaya registrasi <span class="amt"></span></strong><br><span class="pay"></span></div></li>' +
        '<li><div><strong>Kirim data &amp; bukti bayar lewat WhatsApp.</strong><br>Tombol di bawah sudah berisi semua datamu. Tinggal lampirkan foto/screenshot bukti bayar lalu kirim.</div></li></ol>' +
        '<a class="reg-wa" id="regWaBtn" rel="noopener" target="_blank"><span>Kirim data &amp; bukti bayar</span><span aria-hidden="true">↗</span></a>' +
        '<h3 style="font:800 13px var(--body);letter-spacing:.16em;text-transform:uppercase;margin:28px 0 8px">Ringkasan data</h3>' +
        '<dl class="reg-sum">' + [['Nama', d.name], ['NIK', mask], ['Kategori', d.category], ['Asal', d.origin], ['Berat badan', d.weight + ' kg'], ['Jenis kelamin', d.gender], ['Nomor WA', d.whatsapp], ['Domisili', d.city], ['Rekor', d.record]].map(x => row(x[0], x[1])).join('') + '</dl>' +
        '<button type="button" class="reg-redo" id="regRedo">Ubah data</button>';
      done.querySelector('.ref').textContent = ref;
      done.querySelector('.amt').textContent = rupiah(cfg.fee);
      done.querySelector('.pay').textContent = cfg.payMethod + ' ' + cfg.payNumber + ' a.n. ' + cfg.payName + ' (atau scan QRIS).';
      done.querySelector('#regSaved').textContent = saved
        ? 'Data pendaftaranmu sudah diteruskan ke panitia. Pendaftaran lengkap setelah bukti bayar diterima.'
        : 'Data belum tersimpan otomatis di sistem. Selesaikan pendaftaran dengan mengirim data lewat tombol WhatsApp di bawah ini.';
      const dds = done.querySelectorAll('.reg-sum dd');
      [d.name, mask, d.category, d.origin, d.weight + ' kg', d.gender, d.whatsapp, d.city, d.record].forEach((v, i) => { dds[i].textContent = v; });
      done.querySelector('#regWaBtn').href = buildWhatsApp(d, ref);
      done.querySelector('#regRedo').addEventListener('click', () => { done.classList.remove('visible'); form.hidden = false; form.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      form.hidden = true; done.classList.add('visible');
      try { done.focus({ preventScroll: true }); } catch (e) { /* abaikan */ }
      done.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.dataset.submitting === '1') return;               // kunci sinkron: cegah kirim ganda
      if (!cfg.open) return;
      let firstBad = null;
      FIELD_ORDER.forEach(n => { if (!validateField(n) && !firstBad) firstBad = n; });
      const consentOk = form.elements.consent && form.elements.consent.checked; setConsent(true);
      if (firstBad || !consentOk) {
        if (status) { status.textContent = 'Ada isian yang perlu diperbaiki. Periksa kolom bertanda "!".'; status.classList.add('visible'); }
        const target = firstBad ? (fieldBox(firstBad).querySelector('input,select,textarea')) : form.elements.consent;
        if (target) { target.focus({ preventScroll: true }); target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
      }
      if (status) status.classList.remove('visible');
      form.dataset.submitting = '1';
      if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); const t = submit.querySelector('.t'); if (t) t.textContent = 'Mengirim…'; }
      const d = collect(); let ref = makeRef();
      let saved = false;
      try {
        const res = await fetch('/.netlify/functions/register', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(Object.assign({}, d, { ref, event: cfg.title, eventDate: cfg.date, fee: cfg.fee, website: (form.elements.website && form.elements.website.value) || '' }))
        });
        const body = await res.json().catch(() => ({}));
        saved = res.ok && body.ok === true;
        if (saved && /^PBB-[A-Z0-9]{6}(?:[A-Z0-9]{2})?$/.test(body.ref || '')) ref = body.ref;
      } catch (err) { saved = false; }
      finally {
        delete form.dataset.submitting;
        if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); const t = submit.querySelector('.t'); if (t) t.textContent = 'Kirim pendaftaran'; }
      }
      if (!saved) {
        if (status) {
          status.textContent = 'Pendaftaran belum berhasil disimpan. Data Anda belum diterima. Periksa koneksi lalu coba kirim kembali.';
          status.classList.add('visible');
        }
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      try { sessionStorage.removeItem(DRAFT); } catch (err) { /* abaikan */ }
      showDone(d, ref, saved);
    });

    loadDraft(); progress();
    loadSite().then(site => {
      cfg = readConfig(site);
      applyConfig(root, cfg);
      if (!cfg.open) {
        form.hidden = true;
        const closed = document.createElement('div'); closed.className = 'reg-closed';
        closed.textContent = 'Pendaftaran ' + cfg.title + ' sedang ditutup. Hubungi panitia lewat WhatsApp untuk informasi terbaru.';
        form.after(closed);
      }
      progress();
    });
  }

  window.PBBRegister = { init, RULES, readConfig, DEFAULTS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init(document));
  else init(document);
})();
