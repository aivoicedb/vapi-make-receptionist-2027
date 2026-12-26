// Runs on this computer only. No Vapi, Make or ElevenLabs account needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { problem, samplePayload } from './check-webhook.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const assistant = read('./assistant.json');
const [webhook, sheet, success] = read('./make-blueprint.json').flow;
const failure = sheet.onerror[0];

// Fills in {{1.a.b[].c}} the way Make does: [] takes the first item.
const fill = (template, payload) =>
  template.replace(/\{\{1\.([^}]+)\}\}/g, (_, path) =>
    path.split('.').reduce((v, key) => (key.endsWith('[]') ? v?.[key.slice(0, -2)]?.[0] : v?.[key]), payload) ?? '');

function run(script, args = [], env = {}) {
  const { VAPI_API_KEY, MAKE_WEBHOOK_URL, MAKE_WEBHOOK_KEY, VAPI_CREDENTIAL_ID, ELEVENLABS_VOICE_ID, ...clean } = process.env;
  return new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], { env: { ...clean, ...env } });
    let out = '', err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => done({ code, out, err }));
  });
}
async function serve(t, handler) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => handler(req, res, JSON.parse(body)));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

test('The sheet gets every field the assistant collects', () => {
  const payload = samplePayload('call_1');
  const args = payload.message.toolCallList[0].function.arguments;
  const row = Object.values(sheet.mapper.values).slice(1).map((v) => fill(v, payload));
  assert.deepEqual(row, ['call_1', args.name, args.phone, args.reason, args.preferredTime]);
  const fields = assistant.model.tools[0].function.parameters;
  assert.deepEqual(Object.keys(args), Object.keys(fields.properties));
  assert.deepEqual(fields.required, Object.keys(fields.properties));
});

test('Both answers fit what Vapi expects', () => {
  const payload = samplePayload('call_2');
  assert.equal(problem(200, fill(success.mapper.body, payload), 'call_2'), null);
  assert.match(problem(200, fill(failure.mapper.body, payload), 'call_2'), /not saved/);
  for (const m of [success, failure]) {
    assert.equal(m.mapper.status, '200');
    assert.ok(!/arguments/.test(m.mapper.body), 'caller text must stay out of the JSON answer');
  }
});

test('Caller text cannot run as a spreadsheet formula', () => assert.equal(sheet.mapper.valueInputOption, 'RAW'));

test('The files hold no account details', () => {
  assert.equal(assistant.model.tools[0].server.url, '');
  assert.equal(assistant.model.tools[0].server.credentialId, '');
  assert.deepEqual([sheet.parameters, sheet.mapper.spreadsheetId], [{}, '']);
  assert.equal(webhook.parameters.hook, undefined);
});

test('The checker accepts a good webhook and explains bad ones', async (t) => {
  let mode = 'good';
  const url = await serve(t, (req, res, body) => {
    if (mode !== 'open' && req.headers['x-make-apikey'] !== 'right') return res.writeHead(401).end('Unauthorized');
    res.end(mode === 'accepted' ? 'Accepted' : fill(success.mapper.body, body));
  });
  const env = { MAKE_WEBHOOK_URL: url, MAKE_WEBHOOK_KEY: 'right' };
  const good = await run('./check-webhook.mjs', [], env);
  assert.equal(good.code, 0, good.err);
  mode = 'accepted';
  assert.match((await run('./check-webhook.mjs', [], env)).err, /not JSON/);
  mode = 'open';
  assert.match((await run('./check-webhook.mjs', [], env)).err, /accepts a wrong key/);
});

test('Nothing is created without --create', async (t) => {
  const seen = [];
  const base = await serve(t, (req, res, body) => {
    seen.push({ url: req.url, auth: req.headers.authorization, body });
    res.writeHead(201).end('{"id":"asst_1"}');
  });
  const env = { MAKE_WEBHOOK_URL: 'https://hook.example.com/x', VAPI_CREDENTIAL_ID: 'cred_1', VAPI_API_KEY: 'fake', VAPI_BASE_URL: base };
  const dry = await run('./create-assistant.mjs', [], env);
  assert.equal(JSON.parse(dry.out).model.tools[0].server.credentialId, 'cred_1');
  assert.equal(seen.length, 0);
  const real = await run('./create-assistant.mjs', ['--create'], { ...env, ELEVENLABS_VOICE_ID: 'l7kNoIfnJKPg7779LI2t' });
  assert.match(real.out, /asst_1/);
  assert.equal(seen[0].url, '/assistant');
  assert.equal(seen[0].body.voice.voiceId, 'l7kNoIfnJKPg7779LI2t');
  assert.match((await run('./create-assistant.mjs')).err, /Set MAKE_WEBHOOK_URL/);
});

test('Creating an assistant fails cleanly', async (t) => {
  const env = { MAKE_WEBHOOK_URL: 'https://hook.example/x', VAPI_CREDENTIAL_ID: 'cred', VAPI_API_KEY: 'key' };
  const typo = await run('./create-assistant.mjs', ['--crate'], env);
  assert.equal(typo.code, 2);
  assert.match(typo.err, /Unknown option --crate/);
  const offline = await run('./create-assistant.mjs', ['--create'], { ...env, VAPI_BASE_URL: 'http://127.0.0.1:1' });
  assert.equal(offline.code, 1);
  assert.match(offline.err, /^Could not reach Vapi/);
  const url = await serve(t, (req, res) => res.end('<html>'));
  const odd = await run('./create-assistant.mjs', ['--create'], { ...env, VAPI_BASE_URL: url });
  assert.equal(odd.code, 1);
  assert.match(odd.err, /^Vapi did not return an assistant ID/);
});
