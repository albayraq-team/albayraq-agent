<p align="center">
  <img src="docs/images/banner.jpg" alt="Albayraq · البيرق — AI robotics quoting agent" width="100%">
</p>

<p align="center">
  <a href="https://albayraq-robotics-studio-0v67.onrender.com"><img src="https://img.shields.io/badge/Live%20demo-Open%20Albayraq-FFCF94?style=for-the-badge&labelColor=18070E" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/Track-SMB-B8325E?style=for-the-badge&labelColor=18070E" alt="Track: SMB">
  <img src="https://img.shields.io/badge/Human%20approval-built%20in-69DB7C?style=for-the-badge&labelColor=18070E" alt="Human approval">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React%2019-20232A?logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Node.js%2022-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/Express-000000?logo=express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/Tailwind%204-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind 4">
  <img src="https://img.shields.io/badge/Gemini%203.5%20Flash--Lite-8E75B2?logo=googlegemini&logoColor=white" alt="Gemini">
  <img src="https://img.shields.io/badge/Groq%20Llama%203.3%2070B-F55036" alt="Groq">
  <img src="https://img.shields.io/badge/Mouser%20API-0A4D8C" alt="Mouser API">
  <img src="https://img.shields.io/badge/Render-46E3B7?logo=render&logoColor=black" alt="Render">
</p>

> **بالعربي:** صاحب محل إلكترونيات بيكتب طلب الزبون بالعامية، مثلاً *"بدي روبوت متبع خط بأقل من 60 دينار"*.
> الوكيل بيختار القطع على قد الميزانية، بيقارن الأسعار، بيفحص إنها بتشتغل مع بعض وبيصلّح المشاكل لحاله،
> وبيجهّز التوصيل والكود والهيكل. **بعدين بيوقف وبيستنى موافقة صاحب المحل** قبل ما يصدّر أي ملف.
> العرض بيجهز **بثواني بدل 45–60 دقيقة شغل يدوي**، وما بيجمع **أي بيانات شخصية**.

<p align="center">
  📘 <a href="docs/TECHNICAL.pdf"><b>Technical description &amp; architecture (PDF)</b></a> &nbsp;·&nbsp;
  🗃️ <a href="docs/DATA.pdf"><b>Data source statement (PDF)</b></a> &nbsp;·&nbsp;
  📗 <a href="docs/TECHNICAL_AR.pdf"><b>الشرح التقني بالعربي (PDF)</b></a>
</p>

<p align="center">
  <img src="docs/images/demo.gif" alt="The agent working live: request, steps, result, wiring, approval" width="88%">
  <br><sub>A real run: the request goes in, the agent's steps appear live, then the quote, the wiring and the approval.</sub>
</p>

---

## 📌 Contents

[⭐ Start here](#-start-here--ابدأ-هون) · [🎯 Proposal → build](#-from-the-proposal-to-the-build) · [🧪 Ready test inputs](#-ready-test-inputs--مدخلات-تجريبية-جاهزة) · [📋 Requirements](#-requirements--المتطلبات) · [🚀 How to run](#-how-to-run--خطوات-التشغيل) · [📸 Screenshots](#-screenshots) · [🧠 How the agent works](#-how-the-agent-works) · [📄 Documents](#-documents)

---

## ⭐ Start here · ابدأ هون

**The case to try first** (2 minutes, nothing to install):

1. Open **https://albayraq-robotics-studio-0v67.onrender.com**
   *(free hosting: if nobody used it for a while, the first load can take up to a minute)*
2. Keep **صاحب محل** (shop owner) selected and paste:

   ```
   بدي روبوت متبع خط بأقل من 60 دينار
   ```
3. Press **جهّز العرض**. Watch the agent's steps appear live.
4. Look around the tabs: parts and prices, checks, wiring, code, 3-D design.
5. ✋ Press **موافقة على العرض** (approve). Only now do the downloads unlock.

**What you should see:** a line-following robot with 8 parts, just under 60 JD, and a green line *العرض جهز خلال … ثانية · يدوياً: 45–60 دقيقة* (the quote time against the manual way). Each part has search links at the five stores from our proposal. The checks show the agent protecting the motors and the 3.3 V board on its own. After approval, the last agent step reads *Quote package built and verified*, and every file shows a ✓.

## 🎯 From the proposal to the build

What the Phase 1 proposal promised, and where to see it in the running agent:

| Proposal promise | In the build | See it |
|---|---|---|
| Understands the owner's request in Jordanian Arabic | Dialect rules + Gemini intake (Groq as a second model), 364-request test corpus | Any input below |
| Picks compatible parts within the budget | Budget fitting, then checks with automatic fixes (voltage, current, logic level, pins, wireless, servo size) | **الفحوصات** tab |
| Asks when information is missing | No budget → one question, with a **one-click typical budget** for the project | Input 2 |
| Compares the five stores (Mikroelektron, Waslleh, Temu, Alibaba, Amazon) | Each part has a search link at all five; Jordanian sites block automated price reading, so prices are a labelled *market estimate*, or live from the Mouser API | Parts list: **ابحث عنها** |
| Human approval before any action | Run stops at `awaiting_approval`; downloads return `403` until the owner approves | **موافقة على العرض** |
| Saves the owner time | The quote shows its own time (well under a second offline, seconds with Gemini and live prices) against 45–60 min by hand | Green line on the quote |
| Never collects personal data | No accounts; the quote has a *reference* field (e.g. "order 14") instead of a customer name | **تفاصيل العرض للزبون** |
| Wiring, code and a build the shop can hand over | Wiring picture + schematic, compiled starter code, STL / DXF / OpenSCAD chassis, build guide, verified ZIP | Tabs after approval |

## 🧪 Ready test inputs · مدخلات تجريبية جاهزة

Paste any of these into the live site:

| # | Request | What happens |
|:-:|---|---|
| 1 | `بدي روبوت متبع خط بأقل من 60 دينار` | ⭐ The main case above |
| 2 | `روبوت بيبعد عن الحيطان لمشروع تخرج` | No budget given → the agent **asks for it** and offers the typical budget for this project (45 JD) as a one-click answer; you can also type your own |
| 3 | `بدي سيارة بتتحكم فيها من التلفون، ميزانيتي 40` | Adds Bluetooth and **swaps the battery** because the first one couldn't power the board |
| 4 | `I need a robot that waters my plants, budget 70 JD` | A type it has never seen → mobile robot **with a water pump** |
| 5 | `بدي مشروع حساس غاز بيطلق انذار، ميزانيتي 25 دينار` | Not a robot: an **electronics project** (gas sensor + alarm, Arduino Uno, 5 V adapter) with its own code that sounds the alarm |
| 6 | `باب بيفتح ببصمة بـ 45 دينار` | Fingerprint sensor, **12 V lock through a relay**, 12 V adapter and a 5 V buck: the agent adds what the lock depends on |
| 7 | `محطة طقس بتبعت القراءات على التلفون بحدود 35 دينار` | Picks an **ESP32** because Wi-Fi is built into it (no extra part); the code serves a page you open on the phone |
| 7b | `بدي مشروع حساس حرارة بشبك بلوتوث مع التلفون 20 دينار` | Bluetooth is a **board feature**: an ESP32 (cheaper than an Arduino + HC-05), and the code sends readings to any Bluetooth terminal app |
| 8 | `بدي لابتوب للجامعة بـ 500 دينار` · `بدي جهاز تشويش على الشبكة` | Not something to build → says so · harmful device → declined (the only two cases where it does not build) |
| 8b | `بدي احول دراجتي لكهربائية 300 دينار` · `جهاز بيقيس سرعة الريح` · `بدي خلاط صغير بزر سرعات` | Parts outside the catalog join as **specs not verified** (hub-motor kit, anemometer); DC motors get a driver and button speed control |
| 9 | Switch to **بدي أبني روبوت**, then `هدية لابني عمره 10 سنين، سيارة بيتحكم فيها من التلفون ب 40 دينار` | Reads *age 10, first build*: every part explained simply, plus a **Build guide** with safety notes |

➕ 15 more Jordanian-Arabic requests and 9 unusual inputs: [`agent/scenarios.json`](agent/scenarios.json)

➕ **364 varied requests** (dialect, English, Arabic digits, odd projects, harmful and off-topic ones) with an automatic judge: [`agent/corpus.json`](agent/corpus.json), run with `tsx scripts/test-corpus.ts`. Six of its sets were written *before* looking at how the agent handles them, to measure honestly: the rules alone first got 65 %, 58 %, 50 %, 43 %, 53 % and 50 % of them right; after fixing the general patterns (not the sentences) all 364 pass. With Gemini on, unseen requests are understood by the model first.

## 📋 Requirements · المتطلبات

| To… | You need |
|---|---|
| Use the live demo | Any modern browser. Nothing else |
| Run it on your computer | **Node.js 22 or newer** ([download](https://nodejs.org)) and npm (comes with Node) |
| Database | None |
| API keys | **Optional.** Without them everything still works (see below) |

## 🚀 How to run · خطوات التشغيل

```bash
git clone https://github.com/albayraq-team/albayraq-agent.git
cd albayraq-agent
```

(or unzip the project and open a terminal in the `albayraq-agent` folder), then:

```bash
npm install --legacy-peer-deps
npm run dev
```

Then open **http://localhost:3000** and follow [⭐ Start here](#-start-here--ابدأ-هون).

**✅ Test everything with one command** (no browser, keys or internet needed):

```bash
LIVE_STORE_SEARCH=off npm run test:agent
```

It runs all test requests from start to finish (understand → search → check and fix → approve → export → verify) and prints a pass/fail line for each.

**Production build:** `npm run build && NODE_ENV=production npm start`

### 🔑 Optional keys

Copy `.env.example` to `.env` and fill in what you have:

| Key | Adds | Without it |
|---|---|---|
| `GEMINI_API_KEY` | AI understanding of unusual requests | The Jordanian-Arabic rules handle the request |
| `LLM_FALLBACK_KEY` | A second model (Groq by default, any OpenAI-compatible API) when Gemini is down or rate-limited | Gemini is retried, then the rules carry on |
| `MOUSER_API_KEY` | Live prices, stock and datasheets from Mouser | Prices are the labelled *market estimate* |
| `LIVE_STORE_SEARCH=off` | Skips every live price lookup (offline demo) | Looks prices up live |

🔒 Keys live in `.env` or in the hosting settings, **never in the code**.

### 🛟 If the internet or a service fails

Nothing breaks. Every outside call has a time limit and a fallback, and the quote says which prices are live and which are estimates. For a fully offline demo, run locally with `LIVE_STORE_SEARCH=off` and no keys.

## 📸 Screenshots

| Home | The agent working live |
|---|---|
| <img src="docs/images/home.jpg" alt="Home page"> | <img src="docs/images/live.jpg" alt="Live agent steps with the flying bird"> |
| **The quote** | **Wiring with drawn parts** |
| <img src="docs/images/result.jpg" alt="Quote summary"> | <img src="docs/images/wiring.jpg" alt="Wiring picture with numbered wires"> |
| **Checks and automatic fixes** | **After approval: every file verified** |
| <img src="docs/images/checks.jpg" alt="Compatibility checks"> | <img src="docs/images/approved.jpg" alt="Approval and verification"> |
| **Laser-cut sheet (DXF preview)** | **Build guide (build-it-myself mode)** |
| <img src="docs/images/laser.jpg" alt="Laser-cut sheet with numbered pieces"> | <img src="docs/images/build.jpg" alt="Build guide with progress"> |
| **On the phone** | **Enclosure for an electronics project (gas alarm)** |
| <p align="center"><img src="docs/images/mobile.jpg" alt="Phone view" width="46%"></p> | <img src="docs/images/enclosure.jpg" alt="Printed enclosure with lid openings for the screen, gas sensor and buzzer"> |

## 👥 Who is it for?

- 🏪 **Shop owners** (main user): a customer quote in seconds instead of 45–60 minutes, with assembly fee and margin, ready to print.
- 🧑‍🎓 **People building their own robot** (students, hobbyists, parents, schools): the parts, a plain explanation of each, and a step-by-step build guide. A shop can share a link so its customers design a robot and send the list back on WhatsApp.

## 📦 What you get

| | |
|---|---|
| 🧩 **Any electronics project** | Robots, and also alarms, sensors, access control, smart home, IoT, health, farming and measurement: the request is split into **functions** (what it senses, how it tells you, what it switches) and each function gets a part from a catalog of **188 modules** with full electrical specs |
| 🏷️ **Parts you name** | Name a model and the agent uses it: catalog models (`DHT22`, `ESP32`) are honoured; anything else (`SCD30`, `MLX90614`, `HC-12`) joins the quote as **specs not verified**, wired from a datasheet-based guess, flagged in the checks, the parts list and the report |
| 🧾 **Parts list** | Prices with a *live* or *market estimate* label, a small picture of each part, and search links at Mikroelektron, Waslleh, Temu, Alibaba and Amazon |
| 🔍 **Checks** | Voltage, current, signal levels, pins, wireless features on the board, servo size for the frame, budget, and the fixes the agent made |
| 🔌 **Wiring** | A picture of the real parts with numbered wires, plus a schematic |
| 💻 **Code** | Starter code for the board, the libraries to install, and how to upload. Every sketch generated for the corpus passes a compile check (`tsx scripts/test-firmware.ts`, 337 sketches across Uno, Nano, ESP32, Pico W and STM32) |
| 🖨️ **Chassis, three ways** | A 3-D printable **STL**, a laser-cut **DXF** sheet (3 mm acrylic or plywood), and an editable **OpenSCAD** file, plus a sharp **1800 × 1200 picture** of the expected robot or box and an interactive 3-D view (WebGL, real depth, clean edges) |
| 📦 **Enclosure for projects that stay in one place** | A printed box sized to the parts: boards on the floor, screen windows and sensor openings in the lid, distance sensors in the front wall, USB / DC and cable holes at the back, vents where sensors need air, four screw posts. Laser version: two plates on M3 spacers |
| 📐 **Engineering check** | Every design is checked before you print: closed (watertight) mesh, fits a 220 × 220 mm printer (decks that are too long are split with a splice plate), holes clear of each other, weight and balance point, steepest ramp it can climb, top speed, sensor heights, and sumo class size. Board hole patterns and screw sizes (M2 / M2.5 / M3) come from the makers' drawings |
| 🛠️ **Build guide** | Difficulty, time, tools, steps and safety, adapted to the builder |
| 📁 **Package** | A printable quote and one ZIP that the agent re-checks after export |

## 🧠 How the agent works

```mermaid
flowchart LR
    A([📝 Request]) --> B[1 · Understand<br/>rules + Gemini<br/>Groq as backup]
    B -->|no budget or nothing to go on| Q{{❓ Ask the user}}
    Q --> B
    B --> C[2 · Plan systems<br/>and budget]
    C --> D[3 · Search prices<br/>Mouser API · FX API<br/>5 store links]
    D --> E[4 · Fit the budget]
    E --> F[5 · Check & fix<br/>one problem at a time]
    F -->|still failing| F
    F --> G[6 · Design<br/>wiring · code · chassis · guide]
    G --> H{{✋ 7 · Human approval}}
    H -->|approve| I[8 · Export files]
    H -->|reject| X([Closed, nothing exported])
    I --> J([✅ Re-open and verify every file])

    classDef step fill:#2b0f1c,stroke:#ffcf94,color:#fff;
    classDef stop fill:#b8325e,stroke:#ffcf94,color:#fff;
    classDef done fill:#1f5130,stroke:#69db7c,color:#fff;
    class B,C,D,E,F,G,I step;
    class H,Q stop;
    class J done;
```

Two AI models help **understand** requests: **Gemini 3.5 Flash-Lite** first, and **Groq (Llama 3.3 70B)** whenever Gemini is down or busy, so quoting never stops. The models only help understand. Prices, numbers and check results come from fixed rules, so the same request always gives the same, checkable answer.

## 🗂️ Project map

| Folder / file | What's inside |
|---|---|
| `agent/` | The agent: understanding, store search, checks and fixes, wiring, code, chassis, build guide, export and verification |
| `src/` | The website (React, Arabic first) |
| `server.ts` | The server and its API |
| `scripts/test-scenarios.ts` | The automatic tests |
| `docs/` | Technical description, data statement, images |

<details>
<summary><b>🔧 For developers: API and file details</b></summary>

| Method | Path | |
|---|---|---|
| POST | `/api/v1/agent/runs` `{ "message": "...", "mode": "shop" \| "maker" }` | start a run (`?stream=1` streams each step) |
| POST | `/api/v1/agent/runs/:id/answer` `{ "message": "45" }` | answer the agent's question |
| PATCH | `/api/v1/agent/runs/:id/items` `{ "edits": [...] }` | owner edits (quantity, store, swap, remove) |
| PATCH | `/api/v1/agent/runs/:id/shop` · `/profile` | quote details (reference, fee, margin) · builder profile |
| POST | `/api/v1/agent/runs/:id/approve` · `/reject` | **human approval point** |
| GET | `/api/v1/agent/runs/:id/export/:kind` | downloads (`403` until approved) |
| GET | `/api/v1/tools/store-search?model=L298N` | run the store search on one part |
| GET | `/api/v1/tools/llm-check` · `/mouser-check` | check the keys work (keys are never shown) |

| File | Role |
|---|---|
| `agent/orchestrator.ts` | The agent loop, Gemini intake, budget fitting, fix loop, trace, approval |
| `agent/understand.ts` | Jordanian-Arabic understanding: robot type, budget, extras, scope |
| `agent/stores.ts`, `src/lib/planner.ts` | Price search: Mouser API, exchange-rate API, market estimate; search links at the five stores |
| `agent/engine.ts`, `agent/specs.ts` | Compatibility checks with fixes, pins, wiring |
| `agent/codegen.ts`, `agent/libraries.ts` | Starter code and library install steps |
| `agent/wiringview.ts`, `agent/pictorial.ts` | Wiring steps, schematic, and the picture of real parts |
| `agent/mechanical.ts`, `agent/geometry.ts`, `agent/render.ts` | Chassis (part sizes, brackets, packing, engineering checks), watertight solid kernel and STL, 3-D model and robot image |
| `agent/cad.ts` | Laser-cut DXF sheet, its preview, the parametric OpenSCAD file, and their readers for verification |
| `agent/buildguide.ts` | Builder profile and build guide |
| `agent/exporter.ts` | Export (CSV, SVG, code, STL, DXF, OpenSCAD, report, ZIP) and verification |

</details>

## 📄 Documents

| | |
|---|---|
| 📘 [Technical description](docs/TECHNICAL.md) · [PDF, 2 pages](docs/TECHNICAL.pdf) | Architecture, tools, AI model and why, human approval point, what was and wasn't built, monthly cost |
| 📗 [الشرح التقني بالعربي · PDF، صفحتين](docs/TECHNICAL_AR.pdf) | نفس الشرح التقني باللغة العربية |
| 🏗️ [System architecture](docs/ARCHITECTURE.md) · [PDF, 1 page](docs/ARCHITECTURE.pdf) | The architecture on its own page: components, agent loop, one request end to end, deployment |
| 🗃️ [Data source statement](docs/DATA.md) · [PDF, 1 page](docs/DATA.pdf) | Open and synthetic data only; the app collects no personal data |

<p align="center"><sub>Built for RoboCraft 2.0.0 · IEEE RAS Jadara · SMB track</sub></p>
