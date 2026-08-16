const API_BASE = ""; // same-origin (backend serves this frontend)

const chatScroll = document.getElementById("chat-scroll");
const composer = document.getElementById("composer");
const input = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const statusDot = document.getElementById("status-dot");
const categoryList = document.getElementById("category-list");
const starterChips = document.getElementById("starter-chips");

init();

async function init() {
  await checkHealth();
  await loadCategories();
  await loadStarterSuggestions();

  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    sendMessage(text);
    input.value = "";
  });
}

async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) throw new Error("bad status");
    statusDot.classList.remove("offline");
    statusDot.title = "Backend connected";
  } catch (err) {
    statusDot.classList.add("offline");
    statusDot.title = "Backend unreachable";
  }
}

async function loadCategories() {
  try {
    const res = await fetch(`${API_BASE}/api/categories`);
    const data = await res.json();
    categoryList.innerHTML = "";
    (data.categories || []).forEach((cat) => {
      const btn = document.createElement("button");
      btn.className = "category-item";
      btn.textContent = cat;
      btn.addEventListener("click", () => browseCategory(cat));
      categoryList.appendChild(btn);
    });
  } catch (err) {
    categoryList.innerHTML = '<span style="color:var(--text-dim);font-size:12px;">Could not load categories.</span>';
  }
}

async function loadStarterSuggestions() {
  try {
    const res = await fetch(`${API_BASE}/api/suggestions`);
    const data = await res.json();
    starterChips.innerHTML = "";
    (data.suggestions || []).forEach((s) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      chip.textContent = s.question;
      chip.addEventListener("click", () => sendMessage(s.question));
      starterChips.appendChild(chip);
    });
  } catch (err) {
    /* silent */
  }
}

async function browseCategory(category) {
  addUserMessage(`Show me: ${category}`);
  const typingEl = addTypingIndicator();
  try {
    const res = await fetch(`${API_BASE}/api/faqs?category=${encodeURIComponent(category)}`);
    const data = await res.json();
    removeTypingIndicator(typingEl);

    if (!data.faqs || data.faqs.length === 0) {
      addBotMessage({ answer: `No FAQs found for "${category}" yet.` });
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "msg bot";
    const bubble = document.createElement("div");
    bubble.className = "bubble";

    const heading = document.createElement("p");
    heading.innerHTML = `<strong>${escapeHtml(category)}</strong> — tap a question:`;
    bubble.appendChild(heading);

    data.faqs.forEach((f) => {
      const btn = document.createElement("button");
      btn.className = "related-btn";
      btn.textContent = f.question;
      btn.addEventListener("click", () => sendMessage(f.question));
      bubble.appendChild(btn);
    });

    wrap.appendChild(bubble);
    chatScroll.appendChild(wrap);
    scrollToBottom();
  } catch (err) {
    removeTypingIndicator(typingEl);
    addBotMessage({ answer: "Sorry, I couldn't load that category right now." });
  }
}

async function sendMessage(text) {
  addUserMessage(text);
  const typingEl = addTypingIndicator();
  sendBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json();
    removeTypingIndicator(typingEl);
    addBotMessage(data);
  } catch (err) {
    removeTypingIndicator(typingEl);
    addBotMessage({
      answer:
        "I couldn't reach the FAQ server just now. Please make sure the backend is running, or try again in a moment.",
    });
  } finally {
    sendBtn.disabled = false;
    scrollToBottom();
  }
}

function addUserMessage(text) {
  const wrap = document.createElement("div");
  wrap.className = "msg user";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  wrap.appendChild(bubble);
  chatScroll.appendChild(wrap);
  scrollToBottom();
}

function addBotMessage(data) {
  const wrap = document.createElement("div");
  wrap.className = "msg bot";
  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (typeof data.confidence === "number" && data.matched) {
    const tag = document.createElement("span");
    tag.className = "confidence-tag";
    tag.textContent = `MATCH · ${Math.round(data.confidence * 100)}% CONFIDENCE`;
    bubble.appendChild(tag);
    bubble.appendChild(document.createElement("br"));
  }

  const p = document.createElement("p");
  p.textContent = data.answer || "Sorry, I don't have an answer for that yet.";
  bubble.appendChild(p);

  if (data.links && data.links.length > 0) {
    const linkRow = document.createElement("div");
    linkRow.className = "link-row";
    data.links.forEach((l) => {
      const a = document.createElement("a");
      a.className = "link-chip";
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = l.label + " ↗";
      linkRow.appendChild(a);
    });
    bubble.appendChild(linkRow);
  }

  if (data.relatedQuestions && data.relatedQuestions.length > 0) {
    const label = document.createElement("div");
    label.className = "related-label";
    label.textContent = "Related questions";
    bubble.appendChild(label);

    data.relatedQuestions.forEach((rq) => {
      const btn = document.createElement("button");
      btn.className = "related-btn";
      btn.textContent = rq.question;
      btn.addEventListener("click", () => sendMessage(rq.question));
      bubble.appendChild(btn);
    });
  }

  wrap.appendChild(bubble);
  chatScroll.appendChild(wrap);
  scrollToBottom();
}

function addTypingIndicator() {
  const wrap = document.createElement("div");
  wrap.className = "msg bot";
  wrap.innerHTML = `<div class="bubble typing"><span></span><span></span><span></span></div>`;
  chatScroll.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function removeTypingIndicator(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

function scrollToBottom() {
  chatScroll.scrollTop = chatScroll.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
