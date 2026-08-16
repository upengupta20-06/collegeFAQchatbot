# SAKEC Admissions FAQ Chatbot

A full-stack FAQ chatbot for **Shah & Anchor Kutchhi Engineering College (SAKEC)**,
Chembur, Mumbai — built from real content on [sakec.ac.in](https://www.sakec.ac.in)
(admission page, FAQ page, and college homepage).

- **Backend:** Node.js + Express REST API with a lightweight keyword/token-overlap
  matching engine (no external AI API needed — runs fully offline).
- **Frontend:** Plain HTML/CSS/JS chat UI (no build step) with topic browsing,
  suggested questions, source links, and related-question suggestions.

## Project structure

```
sakec-faq-bot/
├── backend/
│   ├── server.js         # Express server + FAQ matching + API routes
│   ├── package.json
│   └── data/
│       └── faqs.json     # Curated FAQ knowledge base (20 entries, 6 categories)
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
└── README.md
```

## Run it

```bash
cd backend
npm install
npm start
```

Then open **http://localhost:4000** — the backend also serves the frontend as
static files, so there's nothing extra to run. (Default port is 4000; override
with `PORT=5000 npm start` if needed.)

## API reference

| Method | Route              | Description                                         |
|--------|---------------------|------------------------------------------------------|
| GET    | `/api/health`        | Health check + loaded FAQ count                     |
| GET    | `/api/categories`    | List of FAQ categories                              |
| GET    | `/api/faqs`           | All FAQs (`?category=Admission Process` to filter)  |
| GET    | `/api/faqs/:id`       | A single FAQ by id                                  |
| GET    | `/api/suggestions`    | A curated set of starter questions for the chat UI  |
| POST   | `/api/chat`           | `{ "message": "..." }` → best-matching FAQ answer   |

Example:

```bash
curl -X POST http://localhost:4000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"how many seats in computer engineering"}'
```

## How the matching works

Each FAQ entry has a `question`, `category`, `keywords[]`, `answer`, and optional
official `links[]`. Incoming messages are tokenized (stop-words removed), scored
against every FAQ's token corpus (weighted token overlap + keyword-phrase bonus),
and the top match is returned along with a confidence score and 1–2 related
questions. If no match clears the confidence floor, the bot admits it doesn't know
and points the user to the admission office contact details instead of guessing.

## Extending the knowledge base

Add more entries to `backend/data/faqs.json` — no backend code changes needed.
Each entry looks like:

```json
{
  "id": "unique-id",
  "category": "Admission Process",
  "question": "Question shown to the user",
  "keywords": ["free-text keywords", "used for matching"],
  "answer": "The answer text.",
  "links": [{ "label": "Official Source", "url": "https://..." }]
}
```

## Notes on accuracy

Facts (seat intake, institute code, course codes, accreditation dates, contact
details, address) are sourced directly from sakec.ac.in as of August 2026.
Numbers that change yearly and weren't published in plain text on the pages
crawled (exact fee amounts, exact cutoff percentiles) are intentionally **not**
hard-coded — the bot instead points to SAKEC's official PDFs, since those get
updated every admission cycle and hard-coding them would go stale.
