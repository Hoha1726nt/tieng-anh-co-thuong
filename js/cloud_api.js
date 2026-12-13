// =====================================================================
// TẦNG GIAO TIẾP BACKEND HỢP NHẤT — TIẾNG ANH CÔ THƯƠNG LMS
// Hỗ trợ 3 backend với cùng 1 giao diện API:
//   1. "local"    : Dữ liệu mẫu nhiều tài khoản lưu ngay trên trình duyệt
//   2. "supabase" : JavaScript + Supabase Free Tier (PostgreSQL + Auth + RLS)
//   3. "java"     : Java Spring Boot Backend phụ (REST API /api/...)
// =====================================================================
(function () {
  "use strict";

  const SESSION_KEY = "qn10_cloud_session_v2";
  const LOCAL_DB_KEY = "qn10_lms_db_v2";

  function uid(prefix) {
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  function normalizeStudentEmail(identifier) {
    const raw = String(identifier || "").trim().toLowerCase();
    if (!raw) return "";
    if (raw.includes("@")) return raw;
    const clean = raw.replace(/[^a-z0-9._-]/g, "");
    return clean + "@edu.vn";
  }

  function getConfig() {
    return window.QN_CLOUD_CONFIG || { mode: "local" };
  }

  function getMode() {
    const cfg = getConfig();
    if (cfg.mode === "supabase" && cfg.supabaseUrl && cfg.supabaseAnonKey) return "supabase";
    if (cfg.mode === "java" && cfg.javaApiUrl) return "java";
    return "local";
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(sess) {
    try {
      if (!sess) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    } catch (_) {}
    return sess;
  }

  // =====================================================================
  // 1. LOCAL STORE (Khởi tạo sạch: chỉ có 1 tài khoản Giáo viên, 0 học sinh mẫu)
  // =====================================================================
  function seedLocalDb() {
    return {
      classes: [],
      users: [
        {
          id: "u-teacher",
          username: "cothuong",
          email: "cothuong@qn10.edu.vn",
          password: "123456",
          full_name: "Cô Thương",
          role: "teacher",
          student_code: "GV",
          class_id: null
        }
      ],
      assignments: [],
      submissions: [],
      knowledge_posts: [],
      knowledge_reads: {}
    };
  }

  function readLocalDb() {
    try {
      const raw = localStorage.getItem(LOCAL_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.classes)) return parsed;
      }
    } catch (_) {}
    const seeded = seedLocalDb();
    writeLocalDb(seeded);
    return seeded;
  }

  function writeLocalDb(db) {
    try {
      localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
    } catch (_) {}
    return db;
  }

  // =====================================================================
  // 2. SUPABASE REST + AUTH CLIENT (Free Tier, 0 external deps)
  // =====================================================================
  async function sbFetch(path, options, sessOverride) {
    const cfg = getConfig();
    const baseUrl = String(cfg.supabaseUrl || "").replace(/\/+$/, "");
    const anonKey = String(cfg.supabaseAnonKey || "").trim();
    if (!baseUrl || !anonKey) throw new Error("Chưa cấu hình Supabase URL và Anon Key.");

    const sess = sessOverride !== undefined ? sessOverride : loadSession();
    const token = (sess && sess.accessToken) || anonKey;
    const headers = Object.assign({
      "apikey": anonKey,
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    }, (options && options.headers) || {});

    const res = await fetch(baseUrl + path, Object.assign({}, options, { headers }));
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = { message: text }; }
    if (!res.ok) {
      const msg = (data && (data.error_description || data.msg || data.message || data.error)) || ("HTTP " + res.status);
      throw new Error(msg);
    }
    return data;
  }

  // =====================================================================
  // 3. JAVA SPRING BOOT REST CLIENT (/api/...)
  // =====================================================================
  async function javaFetch(path, options) {
    const cfg = getConfig();
    const baseUrl = String(cfg.javaApiUrl || "").replace(/\/+$/, "");
    if (!baseUrl) throw new Error("Chưa cấu hình URL server Java.");
    const sess = loadSession();
    const headers = Object.assign({ "Content-Type": "application/json" }, (options && options.headers) || {});
    if (sess && sess.accessToken) {
      headers["Authorization"] = "Bearer " + sess.accessToken;
    }
    const res = await fetch(baseUrl + path, Object.assign({}, options, { headers }));
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = { message: text }; }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || ("HTTP " + res.status);
      throw new Error(msg);
    }
    return data;
  }

  // =====================================================================
  // UNIFIED PUBLIC API
  // =====================================================================
  const API = {
    getMode,
    getConfig,
    getSession: loadSession,

    async testConnection(customCfg) {
      const prev = getConfig();
      const target = Object.assign({}, prev, customCfg || {});
      if (target.mode === "local") {
        return { ok: true, message: "Chế độ Local Demo đang hoạt động sẵn sàng trên trình duyệt." };
      }
      if (target.mode === "supabase") {
        const baseUrl = String(target.supabaseUrl || "").replace(/\/+$/, "");
        const key = String(target.supabaseAnonKey || "").trim();
        if (!baseUrl || !key) throw new Error("Vui lòng nhập đủ Supabase URL và Anon Key.");
        const res = await fetch(baseUrl + "/rest/v1/knowledge_posts?select=id&limit=1", {
          headers: { "apikey": key, "Authorization": "Bearer " + key }
        });
        if (!res.ok) throw new Error("Không kết nối được bảng trên Supabase (HTTP " + res.status + "). Hãy kiểm tra URL/Key hoặc chạy file supabase_schema.sql.");
        return { ok: true, message: "Kết nối Supabase PostgreSQL thành công!" };
      }
      if (target.mode === "java") {
        const baseUrl = String(target.javaApiUrl || "").replace(/\/+$/, "");
        if (!baseUrl) throw new Error("Vui lòng nhập URL Java Backend (vd: http://localhost:8080/api).");
        const res = await fetch(baseUrl + "/health");
        if (!res.ok) throw new Error("Server Java phản hồi lỗi HTTP " + res.status);
        const data = await res.json();
        return { ok: true, message: "Kết nối Java Spring Boot thành công! (" + (data.engine || "Java") + ")" };
      }
      return { ok: false, message: "Chế độ không hợp lệ." };
    },

    async login(identifier, password) {
      const mode = getMode();
      const idTrim = String(identifier || "").trim();
      const pass = String(password || "");
      if (!idTrim || !pass) throw new Error("Vui lòng nhập tên đăng nhập/email và mật khẩu.");

      if (mode === "local") {
        const db = readLocalDb();
        const low = idTrim.toLowerCase();
        const user = db.users.find((u) =>
          (u.username && u.username.toLowerCase() === low) ||
          (u.student_code && u.student_code.toLowerCase() === low) ||
          (u.email && u.email.toLowerCase() === low)
        );
        if (!user || user.password !== pass) {
          throw new Error("Sai tên đăng nhập hoặc mật khẩu.");
        }
        const cls = db.classes.find((c) => c.id === user.class_id) || null;
        return saveSession({
          mode: "local",
          accessToken: "local-token-" + user.id,
          user: {
            id: user.id,
            fullName: user.full_name,
            role: user.role,
            studentCode: user.student_code,
            classId: user.class_id,
            className: cls ? cls.name : "",
            email: user.email
          }
        });
      }

      if (mode === "supabase") {
        const email = normalizeStudentEmail(idTrim);
        const auth = await sbFetch("/auth/v1/token?grant_type=password", {
          method: "POST",
          body: JSON.stringify({ email, password: pass })
        }, null);
        const tempSess = { accessToken: auth.access_token, refreshToken: auth.refresh_token };
        const profiles = await sbFetch(`/rest/v1/profiles?id=eq.${auth.user.id}&select=*,classes(id,name,join_code)`, { method: "GET" }, tempSess);
        let prof = profiles && profiles[0];
        if (!prof) {
          const meta = (auth.user && auth.user.user_metadata) || {};
          prof = {
            id: auth.user.id,
            full_name: meta.full_name || idTrim,
            role: meta.role === "teacher" ? "teacher" : "student",
            student_code: meta.student_code || idTrim.toUpperCase(),
            class_id: meta.class_id || null
          };
          await sbFetch("/rest/v1/profiles", { method: "POST", body: JSON.stringify(prof) }, tempSess);
        }
        return saveSession({
          mode: "supabase",
          accessToken: auth.access_token,
          refreshToken: auth.refresh_token,
          user: {
            id: prof.id,
            fullName: prof.full_name,
            role: prof.role,
            studentCode: prof.student_code || "",
            classId: prof.class_id || null,
            className: (prof.classes && prof.classes.name) || "",
            email: auth.user.email
          }
        });
      }

      if (mode === "java") {
        const res = await javaFetch("/auth/login", {
          method: "POST",
          body: JSON.stringify({ identifier: idTrim, password: pass })
        });
        return saveSession({
          mode: "java",
          accessToken: res.token,
          user: res.user
        });
      }
    },

    async registerStudent({ fullName, classCode, studentCode, password }) {
      const mode = getMode();
      const name = String(fullName || "").trim();
      const code = String(classCode || "").trim().toUpperCase();
      const scode = String(studentCode || "").trim().toUpperCase();
      const pass = String(password || "");
      if (!name || !code || !scode || pass.length < 4) {
        throw new Error("Vui lòng nhập đủ Họ tên, Mã lớp, Mã học sinh và Mật khẩu (>= 4 ký tự).");
      }

      if (mode === "local") {
        const db = readLocalDb();
        const cls = db.classes.find((c) => c.join_code.toUpperCase() === code);
        if (!cls) throw new Error(`Không tìm thấy lớp có mã "${code}".`);
        const dup = db.users.find((u) =>
          (u.student_code && u.student_code.toUpperCase() === scode) ||
          (u.username && u.username.toLowerCase() === scode.toLowerCase())
        );
        if (dup) throw new Error(`Mã học sinh "${scode}" đã tồn tại. Vui lòng chọn mã khác hoặc đăng nhập.`);
        const newUser = {
          id: uid("u"),
          username: scode.toLowerCase(),
          email: normalizeStudentEmail(scode),
          password: pass,
          full_name: name,
          role: "student",
          student_code: scode,
          class_id: cls.id
        };
        db.users.push(newUser);
        writeLocalDb(db);
        return saveSession({
          mode: "local",
          accessToken: "local-token-" + newUser.id,
          user: {
            id: newUser.id,
            fullName: newUser.full_name,
            role: "student",
            studentCode: newUser.student_code,
            classId: cls.id,
            className: cls.name,
            email: newUser.email
          }
        });
      }

      if (mode === "supabase") {
        const found = await sbFetch("/rest/v1/rpc/lookup_class_by_code", {
          method: "POST",
          body: JSON.stringify({ p_code: code })
        }, null);
        const cls = Array.isArray(found) ? found[0] : found;
        if (!cls || !cls.id) throw new Error(`Không tìm thấy lớp có mã "${code}".`);

        const email = normalizeStudentEmail(scode);
        const auth = await sbFetch("/auth/v1/signup", {
          method: "POST",
          body: JSON.stringify({
            email,
            password: pass,
            data: { full_name: name, role: "student", student_code: scode, class_id: cls.id }
          })
        }, null);
        if (!auth.access_token) {
          throw new Error("Tạo tài khoản thành công nhưng Supabase đang bật xác thực Email. Hãy tắt 'Confirm email' trong Supabase Auth -> Providers -> Email.");
        }
        const tempSess = { accessToken: auth.access_token, refreshToken: auth.refresh_token };
        await sbFetch("/rest/v1/profiles", {
          method: "POST",
          body: JSON.stringify({
            id: auth.user.id,
            full_name: name,
            role: "student",
            student_code: scode,
            class_id: cls.id,
            login_hint: scode
          })
        }, tempSess);

        return saveSession({
          mode: "supabase",
          accessToken: auth.access_token,
          refreshToken: auth.refresh_token,
          user: {
            id: auth.user.id,
            fullName: name,
            role: "student",
            studentCode: scode,
            classId: cls.id,
            className: cls.name,
            email
          }
        });
      }

      if (mode === "java") {
        const res = await javaFetch("/auth/register-student", {
          method: "POST",
          body: JSON.stringify({ fullName: name, classCode: code, studentCode: scode, password: pass })
        });
        return saveSession({ mode: "java", accessToken: res.token, user: res.user });
      }
    },

    async logout() {
      const mode = getMode();
      const sess = loadSession();
      if (mode === "supabase" && sess && sess.accessToken) {
        try { await sbFetch("/auth/v1/logout", { method: "POST" }); } catch (_) {}
      }
      saveSession(null);
    },

    async changeMyPassword(newPassword) {
      const pass = String(newPassword || "").trim();
      if (pass.length < 4) throw new Error("Mật khẩu mới phải có ít nhất 4 ký tự.");
      const mode = getMode();
      const sess = loadSession();
      if (!sess || !sess.user) throw new Error("Bạn chưa đăng nhập.");

      if (mode === "local") {
        const db = readLocalDb();
        const u = db.users.find((x) => x.id === sess.user.id);
        if (!u) throw new Error("Không tìm thấy tài khoản.");
        u.password = pass;
        writeLocalDb(db);
        return true;
      }

      if (mode === "supabase") {
        await sbFetch("/auth/v1/user", {
          method: "PUT",
          body: JSON.stringify({ password: pass })
        });
        return true;
      }

      if (mode === "java") {
        await javaFetch("/auth/password", {
          method: "PATCH",
          body: JSON.stringify({ password: pass })
        });
        return true;
      }
    },

    async fetchWorkspaceData() {
      const mode = getMode();
      const sess = loadSession();

      if (mode === "local") {
        const db = readLocalDb();
        const isTeacher = sess && sess.user && sess.user.role === "teacher";
        const myClassId = sess && sess.user ? sess.user.classId : null;
        const assignments = db.assignments.filter((a) =>
          isTeacher || (a.is_published && (!a.class_id || !sess || a.class_id === myClassId))
        );
        const mySubmissions = sess
          ? db.submissions.filter((s) => s.user_id === sess.user.id)
          : [];
        const kbReads = (sess && db.knowledge_reads[sess.user.id]) || {};
        return {
          assignments,
          knowledgePosts: db.knowledge_posts.filter((k) => isTeacher || k.is_published),
          mySubmissions,
          kbReads
        };
      }

      if (mode === "supabase") {
        const kbPosts = await sbFetch("/rest/v1/knowledge_posts?is_published=eq.true&order=num.asc,created_at.asc", { method: "GET" });
        if (!sess || !sess.user) {
          return { assignments: [], knowledgePosts: kbPosts || [], mySubmissions: [], kbReads: {} };
        }
        const [assignments, mySubmissions, reads] = await Promise.all([
          sbFetch("/rest/v1/assignments?order=created_at.desc", { method: "GET" }),
          sbFetch(`/rest/v1/submissions?user_id=eq.${sess.user.id}&order=submitted_at.desc`, { method: "GET" }),
          sbFetch(`/rest/v1/knowledge_reads?user_id=eq.${sess.user.id}`, { method: "GET" })
        ]);
        const kbReads = {};
        (reads || []).forEach((r) => { kbReads[r.kb_id] = true; });
        return {
          assignments: assignments || [],
          knowledgePosts: kbPosts || [],
          mySubmissions: mySubmissions || [],
          kbReads
        };
      }

      if (mode === "java") {
        return await javaFetch("/workspace", { method: "GET" });
      }
    },

    async submitAttempt(payload) {
      const mode = getMode();
      const sess = loadSession();
      if (!sess || !sess.user) return null;

      if (mode === "local") {
        const db = readLocalDb();
        const idx = db.submissions.findIndex((s) => s.user_id === sess.user.id && s.unit_id === payload.unitId);
        const row = {
          id: idx >= 0 ? db.submissions[idx].id : uid("sub"),
          user_id: sess.user.id,
          unit_id: payload.unitId,
          unit_title: payload.unitTitle,
          unit_kind: payload.unitKind,
          assignment_id: payload.assignmentId || null,
          score_10: payload.score10,
          correct_count: payload.correct,
          total_count: payload.total,
          wrong_ids: payload.wrongIds || [],
          answers: payload.answers || {},
          elapsed_sec: payload.elapsedSec || 0,
          submitted_at: new Date().toISOString()
        };
        if (idx >= 0) db.submissions[idx] = row;
        else db.submissions.unshift(row);
        writeLocalDb(db);
        return row;
      }

      if (mode === "supabase") {
        const row = {
          user_id: sess.user.id,
          unit_id: payload.unitId,
          unit_title: payload.unitTitle,
          unit_kind: payload.unitKind || "exam",
          assignment_id: payload.assignmentId || null,
          score_10: payload.score10,
          correct_count: payload.correct,
          total_count: payload.total,
          wrong_ids: payload.wrongIds || [],
          answers: payload.answers || {},
          elapsed_sec: payload.elapsedSec || 0,
          submitted_at: new Date().toISOString()
        };
        return await sbFetch("/rest/v1/submissions?on_conflict=user_id,unit_id", {
          method: "POST",
          headers: { "Prefer": "resolution=merge-duplicates,return=representation" },
          body: JSON.stringify(row)
        });
      }

      if (mode === "java") {
        return await javaFetch("/submissions", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
    },

    async markKnowledgeRead(kbId, done) {
      const mode = getMode();
      const sess = loadSession();
      if (!sess || !sess.user) return;

      if (mode === "local") {
        const db = readLocalDb();
        if (!db.knowledge_reads[sess.user.id]) db.knowledge_reads[sess.user.id] = {};
        if (done) db.knowledge_reads[sess.user.id][kbId] = true;
        else delete db.knowledge_reads[sess.user.id][kbId];
        writeLocalDb(db);
        return;
      }

      if (mode === "supabase") {
        if (done) {
          await sbFetch("/rest/v1/knowledge_reads?on_conflict=user_id,kb_id", {
            method: "POST",
            headers: { "Prefer": "resolution=merge-duplicates" },
            body: JSON.stringify({ user_id: sess.user.id, kb_id: kbId })
          });
        } else {
          await sbFetch(`/rest/v1/knowledge_reads?user_id=eq.${sess.user.id}&kb_id=eq.${encodeURIComponent(kbId)}`, {
            method: "DELETE"
          });
        }
        return;
      }

      if (mode === "java") {
        await javaFetch("/knowledge/read", {
          method: "POST",
          body: JSON.stringify({ kbId, done })
        });
      }
    },

    // ==================== TEACHER MANAGEMENT APIs ====================
    async teacherGetDashboard() {
      const mode = getMode();
      if (mode === "local") {
        const db = readLocalDb();
        return {
          classes: db.classes,
          students: db.users.filter((u) => u.role === "student"),
          submissions: db.submissions,
          assignments: db.assignments,
          knowledgePosts: db.knowledge_posts
        };
      }

      if (mode === "supabase") {
        const [classes, students, submissions, assignments, knowledgePosts] = await Promise.all([
          sbFetch("/rest/v1/classes?order=created_at.desc", { method: "GET" }),
          sbFetch("/rest/v1/profiles?role=eq.student&order=created_at.desc", { method: "GET" }),
          sbFetch("/rest/v1/submissions?order=submitted_at.desc", { method: "GET" }),
          sbFetch("/rest/v1/assignments?order=created_at.desc", { method: "GET" }),
          sbFetch("/rest/v1/knowledge_posts?order=num.asc,created_at.desc", { method: "GET" })
        ]);
        return {
          classes: classes || [],
          students: students || [],
          submissions: submissions || [],
          assignments: assignments || [],
          knowledgePosts: knowledgePosts || []
        };
      }

      if (mode === "java") {
        return await javaFetch("/teacher/dashboard", { method: "GET" });
      }
    },

    async teacherCreateClass({ name, joinCode }) {
      const mode = getMode();
      const sess = loadSession();
      const cleanName = String(name || "").trim();
      const cleanCode = String(joinCode || "").trim().toUpperCase();
      if (!cleanName || !cleanCode) throw new Error("Vui lòng nhập Tên lớp và Mã lớp.");

      if (mode === "local") {
        const db = readLocalDb();
        if (db.classes.some((c) => c.join_code.toUpperCase() === cleanCode)) {
          throw new Error(`Mã lớp "${cleanCode}" đã tồn tại.`);
        }
        const cls = { id: uid("cls"), name: cleanName, join_code: cleanCode, teacher_id: sess.user.id, created_at: new Date().toISOString() };
        db.classes.unshift(cls);
        writeLocalDb(db);
        return cls;
      }

      if (mode === "supabase") {
        const res = await sbFetch("/rest/v1/classes", {
          method: "POST",
          headers: { "Prefer": "return=representation" },
          body: JSON.stringify({ name: cleanName, join_code: cleanCode, teacher_id: sess.user.id })
        });
        return Array.isArray(res) ? res[0] : res;
      }

      if (mode === "java") {
        return await javaFetch("/teacher/classes", {
          method: "POST",
          body: JSON.stringify({ name: cleanName, joinCode: cleanCode })
        });
      }
    },

    async teacherDeleteClass(classId) {
      const mode = getMode();
      if (mode === "local") {
        const db = readLocalDb();
        db.classes = db.classes.filter((c) => c.id !== classId);
        db.users.forEach((u) => { if (u.class_id === classId) u.class_id = null; });
        writeLocalDb(db);
        return;
      }
      if (mode === "supabase") {
        await sbFetch(`/rest/v1/classes?id=eq.${classId}`, { method: "DELETE" });
        return;
      }
      if (mode === "java") {
        await javaFetch(`/teacher/classes/${classId}`, { method: "DELETE" });
      }
    },

    async teacherAddStudentsBatch({ classId, students }) {
      const mode = getMode();
      if (!Array.isArray(students) || !students.length) throw new Error("Danh sách học sinh trống.");

      if (mode === "local") {
        const db = readLocalDb();
        const created = [];
        students.forEach((st) => {
          const code = String(st.studentCode || "").trim().toUpperCase();
          const name = String(st.fullName || "").trim();
          const pass = String(st.password || "123456");
          if (!code || !name) return;
          if (db.users.some((u) => u.student_code && u.student_code.toUpperCase() === code)) return;
          const u = {
            id: uid("u"),
            username: code.toLowerCase(),
            email: normalizeStudentEmail(code),
            password: pass,
            full_name: name,
            role: "student",
            student_code: code,
            class_id: classId || null
          };
          db.users.push(u);
          created.push(u);
        });
        writeLocalDb(db);
        return created;
      }

      if (mode === "supabase") {
        const created = [];
        for (const st of students) {
          const code = String(st.studentCode || "").trim().toUpperCase();
          const name = String(st.fullName || "").trim();
          const pass = String(st.password || "123456");
          if (!code || !name) continue;
          const email = normalizeStudentEmail(code);
          const auth = await sbFetch("/auth/v1/signup", {
            method: "POST",
            body: JSON.stringify({
              email,
              password: pass,
              data: { full_name: name, role: "student", student_code: code, class_id: classId || null }
            })
          }, null);
          if (auth && auth.user && auth.access_token) {
            const tempSess = { accessToken: auth.access_token };
            await sbFetch("/rest/v1/profiles", {
              method: "POST",
              body: JSON.stringify({
                id: auth.user.id,
                full_name: name,
                role: "student",
                student_code: code,
                class_id: classId || null,
                login_hint: code
              })
            }, tempSess);
            created.push({ id: auth.user.id, full_name: name, student_code: code });
          }
        }
        return created;
      }

      if (mode === "java") {
        return await javaFetch("/teacher/students/batch", {
          method: "POST",
          body: JSON.stringify({ classId, students })
        });
      }
    },

    async teacherDeleteStudent(studentId) {
      const mode = getMode();
      if (mode === "local") {
        const db = readLocalDb();
        db.users = db.users.filter((u) => u.id !== studentId);
        db.submissions = db.submissions.filter((s) => s.user_id !== studentId);
        writeLocalDb(db);
        return;
      }
      if (mode === "supabase") {
        await sbFetch(`/rest/v1/profiles?id=eq.${studentId}`, { method: "DELETE" });
        return;
      }
      if (mode === "java") {
        await javaFetch(`/teacher/students/${studentId}`, { method: "DELETE" });
      }
    },

    async teacherResetStudentPassword(studentId, newPassword) {
      const mode = getMode();
      const pass = String(newPassword || "").trim();
      if (pass.length < 4) throw new Error("Mật khẩu mới phải từ 4 ký tự trở lên.");
      if (mode === "local") {
        const db = readLocalDb();
        const u = db.users.find((x) => x.id === studentId);
        if (!u) throw new Error("Không tìm thấy học sinh.");
        u.password = pass;
        writeLocalDb(db);
        return true;
      }
      if (mode === "java") {
        await javaFetch(`/teacher/students/${studentId}/password`, {
          method: "PATCH",
          body: JSON.stringify({ password: pass })
        });
        return true;
      }
      throw new Error("Với Supabase gói Free, giáo viên tạo lại mã mới hoặc học sinh dùng chức năng đặt lại mật khẩu qua Dashboard Supabase Auth.");
    },

    async teacherSaveAssignment(assignment) {
      const mode = getMode();
      const sess = loadSession();
      if (mode === "local") {
        const db = readLocalDb();
        const isEdit = assignment.id && db.assignments.some((a) => a.id === assignment.id);
        const row = Object.assign({
          id: isEdit ? assignment.id : uid("hw"),
          kind: "homework",
          is_published: true,
          passages: [],
          questions: [],
          created_by: sess.user.id,
          created_at: new Date().toISOString()
        }, assignment);
        if (isEdit) {
          db.assignments = db.assignments.map((a) => (a.id === row.id ? row : a));
        } else {
          db.assignments.unshift(row);
        }
        writeLocalDb(db);
        return row;
      }

      if (mode === "supabase") {
        const row = {
          title: assignment.title,
          kind: assignment.kind || "homework",
          description: assignment.description || "",
          class_id: assignment.class_id || null,
          time_limit_sec: Number(assignment.time_limit_sec || 0),
          due_at: assignment.due_at || null,
          is_published: assignment.is_published !== false,
          passages: assignment.passages || [],
          questions: assignment.questions || [],
          created_by: sess.user.id
        };
        if (assignment.id) {
          const res = await sbFetch(`/rest/v1/assignments?id=eq.${assignment.id}`, {
            method: "PATCH",
            headers: { "Prefer": "return=representation" },
            body: JSON.stringify(row)
          });
          return Array.isArray(res) ? res[0] : res;
        }
        const res = await sbFetch("/rest/v1/assignments", {
          method: "POST",
          headers: { "Prefer": "return=representation" },
          body: JSON.stringify(row)
        });
        return Array.isArray(res) ? res[0] : res;
      }

      if (mode === "java") {
        return await javaFetch("/teacher/assignments", {
          method: "POST",
          body: JSON.stringify(assignment)
        });
      }
    },

    async teacherDeleteAssignment(id) {
      const mode = getMode();
      if (mode === "local") {
        const db = readLocalDb();
        db.assignments = db.assignments.filter((a) => a.id !== id);
        writeLocalDb(db);
        return;
      }
      if (mode === "supabase") {
        await sbFetch(`/rest/v1/assignments?id=eq.${id}`, { method: "DELETE" });
        return;
      }
      if (mode === "java") {
        await javaFetch(`/teacher/assignments/${id}`, { method: "DELETE" });
      }
    },

    async teacherSaveKnowledge(post) {
      const mode = getMode();
      const sess = loadSession();
      if (mode === "local") {
        const db = readLocalDb();
        const isEdit = post.id && db.knowledge_posts.some((k) => k.id === post.id);
        const row = Object.assign({
          id: isEdit ? post.id : uid("kt-cloud"),
          num: db.knowledge_posts.length + 2,
          date_label: new Date().toLocaleDateString("vi-VN"),
          is_published: true,
          created_by: sess.user.id,
          created_at: new Date().toISOString()
        }, post);
        if (isEdit) db.knowledge_posts = db.knowledge_posts.map((k) => (k.id === row.id ? row : k));
        else db.knowledge_posts.push(row);
        writeLocalDb(db);
        return row;
      }

      if (mode === "supabase") {
        const row = {
          num: Number(post.num || 2),
          date_label: post.date_label || new Date().toLocaleDateString("vi-VN"),
          tag: post.tag || "Kiến thức trọng tâm",
          title: post.title,
          summary: post.summary || "",
          sections: post.sections || [],
          is_published: post.is_published !== false,
          created_by: sess.user.id
        };
        if (post.id) {
          const res = await sbFetch(`/rest/v1/knowledge_posts?id=eq.${post.id}`, {
            method: "PATCH",
            headers: { "Prefer": "return=representation" },
            body: JSON.stringify(row)
          });
          return Array.isArray(res) ? res[0] : res;
        }
        const res = await sbFetch("/rest/v1/knowledge_posts", {
          method: "POST",
          headers: { "Prefer": "return=representation" },
          body: JSON.stringify(row)
        });
        return Array.isArray(res) ? res[0] : res;
      }

      if (mode === "java") {
        return await javaFetch("/teacher/knowledge", {
          method: "POST",
          body: JSON.stringify(post)
        });
      }
    },

    async teacherDeleteKnowledge(id) {
      const mode = getMode();
      if (mode === "local") {
        const db = readLocalDb();
        db.knowledge_posts = db.knowledge_posts.filter((k) => k.id !== id);
        writeLocalDb(db);
        return;
      }
      if (mode === "supabase") {
        await sbFetch(`/rest/v1/knowledge_posts?id=eq.${id}`, { method: "DELETE" });
        return;
      }
      if (mode === "java") {
        await javaFetch(`/teacher/knowledge/${id}`, { method: "DELETE" });
      }
    }
  };

  window.QNCloudAPI = API;
})();
