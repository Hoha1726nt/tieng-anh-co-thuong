// =====================================================================
// QUẢN LÝ LỚP HỌC & TÀI KHOẢN — TIẾNG ANH CÔ THƯƠNG
// =====================================================================
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let tState = {
    activeTab: "progress",
    dashboard: { classes: [], students: [], submissions: [], assignments: [], knowledgePosts: [] },
    draftQuestions: [],
    editingAssignmentId: null,
    editingKnowledgeId: null,
    filterClassId: "all",
    searchStudent: ""
  };

  function getApi() {
    return window.QNCloudAPI;
  }

  function showToast(msg, isErr) {
    let el = $("lms-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "lms-toast";
      el.className = "lms-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.toggle("is-err", !!isErr);
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 3400);
  }

  // ==================== AUTHENTICATION UI ====================
  function updateAuthHeaderUI() {
    const api = getApi();
    if (!api) return;
    const sess = api.getSession();
    const user = sess && sess.user;
    const isTeacher = user && user.role === "teacher";

    document.body.classList.toggle("is-locked", !user);

    const navTeacher = $("nav-teacher");
    if (navTeacher) navTeacher.classList.toggle("hidden", !isTeacher);

    const authBtn = $("btn-auth-trigger");
    if (authBtn) {
      if (!user) {
        authBtn.innerHTML = `<span class="auth-dot"></span><span>Đăng nhập</span>`;
        authBtn.classList.remove("is-logged", "is-teacher");
      } else if (isTeacher) {
        authBtn.innerHTML = `<span class="auth-dot"></span><span>${esc(user.fullName)}</span>`;
        authBtn.classList.add("is-logged", "is-teacher");
      } else {
        authBtn.innerHTML = `<span class="auth-dot"></span><span>${esc(user.fullName)}</span>`;
        authBtn.classList.add("is-logged");
        authBtn.classList.remove("is-teacher");
      }
    }
  }

  function openAuthModal(defaultTab) {
    const modal = $("auth-modal");
    if (!modal) return;
    const sess = getApi().getSession();
    const user = sess && sess.user;

    $("auth-logged-pane").classList.toggle("hidden", !user);
    $("auth-forms-pane").classList.toggle("hidden", !!user);
    $("form-change-pw")?.classList.add("hidden");

    if (user) {
      $("auth-modal-title").textContent = "Thông tin tài khoản";
      $("auth-user-name").textContent = user.fullName;
      $("auth-user-role").textContent = user.role === "teacher"
        ? "Giáo viên quản trị"
        : `Học sinh • Mã: ${user.studentCode || "-"}`;
      $("auth-user-class").textContent = user.className
        ? `Lớp: ${user.className}`
        : (user.role === "teacher" ? "Quyền quản lý toàn bộ lớp học" : "Chưa phân lớp");
      $("btn-auth-go-teacher").classList.toggle("hidden", user.role !== "teacher");
    } else {
      $("auth-modal-title").textContent = "Tài khoản lớp học";
      switchAuthTab(defaultTab || "login");
    }
    $("auth-error").classList.add("hidden");
    modal.classList.remove("hidden");
  }

  function switchAuthTab(tab) {
    const isReg = tab === "register";
    $("tab-auth-login").classList.toggle("active", !isReg);
    $("tab-auth-register").classList.toggle("active", isReg);
    $("form-login").classList.toggle("hidden", isReg);
    $("form-register").classList.toggle("hidden", !isReg);
    $("auth-error").classList.add("hidden");
  }

  function showAuthError(msg) {
    const box = $("auth-error");
    if (!box) return;
    box.textContent = msg;
    box.classList.remove("hidden");
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const id = $("login-identifier").value.trim();
    const pass = $("login-password").value;
    try {
      await getApi().login(id, pass);
      $("auth-modal").classList.add("hidden");
      $("form-login").reset();
      updateAuthHeaderUI();
      if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
      const sess = getApi().getSession();
      showToast(`Xin chào, ${sess.user.fullName}`);
      if (sess.user.role === "teacher") openTeacherPortal();
    } catch (err) {
      showAuthError(err.message || "Đăng nhập không thành công.");
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    const fullName = $("reg-fullname").value.trim();
    const classCode = $("reg-classcode").value.trim();
    const studentCode = $("reg-studentcode").value.trim();
    const password = $("reg-password").value;
    try {
      await getApi().registerStudent({ fullName, classCode, studentCode, password });
      $("auth-modal").classList.add("hidden");
      $("form-register").reset();
      updateAuthHeaderUI();
      if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
      showToast(`Đã đăng ký vào lớp thành công.`);
    } catch (err) {
      showAuthError(err.message || "Không thể đăng ký.");
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    const np = $("new-self-password").value;
    try {
      await getApi().changeMyPassword(np);
      $("new-self-password").value = "";
      $("form-change-pw").classList.add("hidden");
      showToast("Đã cập nhật mật khẩu mới.");
    } catch (err) {
      showToast(err.message || "Không đổi được mật khẩu.", true);
    }
  }

  // ==================== TEACHER PORTAL VIEW ====================
  async function openTeacherPortal(tabName) {
    const sess = getApi().getSession();
    if (!sess || !sess.user || sess.user.role !== "teacher") {
      openAuthModal("login");
      showAuthError("Vui lòng đăng nhập bằng tài khoản giáo viên.");
      return;
    }
    if (tabName) tState.activeTab = tabName;
    if (window.QNShowTeacherView) window.QNShowTeacherView();
    await refreshTeacherDashboard();
    renderTeacherPortal();
  }

  async function refreshTeacherDashboard() {
    try {
      tState.dashboard = await getApi().teacherGetDashboard();
    } catch (err) {
      showToast("Lỗi tải dữ liệu: " + err.message, true);
    }
  }

  function switchTeacherTab(tabName) {
    tState.activeTab = tabName;
    renderTeacherPortal();
  }

  function renderTeacherPortal() {
    document.querySelectorAll("[data-teacher-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.teacherTab === tState.activeTab);
    });

    ["progress", "students", "assignments", "knowledge"].forEach((t) => {
      const pane = $("teacher-pane-" + t);
      if (pane) pane.classList.toggle("hidden", t !== tState.activeTab);
    });

    if (tState.activeTab === "progress") renderProgressPane();
    else if (tState.activeTab === "students") renderStudentsPane();
    else if (tState.activeTab === "assignments") renderAssignmentsPane();
    else if (tState.activeTab === "knowledge") renderKnowledgePane();
  }

  // -------------------- TAB 1: PROGRESS ANALYTICS --------------------
  function buildStudentStatsRows() {
    const { classes, students, submissions } = tState.dashboard;
    const classMap = {};
    classes.forEach((c) => { classMap[c.id] = c; });

    const qSearch = tState.searchStudent.trim().toLowerCase();
    return students
      .filter((st) => {
        if (tState.filterClassId !== "all" && st.class_id !== tState.filterClassId) return false;
        if (qSearch) {
          const hay = ((st.full_name || "") + " " + (st.student_code || "")).toLowerCase();
          if (!hay.includes(qSearch)) return false;
        }
        return true;
      })
      .map((st) => {
        const subs = submissions.filter((s) => s.user_id === st.id);
        const examSubs = subs.filter((s) => s.unit_kind === "exam");
        const hwSubs = subs.filter((s) => s.unit_kind === "homework");
        const avg = subs.length
          ? subs.reduce((a, s) => a + Number(s.score_10 || 0), 0) / subs.length
          : null;
        const latestTs = subs.length
          ? Math.max(...subs.map((s) => new Date(s.submitted_at || 0).getTime()))
          : 0;
        return {
          student: st,
          className: (st.class_id && classMap[st.class_id] && classMap[st.class_id].name) || "Chưa phân lớp",
          subs,
          examCount: examSubs.length,
          hwCount: hwSubs.length,
          avg,
          latestTs
        };
      });
  }

  function renderProgressPane() {
    const { classes, submissions, assignments } = tState.dashboard;
    const classFilter = $("t-prog-class-filter");
    if (classFilter) {
      const cur = tState.filterClassId;
      classFilter.innerHTML = `<option value="all">Tất cả các lớp (${classes.length})</option>` +
        classes.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.join_code)})</option>`).join("");
      classFilter.value = cur;
    }

    const rows = buildStudentStatsRows();
    const activeStudents = rows.filter((r) => r.subs.length > 0).length;
    const allScores = rows.flatMap((r) => r.subs.map((s) => Number(s.score_10 || 0)));
    const classAvg = allScores.length ? (allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(1) : "-";
    const totalSubs = rows.reduce((a, r) => a + r.subs.length, 0);

    $("kpi-total-students").textContent = String(rows.length);
    $("kpi-active-students").textContent = `${activeStudents} / ${rows.length}`;
    $("kpi-avg-score").textContent = classAvg === "-" ? "-" : `${classAvg} / 10`;
    $("kpi-total-submissions").textContent = String(totalSubs);

    const tbody = $("t-progress-tbody");
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="t-empty-cell">Chưa có học sinh nào. Hãy tạo lớp và thêm học sinh ở mục "Lớp &amp; Danh sách học sinh".</td></tr>`;
    } else {
      tbody.innerHTML = rows.map((r) => {
        const st = r.student;
        const avgBadge = r.avg === null
          ? `<span class="t-badge neutral">Chưa làm</span>`
          : `<span class="t-badge ${r.avg >= 8 ? "good" : (r.avg >= 5 ? "mid" : "low")}">${r.avg.toFixed(1)}đ</span>`;
        const lastTxt = r.latestTs ? new Date(r.latestTs).toLocaleString("vi-VN") : "-";
        return `<tr>
          <td><strong>${esc(st.full_name)}</strong></td>
          <td><code>${esc(st.student_code || "-")}</code></td>
          <td>${esc(r.className)}</td>
          <td>${r.examCount} / 50</td>
          <td>${r.hwCount} / ${assignments.length}</td>
          <td>${avgBadge}</td>
          <td>${esc(lastTxt)}</td>
          <td><button type="button" class="mini-link-btn" data-view-student="${esc(st.id)}">Chi tiết</button></td>
        </tr>`;
      }).join("");
    }

    const wrongCounts = {};
    const filteredIds = new Set(rows.map((r) => r.student.id));
    submissions.forEach((s) => {
      if (!filteredIds.has(s.user_id)) return;
      (s.wrong_ids || []).forEach((qid) => {
        wrongCounts[qid] = (wrongCounts[qid] || 0) + 1;
      });
    });
    const topWrong = Object.entries(wrongCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const wrongBox = $("t-top-wrong-list");
    if (!topWrong.length) {
      wrongBox.innerHTML = `<p class="t-muted">Chưa có thống kê câu sai.</p>`;
    } else {
      wrongBox.innerHTML = topWrong.map(([qid, cnt]) => {
        const info = window.QNLookupQuestionById ? window.QNLookupQuestionById(qid) : null;
        const title = info ? `${info.source} • Câu ${info.q.num}` : qid;
        const stem = info && info.q.stem ? info.q.stem.replace(/<[^>]+>/g, "") : "";
        return `<div class="t-wrong-item">
          <div class="t-wrong-head">
            <strong>${esc(title)}</strong>
            <span class="t-badge low">${cnt} lượt sai</span>
          </div>
          ${stem ? `<div class="t-wrong-stem">${esc(stem.slice(0, 140))}${stem.length > 140 ? "..." : ""}</div>` : ""}
        </div>`;
      }).join("");
    }
  }

  function openStudentDetailModal(studentId) {
    const { students, submissions, classes } = tState.dashboard;
    const st = students.find((u) => u.id === studentId);
    if (!st) return;
    const cls = classes.find((c) => c.id === st.class_id);
    const subs = submissions.filter((s) => s.user_id === st.id);

    $("sd-student-title").textContent = `${st.full_name} (${st.student_code || "-"})`;
    $("sd-student-meta").textContent = `Lớp: ${cls ? cls.name : "Chưa phân lớp"} • Đã nộp: ${subs.length} bài`;

    const body = $("sd-submissions-list");
    if (!subs.length) {
      body.innerHTML = `<p class="t-muted">Học sinh này chưa nộp bài nào.</p>`;
    } else {
      body.innerHTML = subs.map((s) => {
        const dt = s.submitted_at ? new Date(s.submitted_at).toLocaleString("vi-VN") : "";
        const mins = Math.round(Number(s.elapsed_sec || 0) / 60);
        const wrongs = Array.isArray(s.wrong_ids) ? s.wrong_ids : [];
        return `<div class="t-sub-card">
          <div class="t-sub-top">
            <div>
              <strong>${esc(s.unit_title)}</strong>
              <div class="t-muted">${esc(dt)} • Thời gian: ${mins} phút</div>
            </div>
            <span class="t-badge ${s.score_10 >= 8 ? "good" : (s.score_10 >= 5 ? "mid" : "low")}">${Number(s.score_10).toFixed(1)}đ (${s.correct_count}/${s.total_count})</span>
          </div>
          ${wrongs.length ? `<div class="t-sub-wrongs">Câu sai (${wrongs.length}): ${wrongs.slice(0, 12).map((w) => `<code>${esc(w)}</code>`).join(" ")}${wrongs.length > 12 ? " ..." : ""}</div>` : `<div class="t-sub-ok">Đạt tối đa, không sai câu nào.</div>`}
        </div>`;
      }).join("");
    }
    $("student-detail-modal").classList.remove("hidden");
  }

  function exportProgressCsv() {
    const rows = buildStudentStatsRows();
    const lines = [["Ho ten", "Ma HS", "Lop", "De da lam", "Bai duoc giao", "Diem trung binh", "Nop gan nhat"]];
    rows.forEach((r) => {
      lines.push([
        r.student.full_name || "",
        r.student.student_code || "",
        r.className,
        `${r.examCount}/50`,
        `${r.hwCount}/${tState.dashboard.assignments.length}`,
        r.avg === null ? "" : r.avg.toFixed(2),
        r.latestTs ? new Date(r.latestTs).toLocaleString("vi-VN") : ""
      ]);
    });
    const csv = "\uFEFF" + lines.map((cols) =>
      cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
    ).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bang-diem-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Đã tải xuống file bảng điểm (.csv).");
  }

  // -------------------- TAB 2: CLASSES & STUDENTS --------------------
  function renderStudentsPane() {
    const { classes, students } = tState.dashboard;
    const classMap = {};
    classes.forEach((c) => { classMap[c.id] = c; });

    const clsGrid = $("t-classes-grid");
    if (!classes.length) {
      clsGrid.innerHTML = `<p class="t-muted">Chưa có lớp nào. Tạo lớp ở biểu mẫu phía trên.</p>`;
    } else {
      clsGrid.innerHTML = classes.map((c) => {
        const cnt = students.filter((s) => s.class_id === c.id).length;
        return `<div class="t-class-card">
          <div>
            <strong>${esc(c.name)}</strong>
            <div class="t-muted">Mã lớp: <code class="t-join-code">${esc(c.join_code)}</code> • Sĩ số: ${cnt}</div>
          </div>
          <div class="t-row-actions">
            <button type="button" class="mini-link-btn" data-copy-code="${esc(c.join_code)}">Sao chép mã</button>
            <button type="button" class="mini-link-btn danger" data-del-class="${esc(c.id)}">Xóa</button>
          </div>
        </div>`;
      }).join("");
    }

    const sel = $("t-student-class-select");
    if (sel) {
      sel.innerHTML = `<option value="">-- Chưa phân lớp --</option>` +
        classes.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.join_code)})</option>`).join("");
      if (classes[0] && !sel.value) sel.value = classes[0].id;
    }

    const tbody = $("t-students-tbody");
    if (!students.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="t-empty-cell">Chưa có học sinh nào trong danh sách.</td></tr>`;
    } else {
      tbody.innerHTML = students.map((s) => {
        const cname = (s.class_id && classMap[s.class_id] && classMap[s.class_id].name) || "Chưa phân lớp";
        return `<tr>
          <td><strong>${esc(s.full_name)}</strong></td>
          <td><code>${esc(s.student_code || "-")}</code></td>
          <td>${esc(cname)}</td>
          <td>${esc(s.email || "-")}</td>
          <td class="t-row-actions">
            <button type="button" class="mini-link-btn" data-reset-pin="${esc(s.id)}">Đổi MK</button>
            <button type="button" class="mini-link-btn danger" data-del-student="${esc(s.id)}">Xóa</button>
          </td>
        </tr>`;
      }).join("");
    }
  }

  async function handleCreateClass(e) {
    e.preventDefault();
    const name = $("t-new-class-name").value.trim();
    const joinCode = $("t-new-class-code").value.trim() || ("QN" + Math.floor(1000 + Math.random() * 9000));
    try {
      await getApi().teacherCreateClass({ name, joinCode });
      $("t-new-class-name").value = "";
      $("t-new-class-code").value = "";
      await refreshTeacherDashboard();
      renderTeacherPortal();
      showToast(`Đã tạo lớp ${name} (Mã: ${joinCode.toUpperCase()}).`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleAddStudentsBatch(e) {
    e.preventDefault();
    const classId = $("t-student-class-select").value || null;
    const defaultPass = $("t-student-default-pass").value.trim() || "123456";
    const lines = $("t-students-batch-input").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return showToast("Vui lòng nhập ít nhất 1 học sinh.", true);

    let nextIdx = tState.dashboard.students.length + 1;
    const students = lines.map((line) => {
      const parts = line.split(/\s*[|,\t]\s*/);
      if (parts.length >= 2) {
        return { studentCode: parts[0], fullName: parts[1], password: parts[2] || defaultPass };
      }
      const code = "HS" + String(nextIdx++).padStart(2, "0");
      return { studentCode: code, fullName: line, password: defaultPass };
    });

    try {
      const created = await getApi().teacherAddStudentsBatch({ classId, students });
      $("t-students-batch-input").value = "";
      await refreshTeacherDashboard();
      renderTeacherPortal();
      showToast(`Đã thêm ${created.length} học sinh.`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // -------------------- TAB 3: ASSIGNMENT BUILDER --------------------
  function parseQuickImportQuestions(rawText) {
    const blocks = String(rawText || "").trim().split(/\n\s*\n+/);
    const parsed = [];
    let num = tState.draftQuestions.length + 1;

    blocks.forEach((blk) => {
      const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!lines.length) return;

      if (lines[0].toLowerCase().startsWith("[viết lại]") || lines[0].toLowerCase().startsWith("[rewrite]")) {
        const body = lines[0].replace(/^\[[^\]]+\]\s*/, "");
        const [stem, starter, ans, exp] = body.split(/\s*\|\s*/);
        if (stem && ans) {
          parsed.push({
            id: "hq-" + Date.now().toString(36) + "-" + num,
            num,
            label: `Câu ${num}`,
            type: "rewrite",
            sectionTitle: "Viết lại câu",
            stem: stem.trim(),
            starter: (starter || "").trim(),
            options: [],
            ans: ans.trim(),
            exp: (exp || "").trim()
          });
          num++;
        }
        return;
      }

      const stemLines = [];
      const optMap = {};
      let ans = "";
      let exp = "";

      lines.forEach((ln) => {
        const ansMatch = ln.match(/^(?:Đáp án|Ans|Answer|Key)\s*[:：]\s*([A-Da-d])(?:\s*[|—-]\s*(?:Giải thích|Exp)\s*[:：]\s*(.+))?$/i);
        if (ansMatch) {
          ans = ansMatch[1].toUpperCase();
          if (ansMatch[2]) exp = ansMatch[2].trim();
          return;
        }
        const expMatch = ln.match(/^(?:Giải thích|Exp)\s*[:：]\s*(.+)$/i);
        if (expMatch) {
          exp = expMatch[1].trim();
          return;
        }
        const inlineOpts = ln.match(/A[.)]\s*(.+?)\s+B[.)]\s*(.+?)\s+C[.)]\s*(.+?)\s+D[.)]\s*(.+)$/i);
        if (inlineOpts) {
          optMap.A = inlineOpts[1].trim();
          optMap.B = inlineOpts[2].trim();
          optMap.C = inlineOpts[3].trim();
          optMap.D = inlineOpts[4].trim();
          return;
        }
        const singleOpt = ln.match(/^([A-Da-d])[.)]\s*(.+)$/);
        if (singleOpt) {
          optMap[singleOpt[1].toUpperCase()] = singleOpt[2].trim();
          return;
        }
        stemLines.push(ln.replace(/^(?:Câu|Question)\s*\d+[.:)]\s*|^\d+[.)]\s*/i, ""));
      });

      const options = ["A", "B", "C", "D"].map((k) => optMap[k] || "").filter(Boolean);
      if (options.length === 4) {
        parsed.push({
          id: "hq-" + Date.now().toString(36) + "-" + num,
          num,
          label: `Câu ${num}`,
          type: "grammar",
          sectionTitle: "Bài tập được giao",
          stem: stemLines.join(" "),
          starter: "",
          options,
          ans: ans || "A",
          exp
        });
        num++;
      }
    });
    return parsed;
  }

  function renderDraftQuestions() {
    const box = $("t-draft-questions-list");
    if (!box) return;
    $("t-draft-q-count").textContent = String(tState.draftQuestions.length);
    if (!tState.draftQuestions.length) {
      box.innerHTML = `<p class="t-muted">Chưa có câu hỏi nào.</p>`;
      return;
    }
    box.innerHTML = tState.draftQuestions.map((q, idx) => `
      <div class="t-draft-q">
        <div class="t-draft-q-head">
          <strong>Câu ${idx + 1} (${esc(q.type)})</strong>
          <button type="button" class="mini-link-btn danger" data-del-draft-q="${idx}">Xóa</button>
        </div>
        <div>${esc(q.stem || (q.options || []).join(" / "))}</div>
        <div class="t-muted">Đáp án: <strong>${esc(q.ans)}</strong> ${q.exp ? "• " + esc(q.exp) : ""}</div>
      </div>
    `).join("");
  }

  function renderAssignmentsPane() {
    const { classes, assignments, submissions } = tState.dashboard;
    const classSel = $("t-hw-class");
    if (classSel) {
      const cur = classSel.value;
      classSel.innerHTML = `<option value="">Tất cả các lớp</option>` +
        classes.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
      if (cur) classSel.value = cur;
    }
    renderDraftQuestions();

    const listEl = $("t-assignments-list");
    if (!assignments.length) {
      listEl.innerHTML = `<p class="t-muted">Chưa có bài tập nào được giao.</p>`;
      return;
    }
    const classMap = {};
    classes.forEach((c) => { classMap[c.id] = c.name; });

    listEl.innerHTML = assignments.map((a) => {
      const subCnt = submissions.filter((s) => s.unit_id === a.id || s.assignment_id === a.id).length;
      const clsTxt = a.class_id ? (classMap[a.class_id] || "Lớp riêng") : "Tất cả lớp";
      const dueTxt = a.due_at ? new Date(a.due_at).toLocaleString("vi-VN") : "Không giới hạn";
      const qCount = Array.isArray(a.questions) ? a.questions.length : 0;
      return `<div class="t-item-card">
        <div>
          <div class="t-item-title">${esc(a.title)} <span class="t-badge ${a.is_published ? "good" : "neutral"}">${a.is_published ? "Đang mở" : "Nháp"}</span></div>
          <div class="t-muted">${esc(clsTxt)} • ${qCount} câu • Hạn: ${esc(dueTxt)} • <strong>${subCnt} lượt nộp</strong></div>
        </div>
        <div class="t-row-actions">
          <button type="button" class="mini-link-btn" data-edit-hw="${esc(a.id)}">Sửa</button>
          <button type="button" class="mini-link-btn danger" data-del-hw="${esc(a.id)}">Xóa</button>
        </div>
      </div>`;
    }).join("");
  }

  async function handleSaveAssignment(e) {
    e.preventDefault();
    const title = $("t-hw-title").value.trim();
    if (!title) return showToast("Vui lòng nhập tiêu đề bài tập.", true);
    if (!tState.draftQuestions.length) return showToast("Bài tập cần ít nhất 1 câu hỏi.", true);

    const mins = Math.max(0, Number($("t-hw-minutes").value || 0));
    const dueVal = $("t-hw-due").value;
    const passageTxt = $("t-hw-passage").value.trim();
    const passages = passageTxt
      ? [{ id: "hw-passage-1", title: "Bài đọc / Ngữ liệu", instruction: "Read the following passage carefully.", text: passageTxt.replace(/\n/g, "<br>") }]
      : [];

    const questions = tState.draftQuestions.map((q, idx) => Object.assign({}, q, {
      num: idx + 1,
      label: `Câu ${idx + 1}`,
      passageId: passages.length && q.type === "reading" ? "hw-passage-1" : (q.passageId || null)
    }));

    try {
      await getApi().teacherSaveAssignment({
        id: tState.editingAssignmentId || undefined,
        title,
        kind: "homework",
        description: $("t-hw-desc").value.trim(),
        class_id: $("t-hw-class").value || null,
        time_limit_sec: mins * 60,
        due_at: dueVal ? new Date(dueVal).toISOString() : null,
        is_published: $("t-hw-published").checked,
        passages,
        questions
      });
      tState.editingAssignmentId = null;
      tState.draftQuestions = [];
      $("t-hw-form").reset();
      $("t-hw-published").checked = true;
      await refreshTeacherDashboard();
      if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
      renderTeacherPortal();
      showToast("Đã lưu và giao bài tập thành công.");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // -------------------- TAB 4: KNOWLEDGE PUBLISHER --------------------
  function renderKnowledgePane() {
    const posts = tState.dashboard.knowledgePosts || [];
    const listEl = $("t-knowledge-list");
    if (!posts.length) {
      listEl.innerHTML = `<p class="t-muted">Chưa có bài kiến thức nào được đăng thêm.</p>`;
      return;
    }
    listEl.innerHTML = posts.map((kb) => `
      <div class="t-item-card">
        <div>
          <div class="t-item-title">${esc(kb.title)}</div>
          <div class="t-muted">${esc(kb.tag)} • Cập nhật: ${esc(kb.date_label)}</div>
        </div>
        <div class="t-row-actions">
          <button type="button" class="mini-link-btn" data-edit-kb="${esc(kb.id)}">Sửa</button>
          <button type="button" class="mini-link-btn danger" data-del-kb="${esc(kb.id)}">Xóa</button>
        </div>
      </div>
    `).join("");
  }

  async function handleSaveKnowledge(e) {
    e.preventDefault();
    const title = $("t-kb-title").value.trim();
    const heading = $("t-kb-sec-heading").value.trim() || "Nội dung trọng tâm";
    const points = $("t-kb-points").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const examples = $("t-kb-examples").value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!title || !points.length) return showToast("Vui lòng nhập tiêu đề và nội dung kiến thức.", true);

    try {
      await getApi().teacherSaveKnowledge({
        id: tState.editingKnowledgeId || undefined,
        title,
        tag: $("t-kb-tag").value.trim() || "Kiến thức trọng tâm",
        summary: $("t-kb-summary").value.trim(),
        date_label: new Date().toLocaleDateString("vi-VN"),
        is_published: true,
        sections: [{
          heading,
          points,
          formula: $("t-kb-formula").value.trim(),
          examples,
          tip: $("t-kb-tip").value.trim()
        }]
      });
      tState.editingKnowledgeId = null;
      $("t-kb-form").reset();
      await refreshTeacherDashboard();
      if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
      renderTeacherPortal();
      showToast("Đã đăng bài kiến thức mới.");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindTeacherEvents() {
    $("btn-auth-trigger")?.addEventListener("click", () => openAuthModal("login"));
    $("btn-close-auth")?.addEventListener("click", () => $("auth-modal").classList.add("hidden"));
    $("tab-auth-login")?.addEventListener("click", () => switchAuthTab("login"));
    $("tab-auth-register")?.addEventListener("click", () => switchAuthTab("register"));
    $("form-login")?.addEventListener("submit", handleLoginSubmit);
    $("form-register")?.addEventListener("submit", handleRegisterSubmit);
    $("btn-auth-toggle-pw")?.addEventListener("click", () => {
      $("form-change-pw")?.classList.toggle("hidden");
    });
    $("form-change-pw")?.addEventListener("submit", handleChangePassword);
    $("btn-auth-go-teacher")?.addEventListener("click", () => {
      $("auth-modal").classList.add("hidden");
      openTeacherPortal();
    });
    $("btn-auth-logout")?.addEventListener("click", async () => {
      await getApi().logout();
      updateAuthHeaderUI();
      if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
      if (window.QNGoHome) window.QNGoHome();
      openAuthModal("login");
      showToast("Đã đăng xuất.");
    });

    $("nav-teacher")?.addEventListener("click", () => openTeacherPortal());
    $("btn-teacher-back-home")?.addEventListener("click", () => {
      if (window.QNGoHome) window.QNGoHome();
    });

    document.querySelector(".teacher-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-teacher-tab]");
      if (btn) switchTeacherTab(btn.dataset.teacherTab);
    });

    $("t-prog-class-filter")?.addEventListener("change", (e) => {
      tState.filterClassId = e.target.value;
      renderProgressPane();
    });
    $("t-prog-search")?.addEventListener("input", (e) => {
      tState.searchStudent = e.target.value;
      renderProgressPane();
    });
    $("btn-export-csv")?.addEventListener("click", exportProgressCsv);
    $("t-progress-tbody")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view-student]");
      if (btn) openStudentDetailModal(btn.dataset.viewStudent);
    });
    $("btn-close-student-detail")?.addEventListener("click", () => $("student-detail-modal").classList.add("hidden"));

    $("t-create-class-form")?.addEventListener("submit", handleCreateClass);
    $("t-add-students-form")?.addEventListener("submit", handleAddStudentsBatch);
    $("t-classes-grid")?.addEventListener("click", async (e) => {
      const copyBtn = e.target.closest("[data-copy-code]");
      if (copyBtn) {
        navigator.clipboard?.writeText(copyBtn.dataset.copyCode).catch(() => {});
        showToast("Đã sao chép mã lớp: " + copyBtn.dataset.copyCode);
        return;
      }
      const delBtn = e.target.closest("[data-del-class]");
      if (delBtn && confirm("Xóa lớp học này?")) {
        await getApi().teacherDeleteClass(delBtn.dataset.delClass);
        await refreshTeacherDashboard();
        renderTeacherPortal();
      }
    });
    $("t-students-tbody")?.addEventListener("click", async (e) => {
      const delBtn = e.target.closest("[data-del-student]");
      if (delBtn && confirm("Xóa học sinh này khỏi danh sách?")) {
        await getApi().teacherDeleteStudent(delBtn.dataset.delStudent);
        await refreshTeacherDashboard();
        renderTeacherPortal();
        showToast("Đã xóa học sinh.");
        return;
      }
      const resetBtn = e.target.closest("[data-reset-pin]");
      if (resetBtn) {
        const np = prompt("Nhập mật khẩu mới cho học sinh (tối thiểu 4 ký tự):", "123456");
        if (np) {
          try {
            await getApi().teacherResetStudentPassword(resetBtn.dataset.resetPin, np);
            showToast("Đã đổi mật khẩu cho học sinh.");
          } catch (err) {
            showToast(err.message, true);
          }
        }
      }
    });

    $("btn-add-single-q")?.addEventListener("click", () => {
      const type = $("t-q-type").value;
      const stem = $("t-q-stem").value.trim();
      const ans = $("t-q-ans").value.trim();
      const exp = $("t-q-exp").value.trim();
      const num = tState.draftQuestions.length + 1;
      if (type === "rewrite") {
        if (!stem || !ans) return showToast("Nhập câu gốc và đáp án viết lại.", true);
        tState.draftQuestions.push({
          id: "hq-" + Date.now().toString(36) + "-" + num,
          num, label: `Câu ${num}`, type: "rewrite", sectionTitle: "Viết lại câu",
          stem, starter: $("t-q-starter").value.trim(), options: [], ans, exp
        });
      } else {
        const options = [$("t-q-opt-a").value.trim(), $("t-q-opt-b").value.trim(), $("t-q-opt-c").value.trim(), $("t-q-opt-d").value.trim()];
        if (options.some((o) => !o)) return showToast("Nhập đủ 4 đáp án A, B, C, D.", true);
        tState.draftQuestions.push({
          id: "hq-" + Date.now().toString(36) + "-" + num,
          num, label: `Câu ${num}`, type, sectionTitle: "Bài tập được giao",
          stem, starter: "", options, ans: (ans || "A").toUpperCase(), exp
        });
      }
      ["t-q-stem", "t-q-starter", "t-q-opt-a", "t-q-opt-b", "t-q-opt-c", "t-q-opt-d", "t-q-exp"].forEach((id) => {
        if ($(id)) $(id).value = "";
      });
      renderDraftQuestions();
    });

    $("t-q-type")?.addEventListener("change", (e) => {
      const isRw = e.target.value === "rewrite";
      $("t-q-mcq-fields").classList.toggle("hidden", isRw);
      $("t-q-rw-fields").classList.toggle("hidden", !isRw);
    });

    $("btn-fill-sample-import")?.addEventListener("click", () => {
      $("t-q-bulk-text").value =
`1. She _____ to school by bike every morning.
A. go  B. goes  C. going  D. went
Đáp án: B | Giải thích: Chủ ngữ ngôi thứ 3 số ít hiện tại đơn.

[Viết lại] It is 3 years since I last saw my cousin. | I haven't | I haven't seen my cousin for 3 years. | Chuyển đổi since ... last sang Hiện tại hoàn thành phủ định.`;
    });

    $("btn-parse-bulk-q")?.addEventListener("click", () => {
      const items = parseQuickImportQuestions($("t-q-bulk-text").value);
      if (!items.length) return showToast("Không nhận diện được câu hỏi. Nhấn 'Xem mẫu' để kiểm tra định dạng.", true);
      tState.draftQuestions.push(...items);
      $("t-q-bulk-text").value = "";
      renderDraftQuestions();
      showToast(`Đã thêm ${items.length} câu hỏi vào bài.`);
    });

    $("t-draft-questions-list")?.addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-draft-q]");
      if (del) {
        tState.draftQuestions.splice(Number(del.dataset.delDraftQ), 1);
        renderDraftQuestions();
      }
    });

    $("t-hw-form")?.addEventListener("submit", handleSaveAssignment);
    $("t-assignments-list")?.addEventListener("click", async (e) => {
      const editBtn = e.target.closest("[data-edit-hw]");
      if (editBtn) {
        const hw = tState.dashboard.assignments.find((a) => a.id === editBtn.dataset.editHw);
        if (!hw) return;
        tState.editingAssignmentId = hw.id;
        $("t-hw-title").value = hw.title || "";
        $("t-hw-desc").value = hw.description || "";
        $("t-hw-class").value = hw.class_id || "";
        $("t-hw-minutes").value = Math.round(Number(hw.time_limit_sec || 0) / 60);
        $("t-hw-due").value = hw.due_at ? new Date(hw.due_at).toISOString().slice(0, 16) : "";
        $("t-hw-published").checked = hw.is_published !== false;
        $("t-hw-passage").value = (hw.passages && hw.passages[0] && hw.passages[0].text || "").replace(/<br>/gi, "\n");
        tState.draftQuestions = Array.isArray(hw.questions) ? hw.questions.slice() : [];
        renderDraftQuestions();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const delBtn = e.target.closest("[data-del-hw]");
      if (delBtn && confirm("Xóa bài tập này?")) {
        await getApi().teacherDeleteAssignment(delBtn.dataset.delHw);
        await refreshTeacherDashboard();
        if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
        renderTeacherPortal();
        showToast("Đã xóa bài tập.");
      }
    });

    $("t-kb-form")?.addEventListener("submit", handleSaveKnowledge);
    $("t-knowledge-list")?.addEventListener("click", async (e) => {
      const editBtn = e.target.closest("[data-edit-kb]");
      if (editBtn) {
        const kb = tState.dashboard.knowledgePosts.find((k) => k.id === editBtn.dataset.editKb);
        if (!kb) return;
        tState.editingKnowledgeId = kb.id;
        $("t-kb-title").value = kb.title || "";
        $("t-kb-tag").value = kb.tag || "";
        $("t-kb-summary").value = kb.summary || "";
        const s0 = (kb.sections && kb.sections[0]) || {};
        $("t-kb-sec-heading").value = s0.heading || "";
        $("t-kb-points").value = (s0.points || []).join("\n");
        $("t-kb-formula").value = s0.formula || "";
        $("t-kb-examples").value = (s0.examples || []).join("\n");
        $("t-kb-tip").value = s0.tip || "";
        return;
      }
      const delBtn = e.target.closest("[data-del-kb]");
      if (delBtn && confirm("Xóa bài kiến thức này?")) {
        await getApi().teacherDeleteKnowledge(delBtn.dataset.delKb);
        await refreshTeacherDashboard();
        if (window.QNAppRefreshFromCloud) await window.QNAppRefreshFromCloud();
        renderTeacherPortal();
        showToast("Đã xóa bài kiến thức.");
      }
    });

    // Close auth / detail modals on backdrop or Escape (only allow closing auth-modal when logged in)
    $("auth-modal")?.addEventListener("click", (e) => {
      if (e.target === $("auth-modal") && getApi().getSession()) {
        $("auth-modal").classList.add("hidden");
      }
    });
    $("student-detail-modal")?.addEventListener("click", (e) => {
      if (e.target === $("student-detail-modal")) $("student-detail-modal").classList.add("hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (getApi().getSession()) $("auth-modal")?.classList.add("hidden");
        $("student-detail-modal")?.classList.add("hidden");
      }
    });
  }

  window.QNTeacherPortal = {
    init() {
      updateAuthHeaderUI();
      bindTeacherEvents();
      if (!getApi().getSession()) {
        openAuthModal("login");
      }
    },
    updateAuthHeaderUI,
    openAuthModal,
    openTeacherPortal,
    showToast
  };
})();
