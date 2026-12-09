# Data source statement

Albayraq uses only **openly published data** and **synthetic data written by the team**.
No real personal data is collected, stored or processed, and no real keys are in the code.

## 1. Openly published data

| Source | Used for | How |
|---|---|---|
| Mouser Search API (official) | live unit price, stock, product page, datasheet link | queried at quote time with the team's own key, stored in environment settings |
| open.er-api.com | USD → JOD exchange rate | public endpoint, no key |
| Public search pages of Mikroelektron, Waslleh, Temu, Alibaba, Amazon | a search link per part at each store | links only, nothing is read from these sites; prices shown are labelled market estimates |
| Public manufacturer datasheets and module listings | typical electrical ratings and dimensions in the parts catalog (`src/lib/robotics.ts`, `agent/specs.ts`, `agent/mechanical.ts`) | figures typed by the team from public documents; labelled as typical values |
| Team-curated price catalog | reference JOD price per part, used for labelled estimates | set by the team from public listings; shown as "estimate" everywhere it is used |

## 2. Synthetic data made by the team

`agent/scenarios.json` (29 requests in Jordanian Arabic and 14 unseen/edge inputs) and `agent/corpus.json`
(364 varied requests in dialect, English, Arabic digits, odd, off-topic and harmful ones), all written by
the team. They contain no names, phone numbers, addresses or any other personal details.

## 3. Personal data

- The app has no accounts or sign-up. A request is free text about a robot and a budget.
- **No customer data:** the quote has a *reference* field (e.g. "order 14"), not a customer name, and
  the form tells the owner not to type names or numbers. It stays in server memory and disappears on restart.
- **The shop's own business details:** the shop's name and WhatsApp number for the customer link stay in
  the owner's own browser (local storage) and in the link the owner chooses to share.
- Request text sent to Gemini (or the fallback model) is only the robot/project description; nothing is
  sold or shared with third parties.
- "Send to shop" only opens WhatsApp with a pre-filled message; the user presses send themselves.
- Everything used to build, test and demonstrate the system is synthetic: test requests, quote
  references and shop details are made up by the team. No real personal data was used,
  so no consent forms were needed.

## 4. Keys and secrets

API keys (`GEMINI_API_KEY`, `LLM_FALLBACK_KEY`, `MOUSER_API_KEY`) are read from environment variables only
(Render environment settings in production).
`.env.example` contains empty placeholders. `.env` is git-ignored.
