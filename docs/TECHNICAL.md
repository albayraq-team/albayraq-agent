# Albayraq — technical description

**Track:** Small & Medium Businesses · **Live:** https://albayraq-robotics-studio-0v67.onrender.com

## 1. Architecture

One Node.js service (Express API + React/Vite web app, TypeScript end to end), hosted on Render.
The agent is a server-side loop in `agent/`; every run keeps a trace of each decision, what it was
based on, which tool it called and what came back. Steps are streamed to the browser as they happen.
Two users share the same agent: a **shop owner** quoting a customer (main user, SMB track, 45–60 min by hand today) and a
**builder** (student, hobbyist, parent) designing their own robot, often through a shop's link.

```
 owner's request (Jordanian Arabic / English)
   │
   ▼  1 UNDERSTAND   rules (dialect keywords, spoken numbers, currencies) + LLM intake
   │                 → robot type or electronics project + its functions, budget JOD, out-of-scope / harmful?
   │                 → no budget: ask, offering the project's typical budget as one click; nothing to go on: ask
   ▼  2 PLAN         subsystems for the robot type, budget split by role weight
   ▼  3 SEARCH       Tool 1 per part: Mouser API (price, stock, datasheet), exchange-rate API, market
   │                 estimate; quotes a live in-stock price within 30 % of the estimate; search links
   │                 at the 5 proposal stores (Mikroelektron, Waslleh, Temu, Alibaba, Amazon)
   ▼  4 FIT BUDGET   downgrades the least critical parts first; never trades a compatibility
   │                 failure for money; flags any remaining overage
   ▼  5 CHECK & FIX  voltage, current, logic level, regulator dropout, pins/ADC, servo driver
   │                 type, multirotor frame/prop/ESC rules, budget → swaps one part at a time,
   │                 re-prices it, re-checks (power first)
   ▼  6 DESIGN       pin allocation → wiring (schematic + pictorial) → starter code from the same
   │                 pin map → printable chassis + 3-D model → build guide adapted to the builder
   ▼  7 ■ HUMAN APPROVAL   owner sees parts, prices, links, total vs budget, every check;
   │                       can edit quantity/store/part (re-checked), approve or reject
   ▼  8 ACT & VERIFY  Tool 2 builds the quote package (CSV, SVG, code, STL, HTML report, ZIP),
                      then re-opens it and verifies counts, totals, CRCs, pins and geometry
```

## 2. Tools

| Tool | Type | What it returns |
|---|---|---|
| **Mouser Search API** | external, official, key-based | live unit price (USD), stock, product link, datasheet link |
| **Exchange-rate API** (open.er-api.com) | external, no key | current USD→JOD rate (falls back to the 0.709 peg) |
| **Store search links** | external links | a search page per part at Mikroelektron, Waslleh, Temu, Alibaba and Amazon, so the owner checks local stock in one click |
| **Fallback LLM** (Groq or any OpenAI-compatible API) | external, key-based | answers the intake when Gemini is down; Gemini is retried once on a temporary error and paused for a minute after three failures; answers are remembered per request |
| **Compatibility & design engine** | internal | pass/warn/fail checks with fixes, wiring, code, chassis |
| **Quote & design exporter** | internal action | the quote package, written only after approval, then verified |

Every external call has a timeout and a fallback, so a failing service never stops a quote; the
trace and the parts list say which prices are live and which are estimates.

## 3. Language models and why

**Model:** Google **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`), used for request intake with a
strict JSON schema and temperature 0. If Google retires a model name, the agent falls back through a
short list of current Flash models and uses the first that answers (`GEMINI_MODEL` overrides it).

**Second model:** **Groq** running **Llama 3.3 70B** (`llama-3.3-70b-versatile`), called through its
OpenAI-compatible API when Gemini fails, times out or hits its rate limit, with the same prompt and JSON check.

**Why:** it reads Jordanian Arabic and mixed Arabic/English well; it supports schema-constrained JSON,
so its output can only be one of our robot types and part roles; it is the fastest and cheapest current Gemini model, which suits a short classification step;
it has a free tier for the prototype. **Groq** answers in well under a second, has a free tier,
and its OpenAI-compatible API lets a shop switch provider by changing one setting; two companies means one outage never stops quoting. **The LLM never sets prices, numbers
or pass/fail results** — the deterministic engine does, so quotes are repeatable and checkable.
The LLM's job is understanding requests the rules have not seen (e.g. "a robot that feeds my cat
while I'm away" → delivery robot + servo; "a robot that waters my plants" → mobile base + pump), refusing out-of-scope requests, and filling a missing budget only
when the customer actually stated one. Without a key the rule engine still runs end to end.

## 4. Human approval point

After the checks and design, the run stops with status `awaiting_approval`. The owner sees the
full parts list, unit prices, store links, live/estimate labels, total vs. budget, every check and
warning, the wiring, the code and the 3-D chassis. The owner can change quantities, switch store
per part, swap or remove parts (all re-checked), then **Approve** or **Reject**. Export endpoints
return `403` until approval; rejection closes the quote with nothing exported. The agent never
orders, pays or contacts anyone.

## 5. What worked and what didn't

**Worked**
- Any electronics project, not only robots: requests are split into functions (sense gas, show a reading, switch a lock…) mapped to parts; dependencies are added automatically (a 12 V lock brings a relay, 12 V adapter and 5 V buck; Wi-Fi brings an ESP32; two serial modules bring a board with two UARTs).
- Enclosures for electronics projects: a printed box and lid sized to the parts, with openings placed by what each part must see, sense or be touched, cable and USB holes, vents, corner screw posts, and the same mesh, bed-fit and hole checks.
- Open catalog: parts the request names outside the 188 verified modules are added as *specs not verified*, with a guessed interface (datasheet table or Gemini), a Mouser datasheet link when found, a warning check and an unverified badge; I²C address clashes are detected with the jumper that fixes each.
- Dialect intake: 29 Jordanian-Arabic scenarios + 14 unseen inputs pass end to end (`npm run test:agent`), and a 364-request corpus with an automatic judge (`scripts/test-corpus.ts`). Six of its 40-request sets were written before seeing the agent's answers: rules alone first scored 65 %, 58 %, 50 %, 43 %, 53 % and 50 %; after fixing the general patterns all pass. A missing budget gets one question with the project's typical budget as a one-click answer; only off-topic and harmful requests are not built.
- Wi-Fi and Bluetooth are board features: the agent picks a board that has them (an ESP32 costs less than a Nano plus an HC-05) and drops a redundant radio module.
- Generated firmware for 337 corpus requests passes a compile check across Uno, Nano, ESP32, Pico W and STM32 (`scripts/test-firmware.ts`).
- Pictures: WebGL 3-D view with a depth buffer and real edges, and an 1800 × 1200 PNG rendered on the server with a z-buffer and 2× anti-aliasing.
- Automatic fixes, e.g. swapping a 4×AA pack for 2×18650 when the 5 V regulator would drop out; one fix per round, power first, stopped oscillation.
- Live Mouser prices and stock, and the live USD→JOD rate.
- Time: each quote shows how long the agent took (well under a second offline, seconds with Gemini and live prices) next to the 45–60 minutes it takes by hand.
- No personal data: no accounts, and the quote's reference field ("order 14") replaces a customer name.
- Pin-level wiring drawn two ways (schematic + picture of the real modules), code from the same pin map, the chassis three ways (STL to print, DXF to laser-cut, OpenSCAD to edit), build guide adapted to experience, soldering iron and age.
- Engineering check on every chassis: watertight mesh, printer-bed fit (long decks split with a splice plate), hole clearances, mass and balance point, weight on the driven wheels, steepest ramp, top speed, line/ultrasonic sensor heights, sumo class size. Motors are mounted the way they really fit (TT on L-brackets, round gearmotors across the robot in ring clamps).
- Package verification after export: file count, CRC, totals, STL read back like a slicer (closed, outward normals), DXF cuts read back, OpenSCAD parts and parameters, pins vs wiring, wires drawn, guide steps.

**Didn't work / limits**
- The five proposal stores: Jordanian sites block automated reading and Temu, Alibaba and Amazon have no public price API, so they appear as search links; prices are live from Mouser or a labelled market estimate. DigiKey and Farnell were tried, but their developer sign-up did not work for us. A shop's own price-list import is the next step.
- Our first model, `gemini-2.5-flash`, was closed to new users mid-build; fixed with the model fallback list.
- Specs come from our curated catalog (188 modules), not parsed from datasheets; board sizes and hole patterns follow the makers' drawings where published, typical module sizes otherwise; masses and motor torques are typical values.
- The rules understand what they have vocabulary for; truly new wording depends on Gemini being reachable. Without a Gemini key, a request with nothing recognisable gets one question instead of a quote.
- No database: runs live in memory and a restart clears them. Phase 1 planned Next.js + FastAPI; we built one TypeScript service to ship faster.

## 6. Monthly cost

| Item | Prototype (now) | One small shop in production |
|---|---|---|
| Hosting (Render) | JD 0 (free plan, sleeps when idle) | ≈ JD 5 (Starter instance, always on, USD 7) |
| Gemini 3.5 Flash-Lite | JD 0 (free tier) | ≈ JD 0.4 per 1,000 quotes (≈ 700 input + 150 output tokens each; USD 0.30 / 2.50 per million tokens) |
| Groq Llama 3.3 70B (backup only) | JD 0 (free tier) | ≈ JD 0.4 per 1,000 quotes it handles (USD 0.59 / 0.79 per million tokens); used only when Gemini is down |
| Mouser API, exchange-rate API | JD 0 | JD 0 (free) |
| **Total** | **JD 0** | **≈ JD 5–6 per month** |

## 7. From the proposal to the build

| Proposal promise | In the build |
|---|---|
| Understands requests in Jordanian Arabic | Dialect rules + Gemini, Groq as a second model; 364-request test corpus |
| Compatible parts within the budget | Budget fitting, then checks with automatic fixes |
| Asks when something is missing | No budget → one question with a one-click typical budget |
| Compares the five stores | Search links at Mikroelektron, Waslleh, Temu, Alibaba and Amazon for each part; live Mouser or labelled market price |
| Human approval before any action | Run stops at `awaiting_approval`; exports return `403` until approved |
| Saves the owner time | Each quote shows its own time against 45–60 min by hand |
| Never collects personal data | No accounts; a quote reference field instead of a customer name (see `docs/DATA.md`) |
