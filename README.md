# Vapi receptionist with Make

An AI receptionist that answers the phone, collects an appointment request and saves it to Google Sheets through Make.

We create and promote some listed voices and may earn rewards from their use. Independent project, not affiliated with Vapi, Make or ElevenLabs.

The caller hears that the team will confirm. The assistant never says an appointment is booked.

## Set it up

You need [Node.js 20 or later](https://nodejs.org), a Vapi account, a Make account and a Google Sheet. Vapi calls and AI voices cost money on your own accounts.

**1. Make the sheet.** Put these headings in the first row: `Saved at`, `Call ID`, `Name`, `Phone`, `Reason`, `Preferred time`.

**2. Import the scenario.** In Make, create a scenario, choose **Import blueprint** and pick `make-blueprint.json`.

- Open the first module and add a webhook. Under **API Key authentication**, add a long random key. Copy the webhook address.
- Open **Save the request**, connect Google and choose your sheet.
- Turn the scenario on and set it to run as soon as data arrives.

**3. Check it.** This sends one test request and confirms that a wrong key is refused.

```sh
export MAKE_WEBHOOK_URL=your_webhook_address
export MAKE_WEBHOOK_KEY=your_random_key
node check-webhook.mjs
```

**4. Give Vapi the key.** In the Vapi dashboard, open **Integrations**, then **Server Configuration**, and add a Bearer Token credential:

- Token: the same random key
- Header Name: `x-make-apikey`
- Include Bearer Prefix: off

Copy the credential's ID.

**5. Create the assistant.** The first command only shows it. The second creates it.

```sh
export VAPI_CREDENTIAL_ID=your_credential_id
node create-assistant.mjs
VAPI_API_KEY=your_key node create-assistant.mjs --create
```

Call it from the Vapi dashboard before you connect a phone number.

## Voice

The kit uses [Joseph](https://aivoicedb.com/voices/joseph) (`8fcyCHOzlKDlxh1InJSf`), measured at 177 words a minute, with `eleven_flash_v2_5`. Add the voice to your ElevenLabs account first. Voice Library voices need a paid ElevenLabs plan for API use.

To use another voice, set `ELEVENLABS_VOICE_ID` before you create the assistant. [Compare voices for receptionists](https://aivoicedb.com/guides/ai-receptionist-voice).

If your current assistant uses an older default voice such as Sarah or Jessica, ElevenLabs set a December 31, 2026 expiry date for it. [Find its replacement](https://aivoicedb.com/dec-31).

## What is tested

`npm test` checks that the assistant, the sheet columns and both answers fit together, using fake servers on your computer. The module names come from Make's published examples, but we have not run the blueprint in a live Make account. Step 3 tests yours. If something does not import, please open an issue. If a voice fails, see [how to fix a missing voice in Vapi](https://aivoicedb.com/errors/voice-not-found/vapi).

## Before real calls

- Tell callers they are speaking with an AI and, where the law asks for it, that the call is recorded.
- The sheet holds names and phone numbers. Share it only with people who need it. Do not use this kit for medical records.

MIT license.
