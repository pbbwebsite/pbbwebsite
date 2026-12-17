// Private participant status lookup. Requires both the registration code and
// the WhatsApp number submitted with the registration; never exposes NIK or other PII.
const attempts = new Map();
const reply = (statusCode, body) => ({
  statusCode,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  },
  body: JSON.stringify(body)
});
const clean = (value, max) => String(value ?? '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, max);
const normalizePhone = value => String(value ?? '').replace(/[^0-9]/g, '');

function sameOrigin(event) {
  const origin = event.headers?.origin;
  if (!origin) return true;
  const host = event.headers?.host || event.headers?.['x-forwarded-host'];
  try { return new URL(origin).host === host; } catch { return false; }
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (!sameOrigin(event)) return reply(403, { error: 'Asal permintaan tidak diizinkan.' });
  if (event.body && Buffer.byteLength(event.body, 'utf8') > 2000) return reply(413, { error: 'Permintaan terlalu besar.' });

  const ip = event.headers?.['x-nf-client-connection-ip'] || 'unknown';
  const now = Date.now();
  const attempt = attempts.get(ip) || { count: 0, until: 0 };
  if (attempt.until > now) return reply(429, { error: 'Terlalu banyak percobaan. Coba lagi dalam 10 menit.' });

  let input;
  try { input = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Format permintaan tidak valid.' }); }
  const registrationCode = clean(input.code, 16).toUpperCase();
  const whatsapp = normalizePhone(input.whatsapp);
  if (!/^PBB-[A-Z0-9]{6}$/.test(registrationCode) || !/^0?628?\d{7,13}$/.test(whatsapp) && !/^08\d{7,12}$/.test(whatsapp) && !/^628\d{7,12}$/.test(whatsapp)) {
    return reply(400, { error: 'Masukkan kode pendaftaran dan nomor WhatsApp yang valid.' });
  }

  attempt.count += 1;
  if (attempt.count >= 6) { attempt.count = 0; attempt.until = now + 10 * 60 * 1000; }
  attempts.set(ip, attempt);

  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return reply(503, { error: 'Layanan cek status belum tersedia. Hubungi panitia PBB.' });

  const phoneVariants = whatsapp.startsWith('08')
    ? [whatsapp, '62' + whatsapp.slice(1), '+62' + whatsapp.slice(1)]
    : [whatsapp, '0' + whatsapp.slice(2), '+' + whatsapp];
  const query = new URLSearchParams({
    select: 'registration_code,event_name,event_date,fee,full_name,category,status,created_at',
    registration_code: 'eq.' + registrationCode,
    whatsapp: 'in.(' + phoneVariants.join(',') + ')',
    limit: '1'
  });
  try {
    const response = await fetch(`${base.replace(/\/$/, '')}/rest/v1/event_registrations?${query}`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('LOOKUP_FAILED');
    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.length) {
      return reply(404, { error: 'Data tidak ditemukan. Periksa kembali kode pendaftaran dan nomor WhatsApp.' });
    }
    const row = rows[0];
    const labels = {
      submitted: 'Menunggu verifikasi panitia',
      under_review: 'Sedang ditinjau panitia',
      approved: 'Pendaftaran disetujui',
      rejected: 'Pendaftaran belum disetujui',
      cancelled: 'Pendaftaran dibatalkan'
    };
    return reply(200, {
      ok: true,
      registration: {
        code: row.registration_code,
        event: row.event_name,
        eventDate: row.event_date,
        fee: row.fee,
        name: row.full_name,
        category: row.category,
        status: row.status,
        statusLabel: labels[row.status] || 'Status belum tersedia',
        submittedAt: row.created_at
      }
    });
  } catch {
    return reply(502, { error: 'Status belum dapat diperiksa. Silakan coba beberapa saat lagi.' });
  }
}
