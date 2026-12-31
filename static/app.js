/*
 * CipherMind — Frontend Controller (Python FastAPI Client)
 * All game state, secret selection, Yes/No deduction, and fuzzy guessing
 * run securely on the Python backend (/api/*).
 */

(function () {
  const STORAGE_KEYS = {
    stats: "ciphermind_stats_v1",
    theme: "ciphermind_theme_v1",
    sound: "ciphermind_sound_v1"
  };

  const loadJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  };
  const saveJSON = (key, val) => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  };

  // Subtle Web Audio API synthesizer for tactile UI feedback
  let audioCtx = null;
  function playSound(type) {
    if (!state.soundEnabled) return;
    try {
      if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const tone = (freq, start, dur, gainVal = 0.08, wave = "sine") => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      if (type === "yes") {
        tone(523.25, 0, 0.14, 0.09, "triangle");
        tone(659.25, 0.08, 0.22, 0.09, "triangle");
      } else if (type === "no") {
        tone(293.66, 0, 0.14, 0.08, "triangle");
        tone(220.00, 0.09, 0.22, 0.08, "triangle");
      } else if (type === "lock") {
        tone(392.00, 0, 0.09, 0.06, "sine");
        tone(587.33, 0.08, 0.18, 0.07, "sine");
      } else if (type === "win") {
        tone(523.25, 0, 0.16, 0.09, "triangle");
        tone(659.25, 0.11, 0.16, 0.09, "triangle");
        tone(783.99, 0.22, 0.18, 0.09, "triangle");
        tone(1046.5, 0.34, 0.42, 0.10, "triangle");
      } else if (type === "lose") {
        tone(349.23, 0, 0.18, 0.07, "sine");
        tone(311.13, 0.15, 0.18, 0.07, "sine");
        tone(261.63, 0.30, 0.35, 0.07, "sine");
      }
    } catch (_) {}
  }

  // Client state mirrors server snapshot
  const state = {
    poolType: "all",
    questionLimit: 10,
    showHints: true,
    soundEnabled: loadJSON(STORAGE_KEYS.sound, true),
    theme: loadJSON(STORAGE_KEYS.theme, "dark"),
    stats: loadJSON(STORAGE_KEYS.stats, { played: 0, wins: 0, streak: 0, bestQs: null }),

    sessionId: null,
    snapshot: null,
    lastReveal: null,
    activeCategory: "Smart",
    datasetFilter: "all",
    busy: false
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    homeScreen: $("homeScreen"),
    gameScreen: $("gameScreen"),
    revealScreen: $("revealScreen"),
    homeLogoBtn: $("homeLogoBtn"),

    poolCountAll: $("poolCountAll"),
    poolCountIndian: $("poolCountIndian"),
    poolCountGlobal: $("poolCountGlobal"),
    poolSelector: $("poolSelector"),
    limitSelector: $("limitSelector"),
    hintModeToggle: $("hintModeToggle"),
    startGameBtn: $("startGameBtn"),

    statPlayed: $("statPlayed"),
    statWins: $("statWins"),
    statStreak: $("statStreak"),
    statBest: $("statBest"),
    topStreakChip: $("topStreakChip"),
    topStreakVal: $("topStreakVal"),

    activePoolLabel: $("activePoolLabel"),
    newRoundQuickBtn: $("newRoundQuickBtn"),
    avatarAura: $("avatarAura"),
    mysteryAvatar: $("mysteryAvatar"),
    verdictStamp: $("verdictStamp"),
    verdictReadout: $("verdictReadout"),

    qUsedVal: $("qUsedVal"),
    qLimitVal: $("qLimitVal"),
    pipRow: $("pipRow"),
    remainingLine: $("remainingLine"),
    poolMeterBox: $("poolMeterBox"),
    candLeftVal: $("candLeftVal"),
    candTotalVal: $("candTotalVal"),
    meterFill: $("meterFill"),

    guessForm: $("guessForm"),
    guessInput: $("guessInput"),
    guessAutocomplete: $("guessAutocomplete"),
    guessSubmitBtn: $("guessSubmitBtn"),
    guessFeedback: $("guessFeedback"),
    wrongGuessCount: $("wrongGuessCount"),
    revealAnswerBtn: $("revealAnswerBtn"),

    askForm: $("askForm"),
    questionInput: $("questionInput"),
    askSubmitBtn: $("askSubmitBtn"),
    guidanceBanner: $("guidanceBanner"),
    guidanceText: $("guidanceText"),
    guidanceChips: $("guidanceChips"),

    chipTabs: $("chipTabs"),
    quickChips: $("quickChips"),
    qaList: $("qaList"),
    emptyLog: $("emptyLog"),
    logSummary: $("logSummary"),

    resultPill: $("resultPill"),
    revealHeadline: $("revealHeadline"),
    revealSub: $("revealSub"),
    revealPortrait: $("revealPortrait"),
    revealInitials: $("revealInitials"),
    revealPhoto: $("revealPhoto"),
    revealAliveBadge: $("revealAliveBadge"),
    revealField: $("revealField"),
    revealName: $("revealName"),
    revealEra: $("revealEra"),
    revealNat: $("revealNat"),
    revealGender: $("revealGender"),
    revealSummary: $("revealSummary"),
    revealAwards: $("revealAwards"),
    revealGoogleLink: $("revealGoogleLink"),
    revealWikiLink: $("revealWikiLink"),
    playAgainBtn: $("playAgainBtn"),
    shareScoreBtn: $("shareScoreBtn"),
    backHomeBtn: $("backHomeBtn"),
    shareToast: $("shareToast"),
    recapList: $("recapList"),

    openDatasetBtn: $("openDatasetBtn"),
    closeDatasetBtn: $("closeDatasetBtn"),
    datasetModal: $("datasetModal"),
    datasetMetaNote: $("datasetMetaNote"),
    datasetSearch: $("datasetSearch"),
    datasetFilter: $("datasetFilter"),
    datasetGrid: $("datasetGrid"),

    openHelpBtn: $("openHelpBtn"),
    closeHelpBtn: $("closeHelpBtn"),
    gotItHelpBtn: $("gotItHelpBtn"),
    helpModal: $("helpModal"),

    soundToggleBtn: $("soundToggleBtn"),
    soundOnIcon: $("soundOnIcon"),
    soundOffIcon: $("soundOffIcon"),
    themeToggleBtn: $("themeToggleBtn"),
    sunIcon: $("sunIcon"),
    moonIcon: $("moonIcon"),
    confettiCanvas: $("confettiCanvas")
  };

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options
    });
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        if (err.detail) msg = err.detail;
      } catch (_) {}
      throw new Error(msg);
    }
    return res.json();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showScreen(name) {
    el.homeScreen.classList.toggle("active", name === "home");
    el.gameScreen.classList.toggle("active", name === "game");
    el.revealScreen.classList.toggle("active", name === "reveal");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    el.sunIcon.hidden = theme === "light";
    el.moonIcon.hidden = theme === "dark";
    saveJSON(STORAGE_KEYS.theme, theme);
  }

  function applySound(enabled) {
    state.soundEnabled = enabled;
    el.soundOnIcon.hidden = !enabled;
    el.soundOffIcon.hidden = enabled;
    saveJSON(STORAGE_KEYS.sound, enabled);
  }

  function renderStats() {
    const s = state.stats;
    el.statPlayed.textContent = s.played;
    el.statWins.textContent = s.wins;
    el.statStreak.textContent = s.streak;
    el.statBest.textContent = s.bestQs === null ? "—" : `${s.bestQs}Q`;
    el.topStreakVal.textContent = s.streak;
    el.topStreakChip.hidden = s.streak <= 0;
  }

  async function loadMeta() {
    try {
      const data = await api("/api/meta");
      el.poolCountAll.textContent = data.counts.all;
      el.poolCountIndian.textContent = data.counts.indian;
      el.poolCountGlobal.textContent = data.counts.global;
    } catch (err) {
      console.error("Failed to load meta:", err);
    }
  }

  // ==================== GAME FLOW ====================
  async function startNewGame() {
    if (state.busy) return;
    state.busy = true;
    state.showHints = el.hintModeToggle.checked;
    state.activeCategory = "Smart";
    state.lastReveal = null;

    try {
      const snap = await api("/api/game/new", {
        method: "POST",
        body: JSON.stringify({
          poolType: state.poolType,
          questionLimit: state.questionLimit,
          showHints: state.showHints
        })
      });

      state.sessionId = snap.sessionId;
      state.snapshot = snap;

      el.activePoolLabel.textContent = snap.poolLabel;
      el.qLimitVal.textContent = snap.questionLimit;
      el.pipRow.style.gridTemplateColumns = `repeat(${snap.questionLimit}, 1fr)`;
      el.poolMeterBox.hidden = !snap.showHints;

      el.avatarAura.className = "avatar-aura";
      el.mysteryAvatar.className = "mystery-avatar";
      el.verdictStamp.hidden = true;
      el.verdictReadout.innerHTML = `<span class="verdict-muted">Ask your first Yes / No question to begin</span>`;

      el.questionInput.value = "";
      el.questionInput.disabled = false;
      el.askSubmitBtn.disabled = false;
      el.guidanceBanner.hidden = true;

      el.guessInput.value = "";
      el.guessAutocomplete.hidden = true;
      el.guessFeedback.hidden = true;
      el.wrongGuessCount.hidden = true;

      el.chipTabs.querySelectorAll(".tab").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.cat === "Smart");
      });

      el.qaList.innerHTML = "";
      el.qaList.appendChild(el.emptyLog);
      el.emptyLog.hidden = false;

      renderSnapshot(snap);
      showScreen("game");
      playSound("lock");
      setTimeout(() => el.questionInput.focus(), 220);
    } catch (err) {
      alert(`Could not start game: ${err.message}`);
    } finally {
      state.busy = false;
    }
  }

  function renderSnapshot(snap) {
    state.snapshot = snap;
    el.qUsedVal.textContent = snap.questionsUsed;

    // Pips
    el.pipRow.innerHTML = "";
    for (let i = 0; i < snap.questionLimit; i++) {
      const pip = document.createElement("span");
      pip.className = "pip";
      if (i < snap.askedLog.length) {
        const entry = snap.askedLog[i];
        pip.classList.add(entry.answer ? "yes" : "no");
        pip.title = `Q${i + 1}: ${entry.text} → ${entry.answer ? "YES" : "NO"}`;
      }
      el.pipRow.appendChild(pip);
    }

    // Remaining message
    el.remainingLine.className = "remaining-line";
    if (snap.questionsLeft === 0) {
      el.remainingLine.classList.add("zero");
      el.remainingLine.textContent = "Final chance! Make your guess below.";
      el.questionInput.disabled = true;
      el.askSubmitBtn.disabled = true;
    } else if (snap.questionsLeft <= 2) {
      el.remainingLine.classList.add("low");
      el.remainingLine.textContent = `${snap.questionsLeft} ${snap.questionsLeft === 1 ? "question" : "questions"} left — narrow it down!`;
      el.questionInput.disabled = false;
      el.askSubmitBtn.disabled = false;
    } else {
      el.remainingLine.textContent = `${snap.questionsLeft} questions remaining`;
      el.questionInput.disabled = false;
      el.askSubmitBtn.disabled = false;
    }

    // Candidate meter
    el.candLeftVal.textContent = snap.candidatesLeft;
    el.candTotalVal.textContent = snap.poolTotal;
    const pct = snap.poolTotal > 0 ? Math.max(4, Math.round((snap.candidatesLeft / snap.poolTotal) * 100)) : 100;
    el.meterFill.style.width = `${pct}%`;

    // Log summary
    el.logSummary.textContent = `${snap.yesCount} YES · ${snap.noCount} NO`;

    // Smart chips
    renderQuickChips(snap.smartQuestions, snap.questionsLeft === 0 || snap.gameOver, snap.showHints && snap.candidatesLeft > 1);
  }

  function renderQuickChips(questions, disabled, showSplit) {
    el.quickChips.innerHTML = "";
    if (!questions || questions.length === 0) {
      el.quickChips.innerHTML = `<span class="verdict-muted" style="font-size:0.84rem">All preset questions in this category asked — try another tab or type a custom question!</span>`;
      return;
    }
    questions.forEach(q => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "q-chip";
      btn.disabled = disabled;
      btn.title = q.text;
      const splitBadge = showSplit
        ? `<span class="q-chip-split">${q.yesCount}Y/${q.noCount}N</span>`
        : "";
      btn.innerHTML = `<span>${escapeHtml(q.short)}</span>${splitBadge}`;
      btn.addEventListener("click", () => askQuestion({ questionId: q.id }));
      el.quickChips.appendChild(btn);
    });
  }

  async function askQuestion({ questionId = null, text = null }) {
    if (!state.sessionId || state.busy) return;
    state.busy = true;
    try {
      const data = await api("/api/game/ask", {
        method: "POST",
        body: JSON.stringify({
          sessionId: state.sessionId,
          questionId,
          text,
          category: state.activeCategory
        })
      });

      if (!data.ok) {
        showGuidance(data.reason, data.suggestions || []);
        if (data.state) renderSnapshot(data.state);
        return;
      }

      el.guidanceBanner.hidden = true;
      el.questionInput.value = "";
      applyAnswerVisual(data.entry, data.answerText);
      renderSnapshot(data.state);

      if (data.state.questionsLeft === 0) {
        setTimeout(() => el.guessInput.focus(), 280);
      }
    } catch (err) {
      showGuidance(`Connection error: ${err.message}`, []);
    } finally {
      state.busy = false;
    }
  }

  function showGuidance(reason, suggestions) {
    el.guidanceText.textContent = reason;
    el.guidanceChips.innerHTML = "";
    suggestions.forEach(q => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "q-chip";
      b.textContent = q.text;
      b.addEventListener("click", () => {
        el.guidanceBanner.hidden = true;
        askQuestion({ questionId: q.id });
      });
      el.guidanceChips.appendChild(b);
    });
    el.guidanceBanner.hidden = false;
  }

  function applyAnswerVisual(entry, answerText) {
    const cls = entry.answer ? "yes" : "no";
    el.avatarAura.className = `avatar-aura state-${cls}`;
    el.mysteryAvatar.classList.remove("pop", "state-yes", "state-no");
    void el.mysteryAvatar.offsetWidth;
    el.mysteryAvatar.classList.add("pop", `state-${cls}`);

    el.verdictStamp.hidden = false;
    el.verdictStamp.textContent = answerText;
    el.verdictStamp.className = `verdict-stamp ${cls}`;

    el.verdictReadout.innerHTML = `<span class="verdict-last-q">${escapeHtml(entry.text)}</span>`;

    el.emptyLog.hidden = true;
    const item = document.createElement("div");
    item.className = `qa-item is-${cls}`;
    item.innerHTML = `
      <div class="qa-left">
        <span class="qa-num">#${String(entry.index).padStart(2, "0")}</span>
        <span class="qa-text">${escapeHtml(entry.text)}</span>
      </div>
      <span class="qa-badge ${cls}">${answerText}</span>
    `;
    el.qaList.prepend(item);
    playSound(cls);
  }

  // ==================== GUESSING & AUTOCOMPLETE ====================
  let acTimer = null;
  function handleAutocompleteInput() {
    clearTimeout(acTimer);
    const val = el.guessInput.value.trim();
    if (!val || !state.sessionId) {
      el.guessAutocomplete.hidden = true;
      return;
    }
    acTimer = setTimeout(async () => {
      try {
        const data = await api("/api/game/autocomplete", {
          method: "POST",
          body: JSON.stringify({ sessionId: state.sessionId, query: val })
        });
        const list = data.suggestions || [];
        if (list.length === 0) {
          el.guessAutocomplete.hidden = true;
          return;
        }
        el.guessAutocomplete.innerHTML = "";
        list.forEach(p => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ac-item";
          btn.innerHTML = `<span><strong>${escapeHtml(p.name)}</strong></span><span class="ac-meta">${escapeHtml(p.field)}</span>`;
          btn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            el.guessInput.value = p.name;
            el.guessAutocomplete.hidden = true;
            submitGuess(p.name);
          });
          el.guessAutocomplete.appendChild(btn);
        });
        el.guessAutocomplete.hidden = false;
      } catch (_) {}
    }, 100);
  }

  async function submitGuess(rawGuess) {
    if (!state.sessionId || !rawGuess || state.busy) return;
    state.busy = true;
    el.guessAutocomplete.hidden = true;
    try {
      const data = await api("/api/game/guess", {
        method: "POST",
        body: JSON.stringify({ sessionId: state.sessionId, guess: rawGuess })
      });
      state.snapshot = data.state;

      if (data.gameOver) {
        finishGame(data.won, data.subtitle, data.reveal, data.state);
        return;
      }

      playSound("no");
      el.guessInput.value = "";
      el.guessFeedback.hidden = false;
      el.guessFeedback.textContent = data.feedback;
      const wc = data.state.wrongGuesses.length;
      el.wrongGuessCount.hidden = false;
      el.wrongGuessCount.textContent = `${wc} wrong ${wc === 1 ? "guess" : "guesses"}`;
    } catch (err) {
      el.guessFeedback.hidden = false;
      el.guessFeedback.textContent = err.message;
    } finally {
      state.busy = false;
    }
  }

  async function revealAnswer() {
    if (!state.sessionId || state.busy) return;
    state.busy = true;
    try {
      const data = await api("/api/game/reveal", {
        method: "POST",
        body: JSON.stringify({ sessionId: state.sessionId })
      });
      finishGame(false, data.subtitle, data.reveal, data.state);
    } catch (err) {
      alert(err.message);
    } finally {
      state.busy = false;
    }
  }

  // ==================== REVEAL SCREEN ====================
  function finishGame(won, subtitle, p, snap) {
    state.snapshot = snap;
    state.lastReveal = p;

    state.stats.played += 1;
    if (won) {
      state.stats.wins += 1;
      state.stats.streak += 1;
      const qsUsed = Math.max(1, snap.questionsUsed);
      if (state.stats.bestQs === null || qsUsed < state.stats.bestQs) {
        state.stats.bestQs = qsUsed;
      }
    } else {
      state.stats.streak = 0;
    }
    saveJSON(STORAGE_KEYS.stats, state.stats);
    renderStats();

    el.resultPill.className = `result-pill ${won ? "win" : "lose"}`;
    el.resultPill.textContent = won ? "SOLVED" : "REVEALED";
    el.revealHeadline.textContent = won
      ? (snap.questionsUsed <= 5 ? "Mind Reader!" : "Brilliant Deduction!")
      : `It was ${p.name}`;
    el.revealSub.textContent = subtitle || "";

    el.revealPortrait.style.background = `linear-gradient(135deg, ${p.accent}, #1e293b)`;
    el.revealInitials.textContent = p.initials;
    el.revealInitials.hidden = false;
    el.revealPhoto.hidden = true;
    el.revealPhoto.removeAttribute("src");
    el.revealPhoto.alt = p.name;

    el.revealAliveBadge.className = `status-badge ${p.alive ? "alive" : "dead"}`;
    el.revealAliveBadge.textContent = p.alive ? "Alive" : `Passed away ${p.diedYear}`;

    el.revealField.textContent = p.field;
    el.revealName.textContent = p.name;
    el.revealEra.textContent = p.era;
    el.revealNat.textContent = p.nationality;
    el.revealGender.textContent = p.gender === "male" ? "Male" : "Female";
    el.revealSummary.textContent = p.summary;

    el.revealAwards.innerHTML = p.awards.length
      ? p.awards.map(a => `<span class="award-chip">★ ${escapeHtml(a)}</span>`).join("")
      : "";

    el.revealGoogleLink.href = p.googleUrl;
    el.revealWikiLink.href = p.wikiUrl;
    el.shareToast.hidden = true;

    el.recapList.innerHTML = "";
    if (snap.askedLog.length === 0) {
      el.recapList.innerHTML = `<span class="verdict-muted" style="font-size:0.86rem">You solved it without asking a single question!</span>`;
    } else {
      snap.askedLog.forEach(item => {
        const cls = item.answer ? "yes" : "no";
        const row = document.createElement("div");
        row.className = "recap-chip";
        row.innerHTML = `
          <span title="${escapeHtml(item.text)}">Q${item.index}. ${escapeHtml(item.label || item.text)}</span>
          <span class="qa-badge ${cls}" style="padding:2px 9px;font-size:0.7rem">${item.answer ? "YES" : "NO"}</span>
        `;
        el.recapList.appendChild(row);
      });
    }

    showScreen("reveal");
    if (won) {
      playSound("win");
      launchConfetti();
    } else {
      playSound("lose");
    }

    fetchPortrait(snap.sessionId);
  }

  async function fetchPortrait(sessionId) {
    try {
      const data = await api(`/api/game/portrait/${encodeURIComponent(sessionId)}`);
      if (!data.imageUrl || state.sessionId !== sessionId) return;
      const img = new Image();
      img.onload = () => {
        if (state.sessionId !== sessionId) return;
        el.revealPhoto.src = data.imageUrl;
        el.revealPhoto.hidden = false;
        el.revealInitials.hidden = true;
      };
      img.src = data.imageUrl;
    } catch (_) {}
  }

  async function handleShareScore() {
    if (!state.snapshot || !state.lastReveal) return;
    const snap = state.snapshot;
    const blocks = snap.askedLog.map(x => x.answer ? "🟩" : "🟥").join("");
    const score = snap.won ? `${snap.questionsUsed}/${snap.questionLimit}` : `X/${snap.questionLimit}`;
    const text = `CipherMind ${score} (${snap.poolLabel})\n${blocks || "🎯 First-shot guess!"}\nMystery: ${snap.won ? "Solved!" : state.lastReveal.name}`;
    try {
      await navigator.clipboard.writeText(text);
      el.shareToast.textContent = "Scorecard copied to clipboard!";
      el.shareToast.hidden = false;
    } catch (_) {
      el.shareToast.textContent = text.replace(/\n/g, " — ");
      el.shareToast.hidden = false;
    }
  }

  // ==================== DATASET EXPLORER ====================
  let dsTimer = null;
  async function renderDataset() {
    const search = el.datasetSearch.value.trim();
    const filter = state.datasetFilter;
    try {
      const data = await api(`/api/dataset?search=${encodeURIComponent(search)}&filter=${encodeURIComponent(filter)}`);
      el.datasetMetaNote.textContent = `${data.total} verified personalities · ${data.meta.referenceNote}`;
      el.datasetGrid.innerHTML = "";
      if (data.items.length === 0) {
        el.datasetGrid.innerHTML = `<p style="color:var(--text-dim);grid-column:1/-1;text-align:center;padding:20px">No matching personalities found.</p>`;
        return;
      }
      data.items.forEach(p => {
        const card = document.createElement("div");
        card.className = "ds-card";
        card.innerHTML = `
          <div class="ds-card-top">
            <span class="ds-name">${escapeHtml(p.name)}</span>
            <span class="ds-dot ${p.alive ? "alive" : "dead"}" title="${p.alive ? "Alive" : "Deceased"}"></span>
          </div>
          <div class="ds-meta">${escapeHtml(p.field)} · ${escapeHtml(p.nationality)}</div>
          <div class="ds-meta mono">${escapeHtml(p.era)}</div>
          <div class="ds-links">
            <a href="${p.googleUrl}" target="_blank" rel="noopener noreferrer">Google ↗</a>
            <a href="${p.wikiUrl}" target="_blank" rel="noopener noreferrer">Wikipedia ↗</a>
          </div>
        `;
        el.datasetGrid.appendChild(card);
      });
    } catch (err) {
      el.datasetGrid.innerHTML = `<p style="color:var(--no);grid-column:1/-1;text-align:center;padding:20px">Could not load dataset: ${escapeHtml(err.message)}</p>`;
    }
  }

  // ==================== CONFETTI ====================
  function launchConfetti() {
    const canvas = el.confettiCanvas;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#10b981", "#7c6af6", "#38bdf8", "#f59e0b", "#ec4899", "#facc15"];
    const particles = Array.from({ length: 120 }, () => ({
      x: canvas.width * 0.5 + (Math.random() - 0.5) * 160,
      y: canvas.height * 0.36,
      vx: (Math.random() - 0.5) * 13,
      vy: Math.random() * -11 - 4,
      size: Math.random() * 7 + 4,
      rot: Math.random() * 360,
      vrot: (Math.random() - 0.5) * 12,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const pt of particles) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.28;
        pt.vx *= 0.99;
        pt.rot += pt.vrot;
        pt.life -= 0.0085;
        if (pt.life > 0 && pt.y < canvas.height + 30) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, pt.life);
          ctx.translate(pt.x, pt.y);
          ctx.rotate((pt.rot * Math.PI) / 180);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
          ctx.restore();
        }
      }
      if (alive > 0) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    tick();
  }

  // ==================== INIT & EVENTS ====================
  function init() {
    applyTheme(state.theme);
    applySound(state.soundEnabled);
    renderStats();
    loadMeta();

    el.poolSelector.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.poolType = btn.dataset.pool;
      el.poolSelector.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b === btn));
    });

    el.limitSelector.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.questionLimit = parseInt(btn.dataset.limit, 10);
      el.limitSelector.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b === btn));
    });

    el.startGameBtn.addEventListener("click", startNewGame);
    el.playAgainBtn.addEventListener("click", startNewGame);
    el.newRoundQuickBtn.addEventListener("click", startNewGame);
    el.backHomeBtn.addEventListener("click", () => showScreen("home"));
    el.homeLogoBtn.addEventListener("click", () => showScreen("home"));

    el.askForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = el.questionInput.value.trim();
      if (text) askQuestion({ text });
    });

    el.guessForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = el.guessInput.value.trim();
      if (val) submitGuess(val);
    });
    el.guessInput.addEventListener("input", handleAutocompleteInput);
    el.guessInput.addEventListener("blur", () => {
      setTimeout(() => { el.guessAutocomplete.hidden = true; }, 160);
    });
    el.revealAnswerBtn.addEventListener("click", revealAnswer);

    el.chipTabs.addEventListener("click", async (e) => {
      const tab = e.target.closest(".tab");
      if (!tab || !state.sessionId) return;
      state.activeCategory = tab.dataset.cat;
      el.chipTabs.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
      try {
        const data = await api(`/api/game/questions?sessionId=${encodeURIComponent(state.sessionId)}&category=${encodeURIComponent(state.activeCategory)}`);
        renderQuickChips(data.smartQuestions, state.snapshot.questionsLeft === 0 || state.snapshot.gameOver, state.snapshot.showHints && state.snapshot.candidatesLeft > 1);
      } catch (_) {}
    });

    el.shareScoreBtn.addEventListener("click", handleShareScore);

    el.themeToggleBtn.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    el.soundToggleBtn.addEventListener("click", () => applySound(!state.soundEnabled));

    el.openDatasetBtn.addEventListener("click", () => {
      el.datasetModal.hidden = false;
      renderDataset();
      el.datasetSearch.focus();
    });
    el.closeDatasetBtn.addEventListener("click", () => { el.datasetModal.hidden = true; });
    el.datasetModal.addEventListener("click", (e) => {
      if (e.target === el.datasetModal) el.datasetModal.hidden = true;
    });
    el.datasetSearch.addEventListener("input", () => {
      clearTimeout(dsTimer);
      dsTimer = setTimeout(renderDataset, 120);
    });
    el.datasetFilter.addEventListener("click", (e) => {
      const btn = e.target.closest(".pill");
      if (!btn) return;
      state.datasetFilter = btn.dataset.filter;
      el.datasetFilter.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b === btn));
      renderDataset();
    });

    el.openHelpBtn.addEventListener("click", () => { el.helpModal.hidden = false; });
    el.closeHelpBtn.addEventListener("click", () => { el.helpModal.hidden = true; });
    el.gotItHelpBtn.addEventListener("click", () => { el.helpModal.hidden = true; });
    el.helpModal.addEventListener("click", (e) => {
      if (e.target === el.helpModal) el.helpModal.hidden = true;
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        el.datasetModal.hidden = true;
        el.helpModal.hidden = true;
        el.guessAutocomplete.hidden = true;
        return;
      }
      if (!el.gameScreen.classList.contains("active") || !el.datasetModal.hidden || !el.helpModal.hidden) return;
      const inInput = document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA";
      if (!inInput && e.key === "/" && !el.questionInput.disabled) {
        e.preventDefault();
        el.questionInput.focus();
      } else if (!inInput && e.key.toLowerCase() === "g") {
        e.preventDefault();
        el.guessInput.focus();
      }
    });
  }

  init();
})();
