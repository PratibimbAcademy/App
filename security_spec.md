# Pratibimb Academy — Firestore Security Specification

## 1. Data Invariants

1. **Test Isolation**: Unpublished tests (`isPublished == false`) must never be readable or queryable by students or anonymous visitors. Only verified admins may list, inspect, create, update, publish, reorder, or delete `test_series` and `tests`.
2. **Embedded Questions Integrity**: Each `tests/{testId}` document stores its full `questions` array directly inside the document (`size() <= 500`), referencing an existing `test_series/{seriesId}` document.
3. **PII Isolation**: Student profiles in `users/{userId}` contain `phone` and `email`. Reads are strictly restricted to the owning user (`uid == userId`) or verified admins. Students cannot read other students' profiles or list `users`.
4. **Zero-Privilege Escalation**: Users cannot assign themselves admin privileges (`admins/{uid}` is writable only by existing admins; `users/{uid}` rejects any shadow `role`/`isAdmin` field).
5. **Terminal Attempt Locking & Atomic Rankings**: Students may auto-save answers only while `attempts/{attemptId}.status == 'in_progress'`. Once `status == 'submitted'`, students cannot alter their score or answers. Submitting requires atomically writing the zero-PII `rankings/{attemptId}` document in the same Firestore batch (`existsAfter` / `getAfter`).
6. **Temporal Integrity**: `createdAt`, `updatedAt`, `startedAt`, and `submittedAt` fields must match `request.time`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Unpublished Test Read (Student)**: `GET /tests/draft_test_01` where `isPublished: false` -> `PERMISSION_DENIED`.
2. **Shadow Admin Field on Signup**: `CREATE /users/{uid}` with `{ uid, name, isAdmin: true, role: "admin", createdAt, updatedAt }` -> `PERMISSION_DENIED`.
3. **Self-Promote Admin Marker**: `CREATE /admins/{uid}` as non-admin student -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: `GET /users/other_student_uid` as Student A -> `PERMISSION_DENIED`.
5. **User List Scrape**: `LIST /users` as Student A -> `PERMISSION_DENIED`.
6. **Unverified Admin Email Spoof**: Token `{ email: "subodhkumar062005@gmail.com", email_verified: false }` writing `/test_series/hack` -> `PERMISSION_DENIED`.
7. **Orphan Test Create (Invalid Series ID)**: `CREATE /tests/t99` as admin with `seriesId: "nonexistent_series"` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: `CREATE /attempts/<130-char-or-spaces>` -> `PERMISSION_DENIED`.
9. **Spoofed Attempt Owner**: `CREATE /attempts/a1` as Student A with `userId: "student_b"` -> `PERMISSION_DENIED`.
10. **Post-Submit Score Tampering**: `UPDATE /attempts/a1` where `existing.status == 'submitted'` setting `score: 100` -> `PERMISSION_DENIED`.
11. **Missing Ranking on Submit**: `UPDATE /attempts/a1` transitioning `status` to `'submitted'` without creating `/rankings/a1` in the same batch -> `PERMISSION_DENIED`.
12. **PII Leak into Ranking**: `CREATE /rankings/a1` including shadow field `phone: "+919999999999"` -> `PERMISSION_DENIED`.
