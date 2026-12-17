import test from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../netlify/functions/registration-status.mjs';

const baseEvent = {
  httpMethod: 'POST',
  headers: {
    host: 'pbb.example',
    origin: 'https://pbb.example',
    'x-nf-client-connection-ip': 'test-registration-status-privacy'
  },
  body: JSON.stringify({ code: 'PBB-ABC12345', whatsapp: '081234567890' })
};

test('registration status rejects unsupported methods and cross-origin requests', async () => {
  assert.equal((await handler({ ...baseEvent, httpMethod: 'GET' })).statusCode, 405);
  assert.equal((await handler({
    ...baseEvent,
    headers: { ...baseEvent.headers, origin: 'https://attacker.example' }
  })).statusCode, 403);
});

test('registration status validates the lookup inputs before contacting Supabase', async () => {
  assert.equal((await handler({ ...baseEvent, body: '{' })).statusCode, 400);
  assert.equal((await handler({
    ...baseEvent,
    body: JSON.stringify({ code: 'invalid', whatsapp: '081234567890' })
  })).statusCode, 400);
});

test('registration status returns limited fields and never exposes NIK or full WhatsApp', async () => {
  process.env.SUPABASE_URL = 'https://pbb-project.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = new URL(String(url));
    return {
      ok: true,
      json: async () => [{
        registration_code: 'PBB-ABC12345',
        event_name: 'PBB Boxing Series',
        event_date: '2027-03-20',
        fee: 350000,
        full_name: 'Muhamad Irwan',
        category: 'Mahasiswa',
        status: 'submitted',
        created_at: '2026-12-18T00:00:00.000Z',
        nik: '3201010101010001',
        whatsapp: '081234567890'
      }]
    };
  };
  try {
    const response = await handler(baseEvent);
    assert.equal(response.statusCode, 200);
    const body = JSON.parse(response.body);
    assert.equal(body.ok, true);
    assert.equal(body.registration.code, 'PBB-ABC12345');
    assert.equal(body.registration.statusLabel, 'Menunggu verifikasi panitia');
    assert.doesNotMatch(response.body, /3201010101010001/);
    assert.doesNotMatch(response.body, /081234567890/);
    assert.ok(!requestedUrl.searchParams.get('select').includes('nik'));
    assert.ok(!requestedUrl.searchParams.get('select').includes('whatsapp'));
    assert.equal(response.headers['cache-control'], 'no-store, max-age=0');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});
