// Pendaftaran event PBB Boxing Series. Meneruskan data ke CONTACT_WEBHOOK_URL (HTTPS) jika sudah dikonfigurasi;
// jika belum, jujur mengembalikan 503 sehingga halaman menampilkan jalur WhatsApp. NIK tidak pernah ditulis ke log.
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }, body: JSON.stringify(body) });
const attempts = new Map();
const sameOrigin = event => { const origin = event.headers?.origin; if (!origin) return true; const host = event.headers?.host || event.headers?.['x-forwarded-host']; try { return new URL(origin).host === host; } catch { return false; } };
const digits = v => String(v ?? '').replace(/\D/g, '');
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function validate(x) {
  const d = {
    name: clean(x.name, 100), nik: digits(x.nik), category: clean(x.category, 60), origin: clean(x.origin, 120),
    weight: clean(x.weight, 8).replace(',', '.'), gender: clean(x.gender, 12), whatsapp: clean(x.whatsapp, 20).replace(/[\s-]/g, ''),
    city: clean(x.city, 60), record: clean(x.record, 300), ref: clean(x.ref, 16)
  };
  const w = Number(d.weight);
  const problems = [];
  if (!/^[\p{L}][\p{L}\s.'’-]{2,99}$/u.test(d.name)) problems.push('nama');
  if (!/^\d{16}$/.test(d.nik)) problems.push('NIK');
  if (!d.category) problems.push('kategori');
  if (d.origin.length < 2) problems.push('asal');
  if (!(Number.isFinite(w) && w >= 25 && w <= 200)) problems.push('berat badan');
  if (d.gender !== 'Laki-laki' && d.gender !== 'Perempuan') problems.push('jenis kelamin');
  if (!/^(?:\+?62|0)8\d{7,12}$/.test(d.whatsapp)) problems.push('nomor WhatsApp');
  if (d.city.length < 2) problems.push('kota');
  if (d.record.length < 2) problems.push('rekor bertanding');
  if (!/^PBB-[A-Z0-9]{6}$/.test(d.ref)) problems.push('kode');
  return { d, problems };
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (!sameOrigin(event)) return reply(403, { error: 'Asal permintaan tidak diizinkan.' });
  if (event.body && Buffer.byteLength(event.body, 'utf8') > 20000) return reply(413, { error: 'Data terlalu besar.' });
  const ip = event.headers?.['x-nf-client-connection-ip'] || 'unknown';
  const now = Date.now();
  const current = attempts.get(ip) || { count: 0, until: 0 };
  if (current.until > now) return reply(429, { error: 'Terlalu banyak permintaan. Coba lagi beberapa menit.' });
  let x;
  try { x = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Format permintaan tidak valid.' }); }
  if (String(x.website || '').trim()) return reply(200, { ok: true, message: 'Pendaftaran diteruskan.' }); // honeypot: diam-diam diabaikan
  const { d, problems } = validate(x);
  if (problems.length) return reply(400, { error: 'Periksa kembali isian: ' + problems.join(', ') + '.' });
  if (!process.env.CONTACT_WEBHOOK_URL) return reply(503, { error: 'Penerima data pendaftaran belum dikonfigurasi. Selesaikan pendaftaran lewat WhatsApp.' });
  let url;
  try { url = new URL(process.env.CONTACT_WEBHOOK_URL); if (url.protocol !== 'https:') throw Error(); } catch { return reply(503, { error: 'Konfigurasi penerima data tidak valid.' }); }
  current.count++; if (current.count >= 6) { current.until = now + 10 * 60 * 1000; current.count = 0; } attempts.set(ip, current);
  const fee = Number.isSafeInteger(Number(x.fee)) && Number(x.fee) > 0 && Number(x.fee) < 50000000 ? Number(x.fee) : null;
  try {
    const r = await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ type: 'event-registration', event: clean(x.event, 80), eventDate: clean(x.eventDate, 10), fee, ...d, receivedAt: new Date().toISOString() })
    });
    if (!r.ok) return reply(502, { error: 'Data belum berhasil diteruskan. Selesaikan pendaftaran lewat WhatsApp.' });
    return reply(200, { ok: true, ref: d.ref, message: 'Pendaftaran diteruskan ke panitia.' });
  } catch { return reply(502, { error: 'Penerima data tidak dapat dihubungi. Selesaikan pendaftaran lewat WhatsApp.' }); }
}
