# Apeiron — backend-connected energy base

The existing staged React/Three.js interface now reads from an authenticated local API and persistent SQLite database. All readings come from the home monitor: the clamp board, through the NILM pipeline gateway, over the authenticated ingestion API. There is no simulator and the app never makes up readings. Calculations are deterministic code.

## Start locally

Requires **Node.js 24.12+** (tested with 26.3.1) and npm.

```bash
npm ci
cd pipeline && uv sync && cd ..
npm run dev
```

Set `NILM_SERIAL=COM6` (in `.env`) for the live board, or `NILM_REPLAY=<file>` to play back a recorded session. `npm run dev` (also `npm run dev:nilm`) starts:

- API on 127.0.0.1:5183, on `.data/nilm.sqlite`
- the pipeline gateway, reading the board (or the recording) and sending readings to the API
- Vite frontend on 127.0.0.1:5182

Open **http://127.0.0.1:5182/**. Stop with Ctrl+C. Readings and devices stay in the database between runs.

The local development proxy injects an owner credential server-side. This is **not a production authentication/deployment setup**. Do not expose the Vite proxy to a LAN or the internet. The existing Vercel static deployment is not changed by these files.

## What to try

1. Open **Data & setup** to inspect all channels, provenance and freshness.
2. Select an appliance in the house. Observe its timestamp and measurement basis under monitor details.
3. Unplug the board. After 15 seconds the channels become stale and power displays unavailable, not zero. Plug it back in and readings recover.
4. Open **Understand usage** for a current ranking, known energy from the last 24 hours and stored time-series data.
5. Reload the browser or restart the server. Registered devices and reading history persist.

Physical channels are monitor-only. Buttons never switch real appliances.

## Backend and UI on their own

```bash
npm run server
# In another terminal:
npm run dev:ui
```

On a new database, this starts with no devices/readings and unknown battery capacity and source values. Register a gateway and channels using Data & setup or the documented API. The backend and UI never generate telemetry themselves; a hardware gateway must send it.

The owner token is generated in `.data/owner.key` (0600). Gateway tokens are returned once at registration, stored hashed, and scoped to their devices. Do not commit, upload or distribute `.data` or its credentials.

## API

| Route | Purpose |
|---|---|
| GET `/api/health` | Public local health check |
| POST `/api/v1/gateways` | Owner registers a gateway; returns one-time token |
| POST `/api/v1/devices` | Owner registers a channel |
| POST `/api/v1/readings` | Gateway-authenticated telemetry ingestion |
| GET `/api/v1/gateway/config` | Gateway reads its own channel configuration |
| GET `/api/v1/snapshot` | Owner reads readings and deterministic calculations |
| GET `/api/v1/history?device_id=mains` | Latest 180 stored readings |
| PUT `/api/v1/settings` | Explicit battery profile and current-rate assumptions |
| PATCH `/api/v1/devices/:id` | Change essential-load preference |
| DELETE `/api/v1/devices/:id` | Retire a channel; history is retained |
| POST `/api/v1/plans/preview` | Advisory target-duration calculation; no commands |
| GET `/api/v1/insights/context` | Evidence contract for future AI; recommendations empty |

See [hardware contract](docs/HARDWARE-CONTRACT.md) for JSON examples, energy units and timestamp/retry semantics. See [architecture](docs/ARCHITECTURE.md) for assumptions and boundaries.

## Reading and calculation rules

- Reported real watts take priority. Watts can be calculated from voltage, current and true power factor together. Current alone is not converted into assumed real power.
- Energy-only channels can contribute known Wh without pretending to provide instantaneous watts.
- Counter deltas take priority over trapezoidal power integration. Timestamps, resets, restarts, stale readings and gaps are handled explicitly.
- A whole-home aggregate is authoritative. It is never added to child appliance readings or NILM estimates. Without it, the UI labels demand as a monitored-appliance subtotal.
- Actual source and battery readings are separate from appliance consumption. No source/battery values are manufactured for a real installation.
- Costs use the **ECG tariff effective 1 April 2026** (PURC reckoner) by default, residential or non-residential, or a flat price the user enters. For E kWh a month: energy 1.9688 GHS/kWh up to 300 kWh and 2.6015 above (non-residential 1.7775 / 2.1649); 3 % street light and 2 % electrification levy on energy; service charge 2.13 at 30 kWh or less (lifeline) else 10.73 (non-residential 12.43); non-residential adds 5 % NHIL & GETFund and 15 % VAT on energy + service; lifeline refund 1.15479 GHS/kWh; each part rounded to the pesewa. `shared/calculations.ts` (`ecgBill`) matches every residential row of the reckoner to the pesewa (`tests/tariff.test.mjs`).
- A period is priced as its monthly equivalent, then scaled back: the last 24 hours' energy gives the day's cost, and a prepaid credit over N days becomes the kWh it buys under the tariff. It is an estimate of the bill, **not mixed-source accounting**.
- Backup estimates use battery charge and the configured capacity/reserve/efficiency/power limit. They assume steady load and no solar. There is no learned load forecast or budget optimizer.
- Future inferred appliance readings include their parent and model version, with optional confidence. They are labelled estimates and excluded from reliable backup planning. No NILM model is supplied.
- No AI recommendation or insight provider is implemented. A future provider consumes validated context; numeric calculations stay in code and physical command execution stays separate.

## Tests and build

```bash
npm test
npm run build
```

The test suite covers current-only inputs, true-power calculation, integration/counters, resets/reboots, idempotent retries, out-of-order frames, strict validation, gateway scoping, real zero versus unknown/stale, aggregate double-count prevention, persistence, advisory planning, mixed provenance, and disabled control. Readings carry `measured` or `inferred` provenance only.

The pinned Vite tooling was updated to remove inherited audit findings; npm audit reported zero known vulnerabilities at implementation time. The Three.js production bundle is still large; performance work remains before a broad production rollout.

## What is still unbuilt

Actual meter electronics/drivers, waveform collection, MQTT/Modbus adapters, NILM inference, relay switching, calibrated accuracy, real battery characterization, generator fuel modelling, forecasting, AI recommendations, multi-home tenancy, production user login/session management, token rotation/revocation, operational rate limiting, database retention/backups, and remote deployment. These are explicit boundaries, not claimed capabilities.
