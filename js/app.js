/* =====================================================================
   Tiếng Anh Cô Thương — Luyện 50 Đề Vào 10 Quảng Ninh & Kho Kiến Thức
   Works over both file:/// and HTTP with localStorage persistence
   ===================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "qn10_pastel_progress_v1";
  const THEME_KEY = "qn10_pastel_theme_v1";
  const THEMES = [
    { id: "peach", name: "Đào Kem", icon: "🌸", swatch: "#f28ba8" },
    { id: "sakura", name: "Hồng Anh Đào", icon: "🌷", swatch: "#eb7aa8" },
    { id: "mint", name: "Bạc Hà", icon: "🌿", swatch: "#5dbda0" },
    { id: "matcha", name: "Trà Matcha", icon: "🍵", swatch: "#79b465" },
    { id: "sky", name: "Trời Xanh", icon: "☁️", swatch: "#68ace3" },
    { id: "iceblue", name: "Xanh Băng", icon: "🧊", swatch: "#59b6c9" },
    { id: "lavender", name: "Oải Hương", icon: "💜", swatch: "#9f89e8" },
    { id: "lilac", name: "Việt Quất Sữa", icon: "🫐", swatch: "#7b8cd9" },
    { id: "butter", name: "Vàng Bơ", icon: "🌼", swatch: "#deb047" },
    { id: "coral", name: "San Hô Sữa", icon: "🪸", swatch: "#ea8871" }
  ];
  const PUP_LINES = [
    "Gâu gâu! Cố lên đạt 10 điểm lớp 10 cùng Cô Thương nhé! 🐾",
    "Nhớ đọc kỹ đề ĐỒNG NGHĨA hay TRÁI NGHĨA nha! 🌸",
    "Làm đủ 50 câu rồi mới bấm Nộp bài để nhận điểm to đùng nha! ✨",
    "Gâu~ Chia động từ nhớ nhìn dấu hiệu thì nhé! 💡",
    "Mỗi ngày 1 đề Quảng Ninh — Tự tin vào lớp 10! 🎓",
    "Mục Kiến thức sẽ được Cô Thương cập nhật liên tục sau mỗi buổi học! 📖",
    "Câu viết lại nhớ viết hoa chữ cái đầu và dấu chấm cuối câu! ✍️"
  ];

  const PDF_SEC_INSTRUCTIONS = {
    pron: "Circle the letter A, B, C or D to indicate the word whose underlined part differs from the other three in pronunciation in each of the following questions.",
    stress: "Circle the letter A, B, C or D to indicate the word that differs from the other three in the position of primary stress in each of the following questions.",
    closest: "Circle the letter A, B, C or D to indicate the word(s) CLOSEST in meaning to the underlined word(s) in each of the following questions.",
    opposite: "Circle the letter A, B, C or D to indicate the word(s) OPPOSITE in meaning to the underlined word(s) in each of the following questions.",
    grammar: "Circle the letter A, B, C or D to indicate the correct answer to each of the following questions.",
    error: "Circle the letter A, B, C or D to indicate the underlined part that needs correction in each of the following questions.",
    dialogue: "Circle the letter A, B, C or D to indicate the most suitable response to complete each of the following exchanges.",
    arrange: "Circle the letter A, B, C or D to indicate the correct arrangement of utterances to make a meaningful exchange or text.",
    rewrite: "Complete each of the following sentences in such a way that it means the same as the sentence printed before it."
  };

  let EXAMS = [];
  let TOPICS = [];
  let KNOWLEDGE = [];
  let ASSIGNMENTS = [];
  let ALL_ITEMS_INDEX = []; // Flat index for fast lookup & review

  let state = {
    filter: "all",
    search: "",
    collapsed: {}, // moduleId -> true/false
    progress: {},  // unitId -> { score10, correct, total, wrongIds, elapsedSec, updatedAt, answers }
    kbDone: {},    // kbId -> true
    recent: [],    // [{ id, kind, title, score10, correct, total, ts }]
    activeUnit: null, // { id, kind, title, badge, questions, passages, isTimed, defaultSec }
    activeKb: null,   // active knowledge entry
    userAnswers: {},  // q.id -> "A"/"B"/"C"/"D" or rewrite string
    checkedMap: {},   // q.id -> true (used ONLY for skill topics/mock instantMode)
    submitted: false,
    instantMode: false,
    onlyWrong: false,
    timerSec: 3600,
    elapsedSec: 0,
    timerHandle: null,
    animEnabled: true,
    duoPups: false,
    pendingFirstMissingId: null
  };

  // ==================== DOM & VIEWPORT HELPERS ====================
  const $ = (id) => document.getElementById(id);
  let isRestoringHistory = false;

  function pushViewHistory(view, extra, hash) {
    if (isRestoringHistory) return;
    try {
      const cur = history.state || {};
      const key = (extra && extra.key) || view;
      if (cur.view === view && cur.key === key) return;
      history.pushState(Object.assign({ view, key }, extra || {}), "", hash || ("#" + view));
    } catch (_) {}
  }

  function setActiveWorkspace(view) {
    $("view-home").classList.toggle("hidden", view !== "home");
    $("view-exam").classList.toggle("hidden", view !== "exam");
    $("view-knowledge").classList.toggle("hidden", view !== "knowledge");
    if ($("view-teacher")) $("view-teacher").classList.toggle("hidden", view !== "teacher");

    document.body.classList.toggle("in-exam", view === "exam");
    document.body.classList.toggle("in-knowledge", view === "knowledge");
    document.body.classList.toggle("in-teacher", view === "teacher");

    // Remove stray paw prints immediately when leaving home interface
    if (view !== "home") {
      document.querySelectorAll(".pup-paw-trail").forEach((el) => el.remove());
    }
  }

  function setActiveNav(navName) {
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.nav === navName);
    });
  }

  function applyTheme(themeId, notify) {
    const picked = THEMES.find((t) => t.id === themeId) || THEMES[0];
    document.documentElement.setAttribute("data-theme", picked.id);
    try { localStorage.setItem(THEME_KEY, picked.id); } catch (_) {}

    const dot = $("theme-active-swatch");
    const lbl = $("theme-active-label");
    if (dot) dot.textContent = picked.icon;
    if (lbl) lbl.textContent = picked.name + " ▾";

    const grid = $("theme-grid");
    if (grid) {
      grid.querySelectorAll("[data-pick-theme]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.pickTheme === picked.id);
      });
    }
    if (notify) {
      showPupBubble(`Đã đổi sang tông màu ${picked.name} ${picked.icon}!`);
    }
  }

  function renderThemePicker() {
    const grid = $("theme-grid");
    if (!grid) return;
    const cur = document.documentElement.getAttribute("data-theme") || "peach";
    grid.innerHTML = THEMES.map((t) => `
      <button type="button" class="theme-swatch-btn ${t.id === cur ? "active" : ""}" data-pick-theme="${t.id}">
        <span class="theme-swatch-dot" style="background:${t.swatch}"></span>
        <span>${t.icon} ${escapeHtml(t.name)}</span>
      </button>
    `).join("");
    applyTheme(cur, false);
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.progress) state.progress = parsed.progress;
        if (parsed.kbDone) state.kbDone = parsed.kbDone;
        if (Array.isArray(parsed.recent)) state.recent = parsed.recent;
      }
      const th = localStorage.getItem(THEME_KEY);
      if (th && THEMES.some((t) => t.id === th)) {
        document.documentElement.setAttribute("data-theme", th);
      }
    } catch (_) {}
  }

  function saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        progress: state.progress,
        kbDone: state.kbDone,
        recent: state.recent.slice(0, 12)
      }));
    } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Safely render stems/passages allowing only <u>, <b>, <br>
  function safeRichHtml(s) {
    let txt = String(s || "");
    const tokens = [];
    txt = txt.replace(/<\/?(?:u|b|br)\s*\/?>/gi, (m) => {
      const idx = tokens.length;
      tokens.push(m.toLowerCase().replace(/\s+/g, ""));
      return `__TAG_${idx}__`;
    });
    txt = escapeHtml(txt);
    txt = txt.replace(/__TAG_(\d+)__/g, (_, i) => tokens[Number(i)]);
    return txt;
  }

  function formatErrorStemWithBadges(q) {
    let idx = 0;
    const letters = ["A", "B", "C", "D"];
    let html = safeRichHtml(q.stem);
    const hasExplicitTags = /\(\s*A\s*\)/.test(q.stem) && /\(\s*D\s*\)/.test(q.stem);
    if (!hasExplicitTags) {
      html = html.replace(/<u>(.*?)<\/u>/gi, (_, inner) => {
        const l = letters[idx] || "";
        idx++;
        return `<u>${inner}</u>` + (l ? `<span class="err-tag-chip">(${l})</span>` : "");
      });
    }
    return html;
  }

  function formatDuration(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function formatRelativeTime(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return "Vừa xong";
    if (diff < 3600) return Math.floor(diff / 60) + " phút trước";
    if (diff < 86400) return Math.floor(diff / 3600) + " giờ trước";
    return new Date(ts).toLocaleDateString("vi-VN");
  }

  function countAnsweredInUnit(unit) {
    if (!unit || !unit.questions) return 0;
    let cnt = 0;
    unit.questions.forEach((q) => {
      const val = state.userAnswers[q.id];
      if (val !== undefined && String(val).trim() !== "") cnt++;
    });
    return cnt;
  }

  // ==================== REWRITE NORMALIZER ====================
  function normSentence(s) {
    return String(s || "")
      .replace(/[’‘`]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\u00A0/g, " ")
      .replace(/[.?!]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function expandContractions(s) {
    return s
      .replace(/\bcan't\b/g, "cannot")
      .replace(/\bwon't\b/g, "will not")
      .replace(/\bshan't\b/g, "shall not")
      .replace(/\bdon't\b/g, "do not")
      .replace(/\bdoesn't\b/g, "does not")
      .replace(/\bdidn't\b/g, "did not")
      .replace(/\bhasn't\b/g, "has not")
      .replace(/\bhaven't\b/g, "have not")
      .replace(/\bhadn't\b/g, "had not")
      .replace(/\bisn't\b/g, "is not")
      .replace(/\baren't\b/g, "are not")
      .replace(/\bwasn't\b/g, "was not")
      .replace(/\bweren't\b/g, "were not")
      .replace(/\bwouldn't\b/g, "would not")
      .replace(/\bcouldn't\b/g, "could not")
      .replace(/\bshouldn't\b/g, "should not")
      .replace(/\bi'm\b/g, "i am")
      .replace(/\bi've\b/g, "i have")
      .replace(/\bi'll\b/g, "i will")
      .replace(/\bi'd\b/g, "i would")
      .replace(/\bit's\b/g, "it is")
      .replace(/\bthat's\b/g, "that is");
  }

  function isQuestionCorrect(q, userVal) {
    if (!q.ans) return false;
    if (q.type === "rewrite") {
      const rawUser = String(userVal || "").trim();
      if (!rawUser) return false;
      const starter = String(q.starter || "").trim();
      const combined = starter && !normSentence(rawUser).startsWith(normSentence(starter))
        ? (starter + " " + rawUser)
        : rawUser;
      const uNorm = expandContractions(normSentence(combined));
      const uOnlyTail = expandContractions(normSentence(rawUser));
      const accepted = String(q.ans).split(/\s*\|\|\s*/).map((a) => a.trim()).filter(Boolean);
      return accepted.some((acc) => {
        const aNorm = expandContractions(normSentence(acc));
        if (uNorm === aNorm || uOnlyTail === aNorm) return true;
        const noThatU = uNorm.replace(/\b(said|told me|asked|suggested|wished|think|believe|hope)\s+that\b/g, "$1");
        const noThatA = aNorm.replace(/\b(said|told me|asked|suggested|wished|think|believe|hope)\s+that\b/g, "$1");
        return noThatU === noThatA;
      });
    }
    return String(userVal || "").toUpperCase() === String(q.ans).toUpperCase();
  }

  // ==================== SYLLABUS & SIDEBAR RENDER ====================
  function buildModulesList() {
    const mods = [];
    // Module 0: Bài tập về nhà Cô Thương giao (cập nhật thường xuyên từ Server/Cloud)
    if (ASSIGNMENTS.length > 0 || state.filter === "homework") {
      mods.push({
        id: "mod-bai-tap-co-giao",
        kind: "homework",
        theme: "peach",
        title: "Bài Tập Về Nhà — Cô Thương Giao (Cập Nhật Thường Xuyên)",
        countLabel: `${ASSIGNMENTS.length} Bài tập`,
        showJumpStrip: ASSIGNMENTS.length > 10,
        items: ASSIGNMENTS.map((hw, idx) => {
          const qCount = Array.isArray(hw.questions) ? hw.questions.length : 0;
          const mins = hw.time_limit_sec ? Math.round(hw.time_limit_sec / 60) + " phút" : "Không giới hạn";
          const dueTxt = hw.due_at ? ("Hạn: " + new Date(hw.due_at).toLocaleDateString("vi-VN")) : "Làm tự do";
          return {
            id: hw.id,
            badge: "BT" + String(idx + 1).padStart(2, "0"),
            title: hw.title,
            qCount,
            metaText: `${qCount} Câu hỏi • ${mins} • ${dueTxt}`,
            ref: hw,
            isHomework: true
          };
        })
      });
    }

    // Module 1: 50 Đề thi minh họa chuẩn PDF
    mods.push({
      id: "mod-50-de",
      kind: "exams",
      theme: "rose",
      title: "Bộ 50 Đề Thi Minh Họa Vào Lớp 10 Quảng Ninh — Tiếng Anh Cô Thương",
      countLabel: `${EXAMS.length} Đề thi chuẩn PDF`,
      showJumpStrip: true,
      items: EXAMS.map((ex) => ({
        id: ex.id,
        badge: String(ex.num).padStart(2, "0"),
        title: ex.title,
        qCount: ex.questions.length,
        metaText: `1 Đề thi chuẩn PDF / ${ex.questions.length} Câu hỏi • 60 phút`,
        ref: ex,
        isExam: true
      }))
    });

    // Modules 2..5: 4 Chuyên đề kỹ năng cụ thể (giữ nguyên giao diện tự luyện)
    const topicThemes = ["mint", "lav", "peach", "cream"];
    TOPICS.forEach((tg, idx) => {
      mods.push({
        id: "mod-" + tg.id,
        kind: "topic",
        theme: topicThemes[idx % topicThemes.length],
        title: tg.title,
        countLabel: `${tg.sets.length} Bài tập Online`,
        showJumpStrip: tg.sets.length > 12,
        items: tg.sets.map((st) => ({
          id: st.id,
          badge: String(st.setNum).padStart(2, "0"),
          title: st.title,
          qCount: st.questions.length,
          metaText: `1 Chuyên đề / ${st.questions.length} Câu hỏi • Tự luyện`,
          ref: st,
          parentTopic: tg,
          isExam: false
        }))
      });
    });

    // Module 6: Kho Kiến thức Cô Thương (cập nhật theo từng buổi học)
    mods.push({
      id: "mod-kien-thuc",
      kind: "knowledge",
      theme: "cream",
      title: "Kho Kiến Thức Trọng Tâm — Tiếng Anh Cô Thương (Cập Nhật Theo Buổi Học)",
      countLabel: `${KNOWLEDGE.length} Bài kiến thức`,
      showJumpStrip: KNOWLEDGE.length > 10,
      items: KNOWLEDGE.map((kb, idx) => ({
        id: kb.id,
        badge: "KT" + String(kb.num || (idx + 1)).padStart(2, "0"),
        title: kb.title,
        metaText: `${kb.tag || "Kiến thức trọng tâm"} • Cập nhật ${kb.date || "mới nhất"}`,
        ref: kb,
        isKnowledge: true
      }))
    });

    return mods;
  }

  function renderHome() {
    const container = $("course-modules");
    const mods = buildModulesList();
    const search = state.search.trim().toLowerCase();
    let html = "";
    let visibleCount = 0;

    mods.forEach((mod) => {
      if (state.filter === "homework" && mod.kind !== "homework") return;
      if (state.filter === "exams" && mod.kind !== "exams") return;
      if (state.filter === "topics" && mod.kind !== "topic") return;
      if (state.filter === "knowledge" && mod.kind !== "knowledge") return;

      const filteredItems = mod.items.filter((it) => {
        const isDone = it.isKnowledge ? !!state.kbDone[it.id] : !!state.progress[it.id];
        if (state.filter === "done" && !isDone) return false;
        if (state.filter === "todo" && isDone) return false;
        if (search) {
          const kbHay = it.isKnowledge
            ? ((it.ref.summary || "") + " " + (it.ref.tag || "") + " " + (it.ref.sections || []).map((s) => s.heading || "").join(" "))
            : "";
          const hitSelf = it.title.toLowerCase().includes(search) ||
                          mod.title.toLowerCase().includes(search) ||
                          it.badge.toLowerCase().includes(search) ||
                          kbHay.toLowerCase().includes(search);
          if (!hitSelf) return false;
        }
        return true;
      });

      if (filteredItems.length === 0 && (search || state.filter === "done" || state.filter === "todo")) return;

      visibleCount++;
      const defaultCollapsed = mod.id === "mod-cd-trac-nghiem" && !search && state.filter === "all";
      const isCollapsed = state.collapsed.hasOwnProperty(mod.id) ? state.collapsed[mod.id] : defaultCollapsed;

      html += `<article class="module-card theme-${mod.theme} ${isCollapsed ? "collapsed" : ""}" data-mod="${mod.id}">`;
      html += `<div class="module-header" data-toggle-mod="${mod.id}">
        <div class="module-hdr-left">
          <span class="mod-chevron">«</span>
          <div>
            <h2 class="mod-title">${escapeHtml(mod.title)}</h2>
            <div class="mod-subtitle">
              <span>${escapeHtml(mod.countLabel)}</span>
            </div>
          </div>
        </div>
        <div class="mod-open-ico" title="Mở / Thu gọn mục này">⤢</div>
      </div>`;

      html += `<div class="module-body">`;
      if (mod.showJumpStrip && filteredItems.length > 10) {
        html += `<div class="quick-jump-strip">`;
        filteredItems.forEach((it) => {
          const doneCls = (it.isKnowledge ? state.kbDone[it.id] : state.progress[it.id]) ? "done" : "";
          const attr = it.isKnowledge ? `data-open-kb="${it.id}"` : `data-open-id="${it.id}"`;
          html += `<button type="button" class="jump-pill ${doneCls}" ${attr} title="${escapeHtml(it.title)}">${escapeHtml(it.badge)}</button>`;
        });
        html += `</div>`;
      }

      html += `<ul class="lesson-rail">`;
      filteredItems.forEach((it) => {
        if (it.isKnowledge) {
          const kbRead = !!state.kbDone[it.id];
          html += `<li class="lesson-row ${kbRead ? "is-done" : ""}" data-open-kb="${it.id}">
            <div class="lesson-left">
              <span class="lesson-badge">${escapeHtml(it.badge)}</span>
              <div class="lesson-info">
                <div class="lesson-title-line">
                  <span class="lesson-clock">📖</span>
                  <span>${escapeHtml(it.title)}</span>
                </div>
                <div class="lesson-meta">
                  <span>✨</span>
                  <span>${escapeHtml(it.metaText)}</span>
                </div>
              </div>
            </div>
            <div class="lesson-right">
              <span class="lesson-score-pill ${kbRead ? "graded" : ""}">${kbRead ? "Đã ôn ✓" : "Xem bài 📖"}</span>
            </div>
          </li>`;
          return;
        }

        const prog = state.progress[it.id];
        const scoreTxt = prog ? `${prog.score10.toFixed(1)}đ (${prog.correct}/${prog.total})` : "-";
        const scoreCls = prog ? (prog.score10 >= 5 ? "graded" : "low") : "";
        html += `<li class="lesson-row ${prog ? "is-done" : ""}" data-open-id="${it.id}">
          <div class="lesson-left">
            <span class="lesson-badge">${escapeHtml(it.badge)}</span>
            <div class="lesson-info">
              <div class="lesson-title-line">
                <span class="lesson-clock">🕒</span>
                <span>${escapeHtml(it.title)}</span>
              </div>
              <div class="lesson-meta">
                <span>📄</span>
                <span>${escapeHtml(it.metaText)}</span>
              </div>
            </div>
          </div>
          <div class="lesson-right">
            <span class="lesson-score-pill ${scoreCls}">${scoreTxt}</span>
          </div>
        </li>`;
      });
      html += `</ul></div></article>`;
    });

    if (!visibleCount) {
      if (state.filter === "done") {
        html = `<div class="loading-card"><p>🐾 Bạn chưa hoàn thành bài nào. Hãy thử mở <strong>Đề thi minh họa số 01</strong> hoặc một bài <strong>Kiến thức</strong> nhé!</p></div>`;
      } else {
        html = `<div class="loading-card"><p>Không tìm thấy đề thi, chuyên đề hoặc bài kiến thức phù hợp với "<strong>${escapeHtml(state.search)}</strong>".</p></div>`;
      }
    }
    container.innerHTML = html;
    renderSidebarStats();
  }

  function renderSidebarStats() {
    const totalUnits = EXAMS.length + TOPICS.reduce((a, t) => a + t.sets.length, 0);
    const totalQs = EXAMS.reduce((a, e) => a + e.questions.length, 0) +
                    TOPICS.reduce((a, t) => a + t.sets.reduce((b, s) => b + s.questions.length, 0), 0);
    $("stat-total-qs").textContent = totalQs.toLocaleString("vi-VN") + " Câu hỏi";

    const kbStatEl = $("stat-total-kb");
    if (kbStatEl) {
      const kbDoneCount = Object.keys(state.kbDone).filter((k) => state.kbDone[k]).length;
      kbStatEl.textContent = `${KNOWLEDGE.length} Bài (${kbDoneCount} đã ôn)`;
    }

    const doneIds = Object.keys(state.progress);
    const examsDone = EXAMS.filter((e) => state.progress[e.id]).length;
    const pct = totalUnits ? Math.round((doneIds.length / totalUnits) * 100) : 0;

    $("header-done-count").textContent = `${doneIds.length}/${totalUnits}`;
    $("sidebar-prog-pct").textContent = `${pct}%`;
    $("sidebar-prog-bar").style.width = `${pct}%`;
    $("sidebar-exams-done").textContent = `${examsDone} / ${EXAMS.length}`;

    if (doneIds.length > 0) {
      const avg = doneIds.reduce((s, id) => s + Number(state.progress[id].score10 || 0), 0) / doneIds.length;
      $("sidebar-avg-score").textContent = avg.toFixed(1) + " / 10";
    } else {
      $("sidebar-avg-score").textContent = "-";
    }

    const allWrongIds = collectAllWrongIds();
    const wrongSub = $("mock-wrong-sub");
    if (wrongSub) {
      wrongSub.textContent = allWrongIds.length > 0
        ? `Hiện có ${allWrongIds.length} câu cần ôn lại`
        : "Chưa có câu làm sai nào";
    }

    const recEl = $("recent-list");
    const clrBtn = $("btn-clear-history");
    if (!state.recent.length) {
      clrBtn.classList.add("hidden");
      recEl.innerHTML = `<div class="recent-empty"><span class="empty-paw">🐾</span><p>Chưa có bài làm nào gần đây.<br/>Hãy nhấn vào Đề số 01, Chuyên đề hoặc Kiến thức để bắt đầu nhé!</p></div>`;
    } else {
      clrBtn.classList.remove("hidden");
      recEl.innerHTML = state.recent.slice(0, 6).map((r) => `
        <div class="recent-item" data-open-id="${r.id}">
          <div>
            <div class="recent-item-title">${escapeHtml(r.title)}</div>
            <div class="recent-item-sub">${r.correct}/${r.total} câu đúng • ${formatRelativeTime(r.ts)}</div>
          </div>
          <span class="recent-badge">${Number(r.score10).toFixed(1)}đ</span>
        </div>
      `).join("");
    }
  }

  function collectAllWrongIds() {
    const set = new Set();
    Object.values(state.progress).forEach((p) => {
      if (Array.isArray(p.wrongIds)) p.wrongIds.forEach((id) => set.add(id));
    });
    return Array.from(set);
  }

  // ==================== KNOWLEDGE LIBRARY VIEW ====================
  function findKnowledgeById(id) {
    return KNOWLEDGE.find((k) => k.id === id) || KNOWLEDGE[0] || null;
  }

  function openKnowledge(kbOrId) {
    if (window.QNCloudAPI && !window.QNCloudAPI.getSession()) {
      window.QNTeacherPortal?.openAuthModal("login");
      return;
    }
    const kb = typeof kbOrId === "string" ? findKnowledgeById(kbOrId) : (kbOrId || KNOWLEDGE[0]);
    if (!kb) return;
    stopTimer();
    state.activeKb = kb;
    pushViewHistory("knowledge", { key: kb.id, kbId: kb.id }, "#kb-" + kb.id);
    setActiveWorkspace("knowledge");
    setActiveNav("knowledge");

    $("kb-title").textContent = kb.title;
    $("kb-date-pill").textContent = `Cập nhật: ${kb.date || "Mới nhất"}`;
    const isDone = !!state.kbDone[kb.id];
    $("btn-kb-mark-done").textContent = isDone ? "✓ Đã ôn xong (Nhấn để bỏ)" : "✓ Đánh dấu đã ôn";

    let navHtml = "";
    if (KNOWLEDGE.length > 0) {
      navHtml = `<div class="kb-nav-strip">` + KNOWLEDGE.map((item, idx) => {
        const activeCls = item.id === kb.id ? "active" : "";
        const doneCls = state.kbDone[item.id] ? "done" : "";
        const code = "KT" + String(item.num || (idx + 1)).padStart(2, "0");
        return `<button type="button" class="kb-tab-pill ${activeCls} ${doneCls}" data-switch-kb="${item.id}">${escapeHtml(code)}: ${escapeHtml(item.tag || item.title)}</button>`;
      }).join("") + `</div>`;
    }

    const secHtml = (kb.sections || []).map((sec) => `
      <section class="kb-card">
        <div class="kb-sec-head">
          <h3 class="kb-sec-title">${escapeHtml(sec.heading)}</h3>
        </div>
        ${Array.isArray(sec.points) && sec.points.length
          ? `<ul class="kb-sec-points">${sec.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}</ul>`
          : ""}
        ${sec.formula ? `<div class="kb-formula">📌 Công thức / Trọng tâm: ${escapeHtml(sec.formula)}</div>` : ""}
        ${Array.isArray(sec.examples) && sec.examples.length
          ? `<div class="kb-examples"><strong>✏️ Ví dụ minh họa:</strong>${sec.examples.map((ex) => `<div>• ${escapeHtml(ex)}</div>`).join("")}</div>`
          : ""}
        ${sec.tip ? `<div class="kb-tip">💡 Mẹo của Cô Thương: ${escapeHtml(sec.tip)}</div>` : ""}
      </section>
    `).join("");

    $("kb-content").innerHTML = `
      ${navHtml}
      <div class="kb-header-meta">
        <span class="kb-pill">📖 ${escapeHtml(kb.tag || "Kiến thức ôn thi vào 10")}</span>
        <span class="kb-pill">📅 ${escapeHtml(kb.date || "12/12/2026")}</span>
      </div>
      <h2 class="kb-title">${escapeHtml(kb.title)}</h2>
      ${kb.summary ? `<p class="kb-summary">${escapeHtml(kb.summary)}</p>` : ""}
      <div class="kb-sections-list">${secHtml}</div>
    `;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== EXAM LAUNCH & RENDER ====================
  function findUnitById(id) {
    const hw = ASSIGNMENTS.find((a) => a.id === id);
    if (hw) {
      const lim = Number(hw.time_limit_sec || 0);
      return {
        id: hw.id,
        kind: "homework",
        assignmentId: hw.id,
        badge: "BÀI TẬP",
        title: hw.title,
        questions: Array.isArray(hw.questions) ? hw.questions : [],
        passages: Array.isArray(hw.passages) ? hw.passages : [],
        isTimed: lim > 0,
        defaultSec: lim
      };
    }
    const ex = EXAMS.find((e) => e.id === id);
    if (ex) {
      return {
        id: ex.id,
        kind: "exam",
        num: ex.num,
        badge: `ĐỀ ${String(ex.num).padStart(2, "0")}`,
        title: ex.title,
        questions: ex.questions,
        passages: ex.passages || [],
        isTimed: true,
        defaultSec: 3600
      };
    }
    for (const tg of TOPICS) {
      const st = tg.sets.find((s) => s.id === id);
      if (st) {
        return {
          id: st.id,
          kind: "topic",
          badge: tg.badge.toUpperCase(),
          title: st.title,
          questions: st.questions,
          passages: [],
          isTimed: false,
          defaultSec: 0
        };
      }
    }
    return null;
  }

  function openUnit(unit, restorePrevious) {
    if (window.QNCloudAPI && !window.QNCloudAPI.getSession()) {
      window.QNTeacherPortal?.openAuthModal("login");
      return;
    }
    if (!unit) return;
    stopTimer();
    state.activeUnit = unit;
    state.submitted = false;
    state.onlyWrong = false;
    state.userAnswers = {};
    state.checkedMap = {};
    state.elapsedSec = 0;
    state.timerSec = unit.isTimed ? unit.defaultSec : 0;

    const prev = state.progress[unit.id];
    if (restorePrevious && prev && prev.answers) {
      state.userAnswers = Object.assign({}, prev.answers);
      state.submitted = true;
    }

    setActiveWorkspace("exam");
    pushViewHistory("exam", { key: unit.id, unitId: unit.id }, "#exam-" + unit.id);
    $("ex-kind-badge").textContent = unit.badge;
    $("ex-title").textContent = unit.title;

    const isExamPaper = unit.kind === "exam";
    $("label-instant-mode").classList.toggle("hidden", isExamPaper);
    $("exam-answered-pill").classList.toggle("hidden", !isExamPaper);
    $("toggle-instant-mode").checked = !isExamPaper && state.instantMode;

    const filterBtn = $("btn-filter-wrong");
    if (filterBtn) filterBtn.classList.remove("active");

    if (state.submitted) {
      showResultBanner(prev);
    } else {
      const banner = $("result-banner");
      banner.classList.add("hidden");
      banner.classList.remove("is-mega");
      const confetti = $("confetti-layer");
      if (confetti) confetti.innerHTML = "";
      const popModal = $("score-popup-modal");
      if (popModal) popModal.classList.add("hidden");
      $("btn-submit-exam").classList.remove("hidden");
      $("btn-submit-side").classList.remove("hidden");
    }

    renderQuestionsStream();
    renderPalette();
    updateAnsweredPill();
    updateTimerDisplay();
    if (!state.submitted) startTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startTimer() {
    stopTimer();
    state.timerHandle = setInterval(() => {
      if (!state.activeUnit || state.submitted) return;
      state.elapsedSec++;
      if (state.activeUnit.isTimed) {
        state.timerSec = Math.max(0, state.timerSec - 1);
        updateTimerDisplay();
        if (state.timerSec === 0) {
          submitActiveExam();
        }
      } else {
        state.timerSec++;
        updateTimerDisplay();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
  }

  function updateTimerDisplay() {
    $("timer-display").textContent = formatDuration(state.timerSec);
  }

  function updateAnsweredPill() {
    const unit = state.activeUnit;
    const pill = $("exam-answered-pill");
    if (!unit || !pill) return;
    const done = countAnsweredInUnit(unit);
    pill.textContent = `Đã chọn: ${done}/${unit.questions.length}`;
  }

  // ==================== RADIATING CHOICE BURST ANIMATION ====================
  function ensureBurstPortal() {
    let portal = document.getElementById("pdf-burst-portal");
    if (!portal) {
      portal = document.createElement("div");
      portal.id = "pdf-burst-portal";
      portal.className = "pdf-burst-portal";
      document.body.appendChild(portal);
    }
    return portal;
  }

  function spawnChoiceBurst(el) {
    if (!el || !el.getBoundingClientRect) return;
    const rect = el.getBoundingClientRect();
    const letterEl = el.querySelector(".pdf-opt-letter, .pdf-err-tag");
    const anchor = letterEl ? letterEl.getBoundingClientRect() : rect;
    const cx = Math.round(anchor.left + anchor.width / 2);
    const cy = Math.round(anchor.top + anchor.height / 2);
    const portal = ensureBurstPortal();

    const ring1 = document.createElement("span");
    ring1.className = "pdf-burst-ring";
    ring1.style.left = cx + "px";
    ring1.style.top = cy + "px";
    portal.appendChild(ring1);

    const ring2 = document.createElement("span");
    ring2.className = "pdf-burst-ring r2";
    ring2.style.left = cx + "px";
    ring2.style.top = cy + "px";
    portal.appendChild(ring2);

    const colors = ["#ef6d92", "#7cd5b5", "#f6b76b", "#9ca8eb", "#ff9db8", "#7bd2ea"];
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + (Math.random() * 0.25 - 0.12);
      const dist = 26 + Math.random() * 14;
      const dot = document.createElement("span");
      dot.className = "pdf-burst-dot";
      dot.style.left = cx + "px";
      dot.style.top = cy + "px";
      dot.style.setProperty("--tx", Math.round(Math.cos(ang) * dist) + "px");
      dot.style.setProperty("--ty", Math.round(Math.sin(ang) * dist) + "px");
      dot.style.setProperty("--dc", colors[i % colors.length]);
      portal.appendChild(dot);
      setTimeout(() => dot.remove(), 620);
    }

    setTimeout(() => {
      ring1.remove();
      ring2.remove();
    }, 660);
  }

  // ==================== PDF-FAITHFUL EXAM RENDERER (50 DE THI) ====================
  function getPdfOptionLayoutClass(q) {
    const opts = q.options || [];
    const plain = opts.map((o) => String(o || "").replace(/<[^>]+>/g, "").trim());
    const maxLen = plain.reduce((m, s) => Math.max(m, s.length), 0);
    const totalLen = plain.reduce((a, s) => a + s.length, 0);
    const isInlineNoStem = !String(q.stem || "").trim();

    if (isInlineNoStem) {
      if (maxLen <= 10 && totalLen <= 35) return "pdf-opts-4col";
      if (maxLen <= 28 && totalLen <= 95) return "pdf-opts-2col";
      return "pdf-opts-1col";
    }
    if (maxLen <= 14 && totalLen <= 46) return "pdf-opts-4col";
    if (maxLen <= 34 && totalLen <= 112) return "pdf-opts-2col";
    return "pdf-opts-1col";
  }

  function formatPdfErrorStem(q, userVal) {
    const letters = ["A", "B", "C", "D"];
    const underlinedMatches = q.stem ? (q.stem.match(/<u>.*?<\/u>/gi) || []) : [];
    const hasExplicitTags = /\(\s*A\s*\)/.test(q.stem || "") && /\(\s*D\s*\)/.test(q.stem || "");

    if (underlinedMatches.length === 4 && !hasExplicitTags) {
      let idx = 0;
      const html = safeRichHtml(q.stem).replace(/<u>(.*?)<\/u>/gi, (_, inner) => {
        const L = letters[idx++];
        const isSel = userVal === L;
        let cls = isSel ? "selected" : "";
        if (state.submitted) {
          if (L === q.ans) cls += " is-correct";
          else if (isSel && L !== q.ans) cls += " is-wrong";
        }
        return `<span class="pdf-err-inline ${cls}" data-pick-qid="${q.id}" data-letter="${L}" role="button" tabindex="0" title="Chọn đáp án ${L}"><span class="pdf-err-word">${inner}</span><span class="pdf-err-tag">${L}</span></span>`;
      });
      return { html, hasInlineChoices: true };
    }
    return { html: formatErrorStemWithBadges(q), hasInlineChoices: false };
  }

  function formatPdfPassageHtml(rawText) {
    const lines = String(rawText || "").split(/<br\s*\/?>/i);
    const plainLengths = lines
      .map((l) => l.replace(/<[^>]+>/g, "").trim().length)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    const p75 = plainLengths.length ? plainLengths[Math.floor(plainLengths.length * 0.75)] : 82;
    const typicalWidth = Math.max(72, p75);

    const paras = [];
    let buf = [];
    let prevPlain = "";
    let prevRaw = "";

    const flush = () => {
      if (buf.length) {
        paras.push(`<p>${buf.join(" ")}</p>`);
        buf = [];
      }
    };

    lines.forEach((rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flush();
        prevPlain = "";
        prevRaw = "";
        return;
      }
      const lineHtml = safeRichHtml(trimmed).replace(/(?:<b>)?\(\s*(\d+)\s*\)(?:<\/b>)?\s*_{2,}/g, (_, n) => `<strong>(${n})</strong> __________`);
      const curPlain = trimmed.replace(/<[^>]+>/g, "").trim();
      const nextFirstWordLen = (curPlain.split(/\s+/)[0] || "").length;
      const isBulletOrBold = /^[-•*▪]|^<b>/i.test(trimmed);

      if (buf.length > 0) {
        const prevEndedSentence = /[.?!:]$/.test(prevPlain);
        const fitsSameLine = (prevPlain.length + 1 + nextFirstWordLen) <= (typicalWidth - 5);
        const prevWasBullet = /^[-•*▪]/.test(prevPlain);
        const prevWasShortHeading = /^<b>/i.test(prevRaw) && prevPlain.length < 60;
        if (isBulletOrBold || prevWasBullet || prevWasShortHeading || (prevEndedSentence && fitsSameLine)) {
          flush();
        }
      }
      buf.push(lineHtml);
      prevPlain = curPlain;
      prevRaw = trimmed;
    });
    flush();
    return paras.join("");
  }

  function renderExamPdfSheet(unit) {
    const container = $("questions-container");
    const passageMap = {};
    (unit.passages || []).forEach((p) => { passageMap[p.id] = p; });

    const numInt = parseInt(unit.num || unit.badge.replace(/\D+/g, "") || "1", 10);
    const submittedCls = state.submitted ? "is-submitted" : "";
    let html = `<div class="pdf-paper-sheet ${submittedCls}">
      <div class="pdf-exam-hdr">
        <div class="pdf-exam-hdr-top">
          <div class="pdf-hdr-left">
            <div class="pdf-hdr-org">SỞ GIÁO DỤC VÀ ĐÀO TẠO</div>
            <div class="pdf-hdr-sub">TỈNH QUẢNG NINH</div>
          </div>
          <div class="pdf-hdr-right">
            <div class="pdf-hdr-title">KỲ THI TUYỂN SINH VÀO LỚP 10 THPT</div>
            <div class="pdf-hdr-subj">Môn thi: <strong>TIẾNG ANH CHUNG</strong></div>
            <div class="pdf-hdr-meta">Thời gian làm bài: 60 <strong>phút</strong>, không kể thời gian giao đề</div>
          </div>
        </div>
        <div class="pdf-hdr-examno">ĐỀ THI MINH HỌA SỐ ${numInt}</div>
      </div>`;

    // Build contiguous sections preserving original order
    const blocks = [];
    unit.questions.forEach((q, idx) => {
      const groupKey = q.passageId ? ("P:" + q.passageId) : ("S:" + (q.type || q.sectionTitle || ""));
      const lastBlock = blocks[blocks.length - 1];
      if (!lastBlock || lastBlock.key !== groupKey) {
        blocks.push({ key: groupKey, type: q.type, passageId: q.passageId, sectionTitle: q.sectionTitle, items: [] });
      }
      blocks[blocks.length - 1].items.push({ q, idx });
    });

    let renderedCount = 0;
    const letters = ["A", "B", "C", "D"];

    blocks.forEach((blk) => {
      const visibleItems = (state.submitted && state.onlyWrong)
        ? blk.items.filter(({ q }) => !isQuestionCorrect(q, state.userAnswers[q.id] || ""))
        : blk.items;
      if (!visibleItems.length) return;

      const p = blk.passageId ? passageMap[blk.passageId] : null;
      if (p) {
        const inst = p.instruction || "Read the following passage and circle the letter A, B, C or D to indicate the correct answer to each of the questions.";
        html += `<div class="pdf-sec-inst">${safeRichHtml(inst)}</div>`;
        const boxedCls = p.title ? "is-boxed" : "";
        html += `<div class="pdf-passage-inline ${boxedCls}">
          ${p.title ? `<div class="pdf-passage-title">${escapeHtml(p.title)}</div>` : ""}
          ${formatPdfPassageHtml(p.text)}
        </div>`;
      } else {
        const ptsVal = (blk.items.length * 0.2).toFixed(1);
        const ptsLabel = `(${ptsVal} ${ptsVal === "1.0" ? "point" : "points"})`;
        const engInst = PDF_SEC_INSTRUCTIONS[blk.type] || blk.sectionTitle || "Circle the letter A, B, C or D to indicate the correct answer.";
        html += `<div class="pdf-sec-inst">${escapeHtml(engInst)} ${escapeHtml(ptsLabel)}</div>`;
      }

      visibleItems.forEach(({ q, idx }) => {
        renderedCount++;
        const userVal = state.userAnswers[q.id] || "";
        const correct = state.submitted ? isQuestionCorrect(q, userVal) : false;

        let stemHtml = "";
        let hasInlineErrorChoices = false;
        if (q.type === "error") {
          const errRes = formatPdfErrorStem(q, userVal);
          stemHtml = errRes.html;
          hasInlineErrorChoices = errRes.hasInlineChoices;
        } else if (q.stem) {
          stemHtml = safeRichHtml(q.stem).replace(/<u>(.*?)<\/u>/gi, '<span class="pdf-q-u">$1</span>');
        }

        html += `<div class="pdf-q-block" id="qcard-${q.id}" data-qidx="${idx}">`;

        if (q.type === "rewrite") {
          html += `<div class="pdf-q-line"><span class="pdf-q-num">Question ${idx + 1}:</span> ${stemHtml}</div>`;
          let rwStateCls = "";
          if (state.submitted) rwStateCls = correct ? "is-correct" : "is-wrong";
          html += `<div class="pdf-rw-row">
            <span class="pdf-rw-arrow">→</span>
            ${q.starter ? `<span class="pdf-rw-starter">${escapeHtml(q.starter)}</span>` : ""}
            <input type="text" class="pdf-rw-input ${rwStateCls}" data-rw-qid="${q.id}" value="${escapeHtml(userVal)}"
              placeholder="Điền tiếp câu viết lại tại đây..." ${state.submitted ? "disabled" : ""} />
          </div>`;
        } else if (hasInlineErrorChoices) {
          // Pure PDF error-ID: interactive underlined words with plain bold A/B/C/D underneath
          html += `<div class="pdf-q-line has-err"><span class="pdf-q-num">Question ${idx + 1}:</span> ${stemHtml}</div>`;
        } else {
          const layoutCls = getPdfOptionLayoutClass(q);
          let optsHtml = `<div class="pdf-opts-row ${layoutCls}">`;
          (q.options || []).forEach((opt, oi) => {
            const letter = letters[oi];
            const isSel = userVal === letter;
            let cls = isSel ? "selected" : "";
            if (state.submitted) {
              if (letter === q.ans) cls = (isSel ? "selected " : "") + "is-correct";
              else if (isSel && letter !== q.ans) cls = "selected is-wrong";
            }
            const cleanOptHtml = safeRichHtml(opt).replace(/<u>(.*?)<\/u>/gi, '<span class="pdf-q-u">$1</span>');
            optsHtml += `<button type="button" class="pdf-opt ${cls}" data-pick-qid="${q.id}" data-letter="${letter}" ${state.submitted ? "disabled" : ""}>
              <span class="pdf-opt-letter">${letter}.</span>
              <span>${cleanOptHtml}</span>
            </button>`;
          });
          optsHtml += `</div>`;

          if (!stemHtml) {
            html += `<div class="pdf-q-inline-row"><div class="pdf-q-line"><span class="pdf-q-num">Question ${idx + 1}:</span></div>${optsHtml}</div>`;
          } else {
            html += `<div class="pdf-q-line"><span class="pdf-q-num">Question ${idx + 1}:</span> ${stemHtml}</div>${optsHtml}`;
          }
        }

        // ONLY after finishing and submitting the whole exam, reveal right/wrong & detailed Vietnamese explanation
        if (state.submitted) {
          const hasUser = userVal && String(userVal).trim() !== "";
          const revCls = correct ? "is-right" : (hasUser ? "is-wrong" : "is-skip");
          const statusLbl = correct ? "✓ Đúng (+0.2đ)" : (hasUser ? "✕ Chưa đúng" : "— Chưa chọn");
          let userDisp = hasUser ? escapeHtml(userVal) : "<em>Chưa làm</em>";
          if (q.type !== "rewrite" && hasUser && q.options && q.options.length) {
            const ui = letters.indexOf(userVal);
            if (ui >= 0) userDisp = `${userVal}. ${escapeHtml(String(q.options[ui]).replace(/<\/?u>/g, ""))}`;
          }
          let ansDisp = escapeHtml(q.ans || "");
          if (q.type !== "rewrite" && q.options && q.options.length) {
            const ai = letters.indexOf(q.ans);
            if (ai >= 0) ansDisp = `${q.ans}. ${escapeHtml(String(q.options[ai]).replace(/<\/?u>/g, ""))}`;
          }
          html += `<div class="pdf-review-box ${revCls}">
            <div class="pdf-review-head">
              <span class="pdf-rev-status">${statusLbl}</span>
              <span class="pdf-rev-ans">Bạn chọn: ${userDisp} &nbsp;|&nbsp; Đáp án đúng: <strong>${ansDisp}</strong></span>
            </div>
            ${q.exp ? `<div class="pdf-rev-exp"><strong>💡 Giải thích:</strong> ${escapeHtml(q.exp)}</div>` : ""}
            ${q.note ? `<div class="pdf-rev-exp" style="opacity:.85">ℹ️ ${escapeHtml(q.note)}</div>` : ""}
          </div>`;
        }

        html += `</div>`;
      });
    });

    if (state.submitted && state.onlyWrong && renderedCount === 0) {
      html += `<div class="loading-card" style="margin-top:14px"><p>🎉 Tuyệt vời! Em đã làm đúng toàn bộ ${unit.questions.length} câu trong đề này!</p></div>`;
    } else {
      html += `<div class="pdf-paper-end">-------------------------- HẾT --------------------------</div>`;
    }
    html += `</div>`;
    container.innerHTML = html;
  }

  // ==================== TOPIC CARD STREAM (UNCHANGED FOR CHUYÊN ĐỀ) ====================
  function renderQuestionsStream() {
    const unit = state.activeUnit;
    if (!unit) return;
    if (unit.kind === "exam") {
      renderExamPdfSheet(unit);
      return;
    }

    const container = $("questions-container");
    const passageMap = {};
    (unit.passages || []).forEach((p) => { passageMap[p.id] = p; });

    let html = "";
    let lastSecTitle = "";
    let renderedPassages = {};

    unit.questions.forEach((q, idx) => {
      const showFeedback = state.submitted || !!state.checkedMap[q.id];
      const userVal = state.userAnswers[q.id] || "";
      const correct = showFeedback ? isQuestionCorrect(q, userVal) : false;
      if (state.submitted && state.onlyWrong && correct) return;

      if (q.sectionTitle && q.sectionTitle !== lastSecTitle) {
        lastSecTitle = q.sectionTitle;
        html += `<div class="q-section-divider">${escapeHtml(q.sectionTitle)}</div>`;
      }

      if (q.passageId && passageMap[q.passageId] && !renderedPassages[q.passageId]) {
        renderedPassages[q.passageId] = true;
        const p = passageMap[q.passageId];
        let pHtml = safeRichHtml(p.text).replace(/\(\s*(\d+)\s*\)\s*_{2,}/g, (_, n) => `<span class="passage-blank">(${n}) _____</span>`);
        html += `<div class="passage-card">
          <div class="passage-hdr">
            <span class="passage-badge">📖 BÀI ĐỌC / ĐOẠN VĂN</span>
            <small style="color:var(--text-muted)">${escapeHtml(p.instruction || "")}</small>
          </div>
          ${p.title ? `<h3 class="passage-title">${escapeHtml(p.title)}</h3>` : ""}
          <div class="passage-text">${pHtml}</div>
        </div>`;
      }

      const cardStateCls = showFeedback ? (correct ? "state-correct" : "state-wrong") : "";
      html += `<article class="q-card ${cardStateCls}" id="qcard-${q.id}" data-qidx="${idx}">
        <div class="q-card-top">
          <span class="q-num-tag">${escapeHtml(q.label || ("Câu " + (idx + 1)))}</span>
          <span class="q-type-tag">${escapeHtml(q.sectionTitle || q.type)}</span>
        </div>`;

      if (q.type === "error") {
        html += `<div class="q-stem">${formatErrorStemWithBadges(q)}</div>`;
      } else if (q.stem) {
        html += `<div class="q-stem">${safeRichHtml(q.stem)}</div>`;
      }

      if (q.type === "rewrite") {
        html += `<div class="rewrite-box">
          <div class="rewrite-prompt-row">
            <span class="rewrite-arrow">→</span>
            ${q.starter ? `<span class="rewrite-starter">${escapeHtml(q.starter)}</span>` : ""}
            <input type="text" class="rewrite-input" data-rw-qid="${q.id}" value="${escapeHtml(userVal)}"
              placeholder="${q.starter ? "Nhập phần còn lại của câu..." : "Nhập câu viết lại hoàn chỉnh..."}"
              ${state.submitted ? "disabled" : ""} />
          </div>
          ${(!state.submitted && state.instantMode) ? `<div class="rewrite-actions-row">
            <button type="button" class="btn-pastel-soft" data-check-rw="${q.id}">Kiểm tra câu này</button>
          </div>` : ""}
        </div>`;
      } else {
        const letters = ["A", "B", "C", "D"];
        html += `<div class="options-grid">`;
        (q.options || []).forEach((opt, oi) => {
          const letter = letters[oi];
          const isSel = userVal === letter;
          let cls = isSel ? "selected" : "";
          if (showFeedback) {
            if (letter === q.ans) cls = "is-correct";
            else if (isSel && letter !== q.ans) cls = "is-wrong";
          }
          html += `<button type="button" class="opt-btn ${cls}" data-pick-qid="${q.id}" data-letter="${letter}" ${state.submitted ? "disabled" : ""}>
            <span class="opt-letter">${letter}</span>
            <span class="opt-text">${safeRichHtml(opt)}</span>
          </button>`;
        });
        html += `</div>`;
      }

      if (showFeedback) {
        const statusIcon = correct ? "✅ Chính xác!" : `❌ Chưa đúng — Đáp án đúng: <strong>${escapeHtml(q.ans)}</strong>`;
        html += `<div class="q-feedback ${correct ? "ok" : "bad"}">
          <div>${statusIcon}</div>
          ${q.exp ? `<div style="margin-top:4px"><strong>💡 Giải thích:</strong> ${escapeHtml(q.exp)}</div>` : ""}
          ${q.note ? `<div style="margin-top:3px;font-size:12px;opacity:0.85">ℹ️ ${escapeHtml(q.note)}</div>` : ""}
        </div>`;
      }

      html += `</article>`;
    });

    if (state.submitted && state.onlyWrong && !html) {
      html = `<div class="loading-card"><p>🎉 Tuyệt vời! Bạn đã làm đúng tất cả các câu trong bài này!</p></div>`;
    }
    container.innerHTML = html;
  }

  function renderPalette() {
    const unit = state.activeUnit;
    if (!unit) return;
    const grid = $("palette-grid");
    const isExamPaper = unit.kind === "exam";
    let ansCount = 0;

    grid.innerHTML = unit.questions.map((q, i) => {
      const val = state.userAnswers[q.id];
      const hasVal = val !== undefined && String(val).trim() !== "";
      if (hasVal) ansCount++;

      let cls = hasVal ? "answered" : "";
      if (state.submitted || (!isExamPaper && state.checkedMap[q.id])) {
        cls = isQuestionCorrect(q, val) ? "correct" : "wrong";
      }
      return `<button type="button" class="pal-btn ${cls}" data-jump-q="${q.id}">${i + 1}</button>`;
    }).join("");

    $("palette-answered-count").textContent = `${ansCount}/${unit.questions.length}`;
    updateAnsweredPill();
  }

  // ==================== INCOMPLETE CHECK & SUBMIT / GIANT SCORE ====================
  function requestSubmitExam() {
    const unit = state.activeUnit;
    if (!unit || state.submitted) return;

    if (unit.kind === "exam") {
      const missing = [];
      unit.questions.forEach((q, idx) => {
        const val = state.userAnswers[q.id];
        if (val === undefined || String(val).trim() === "") {
          missing.push({ q, no: idx + 1 });
        }
      });

      if (missing.length > 0) {
        const total = unit.questions.length;
        const done = total - missing.length;
        state.pendingFirstMissingId = missing[0].q.id;
        $("submit-check-desc").textContent = `Em đã chọn đáp án ${done}/${total} câu, vẫn còn ${missing.length} câu chưa làm. Nên làm đủ hết ${total} câu trước khi nộp bài nhé!`;
        $("submit-missing-chips").innerHTML = missing.map((m) =>
          `<button type="button" class="missing-chip" data-jump-missing="${m.q.id}">Câu ${m.no}</button>`
        ).join("");
        $("submit-check-modal").classList.remove("hidden");
        return;
      }
    }

    submitActiveExam();
  }

  function submitActiveExam() {
    const unit = state.activeUnit;
    if (!unit || state.submitted) return;
    stopTimer();
    state.submitted = true;

    let correct = 0;
    const wrongIds = [];
    unit.questions.forEach((q) => {
      if (isQuestionCorrect(q, state.userAnswers[q.id])) correct++;
      else wrongIds.push(q.id);
    });
    const total = unit.questions.length;
    const score10 = total ? Math.round((correct / total) * 100) / 10 : 0;

    const record = {
      score10,
      correct,
      total,
      wrongIds,
      elapsedSec: state.elapsedSec,
      updatedAt: Date.now(),
      answers: Object.assign({}, state.userAnswers)
    };
    state.progress[unit.id] = record;
    state.recent = [
      { id: unit.id, kind: unit.kind, title: unit.title, score10, correct, total, ts: Date.now() },
      ...state.recent.filter((r) => r.id !== unit.id)
    ].slice(0, 12);
    saveStorage();

    if (window.QNCloudAPI && window.QNCloudAPI.getSession()) {
      window.QNCloudAPI.submitAttempt({
        unitId: unit.id,
        unitTitle: unit.title,
        unitKind: unit.kind,
        assignmentId: unit.assignmentId || null,
        score10,
        correct,
        total,
        wrongIds,
        answers: record.answers,
        elapsedSec: state.elapsedSec
      }).then(() => {
        if (window.QNTeacherPortal) window.QNTeacherPortal.showToast("Đã lưu điểm bài làm lên hệ thống!");
      }).catch((err) => {
        if (window.QNTeacherPortal) window.QNTeacherPortal.showToast("Lưu tạm trên máy (lỗi đồng bộ: " + err.message + ")", true);
      });
    }

    showResultBanner(record, true);
    renderQuestionsStream();
    renderPalette();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function spawnConfettiInto(layer) {
    if (!layer) return;
    layer.innerHTML = "";
    const palette = ["#ff7aa0", "#82dfc0", "#ffd166", "#9db4ff", "#ffb5c8", "#a8e6cf"];
    for (let i = 0; i < 30; i++) {
      const p = document.createElement("span");
      p.className = "confetti-piece";
      p.style.left = Math.round(Math.random() * 96 + 2) + "%";
      p.style.background = palette[i % palette.length];
      p.style.setProperty("--dur", (1.6 + Math.random() * 1.1).toFixed(2) + "s");
      p.style.setProperty("--delay", (Math.random() * 0.45).toFixed(2) + "s");
      p.style.setProperty("--rot", Math.round(220 + Math.random() * 340) + "deg");
      layer.appendChild(p);
    }
    setTimeout(() => { if (layer) layer.innerHTML = ""; }, 2900);
  }

  function getScoreTier(score10) {
    if (score10 >= 9.0) {
      return {
        pill: "🏆 XUẤT SẮC ĐỈNH CAO",
        title: "Quá đỉnh luôn em ơi!",
        msg: "Xuất sắc tuyệt đối! Với phong độ này em tự tin ẵm trọn điểm 9–10 kì thi vào 10 Quảng Ninh rồi!"
      };
    }
    if (score10 >= 8.0) {
      return {
        pill: "🌟 GIỎI LẮM LUÔN",
        title: "Chúc mừng kết quả rất cao!",
        msg: "Tuyệt vời! Em nắm kiến thức rất chắc — chỉ cần rà kỹ thêm vài câu bẫy bên dưới là chạm mốc 9+ nhé!"
      };
    }
    if (score10 >= 6.5) {
      return {
        pill: "💪 KHÁ TỐT RỒI",
        title: "Nền tảng rất vững vàng!",
        msg: "Làm tốt lắm! Em hãy xem kỹ phần đáp án chi tiết bên dưới để sửa lỗi nhỏ và bứt phá lên 8+ nhé!"
      };
    }
    if (score10 >= 5.0) {
      return {
        pill: "🌱 ĐẠT MỨC AN TOÀN",
        title: "Cố gắng thêm chút nữa nào!",
        msg: "Em đã vượt mốc trung bình! Cùng Cô Thương xem lại các câu sai bên dưới và ôn thêm trong mục Kiến thức nhé!"
      };
    }
    return {
      pill: "🐾 ĐỪNG NẢN CHÍ NHÉ",
      title: "Mỗi lỗi sai là một bài học quý!",
      msg: "Không sao đâu em! Chậm lại một nhịp đọc kỹ đáp án & giải thích chi tiết bên dưới — làm đề sau điểm sẽ tăng vọt ngay!"
    };
  }

  function showResultBanner(rec, openMegaPopup) {
    const banner = $("result-banner");
    const isExamPaper = state.activeUnit && state.activeUnit.kind === "exam";
    banner.classList.remove("hidden");
    banner.classList.toggle("is-mega", !!isExamPaper);

    $("btn-submit-exam").classList.add("hidden");
    $("btn-submit-side").classList.add("hidden");
    const scoreTxt = Number(rec.score10).toFixed(1);
    $("res-score-10").textContent = scoreTxt;

    const pct = rec.total ? Math.round((rec.correct / rec.total) * 100) : 0;
    const statsTxt = `Đúng ${rec.correct}/${rec.total} câu (${pct}%) • Thời gian làm bài: ${formatDuration(rec.elapsedSec || 0)}`;
    $("res-stats").textContent = statsTxt;
    $("res-wrong-cnt").textContent = String((rec.wrongIds || []).length);

    const tier = getScoreTier(rec.score10);
    const tierEl = $("res-tier-pill");
    if (tierEl) tierEl.textContent = tier.pill;
    $("res-verdict").textContent = tier.msg;

    if (isExamPaper) {
      spawnConfettiInto($("confetti-layer"));
      if (openMegaPopup && $("score-popup-modal")) {
        $("score-pop-num").textContent = scoreTxt;
        $("score-pop-tier").textContent = tier.pill;
        $("score-pop-title").textContent = tier.title;
        $("score-pop-msg").textContent = tier.msg;
        $("score-pop-meta").textContent = statsTxt;
        $("score-popup-modal").classList.remove("hidden");
        spawnConfettiInto($("score-pop-confetti"));
      }
    }
  }

  function findNextUnitId() {
    if (!state.activeUnit) return null;
    const flatIds = [
      ...EXAMS.map((e) => e.id),
      ...TOPICS.flatMap((t) => t.sets.map((s) => s.id))
    ];
    const idx = flatIds.indexOf(state.activeUnit.id);
    return (idx >= 0 && idx + 1 < flatIds.length) ? flatIds[idx + 1] : flatIds[0];
  }

  // ==================== RANDOM & MOCK BUILDERS ====================
  function openCustomQuiz(title, badge, questions, isTimed) {
    openUnit({
      id: "custom-" + Date.now(),
      kind: "mock",
      badge,
      title,
      questions,
      passages: [],
      isTimed,
      defaultSec: isTimed ? 1800 : 0
    });
  }

  function launchRandomExam() {
    const unattempted = EXAMS.filter((e) => !state.progress[e.id]);
    const pool = unattempted.length ? unattempted : EXAMS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) openUnit(findUnitById(pick.id));
  }

  function launchSprint25() {
    const typesOrder = ["pron", "stress", "closest", "opposite", "error", "grammar", "rewrite"];
    const chosen = [];
    const byT = {};
    ALL_ITEMS_INDEX.forEach((it) => {
      const q = it.q;
      if (!byT[q.type]) byT[q.type] = [];
      if (!q.passageId) byT[q.type].push(q);
    });
    const quotas = { pron: 3, stress: 2, closest: 2, opposite: 2, error: 4, grammar: 9, rewrite: 3 };
    typesOrder.forEach((t) => {
      const arr = (byT[t] || []).slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      chosen.push(...arr.slice(0, quotas[t]));
    });
    const relabeled = chosen.map((q, i) => Object.assign({}, q, { label: `Câu ${i + 1}` }));
    openCustomQuiz("Đề Tổng Hợp Thực Chiến 25 Câu Trộn Kỹ Năng", "THỰC CHIẾN", relabeled, true);
  }

  function launchWrongReview() {
    const wrongIds = new Set(collectAllWrongIds());
    if (!wrongIds.size) {
      showPupBubble("Bạn chưa có câu làm sai nào! Cứ luyện đề đi nha 🐾");
      return;
    }
    const qs = [];
    const seen = new Set();
    ALL_ITEMS_INDEX.forEach((it) => {
      if (wrongIds.has(it.q.id) && !seen.has(it.q.id)) {
        seen.add(it.q.id);
        qs.push(Object.assign({}, it.q, { label: `Ôn câu ${qs.length + 1}` }));
      }
    });
    openCustomQuiz(`Ôn Tập ${qs.length} Câu Đã Làm Sai`, "ÔN CÂU SAI", qs.slice(0, 50), false);
  }

  // ==================== QUESTION LOOKUP MODAL ====================
  function renderLookup() {
    const qStr = $("lookup-input").value.trim().toLowerCase();
    const tFilter = $("lookup-type").value;
    const box = $("lookup-results");
    if (qStr.length < 2) {
      box.innerHTML = `<p class="lookup-hint">Gõ ít nhất 2 ký tự để tìm kiếm trong ngân hàng ${ALL_ITEMS_INDEX.length.toLocaleString("vi-VN")} câu hỏi &amp; bài kiến thức...</p>`;
      return;
    }

    const hits = [];
    for (let i = 0; i < ALL_ITEMS_INDEX.length && hits.length < 40; i++) {
      const it = ALL_ITEMS_INDEX[i];
      if (tFilter !== "all" && it.q.type !== tFilter) continue;
      const hay = (it.q.stem + " " + (it.q.options || []).join(" ") + " " + (it.q.ans || "") + " " + (it.q.exp || "")).toLowerCase();
      if (hay.includes(qStr)) hits.push(it);
    }

    const kbHits = tFilter === "all"
      ? KNOWLEDGE.filter((kb) => {
          const hay = (kb.title + " " + (kb.summary || "") + " " + (kb.sections || []).map((s) => s.heading + " " + (s.points || []).join(" ")).join(" ")).toLowerCase();
          return hay.includes(qStr);
        }).slice(0, 3)
      : [];

    if (!hits.length && !kbHits.length) {
      box.innerHTML = `<p class="lookup-hint">Không tìm thấy nội dung nào khớp với "${escapeHtml(qStr)}".</p>`;
      return;
    }

    const letters = ["A", "B", "C", "D"];
    const kbHtml = kbHits.map((kb) => `
      <div class="lookup-card">
        <div class="lookup-card-top">
          <span>📖 Kiến thức Cô Thương • ${escapeHtml(kb.tag || "")}</span>
          <button type="button" class="mini-link-btn" data-open-kb="${kb.id}">Mở kiến thức →</button>
        </div>
        <div><strong>${escapeHtml(kb.title)}</strong></div>
        <div class="lookup-ans">${escapeHtml(kb.summary || "")}</div>
      </div>
    `).join("");

    const qHtml = hits.map((h) => {
      const q = h.q;
      let ansLine = q.ans || "";
      if (q.type !== "rewrite" && q.options && q.options.length === 4) {
        const ai = letters.indexOf(q.ans);
        if (ai >= 0) ansLine = `${q.ans}. ${q.options[ai].replace(/<\/?u>/g, "")}`;
      }
      return `<div class="lookup-card">
        <div class="lookup-card-top">
          <span>${escapeHtml(h.source)} • ${escapeHtml(q.sectionTitle || q.type)}</span>
          <button type="button" class="mini-link-btn" data-open-id="${h.unitId}">Mở bài này →</button>
        </div>
        <div>${safeRichHtml(q.stem || (q.options || []).join(" / "))}</div>
        <div class="lookup-ans">✓ Đáp án: ${escapeHtml(ansLine)} ${q.exp ? "— " + escapeHtml(q.exp) : ""}</div>
      </div>`;
    }).join("");

    box.innerHTML = kbHtml + qHtml;
  }

  // ==================== PASTEL RUNNING DOGS & FLOATING SPARKLES (HOME ONLY) ====================
  let pupX = -90;
  let pupDir = 1;
  let pupBubbleTimer = null;

  function isOnHomeInterface() {
    return !document.body.classList.contains("in-exam") &&
           !document.body.classList.contains("in-knowledge") &&
           !document.body.classList.contains("in-teacher");
  }

  function showPupBubble(text) {
    if (!isOnHomeInterface()) return;
    const b = $("pup-bubble");
    const r = $("pup-runner");
    if (!b || !r) return;
    b.textContent = text;
    b.classList.remove("hidden");
    r.classList.remove("hopping");
    void r.offsetWidth;
    r.classList.add("hopping");
    clearTimeout(pupBubbleTimer);
    pupBubbleTimer = setTimeout(() => b.classList.add("hidden"), 3400);
  }

  function spawnPawPrint(x) {
    if (!state.animEnabled || document.body.classList.contains("anim-paused") || !isOnHomeInterface()) return;
    const paw = document.createElement("span");
    paw.className = "pup-paw-trail";
    paw.textContent = "🐾";
    paw.style.left = Math.round(x) + "px";
    document.body.appendChild(paw);
    setTimeout(() => paw.remove(), 1450);
  }

  function initAmbientEffects() {
    const ambient = $("pastel-ambient");
    const glyphs = ["🌸", "✦", "❀", "✨", "✿", "·"];
    const colors = ["#f8a5c2", "#a8e6cf", "#c7ceea", "#ffd3b6", "#ffaaa5"];
    for (let i = 0; i < 18; i++) {
      const el = document.createElement("span");
      el.className = "ambient-flake";
      el.textContent = glyphs[i % glyphs.length];
      el.style.left = (Math.random() * 98) + "vw";
      el.style.fontSize = (10 + Math.random() * 10) + "px";
      el.style.color = colors[i % colors.length];
      el.style.animationDuration = (11 + Math.random() * 13) + "s";
      el.style.animationDelay = (-Math.random() * 20) + "s";
      ambient.appendChild(el);
    }

    const runner = $("pup-runner");
    const buddy = $("pup-buddy");
    let lastTs = performance.now();
    let stepAcc = 0;

    function tick(now) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (state.animEnabled && isOnHomeInterface()) {
        const w = window.innerWidth || 1200;
        const speed = 78;
        pupX += pupDir * speed * dt;
        if (pupX > w + 30) {
          pupDir = -1;
          runner.classList.add("flipped");
          if (buddy) buddy.classList.add("flipped");
        } else if (pupX < -95) {
          pupDir = 1;
          runner.classList.remove("flipped");
          if (buddy) buddy.classList.remove("flipped");
        }
        runner.style.left = pupX + "px";
        if (buddy && state.duoPups) {
          buddy.style.left = (pupX - pupDir * 88) + "px";
        }
        stepAcc += speed * dt;
        if (stepAcc > 95) {
          stepAcc = 0;
          if (pupX > 10 && pupX < w - 30) spawnPawPrint(pupX + 25);
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    runner.addEventListener("click", () => {
      const line = PUP_LINES[Math.floor(Math.random() * PUP_LINES.length)];
      showPupBubble(line);
    });
  }

  // ==================== IN-PLACE QUESTION JUMP HELPER ====================
  function jumpAndFocusQuestion(qid) {
    const card = document.getElementById("qcard-" + qid);
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("is-focused");
    setTimeout(() => card.classList.remove("is-focused"), 1600);
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Filter pills
    document.querySelector(".filter-tabs").addEventListener("click", (e) => {
      const btn = e.target.closest(".ftab");
      if (!btn) return;
      document.querySelectorAll(".ftab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.filter = btn.dataset.filter;
      if (state.filter === "topics") {
        setActiveNav("topics");
        buildModulesList().forEach((m) => { if (m.kind === "topic") state.collapsed[m.id] = false; });
      } else if (state.filter === "all") {
        setActiveNav("courses");
      }
      renderHome();
    });

    $("btn-expand-all").addEventListener("click", () => {
      buildModulesList().forEach((m) => { state.collapsed[m.id] = false; });
      renderHome();
    });
    $("btn-collapse-all").addEventListener("click", () => {
      buildModulesList().forEach((m) => { state.collapsed[m.id] = true; });
      renderHome();
    });

    // Global search
    $("global-search").addEventListener("input", (e) => {
      state.search = e.target.value;
      $("search-clear").classList.toggle("hidden", !state.search);
      if ($("view-home").classList.contains("hidden")) {
        stopTimer();
        setActiveWorkspace("home");
      }
      renderHome();
    });
    $("search-clear").addEventListener("click", () => {
      $("global-search").value = "";
      state.search = "";
      $("search-clear").classList.add("hidden");
      renderHome();
    });

    // Click inside modules (accordion toggle, open unit, or open knowledge)
    $("course-modules").addEventListener("click", (e) => {
      const openKb = e.target.closest("[data-open-kb]");
      if (openKb) {
        openKnowledge(openKb.dataset.openKb);
        return;
      }
      const openEl = e.target.closest("[data-open-id]");
      if (openEl) {
        openUnit(findUnitById(openEl.dataset.openId));
        return;
      }
      const hdr = e.target.closest("[data-toggle-mod]");
      if (hdr) {
        const modId = hdr.dataset.toggleMod;
        const card = hdr.closest(".module-card");
        const cur = card.classList.contains("collapsed");
        state.collapsed[modId] = !cur;
        card.classList.toggle("collapsed");
      }
    });

    // Recent list click
    $("recent-list").addEventListener("click", (e) => {
      const item = e.target.closest("[data-open-id]");
      if (item) openUnit(findUnitById(item.dataset.openId), true);
    });
    $("btn-clear-history").addEventListener("click", () => {
      state.progress = {};
      state.recent = [];
      saveStorage();
      renderHome();
    });

    // Topbar navigation
    $("btn-logo-home").addEventListener("click", (e) => {
      e.preventDefault();
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav("courses");
      renderHome();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("nav-courses").addEventListener("click", () => {
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav("courses");
      state.filter = "all";
      document.querySelectorAll(".ftab").forEach((b) => b.classList.toggle("active", b.dataset.filter === "all"));
      renderHome();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("nav-topics").addEventListener("click", () => {
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav("topics");
      state.search = "";
      $("global-search").value = "";
      $("search-clear").classList.add("hidden");
      state.filter = "topics";
      document.querySelectorAll(".ftab").forEach((b) => b.classList.toggle("active", b.dataset.filter === "topics"));
      buildModulesList().forEach((m) => { if (m.kind === "topic") state.collapsed[m.id] = false; });
      renderHome();
      const modsEl = $("course-modules");
      if (modsEl) modsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("nav-homework")?.addEventListener("click", () => {
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav("homework");
      state.filter = "homework";
      document.querySelectorAll(".ftab").forEach((b) => b.classList.toggle("active", b.dataset.filter === "homework"));
      renderHome();
      const modsEl = $("course-modules");
      if (modsEl) modsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("nav-knowledge").addEventListener("click", () => {
      openKnowledge(state.activeKb || KNOWLEDGE[0]);
    });
    $("nav-mock").addEventListener("click", () => $("mock-modal").classList.remove("hidden"));
    $("btn-close-mock").addEventListener("click", () => $("mock-modal").classList.add("hidden"));
    $("mock-random-exam").addEventListener("click", () => { $("mock-modal").classList.add("hidden"); launchRandomExam(); });
    $("mock-custom-sprint").addEventListener("click", () => { $("mock-modal").classList.add("hidden"); launchSprint25(); });
    $("mock-review-wrong").addEventListener("click", () => { $("mock-modal").classList.add("hidden"); launchWrongReview(); });
    $("btn-random-exam").addEventListener("click", launchRandomExam);

    $("nav-lookup").addEventListener("click", () => {
      $("lookup-modal").classList.remove("hidden");
      setTimeout(() => $("lookup-input").focus(), 60);
    });
    $("btn-close-lookup").addEventListener("click", () => $("lookup-modal").classList.add("hidden"));
    $("lookup-input").addEventListener("input", renderLookup);
    $("lookup-type").addEventListener("change", renderLookup);
    $("lookup-results").addEventListener("click", (e) => {
      const kbBtn = e.target.closest("[data-open-kb]");
      if (kbBtn) {
        $("lookup-modal").classList.add("hidden");
        openKnowledge(kbBtn.dataset.openKb);
        return;
      }
      const btn = e.target.closest("[data-open-id]");
      if (btn) {
        $("lookup-modal").classList.add("hidden");
        openUnit(findUnitById(btn.dataset.openId));
      }
    });

    // Knowledge Workspace events
    $("btn-kb-back").addEventListener("click", () => {
      if (history.state && history.state.view === "knowledge") {
        history.back();
        return;
      }
      setActiveWorkspace("home");
      setActiveNav(state.filter === "topics" ? "topics" : "courses");
      renderHome();
    });
    $("btn-kb-mark-done").addEventListener("click", () => {
      if (!state.activeKb) return;
      const id = state.activeKb.id;
      const nextVal = !state.kbDone[id];
      if (nextVal) state.kbDone[id] = true;
      else delete state.kbDone[id];
      saveStorage();
      if (window.QNCloudAPI && window.QNCloudAPI.getSession()) {
        window.QNCloudAPI.markKnowledgeRead(id, nextVal).catch(() => {});
      }
      openKnowledge(state.activeKb);
    });
    $("kb-content").addEventListener("click", (e) => {
      const tab = e.target.closest("[data-switch-kb]");
      if (tab) openKnowledge(tab.dataset.switchKb);
    });

    // Sidebar clickable overview rows & topbar progress pill
    document.addEventListener("click", (e) => {
      const qn = e.target.closest("[data-quick-nav]");
      if (qn) {
        if (qn.dataset.quickNav === "knowledge") openKnowledge(state.activeKb || KNOWLEDGE[0]);
        else if (qn.dataset.quickNav === "lookup") {
          $("lookup-modal").classList.remove("hidden");
          setTimeout(() => $("lookup-input").focus(), 60);
        }
        return;
      }
    });
    $("header-progress-pill").addEventListener("click", () => {
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav("courses");
      state.filter = "done";
      document.querySelectorAll(".ftab").forEach((b) => b.classList.toggle("active", b.dataset.filter === "done"));
      renderHome();
      const modsEl = $("course-modules");
      if (modsEl) modsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // 10 Pastel Themes Picker & Animation toggles
    $("btn-story-mood").addEventListener("click", (e) => {
      e.stopPropagation();
      const pop = $("theme-picker-pop");
      const open = pop.classList.contains("hidden");
      pop.classList.toggle("hidden", !open);
      $("btn-story-mood").setAttribute("aria-expanded", String(open));
    });
    $("theme-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-theme]");
      if (!btn) return;
      applyTheme(btn.dataset.pickTheme, true);
      $("theme-picker-pop").classList.add("hidden");
      $("btn-story-mood").setAttribute("aria-expanded", "false");
    });
    document.addEventListener("click", (e) => {
      const wrap = $("theme-picker-wrap");
      const pop = $("theme-picker-pop");
      if (wrap && pop && !pop.classList.contains("hidden") && !wrap.contains(e.target)) {
        pop.classList.add("hidden");
        $("btn-story-mood").setAttribute("aria-expanded", "false");
      }
    });
    $("btn-toggle-anim").addEventListener("click", () => {
      state.animEnabled = !state.animEnabled;
      document.body.classList.toggle("anim-paused", !state.animEnabled);
      $("btn-toggle-anim").setAttribute("aria-pressed", String(state.animEnabled));
    });
    $("btn-add-pup").addEventListener("click", () => {
      state.duoPups = !state.duoPups;
      $("pup-buddy").classList.toggle("hidden", !state.duoPups);
      if (state.duoPups) showPupBubble("Yay! Có thêm bạn Cún Bông chạy cùng rồi! 🐶🐾");
      else showPupBubble("Hẹn gặp bạn Cún Bông lúc khác nhé! ✨");
    });
    $("side-charm").addEventListener("click", () => showPupBubble("Mục tiêu 10 điểm Tiếng Anh vào lớp 10 cùng Cô Thương! 🌟"));

    // Exam workspace events
    $("btn-back-home").addEventListener("click", () => {
      if (history.state && history.state.view === "exam") {
        history.back();
        return;
      }
      stopTimer();
      setActiveWorkspace("home");
      setActiveNav(state.filter === "topics" ? "topics" : "courses");
      renderHome();
    });
    $("toggle-instant-mode").addEventListener("change", (e) => {
      if (state.activeUnit && state.activeUnit.kind === "exam") return;
      state.instantMode = e.target.checked;
      renderQuestionsStream();
    });
    $("btn-submit-exam").addEventListener("click", requestSubmitExam);
    $("btn-submit-side").addEventListener("click", requestSubmitExam);
    $("btn-retry-exam").addEventListener("click", () => {
      if (state.activeUnit) openUnit(state.activeUnit, false);
    });
    $("btn-next-item").addEventListener("click", () => {
      const nid = findNextUnitId();
      if (nid) openUnit(findUnitById(nid));
    });
    $("btn-filter-wrong").addEventListener("click", () => {
      state.onlyWrong = !state.onlyWrong;
      $("btn-filter-wrong").classList.toggle("active", state.onlyWrong);
      renderQuestionsStream();
    });

    // Incomplete Submit Reminder Modal actions
    $("btn-close-submit-check").addEventListener("click", () => $("submit-check-modal").classList.add("hidden"));
    $("submit-missing-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-jump-missing]");
      if (!chip) return;
      $("submit-check-modal").classList.add("hidden");
      jumpAndFocusQuestion(chip.dataset.jumpMissing);
    });
    $("btn-jump-first-unanswered").addEventListener("click", () => {
      $("submit-check-modal").classList.add("hidden");
      if (state.pendingFirstMissingId) jumpAndFocusQuestion(state.pendingFirstMissingId);
    });
    $("btn-force-submit").addEventListener("click", () => {
      $("submit-check-modal").classList.add("hidden");
      submitActiveExam();
    });

    // Giant Score Popup actions
    $("btn-close-score-pop").addEventListener("click", () => $("score-popup-modal").classList.add("hidden"));
    $("btn-score-pop-review").addEventListener("click", () => {
      $("score-popup-modal").classList.add("hidden");
      const qCol = $("questions-container");
      if (qCol) qCol.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Questions interactions
    $("questions-container").addEventListener("click", (e) => {
      const optBtn = e.target.closest("[data-pick-qid]");
      if (optBtn && !state.submitted) {
        const qid = optBtn.dataset.pickQid;
        const letter = optBtn.dataset.letter;
        const isExamPaper = state.activeUnit && state.activeUnit.kind === "exam";

        state.userAnswers[qid] = letter;

        if (isExamPaper) {
          // CRITICAL: update in-place inside PDF sheet so hover springs & click bursts never reset!
          const card = document.getElementById("qcard-" + qid);
          if (card) {
            card.querySelectorAll("[data-pick-qid]").forEach((el) => {
              const matched = el.dataset.letter === letter;
              el.classList.toggle("selected", matched);
              el.classList.remove("just-picked");
              if (matched) {
                void el.offsetWidth;
                el.classList.add("just-picked");
              }
            });
          }
          spawnChoiceBurst(optBtn);
          renderPalette();
          return;
        }

        // Unchanged card mode for Chuyên đề / Mock sprints
        if (state.instantMode) state.checkedMap[qid] = true;
        renderQuestionsStream();
        renderPalette();
        return;
      }

      const chkRw = e.target.closest("[data-check-rw]");
      if (chkRw && !state.submitted) {
        const qid = chkRw.dataset.checkRw;
        state.checkedMap[qid] = true;
        renderQuestionsStream();
        renderPalette();
      }
    });

    // Keyboard activation for inline Error-ID spans in PDF sheet
    $("questions-container").addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".pdf-err-inline") && !state.submitted) {
        e.preventDefault();
        e.target.click();
        return;
      }
      if (e.key === "Enter" && e.target.matches("[data-rw-qid]") && state.instantMode && !state.submitted) {
        if (state.activeUnit && state.activeUnit.kind === "exam") return;
        state.checkedMap[e.target.dataset.rwQid] = true;
        renderQuestionsStream();
        renderPalette();
      }
    });

    $("questions-container").addEventListener("input", (e) => {
      const inp = e.target.closest("[data-rw-qid]");
      if (inp) {
        state.userAnswers[inp.dataset.rwQid] = inp.value;
        renderPalette();
      }
    });

    // Palette scroll jump
    $("palette-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-q]");
      if (btn) jumpAndFocusQuestion(btn.dataset.jumpQ);
    });

    // Modal backdrop & Escape key close
    ["lookup-modal", "mock-modal", "submit-check-modal", "score-popup-modal"].forEach((mid) => {
      $(mid).addEventListener("click", (e) => {
        if (e.target === $(mid)) $(mid).classList.add("hidden");
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $("lookup-modal").classList.add("hidden");
        $("mock-modal").classList.add("hidden");
        $("submit-check-modal").classList.add("hidden");
        $("score-popup-modal").classList.add("hidden");
        if ($("theme-picker-pop")) $("theme-picker-pop").classList.add("hidden");
      }
    });
  }

  async function refreshFromCloud() {
    const staticKb = Array.isArray(window.QN_KNOWLEDGE) ? window.QN_KNOWLEDGE : [];
    KNOWLEDGE = staticKb.slice();
    ASSIGNMENTS = [];
    if (!window.QNCloudAPI) {
      renderHome();
      return;
    }
    try {
      const data = await window.QNCloudAPI.fetchWorkspaceData();
      if (data && Array.isArray(data.assignments)) {
        ASSIGNMENTS = data.assignments;
      }
      if (data && Array.isArray(data.knowledgePosts)) {
        const cloudKbs = data.knowledgePosts.map((p, i) => ({
          id: p.id,
          num: p.num || (staticKb.length + i + 1),
          date: p.date_label || "",
          tag: p.tag || "Kiến thức Cô Thương",
          title: p.title,
          summary: p.summary || "",
          sections: Array.isArray(p.sections) ? p.sections : []
        }));
        KNOWLEDGE = [...staticKb, ...cloudKbs];
      }
      const activeSess = window.QNCloudAPI.getSession();
      if (activeSess) {
        state.progress = {};
        state.kbDone = {};
        state.recent = [];
      } else {
        loadStorage();
      }
      if (data && Array.isArray(data.mySubmissions) && activeSess) {
        data.mySubmissions.forEach((s) => {
          state.progress[s.unit_id] = {
            score10: Number(s.score_10 || 0),
            correct: Number(s.correct_count || 0),
            total: Number(s.total_count || 0),
            wrongIds: Array.isArray(s.wrong_ids) ? s.wrong_ids : [],
            elapsedSec: Number(s.elapsed_sec || 0),
            updatedAt: new Date(s.submitted_at || Date.now()).getTime(),
            answers: s.answers || {}
          };
        });
        state.recent = data.mySubmissions.slice(0, 12).map((s) => ({
          id: s.unit_id,
          kind: s.unit_kind || "exam",
          title: s.unit_title,
          score10: Number(s.score_10 || 0),
          correct: Number(s.correct_count || 0),
          total: Number(s.total_count || 0),
          ts: new Date(s.submitted_at || Date.now()).getTime()
        }));
      }
      if (data && data.kbReads && window.QNCloudAPI.getSession()) {
        Object.keys(data.kbReads).forEach((k) => {
          if (data.kbReads[k]) state.kbDone[k] = true;
        });
      }
    } catch (_) {}

    rebuildIndex();
    if (!$("view-home").classList.contains("hidden")) renderHome();
  }

  function rebuildIndex() {
    ALL_ITEMS_INDEX = [];
    EXAMS.forEach((ex) => ex.questions.forEach((q) => ALL_ITEMS_INDEX.push({ q, unitId: ex.id, source: `Đề số ${ex.num}` })));
    TOPICS.forEach((tg) => tg.sets.forEach((st) => st.questions.forEach((q) => ALL_ITEMS_INDEX.push({ q, unitId: st.id, source: st.title }))));
    ASSIGNMENTS.forEach((hw) => (hw.questions || []).forEach((q) => ALL_ITEMS_INDEX.push({ q, unitId: hw.id, source: hw.title })));
  }

  window.QNAppRefreshFromCloud = refreshFromCloud;
  window.QNShowTeacherView = () => {
    stopTimer();
    pushViewHistory("teacher", { key: "teacher" }, "#teacher");
    setActiveWorkspace("teacher");
    setActiveNav("teacher");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  window.QNGoHome = () => {
    if (history.state && history.state.view && history.state.view !== "home") {
      history.back();
      return;
    }
    stopTimer();
    setActiveWorkspace("home");
    setActiveNav("courses");
    renderHome();
  };

  window.addEventListener("popstate", (e) => {
    const st = (e && e.state) || { view: "home" };
    isRestoringHistory = true;
    try {
      stopTimer();
      if (st.view === "exam" && st.unitId) {
        const u = findUnitById(st.unitId);
        if (u) {
          openUnit(u);
          return;
        }
      }
      if (st.view === "knowledge" && st.kbId) {
        openKnowledge(st.kbId);
        return;
      }
      if (st.view === "teacher" && window.QNTeacherPortal) {
        window.QNTeacherPortal.openTeacherPortal();
        return;
      }
      setActiveWorkspace("home");
      setActiveNav(state.filter === "topics" ? "topics" : (state.filter === "homework" ? "homework" : "courses"));
      renderHome();
    } finally {
      isRestoringHistory = false;
    }
  });
  window.QNLookupQuestionById = (qid) => ALL_ITEMS_INDEX.find((it) => it.q.id === qid) || null;

  // ==================== BOOTSTRAP ====================
  function init() {
    loadStorage();
    EXAMS = [
      ...(Array.isArray(window.QN_EXAMS_1) ? window.QN_EXAMS_1 : []),
      ...(Array.isArray(window.QN_EXAMS_2) ? window.QN_EXAMS_2 : [])
    ];
    TOPICS = Array.isArray(window.QN_TOPICS) ? window.QN_TOPICS : [];
    KNOWLEDGE = Array.isArray(window.QN_KNOWLEDGE) ? window.QN_KNOWLEDGE : [];
    rebuildIndex();

    setActiveWorkspace("home");
    try {
      if (!history.state || !history.state.view) {
        history.replaceState({ view: "home", key: "home" }, "", "#home");
      }
    } catch (_) {}
    renderThemePicker();
    bindEvents();
    if (window.QNTeacherPortal) window.QNTeacherPortal.init();
    initAmbientEffects();
    renderHome();
    refreshFromCloud();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
