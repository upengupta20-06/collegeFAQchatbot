/**
 * SAKEC Admission FAQ Chatbot - Backend
 * Simple Express server that serves an FAQ matching API + static frontend.
 *
 * Matching approach: lightweight TF-based keyword/token overlap scoring
 * across each FAQ's question + keywords + category (no external AI API
 * required, works fully offline).
 */

const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());

// ---------- Load FAQ data ----------
const FAQ_PATH = path.join(__dirname, "data", "faqs.json");
let FAQS = [];

function loadFaqs() {
  const raw = fs.readFileSync(FAQ_PATH, "utf-8");
  FAQS = JSON.parse(raw);
  console.log(`Loaded ${FAQS.length} FAQ entries.`);
}
loadFaqs();

// ---------- Text utilities ----------
const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "do", "does", "did", "i",
  "you", "your", "my", "me", "for", "of", "to", "in", "on", "at", "and",
  "or", "what", "how", "when", "where", "which", "who", "can", "will",
  "it", "this", "that", "please", "tell", "about", "with", "from", "get",
  "there", "be", "am", "so", "as", "if"
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS.has(t));
}

// Precompute a search corpus per FAQ (question + keywords + category)
function buildCorpus(faq) {
  const parts = [faq.question, faq.category, ...(faq.keywords || [])];
  return tokenize(parts.join(" "));
}

const FAQ_CORPUS = new Map();
function rebuildCorpus() {
  FAQ_CORPUS.clear();
  FAQS.forEach((faq) => FAQ_CORPUS.set(faq.id, buildCorpus(faq)));
}
rebuildCorpus();

// ---------- Scoring ----------
function scoreFaq(queryTokens, faq) {
  const corpus = FAQ_CORPUS.get(faq.id) || [];
  if (corpus.length === 0 || queryTokens.length === 0) return 0;

  const corpusSet = new Set(corpus);
  const keywordPhrase = (faq.keywords || []).map((k) => k.toLowerCase());
  const queryStr = queryTokens.join(" ");

  let score = 0;

  // 1) token overlap
  let overlap = 0;
  queryTokens.forEach((t) => {
    if (corpusSet.has(t)) overlap += 1;
  });
  score += overlap * 2;

  // 2) exact keyword phrase match bonus (substring match on original query)
  keywordPhrase.forEach((phrase) => {
    if (phrase.length > 3 && queryStr.includes(phrase)) {
      score += 6;
    }
  });

  // 3) normalize a bit by query length so short precise queries aren't
  //    penalized against long ones
  score = score / Math.sqrt(queryTokens.length);

  return score;
}

function findBestMatches(query, limit = 3) {
  const queryTokens = tokenize(query);
  const scored = FAQS.map((faq) => ({
    faq,
    score: scoreFaq(queryTokens, faq),
  }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}

// ---------- API routes ----------

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", faqCount: FAQS.length });
});

// List all categories
app.get("/api/categories", (req, res) => {
  const categories = [...new Set(FAQS.map((f) => f.category))];
  res.json({ categories });
});

// List all FAQs (optionally filtered by category)
app.get("/api/faqs", (req, res) => {
  const { category } = req.query;
  const data = category
    ? FAQS.filter((f) => f.category.toLowerCase() === category.toLowerCase())
    : FAQS;
  res.json({ faqs: data });
});

// A few "starter" suggested questions for the chat widget
app.get("/api/suggestions", (req, res) => {
  const ids = [
    "admission-1",
    "programs-1",
    "admission-6",
    "admission-4",
    "admission-5",
    "placement-1",
  ];
  const suggestions = ids
    .map((id) => FAQS.find((f) => f.id === id))
    .filter(Boolean)
    .map((f) => ({ id: f.id, question: f.question }));
  res.json({ suggestions });
});

// Main chat endpoint
app.post("/api/chat", (req, res) => {
  const { message } = req.body || {};

  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Please provide a 'message' string." });
  }

  const matches = findBestMatches(message, 3);

  if (matches.length === 0 || matches[0].score < 1.2) {
    return res.json({
      matched: false,
      answer:
        "I couldn't find a confident answer to that in the SAKEC admission FAQ. " +
        "Try rephrasing, browse a category below, or contact the admission office directly at " +
        "022-25580854 / info@sakec.ac.in.",
      confidence: 0,
      topMatch: null,
      relatedQuestions: matches.map((m) => ({
        id: m.faq.id,
        question: m.faq.question,
      })),
      links: [{ label: "Contact Page", url: "https://www.sakec.ac.in/contact/" }],
    });
  }

  const best = matches[0].faq;
  const maxPossible = 12; // rough ceiling for confidence normalization
  const confidence = Math.max(
    0,
    Math.min(1, matches[0].score / maxPossible)
  );

  return res.json({
    matched: true,
    answer: best.answer,
    confidence: Number(confidence.toFixed(2)),
    topMatch: { id: best.id, question: best.question, category: best.category },
    relatedQuestions: matches.slice(1).map((m) => ({
      id: m.faq.id,
      question: m.faq.question,
    })),
    links: best.links || [],
  });
});

// Direct lookup by FAQ id (used when user clicks a suggested/related question)
app.get("/api/faqs/:id", (req, res) => {
  const faq = FAQS.find((f) => f.id === req.params.id);
  if (!faq) return res.status(404).json({ error: "FAQ not found" });
  res.json({ faq });
});

// ---------- Serve frontend ----------
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");
app.use(express.static(FRONTEND_DIR));

app.get("*", (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.listen(PORT, () => {
  console.log(`SAKEC Admission FAQ chatbot running at http://localhost:${PORT}`);
});
