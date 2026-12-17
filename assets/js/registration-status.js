(function () {
  'use strict';
  const form = document.getElementById('regLookupForm');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';
  const button = document.getElementById('regLookupSubmit');
  const message = document.getElementById('regLookupMessage');
  const result = document.getElementById('regLookupResult');
  const codeInput = form.elements.code;
  const phoneInput = form.elements.whatsapp;

  const setMessage = (value, isError) => {
    message.textContent = value || '';
    message.classList.toggle('is-error', !!isError);
    message.classList.toggle('visible', !!value);
    message.hidden = !value;
  };
  const dateLabel = value => {
    if (!value) return 'Belum ditentukan';
    const date = new Date(value + (String(value).length === 10 ? 'T00:00:00' : ''));
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(date);
  };
  const rupiah = value => 'Rp' + Number(value || 0).toLocaleString('id-ID');
  const showResult = data => {
    const rows = [
      ['Nama peserta', data.name],
      ['Event', data.event],
      ['Tanggal event', dateLabel(data.eventDate)],
      ['Kategori', data.category],
      ['Biaya registrasi', rupiah(data.fee)],
      ['Tanggal mendaftar', data.submittedAt ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(data.submittedAt)) : '—']
    ];
    result.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = 'Status pendaftaran';
    const status = document.createElement('p');
    status.className = 'reg-lookup-status';
    status.textContent = data.statusLabel || 'Status belum tersedia';
    const code = document.createElement('p');
    code.className = 'reg-lookup-code';
    code.textContent = data.code;
    const list = document.createElement('dl');
    rows.forEach(([label, value]) => {
      const wrapper = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = label;
      const dd = document.createElement('dd'); dd.textContent = value == null ? '—' : String(value);
      wrapper.append(dt, dd); list.append(wrapper);
    });
    list.className = 'reg-sum';
    result.append(heading, status, code, list);
    result.hidden = false;
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const code = String(codeInput.value || '').trim().toUpperCase();
    const whatsapp = String(phoneInput.value || '').trim();
    if (!/^PBB-[A-Z0-9]{6}(?:[A-Z0-9]{2})?$/.test(code)) {
      setMessage('Format kode harus seperti PBB-ABC123.', true);
      codeInput.focus(); return;
    }
    if (!/^(?:628[0-9]{7,12}|08[0-9]{7,12})$/.test(whatsapp.replace(/[^0-9]/g, ''))) {
      setMessage('Masukkan nomor WhatsApp yang digunakan saat mendaftar.', true);
      phoneInput.focus(); return;
    }
    result.hidden = true;
    setMessage('Memeriksa data pendaftaran…', false);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/.netlify/functions/registration-status', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, whatsapp })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body.ok !== true || !body.registration) {
        setMessage(body.error || 'Status belum dapat diperiksa. Coba lagi.', true);
        return;
      }
      setMessage('Data pendaftaran ditemukan.', false);
      showResult(body.registration);
    } catch {
      setMessage('Koneksi bermasalah. Periksa internet lalu coba lagi.', true);
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
})();
