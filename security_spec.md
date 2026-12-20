# Security Specification — Mizan (ميزان)

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}` or a direct subcollection of `/users/{userId}` and carries an immutable `ownerId` equal to `request.auth.uid == userId`.
2. Zero PII (email, phone, address) is stored inside Firestore documents; only non-sensitive workspace preferences, financial ledger figures, goals, tasks, and focus logs are persisted.
3. Budget ratios (`needsPct`, `wantsPct`, `savingsPct`) must each be bounded between `0` and `100` and sum to `100`.
4. Monetary amounts (`amount`, `targetAmount`, `monthlyContribution`, `monthlyLimit`) must be finite positive numbers bounded below `100000000`.
5. Dates must match `^\\d{4}-\\d{2}-\\d{2}$` and all timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
6. Write operations require `request.auth != null && request.auth.token.email_verified == true`.
7. Focus sessions are append-only historical logs (cannot be arbitrarily mutated after completion; owner may delete if desired).

## 2. The "Dirty Dozen" Malicious Payloads
1. **Cross-user read/write**: User A requests `/users/userB/transactions/tx1`. -> DENIED.
2. **Unverified email write**: Token with `email_verified: false` creates `/users/uid/transactions/tx1`. -> DENIED.
3. **Owner spoofing**: Authenticated `userA` writes `ownerId: "userB"` inside `/users/userA/tasks/t1`. -> DENIED.
4. **Shadow field injection**: Create transaction with extra `isAdmin: true` field. -> DENIED (`keys().hasOnly(...)`).
5. **Budget ratio drift**: Update `UserSettings` with `needsPct: 60, wantsPct: 40, savingsPct: 30` (sum 130). -> DENIED.
6. **Negative amount injection**: Create transaction with `amount: -500`. -> DENIED.
7. **ID poisoning**: Create task at path `/users/uid/tasks/<200-char-invalid-id>`. -> DENIED (`isValidId`).
8. **String resource poisoning**: Create transaction with 5000-character `notes`. -> DENIED (`.size() <= 400`).
9. **Client timestamp forgery**: Create transaction with `createdAt` set to a past year instead of `request.time`. -> DENIED.
10. **Immutable field tampering**: Update transaction changing `ownerId` or `createdAt`. -> DENIED.
11. **Malformed date injection**: Create task with `dueDate: "tomorrow"`. -> DENIED (regex guard).
12. **Blanket list query**: User A executes `list` against `/users/userB/goals`. -> DENIED (`request.auth.uid == userId && resource.data.ownerId == request.auth.uid`).

## 3. Red Team Audit Notes
- Global default-deny catch-all at top of ruleset.
- No `incoming()` or `request.resource` referenced inside `read` or `delete`.
- Evaluation order strictly follows: Auth check -> Static validation (`isValidId`, `isValid[Entity]`) -> Ownership checks.
- All `allow update` blocks wrap the entire expression with `isValid[Entity](incoming())` and enforce `affectedKeys().hasOnly(...)` per action.
- No `isAdmin()` helper needed because this is a single-user private personal finance & work workspace with zero shared admin roles.
