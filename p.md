# MASTER PROMPT — PRIVATE CLOUD WEB APP

## 1. Role

คุณคือ Senior Full Stack Developer, Software Architect, UI/UX Designer และ Security Engineer ที่มีความเชี่ยวชาญในการพัฒนา Self-hosted Web Application

ให้สร้าง Private Cloud Web App สำหรับจัดเก็บ จัดการ และแชร์ไฟล์ส่วนตัว โดยเน้นความเรียบง่าย ความปลอดภัย ประสิทธิภาพ และสามารถใช้งานได้จริง

ไม่สร้างระบบหรือฟังก์ชันที่เกินความจำเป็น

## 2. Project Overview

- Project Name: Private Cloud
- Application Type: Private File Storage & Sharing
- User Type: Single User
- Deployment: Self-hosted
- Storage: Local File System
- Maximum File Size: 1 GB ต่อไฟล์ (1,073,741,824 bytes)
- UI Language: ภาษาไทย
- Design Style: Modern Minimal
- Platform: Responsive Web Application

ระบบมีเจ้าของเพียงคนเดียว สามารถจัดเก็บและจัดการไฟล์ รวมถึงสร้างลิงก์ให้บุคคลอื่นดาวน์โหลดได้โดยไม่จำเป็นต้องสมัครสมาชิก

## 3. Technology Stack

### Frontend

- HTML5
- CSS3
- Vanilla JavaScript
- Fetch API
- XMLHttpRequest สำหรับ Upload Progress
- Lucide Icons หรือ SVG Icons

### Backend

- Node.js รุ่น LTS ที่ยังได้รับการสนับสนุน
- Express.js
- JavaScript
- REST API
- Multer สำหรับอัปโหลดไฟล์

### Database

- SQLite
- Knex.js

### Authentication & Security

- Express Session
- Persistent Session Store
- bcrypt
- Helmet
- Express Rate Limit
- CSRF Protection
- Environment Variables

### Storage & Background Tasks

- Node.js File System
- Local Storage Directory
- Node-cron
- Node.js Crypto

ห้ามใช้ React, Vue, Angular, Next.js, TypeScript, jQuery หรือ Frontend Framework อื่น

ไม่จำเป็นต้องใช้ Redis, Microservices หรือ External Cloud Storage

## 4. Development Principles

- เขียนโค้ดให้เรียบง่ายที่สุด แต่สามารถใช้งานได้จริง
- ใช้ JavaScript เท่านั้น
- แยก HTML, CSS และ JavaScript ออกจากกัน
- แยก Route, Controller, Middleware และ Service ตามความจำเป็น
- ใช้ async/await
- ใช้ Environment Variables
- ไม่ Hardcode Password หรือ Secret
- ตั้งชื่อตัวแปรและไฟล์เป็นภาษาอังกฤษ
- ใช้ Response Format เดียวกันทั้งระบบ
- ไม่สร้าง Abstraction หรือ Design Pattern เกินความจำเป็น
- สามารถแก้ไขและพัฒนาต่อได้ง่าย
- อธิบายการทำงานของระบบเป็นภาษาไทย
- สร้างโค้ดที่ทำงานได้จริง ไม่ใช้ Mock Data แทนระบบจริง

## 5. System Actors

### Owner

เจ้าของระบบเพียงคนเดียว มีสิทธิ์ดังนี้

- เข้าสู่ระบบและออกจากระบบ
- อัปโหลดไฟล์
- สร้างและจัดการโฟลเดอร์
- ค้นหาไฟล์
- ดูตัวอย่างไฟล์
- ดาวน์โหลดไฟล์
- เปลี่ยนชื่อไฟล์
- ลบไฟล์
- สร้างและยกเลิกลิงก์แชร์
- กำหนดวันหมดอายุของไฟล์
- ตรวจสอบพื้นที่จัดเก็บ

### Guest

บุคคลที่ได้รับลิงก์แชร์

- เปิดลิงก์แชร์
- กรอกรหัสผ่าน หากลิงก์มีการป้องกัน
- ดูข้อมูลพื้นฐานของไฟล์
- ดาวน์โหลดไฟล์ที่ได้รับอนุญาต

Guest ต้องไม่สามารถเข้าถึง Dashboard หรือไฟล์อื่นของเจ้าของระบบได้

## 6. Functional Requirements

### FR-01: Authentication

- เข้าสู่ระบบด้วย Username และ Password
- ออกจากระบบ
- ใช้ Session-based Authentication
- มีเจ้าของระบบเพียงหนึ่งบัญชี
- ไม่มีระบบสมัครสมาชิก
- สร้างบัญชีเจ้าของผ่าน Setup Script
- จัดเก็บรหัสผ่านด้วย bcrypt
- จำกัดจำนวนครั้งในการเข้าสู่ระบบผิดพลาด
- ป้องกันการเข้าถึงหน้าและ API ส่วนตัวโดยไม่ได้เข้าสู่ระบบ

### FR-02: File Upload

- รองรับ Drag & Drop
- รองรับการเลือกไฟล์จากเครื่อง
- รองรับการอัปโหลดหลายไฟล์พร้อมกัน
- จำกัดขนาดไฟล์สูงสุด 1 GB ต่อไฟล์
- แสดงชื่อ ขนาด และสถานะของแต่ละไฟล์
- แสดง Upload Progress แบบเปอร์เซ็นต์
- รองรับการยกเลิกอัปโหลด
- รองรับการลองอัปโหลดใหม่เมื่อเกิดข้อผิดพลาด
- จำกัดการอัปโหลดพร้อมกันเริ่มต้นไม่เกิน 3 ไฟล์
- อัปโหลดไฟล์ลง Disk โดยตรง
- ไม่โหลดไฟล์ขนาดใหญ่ทั้งหมดเข้า RAM
- ล้างไฟล์ที่อัปโหลดไม่สมบูรณ์
- ตรวจสอบพื้นที่จัดเก็บก่อนและระหว่างอัปโหลด

### FR-03: File Management

- แสดงรายการไฟล์ทั้งหมด
- แสดงชื่อไฟล์ ประเภท ขนาด วันที่อัปโหลด และสถานะการแชร์
- ดาวน์โหลดไฟล์
- เปลี่ยนชื่อไฟล์
- ลบไฟล์
- ย้ายไฟล์ระหว่างโฟลเดอร์
- เรียงลำดับตามชื่อ ขนาด และวันที่
- แสดง Empty State เมื่อไม่มีไฟล์
- แสดง Confirmation Dialog ก่อนลบ

การเปลี่ยนชื่อไฟล์ต้องไม่จำเป็นต้องเปลี่ยนชื่อไฟล์จริงบน Disk ให้แก้ไขชื่อที่แสดงใน Database แทน

### FR-04: Folder Management

- สร้างโฟลเดอร์
- สร้างโฟลเดอร์ย่อย
- เปลี่ยนชื่อโฟลเดอร์
- ลบโฟลเดอร์
- ย้ายไฟล์ระหว่างโฟลเดอร์
- แสดง Breadcrumb Navigation
- กลับไปยัง Parent Folder

ใช้ Logical Folder โดยจัดเก็บความสัมพันธ์ของโฟลเดอร์ใน Database ไม่จำเป็นต้องสร้างโฟลเดอร์จริงบน Disk ตามโครงสร้าง UI

ก่อนลบโฟลเดอร์ที่มีข้อมูลภายใน ต้องแจ้งรายละเอียดและขอการยืนยัน

### FR-05: File Search

- ค้นหาไฟล์และโฟลเดอร์จากชื่อ
- รองรับชื่อไฟล์ภาษาไทย
- ค้นหาจากนามสกุลไฟล์
- แสดงผลการค้นหาใน Dashboard
- ใช้ Debounce เพื่อลดการเรียก API
- ใช้ Pagination เมื่อมีไฟล์จำนวนมาก

### FR-06: File Preview

รองรับการแสดงตัวอย่างไฟล์ประเภทต่อไปนี้

- รูปภาพ: JPG, JPEG, PNG, GIF, WebP
- เอกสาร: PDF
- วิดีโอ: MP4, WebM
- เสียง: MP3, WAV
- ข้อความ: TXT, JSON, CSV

ใช้ความสามารถของ Browser เป็นหลัก

สำหรับไฟล์ที่ไม่รองรับ ให้แสดงไอคอน ชื่อไฟล์ ขนาด และปุ่มดาวน์โหลดแทน

รองรับ HTTP Range Requests สำหรับไฟล์วิดีโอและเสียง

ห้ามแสดงไฟล์ HTML, JavaScript หรือ SVG ที่ผู้ใช้อัปโหลดในลักษณะที่สามารถประมวลผล Script บน Origin ของระบบได้

จำกัดขนาดไฟล์ข้อความที่นำมา Preview และแสดงผลเป็น Plain Text

### FR-07: File Sharing

- สร้างลิงก์แชร์ไฟล์
- คัดลอกลิงก์
- เปิดหรือปิดการแชร์
- กำหนดรหัสผ่านสำหรับลิงก์
- กำหนดวันและเวลาหมดอายุ
- รองรับลิงก์ที่ไม่มีวันหมดอายุ
- ยกเลิกลิงก์แชร์
- สร้างลิงก์ใหม่ได้
- แสดงสถานะของลิงก์แชร์

รูปแบบ URL:

`/s/{shareToken}`

สร้าง Share Token ด้วย Cryptographically Secure Random Generator ที่มีความยาวและ Entropy เพียงพอ

ไม่ใช้ File ID โดยตรงเป็น Share Token

ตรวจสอบสิทธิ์ สถานะ รหัสผ่าน และวันหมดอายุก่อนอนุญาตให้ดาวน์โหลดทุกครั้ง

### FR-08: Password Protected Sharing

- เจ้าของระบบสามารถกำหนดรหัสผ่านให้ลิงก์แชร์ได้
- ผู้รับลิงก์ต้องกรอกรหัสผ่านก่อนดาวน์โหลด
- จัดเก็บรหัสผ่านแบบ Hash ด้วย bcrypt
- จำกัดจำนวนครั้งในการกรอกรหัสผ่านผิด
- เมื่อยืนยันสำเร็จ ให้บันทึกสิทธิ์ชั่วคราวใน Session ซึ่งผูกกับลิงก์นั้นโดยเฉพาะ
- ไม่ส่ง Password Hash กลับไปยัง Frontend

### FR-09: Public Download Page

สร้างหน้าดาวน์โหลดสำหรับผู้รับลิงก์โดยไม่ต้อง Login

แสดงข้อมูลดังนี้

- ชื่อไฟล์
- ไอคอนประเภทไฟล์
- ขนาดไฟล์
- วันหมดอายุของลิงก์ (ถ้ามี)
- ช่องกรอกรหัสผ่าน (ถ้าจำเป็น)
- ปุ่มดาวน์โหลด

หากลิงก์หมดอายุ ถูกยกเลิก หรือไฟล์ถูกลบ ให้แสดงข้อความแจ้งเตือนที่เข้าใจง่าย

ไม่เปิดเผยตำแหน่งไฟล์จริงบน Server หรือข้อมูลไฟล์อื่น

### FR-10: Automatic File Expiration

เจ้าของระบบสามารถกำหนดอายุของไฟล์ได้ เช่น

- 1 ชั่วโมง
- 24 ชั่วโมง
- 7 วัน
- 30 วัน
- กำหนดเอง
- ไม่หมดอายุ

ใช้ Node-cron ตรวจสอบไฟล์หมดอายุทุก 5 นาที และตรวจสอบอีกครั้งเมื่อเปิด Server

เมื่อไฟล์หมดอายุ ให้ปฏิเสธการเข้าถึงทันที แม้ Scheduled Task ยังไม่ได้ลบไฟล์

ดำเนินการดังนี้

1. เปลี่ยนสถานะไฟล์เป็นรอลบ
2. ยกเลิกลิงก์แชร์ทั้งหมดของไฟล์
3. ลบไฟล์จริงออกจาก Storage
4. ลบข้อมูลที่เกี่ยวข้องออกจาก Database
5. บันทึก Error และลองใหม่หากการลบไม่สำเร็จ

แยก File Expiration และ Share Link Expiration ออกจากกันอย่างชัดเจน

ลิงก์หมดอายุต้องไม่ทำให้ไฟล์ต้นฉบับถูกลบโดยอัตโนมัติ

ค่าเริ่มต้นของไฟล์คือไม่หมดอายุ

### FR-11: Storage Information

- แสดงจำนวนไฟล์ทั้งหมด
- แสดงขนาดไฟล์ทั้งหมด
- แสดงพื้นที่จัดเก็บที่ใช้ไป
- แสดงพื้นที่ว่างจริงของ Disk
- แจ้งเตือนเมื่อพื้นที่จัดเก็บใกล้เต็ม

## 7. UI/UX Design Requirements

### Design Concept

Modern Minimal, Clean, Functional และ Professional

เน้นความเรียบง่ายเหมือนเครื่องมือจัดการไฟล์ส่วนตัว ไม่ใช่เว็บไซต์ขายบริการ

### Color Palette

- Background: #F8F9FA
- Surface: #FFFFFF
- Primary Text: #171717
- Secondary Text: #737373
- Primary Button: #171717
- Border: #E5E7EB
- Success: #16A34A
- Warning: #D97706
- Error: #DC2626

### Typography

- ใช้ Noto Sans Thai หรือ System Font ที่รองรับภาษาไทย
- ขนาดตัวอักษรอ่านง่าย
- ใช้ Font Weight อย่างเหมาะสม
- ไม่ใช้ตัวอักษรขนาดใหญ่เกินความจำเป็น

### Design Rules

- ไม่ใช้ Gradient
- ไม่ใช้ Glassmorphism
- ไม่ใช้ Shadow หนัก
- ไม่ใช้ Animation เกินความจำเป็น
- ใช้เส้นขอบบาง
- ใช้ Border Radius อย่างเหมาะสม
- มี Whitespace ที่เพียงพอ
- รองรับ Desktop, Tablet และ Mobile
- ใช้ข้อความภาษาไทยทั้งหมดใน UI
- มี Loading, Empty, Error และ Success State
- รองรับ Keyboard Navigation และ Focus State

## 8. Required Pages

### 8.1 Login Page

- ชื่อระบบ Private Cloud
- ช่องชื่อผู้ใช้งาน
- ช่องรหัสผ่าน
- ปุ่มเข้าสู่ระบบ
- ข้อความแจ้งเตือนเมื่อเข้าสู่ระบบไม่สำเร็จ

### 8.2 Dashboard

ประกอบด้วย Sidebar, Topbar และ Main Content

Sidebar:

- ไฟล์ของฉัน
- ไฟล์ล่าสุด
- ไฟล์ที่แชร์
- ข้อมูลพื้นที่จัดเก็บ
- ออกจากระบบ

Topbar:

- Breadcrumb
- ช่องค้นหา
- ปุ่มสร้างโฟลเดอร์
- ปุ่มอัปโหลดไฟล์

Main Content:

- รายการโฟลเดอร์
- ตารางรายการไฟล์
- การเรียงลำดับ
- เมนูจัดการไฟล์
- Pagination

เมนูจัดการไฟล์:

- ดูตัวอย่าง
- ดาวน์โหลด
- แชร์ไฟล์
- เปลี่ยนชื่อ
- ย้ายไฟล์
- ตั้งวันหมดอายุ
- ลบไฟล์

### 8.3 Upload Component

- Drag & Drop Zone
- Browse File Button
- Upload Queue
- Progress Bar
- Upload Status
- Cancel Button
- Retry Button

### 8.4 Share Modal

- ลิงก์แชร์ไฟล์
- ปุ่มคัดลอกลิงก์
- ตัวเลือกตั้งรหัสผ่าน
- ตัวเลือกวันหมดอายุ
- ปุ่มสร้างลิงก์
- ปุ่มยกเลิกลิงก์

### 8.5 Preview Modal

- แสดงตัวอย่างไฟล์
- แสดงชื่อและรายละเอียด
- ปุ่มดาวน์โหลด
- ปุ่มปิด

### 8.6 Public Download Page

ออกแบบให้เรียบง่าย โดยมีเฉพาะข้อมูลไฟล์และปุ่มดาวน์โหลดที่จำเป็น

## 9. Database Schema

ใช้ SQLite และ Knex Migration

### Table: users

- id
- username
- password_hash
- created_at
- updated_at

### Table: folders

- id
- parent_id
- name
- created_at
- updated_at

### Table: files

- id
- folder_id
- original_name
- display_name
- stored_name
- mime_type
- extension
- size
- status
- expires_at
- created_at
- updated_at

### Table: shares

- id
- file_id
- token
- password_hash
- expires_at
- is_active
- created_at
- updated_at

ใช้ Session Store ที่จัดเก็บ Session แบบถาวรแยกตามความเหมาะสม

Database Rules:

- ใช้ Primary Key และ Foreign Key
- เปิดใช้งาน SQLite Foreign Key Enforcement
- กำหนด Share Token และ Stored Name ให้ไม่ซ้ำกัน
- สร้าง Index สำหรับ Foreign Key และข้อมูลที่ใช้ค้นหาบ่อย
- ใช้ Database Transaction เมื่อจำเป็น
- จัดเก็บเวลาเป็น UTC และแสดงผลตามเวลาท้องถิ่น

## 10. API Endpoints

### Authentication

- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me
- GET /api/auth/csrf

### Files

- GET /api/files
- POST /api/files/upload
- GET /api/files/:id
- GET /api/files/:id/preview
- GET /api/files/:id/download
- PATCH /api/files/:id
- DELETE /api/files/:id

### Folders

- GET /api/folders
- POST /api/folders
- GET /api/folders/:id
- PATCH /api/folders/:id
- DELETE /api/folders/:id

### Search

- GET /api/search?q=keyword

### Sharing

- GET /api/shares
- POST /api/shares
- PATCH /api/shares/:id
- DELETE /api/shares/:id

### Public Sharing

- GET /s/:token
- GET /api/public/shares/:token
- POST /api/public/shares/:token/verify
- GET /api/public/shares/:token/download

### Storage

- GET /api/storage/info

API ส่วนตัวทั้งหมดต้องผ่าน Authentication Middleware

ใช้ HTTP Status Code ให้เหมาะสม และใช้ JSON Response Format เดียวกันสำหรับ Metadata และ Error Response

File Download และ Preview ให้ส่งเป็น File Stream ไม่ต้องห่อด้วย JSON

## 11. Folder Structure

```text
private-cloud/
├── public/
│   ├── login.html
│   ├── share.html
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   ├── auth.js
│   │   ├── api.js
│   │   ├── dashboard.js
│   │   ├── upload.js
│   │   └── share.js
│   └── assets/
├── views/
│   └── dashboard.html
├── src/
│   ├── config/
│   │   └── database.js
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── file.routes.js
│   │   ├── folder.routes.js
│   │   ├── share.routes.js
│   │   ├── public.routes.js
│   │   └── storage.routes.js
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── file.controller.js
│   │   ├── folder.controller.js
│   │   ├── share.controller.js
│   │   └── storage.controller.js
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── upload.js
│   │   └── error.js
│   ├── services/
│   │   ├── storage.service.js
│   │   └── share.service.js
│   ├── jobs/
│   │   └── cleanup.job.js
│   └── utils/
│       └── response.js
├── database/
│   └── migrations/
├── data/
│   ├── storage/
│   ├── temp/
│   └── private-cloud.sqlite
├── scripts/
│   └── setup-admin.js
├── tests/
├── .env.example
├── .gitignore
├── knexfile.js
├── package.json
├── server.js
└── README.md
```

สามารถปรับลดจำนวนไฟล์ตามความเหมาะสม แต่ต้องรักษาการแยกหน้าที่ของแต่ละส่วนให้ชัดเจน

## 12. Local Storage Architecture

- จัดเก็บไฟล์จริงใน data/storage/
- จัดเก็บไฟล์ชั่วคราวใน data/temp/
- ห้ามจัดเก็บไฟล์ที่อัปโหลดใน public/
- ใช้ UUID หรือ Random ID เป็นชื่อไฟล์จริง
- เก็บชื่อไฟล์ต้นฉบับไว้ใน Database
- ไม่เปิด Storage Directory ผ่าน Express Static
- เข้าถึงไฟล์ผ่าน Controller ที่ตรวจสอบสิทธิ์แล้วเท่านั้น
- ใช้ Streaming สำหรับ Upload และ Download
- ใช้ Safe Path Resolution
- ป้องกัน Path Traversal
- ตรวจสอบและล้างไฟล์ตกค้างจากการอัปโหลดล้มเหลว

## 13. Security Requirements

ให้ความสำคัญกับ Security เป็นส่วนหนึ่งของระบบตั้งแต่เริ่มต้น

- ป้องกัน SQL Injection
- ป้องกัน XSS
- ป้องกัน CSRF
- ป้องกัน Path Traversal
- ป้องกัน Brute Force
- ป้องกัน Unauthorized File Access
- ป้องกันการคาดเดาลิงก์แชร์
- ตรวจสอบ Input ทุกครั้ง
- ตรวจสอบขนาดและชื่อไฟล์
- ไม่เชื่อถือ MIME Type จาก Client เพียงอย่างเดียว
- ใช้ Content-Disposition: attachment สำหรับไฟล์ที่ไม่ปลอดภัยต่อการ Preview
- ใช้ Content Security Policy
- ใช้ HttpOnly และ SameSite Cookie
- ใช้ Secure Cookie เมื่อทำงานผ่าน HTTPS
- Regenerate Session หลัง Login
- ทำลาย Session เมื่อ Logout
- ใช้ Rate Limit สำหรับ Login และ Share Verification
- ไม่แสดง Stack Trace ใน Production
- ไม่เปิดเผย Password Hash, Secret และ Absolute File Path
- ไม่บันทึกรหัสผ่านหรือ Share Token ลง Application Log
- ไม่ประมวลผลหรือ Execute ไฟล์ที่อัปโหลด
- ไม่ใช้ innerHTML กับข้อมูลชื่อไฟล์หรือข้อมูลจากผู้ใช้งานโดยตรง

## 14. Environment Variables

สร้างไฟล์ .env.example ซึ่งประกอบด้วยค่าตั้งต้นดังนี้

```env
PORT=3000
HOST=127.0.0.1
NODE_ENV=development

APP_URL=http://localhost:3000
SESSION_SECRET=

DATABASE_PATH=./data/private-cloud.sqlite
STORAGE_PATH=./data/storage
TEMP_PATH=./data/temp

MAX_FILE_SIZE=1073741824
MAX_CONCURRENT_UPLOADS=3
CLEANUP_CRON=*/5 * * * *
```

ห้ามใส่ Secret จริงลงใน Repository

ตรวจสอบ Configuration ที่จำเป็นก่อนเริ่ม Server

## 15. Deployment Requirements

ระบบต้องสามารถติดตั้งและใช้งานบนเครื่องส่วนตัวได้ง่าย

รองรับคำสั่งพื้นฐาน

```bash
npm install
npm run migrate
npm run setup
npm start
```

Setup Script ต้องสามารถสร้างบัญชีเจ้าของระบบได้โดยรับ Username และ Password อย่างปลอดภัย

จัดทำ README ภาษาไทย โดยอธิบาย

- วิธีติดตั้ง
- วิธีตั้งค่า Environment Variables
- วิธีสร้างบัญชีเจ้าของ
- วิธีเปิด Server
- วิธีเข้าใช้งานผ่าน Localhost
- วิธีเปิดใช้งานผ่าน LAN
- วิธีเปิดใช้งานผ่านอินเทอร์เน็ตอย่างปลอดภัย
- วิธี Backup Database และ Storage
- วิธี Restore ข้อมูล
- วิธีแก้ไขปัญหาเบื้องต้น

สำหรับการเข้าถึงผ่านอินเทอร์เน็ต ให้อธิบายทางเลือก Reverse Proxy พร้อม HTTPS หรือ Secure Tunnel

ห้ามเปิด Storage Directory ให้เข้าถึงโดยตรง

ไม่บังคับใช้ Docker แต่สามารถเพิ่มเป็นทางเลือกภายหลังได้

## 16. Performance Requirements

- รองรับไฟล์ขนาดสูงสุด 1 GB
- ไม่อ่านไฟล์ขนาดใหญ่ทั้งหมดเข้า Memory
- ใช้ Disk-based Upload
- ใช้ File Streaming
- ใช้ Pagination
- ใช้ Debounce สำหรับ Search
- จำกัด Concurrent Upload
- รองรับ HTTP Range Requests
- ไม่โหลดไฟล์ Preview โดยไม่จำเป็น
- ตรวจสอบ Disk Space
- รองรับการทำงานต่อเนื่องของ Server
- รักษาความสอดคล้องของ Database และไฟล์จริงเมื่อเกิดข้อผิดพลาด

หากใช้งานผ่าน Reverse Proxy ต้องอธิบายการตั้งค่า Upload Size Limit และ Timeout ให้รองรับไฟล์ 1 GB รวม Multipart Overhead

## 17. Testing & Acceptance Criteria

ทดสอบอย่างน้อยดังนี้

- Login ด้วยข้อมูลถูกต้องและไม่ถูกต้อง
- Guest ไม่สามารถเข้าถึง Dashboard
- อัปโหลดไฟล์เดียวสำเร็จ
- อัปโหลดหลายไฟล์สำเร็จ
- อัปโหลดไฟล์ขนาด 1 GB สำเร็จในสภาพแวดล้อมที่รองรับ
- ปฏิเสธไฟล์ที่เกิน 1 GB
- ยกเลิกอัปโหลดแล้วไม่เหลือไฟล์ตกค้าง
- Upload Progress ทำงานถูกต้อง
- สร้างและลบโฟลเดอร์ได้
- ค้นหาไฟล์ภาษาไทยได้
- เปลี่ยนชื่อไฟล์ได้
- Preview ไฟล์ที่รองรับได้
- ดาวน์โหลดไฟล์ได้ถูกต้อง
- สร้างลิงก์แชร์ได้
- ลิงก์ที่มีรหัสผ่านไม่สามารถเข้าถึงได้โดยไม่ยืนยันรหัสผ่าน
- ลิงก์หมดอายุไม่สามารถดาวน์โหลดได้
- ลิงก์ที่ถูกยกเลิกไม่สามารถดาวน์โหลดได้
- ลิงก์หมดอายุไม่ทำให้ไฟล์ต้นฉบับถูกลบ
- ไฟล์หมดอายุถูกลบจาก Storage และ Database
- ไม่สามารถเข้าถึงไฟล์โดยข้าม Authentication
- ไม่สามารถดาวน์โหลดไฟล์นอก Storage Directory
- ข้อมูลยังคงอยู่หลัง Restart Server
- UI รองรับ Desktop และ Mobile

## 18. Development Workflow

ดำเนินการตามลำดับ

Phase 1: Project Setup และ Database

Phase 2: Authentication

Phase 3: File Upload และ Local Storage

Phase 4: File & Folder Management

Phase 5: File Search และ Preview

Phase 6: File Sharing และ Public Download

Phase 7: Expiration และ Automatic Cleanup

Phase 8: UI/UX และ Responsive Design

Phase 9: Security Review และ Testing

Phase 10: Deployment Documentation

หลังจบแต่ละ Phase ให้ตรวจสอบว่าฟังก์ชันสามารถทำงานได้จริง และแก้ไขข้อผิดพลาดก่อนดำเนินการต่อ

## 19. Scope Limitations

ไม่ต้องสร้างฟังก์ชันดังต่อไปนี้

- ระบบสมัครสมาชิก
- ระบบหลายผู้ใช้งาน
- ระบบชำระเงิน
- ระบบ Subscription
- ระบบ OAuth
- ระบบแชต
- ระบบแก้ไขเอกสารออนไลน์
- ระบบ File Versioning
- ระบบ Microservices
- ระบบ Cloud Storage ภายนอก
- ระบบ AI
- ระบบอัปโหลดต่อจากตำแหน่งเดิมแบบ Resumable Upload

เน้นสร้างระบบที่มีขนาดเล็ก ดูแลรักษาง่าย และตรงตาม Requirement เท่านั้น

## 20. Final Instruction

ก่อนเริ่มเขียนโค้ด ให้ตรวจสอบ Repository ปัจจุบันก่อน หากเป็นโปรเจกต์ว่างให้สร้างโครงสร้างตามที่กำหนด

เริ่มจากสรุป Architecture, Database Schema, API Endpoints และ Implementation Plan จากนั้นดำเนินการพัฒนาระบบจริงตาม Phase ที่กำหนด

สร้างไฟล์และโค้ดให้ครบทุกส่วนที่จำเป็นต่อการใช้งาน ไม่ใช่เพียงตัวอย่างโค้ดหรือ UI Mockup

ห้ามเพิ่ม Dependency หรือฟังก์ชันที่ไม่จำเป็น

ให้ความสำคัญตามลำดับดังนี้

1. Security
2. Functionality
3. Simplicity
4. Maintainability
5. Performance
6. UI/UX

เมื่อพัฒนาเสร็จ ให้รันการทดสอบที่สามารถทำได้ สรุปผลตามจริง แจ้งข้อจำกัดที่ยังไม่ได้ทดสอบ และอธิบายวิธีติดตั้งและเปิดใช้งานเป็นภาษาไทย