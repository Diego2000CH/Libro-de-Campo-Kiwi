// Adversarial security specification tests verifying Dirty Dozen payloads yield PERMISSION_DENIED.
// Run with @firebase/rules-unit-testing against the Firebase Firestore Emulator.
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read on /shared_orchards/fundo-la-cabana', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-member Google user read on /shared_orchards/fundo-la-cabana', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Read-only member (solo_lectura) write on /shared_orchards/fundo-la-cabana', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Inactive member (activo: false) read/write on /shared_orchards/fundo-la-cabana', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email spoofing admin email on /shared_orchards/fundo-la-cabana', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Non-admin member attempting privilege escalation in /members/{memberId}', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'UpdatedByUid identity spoofing or immutable ownerId/createdAt tamper', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Shadow field injection (isVerified: true) on /shared_orchards or /users', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client-forged createdAt/updatedAt timestamp instead of server request.time', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized nombreFundo > 120 chars or stateData keys > 40', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Type poisoning string instead of map for stateData', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Collection list scraping on /users, /orchards, /shared_orchards, or /members', expected: 'PERMISSION_DENIED' },
] as const;
