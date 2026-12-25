#!/usr/bin/env node
// Sends one sample request to your Make webhook and checks the answer Vapi will get.
import { randomUUID } from 'node:crypto';

export const samplePayload = (id = `call_test_${randomUUID().slice(0, 8)}`) => ({
  message: {
    type: 'tool-calls',
    toolCallList: [
      {
        id,
        type: 'function',
        function: {
          name: 'requestAppointment',
          arguments: { name: 'Test Caller', phone: '+1 555 010 0199', reason: 'Checking the setup', preferredTime: 'Tuesday morning' },
        },
      },
    ],
  },
});

/** Returns what is wrong with a webhook answer, or null when Vapi can use it. */
export function problem(status, body, id) {
  if (status !== 200) return `Make answered ${status}. Vapi needs 200.`;
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return `Make answered "${body.slice(0, 80)}", not JSON. Check that the scenario is on and ends with a Webhook response.`;
  }
  const entry = Array.isArray(data?.results) ? data.results.find((r) => r?.toolCallId === id) : null;
  if (!entry) return 'The answer has no result for this toolCallId.';
  if (typeof entry.error === 'string') return `The scenario ran but reported: ${entry.error}`;
  if (typeof entry.result !== 'string') return 'The result must be plain text.';
  return null;
}

if (process.argv[1]?.endsWith('check-webhook.mjs')) {
  const { MAKE_WEBHOOK_URL: url, MAKE_WEBHOOK_KEY: key } = process.env;
  if (!url || !key) {
    console.error('Set MAKE_WEBHOOK_URL and MAKE_WEBHOOK_KEY first.');
    process.exit(2);
  }
  const payload = samplePayload();
  const send = (headers) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
  try {
    const open = await send({ 'x-make-apikey': 'wrong-key' });
    if (open.ok) {
      console.error('Your webhook accepts a wrong key. Add API key authentication in the webhook settings.');
      process.exit(1);
    }
    const started = Date.now();
    const res = await send({ 'x-make-apikey': key });
    const wrong = problem(res.status, await res.text(), payload.message.toolCallList[0].id);
    if (wrong) throw new Error(wrong);
    console.log(`Works. Make answered in ${((Date.now() - started) / 1000).toFixed(1)} seconds. Delete the test row from your sheet.`);
  } catch (err) {
    console.error(err.name === 'TimeoutError' ? 'Make did not answer within 20 seconds.' : err.message);
    process.exit(1);
  }
}
