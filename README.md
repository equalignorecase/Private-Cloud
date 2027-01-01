# Private Cloud — ระบบจัดเก็บและแชร์ไฟล์ส่วนตัว (Self-hosted)

เว็บแอปพลิเคชัน Private Cloud สำหรับผู้ใช้งานคนเดียว (Single User) ใช้จัดเก็บ จัดการ ค้นหา ดูตัวอย่าง และแชร์ไฟล์ส่วนตัวบนเครื่องของคุณเอง โดยเก็บไฟล์ลง Local File System และจัดเก็บข้อมูลเมทาดาทาใน SQLite

---

## คุณสมบัติหลัก

- **Security**: ป้องกัน CSRF, Rate Limit สำหรับรหัสผ่านลิงก์แชร์, Helmet CSP, และตรวจสอบไฟล์จริงจาก Magic Bytes (ไม่มีหน้า Login — เปิดใช้งาน Dashboard ได้ทันที)
- **อัปโหลดไฟล์สูงสุด 1 GB ต่อไฟล์**: รองรับ Drag & Drop, เลือกหลายไฟล์พร้อมกัน, จำกัดการอัปโหลดพร้อมกันสูงสุด 3 ไฟล์, แสดง Progress Bar แบบเปอร์เซ็นต์, ยกเลิก และลองใหม่ได้ โดยเขียนตรงลงดิสก์ไม่โหลดเข้า RAM
- **จัดการไฟล์และโฟลเดอร์**: สร้างโฟลเดอร์/โฟลเดอร์ย่อยแบบ Logical Folder, Breadcrumb Navigation, เปลี่ยนชื่อ, ย้าย, ลบพร้อมยืนยัน, เรียงลำดับ และแบ่งหน้า (Pagination)
- **ค้นหาและดูตัวอย่างไฟล์**: ค้นหาชื่อไฟล์ภาษาไทยและนามสกุลไฟล์พร้อม Debounce, แสดงตัวอย่างรูปภาพ (JPG/PNG/GIF/WebP), PDF, วิดีโอ (MP4/WebM), เสียง (MP3/WAV) รองรับ HTTP Range Requests และข้อความ (TXT/JSON/CSV) อย่างปลอดภัย
- **แชร์ไฟล์สาธารณะ (`/s/{token}`)**: สร้างลิงก์แบบสุ่มที่มี Entropy สูง, เปิด/ปิดการแชร์, ตั้งรหัสผ่าน, ตั้งวันหมดอายุของลิงก์แยกจากอายุไฟล์ และหน้าดาวน์โหลดสำหรับ Guest โดยไม่ต้องเข้าสู่ระบบ
- **ลบไฟล์หมดอายุอัตโนมัติ**: กำหนดอายุไฟล์ (1 ชม., 24 ชม., 7 วัน, 30 วัน, กำหนดเอง หรือไม่หมดอายุ) ตรวจสอบและลบอัตโนมัติด้วย `node-cron` ทุก 5 นาทีและเมื่อเปิดเซิร์ฟเวอร์
- **ตรวจสอบพื้นที่จัดเก็บ**: แสดงจำนวนไฟล์ ขนาดที่ใช้ พื้นที่ว่างจริงของดิสก์ และแจ้งเตือนเมื่อพื้นที่ใกล้เต็ม

---

## ความต้องการของระบบ

- Node.js รุ่น LTS (แนะนำ Node.js 20 ขึ้นไป)
- พื้นที่ดิสก์ว่างเพียงพอสำหรับไฟล์ที่ต้องการจัดเก็บ

---

## 1. วิธีติดตั้ง

```bash
npm install
```

---

## 2. วิธีตั้งค่า Environment Variables

คัดลอกไฟล์ `.env.example` เป็น `.env`:

```bash
cp .env.example .env
```

สร้างค่า `SESSION_SECRET` แบบสุ่มที่มีความยาวอย่างน้อย 32 ตัวอักษร:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

เปิดไฟล์ `.env` และตั้งค่าที่สำคัญ:

```env
PORT=3000
HOST=127.0.0.1
NODE_ENV=production

APP_URL=http://localhost:3000
SESSION_SECRET=นำค่าที่สุ่มได้มาวางที่นี่

DATABASE_PATH=./data/private-cloud.sqlite
STORAGE_PATH=./data/storage
TEMP_PATH=./data/temp

MAX_FILE_SIZE=1073741824
MAX_CONCURRENT_UPLOADS=3
CLEANUP_CRON=*/5 * * * *
```

หมายเหตุเพิ่มเติม:
- เมื่อใช้งานหลัง Reverse Proxy (เช่น Nginx หรือ Caddy) ให้เพิ่ม `TRUST_PROXY=true` และตั้ง `APP_URL=https://your-domain.com` เพื่อให้ระบบตั้งค่า Secure Cookie อัตโนมัติ
- ห้ามนำไฟล์ `.env` หรือค่า `SESSION_SECRET` จริงขึ้น Git Repository

---

## 3. สร้างฐานข้อมูล

รัน Migration เพื่อสร้างตาราง SQLite:

```bash
npm run migrate
```

---

## 4. วิธีเปิดใช้งาน Server

```bash
npm start
```

### เข้าใช้งานผ่าน Localhost

เปิดเบราว์เซอร์ไปที่:

```text
http://localhost:3000
```

---

## 5. วิธีเปิดใช้งานผ่าน LAN (เครือข่ายภายในบ้าน/ออฟฟิศ)

1. แก้ไขไฟล์ `.env`:
   - ตั้ง `HOST=0.0.0.0`
   - ตั้ง `APP_URL=http://<IP-เครื่องเซิร์ฟเวอร์>:3000` (เช่น `http://192.168.1.50:3000`)
   - หากยังใช้งานผ่าน HTTP ภายใน LAN ให้ตั้ง `COOKIE_SECURE=false`
2. ตรวจสอบ Firewall ของเครื่องให้เปิดพอร์ต `3000` เฉพาะเครือข่ายภายใน (LAN)
3. รีสตาร์ตเซิร์ฟเวอร์ด้วย `npm start` และเข้าใช้งานจากอุปกรณ์อื่นในวง LAN ผ่าน `http://<IP-เครื่องเซิร์ฟเวอร์>:3000`

---

## 6. วิธีเปิดใช้งานผ่านอินเทอร์เน็ตอย่างปลอดภัย

> **คำเตือนความปลอดภัย**: ระบบนี้ปิดการล็อกอิน Dashboard ไว้ เพื่อให้ใช้งานส่วนตัวบนเครื่องได้ทันที **ห้ามเปิดพอร์ตออกอินเทอร์เน็ตโดยไม่มีระบบยืนยันตัวตนขั้นหน้า (เช่น Reverse Proxy Basic Auth, Authelia, หรือ VPN/Tailscale)** และ **ห้ามเปิดโฟลเดอร์ `data/storage/` ให้เข้าถึงผ่าน Web Server โดยตรง**

### ทางเลือกที่ 1: ใช้ Reverse Proxy พร้อม HTTPS (แนะนำ: Nginx หรือ Caddy)

ตัวอย่างการตั้งค่า **Nginx** ให้รองรับไฟล์สูงสุด 1 GB (รวม Multipart Overhead) และ Timeout ที่เพียงพอ:

```nginx
server {
    listen 443 ssl http2;
    server_name cloud.example.com;

    ssl_certificate     /etc/letsencrypt/live/cloud.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cloud.example.com/privkey.pem;

    # รองรับไฟล์สูงสุด 1 GB + Multipart Overhead
    client_max_body_size 1100M;
    client_body_timeout 1800s;
    proxy_read_timeout 1800s;
    proxy_send_timeout 1800s;

    # ปิด buffering เพื่อให้สตรีมไฟล์ขนาดใหญ่ได้โดยไม่กินพื้นที่ซ้ำซ้อน
    proxy_request_buffering off;
    proxy_buffering off;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

ในไฟล์ `.env` ให้ตั้งค่า:

```env
HOST=127.0.0.1
NODE_ENV=production
APP_URL=https://cloud.example.com
TRUST_PROXY=true
COOKIE_SECURE=true
```

### ทางเลือกที่ 2: ใช้ Secure Tunnel (เช่น Cloudflare Tunnel หรือ Tailscale)

- **Tailscale**: เหมาะสำหรับใช้งานส่วนตัวระหว่างอุปกรณ์ของคุณโดยไม่ต้องเปิดพอร์ต Router
- **Cloudflare Tunnel (`cloudflared`)**: เชื่อมต่อ `http://127.0.0.1:3000` ออกสู่โดเมนพร้อม HTTPS อัตโนมัติ (หมายเหตุ: แผนฟรีของ Cloudflare จำกัดขนาด Request Body ที่ 100 MB หากต้องการอัปโหลดไฟล์ 1 GB ผ่านอินเทอร์เน็ต แนะนำใช้ Reverse Proxy บน VPS/บ้าน หรือ Tailscale)

---

## 7. วิธี Backup และ Restore ข้อมูล

ข้อมูลทั้งหมดของระบบอยู่ในโฟลเดอร์ `data/` ได้แก่:
- `data/private-cloud.sqlite` (รวมไฟล์ `-wal` และ `-shm` หากเซิร์ฟเวอร์กำลังทำงาน)
- `data/storage/` (ไฟล์จริงทั้งหมดที่อัปโหลด)

### วิธี Backup

1. แนะนำให้หยุดเซิร์ฟเวอร์ชั่วคราวเพื่อให้ฐานข้อมูล SQLite สอดคล้อง 100% (หรือใช้ `sqlite3 .backup`)
2. สำรองไฟล์ฐานข้อมูลและโฟลเดอร์ `data/storage/`:

```bash
mkdir -p backups
tar -czf backups/private-cloud-backup-$(date +%Y%m%d-%H%M%S).tar.gz data/private-cloud.sqlite data/storage
```

(แนะนำให้สำรองไฟล์ `.env` แยกไว้ในที่ปลอดภัยด้วย)

### วิธี Restore

1. หยุดเซิร์ฟเวอร์ Private Cloud
2. ลบไฟล์ `data/private-cloud.sqlite-wal` และ `data/private-cloud.sqlite-shm` (ถ้ามี)
3. แตกไฟล์ Backup กลับไปยังตำแหน่งเดิม:

```bash
tar -xzf backups/private-cloud-backup-YYYYMMDD-HHMMSS.tar.gz
```

4. รัน `npm run migrate` และเปิดเซิร์ฟเวอร์ด้วย `npm start`

---

## 8. การรันชุดทดสอบอัตโนมัติ

```bash
npm test
```

---

## 9. วิธีแก้ไขปัญหาเบื้องต้น

- **อัปโหลดไฟล์ใหญ่แล้วถูกตัด (HTTP 413 หรือ Timeout)**: ตรวจสอบค่า `client_max_body_size` และ Timeout ของ Reverse Proxy ให้รองรับอย่างน้อย `1100M` และ `1800s`
- **แจ้งเตือน CSRF ไม่ถูกต้องหลังรีสตาร์ตเซิร์ฟเวอร์**: รีเฟรชหน้าเว็บ 1 ครั้ง และตรวจสอบว่าได้ตั้งค่า `SESSION_SECRET` แบบถาวรไว้ใน `.env` แล้ว
- **Cookie ไม่ถูกบันทึกเมื่อใช้ HTTPS**: ตรวจสอบว่าตั้ง `TRUST_PROXY=true` ใน `.env` และ Reverse Proxy ส่ง Header `X-Forwarded-Proto: https`
- **พื้นที่ดิสก์เต็ม**: ตรวจสอบหน้า "ข้อมูลพื้นที่จัดเก็บ" ลบไฟล์ที่ไม่จำเป็น หรือเคลียร์ไฟล์ชั่วคราวค้างใน `data/temp/`
