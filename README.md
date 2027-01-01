# BriefReady

**No quote, no confirmation.** BriefReady turns an informal client message into an honest, editable project brief. It never shows an assumption as a fact.

## Problem and users
Freelancers and small teams often get vague requests by chat or email. Guessing the missing details leads to rework, unpaid hours and disputes. BriefReady separates what the client **confirmed**, what is **unclear** and what is **missing** before work starts.

## Pages
| Page | What it does |
|---|---|
| Start | Paste a client message, with phone numbers and emails hidden by default |
| Brief | Original message beside the editable brief; select a point to see its source words |
| Questions | The five costliest open questions first, with reasons and side-by-side options |
| Deliverables | Ready, Partial or Blocked for each deliverable, with a "done when" checklist |
| Projects | Switch between clients, rename or delete; each project is saved separately |
| Client reply | Finds answers and scope changes in a reply; nothing changes until accepted |

## How it works
```mermaid
flowchart LR
    U[React app] -->|/api/analyze, /api/reply| F[FastAPI]
    U -->|/api/recompute, no AI| F
    F --> G[Gemini extracts points with quotes]
    G --> E[Code checks every quote and its wording]
    E --> R[Rules: risk, questions, readiness]
    R --> U
    U <--> L[(Browser storage)]
```
- **AI proposes, code verifies, a person decides.** Gemini never sets labels, scores or readiness. A point without an exact matching quote is dropped.
- **Risk** = 0.4 × function + 0.3 × dependencies + 0.3 × rework. The weights are first estimates. Decisions that block the start or launch are at least High.
- **Adaptive questions.** An answer can add or remove other questions, using `backend/briefready/knowledge_base.json`.
- **Three named improvements:** Definition of Done generator, assumption impact simulation ("Compare options") and scope-change detection ("Client reply").
- **Few AI calls.** One per request and one per reply. If the AI fails or hits a limit, rules flag vague words and open questions, and nothing is confirmed.

## Folders
```
briefready/
├── backend/
│   ├── main.py                  API routes
│   ├── briefready/
│   │   ├── gemini_client.py     Gemini calls
│   │   ├── evidence.py          quote and wording checks
│   │   ├── engine.py            risk, questions, readiness, done criteria
│   │   ├── knowledge_base.json  questions, options and ratings
│   │   └── schemas.py           data formats
│   └── tests/
├── frontend/
│   └── src/
│       ├── pages/               one file per page
│       ├── components/          shared pieces
│       └── lib/                 API calls, project state, copy text
├── docs/
└── vercel.json
```

## Run it locally (Windows PowerShell)
Copy `.env.example` to `.env` in the main folder and add your Gemini key. Then use two terminals.

Terminal 1:
```powershell
cd backend
python -m pip install -r requirements-dev.txt
python -m uvicorn main:app --reload --port 8000
```
Terminal 2:
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173.

## Environment variables
- `GEMINI_API_KEY`: read by the backend only
- `GEMINI_MODEL`: defaults to `gemini-3.5-flash-lite`

## APIs, models and libraries
React, Vite, Tailwind CSS, lucide-react, FastAPI, Uvicorn, Pydantic, python-dotenv, pytest, httpx, and Google Gemini through the `google-genai` SDK.

## Privacy and security
- Text is sent to Google's Gemini API. On the free tier, Google may use it to improve its products and human reviewers may read it. Do not paste confidential information.
- Phone numbers and emails are hidden in the browser before sending, unless the user turns this off.
- Projects are saved only in the user's browser and can be deleted one by one or all at once.
- The API key stays on the server. Client text is marked as untrusted data, and hidden instructions cannot set labels because code sets them.

## Accessibility
Colour is always paired with an icon and text. All controls work by keyboard with visible focus, fields have labels, and the layout adapts to phones.

## Testing
See [docs/TESTING.md](docs/TESTING.md). For deployment, see [docs/DEPLOY.md](docs/DEPLOY.md).

## Known limitations
- Projects open only in the browser where they were created, and are lost if its data is cleared.
- Questions cover common website and web-app projects, in English.
- The AI can misread meaning even when a quote is real, so the user should review every label.
- The public API has no per-user limit, so heavy use can reach the free Gemini quota.
- The ten sample requests have not been evaluated with the live AI yet.

## Future roadmap
Growing question bank, Tamil-English and Hinglish support, voice notes, team accounts.

## Team Inverters
- **Arya A** (lead, backend): _add your contribution_
- **Anuradha S** (AI and evidence): _add your contribution_
- **S.M. Rishanth** (frontend): _add your contribution_
- **Gargi Pansari** (rules, testing, docs): _add your contribution_

## AI disclosure
Claude, ChatGPT and Google Antigravity were used for planning, code, testing and documentation.

## User feedback
_Add real feedback here after testing with users._
