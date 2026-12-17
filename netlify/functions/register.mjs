// Secure PBB event registration: persist first, then notify the organization by email.
import { randomBytes } from 'node:crypto';

const reply = (statusCode, body) => ({
  statusCode,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  },
  body: JSON.stringify(body)
});
const attempts = new Map();
const digits = v => String(v ?? '').replace(/\D/g, '');
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const sameOrigin = event => {
  const origin = event.headers?.origin;
  if (!origin) return true;
  const host = event.headers?.host || event.headers?.['x-forwarded-host'];
  try { return new URL(origin).host === host; } catch { return false; }
};
const registrationCode = () => 'PBB-' + randomBytes(4).toString('hex').toUpperCase();

export function validate(x) {
  const d = {
    name: clean(x.name, 100),
    nik: digits(x.nik),
    category: clean(x.category, 60),
    origin: clean(x.origin, 120),
    weight: clean(x.weight, 8).replace(',', '.'),
    gender: clean(x.gender, 12),
    whatsapp: clean(x.whatsapp, 20).replace(/[\s-]/g, ''),
    city: clean(x.city, 60),
    record: clean(x.record, 300)
  };
  const w = Number(d.weight), problems = [];
  if (!/^[\p{L}][\p{L}\s.'’-]{2,99}$/u.test(d.name)) problems.push('nama');
  if (!/^\d{16}$/.test(d.nik)) problems.push('NIK');
  if (!d.category) problems.push('kategori');
  if (d.origin.length < 2) problems.push('asal');
  if (!(Number.isFinite(w) && w >= 25 && w <= 200)) problems.push('berat badan');
  if (!['Laki-laki', 'Perempuan'].includes(d.gender)) problems.push('jenis kelamin');
  if (!/^(?:\+?62|0)8\d{7,12}$/.test(d.whatsapp)) problems.push('nomor WhatsApp');
  if (d.city.length < 2) problems.push('kota');
  if (d.record.length < 2) problems.push('rekor bertanding');
  return { d, problems };
}

async function loadRegistrationConfig() {
  // Read the content bundled with this Netlify deploy; browser-supplied event
  // names, dates and fees are informational only and are never authoritative.
  const deployUrl = process.env.DEPLOY_URL || process.env.URL;
  if (!deployUrl) throw new Error('REGISTRATION_CONFIG_UNAVAILABLE');
  let parsed;
  try {
    const response = await fetch(new URL('/data/content.json', deployUrl), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('CONFIG_FETCH_FAILED');
    parsed = await response.json();
  } catch {
    throw new Error('REGISTRATION_CONFIG_UNAVAILABLE');
  }
  const site = parsed?.site;
  if (!site || site.regOpen !== true) throw new Error('REGISTRATION_CLOSED');
  const title = clean(site.regTitle, 120);
  const date = clean(site.regDate, 10);
  const fee = Number(String(site.regFee ?? '').replace(/[^0-9]/g, ''));
  const categories = String(site.regCategories ?? '').split(/\r?\n/).map(v => clean(v, 60)).filter(Boolean);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isSafeInteger(fee) || fee <= 0 || fee >= 50000000 || !categories.length) {
    throw new Error('REGISTRATION_CONFIG_INVALID');
  }
  return { title, date, fee, categories };
}

async function supabaseInsert(row) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('DATABASE_NOT_CONFIGURED');
  const response = await fetch(`${base.replace(/\/$/, '')}/rest/v1/event_registrations`, {
    method: 'POST',
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      prefer: 'return=representation'
    },
    body: JSON.stringify(row),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    // Never log or return the database response; it may contain submitted personal data.
    throw new Error(response.status === 409 ? 'REGISTRATION_CODE_CONFLICT' : 'DATABASE_INSERT_FAILED');
  }
  const rows = await response.json();
  if (!Array.isArray(rows) || !rows[0]?.id) throw new Error('DATABASE_INSERT_FAILED');
  return rows[0];
}

async function updateEmailStatus(id, status, deliveryId = null, errorCode = null) {
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(`${base.replace(/\/$/, '')}/rest/v1/event_registrations?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'return=minimal' },
    body: JSON.stringify({
      email_status: status,
      email_notified_at: status === 'sent' ? new Date().toISOString() : null,
      email_delivery_id: deliveryId,
      email_error_code: errorCode
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('EMAIL_STATUS_UPDATE_FAILED');
}

async function sendNotification(d, code, eventName, eventDate, fee) {
  const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(String(eventDate || ''))
    ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${eventDate}T00:00:00Z`))
    : clean(eventDate, 40) || 'Belum ditentukan';
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REGISTRATION_EMAIL_FROM;
  const to = process.env.REGISTRATION_EMAIL_TO || 'acapa9780@gmail.com';
  if (!apiKey || !from) throw new Error('EMAIL_NOT_CONFIGURED');
  const safe = value => clean(value, 300).replace(/[&<>"']/g, ch => {
    if (ch === '&') return '&amp;';
    if (ch === '<') return '&lt;';
    if (ch === '>') return '&gt;';
    if (ch === '"') return '&quot;';
    return '&#39;';
  });
  const html = `<h2>Pendaftaran baru Persatuan Boxing Bogor</h2>
<p><b>Kode pendaftaran:</b> ${code}</p>
<p><b>Event:</b> ${safe(eventName)}</p>
<p><b>Tanggal:</b> ${safe(dateLabel)}</p>
<hr>
<p><b>Nama:</b> ${safe(d.name)}</p>
<p><b>NIK:</b> disimpan aman di dashboard/database (tidak dikirim melalui email)</p>
<p><b>Kategori:</b> ${safe(d.category)}</p>
<p><b>Asal:</b> ${safe(d.origin)}</p>
<p><b>Berat:</b> ${safe(d.weight)} kg</p>
<p><b>Jenis kelamin:</b> ${safe(d.gender)}</p>
<p><b>WhatsApp:</b> ${safe(d.whatsapp)}</p>
<p><b>Domisili:</b> ${safe(d.city)}</p>
<p><b>Rekor:</b> ${safe(d.record)}</p>
<p><b>Biaya:</b> Rp${Number(fee || 0).toLocaleString('id-ID')}</p>`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject: `Pendaftaran PBB baru — ${code}`, html }),
    signal: AbortSignal.timeout(10000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.id) throw new Error('EMAIL_PROVIDER_FAILED');
  return result.id;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (!sameOrigin(event)) return reply(403, { error: 'Asal permintaan tidak diizinkan.' });
  if (event.body && Buffer.byteLength(event.body, 'utf8') > 20000) return reply(413, { error: 'Data terlalu besar.' });
  const ip = event.headers?.['x-nf-client-connection-ip'] || 'unknown';
  const now = Date.now(), current = attempts.get(ip) || { count: 0, until: 0 };
  if (current.until > now) return reply(429, { error: 'Terlalu banyak permintaan. Coba lagi beberapa menit.' });
  let x;
  try { x = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Format permintaan tidak valid.' }); }
  if (String(x.website || '').trim()) return reply(200, { ok: true, message: 'Pendaftaran diteruskan.' });
  const { d, problems } = validate(x);
  if (problems.length) return reply(400, { error: 'Periksa kembali isian: ' + problems.join(', ') + '.' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return reply(503, { error: 'Penyimpanan pendaftaran belum dikonfigurasi. Silakan hubungi panitia.' });
  current.count++;
  if (current.count >= 6) { current.until = now + 10 * 60 * 1000; current.count = 0; }
  attempts.set(ip, current);

  let config;
  try {
    config = await loadRegistrationConfig();
  } catch (error) {
    if (error.message === 'REGISTRATION_CLOSED') return reply(403, { error: 'Pendaftaran sedang ditutup.' });
    return reply(503, { error: 'Konfigurasi pendaftaran belum tersedia. Silakan hubungi panitia.' });
  }
  if (!config.categories.includes(d.category)) {
    return reply(400, { error: 'Kategori pendaftaran tidak sesuai dengan pilihan event yang aktif.' });
  }

  const code = registrationCode();
  const { fee, title: eventName, date: eventDate } = config;
  let inserted;
  try {
    inserted = await supabaseInsert({
      registration_code: code,
      event_name: eventName,
      event_date: eventDate,
      fee,
      full_name: d.name,
      nik: d.nik,
      category: d.category,
      origin: d.origin,
      weight_kg: Number(d.weight),
      gender: d.gender,
      whatsapp: d.whatsapp,
      city: d.city,
      fight_record: d.record,
      status: 'submitted',
      consented_at: new Date().toISOString(),
      source: 'website',
      email_status: 'pending'
    });
  } catch (error) {
    if (error.message === 'REGISTRATION_CODE_CONFLICT') return reply(409, { error: 'Kode pendaftaran bertabrakan. Silakan kirim ulang formulir.' });
    if (error.message === 'DATABASE_NOT_CONFIGURED') return reply(503, { error: 'Penyimpanan pendaftaran belum dikonfigurasi.' });
    return reply(502, { error: 'Pendaftaran belum berhasil disimpan. Data Anda belum diterima; silakan coba kembali.' });
  }

  // Persistence is authoritative. Email failure never discards the registration.
  try {
    const deliveryId = await sendNotification(d, code, eventName, eventDate || '', fee);
    await updateEmailStatus(inserted.id, 'sent', deliveryId, null);
    return reply(200, { ok: true, saved: true, emailSent: true, ref: code, message: 'Pendaftaran berhasil disimpan dan notifikasi email dikirim.' });
  } catch (error) {
    const codeError = error.message === 'EMAIL_NOT_CONFIGURED' ? 'not_configured' : 'delivery_failed';
    await updateEmailStatus(inserted.id, 'failed', null, codeError).catch(() => {});
    return reply(200, { ok: true, saved: true, emailSent: false, ref: code, message: 'Pendaftaran berhasil disimpan. Notifikasi email akan perlu dikirim ulang oleh pengelola.' });
  }
}
