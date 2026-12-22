# ReFind — REST API Contract 1.0

---

## 1. Conventions & Authentication
* **Base URL:** `/api/v1`
  * Local: `http://localhost:8000/api/v1`
  * Production: `https://<render-app>.onrender.com/api/v1`
* **Content-Type:** `application/json`
  *(Ảnh được upload trực tiếp từ Frontend lên Firebase Storage qua `PhotoUploader`, sau đó gửi `photo_url` dạng string xuống Backend.)*
* **Authentication Header:** Mọi endpoint có yêu cầu đăng nhập đều gửi Firebase ID Token qua header:
  ```http
  Authorization: Bearer <firebase_id_token>
  ```
* **Health Check (Public):** `GET /health` → `200 OK` `{ "status": "ok" }` (dùng để đánh thức Render Free Tier).

### Standard Error Response Format
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error summary",
    "details": {
      "field_name": "Specific field error message"
    }
  }
}
```
* **HTTP Status Codes:**
  * `200 OK`, `201 Created`, `204 No Content`
  * `400 Bad Request`, `422 Unprocessable Entity` (lỗi Pydantic validation)
  * `401 Unauthorized` (thiếu hoặc sai Firebase ID Token)
  * `403 Forbidden` (sai quyền `Admin` hoặc không phải `author_id` của bài đăng)
  * `404 Not Found`
  * `409 Conflict` (xung đột trạng thái, ví dụ: claim bài không còn `Available`, hoặc duyệt claim khi bài đã bị khóa)

---

## 2. Shared Enums & Validation Rules

* `role` (`USER.role`): `"Student"` | `"Admin"`
* `type` (`REPORT.type`): `"Lost"` | `"Found"`
* `status` (`REPORT.status`): `"Available"` | `"Awaiting Pickup"` | `"Closed"`
* `status` (`CLAIM.status`): `"Pending"` | `"Approved"` | `"Rejected"`
* `category`: `"Electronics"` | `"Wallet/ID"` | `"Keys"` | `"Accessories"` | `"Books/Stationery"` | `"Other"`
* `location` (**DR-01**): `"Building A"` | `"Building B"` | `"Building C"` | `"Building E"` | `"Building F"` | `"Building I"` | `"Library"` | `"Cafeteria"` | `"Parking Lot"` | `"Courtyard"`
* **Validation Constraints (PA4):**
  * `date`: ISO-8601 UTC timestamp, **không được ở tương lai**.
  * `student_id` (trong `CLAIM`): Đúng **8 chữ số**.
  * `phone_number` (trong `CLAIM`): Đúng **10 chữ số**, bắt đầu bằng `0`.
  * `photo_url`: Bắt buộc với `"Found"`, tùy chọn với `"Lost"` (JPG/PNG, tối đa 5 MB).

---

## 3. AuthRouter (`/api/v1/auth`)

### `POST /api/v1/auth/profile`
Khởi tạo hồ sơ người dùng trong collection `users` ngay sau khi đăng ký thành công trên Firebase Authentication (`FR-01`).
* **Auth:** Required (`Student`)
* **Request Body:**
  ```json
  {
    "username": "Nguyen Van A"
  }
  ```
* **Response `201 Created`:**
  ```json
  {
    "uid": "firebase_uid_123",
    "email": "nva@student.hcmus.edu.vn",
    "username": "Nguyen Van A",
    "role": "Student",
    "created_at": "2026-12-11T10:00:00Z"
  }
  ```

### `GET /api/v1/auth/me`
Lấy thông tin hồ sơ và `role` của người dùng hiện tại (`FR-02`, `NFR-05`).
* **Auth:** Required (`Student` | `Admin`)
* **Response `200 OK`:**
  ```json
  {
    "uid": "firebase_uid_123",
    "email": "nva@student.hcmus.edu.vn",
    "username": "Nguyen Van A",
    "role": "Student",
    "created_at": "2026-12-11T10:00:00Z"
  }
  ```

---

## 4. ReportRouter (`/api/v1/reports`)

### `POST /api/v1/reports`
Đăng bài báo mất (`"Lost"`) hoặc nhặt được (`"Found"`) và tự động chạy `MatchEngine` (`FR-04`, `FR-05`, `FR-08`).
* **Auth:** Required (`Student`)
* **Request Body:**
  ```json
  {
    "type": "Found",
    "title": "Casio fx-580VN X Calculator",
    "description": "Found on desk in row 3, black cover.",
    "category": "Electronics",
    "location": "Building I",
    "color": "Black",
    "date": "2026-12-10T08:30:00Z",
    "photo_url": "https://firebasestorage.googleapis.com/.../calc.jpg",
    "verification_question": "What sticker is on the back of the cover?",
    "verification_answer": "Blue Doraemon sticker"
  }
  ```
  *(Lưu ý: Với `type = "Lost"`, `verification_question` và `verification_answer` để `null`, `photo_url` có thể `null`. Backend tự động sinh mảng `keywords` từ `title` và `description` trước khi lưu vào Firestore.)*
* **Response `201 Created`:**
  ```json
  {
    "report": {
      "report_id": "rep_001",
      "author_id": "firebase_uid_123",
      "type": "Found",
      "title": "Casio fx-580VN X Calculator",
      "description": "Found on desk in row 3, black cover.",
      "category": "Electronics",
      "location": "Building I",
      "color": "Black",
      "date": "2026-12-10T08:30:00Z",
      "photo_url": "https://firebasestorage.googleapis.com/.../calc.jpg",
      "verification_question": "What sticker is on the back of the cover?",
      "status": "Available",
      "created_at": "2026-12-11T10:05:00Z",
      "updated_at": "2026-12-11T10:05:00Z"
    },
    "suggested_matches": [
      {
        "match_id": "rep_009_rep_001",
        "report_id": "rep_009",
        "title": "Lost Casio 580 Calculator",
        "type": "Lost",
        "category": "Electronics",
        "location": "Building I",
        "color": "Black",
        "photo_url": null,
        "similarity_score": 85.0,
        "matched_attributes": ["category", "location", "color", "keyword"]
      }
    ]
  }
  ```

### `GET /api/v1/reports`
Lấy danh sách bài đăng `"Available"` có phân trang, tìm kiếm và lọc đa tiêu chí (`FR-06`, `FR-09`, `FR-15`).
* **Auth:** Optional (Public)
* **Query Parameters:**
  * `page` (int, default `1`)
  * `size` (int, default `20`, max `20`)
  * `q` (string, optional — từ khóa tìm kiếm trên `keywords` / `title` / `description`)
  * `type` (`"Lost"` | `"Found"`, optional)
  * `category` (string, optional)
  * `location` (string, optional — theo **DR-01**)
  * `color` (string, optional)
* **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "report_id": "rep_001",
        "author_id": "firebase_uid_123",
        "type": "Found",
        "title": "Casio fx-580VN X Calculator",
        "category": "Electronics",
        "location": "Building I",
        "color": "Black",
        "date": "2026-12-10T08:30:00Z",
        "photo_url": "https://...",
        "status": "Available",
        "created_at": "2026-12-11T10:05:00Z"
      }
    ],
    "page": 1,
    "size": 20,
    "total_items": 21,
    "total_pages": 2
  }
  ```

### `GET /api/v1/reports/suggestions`
Lấy danh sách tối đa 5 bài đăng gợi ý trùng khớp (điểm `>= 50`) cho người dùng hiện tại (`FR-08`).
* **Auth:** Required (`Student`)
* **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "match_id": "rep_009_rep_001",
        "report_id": "rep_009",
        "title": "Lost Casio 580 Calculator",
        "type": "Lost",
        "category": "Electronics",
        "location": "Building I",
        "color": "Black",
        "photo_url": null,
        "similarity_score": 85.0,
        "matched_attributes": ["category", "location", "color", "keyword"]
      }
    ]
  }
  ```
  *(Trả về `"items": []` nếu sinh viên chưa có bài đăng nào hoặc không có cặp nào đạt ngưỡng để Frontend ẩn mục "Suggested matches".)*

### `GET /api/v1/reports/me`
Lấy danh sách tất cả bài đăng của chính sinh viên đang đăng nhập (`FR-10`).
* **Auth:** Required (`Student`)
* **Response `200 OK`:** `{ "items": [ ... ] }`

### `GET /api/v1/reports/{report_id}`
Xem chi tiết một bài đăng (`FR-07`, `NFR-06`).
* **Auth:** Optional (Public)
* **Response `200 OK`:**
  ```json
  {
    "report_id": "rep_001",
    "author_id": "firebase_uid_123",
    "type": "Found",
    "title": "Casio fx-580VN X Calculator",
    "description": "Found on desk in row 3, black cover.",
    "category": "Electronics",
    "location": "Building I",
    "color": "Black",
    "date": "2026-12-10T08:30:00Z",
    "photo_url": "https://...",
    "verification_question": "What sticker is on the back of the cover?",
    "status": "Available",
    "created_at": "2026-12-11T10:05:00Z",
    "updated_at": "2026-12-11T10:05:00Z"
  }
  ```
  *(**Bắt buộc theo NFR-06:** Tuyệt đối KHÔNG trả về trường `verification_answer` trong response công khai này.)*

### `PUT /api/v1/reports/{report_id}`
Sinh viên chỉnh sửa bài đăng của chính mình (`FR-10`).
* **Auth:** Required (Owner only — trả `403` nếu không phải `author_id`, trả `409` nếu `status != "Available"`).
* **Request Body:** Giống `POST /api/v1/reports` (các trường cho phép chỉnh sửa).
* **Response `200 OK`:** Trả về object `Report` sau khi cập nhật `updated_at` và `keywords`.

### `DELETE /api/v1/reports/{report_id}`
Sinh viên xóa bài đăng của chính mình (`FR-10`).
* **Auth:** Required (Owner only — trả `403` nếu không phải `author_id`).
* **Response `204 No Content`**

---

## 5. ClaimRouter (`/api/v1/claims`)

### `POST /api/v1/reports/{report_id}/claims`
Sinh viên gửi yêu cầu nhận lại đồ cho một bài đăng `"Found"` đang `"Available"` (`FR-11`, `DR-03`).
* **Auth:** Required (`Student` — không được tự claim bài của chính mình; trả `409` nếu `type != "Found"` hoặc `status != "Available"`).
* **Request Body:**
  ```json
  {
    "claimant_name": "Tran Thi B",
    "student_id": "24127099",
    "phone_number": "0912345678",
    "answer": "There is a blue Doraemon sticker on the back cover.",
    "photo_url": "https://firebasestorage.googleapis.com/.../proof.jpg"
  }
  ```
  *(Lưu ý: `photo_url` là tùy chọn, có thể truyền `null`.)*
* **Response `201 Created`:**
  ```json
  {
    "claim_id": "clm_001",
    "report_id": "rep_001",
    "claimant_id": "firebase_uid_456",
    "claimant_name": "Tran Thi B",
    "student_id": "24127099",
    "phone_number": "0912345678",
    "answer": "There is a blue Doraemon sticker on the back cover.",
    "photo_url": "https://firebasestorage.googleapis.com/.../proof.jpg",
    "status": "Pending",
    "reviewed_by": null,
    "reviewed_at": null,
    "created_at": "2026-12-11T11:00:00Z"
  }
  ```

### `GET /api/v1/claims`
Lấy danh sách các yêu cầu Claim (`FR-12`, `NFR-05`, `NFR-06`).
* **Auth:** Required
  * `Admin`: Xem tất cả claims kèm `verification_question` và `verification_answer` của bài đăng để đối chiếu.
  * `Student`: Chỉ xem được các claims có `claimant_id == current_user.uid` (không kèm `verification_answer` của bài đăng).
* **Query Parameters:** `status` (`"Pending"` | `"Approved"` | `"Rejected"`, optional), `report_id` (optional).
* **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "claim_id": "clm_001",
        "report_id": "rep_001",
        "report_title": "Casio fx-580VN X Calculator",
        "verification_question": "What sticker is on the back of the cover?",
        "verification_answer": "Blue Doraemon sticker",
        "claimant_id": "firebase_uid_456",
        "claimant_name": "Tran Thi B",
        "student_id": "24127099",
        "phone_number": "0912345678",
        "answer": "There is a blue Doraemon sticker on the back cover.",
        "photo_url": "https://...",
        "status": "Pending",
        "reviewed_by": null,
        "reviewed_at": null,
        "created_at": "2026-12-11T11:00:00Z"
      }
    ]
  }
  ```

### `PATCH /api/v1/claims/{claim_id}/review`
Admin duyệt (`"Approved"`) hoặc từ chối (`"Rejected"`) một yêu cầu Claim (`FR-12`, `DR-04`).
* **Auth:** Required (`Admin` only — trả `403` nếu là `Student`).
* **Request Body:**
  ```json
  {
    "decision": "Approved"
  }
  ```
  *(Khi `decision == "Approved"`, Backend chạy **Firestore Atomic Transaction**: đặt claim này thành `"Approved"`, tự động chuyển mọi claim `"Pending"` khác của cùng `report_id` thành `"Rejected"`, và chuyển `report.status` thành `"Awaiting Pickup"`. Trả `409 Conflict` nếu report không còn `"Available"`.)*
* **Response `200 OK`:**
  ```json
  {
    "claim_id": "clm_001",
    "report_id": "rep_001",
    "status": "Approved",
    "report_status": "Awaiting Pickup",
    "reviewed_by": "admin_uid_001",
    "reviewed_at": "2026-12-11T12:00:00Z"
  }
  ```

---

## 6. AdminRouter (`/api/v1/admin`)

*Tất cả endpoint dưới `/api/v1/admin/*` đều yêu cầu `role == "Admin"` qua `BackendAuthGuard.requireRole("Admin")` (trả `403 Forbidden` với `Student`).*

### `GET /api/v1/admin/reports`
Admin xem **tất cả** bài đăng ở mọi trạng thái (`FR-13`, màn hình S09 & S11). Khác với `GET /api/v1/reports` (chỉ trả `"Available"`).
* **Query Parameters:** `page` (default `1`), `size` (default `20`, max `100`), `q`, `status` (`"Available"` | `"Awaiting Pickup"` | `"Closed"`, optional), `type`, `category`, `location`, `color`.
* **Response `200 OK`:** Cùng định dạng phân trang với `GET /api/v1/reports` (`items`, `page`, `size`, `total_items`, `total_pages`), sắp xếp mới nhất trước, không có `verification_answer`.

### `PATCH /api/v1/admin/reports/{report_id}/status`
Admin cập nhật trạng thái bài đăng (`FR-13`).
* **Request Body:**
  ```json
  {
    "status": "Closed"
  }
  ```
* **Response `200 OK`:** Trả về object `Report` với trạng thái mới (`"Available"` | `"Awaiting Pickup"` | `"Closed"`).

### `DELETE /api/v1/admin/reports/{report_id}`
Admin xóa bài đăng spam, trùng lặp hoặc không phù hợp (`FR-13`).
* **Response `204 No Content`**

### `POST /api/v1/admin/claims/{claim_id}/return`
Admin ghi nhận đã bàn giao đồ vật thực tế cho chủ nhân (`FR-14`).
* **Điều kiện:** Claim phải đang ở trạng thái `"Approved"` và Report đang ở `"Awaiting Pickup"` (nếu không, trả `409 Conflict`). Chạy **Atomic Transaction** để tạo document trong `return_records` và chuyển `report.status` sang `"Closed"`.
* **Request Body:**
  ```json
  {
    "student_id": "firebase_uid_456",
    "handover_notes": "Verified physical student ID card (24127099) at Room A.102."
  }
  ```
  *(Lưu ý theo PA3 Data Specification: `RETURN_RECORD.student_id` là FK tham chiếu tới `USER.uid` của người nhận đồ; Backend có thể tự lấy từ `claim.claimant_id` nếu Frontend không truyền.)*
* **Response `201 Created`:**
  ```json
  {
    "return_id": "ret_001",
    "report_id": "rep_001",
    "claim_id": "clm_001",
    "student_id": "firebase_uid_456",
    "admin_id": "admin_uid_001",
    "handover_notes": "Verified physical student ID card (24127099) at Room A.102.",
    "returned_at": "2026-12-11T14:30:00Z"
  }
  ```

---

## 7. Quick Endpoint Summary

| Router | Method | Endpoint | Auth / Role | Requirement |
| :--- | :---: | :--- | :--- | :--- |
| **System** | `GET` | `/health` | Public | Deployment |
| **Auth** | `POST` | `/api/v1/auth/profile` | Student | FR-01 |
| **Auth** | `GET` | `/api/v1/auth/me` | Student / Admin | FR-02, NFR-05 |
| **Report** | `POST` | `/api/v1/reports` | Student | FR-04, FR-05, FR-08 |
| **Report** | `GET` | `/api/v1/reports` | Public | FR-06, FR-09, FR-15 |
| **Report** | `GET` | `/api/v1/reports/suggestions` | Student | FR-08 |
| **Report** | `GET` | `/api/v1/reports/me` | Student | FR-10 |
| **Report** | `GET` | `/api/v1/reports/{report_id}` | Public | FR-07, NFR-06 |
| **Report** | `PUT` | `/api/v1/reports/{report_id}` | Owner | FR-10 |
| **Report** | `DELETE` | `/api/v1/reports/{report_id}` | Owner | FR-10 |
| **Claim** | `POST` | `/api/v1/reports/{report_id}/claims` | Student | FR-11, DR-03 |
| **Claim** | `GET` | `/api/v1/claims` | Student / Admin | FR-12, NFR-06 |
| **Claim** | `PATCH` | `/api/v1/claims/{claim_id}/review` | Admin | FR-12, DR-04 |
| **Admin** | `GET` | `/api/v1/admin/reports` | Admin | FR-13 |
| **Admin** | `PATCH` | `/api/v1/admin/reports/{report_id}/status` | Admin | FR-13 |
| **Admin** | `DELETE` | `/api/v1/admin/reports/{report_id}` | Admin | FR-13 |
| **Admin** | `POST` | `/api/v1/admin/claims/{claim_id}/return` | Admin | FR-14 |