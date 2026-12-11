# CapCutPlus Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`projects`, `mediaAssets`, `teams`, `marketplaceTemplates`) MUST set `ownerId` / `creatorId` equal to `request.auth.uid` on creation and preserve it immutably on update.
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/{docId}` and are unreadable by any other user.
3. **Master Gate Subcollections**: Access to `/projects/{projectId}/versions/{versionId}` and `/projects/{projectId}/comments/{commentId}` is gated on reading the parent `/projects/{projectId}` document to verify current ownership or collaboration membership.
4. **Role Escalation Prevention**: Team members cannot elevate their own role in `/teams/{teamId}/members/{memberId}`, and creators cannot self-approve templates (`status == 'pending'` required on create; only verified admin can transition to `'approved'` or `'rejected'`).
5. **Temporal & Size Bounds**: Every string field enforces `.size() <= MAX` and every timestamp enforces `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Project Create**: `{ ...validProject, isAdmin: true }` -> Rejected by `data.keys().hasOnly(...)`.
2. **Identity Spoofing on Project Create**: `{ ...validProject, ownerId: 'victim_uid' }` -> Rejected by `incoming().ownerId == request.auth.uid`.
3. **ID Poisoning on Project Path**: `/projects/${'a'.repeat(300)}` -> Rejected by `isValidId(projectId)`.
4. **Blanket List Scraping on Projects**: `list /projects` without `ownerId` or `collaborators` match -> Rejected by `allow list` evaluating `resource.data`.
5. **Unverified Email Write**: `request.auth.token.email_verified == false` -> Rejected by `isVerifiedUser()`.
6. **PII Read by Non-Owner**: `get /users/victim/private/info` as `attacker` -> Rejected by `isOwner(userId)`.
7. **Immutable Field Tamper (`ownerId` / `createdAt`)**: Update changing `ownerId` or `createdAt` -> Rejected by `incoming().ownerId == existing().ownerId`.
8. **Fake Timestamp Injection**: `createdAt: Timestamp(1999-01-01)` -> Rejected by `incoming().createdAt == request.time`.
9. **Creator Self-Approval on Template**: `create /marketplaceTemplates/t1` with `status: 'approved'` by non-admin -> Rejected by `incoming().status == 'pending' || isAdmin()`.
10. **Non-Admin Template Approval**: `update /marketplaceTemplates/t1` setting `status: 'approved'` by creator -> Rejected by `isAdmin()`.
11. **Oversized Array Denial-of-Wallet**: `clips` array with 300 elements -> Rejected by `data.clips.size() <= 250`.
12. **Orphaned Version Snapshot**: Creating `/projects/nonexistent/versions/v1` -> Rejected by `exists(...)` & `get(...)` Master Gate.
