# Hướng Dẫn Đưa Website Lên Mạng Miễn Phí 100%

Website **Tiếng Anh Cô Thương** gồm 2 phần:
- **Code chính:** HTML / CSS / JavaScript (tại thư mục gốc).
- **Code phụ Java:** Spring Boot Backend (trong `java-backend/`).

---

## 1. Sử dụng ngay trên máy
1. Mở trực tiếp `index.html` bằng trình duyệt (Chrome / Edge).
2. Nhấn **Đăng nhập** ở góc trên bên phải -> đăng nhập tài khoản giáo viên mặc định:
   - Tên đăng nhập: `cothuong`
   - Mật khẩu: `123456` *(nên đổi mật khẩu trong mục Tài khoản sau khi đăng nhập)*
3. Vào **Quản lý lớp** -> tạo lớp học mới (sẽ có mã tham gia lớp) và thêm học sinh hoặc gửi mã lớp cho học sinh tự đăng ký.

---

## 2. Đưa lên mạng miễn phí 100% (Gửi link cho học sinh làm bài)

### Bước 1: Tạo Database Supabase miễn phí
1. Truy cập https://supabase.com -> tạo tài khoản -> **New Project** (gói Free).
2. Mở **SQL Editor** -> dán toàn bộ nội dung file `database/supabase_schema.sql` -> nhấn **Run**.
3. Mở **Authentication -> Providers -> Email** -> tắt **Confirm email** (để học sinh đăng ký bằng Mã HS + Mật khẩu vào lớp ngay).
4. Tạo tài khoản Giáo viên trong **Authentication -> Users -> Add user** (tích **Auto Confirm User**), sau đó chạy lệnh SQL sau trong **SQL Editor** (thay email của cô):
   ```sql
   insert into public.profiles (id, full_name, role, student_code)
   select id, 'Cô Thương', 'teacher', 'GV'
   from auth.users where email = 'email_cua_co@gmail.com'
   on conflict (id) do update set role = 'teacher';
   ```
5. Vào **Project Settings -> API**, copy **Project URL** và **anon public key**.

### Bước 2: Điền cấu hình vào `js/config.js`
Mở `js/config.js`, sửa:
```js
mode: "supabase",
supabaseUrl: "https://xxxxx.supabase.co",
supabaseAnonKey: "eyJ..."
```

### Bước 3: Upload lên Vercel / Netlify / GitHub Pages (Free 100%)
- Upload thư mục gốc lên GitHub Pages, Vercel hoặc Netlify Drop -> lấy đường link `https://...` gửi cho học sinh.

---

## 3. Nếu muốn chạy bằng Server phụ Java (`java-backend/`)
1. Đẩy thư mục `java-backend/` lên Render.com (Runtime: Docker, gói Free) + PostgreSQL miễn phí trên Neon.tech (điền biến môi trường `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`).
2. Trong `js/config.js`, đặt `mode: "java"` và `javaApiUrl: "https://ten-app.onrender.com/api"`.
