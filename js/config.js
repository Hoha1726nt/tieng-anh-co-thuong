// =====================================================================
// CẤU HÌNH KẾT NỐI SERVER MIỄN PHÍ — TIẾNG ANH CÔ THƯƠNG
// Hỗ trợ 3 chế độ:
//   1. "local"    : Dùng thử ngay trên máy (không cần cấu hình server)
//   2. "supabase" : JavaScript + Supabase Free Tier (Khuyên dùng - 100% Free, 0s chờ)
//   3. "java"     : Java Spring Boot Backend phụ (Render/Koyeb Free + PostgreSQL/H2)
// =====================================================================
(function () {
  "use strict";

  const CONFIG_OVERRIDE_KEY = "qn10_cloud_config_v1";

  const DEFAULT_CONFIG = {
    mode: "supabase", // "local" | "supabase" | "java"
    supabaseUrl: "https://hwvqatkqxhfhzpcbdbam.supabase.co",
    supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3dnFhdGtxeGhmaHpwY2JkYmFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwOTkzOTcsImV4cCI6MjExMjY3NTM5N30.I0Yy6s7pyO0bxvAHcw7MjW7OY3J_vl5K1-CNLh-ykiA",
    javaApiUrl: "http://localhost:8080/api",
    teacherEmailHint: "cothuong@edu.vn"
  };

  function loadCloudConfig() {
    let saved = {};
    try {
      const raw = localStorage.getItem(CONFIG_OVERRIDE_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (_) {}
    return Object.assign({}, DEFAULT_CONFIG, saved);
  }

  function saveCloudConfig(next) {
    const merged = Object.assign({}, loadCloudConfig(), next || {});
    try {
      localStorage.setItem(CONFIG_OVERRIDE_KEY, JSON.stringify(merged));
    } catch (_) {}
    window.QN_CLOUD_CONFIG = merged;
    return merged;
  }

  window.QN_CLOUD_CONFIG = loadCloudConfig();
  window.saveCloudConfig = saveCloudConfig;
  window.loadCloudConfig = loadCloudConfig;
})();
