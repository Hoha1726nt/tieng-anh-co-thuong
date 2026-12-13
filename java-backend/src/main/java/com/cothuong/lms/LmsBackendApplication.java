package com.cothuong.lms;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.persistence.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

/**
 * MÃ NGUỒN PHỤ BACKEND JAVA (SPRING BOOT 2.7 — TƯƠNG THÍCH JAVA 8+)
 * Hỗ trợ đầy đủ: Đăng nhập Giáo viên/Học sinh, Quản lý lớp, Chấm/Lưu điểm,
 * Up bài tập & Kiến thức mới, tương thích 100% với js/cloud_api.js.
 */
@SpringBootApplication
public class LmsBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(LmsBackendApplication.class, args);
    }

    @Bean
    public WebMvcConfigurer corsConfigurer() {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                        .allowedOriginPatterns("*")
                        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                        .allowedHeaders("*");
            }
        };
    }

    @Bean
    public CommandLineRunner seedInitialData(
            ClassroomRepository classRepo,
            AppUserRepository userRepo,
            PasswordHelper passwordHelper
    ) {
        return args -> {
            if (userRepo.count() == 0) {
                AppUser teacher = new AppUser();
                teacher.id = "u-teacher";
                teacher.fullName = "Cô Thương";
                teacher.role = "teacher";
                teacher.studentCode = "GV";
                teacher.username = "cothuong";
                teacher.email = "cothuong@qn10.edu.vn";
                teacher.passwordHash = passwordHelper.hash("123456");
                teacher.createdAt = Instant.now().toString();
                userRepo.save(teacher);
            }
        };
    }

    // ==================== JPA ENTITIES ====================
    @Entity
    @Table(name = "lms_classes")
    public static class Classroom {
        @Id
        public String id;
        public String name;
        @Column(name = "join_code", unique = true)
        public String joinCode;
        @Column(name = "teacher_id")
        public String teacherId;
        @Column(name = "created_at")
        public String createdAt;
    }

    @Entity
    @Table(name = "lms_users")
    public static class AppUser {
        @Id
        public String id;
        @Column(name = "full_name")
        public String fullName;
        public String role;
        @Column(name = "student_code", unique = true)
        public String studentCode;
        @Column(unique = true)
        public String username;
        @Column(unique = true)
        public String email;
        @Column(name = "class_id")
        public String classId;
        @Column(name = "password_hash")
        public String passwordHash;
        @Column(name = "created_at")
        public String createdAt;
    }

    @Entity
    @Table(name = "lms_assignments")
    public static class AssignmentEntity {
        @Id
        public String id;
        public String title;
        public String kind;
        @Column(length = 2000)
        public String description;
        @Column(name = "class_id")
        public String classId;
        @Column(name = "time_limit_sec")
        public Integer timeLimitSec;
        @Column(name = "due_at")
        public String dueAt;
        @Column(name = "is_published")
        public Boolean isPublished;
        @Lob
        public String passagesJson;
        @Lob
        public String questionsJson;
        @Column(name = "created_by")
        public String createdBy;
        @Column(name = "created_at")
        public String createdAt;
    }

    @Entity
    @Table(name = "lms_submissions")
    public static class SubmissionEntity {
        @Id
        public String id;
        @Column(name = "user_id")
        public String userId;
        @Column(name = "unit_id")
        public String unitId;
        @Column(name = "unit_title")
        public String unitTitle;
        @Column(name = "unit_kind")
        public String unitKind;
        @Column(name = "assignment_id")
        public String assignmentId;
        @Column(name = "score_10")
        public Double score10;
        @Column(name = "correct_count")
        public Integer correctCount;
        @Column(name = "total_count")
        public Integer totalCount;
        @Lob
        public String wrongIdsJson;
        @Lob
        public String answersJson;
        @Column(name = "elapsed_sec")
        public Integer elapsedSec;
        @Column(name = "submitted_at")
        public String submittedAt;
    }

    @Entity
    @Table(name = "lms_knowledge_posts")
    public static class KnowledgeEntity {
        @Id
        public String id;
        public Integer num;
        @Column(name = "date_label")
        public String dateLabel;
        public String tag;
        public String title;
        @Column(length = 2000)
        public String summary;
        @Lob
        public String sectionsJson;
        @Column(name = "is_published")
        public Boolean isPublished;
        @Column(name = "created_at")
        public String createdAt;
    }

    @Entity
    @Table(name = "lms_knowledge_reads")
    public static class KnowledgeReadEntity {
        @Id
        public String id; // userId + "::" + kbId
        @Column(name = "user_id")
        public String userId;
        @Column(name = "kb_id")
        public String kbId;
    }

    // ==================== REPOSITORIES ====================
    public interface ClassroomRepository extends JpaRepository<Classroom, String> {
        Optional<Classroom> findByJoinCodeIgnoreCase(String joinCode);
    }

    public interface AppUserRepository extends JpaRepository<AppUser, String> {
        Optional<AppUser> findByUsernameIgnoreCase(String username);
        Optional<AppUser> findByStudentCodeIgnoreCase(String studentCode);
        Optional<AppUser> findByEmailIgnoreCase(String email);
        List<AppUser> findByRole(String role);
    }

    public interface AssignmentRepository extends JpaRepository<AssignmentEntity, String> {}

    public interface SubmissionRepository extends JpaRepository<SubmissionEntity, String> {
        List<SubmissionEntity> findByUserIdOrderBySubmittedAtDesc(String userId);
        Optional<SubmissionEntity> findByUserIdAndUnitId(String userId, String unitId);
        void deleteByUserId(String userId);
    }

    public interface KnowledgeRepository extends JpaRepository<KnowledgeEntity, String> {}

    public interface KnowledgeReadRepository extends JpaRepository<KnowledgeReadEntity, String> {
        List<KnowledgeReadEntity> findByUserId(String userId);
    }

    // ==================== SECURITY HELPERS ====================
    @Component
    public static class PasswordHelper {
        private final SecureRandom random = new SecureRandom();

        public String hash(String raw) {
            try {
                byte[] salt = new byte[12];
                random.nextBytes(salt);
                String saltHex = Base64.getEncoder().encodeToString(salt);
                return saltHex + ":" + sha256(saltHex + ":" + raw);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }

        public boolean matches(String raw, String stored) {
            if (stored == null || !stored.contains(":")) return false;
            String[] parts = stored.split(":", 2);
            return sha256(parts[0] + ":" + raw).equals(parts[1]);
        }

        private String sha256(String input) {
            try {
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
                return Base64.getEncoder().encodeToString(digest);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }
    }

    @Component
    public static class TokenService {
        @Value("${lms.token.secret}")
        private String secret;

        public String issueToken(AppUser user) {
            long exp = Instant.now().plusSeconds(86400L * 14).getEpochSecond();
            String payload = user.id + "|" + user.role + "|" + exp;
            String b64 = Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
            return b64 + "." + sign(b64);
        }

        public String verifyAndGetUserId(String authHeader) {
            if (authHeader == null || !authHeader.startsWith("Bearer ")) return null;
            String token = authHeader.substring(7).trim();
            int dot = token.indexOf('.');
            if (dot <= 0) return null;
            String b64 = token.substring(0, dot);
            String sig = token.substring(dot + 1);
            if (!MessageDigest.isEqual(sign(b64).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) {
                return null;
            }
            String payload = new String(Base64.getUrlDecoder().decode(b64), StandardCharsets.UTF_8);
            String[] parts = payload.split("\\|");
            if (parts.length < 3) return null;
            long exp = Long.parseLong(parts[2]);
            if (Instant.now().getEpochSecond() > exp) return null;
            return parts[0];
        }

        private String sign(String data) {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
                return Base64.getUrlEncoder().withoutPadding()
                        .encodeToString(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }
    }

    // ==================== REST API CONTROLLER ====================
    @RestController
    @RequestMapping("/api")
    public static class LmsController {
        private final ClassroomRepository classRepo;
        private final AppUserRepository userRepo;
        private final AssignmentRepository assignRepo;
        private final SubmissionRepository subRepo;
        private final KnowledgeRepository kbRepo;
        private final KnowledgeReadRepository kbReadRepo;
        private final PasswordHelper passwordHelper;
        private final TokenService tokenService;
        private final ObjectMapper mapper = new ObjectMapper();

        public LmsController(
                ClassroomRepository classRepo,
                AppUserRepository userRepo,
                AssignmentRepository assignRepo,
                SubmissionRepository subRepo,
                KnowledgeRepository kbRepo,
                KnowledgeReadRepository kbReadRepo,
                PasswordHelper passwordHelper,
                TokenService tokenService
        ) {
            this.classRepo = classRepo;
            this.userRepo = userRepo;
            this.assignRepo = assignRepo;
            this.subRepo = subRepo;
            this.kbRepo = kbRepo;
            this.kbReadRepo = kbReadRepo;
            this.passwordHelper = passwordHelper;
            this.tokenService = tokenService;
        }

        @GetMapping("/health")
        public Map<String, Object> health() {
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("ok", true);
            res.put("engine", "Java " + System.getProperty("java.version") + " + Spring Boot");
            return res;
        }

        @PatchMapping("/auth/password")
        public ResponseEntity<?> changeOwnPassword(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, String> body
        ) {
            AppUser current = resolveUser(auth);
            if (current == null) return err(HttpStatus.UNAUTHORIZED, "Chưa đăng nhập.");
            String pass = trimStr(body.get("password"));
            if (pass.length() < 4) return err(HttpStatus.BAD_REQUEST, "Mật khẩu phải có ít nhất 4 ký tự.");
            current.passwordHash = passwordHelper.hash(pass);
            userRepo.save(current);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        @PostMapping("/auth/login")
        public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
            String id = trimStr(body.get("identifier"));
            String pass = body.get("password");
            if (id.isEmpty() || pass == null) {
                return err(HttpStatus.BAD_REQUEST, "Vui lòng nhập đủ tên đăng nhập và mật khẩu.");
            }
            Optional<AppUser> opt = userRepo.findByUsernameIgnoreCase(id);
            if (!opt.isPresent()) opt = userRepo.findByStudentCodeIgnoreCase(id);
            if (!opt.isPresent()) opt = userRepo.findByEmailIgnoreCase(id);
            if (!opt.isPresent() || !passwordHelper.matches(pass, opt.get().passwordHash)) {
                return err(HttpStatus.UNAUTHORIZED, "Sai tên đăng nhập hoặc mật khẩu.");
            }
            AppUser u = opt.get();
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("token", tokenService.issueToken(u));
            res.put("user", toUserDto(u));
            return ResponseEntity.ok(res);
        }

        @PostMapping("/auth/register-student")
        public ResponseEntity<?> registerStudent(@RequestBody Map<String, String> body) {
            String fullName = trimStr(body.get("fullName"));
            String classCode = trimStr(body.get("classCode")).toUpperCase();
            String studentCode = trimStr(body.get("studentCode")).toUpperCase();
            String pass = body.get("password");
            if (fullName.isEmpty() || classCode.isEmpty() || studentCode.isEmpty() || pass == null || pass.length() < 4) {
                return err(HttpStatus.BAD_REQUEST, "Vui lòng nhập đủ Họ tên, Mã lớp, Mã HS và Mật khẩu (>= 4 ký tự).");
            }
            Optional<Classroom> clsOpt = classRepo.findByJoinCodeIgnoreCase(classCode);
            if (!clsOpt.isPresent()) {
                return err(HttpStatus.BAD_REQUEST, "Không tìm thấy lớp có mã: " + classCode);
            }
            if (userRepo.findByStudentCodeIgnoreCase(studentCode).isPresent()
                    || userRepo.findByUsernameIgnoreCase(studentCode).isPresent()) {
                return err(HttpStatus.CONFLICT, "Mã học sinh đã tồn tại.");
            }
            AppUser u = new AppUser();
            u.id = "u-" + UUID.randomUUID().toString().substring(0, 8);
            u.fullName = fullName;
            u.role = "student";
            u.studentCode = studentCode;
            u.username = studentCode.toLowerCase();
            u.email = u.username + "@edu.vn";
            u.classId = clsOpt.get().id;
            u.passwordHash = passwordHelper.hash(pass);
            u.createdAt = Instant.now().toString();
            userRepo.save(u);

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("token", tokenService.issueToken(u));
            res.put("user", toUserDto(u));
            return ResponseEntity.ok(res);
        }

        @GetMapping("/workspace")
        public Map<String, Object> workspace(@RequestHeader(value = "Authorization", required = false) String auth) {
            AppUser current = resolveUser(auth);
            boolean isTeacher = current != null && "teacher".equals(current.role);

            List<Map<String, Object>> assigns = new ArrayList<>();
            for (AssignmentEntity a : assignRepo.findAll()) {
                boolean pub = Boolean.TRUE.equals(a.isPublished);
                boolean classOk = a.classId == null || a.classId.trim().isEmpty()
                        || (current != null && a.classId.equals(current.classId));
                if (isTeacher || (pub && classOk)) {
                    assigns.add(toAssignmentMap(a));
                }
            }

            List<Map<String, Object>> kbs = new ArrayList<>();
            for (KnowledgeEntity k : kbRepo.findAll()) {
                if (isTeacher || Boolean.TRUE.equals(k.isPublished)) {
                    kbs.add(toKnowledgeMap(k));
                }
            }

            List<Map<String, Object>> mySubs = new ArrayList<>();
            Map<String, Boolean> reads = new LinkedHashMap<>();
            if (current != null) {
                for (SubmissionEntity s : subRepo.findByUserIdOrderBySubmittedAtDesc(current.id)) {
                    mySubs.add(toSubmissionMap(s));
                }
                for (KnowledgeReadEntity r : kbReadRepo.findByUserId(current.id)) {
                    reads.put(r.kbId, true);
                }
            }

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("assignments", assigns);
            out.put("knowledgePosts", kbs);
            out.put("mySubmissions", mySubs);
            out.put("kbReads", reads);
            return out;
        }

        @PostMapping("/submissions")
        public ResponseEntity<?> submitAttempt(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, Object> body
        ) {
            AppUser current = resolveUser(auth);
            if (current == null) return err(HttpStatus.UNAUTHORIZED, "Chưa đăng nhập.");

            String unitId = String.valueOf(body.get("unitId"));
            SubmissionEntity sub = subRepo.findByUserIdAndUnitId(current.id, unitId)
                    .orElseGet(SubmissionEntity::new);
            if (sub.id == null) sub.id = "sub-" + UUID.randomUUID().toString().substring(0, 8);
            sub.userId = current.id;
            sub.unitId = unitId;
            sub.unitTitle = String.valueOf(body.getOrDefault("unitTitle", unitId));
            sub.unitKind = String.valueOf(body.getOrDefault("unitKind", "exam"));
            sub.assignmentId = body.get("assignmentId") == null ? null : String.valueOf(body.get("assignmentId"));
            sub.score10 = toDouble(body.get("score10"), 0.0);
            sub.correctCount = toInt(body.get("correct"), 0);
            sub.totalCount = toInt(body.get("total"), 0);
            sub.elapsedSec = toInt(body.get("elapsedSec"), 0);
            sub.wrongIdsJson = writeJson(body.get("wrongIds"), "[]");
            sub.answersJson = writeJson(body.get("answers"), "{}");
            sub.submittedAt = Instant.now().toString();
            subRepo.save(sub);

            return ResponseEntity.ok(toSubmissionMap(sub));
        }

        @PostMapping("/knowledge/read")
        public ResponseEntity<?> markKnowledgeRead(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, Object> body
        ) {
            AppUser current = resolveUser(auth);
            if (current == null) return err(HttpStatus.UNAUTHORIZED, "Chưa đăng nhập.");
            String kbId = String.valueOf(body.get("kbId"));
            boolean done = Boolean.TRUE.equals(body.get("done"));
            String key = current.id + "::" + kbId;
            if (done) {
                KnowledgeReadEntity r = new KnowledgeReadEntity();
                r.id = key;
                r.userId = current.id;
                r.kbId = kbId;
                kbReadRepo.save(r);
            } else {
                kbReadRepo.deleteById(key);
            }
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        // ==================== TEACHER ENDPOINTS ====================
        @GetMapping("/teacher/dashboard")
        public ResponseEntity<?> teacherDashboard(@RequestHeader(value = "Authorization", required = false) String auth) {
            AppUser teacher = requireTeacher(auth);
            if (teacher == null) return err(HttpStatus.FORBIDDEN, "Chỉ giáo viên mới có quyền truy cập.");

            List<Map<String, Object>> classes = new ArrayList<>();
            for (Classroom c : classRepo.findAll()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", c.id);
                m.put("name", c.name);
                m.put("join_code", c.joinCode);
                m.put("created_at", c.createdAt);
                classes.add(m);
            }

            List<Map<String, Object>> students = new ArrayList<>();
            for (AppUser s : userRepo.findByRole("student")) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", s.id);
                m.put("full_name", s.fullName);
                m.put("student_code", s.studentCode);
                m.put("class_id", s.classId);
                m.put("email", s.email);
                m.put("created_at", s.createdAt);
                students.add(m);
            }

            List<Map<String, Object>> subs = new ArrayList<>();
            for (SubmissionEntity s : subRepo.findAll()) subs.add(toSubmissionMap(s));

            List<Map<String, Object>> assigns = new ArrayList<>();
            for (AssignmentEntity a : assignRepo.findAll()) assigns.add(toAssignmentMap(a));

            List<Map<String, Object>> kbs = new ArrayList<>();
            for (KnowledgeEntity k : kbRepo.findAll()) kbs.add(toKnowledgeMap(k));

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("classes", classes);
            out.put("students", students);
            out.put("submissions", subs);
            out.put("assignments", assigns);
            out.put("knowledgePosts", kbs);
            return ResponseEntity.ok(out);
        }

        @PostMapping("/teacher/classes")
        public ResponseEntity<?> createClass(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, String> body
        ) {
            AppUser teacher = requireTeacher(auth);
            if (teacher == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            String name = trimStr(body.get("name"));
            String code = trimStr(body.get("joinCode")).toUpperCase();
            if (name.isEmpty() || code.isEmpty()) return err(HttpStatus.BAD_REQUEST, "Thiếu tên lớp hoặc mã lớp.");
            if (classRepo.findByJoinCodeIgnoreCase(code).isPresent()) {
                return err(HttpStatus.CONFLICT, "Mã lớp đã tồn tại.");
            }
            Classroom c = new Classroom();
            c.id = "cls-" + UUID.randomUUID().toString().substring(0, 8);
            c.name = name;
            c.joinCode = code;
            c.teacherId = teacher.id;
            c.createdAt = Instant.now().toString();
            classRepo.save(c);
            return ResponseEntity.ok(c);
        }

        @DeleteMapping("/teacher/classes/{id}")
        @Transactional
        public ResponseEntity<?> deleteClass(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @PathVariable String id
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            for (AppUser s : userRepo.findByRole("student")) {
                if (id.equals(s.classId)) {
                    s.classId = null;
                    userRepo.save(s);
                }
            }
            classRepo.deleteById(id);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        @PostMapping("/teacher/students/batch")
        @SuppressWarnings("unchecked")
        public ResponseEntity<?> addStudentsBatch(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, Object> body
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            String classId = body.get("classId") == null ? null : String.valueOf(body.get("classId"));
            List<Map<String, Object>> list = (List<Map<String, Object>>) body.get("students");
            List<Map<String, Object>> created = new ArrayList<>();
            if (list != null) {
                for (Map<String, Object> item : list) {
                    String code = trimStr((String) item.get("studentCode")).toUpperCase();
                    String name = trimStr((String) item.get("fullName"));
                    String pass = trimStr((String) item.get("password"));
                    if (pass.isEmpty()) pass = "123456";
                    if (code.isEmpty() || name.isEmpty()) continue;
                    if (userRepo.findByStudentCodeIgnoreCase(code).isPresent()) continue;

                    AppUser u = new AppUser();
                    u.id = "u-" + UUID.randomUUID().toString().substring(0, 8);
                    u.fullName = name;
                    u.role = "student";
                    u.studentCode = code;
                    u.username = code.toLowerCase();
                    u.email = u.username + "@edu.vn";
                    u.classId = (classId == null || classId.isEmpty()) ? null : classId;
                    u.passwordHash = passwordHelper.hash(pass);
                    u.createdAt = Instant.now().toString();
                    userRepo.save(u);
                    created.add(toUserDto(u));
                }
            }
            return ResponseEntity.ok(created);
        }

        @DeleteMapping("/teacher/students/{id}")
        @Transactional
        public ResponseEntity<?> deleteStudent(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @PathVariable String id
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            subRepo.deleteByUserId(id);
            userRepo.deleteById(id);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        @PatchMapping("/teacher/students/{id}/password")
        public ResponseEntity<?> resetPassword(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @PathVariable String id,
                @RequestBody Map<String, String> body
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            String pass = trimStr(body.get("password"));
            if (pass.length() < 4) return err(HttpStatus.BAD_REQUEST, "Mật khẩu phải >= 4 ký tự.");
            Optional<AppUser> opt = userRepo.findById(id);
            if (!opt.isPresent()) return err(HttpStatus.NOT_FOUND, "Không tìm thấy học sinh.");
            AppUser u = opt.get();
            u.passwordHash = passwordHelper.hash(pass);
            userRepo.save(u);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        @PostMapping("/teacher/assignments")
        public ResponseEntity<?> saveAssignment(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, Object> body
        ) {
            AppUser teacher = requireTeacher(auth);
            if (teacher == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");

            String id = body.get("id") != null ? String.valueOf(body.get("id")) : "hw-" + UUID.randomUUID().toString().substring(0, 8);
            AssignmentEntity a = assignRepo.findById(id).orElseGet(AssignmentEntity::new);
            a.id = id;
            a.title = trimStr((String) body.get("title"));
            a.kind = String.valueOf(body.getOrDefault("kind", "homework"));
            a.description = trimStr((String) body.get("description"));
            a.classId = body.get("class_id") == null || String.valueOf(body.get("class_id")).isEmpty() ? null : String.valueOf(body.get("class_id"));
            a.timeLimitSec = toInt(body.get("time_limit_sec"), 1200);
            a.dueAt = body.get("due_at") == null ? null : String.valueOf(body.get("due_at"));
            a.isPublished = !Boolean.FALSE.equals(body.get("is_published"));
            a.passagesJson = writeJson(body.get("passages"), "[]");
            a.questionsJson = writeJson(body.get("questions"), "[]");
            a.createdBy = teacher.id;
            if (a.createdAt == null) a.createdAt = Instant.now().toString();
            assignRepo.save(a);
            return ResponseEntity.ok(toAssignmentMap(a));
        }

        @DeleteMapping("/teacher/assignments/{id}")
        public ResponseEntity<?> deleteAssignment(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @PathVariable String id
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            assignRepo.deleteById(id);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        @PostMapping("/teacher/knowledge")
        public ResponseEntity<?> saveKnowledge(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @RequestBody Map<String, Object> body
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            String id = body.get("id") != null ? String.valueOf(body.get("id")) : "kt-" + UUID.randomUUID().toString().substring(0, 8);
            KnowledgeEntity k = kbRepo.findById(id).orElseGet(KnowledgeEntity::new);
            k.id = id;
            k.num = toInt(body.get("num"), (int) kbRepo.count() + 2);
            k.dateLabel = trimStr((String) body.get("date_label"));
            k.tag = trimStr((String) body.get("tag"));
            k.title = trimStr((String) body.get("title"));
            k.summary = trimStr((String) body.get("summary"));
            k.sectionsJson = writeJson(body.get("sections"), "[]");
            k.isPublished = !Boolean.FALSE.equals(body.get("is_published"));
            if (k.createdAt == null) k.createdAt = Instant.now().toString();
            kbRepo.save(k);
            return ResponseEntity.ok(toKnowledgeMap(k));
        }

        @DeleteMapping("/teacher/knowledge/{id}")
        public ResponseEntity<?> deleteKnowledge(
                @RequestHeader(value = "Authorization", required = false) String auth,
                @PathVariable String id
        ) {
            if (requireTeacher(auth) == null) return err(HttpStatus.FORBIDDEN, "Không có quyền.");
            kbRepo.deleteById(id);
            return ResponseEntity.ok(Collections.singletonMap("ok", true));
        }

        // ==================== INTERNAL MAPPERS ====================
        private AppUser resolveUser(String authHeader) {
            String uid = tokenService.verifyAndGetUserId(authHeader);
            return uid == null ? null : userRepo.findById(uid).orElse(null);
        }

        private AppUser requireTeacher(String authHeader) {
            AppUser u = resolveUser(authHeader);
            return (u != null && "teacher".equals(u.role)) ? u : null;
        }

        private Map<String, Object> toUserDto(AppUser u) {
            String className = "";
            if (u.classId != null) {
                className = classRepo.findById(u.classId).map(c -> c.name).orElse("");
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", u.id);
            m.put("fullName", u.fullName);
            m.put("role", u.role);
            m.put("studentCode", u.studentCode);
            m.put("classId", u.classId);
            m.put("className", className);
            m.put("email", u.email);
            return m;
        }

        private Map<String, Object> toAssignmentMap(AssignmentEntity a) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", a.id);
            m.put("title", a.title);
            m.put("kind", a.kind);
            m.put("description", a.description);
            m.put("class_id", a.classId);
            m.put("time_limit_sec", a.timeLimitSec);
            m.put("due_at", a.dueAt);
            m.put("is_published", a.isPublished);
            m.put("passages", readJsonList(a.passagesJson));
            m.put("questions", readJsonList(a.questionsJson));
            m.put("created_at", a.createdAt);
            return m;
        }

        private Map<String, Object> toSubmissionMap(SubmissionEntity s) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.id);
            m.put("user_id", s.userId);
            m.put("unit_id", s.unitId);
            m.put("unit_title", s.unitTitle);
            m.put("unit_kind", s.unitKind);
            m.put("assignment_id", s.assignmentId);
            m.put("score_10", s.score10);
            m.put("correct_count", s.correctCount);
            m.put("total_count", s.totalCount);
            m.put("wrong_ids", readJsonList(s.wrongIdsJson));
            m.put("answers", readJsonMap(s.answersJson));
            m.put("elapsed_sec", s.elapsedSec);
            m.put("submitted_at", s.submittedAt);
            return m;
        }

        private Map<String, Object> toKnowledgeMap(KnowledgeEntity k) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", k.id);
            m.put("num", k.num);
            m.put("date_label", k.dateLabel);
            m.put("tag", k.tag);
            m.put("title", k.title);
            m.put("summary", k.summary);
            m.put("sections", readJsonList(k.sectionsJson));
            m.put("is_published", k.isPublished);
            m.put("created_at", k.createdAt);
            return m;
        }

        private String writeJson(Object obj, String fallback) {
            if (obj == null) return fallback;
            try { return mapper.writeValueAsString(obj); } catch (Exception e) { return fallback; }
        }

        private List<Object> readJsonList(String raw) {
            if (raw == null || raw.trim().isEmpty()) return Collections.emptyList();
            try { return mapper.readValue(raw, new TypeReference<List<Object>>() {}); } catch (Exception e) { return Collections.emptyList(); }
        }

        private Map<String, Object> readJsonMap(String raw) {
            if (raw == null || raw.trim().isEmpty()) return Collections.emptyMap();
            try { return mapper.readValue(raw, new TypeReference<Map<String, Object>>() {}); } catch (Exception e) { return Collections.emptyMap(); }
        }

        private ResponseEntity<Map<String, Object>> err(HttpStatus status, String message) {
            return ResponseEntity.status(status).body(Collections.singletonMap("message", message));
        }

        private static String trimStr(String s) { return s == null ? "" : s.trim(); }

        private static int toInt(Object o, int def) {
            if (o instanceof Number) return ((Number) o).intValue();
            try { return o == null ? def : Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return def; }
        }

        private static double toDouble(Object o, double def) {
            if (o instanceof Number) return ((Number) o).doubleValue();
            try { return o == null ? def : Double.parseDouble(String.valueOf(o)); } catch (Exception e) { return def; }
        }
    }
}
