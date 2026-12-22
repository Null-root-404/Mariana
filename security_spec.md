# Firestore Security Specification (Mariana Cloud Sync)

## Data Invariants
1. **Strict Ownership Isolation**: Every document lives under `/users/{userId}/...` where `request.auth.uid == userId` and `email_verified == true` is required for writes. No cross-user read, list, create, update, or delete is ever permitted.
2. **Identity Integrity & Immutability**: `ownerId` must equal `request.auth.uid` on create and must never change on update. `createdAt` must equal `request.time` on create and must never change on update.
3. **Temporal Integrity**: `updatedAt` must equal `request.time` on every create and update.
4. **Strict Key & Size Enforcement**: Every document enforces `hasAll` and `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, strict ID regex (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and bounded string/list lengths matching `firebase-blueprint.json`.
5. **Default Deny**: Any path outside `/users/{userId}/profile/settings` and `/users/{userId}/conversations/{conversationId}` (including `/test/connection`) is denied by default.
6. **No Raw Binary Blobs**: Cloud conversations strip raw image/PDF base64 data before syncing so documents stay compact and well under Firestore's 1 MiB limit.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user read**: Signed-in user `alice` tries `GET /users/bob/profile/settings`.
2. **Cross-user list**: Signed-in user `alice` tries `LIST /users/bob/conversations`.
3. **Unauthenticated read/write**: Signed-out caller tries `GET /users/alice/conversations/c1` or `CREATE`.
4. **Unverified email write**: Signed-in user with `email_verified: false` tries `CREATE /users/alice/profile/settings`.
5. **Owner spoofing**: `alice` sends `{ ownerId: "bob", ... }` to `/users/alice/conversations/c1`.
6. **Shadow / ghost field injection**: `alice` sends `{ ..., isAdmin: true }` on create or update.
7. **ID poisoning**: `alice` writes to `/users/alice/conversations/../../other` or a 1,500-char ID.
8. **Immutable field tampering**: `alice` updates `ownerId` or `createdAt` on an existing conversation.
9. **Spoofed timestamp**: `alice` sends a client `Date` for `createdAt` or `updatedAt` instead of `serverTimestamp()`.
10. **Enum smuggling**: `alice` sets `thinkingLevel: "godmode"` or `liveVoice: "invalid_voice"`.
11. **Denial-of-wallet array/string overflow**: `alice` sends 500 `memoryFacts`, 500 `messages`, or a 10,000-char `title`.
12. **Blanket root/collection access**: Any caller tries `GET /users/alice` or `LIST /test/connection`.
