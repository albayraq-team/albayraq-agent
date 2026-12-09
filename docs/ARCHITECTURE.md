# Albayraq — system architecture

**Track:** Small & Medium Businesses · **Live:** https://albayraq-robotics-studio-0v67.onrender.com

![Architecture](images/architecture.png)

## 1. Components

| Layer | What it is | Where |
|---|---|---|
| **Web app** | React 19 + Vite + Tailwind, Arabic first. Sends the request, shows the agent's steps live, the quote, wiring, code, 3-D view, approval buttons | `src/` |
| **API server** | Node.js 22 + Express, TypeScript. Starts runs, streams steps, holds the approval gate, serves exports | `server.ts` |
| **Agent loop** | Orchestrator that runs the 8 steps, keeps a trace of every decision and stops at the approval point | `agent/orchestrator.ts` |
| **Understanding** | Jordanian-Arabic rules + **Gemini 3.5 Flash-Lite** (JSON schema, temperature 0), **Groq Llama 3.3 70B** as backup | `agent/understand.ts`, `agent/orchestrator.ts` |
| **Tool 1 · price search** | Mouser API, exchange-rate API, market estimate, search links at the 5 stores | `agent/stores.ts`, `src/lib/planner.ts` |
| **Engine** | Compatibility checks with automatic fixes, pins, wiring | `agent/engine.ts`, `agent/specs.ts` |
| **Design** | Wiring pictures, starter code, chassis/enclosure (STL, DXF, OpenSCAD), renders, build guide | `agent/codegen.ts`, `agent/mechanical.ts`, `agent/cad.ts`, `agent/raster.ts`, `agent/buildguide.ts` |
| **Tool 2 · exporter** | Builds the quote package after approval, then re-opens and verifies it | `agent/exporter.ts` |

## 2. Agent loop

```mermaid
flowchart LR
    A([Request]) --> B[1 Understand<br/>rules + Gemini<br/>Groq backup]
    B -->|budget or type missing| Q{{Ask the user}}
    Q --> B
    B --> C[2 Plan systems<br/>split budget]
    C --> D[3 Search prices<br/>Tool 1]
    D --> E[4 Fit budget]
    E --> F[5 Check & fix<br/>one problem per round]
    F -->|still failing| F
    F --> G[6 Design<br/>wiring, code, chassis, guide]
    G --> H{{7 Human approval}}
    H -->|approve| I[8 Export & verify<br/>Tool 2]
    H -->|reject| X([Closed, nothing exported])
```

## 3. One request, end to end

1. The owner types the request; the browser calls `POST /api/v1/agent/runs?stream=1`.
2. The server understands it (rules first, then Gemini; Groq if Gemini fails; rules alone if both fail).
3. For each part, Tool 1 asks Mouser (4.5 s timeout) and converts USD → JOD; otherwise the labelled market estimate is used. Each part gets search links at Mikroelektron, Waslleh, Temu, Alibaba and Amazon.
4. The engine fits the budget, runs the checks, swaps parts to fix failures and re-checks.
5. Design files are generated from the same pin map. Every step is streamed to the browser.
6. The run stops at `awaiting_approval`. Exports return `403` until the owner approves.
7. On approval, Tool 2 writes the package (CSV, SVG, code, STL, DXF, OpenSCAD, report, ZIP) and verifies it.

## 4. Deployment and safety

| | |
|---|---|
| **Hosting** | One Render web service, auto-deploy from GitHub (`render.yaml`) |
| **Keys** | `GEMINI_API_KEY`, `LLM_FALLBACK_KEY`, `MOUSER_API_KEY` in Render environment settings only, never in code |
| **Data** | No database and no accounts; runs live in memory. No personal data is collected |
| **Failure handling** | Every outside call has a timeout and a fallback; the quote always completes and labels live vs estimated prices |
| **Human control** | The agent never orders, pays or contacts anyone; nothing is exported without approval |
