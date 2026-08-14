// ThreadForge — Threads clickbait post generator using OpenRouter
(() => {
  "use strict";

  const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
  const STORAGE_KEY = "threadforge_settings";

  // DOM refs
  const $ = (id) => document.getElementById(id);
  const apiKeyInput = $("apiKey");
  const modelSelect = $("model");
  const customModelWrap = $("customModelWrap");
  const customModelInput = $("customModel");
  const saveSettingsBtn = $("saveSettings");
  const settingsMsg = $("settingsMsg");
  const toggleKeyBtn = $("toggleKey");
  const productInput = $("product");
  const affiliateLinkInput = $("affiliateLink");
  const extraDetailsInput = $("extraDetails");
  const generateBtn = $("generate");
  const generateText = $("generateText");
  const genIcon = $("genIcon");
  const variationsCheckbox = $("variations");
  const outputSection = $("output");
  const postsContainer = $("posts");
  const statusEl = $("status");
  const clearBtn = $("clear");
  const toast = $("toast");
  const progressWrap = $("progressWrap");
  const progressBar = $("progressBar");
  const progressStatus = $("progressStatus");
  const streamPreview = $("streamPreview");
  const cancelGenBtn = $("cancelGen");
  const timerEl = $("timerEl");
  const historySection = $("historySection");
  const historyList = $("historyList");
  const historyEmpty = $("historyEmpty");
  const clearHistoryBtn = $("clearHistory");

  // progress animation state
  let progTarget = 0;
  let progCurrent = 0;
  let progTimer = null;
  let activeController = null;

  // timer state
  let timerStart = 0;
  let timerInterval = null;

  const HISTORY_KEY = "threadforge_history";
  const HISTORY_LIMIT = 20;

  // ---------- Settings persistence ----------
  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved) return;
      if (saved.apiKey) apiKeyInput.value = saved.apiKey;
      if (saved.model) {
        if (modelSelect.querySelector(`option[value="${saved.model}"]`)) {
          modelSelect.value = saved.model;
        } else {
          modelSelect.value = "custom";
          customModelInput.value = saved.model;
          customModelWrap.classList.remove("hidden");
        }
      }
    } catch (_) { /* ignore corrupt storage */ }
  }

  function saveSettings() {
    const settings = {
      apiKey: apiKeyInput.value.trim(),
      model: getSelectedModel(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    settingsMsg.classList.remove("opacity-0");
    setTimeout(() => settingsMsg.classList.add("opacity-0"), 1600);
  }

  function getSelectedModel() {
    return modelSelect.value === "custom"
      ? customModelInput.value.trim()
      : modelSelect.value;
  }

  // ---------- UI helpers ----------
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove("opacity-0");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add("opacity-0"), 2200);
  }

  function setLoading(on) {
    generateBtn.disabled = on;
    generateText.textContent = on ? "Sedang menulis…" : "Jana post";
    if (on) genIcon.classList.add("animate-spin");
    else genIcon.classList.remove("animate-spin");
  }

  function enforceLimit(text) {
    const MAX = 500;
    if (text.length <= MAX) return text;
    const matches = [...text.matchAll(/https?:\/\/\S+/g)];
    const link = matches.length ? matches[matches.length - 1][0] : "";
    if (link) {
      const before = text.slice(0, text.lastIndexOf(link)).trimEnd();
      const budget = MAX - link.length;
      if (budget > 0) {
        let body = before;
        if (body.length > budget) {
          body = body.slice(0, budget);
          const ws = body.lastIndexOf(" ");
          if (ws > budget * 0.6) body = body.slice(0, ws);
        }
        return body.trimEnd() + "\n" + link;
      }
    }
    return text.slice(0, MAX).trimEnd();
  }

  function charClass(text) {
    const { body, total } = charLabel(text);
    if (total > 500) return "text-red-400";
    if (body >= 350) return "text-green-400";
    if (body >= 300) return "text-amber-300";
    return "text-neutral-500";
  }

  function extractLink(text) {
    const matches = [...text.matchAll(/https?:\/\/\S+/g)];
    return matches.length ? matches[matches.length - 1][0] : "";
  }

  function charCountBody(text) {
    const link = extractLink(text);
    if (link && text.trimEnd().endsWith(link)) {
      return text.trimEnd().length - link.length;
    }
    return text.length;
  }

  function charLabel(text) {
    const body = charCountBody(text);
    const total = text.length;
    return { body, total };
  }

  // ---------- Progress helpers ----------
  function setProgressTarget(target) {
    progTarget = Math.max(0, Math.min(100, target));
    if (!progTimer) {
      progTimer = setInterval(() => {
        if (progCurrent < progTarget) {
          progCurrent = Math.min(progTarget, progCurrent + Math.max(0.5, (progTarget - progCurrent) * 0.08));
          progressBar.style.width = `${progCurrent.toFixed(1)}%`;
        } else if (progTarget >= 100) {
          progCurrent = 100;
          progressBar.style.width = "100%";
          clearInterval(progTimer);
          progTimer = null;
        }
      }, 60);
    }
  }

  function showProgress(show, preview) {
    progressWrap.classList.toggle("hidden", !show);
    streamPreview.classList.toggle("hidden", !(show && preview));
  }

  function setProgress(status, target, liveText) {
    if (status) progressStatus.textContent = status;
    if (typeof target === "number") setProgressTarget(target);
    if (typeof liveText === "string") {
      streamPreview.textContent = liveText;
      streamPreview.scrollTop = streamPreview.scrollHeight;
    }
  }

  // ---------- OpenRouter streaming ----------
  async function streamChat({ messages, temperature, signal, onToken }) {
    const apiKey = apiKeyInput.value.trim();
    const model = getSelectedModel();
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": window.location.href,
        "X-Title": "ThreadForge",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        stream: true,
      }),
      signal,
    });

    if (!res.ok) {
      let detail = "";
      try { detail = (await res.json()).error?.message || ""; } catch (_) {}
      throw new Error(detail || `Permintaan gagal (HTTP ${res.status})`);
    }

    const ctype = res.headers.get("content-type") || "";
    if (!res.body || !ctype.includes("text/event-stream")) {
      // fallback: non-streaming response
      const data = await res.json();
      return data.choices?.[0]?.message?.content || "";
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content || "";
          if (delta) {
            full += delta;
            onToken(full);
          }
        } catch (_) { /* partial/keepalive line, ignore */ }
      }
    }
    return full;
  }

  // ---------- Timer ----------
  function startTimer() {
    timerStart = Date.now();
    timerEl.textContent = "0.0s";
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      timerEl.textContent = `${((Date.now() - timerStart) / 1000).toFixed(1)}s`;
    }, 100);
  }

  function stopTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
    const total = ((Date.now() - timerStart) / 1000).toFixed(1);
    timerEl.textContent = `${total}s`;
    return total;
  }

  // ---------- History ----------
  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(entry) {
    try {
      const history = loadHistory();
      history.unshift(entry);
      const capped = history.slice(0, HISTORY_LIMIT);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(capped));
      renderHistory();
    } catch (_) { /* storage unavailable, ignore */ }
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const date = d.toLocaleDateString("ms-MY", { day: "numeric", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("ms-MY", { hour: "2-digit", minute: "2-digit" });
    return `${date}, ${time}`;
  }

  function renderHistory() {
    const history = loadHistory();
    historySection.classList.toggle("hidden", history.length === 0);
    historyEmpty.classList.toggle("hidden", history.length > 0);
    historyList.innerHTML = history
      .map((entry) => `
        <div class="flex items-center justify-between gap-3 bg-neutral-950/40 border border-neutral-800 rounded-lg px-3 py-2.5" data-id="${entry.id}">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-neutral-200 truncate">${escapeHtml(entry.product)}</p>
            <p class="text-xs text-neutral-500">${formatDate(entry.id)} · ${entry.posts.length} post · ${escapeHtml(entry.tone)}</p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="card-btn load-hist">Muat</button>
            <button type="button" class="card-btn del-hist">Padam</button>
          </div>
        </div>`)
      .join("");
  }

  function deleteHistory(id) {
    try {
      const history = loadHistory().filter((e) => e.id !== id);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      renderHistory();
    } catch (_) {}
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
    } catch (_) {}
  }

  function loadHistoryEntry(entry) {
    if (!entry || !entry.posts || !entry.posts.length) return;
    productInput.value = entry.product || "";
    affiliateLinkInput.value = entry.link || "";
    let toneRadio = null;
    document.querySelectorAll('input[name="tone"]').forEach((r) => {
      if (r.value === entry.tone) toneRadio = r;
    });
    if (toneRadio) {
      toneRadio.checked = true;
      document.getElementById("toneCustom").value = "";
    } else {
      const firstRadio = document.querySelector('input[name="tone"]');
      if (firstRadio) firstRadio.checked = true;
      document.getElementById("toneCustom").value = entry.tone || "";
    }
    renderPosts(entry.posts);
    outputSection.classList.remove("hidden");
    statusEl.textContent = "";
    showToast("Sejarah dimuat semula ✓");
    outputSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Prompt builder ----------
  function buildPrompt() {
    const product = productInput.value.trim();
    const link = affiliateLinkInput.value.trim();
    const extra = extraDetailsInput.value.trim();
    const tone = window.__threadforgeTone ? window.__threadforgeTone() : "Bold & confident";
    const count = variationsCheckbox.checked ? 3 : 1;

    const details = extra
      ? `\nExtra details to weave in: ${extra}`
      : "";

    return {
      system:
        "You are a viral social media copywriter who specialises in Threads (Instagram's text app) " +
        "for a MALAYSIAN MALAY audience. You write strictly in Bahasa Melayu (Malaysian Malay) — NEVER Bahasa Indonesia. " +
        "Use Malaysian vocabulary and spelling (e.g. 'cakap', 'tengok', 'tak', 'nak', 'takkan', 'pasal', 'lain', 'saja', 'pun'), " +
        "and AVOID Indonesian words (e.g. 'kamu', 'gak', 'nggak', 'kalian', 'bisa', 'tidak', 'sudah', 'belum', 'aja', 'tapi itu'). " +
        "Write the way Malaysians actually talk, including common Malay slang like 'memang', 'gempak', 'terbaik', 'settle', 'padu', 'confirm', " +
        "and relatable local references, without overdoing it. " +
        "Your posts are scroll-stopping, casual, and feel like a real Malaysian person, not an ad. " +
        "You are an expert at clickbait hooks — curiosity gaps, bold claims, personal stories, hot takes — " +
        "while staying authentic and never sounding spammy.",
      user: [
        `Write ${count} Threads post(s) for the following product, ALL in casual Malaysian Bahasa Melayu for a Malaysian Malay audience. IMPORTANT: Use Malaysian Malay only, never Bahasa Indonesia.`,
        ``,
        `Product: ${product}`,
        `Affiliate link (place it naturally at the END of the post, exactly as-is, on its own line): ${link}`,
        `Tone / vibe: ${tone}.`,
        ``,
        `REQUIREMENTS for EVERY post:`,
        `1. Write in natural, casual Bahasa Melayu (Malaysian) — Malaysian casual style, NOT formal textbook Malay and NOT Bahasa Indonesia.`,
        `2. Use Malaysian words/spelling only (cakap, tengok, tak, nak, pasal, saja, pun, memang). NEVER use Indonesian words (kamu, gak, bisa, kalian, tidak, sudah, aja).`,
        `3. Start with a strong CLICKBAIT hook (first line) — curiosity gap, bold claim, or relatable tension that stops the scroll.`,
        `4. CHARACTER LIMIT: Threads allows 500 characters total, and your affiliate link is roughly 100 characters. So the post BODY (all text before the link) must be at most 400 characters — aim for 350-395 to use the space well.`,
        `5. Write a full, meaty body using that budget — weave in storytelling, specific details, benefits, a relatable struggle, or a mini list to fill the space with value. NEVER write short, brief posts.`,
        `6. The final post (body + affiliate link) must NEVER exceed 500 characters total — count carefully and tighten wording if needed.`,
        `7. Sound 100% human and conversational. Use line breaks, no hashtags, minimal emojis (max 1-2).`,
        `8. Build curiosity or tension in the middle, then deliver value/payoff.`,
        `9. End with the exact affiliate link on its own line.`,
        `10. Never say "affiliate link", "click below", "check the link", or sound salesy.`,
        `11. No markdown formatting, no asterisks, no headers — just plain text.`,
        details,
        ``,
        `Separate each post with "---POST---" on its own line. Output only the posts.`,
      ].join("\n"),
    };
  }

  // ---------- API call ----------
  async function generatePosts() {
    const apiKey = apiKeyInput.value.trim();
    const model = getSelectedModel();
    const product = productInput.value.trim();
    const link = affiliateLinkInput.value.trim();

    // validation
    if (!apiKey) { showToast("Tambahkan kunci API OpenRouter anda dahulu"); apiKeyInput.focus(); return; }
    if (!model) { showToast("Pilih model dahulu"); return; }
    if (!product) { showToast("Apa produk yang anda promosikan?"); productInput.focus(); return; }
    if (!link) { showToast("Tambahkan link affiliate anda"); affiliateLinkInput.focus(); return; }

    const { system, user } = buildPrompt();
    const messages = [
      { role: "system", content: system },
      { role: "user", content: user },
    ];

    setLoading(true);
    statusEl.textContent = "";
    showProgress(true, true);
    streamPreview.textContent = "";
    setProgress("Menyambung ke OpenRouter…", 8);
    startTimer();

    activeController = new AbortController();
    let tokenCount = 0;

    try {
      setProgress("Menghantar permintaan ke OpenRouter…", 20);
      const raw = await streamChat({
        messages,
        temperature: 0.9,
        signal: activeController.signal,
        onToken: (full) => {
          tokenCount++;
          setProgress(
            `AI sedang menulis… (${full.length} aksara)`,
            Math.min(88, 30 + tokenCount * 0.6),
            full
          );
        },
      });

      if (!raw.trim()) throw new Error("Tiada respons daripada model");

      setProgress("Siap! Menyusun post anda…", 96);

      const posts = raw
        .split(/---POST---/g)
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map(enforceLimit);

      const totalTime = stopTimer();
      setProgress(`Siap dalam ${totalTime}s`, 100);

      saveHistory({
        id: Date.now(),
        product,
        link,
        tone: window.__threadforgeTone ? window.__threadforgeTone() : "Bold & confident",
        posts,
      });

      renderPosts(posts);
      statusEl.textContent = "";
      showProgress(false);
      outputSection.classList.remove("hidden");
      outputSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      if (err.name === "AbortError") {
        showToast("Penjanaan dibatalkan");
      } else {
        console.error(err);
        showToast(err.message || "Ada masalah, sila cuba lagi");
      }
      stopTimer();
      statusEl.textContent = "";
      showProgress(false);
    } finally {
      activeController = null;
      setLoading(false);
    }
  }

  // ---------- Render ----------
  function renderPosts(posts) {
    postsContainer.innerHTML = "";
    posts.forEach((text, i) => {
      const card = document.createElement("div");
      card.className = "bg-neutral-900/70 border border-neutral-800 rounded-2xl p-5";

      card.innerHTML = `
        <div class="flex items-center justify-between mb-3">
          <span class="text-xs font-bold uppercase tracking-wider text-purple-400">Variasi ${i + 1}</span>
          <div class="flex items-center gap-2">
            <span class="char-count text-xs ${charClass(text)}">${charCountBody(text)}/400 aksara</span>
            <button type="button" class="card-btn copy-btn">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
              Salin
            </button>
            <button type="button" class="card-btn regen-btn" title="Jana semula post ini">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
            </button>
          </div>
        </div>
        <textarea class="post-text" spellcheck="false">${escapeHtml(text)}</textarea>
      `;

      // copy
      card.querySelector(".copy-btn").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch (_) {
          const ta = card.querySelector(".post-text");
          ta.select();
          document.execCommand("copy");
        }
        showToast("Disalin ke clipboard ✓");
      });

      // char count live update
      const ta = card.querySelector(".post-text");
      const cc = card.querySelector(".char-count");
      ta.addEventListener("input", () => {
        cc.textContent = `${charCountBody(ta.value)}/400 aksara`;
        cc.className = `char-count text-xs ${charClass(ta.value)}`;
      });

      // regenerate single
      card.querySelector(".regen-btn").addEventListener("click", () => {
        regenerateOne(i, card);
      });

      postsContainer.appendChild(card);
    });
  }

  async function regenerateOne(index, card) {
    const product = productInput.value.trim();
    if (!product) { showToast("Tambahkan produk dahulu"); return; }
    const link = affiliateLinkInput.value.trim();
    if (!link) { showToast("Tambahkan link affiliate anda"); return; }

    const { system, user } = buildPrompt();
    const messages = [
      { role: "system", content: system },
      { role: "user", content: user },
    ];

    const ta = card.querySelector(".post-text");
    const cc = card.querySelector(".char-count");

    setLoading(true);
    showProgress(true, false);
    setProgress("Sedang jana semula…", 15);
    ta.value = "";
    startTimer();

    activeController = new AbortController();
    let tokenCount = 0;

    try {
      const raw = await streamChat({
        messages,
        temperature: 1.0,
        signal: activeController.signal,
        onToken: (full) => {
          tokenCount++;
          ta.value = full;
          ta.scrollTop = ta.scrollHeight;
          cc.textContent = `${charCountBody(full)}/400 aksara`;
          cc.className = `char-count text-xs ${charClass(full)}`;
          setProgress(`AI sedang menulis… (${full.length} aksara)`, Math.min(90, 25 + tokenCount * 0.6));
        },
      });

      if (!raw.trim()) throw new Error("Tiada respons daripada model");

      const posts = raw.split(/---POST---/g).map((p) => p.trim()).filter(Boolean);
      const text = posts[index] || posts[0] || "";

      if (!text) throw new Error("Tiada respons daripada model");

      ta.value = enforceLimit(text);
      cc.textContent = `${charCountBody(text)}/400 aksara`;
      cc.className = `char-count text-xs ${charClass(text)}`;
      const totalTime = stopTimer();
      setProgress(`Siap dalam ${totalTime}s`, 100);
      showProgress(false);
    } catch (err) {
      if (err.name === "AbortError") {
        showToast("Penjanaan dibatalkan");
      } else {
        console.error(err);
        showToast(err.message || "Ada masalah, sila cuba lagi");
        ta.value = "";
        cc.textContent = "0/400 aksara";
        cc.className = "char-count text-xs text-neutral-500";
      }
      stopTimer();
      showProgress(false);
    } finally {
      activeController = null;
      setLoading(false);
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---------- Events ----------
  modelSelect.addEventListener("change", () => {
    customModelWrap.classList.toggle("hidden", modelSelect.value !== "custom");
  });

  toggleKeyBtn.addEventListener("click", () => {
    const t = apiKeyInput;
    t.type = t.type === "password" ? "text" : "password";
  });

  saveSettingsBtn.addEventListener("click", saveSettings);

  generateBtn.addEventListener("click", generatePosts);

  cancelGenBtn.addEventListener("click", () => {
    if (activeController) activeController.abort();
  });

  historyList.addEventListener("click", (e) => {
    const row = e.target.closest(".load-hist, .del-hist");
    if (!row) return;
    const card = row.closest("[data-id]");
    if (!card) return;
    const id = Number(card.dataset.id);
    const entry = loadHistory().find((x) => x.id === id);
    if (row.classList.contains("load-hist")) {
      loadHistoryEntry(entry);
    } else if (row.classList.contains("del-hist")) {
      deleteHistory(id);
    }
  });

  clearHistoryBtn.addEventListener("click", () => {
    clearHistory();
    showToast("Sejarah dikosongkan");
  });

  clearBtn.addEventListener("click", () => {
    postsContainer.innerHTML = "";
    outputSection.classList.add("hidden");
    statusEl.textContent = "";
  });

  // Enter-to-generate in the main inputs
  [productInput, affiliateLinkInput].forEach((el) => {
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") generatePosts();
    });
  });

  // ---------- Init ----------
  loadSettings();
  renderHistory();
})();