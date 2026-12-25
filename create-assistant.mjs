#!/usr/bin/env node
// Shows the assistant it would create. Add --create to make it in your Vapi account.
import { readFileSync } from 'node:fs';

const { MAKE_WEBHOOK_URL, VAPI_CREDENTIAL_ID, VAPI_API_KEY, ELEVENLABS_VOICE_ID, VAPI_BASE_URL = 'https://api.vapi.ai' } = process.env;
const create = process.argv.includes('--create');
const missing = Object.entries({ MAKE_WEBHOOK_URL, VAPI_CREDENTIAL_ID, ...(create && { VAPI_API_KEY }) }).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`Set ${missing.join(' and ')} first.`);
  process.exit(2);
}
if (!/^https:\/\//.test(MAKE_WEBHOOK_URL)) {
  console.error('MAKE_WEBHOOK_URL must start with https://');
  process.exit(2);
}

const assistant = JSON.parse(readFileSync(new URL('./assistant.json', import.meta.url), 'utf8'));
Object.assign(assistant.model.tools[0].server, { url: MAKE_WEBHOOK_URL, credentialId: VAPI_CREDENTIAL_ID });
if (ELEVENLABS_VOICE_ID) assistant.voice.voiceId = ELEVENLABS_VOICE_ID;

if (!create) {
  console.log(JSON.stringify(assistant, null, 2));
  console.error('Nothing was created. Add --create to make this assistant.');
} else {
  const res = await fetch(`${VAPI_BASE_URL}/assistant`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${VAPI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(assistant),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Vapi returned ${res.status}: ${text.slice(0, 500)}`);
    process.exit(1);
  }
  console.log(`Created assistant ${JSON.parse(text).id} with voice ${assistant.voice.voiceId}`);
}
