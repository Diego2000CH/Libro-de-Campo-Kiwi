# Security Specification — Kiwis Field Notebook (Shared Fundo + Private Profiles)

## 1. Data Invariants
1. **Identity Isolation (`/users`, `/orchards`)**: Every `/users/{userId}` and legacy `/orchards/{userId}` document belongs exclusively to the email-verified user whose `request.auth.uid == userId`.
2. **Shared Fundo Gate (`/shared_orchards/{orchardId}`)**: Access to `/shared_orchards/{orchardId}` is strictly denied unless the caller is email-verified (`email_verified == true`) and either the bootstrapped orchard admin (`diegopereiraramirez@gmail.com`) or an active entry (`activo == true`) in `/shared_orchards/{orchardId}/members/{sha256(email.lower())}`.
3. **Read-Only Enforcement**: Members with `role == 'solo_lectura'` can `get` the shared orchard document and their own member record, and are strictly rejected on any write (`create`, `update`, `delete`).
4. **Admin-Only Membership Control**: Only the bootstrapped admin or a member with `role == 'administrador'` and `activo == true` can create, update, or delete entries in `/shared_orchards/{orchardId}/members/{memberId}`.
5. **Anti-Privilege-Escalation & Identity Integrity**: Users cannot elevate their own `role`, spoof `ownerId`, spoof `updatedByUid`, or add shadow fields outside explicit `hasAll`/`hasOnly` and `affectedKeys().hasOnly(...)` allowlists.
6. **Temporal & Structural Integrity**: `createdAt` and `updatedAt` MUST equal `request.time`; `createdAt` and `ownerId` are immutable on update; `allow list` is `false` across all collections to prevent PII/workspace scraping.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Yield PERMISSION_DENIED)
1. Unauthenticated read of `/shared_orchards/fundo-la-cabana` or `/orchards/userA`.
2. Verified Google user NOT listed in `/shared_orchards/fundo-la-cabana/members/*` attempting to `get` `/shared_orchards/fundo-la-cabana`.
3. Member with `role: "solo_lectura"` attempting to `update` `/shared_orchards/fundo-la-cabana`.
4. Member with `activo: false` attempting to read or write `/shared_orchards/fundo-la-cabana`.
5. Authenticated user with `email_verified: false` (even matching admin email) attempting to read/write `/shared_orchards/fundo-la-cabana` (Email spoofing).
6. Editor attempting to add or promote themselves in `/shared_orchards/fundo-la-cabana/members/{memberId}` (Privilege escalation).
7. Editor updating `/shared_orchards/fundo-la-cabana` with `updatedByUid: "otherUser"` or mutating immutable `ownerId` / `createdAt` (Identity/Immortal tamper).
8. Creating or updating `/shared_orchards/fundo-la-cabana` with an extra shadow field `isVerified: true` (Shadow field injection).
9. Creating `/shared_orchards/fundo-la-cabana` with client-forged timestamp instead of `request.time` (Timestamp forgery).
10. Updating `/shared_orchards/fundo-la-cabana` with `nombreFundo` > 120 characters or `stateData` keys > 40 (Resource poisoning).
11. Updating `/shared_orchards/fundo-la-cabana` with `stateData: "json_string"` instead of a Firestore Map (Type poisoning).
12. Executing collection `list` queries on `/users`, `/orchards`, `/shared_orchards`, or `/shared_orchards/fundo-la-cabana/members` (PII/workspace scraping).
