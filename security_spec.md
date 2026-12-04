# LSA Attendance & Fee Portal Security Specification

## 1. Data Invariants

1. **Verified Identity Gate**: Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **Primary Admin Anchor**: `dikshithbr1354@gmail.com` (verified email) is the sole primary admin capable of listing all user accounts and assigning `admin`, `coach`, or `member` roles.
3. **Atomic Role Registry Sync**: Every role change updates `/users/{uid}.role` and creates/deletes `/admins/{uid}` and `/coaches/{uid}` atomically in one `writeBatch`, verified via `existsAfter` / `getAfter`. A user cannot hold both `/admins/{uid}` and `/coaches/{uid}` simultaneously.
4. **Strict Coach-to-Fee Isolation**: Coaches (`exists(/coaches/{uid})`) have operational read/write access to `/batches`, `/students`, and `/attendance`, and are strictly denied (`PERMISSION_DENIED`) from reading or writing `/feeSettings` or `/feeRecords`.
5. **Unassigned Member Isolation**: Standard `member` accounts can only read/update their own `/users/{uid}` profile (never their `role`) and cannot read or write batches, students, attendance, or fees.
6. **Global Relational Integrity**: Creating or updating a student requires an existing `batchId` in `/batches`. Creating an attendance session requires an existing `batchId` in `/batches`. Creating a fee record requires an existing `studentId` in `/students`.
7. **Temporal, Array & Schema Integrity**: Audit timestamps equal `request.time`; `days` arrays are bounded `1..7` and allowlisted to `Mon..Sun`; `records` maps are bounded `<= 200`; all strings enforce explicit length limits; shadow keys are rejected via `hasAll` and `hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Payload / Scenario | Expected Result |
|---|---|---|---|---|
| 1 | Self-Assigned Coach on Signup | `/users/member1` | Create own profile with `role: "coach"` | `PERMISSION_DENIED` |
| 2 | Coach Reads Fee Records | `/feeRecords` | Verified Coach attempts `list` or `get` on `/feeRecords` | `PERMISSION_DENIED` |
| 3 | Coach Modifies Fee Settings | `/feeSettings/default` | Verified Coach attempts `update` on `kidsFee` | `PERMISSION_DENIED` |
| 4 | Unassigned Member Reads Students | `/students` | Verified `member` attempts `list` on `/students` | `PERMISSION_DENIED` |
| 5 | Non-Atomic Coach Grant | `/users/member1` | Primary admin updates `role: "coach"` without creating `/coaches/member1` | `PERMISSION_DENIED` |
| 6 | Dual Role Conflict | `/coaches/admin1` | Primary admin creates `/coaches/admin1` while `/admins/admin1` still exists | `PERMISSION_DENIED` |
| 7 | Orphaned Student Enrollment | `/students/s1` | Staff creates student pointing to non-existent `batchId: "missing"` | `PERMISSION_DENIED` |
| 8 | Invalid Batch Days Array | `/batches/b1` | Staff creates batch with `days: ["Funday"]` or 9 items | `PERMISSION_DENIED` |
| 9 | Negative Fee Amount | `/feeRecords/2026-12_s1` | Admin writes `amount: -500` | `PERMISSION_DENIED` |
| 10 | Attendance Count Mismatch | `/attendance/b1_2026-12-04` | Staff submits `presentCount + absentCount + makeupCount != totalCount` | `PERMISSION_DENIED` |
| 11 | Shadow Field Injection | `/batches/b1` | Staff creates batch with ghost field `freeAccess: true` | `PERMISSION_DENIED` |
| 12 | Unverified Primary Admin Spoof | `/feeRecords` | Token claims `email: "dikshithbr1354@gmail.com"` with `email_verified: false` | `PERMISSION_DENIED` |
