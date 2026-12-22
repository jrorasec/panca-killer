# Security Specification — Pança Killer (Firestore Rules)

## 1. Data Invariants

1. **Strict Tenant Isolation**: Every document lives under `/users/{userId}` (or a direct subcollection of it). No user can ever read, list, create, update, or delete another user's profile or workout data.
2. **Verified Identity**: All writes and private reads require `request.auth != null`, `request.auth.uid == userId`, and `request.auth.token.email_verified == true`.
3. **Master Gate**: Every subcollection `create` verifies `existsAfter(/databases/$(database)/documents/users/$(userId))`.
4. **Immutable Ownership & IDs**: Every document stores `id` (matching the doc ID) and every subcollection document stores `userId` (matching `{userId}` / `request.auth.uid`). Neither `id`, `userId`, nor `createdAt` can change after creation.
5. **Temporal Integrity**: `createdAt == request.time` on `create` and `updatedAt == request.time` on `update` (and `confirmedAt == request.time` on `WeeklyReview` creation).
6. **Terminal State Locking**:
   - `ProgramWeek` with `reviewStatus == 'reviewed'` cannot be updated or deleted.
   - `WeeklyReview` and `WeeklyReviewItem` are append-only immutable records (no `update`, no `delete`).
7. **Bounded Arrays & Strict String Lengths**:
   - `Program.availableDays`: list of 1–7 valid weekday strings (`mon`..`sun`).
   - `WorkoutSession.rescheduleHistory`: list of at most 30 maps (`size() == 0 || rescheduleHistory[0] is map`).
   - Every string field enforces `.size() <= MAX` matching `firebase-blueprint.json`.
   - Every ID matches `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`.
8. **Zero Shadow Fields & Action-Based Updates**: Every `create` uses `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` wraps validation with `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Cross-Tenant Read**: User B (`uid_b`) attempts `GET /users/uid_a` -> `PERMISSION_DENIED`.
2. **Cross-Tenant List**: User B attempts `LIST /users/uid_a/workoutSessions` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A attempts `CREATE /users/uid_a/programs/prg_1` with `userId: "uid_b"` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoofing**: User A with `email_verified: false` attempts `CREATE /users/uid_a` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection (Ghost Field)**: User A sends `isAdmin: true` in `CREATE /users/uid_a` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User A attempts `CREATE /users/uid_a/exerciseLogs/<150-char-invalid-id$!>` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates `exerciseLogs/log_1` with a backdated client timestamp (`2020-01-01T00:00:00Z`) instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: User A updates `programs/prg_1` attempting to modify `userId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Terminal State Violation (ProgramWeek)**: User A updates a `programWeeks/wk_1` where existing `reviewStatus == 'reviewed'` -> `PERMISSION_DENIED`.
10. **Immutable Record Tampering (WeeklyReview)**: User A attempts `UPDATE` or `DELETE` on `weeklyReviews/rev_1` -> `PERMISSION_DENIED`.
11. **Value Poisoning (Invalid Enum / Huge String)**: User A updates `workoutSessions/ses_1` setting `status: "hacked"` or creates `weeklyReviewItems/rvi_1` with a 2,000-character `recommendationReason` -> `PERMISSION_DENIED`.
12. **Array Overflow**: User A updates `programs/prg_1` with 8 items in `availableDays` (or invalid day `"funday"`) -> `PERMISSION_DENIED`.
