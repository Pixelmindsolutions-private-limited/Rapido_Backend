# 🛵 Rapido-Type Backend

Node.js + Express + MongoDB backend with OTP authentication for Users, Riders, and Admins.

---

## 🚀 Quick Start

```bash
npm install
cp .env.example .env   # fill in your values
npm run dev
```

Seed the first super admin:
```bash
npm run seed:admin
```

For an existing database, migrate the Rider `userId` index before starting this version:
```bash
npm run migrate:rider-user-index
```
This keeps the `userId` link unique for legacy riders while allowing new Rider-only accounts without that field.

---

## ⚙️ Environment Variables

| Key | Description |
|-----|-------------|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret key for signing JWTs |
| `JWT_EXPIRE` | User/rider token expiry (e.g. `7d`) |
| `JWT_ADMIN_EXPIRE` | Admin token expiry (e.g. `1d`) |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | Your Twilio phone number |
| `OTP_DEV_MODE` | Set `true` to print OTPs to console (no SMS) |

---

## 📋 API Reference

Base URL: `http://localhost:5000/api`

---

### 🔐 Auth — OTP Registration Flow

#### 1. Send OTP
```
POST /auth/send-otp
Body: { "phoneNumber": "+919876543210", "type": "rider" }  // "user" | "rider"
```

#### 2. Verify OTP → get tempToken
```
POST /auth/verify-otp
Body: { "phoneNumber": "+919876543210", "otp": "123456", "type": "rider" }
Response: { "data": { "tempToken": "..." } }
```

#### 3a. Complete User Registration (use tempToken as Bearer)
```
POST /auth/register/user
Header: Authorization: Bearer <tempToken>
Body: { "name": "Rahul Sharma", "email": "rahul@example.com" }
Response: { "data": { "user": {...} }, "token": "<full JWT>" }
```

#### 3b. Register a Rider (use tempToken as Bearer; no User account is created)
```
POST /auth/register/rider
Header: Authorization: Bearer <tempToken>
Body:
{
  "phoneNumber": "+919876543210",
  "name": "Raj Kumar",
  "email": "raj@example.com",
  "fullName": "Rajendra Kumar",
  "dateOfBirth": "1995-06-15",
  "gender": "male",
  "aadhaarNumber": "123456789012",
  "panNumber": "ABCDE1234F",
  "dlNumber": "MH0120200001234",
  "dlExpiry": "2028-12-31",
  "vehicleType": "bike",
  "vehicleNumber": "MH01AB1234",
  "vehicleModel": "Honda Activa 6G",
  "vehicleYear": 2022,
  "vehicleColor": "Red",
  "bankAccountNumber": "1234567890",
  "ifscCode": "SBIN0001234",
  "accountHolderName": "Rajendra Kumar",
  "bankName": "State Bank of India"
}
Response: { "token": "<rider JWT>", "data": { "user": { "role": "rider", ... }, "rider": {...} } }
```
New rider account and profile fields are stored in the `Rider` collection. `data.user` is retained as a response compatibility object; it does not represent a stored `User` document. Existing riders linked to `User` records remain supported.

---

### 🔑 Auth — OTP Login Flow (User & Rider)

#### 1. Request Login OTP
```
POST /auth/login/send-otp
Body: { "phoneNumber": "+919876543210", "role": "rider" }
```
`role` is optional when the phone number identifies only one account. Include the same role in both requests if resolving an older phone-number collision.

#### 2. Verify & receive token
```
POST /auth/login/verify-otp
Body: { "phoneNumber": "+919876543210", "otp": "123456", "role": "rider" }
Response: { "token": "...", "data": { "user": { "role": "rider", ... }, "rider": {...} } }
```

---

### 🔑 Admin Login (2-Factor)

#### Step 1: Password check → OTP sent to phone
```
POST /auth/admin/login
Body: { "email": "superadmin@rapido.com", "password": "Admin@1234" }
```

#### Step 2: Verify OTP → receive admin token
```
POST /auth/admin/verify-otp
Body: { "email": "superadmin@rapido.com", "otp": "123456" }
Response: { "token": "...", "admin": {...} }
```

---

### 👤 User Routes (requires Bearer token, role: user)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/users/profile` | Get own profile |
| PUT | `/users/profile` | Update name/email/theme and upload `profileImage` |

Send the profile update as `multipart/form-data`. The optional `profileImage` field accepts JPEG, PNG, or WebP files up to 5 MB; `theme`, when provided, must be `light` or `dark`. The returned `profileImage` URL is served by the API.

---

### 🏍️ Rider Routes (requires Bearer token, role: rider)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/riders/profile` | Get own rider profile |
| PUT | `/riders/profile` | Update address, bank, vehicle color/theme and upload `profileImage` |
| PATCH | `/riders/status` | Set online/offline `{ "isOnline": true }` |

Send the profile update as `multipart/form-data`. The optional `profileImage` field accepts JPEG, PNG, or WebP files up to 5 MB; `theme`, when provided, must be `light` or `dark`. The returned `profileImage` URL is served by the API.

---

### 🛡️ Admin Routes (requires admin Bearer token)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/admin/profile` | Admin profile |
| GET | `/admin/dashboard` | Stats summary |
| GET | `/admin/users` | All users (paginated) |
| PATCH | `/admin/users/:id/deactivate` | Deactivate user |
| GET | `/admin/riders` | All riders |
| GET | `/admin/riders/:id` | Rider detail |
| PATCH | `/admin/riders/:id/verification` | Approve/reject rider |
| POST | `/admin/create` | Create new admin (super_admin only) |

#### Rider verification body:
```json
{
  "status": "verified",           // "pending" | "under_review" | "verified" | "rejected"
  "rejectionReason": "..."        // required when status = "rejected"
}
```

---

## 🗂️ Project Structure

```
src/
├── config/         db.js, twilio.js
├── models/         User.js, Rider.js, Admin.js
├── controllers/    authController.js, userController.js, riderController.js, adminController.js
├── middleware/     auth.js (JWT), validation.js (express-validator)
├── routes/         authRoutes.js, userRoutes.js, riderRoutes.js, adminRoutes.js
├── utils/          otpService.js, tokenService.js, response.js
└── app.js
scripts/
├── seedAdmin.js
└── migrateRiderUserIdIndex.js
server.js
```

---

## 🔄 Registration Flow Diagram

```
Phone → Send OTP (type) → Verify OTP → [tempToken]
                                       ↓
                      ┌────────────────┴────────────────┐
                 User registration                 Rider registration
                 User document                      Rider document only
                      ↓                                  ↓
                 User JWT                           Rider JWT (role: rider)
```

---

## 🧪 Test in DEV mode

Set `OTP_DEV_MODE=true` in `.env` — OTPs print to the console instead of sending SMS.
No Twilio account needed during development.
# rapido-backend
# Rapido_Backend
