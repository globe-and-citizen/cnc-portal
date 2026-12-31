# Backoffice Contract Operations — User Stories

**Scope:** Administrator inspection of the versioned contract registry and synchronization of stored company Officer-version metadata at
`/contracts/history` and `/contracts/versions`

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- Backoffice Contract Operations is a platform-wide administrator capability. The dashboard guard and the synchronization API require an
  authenticated `ROLE_ADMIN` or `ROLE_SUPER_ADMIN` user.
- Contract history is a read-only view of the version registry bundled with the dashboard. It lists deployment generations and the
  configured beacon, implementation, Officer, and upgrade-authority references for each contract.
- An Officer is the on-chain contract suite attached to a company. The persisted `TeamOfficer` record is the technical company-Officer
  model; it stores the detected version for the company and its historical generations.
- Version synchronization probes every stored current and historical Officer. It first reads `version()` and, for older Officers, falls back
  to the proxy beacon matched against the version registry. The operation changes only the persisted version metadata; it does not deploy,
  upgrade, pause, or otherwise alter a contract.
- An unresolved Officer is kept unchanged rather than receiving a guessed version. The resulting report distinguishes updated, unchanged,
  and unresolved records.

## Lifecycle

```mermaid
flowchart LR
    Admin[Administrator signs in] --> Guard{Administrator role?}
    Guard -->|No| Denied[Login or access denied]
    Guard -->|Yes| History[Open contract history]
    History --> Registry[Inspect configured generations and contract references]
    Guard -->|Yes| Versions[Open Officer version sync]
    Versions --> Audit[Load all companies and Officer histories]
    Audit --> Probe[Probe version or registered beacon]
    Probe --> Result{Version resolved?}
    Result -->|No| Unresolved[Keep stored metadata unchanged]
    Result -->|Yes| Preview[Compare detected and stored versions]
    Preview --> Changes{Changes detected?}
    Changes -->|No| Aligned[Report alignment]
    Changes -->|Yes| Confirm[Administrator confirms sync]
    Confirm --> Persist[Update persisted Officer-version metadata]
    Persist --> Report[Review update report]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Platform administrator"]
  subgraph module["Module use cases"]
    uc0(["Inspect the contract deployment registry<br/>US-CONTRACT-OPS-001 · 🧪 Validation"])
    uc1(["Audit stored Officer-version metadata<br/>US-CONTRACT-OPS-002 · 🚧 In Progress"])
    uc2(["Synchronize Officer-version metadata<br/>US-CONTRACT-OPS-003 · 🧪 Validation"])
  end
  actor0 --- uc0
  actor0 --- uc1
  actor0 --- uc2
```

## Status Overview

| User Story                                                                           | Feature                                  | Actor                  | Status         | Intended Scope |
| ------------------------------------------------------------------------------------ | ---------------------------------------- | ---------------------- | -------------- | -------------- |
| [US-CONTRACT-OPS-001](#us-contract-ops-001-inspect-the-contract-deployment-registry) | Inspect the contract deployment registry | Platform administrator | 🧪 Validation  | Not assessed   |
| [US-CONTRACT-OPS-002](#us-contract-ops-002-audit-stored-officer-version-metadata)    | Audit stored Officer-version metadata    | Platform administrator | 🚧 In Progress | Not assessed   |
| [US-CONTRACT-OPS-003](#us-contract-ops-003-synchronize-officer-version-metadata)     | Synchronize Officer-version metadata     | Platform administrator | 🧪 Validation  | Not assessed   |

## Test Coverage Overview

Coverage targets compare each criterion with its required representative evidence. Static references are not a current passing run; the
generated coverage report inventories test references; CI retains execution results. Known assertion gaps remain insufficient even when a
static reference has the expected layer label.

| User Story          | Main Journey | Coverage Target                             | Gaps                                         |
| ------------------- | ------------ | ------------------------------------------- | -------------------------------------------- |
| US-CONTRACT-OPS-001 | Not required | 🔎 0/9 met · 9 unverified                   | 9 AC unverified                              |
| US-CONTRACT-OPS-002 | Not required | ⚠️ 5/11 met · 1 insufficient · 5 unverified | `AC-US-CONTRACT-OPS-002-06`; 5 AC unverified |
| US-CONTRACT-OPS-003 | Not required | ⚠️ 4/11 met · 1 insufficient · 6 unverified | `AC-US-CONTRACT-OPS-003-10`; 6 AC unverified |

Proof obligations use the [shared proof-strategy registry](../../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-CONTRACT-OPS-001: Inspect the Contract Deployment Registry

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-OPS-001: Inspect the Contract Deployment Registry

**As a** platform administrator\
**I want to** inspect the configured contract deployment generations and their upgrade history\
**So that** I can understand which contract references belong to each recorded platform generation

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-OPS-001-01` An authenticated administrator can open the contract-history journey.
- [x] `AC-US-CONTRACT-OPS-001-02` The journey lists each configured generation with its version, deployment date, source revision, supported
      on-chain version range, and Officer reference.
- [x] `AC-US-CONTRACT-OPS-001-03` The journey groups each configured contract's generation history and identifies its proxy type, beacon
      reference when present, implementation reference, and current-generation status.
- [x] `AC-US-CONTRACT-OPS-001-04` An administrator can inspect the configured upgrade authority for a contract reference.

##### Business Rules

- [x] `AC-US-CONTRACT-OPS-001-05` Contract history is read-only and does not modify a contract, deployment record, or company metadata.
- [x] `AC-US-CONTRACT-OPS-001-06` A current generation is distinguished from historical generations in the registry view.
- [x] `AC-US-CONTRACT-OPS-001-07` A contract is included in the history when it has an implementation entry in at least one configured
      generation.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-OPS-001-08` A generation without a configured beacon remains represented as a transparent-proxy contract rather than
      as a missing contract.
- [x] `AC-US-CONTRACT-OPS-001-09` A missing configured address is presented as unavailable rather than as a fabricated address.

#### Test Coverage

| Acceptance Criterion        | Proof Strategy      | Current Evidence | Status        |
| --------------------------- | ------------------- | ---------------- | ------------- |
| `AC-US-CONTRACT-OPS-001-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-CONTRACT-OPS-001-09` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** Dashboard authentication, administrator role, and the bundled version registry

## FEAT-CONTRACT-OPS-002: Audit Stored Officer-Version Metadata

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-OPS-002: Audit Stored Officer-Version Metadata

**As a** platform administrator\
**I want to** preview which company Officer-version records differ from their detected on-chain generation\
**So that** I can decide whether a platform-wide metadata synchronization is needed

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-OPS-002-01` An authenticated administrator can open the Officer-version synchronization journey.
- [x] `AC-US-CONTRACT-OPS-002-02` The audit includes archived companies and every stored current and historical Officer record.
- [x] `AC-US-CONTRACT-OPS-002-03` The audit compares each persisted version with a direct Officer `version()` result, falling back to its
      recognized proxy beacon when necessary.
- [x] `AC-US-CONTRACT-OPS-002-04` The preview identifies the company, Officer address, current or historical generation, stored version,
      detected version, detection source, and proposed change for every loaded Officer.
- [x] `AC-US-CONTRACT-OPS-002-05` An administrator can limit the visible preview to records that would change or inspect all loaded records.

##### Business Rules

- [x] `AC-US-CONTRACT-OPS-002-06` A directly reported Officer version takes precedence over a version inferred from a recognized beacon.
- [x] `AC-US-CONTRACT-OPS-002-07` An Officer whose version cannot be resolved is reported as unresolved and is not proposed for update.
- [x] `AC-US-CONTRACT-OPS-002-08` A preview is read-only until an administrator explicitly confirms the synchronization.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-OPS-002-09` A platform with no stored Officers reports that no records are available for the audit.
- [ ] `AC-US-CONTRACT-OPS-002-10` A failed company-list or Officer-history read is reported as a data-load failure instead of a completed
      empty audit.
- [ ] `AC-US-CONTRACT-OPS-002-11` An unavailable version and beacon probe is distinguished from an Officer whose generation is genuinely
      unrecognized.

#### Test Coverage

| Acceptance Criterion        | Proof Strategy                          | Current Evidence              | Status          |
| --------------------------- | --------------------------------------- | ----------------------------- | --------------- |
| `AC-US-CONTRACT-OPS-002-01` | `PS-DASHBOARD-UNIT`                     | Not assessed                  | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-002-02` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed                  | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-002-03` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | BACKEND-UNIT + DASHBOARD-UNIT | ✅ Met          |
| `AC-US-CONTRACT-OPS-002-04` | `PS-DASHBOARD-UNIT`                     | Not assessed                  | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-002-05` | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-CONTRACT-OPS-002-06` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | DASHBOARD-UNIT                | ⚠️ Insufficient |
| `AC-US-CONTRACT-OPS-002-07` | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-CONTRACT-OPS-002-08` | `PS-DASHBOARD-UNIT`                     | BACKEND-UNIT + DASHBOARD-UNIT | ✅ Met          |
| `AC-US-CONTRACT-OPS-002-09` | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT                | ✅ Met          |
| `AC-US-CONTRACT-OPS-002-10` | `PS-DASHBOARD-UNIT`                     | Not assessed                  | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-002-11` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed                  | 🔎 Unverified   |

**Dependencies:** US-CONTRACT-OPS-001, dashboard authentication, administrator role, company Officer records, and on-chain read access

## FEAT-CONTRACT-OPS-003: Synchronize Officer-Version Metadata

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-OPS-003: Synchronize Officer-Version Metadata

**As a** platform administrator\
**I want to** apply the reviewed Officer-version changes after confirmation\
**So that** stored company metadata remains aligned with the detected contract generation

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-OPS-003-01` An administrator can start synchronization only after the preview detects at least one update and the
      administrator confirms it.
- [x] `AC-US-CONTRACT-OPS-003-02` The synchronization scans every stored Officer record and returns counts and per-record results for
      updated, unchanged, and unresolved records.
- [x] `AC-US-CONTRACT-OPS-003-03` A resolved version difference updates only the persisted Officer-version metadata.
- [x] `AC-US-CONTRACT-OPS-003-04` The dashboard refreshes affected company and Officer caches after a successful synchronization.

##### Business Rules

- [x] `AC-US-CONTRACT-OPS-003-05` The synchronization API requires an authenticated administrator in addition to the dashboard route guard.
      _(API)_
- [x] `AC-US-CONTRACT-OPS-003-06` An unresolved Officer remains unchanged rather than receiving a default or guessed version. _(API)_
- [x] `AC-US-CONTRACT-OPS-003-07` Historical Officer generations are included in the synchronization as well as current generations. _(API)_
- [x] `AC-US-CONTRACT-OPS-003-08` The synchronization does not deploy, upgrade, pause, or otherwise modify any on-chain contract.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-OPS-003-09` A failed synchronization reports failure without presenting the run as complete.
- [x] `AC-US-CONTRACT-OPS-003-10` When the server resolves a version differently from the dashboard preview, the journey reports that
      divergence.
- [x] `AC-US-CONTRACT-OPS-003-11` A synchronization request with no detected changes completes without rewriting an Officer record. _(API)_

#### Test Coverage

| Acceptance Criterion        | Proof Strategy                          | Current Evidence | Status          |
| --------------------------- | --------------------------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-OPS-003-01` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-02` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-03` | `PS-BACKEND-UNIT`                       | BACKEND-UNIT     | ✅ Met          |
| `AC-US-CONTRACT-OPS-003-04` | `PS-DASHBOARD-UNIT`                     | DASHBOARD-UNIT   | ✅ Met          |
| `AC-US-CONTRACT-OPS-003-05` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-06` | `PS-BACKEND-UNIT`                       | BACKEND-UNIT     | ✅ Met          |
| `AC-US-CONTRACT-OPS-003-07` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-08` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-09` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-CONTRACT-OPS-003-10` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | DASHBOARD-UNIT   | ⚠️ Insufficient |
| `AC-US-CONTRACT-OPS-003-11` | `PS-BACKEND-UNIT`                       | BACKEND-UNIT     | ✅ Met          |

**Dependencies:** US-CONTRACT-OPS-002, dashboard authentication, administrator role, and on-chain read access

## Known Gaps

- Contract history is a bundled registry view. It does not independently verify every historical deployment reference against the chain at
  viewing time (`US-CONTRACT-OPS-001`).
- A failed company-list or Officer-history request can appear as an empty audit because the audit composable has no distinct query-error
  state (`US-CONTRACT-OPS-002`).
- An unreachable version or beacon probe and an unrecognized Officer both appear as unresolved, so an administrator cannot distinguish the
  source of that result (`US-CONTRACT-OPS-002`).
- Focused dashboard tests exercise contract-history display and Officer-version synchronization, but their assertions have not yet been
  fully reviewed against every acceptance criterion. Backend controller and version-resolution tests also exist; human validation remains
  required.
- `AC-US-CONTRACT-OPS-003-01` describes the dashboard preview-and-confirmation journey, not an API precondition: an authorized caller can
  invoke the synchronization endpoint directly. `AC-US-CONTRACT-OPS-002-04` and `002-08` have backend references for narrower server fields
  and dry-run behaviour, not proof of the complete dashboard preview.
- A failed version probe can be counted as an unresolved result in a completed report. The current mutation-failure test does not establish
  every failure outcome promised by `AC-US-CONTRACT-OPS-003-09`.

## Implementation Evidence

Shared server registration also exposes public [market cache routes](../../../implementation/market-data-cache/README.md). Administrator
authorization on Officer operations remains required.

**Implementation evidence reviewed against:** `fcc6f3c18d73110697497451a97c3331a1646b5c`

- [Dashboard navigation](../../../../dashboard/app/layouts/default.vue),
  [administrator route guard](../../../../dashboard/app/middleware/auth.global.ts),
  [contract history page](../../../../dashboard/app/pages/contracts/history.vue), and
  [Officer-version synchronization page](../../../../dashboard/app/pages/contracts/versions.vue)
- [Version registry integration](../../../../dashboard/app/composables/useContractRegistry.ts) and
  [contract-history card](../../../../dashboard/app/components/contracts/ContractHistoryCard.vue), whose deployment dates use the
  [canonical dashboard formatter](../../../../dashboard/app/utils/format/)
- [Officer-version audit](../../../../dashboard/app/composables/useOfficerVersionAudit.ts),
  [version synchronization mutation](../../../../dashboard/app/queries/contract.query.ts), and
  [Officer-version table](../../../../dashboard/app/components/contracts/OfficerVersionTable.vue)
- [Synchronization API client](../../../../dashboard/app/api/contract.ts),
  [administrator route registration](../../../../backend/src/config/serverConfig.ts),
  [contract controller](../../../../backend/src/controllers/contractController.ts),
  [synchronization route](../../../../backend/src/routes/officerVersionRoutes.ts), and
  [synchronization controller](../../../../backend/src/controllers/officerVersionController.ts)
- [Officer-version resolution](../../../../backend/src/utils/officerVersion.ts),
  [shared chain client](../../../../backend/src/utils/viem.config.ts),
  [controller tests](../../../../backend/src/controllers/__tests__/officerVersionController.test.ts), and
  [version-resolution tests](../../../../backend/src/utils/__tests__/officerVersion.test.ts)

## Related Documentation

- [Backoffice Feature Inventory](../README.md)
- [Product Feature Inventory](../../README.md)
- [Contract feature documentation](../../../contracts/features/README.md)
- [Contract Management](../../contract-management/README.md)

_[← Back to feature inventory](../../README.md)_
