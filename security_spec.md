# Security Specification — Aplikasi BOSku Berkibar

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every transactional record (`erkam`, `kwitansi`, `nota`, `bku`, `notifications`, `settings`) MUST carry an immutable `ownerId` equal to the authenticated creator's UID. A `madrasah` user may only read, list, create, update, or delete records where `ownerId == request.auth.uid`.
2. **Verified Identity**: All reads/writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Admin Authority**: Admin privileges are resolved exclusively via (a) verified email matching the bootstrapped operator `zaeymar@gmail.com` or (b) existence of `/admins/{request.auth.uid}`. A user can never self-assign `role: "admin"` inside `/users/{uid}`.
4. **Append-Only Audit Trail**: `/auditLogs/{logId}` documents can only be created with `actorUid == request.auth.uid` and `createdAt == request.time`. They cannot be updated or deleted by non-admin users.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update MUST equal `request.time`.
6. **Terminal Verification Locking**: A `kwitansi` with `status == 'terverifikasi'` cannot be modified or deleted by a `madrasah` user (only `isAdmin()` can reverse verification).
7. **PII Isolation**: `/users/{uid}` contains `email` and is readable/writable strictly by the owner (`uid == request.auth.uid`) or `isAdmin()`.
8. **Total Array Guarding**: `nota.items` is bounded (`size() <= 40`) and validated for non-empty structure when non-empty.

## 2. Dirty Dozen Payloads (Must Fail with PERMISSION_DENIED)
1. **Self-Assigned Admin**: `POST /users/{uid}` with `role: "admin"` by non-bootstrapped user.
2. **Cross-Tenant Read**: `GET /kwitansi/{otherId}` where `resource.data.ownerId != request.auth.uid`.
3. **Cross-Tenant List**: `LIST /bku` without `where('ownerId', '==', auth.uid)` by `madrasah` user.
4. **Spoofed OwnerId**: `POST /erkam/abc` with `ownerId: "victim-uid"`.
5. **Shadow Field Injection**: `POST /kwitansi/k1` containing unexpected key `isApprovedByKemenag: true`.
6. **Timestamp Forgery**: `POST /bku/b1` with client-supplied `createdAt` instead of `serverTimestamp()`.
7. **Invalid ID Poisoning**: `POST /kwitansi/` with document ID containing spaces or > 128 chars.
8. **Audit Tampering**: `UPDATE` or `DELETE` on `/auditLogs/{id}` by a `madrasah` user.
9. **Locked Kwitansi Mutation**: `UPDATE /kwitansi/{id}` when `existing.status == 'terverifikasi'` by a `madrasah` user.
10. **Role Escalation Update**: `UPDATE /users/{uid}` changing `role` from `"madrasah"` to `"admin"` by the owner.
11. **Oversized String Attack**: `POST /kwitansi/k2` with `uraian` exceeding 360 characters.
12. **Unverified Admin Email Spoof**: Request with `token.email == 'zaeymar@gmail.com'` and `token.email_verified == false`.
