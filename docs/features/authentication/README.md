# Authentication — User Stories

**Scope:** Wallet-based sign-in, protected entry, and client wallet-session recovery

**Last reviewed:** 2026-11-07

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

CNC Portal uses Sign-In with Ethereum. The user connects a wallet, switches to the configured network, and signs a message. Signing in does
not submit an on-chain transaction and does not consume gas.

The client accepts an authenticated portal user. The dashboard additionally requires a persisted administrator role. Authentication proves
wallet ownership; authorization decides which product surface the user may enter.

The authenticated client locks its workspace when the connected wallet is on another or an unknown network. The user can request the
configured network and resume the same session after a successful switch. Production targets Polygon. This session policy is shared by all
client features; signature-domain validation remains with its API and contract owners.

The portal checks the saved session with the API before opening a protected page. While the check is pending, the workspace stays hidden. A
rejected or unavailable session check leads to sign-in. Expiry while the portal is open also returns the user to sign-in.

## Lifecycle

```mermaid
flowchart TB
  start[Open protected CNC Portal surface] --> session{Session verified by the API?}
  session -->|Yes| protected[Enter protected surface]
  session -->|No| login[Open login]
  login --> connect[Connect wallet and switch network]
  connect --> sign[Sign SIWE message]
  sign --> authenticated{Authentication succeeds?}
  authenticated -->|No| error[Show recoverable error]
  error --> login
  authenticated -->|Yes, client| protected
  authenticated -->|Yes, dashboard| role{Administrator role?}
  role -->|Yes| backoffice[Enter backoffice]
  role -->|No| denied[Show access denied]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Portal user"]
  actor1["Platform administrator"]
  actor2["Authenticated portal user"]
  subgraph module["Module use cases"]
    uc0(["Sign in to the client<br/>US-AUTH-001 · ✅ Done"])
    uc1(["Sign in to the backoffice<br/>US-AUTH-002 · 🚧 In Progress"])
    uc2(["Resume after a wallet network change<br/>US-AUTH-004 · ✅ Done"])
  end
  actor0 --- uc0
  actor1 --- uc1
  actor2 --- uc2
```

## Status Overview

| User Story                                                       | Feature                              | Actor                     | Status         | Intended Scope |
| ---------------------------------------------------------------- | ------------------------------------ | ------------------------- | -------------- | -------------- |
| [US-AUTH-001](#us-auth-001-sign-in-to-the-client)                | Sign in to the client                | Portal user               | ✅ Done        | Not assessed   |
| [US-AUTH-002](#us-auth-002-sign-in-to-the-backoffice)            | Sign in to the backoffice            | Platform administrator    | 🚧 In Progress | Not assessed   |
| [US-AUTH-004](#us-auth-004-resume-after-a-wallet-network-change) | Resume after a wallet network change | Authenticated portal user | ✅ Done        | Not assessed   |

## Test Coverage Overview

Coverage assessments are being migrated to explicit criterion strategies. Prior evidence and statuses remain visible within each assessment;
unreviewed mappings do not count as verified. The client sign-in path crosses the real API, while the network-recovery browser journey
simulates backend and wallet dependencies. The backoffice still has a session freshness gap. Coverage does not describe the latest test run.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story  | Main Journey  | Coverage Target                              | Gaps                                                      |
| ----------- | ------------- | -------------------------------------------- | --------------------------------------------------------- |
| US-AUTH-001 | ✅ Integrated | ⚠️ 11/18 met · 1 insufficient · 6 unverified | `AC-US-AUTH-001-04`; 6 AC unverified                      |
| US-AUTH-002 | ⬜ Planned    | ⚠️ 5/10 met · 1 insufficient · 4 unverified  | `AC-US-AUTH-002-01`; 4 AC unverified                      |
| US-AUTH-004 | 🧪 Mocked     | ⚠️ 2/7 met · 2 insufficient · 3 unverified   | `AC-US-AUTH-004-03`, `AC-US-AUTH-004-04`; 3 AC unverified |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-AUTH-001: Sign in to the Client

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-AUTH-001: Sign in to the Client

**As a** portal user\
**I want to** authenticate by signing a message with my wallet\
**So that** I can access my companies without submitting a blockchain transaction

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-AUTH-001-01` A portal user can authenticate by signing a SIWE message and access their companies.
- [x] `AC-US-AUTH-001-02` An unknown wallet address receives a default portal user account after successful authentication.

##### Business Rules

- [x] `AC-US-AUTH-001-03` The wallet is connected and switched to the configured network before the SIWE message is signed.
- [x] `AC-US-AUTH-001-04` The SIWE message binds the wallet address, nonce, chain, domain, URI, and protocol version.
- [x] `AC-US-AUTH-001-05` The backend verifies the message signature and current nonce before authenticating the user.
- [x] `AC-US-AUTH-001-06` Successful authentication rotates the nonce and issues a JWT valid for 24 hours.
- [x] `AC-US-AUTH-001-07` Authentication signs a message without submitting an on-chain transaction or consuming gas.

##### Edge & Error Cases

- [x] `AC-US-AUTH-001-08` At startup, protected client routes, including parameterized detail routes, remain hidden while the saved session
      is being verified. If the verification endpoint rejects the current token (`401`), the saved session is cleared and the user is
      returned to sign-in.
- [x] `AC-US-AUTH-001-09` An invalid SIWE message or signature is rejected without authenticating the user.
- [x] `AC-US-AUTH-001-10` If session verification remains unavailable after retries, the user stays outside the workspace and sees sign-in.
      The saved token is retained so reloading can retry verification without a new wallet signature.
- [x] `AC-US-AUTH-001-11` When a signed-in user is denied access to a protected resource or action (`403`), the refusal stays within the
      affected feature. The user stays signed in for other permitted actions.
- [x] `AC-US-AUTH-001-12` During an active session, a protected API request that receives `401` for the current token ends the session and
      returns the user to sign-in.

- [x] `AC-US-AUTH-001-13` After an unsuccessful sign-in, the user can start the same SIWE sign-in flow again.
- [x] `AC-US-AUTH-001-14` A declined wallet connection, network switch, or signature request, or an unavailable wallet provider, leaves the
      user signed out.
- [x] `AC-US-AUTH-001-15` If nonce retrieval, signature verification, or profile loading fails, the sign-in attempt grants no access to
      protected client routes.
- [x] `AC-US-AUTH-001-16` A failed sign-in identifies whether the failure occurred at wallet connection, network switching, signing, or a
      backend request so the user can retry.
- [x] `AC-US-AUTH-001-17` During sign-in, a terminal profile response (`401`, `403`, or `404`) discards the newly issued token.
- [x] `AC-US-AUTH-001-18` A transient profile failure keeps the wallet connected and the issued token available while sign-in remains
      incomplete.

#### Test Coverage

| Acceptance Criterion | Proof Strategy                            | Current Evidence     | Status          |
| -------------------- | ----------------------------------------- | -------------------- | --------------- |
| `AC-US-AUTH-001-01`  | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | Not assessed         | 🔎 Unverified   |
| `AC-US-AUTH-001-02`  | `PS-BACKEND-UNIT`                         | Not assessed         | 🔎 Unverified   |
| `AC-US-AUTH-001-03`  | `PS-FRONTEND-UNIT`                        | Not assessed         | 🔎 Unverified   |
| `AC-US-AUTH-001-04`  | `PS-FRONTEND-UNIT` + `PS-BACKEND-UNIT`    | FRONTEND-UNIT        | ⚠️ Insufficient |
| `AC-US-AUTH-001-05`  | `PS-BACKEND-UNIT`                         | BACKEND-UNIT         | ✅ Met          |
| `AC-US-AUTH-001-06`  | `PS-BACKEND-UNIT`                         | BACKEND-UNIT         | ✅ Met          |
| `AC-US-AUTH-001-07`  | `PS-FRONTEND-E2E`                         | FRONTEND-E2E         | ✅ Met          |
| `AC-US-AUTH-001-08`  | `PS-FRONTEND-UNIT`                        | FRONTEND-BROWSER     | 🔎 Unverified   |
| `AC-US-AUTH-001-09`  | `PS-BACKEND-UNIT`                         | BACKEND-UNIT         | ✅ Met          |
| `AC-US-AUTH-001-10`  | `PS-FRONTEND-BROWSER`                     | FRONTEND-BROWSER     | ✅ Met          |
| `AC-US-AUTH-001-11`  | `PS-FRONTEND-BROWSER`                     | Not assessed         | 🔎 Unverified   |
| `AC-US-AUTH-001-12`  | `PS-FRONTEND-BROWSER`                     | FRONTEND-BROWSER     | ✅ Met          |
| `AC-US-AUTH-001-13`  | `PS-FRONTEND-E2E` + `PS-FRONTEND-BROWSER` | FRONTEND-BROWSER-E2E | ✅ Met          |
| `AC-US-AUTH-001-14`  | `PS-FRONTEND-UNIT`                        | FRONTEND-UNIT        | ✅ Met          |
| `AC-US-AUTH-001-15`  | `PS-FRONTEND-BROWSER`                     | FRONTEND-BROWSER     | ✅ Met          |
| `AC-US-AUTH-001-16`  | `PS-FRONTEND-UNIT`                        | Not assessed         | 🔎 Unverified   |
| `AC-US-AUTH-001-17`  | `PS-FRONTEND-UNIT`                        | FRONTEND-UNIT        | ✅ Met          |
| `AC-US-AUTH-001-18`  | `PS-FRONTEND-UNIT`                        | FRONTEND-UNIT        | ✅ Met          |

## FEAT-AUTH-002: Sign in to the Backoffice

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-AUTH-002: Sign in to the Backoffice

**As a** platform administrator\
**I want to** authenticate with my wallet and persisted administrator role\
**So that** I can access protected backoffice capabilities

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-AUTH-002-01` A platform administrator can connect a wallet, sign a SIWE message, and access the backoffice.
- [x] `AC-US-AUTH-002-02` Wallet connection can be completed before the authentication message is signed.

##### Business Rules

- [x] `AC-US-AUTH-002-03` Protected backoffice capabilities require an authenticated user with an administrator or super-administrator role.
- [x] `AC-US-AUTH-002-04` Successful backoffice authentication persists the access token and authenticated wallet address.
- [x] `AC-US-AUTH-002-05` Logging out clears the persisted session, disconnects the wallet, and returns the user to login.

##### Edge & Error Cases

- [x] `AC-US-AUTH-002-06` A missing access token or wallet address redirects the user to login.
- [x] `AC-US-AUTH-002-07` An authenticated user without an administrator role is denied access to protected backoffice capabilities.
- [x] `AC-US-AUTH-002-08` A failed token or user validation clears the persisted backoffice session and redirects the user to login.
- [x] `AC-US-AUTH-002-09` A failed backoffice sign-in distinguishes declined wallet prompts, network mismatch, backend rejection, and
      connectivity problems.
- [ ] `AC-US-AUTH-002-10` A saved administrator profile cannot grant entry to a protected backoffice route when the current token has
      expired or been replaced by an unverified token.

#### Test Coverage

| Acceptance Criterion | Proof Strategy                          | Current Evidence              | Status          |
| -------------------- | --------------------------------------- | ----------------------------- | --------------- |
| `AC-US-AUTH-002-01`  | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | DASHBOARD-UNIT                | ⚠️ Insufficient |
| `AC-US-AUTH-002-02`  | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-AUTH-002-03`  | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed                  | 🔎 Unverified   |
| `AC-US-AUTH-002-04`  | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-AUTH-002-05`  | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-AUTH-002-06`  | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-AUTH-002-07`  | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | BACKEND-UNIT + DASHBOARD-UNIT | ✅ Met          |
| `AC-US-AUTH-002-08`  | `PS-DASHBOARD-UNIT`                     | Not assessed                  | 🔎 Unverified   |
| `AC-US-AUTH-002-09`  | `PS-DASHBOARD-UNIT`                     | Not assessed                  | 🔎 Unverified   |

The following previous-format assessment remains pending a supported proof-boundary decision.

| Acceptance Criterion | Proof Strategy      | Current Evidence | Status        |
| -------------------- | ------------------- | ---------------- | ------------- |
| `AC-US-AUTH-002-10`  | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

## FEAT-AUTH-004: Resume after a Wallet Network Change

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-AUTH-004: Resume after a Wallet Network Change

**As a** portal user with an authenticated session\
**I want to** return my wallet to the application's network after a network change\
**So that** I can resume my company session on the intended network

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-AUTH-004-01` Returning the connected wallet to the configured network restores the same authenticated route without requiring
      another login.
- [x] `AC-US-AUTH-004-02` A user can request the configured network from the locked session.

##### Business Rules

- [x] `AC-US-AUTH-004-03` An authenticated session on another or an unknown wallet network cannot interact with the protected workspace,
      including open transaction dialogs.
- [x] `AC-US-AUTH-004-04` Network recovery does not automatically submit or replay a transaction.
- [x] `AC-US-AUTH-004-05` If the connected wallet differs from the authenticated account, the workspace locks. Disconnecting the wallet ends
      the session so the user can sign in again.

##### Edge & Error Cases

- [x] `AC-US-AUTH-004-06` A rejected, failed or unsupported network switch keeps the session locked and allows a deliberate retry without
      repeated automatic requests.
- [x] `AC-US-AUTH-004-07` Transaction requests still being prepared when the wallet changes network are bound to the configured chain or
      rejected before submission; already submitted wallet requests are not cancelled by the screen lock.

#### Test Coverage

| Acceptance Criterion | Proof Strategy        | Current Evidence | Status          |
| -------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-AUTH-004-01`  | `PS-FRONTEND-BROWSER` | FRONTEND-BROWSER | ✅ Met          |
| `AC-US-AUTH-004-02`  | `PS-FRONTEND-BROWSER` | FRONTEND-BROWSER | ✅ Met          |
| `AC-US-AUTH-004-03`  | `PS-FRONTEND-BROWSER` | None verified    | ⚠️ Insufficient |
| `AC-US-AUTH-004-04`  | `PS-FRONTEND-BROWSER` | None verified    | ⚠️ Insufficient |
| `AC-US-AUTH-004-05`  | `PS-FRONTEND-UNIT`    | Not assessed     | 🔎 Unverified   |
| `AC-US-AUTH-004-06`  | `PS-FRONTEND-BROWSER` | Not assessed     | 🔎 Unverified   |
| `AC-US-AUTH-004-07`  | `PS-FRONTEND-UNIT`    | Not assessed     | 🔎 Unverified   |

**Cross-domain relationship:** This is a shared session policy consumed by every authenticated client route, including Accounts, Payroll,
governance, Contract Management and Safe. Each domain retains its operation, authorization and signature rules. The
[shared contract-interaction owner](../../implementation/contract-interactions/README.md) documents submission boundaries and exceptions.

## Human Validation

Validated on 2026-11-07 by the product owner for US-AUTH-001 and US-AUTH-004. The review covered retry after a declined wallet signature,
restoring a protected client page after reload, and resuming the same page after returning to the configured wallet network.

## Known Gaps

- The browser test for `AC-US-AUTH-004-03` exercises a different known network, not an unknown network. The recovery test for
  `AC-US-AUTH-004-04` does not exercise replay of a previously prepared or submitted request.
- `AC-US-AUTH-002-10`: the backoffice guard can reuse an address-keyed profile across tokens. The role and rejection tests exercise a fresh
  profile check. Closing this gap requires a test that changes or expires the token after caching the administrator profile and verifies
  that the next protected navigation requires confirmation.

### Retired story

`US-AUTH-003` described recovery inside the existing sign-in flow. Its client criteria moved to `AC-US-AUTH-001-13`–`AC-US-AUTH-001-18`.
Former criteria `003-03` and `003-08` are consolidated under `001-15`, and `003-07` is included in `001-14`. The backoffice error criterion
`003-05` moved to `002-09`, and the wallet-account mismatch criterion `003-09` is covered by `004-05`. The retired story ID remains
reserved.

## Implementation Evidence

**Implementation evidence reviewed against:** `162ba4cb44b1b44b619a17d096c1c86b4404b6e9`

- [Network lock screen](../../../app/src/components/layout/NetworkLockScreen.vue),
  [network-lock tests](../../../app/src/components/layout/__tests__/NetworkLockScreen.spec.ts),
  [browser network-recovery journey](../../../app/test/e2e/wallet-network.spec.ts), and
  [E2E wallet network fixture](../../../app/src/e2e/mockConnector.ts)
- [Client login page](../../../app/src/views/LoginView.vue), [session guard](../../../app/src/router/index.ts), and
  [browser session-restoration tests](../../../app/test/e2e/login.spec.ts), and
  [browser session failure and recovery tests](../../../app/test/e2e/auth-session.spec.ts)
- [Integrated client authentication tests](../../../app/test/e2e/authentication.integrated.spec.ts)
- [Client SIWE orchestration](../../../app/src/composables/useSiwe.ts)
- [Client SIWE tests](../../../app/src/composables/__tests__/useSiwe.spec.ts)
- [Dashboard login page](../../../dashboard/app/pages/login.vue)
- [Dashboard SIWE orchestration](../../../dashboard/app/composables/useSiwe.ts)
- [Dashboard route guard](../../../dashboard/app/middleware/auth.global.ts)
- [Dashboard login error classification](../../../dashboard/app/utils/loginError.ts) and
  [backoffice authentication tests](../../../dashboard/test/authentication.spec.ts)
- [Backend SIWE controller](../../../backend/src/controllers/authController.ts)
- [Backend authentication middleware](../../../backend/src/middleware/authMiddleware.ts)
- [Backend authentication tests](../../../backend/src/controllers/__tests__/authController.test.ts)

### Test-suite ownership

- [Authentication API tests](../../../app/src/api/__tests__/auth.api.spec.ts),
  [login view tests](../../../app/src/views/__tests__/LoginView.spec.ts),
  [lock-screen tests](../../../app/src/components/layout/__tests__/LockScreen.spec.ts), and
  [application session-boundary tests](../../../app/src/__tests__/App.spec.ts)

## Related Documentation

- [Client Navigation implementation](../../implementation/client-navigation/README.md)
- [Authentication implementation](../../implementation/authentication/README.md)
- [RBAC implementation](../../implementation/rbac/README.md)
- [Security Standards](../../platform/security.md)
