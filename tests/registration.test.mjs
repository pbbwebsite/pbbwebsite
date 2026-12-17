import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const read = f => readFile(new URL('../' + f, import.meta.url), 'utf8');
const pages = async () => (await readdir(new URL('../', import.meta.url))).filter(f => f.endsWith('.html'));

test('tema putih-merah: latar putih, teks merah, kontras terjaga, tanpa mode gelap', async () => {
  const css = await read('assets/css/style.css');
  assert.match(css, /--onyx:#ffffff/);
  assert.match(css, /--red:#c0272d/);
  assert.match(css, /color-scheme:light/);
  assert.doesNotMatch(css, /color-scheme:dark/);
  assert.doesNotMatch(css, /#0b0a0a/);
  for (const page of await pages()) {
    const html = await read(page);
    assert.doesNotMatch(html, /name="color-scheme" content="dark"/, page);
    assert.doesNotMatch(html, /theme-color" content="#0b0a0a/, page);
  }
});

test('mesin 3D gelap tidak lagi dimuat; konten bisa diseleksi (tanpa pointer-events:none global)', async () => {
  for (const page of await pages()) {
    const html = await read(page);
    assert.doesNotMatch(html, /three(\.min)?\.js|kinetic\.js|boxing-canvas-container/i, page);
  }
  const css = await read('assets/css/style.css');
  assert.doesNotMatch(css, /\.site-header,main,\.site-footer\{pointer-events:none\}/);
});

test('menu seluler menutupi seluruh layar dan mengunci scroll', async () => {
  const css = await read('assets/css/style.css');
  assert.match(css, /\.nav\{display:flex;visibility:hidden[^}]*position:fixed;inset:0/);
  assert.match(css, /html\.menu-open/);
  const app = await read('assets/js/app.js');
  assert.match(app, /menu-open/);
  assert.match(app, /Escape/);
});

test('halaman daftar memuat kolom persis sesuai permintaan dan urutannya', async () => {
  const html = await read('contact.html');
  const order = ['name="name"', 'name="nik"', 'name="category"', 'name="origin"', 'name="weight"', 'name="gender"', 'name="whatsapp"', 'name="city"', 'name="record"'];
  let last = -1;
  for (const key of order) { const i = html.indexOf(key); assert.ok(i > last, `${key} harus ada dan berurutan`); last = i; }
  assert.match(html, /Nama lengkap/); assert.match(html, /NIK/); assert.match(html, /Asal universitas \/ sekolah \/ camp/);
  assert.match(html, /Berat badan/); assert.match(html, /Jenis kelamin/); assert.match(html, /Nomor WA aktif/);
  assert.match(html, /Domisili kota/); assert.match(html, /Rekor bertanding/);
  assert.match(html, /Rp350\.000/); assert.match(html, /085863609503/); assert.match(html, /Alfis Septian Salim/);
  assert.match(html, /20 Maret 2027/); assert.match(html, /Zoom Sport/); assert.match(html, /Sukasari/);
  assert.match(html, /class="hp-field"/, 'honeypot');
});

test('data konten: event Maret 2027 tampil pertama, Halloween ditandai selesai, biaya 350000', async () => {
  const d = JSON.parse(await read('data/content.json'));
  assert.equal(d.site.regFee, '350000');
  assert.equal(d.site.regPayNumber, '085863609503');
  assert.equal(d.site.regPayName, 'Alfis Septian Salim');
  assert.equal(d.site.regDate, '2027-03-20');
  const march = d.events.find(e => e.date === '2027-03-20');
  assert.ok(march && march.active !== false && march.order === 1);
  const halloween = d.events.find(e => e.id === 'pbb-boxing-series-halloween');
  assert.equal(halloween.status, 'Selesai');
  assert.equal(halloween.registrationUrl, '');
});

test('CMS API mengizinkan kolom pendaftaran dan admin menampilkannya', async () => {
  const api = await read('netlify/functions/cms-api.mjs'), admin = await read('admin/admin.js');
  const d = JSON.parse(await read('data/content.json'));
  for (const k of Object.keys(d.site).filter(k => k.startsWith('reg'))) {
    assert.ok(api.includes(`'${k}'`), `cms-api whitelist ${k}`);
    assert.ok(admin.includes(`'${k}'`), `admin field ${k}`);
  }
});

const good = { name: 'Muhamad Irwan', nik: '3201010101010001', category: 'Mahasiswa', origin: 'IPB University', weight: '62,5', gender: 'Laki-laki', whatsapp: '0812-3456-7890', city: 'Kota Bogor', record: 'Belum pernah bertanding', ref: 'PBB-ABC234' };

test('register.mjs: validasi menerima data benar dan menolak data salah', async () => {
  const { validate } = await import('../netlify/functions/register.mjs');
  assert.deepEqual(validate(good).problems, []);
  assert.equal(validate(good).d.weight, '62.5');
  assert.equal(validate(good).d.whatsapp, '081234567890');
  for (const [k, v] of [['nik', '12345'], ['nik', '320101010101000a'], ['weight', '5'], ['weight', 'abc'], ['gender', 'Lainnya'], ['whatsapp', '12345'], ['name', 'A'], ['category', ''], ['origin', '']]) {
    assert.ok(validate({ ...good, [k]: v }).problems.length > 0, `${k}=${v} harus ditolak`);
  }
});

test('register.mjs: tidak mengaku sukses tanpa penerima, menolak lintas-origin, honeypot diam-diam', async () => {
  delete process.env.CONTACT_WEBHOOK_URL;
  const { handler } = await import('../netlify/functions/register.mjs');
  const base = { httpMethod: 'POST', headers: { host: 'pbb.example', origin: 'https://pbb.example' } };
  const noReceiver = await handler({ ...base, body: JSON.stringify(good) });
  assert.equal(noReceiver.statusCode, 503);
  assert.equal((await handler({ ...base, headers: { host: 'pbb.example', origin: 'https://evil.example' }, body: JSON.stringify(good) })).statusCode, 403);
  assert.equal((await handler({ ...base, body: JSON.stringify({ ...good, nik: '1' }) })).statusCode, 400);
  assert.equal((await handler({ ...base, body: JSON.stringify({ ...good, website: 'spam' }) })).statusCode, 200);
  assert.equal((await handler({ ...base, httpMethod: 'GET' })).statusCode, 405);
  assert.doesNotMatch(noReceiver.body, /3201010101010001/, 'NIK tidak boleh dipantulkan di respons');
});

test('register.mjs: persists in Supabase and sends email notification', async () => {
  process.env.SUPABASE_URL = 'https://pbb-project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  process.env.RESEND_API_KEY = 'test-key';
  process.env.REGISTRATION_EMAIL_FROM = 'PBB <verified@example.com>';
  process.env.REGISTRATION_EMAIL_TO = 'acapa9780@gmail.com';
  process.env.DEPLOY_URL = 'https://pbb.example';
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), method: init && init.method, body });
    if (String(url).endsWith('/data/content.json')) return { ok: true, json: async () => ({ site: { regOpen: true, regTitle: 'PBB Boxing Series', regDate: '2027-03-20', regFee: '350000', regCategories: 'Pelajar (SMP/SMA)\nMahasiswa\nUmum / Camp' } }) };
    if (String(url).includes('/rest/v1/event_registrations') && init.method === 'POST') return { ok: true, json: async () => [{ id: 'row-1' }] };
    if (String(url).includes('/rest/v1/event_registrations') && init.method === 'PATCH') return { ok: true };
    if (String(url).includes('api.resend.com/emails')) return { ok: true, json: async () => ({ id: 'email-1' }) };
    throw new Error('Unexpected URL');
  };
  try {
    const { handler } = await import('../netlify/functions/register.mjs');
    const response = await handler({ httpMethod: 'POST', headers: { host: 'pbb.example', origin: 'https://pbb.example', 'x-nf-client-connection-ip': '8.8.4.4' }, body: JSON.stringify({ ...good, event: 'PBB Boxing Series', eventDate: '2027-03-20', fee: 350000 }) });
    assert.equal(response.statusCode, 200);
    const result = JSON.parse(response.body);
    assert.equal(result.saved, true);
    assert.equal(result.emailSent, true);
    const row = calls.find(x => x.method === 'POST' && x.url.includes('/rest/v1/event_registrations'));
    const mail = calls.find(x => x.url.includes('api.resend.com/emails'));
    assert.equal(row.body.nik, good.nik);
    assert.equal(mail.body.to[0], 'acapa9780@gmail.com');
    assert.ok(!mail.body.html.includes(good.nik), 'NIK tidak boleh ikut email');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.REGISTRATION_EMAIL_FROM;
    delete process.env.REGISTRATION_EMAIL_TO;
    delete process.env.DEPLOY_URL;
  }
});

test('register.js: aturan klien konsisten dengan server dan form tidak dikirim ganda', async () => {
  const src = await read('assets/js/register.js');
  assert.match(src, /dataset\.submitting === '1'/);
  assert.match(src, /delete form\.dataset\.submitting/);
  assert.match(src, /wa\.me\//);
  assert.doesNotMatch(src, /localStorage/);
  assert.match(src, /delete d\.nik/, 'NIK tidak ikut draf sesi');
  const app = await read('assets/js/app.js');
  assert.match(app, /initRegistration/);
});
