# Backoffice Companies Operations — User Stories

**Scope:** Read-only administrator oversight of platform companies, their current profile, Officer generations, contracts, and supported
on-chain balances from the technical `/teams` and `/teams/:id` routes

**Last reviewed:** 2026-08-27

These acceptance criteria follow the
[feature documentation review contract](../../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- A **company** is the product term for the technical `team` record and its `/teams` routes. This document uses _company_ for the
  administrator's outcome and uses _team_ only when identifying a technical API or source artifact.
- **Companies operations** is the administrator dashboard's read-only oversight capability. It does not create, edit, archive, delete, or
  change a company's membership; those workspace actions belong to [Companies and workspace](../../companies/README.md).
- Dashboard navigation and the platform-wide company-list API both require an authenticated `ROLE_ADMIN` or `ROLE_SUPER_ADMIN` user.
- The default dashboard list includes active companies only. Its list view displays a membership count rather than member identities and
  provides no control to include archived companies. The underlying administrator API also returns member names and addresses; the UI
  presentation is not a data-minimization guarantee for that API.
- An **Officer generation** is one deployed Officer for a company. The current generation is the head of its succession chain; older
  generations remain visible for operational history. Contracts not associated with an Officer generation are shown as shared,
  version-independent contracts.
- Balance views cover the native token and the supported stablecoins held by the supported value-holding contract types. The stablecoin
  total is an approximate dollar value; the native-token balance is displayed separately and is not priced into that total.

## Lifecycle

```mermaid
flowchart LR
    Admin[Administrator signs in] --> Guard{Administrator role?}
    Guard -->|No| Denied[Login or access denied]
    Guard -->|Yes| List[Open Companies operations]
    List --> Overview[Review active-company and value overview]
    List --> Find[Filter, sort, or paginate companies]
    Find --> Company[Open a company]
    Company --> Profile[Review company profile]
    Company --> Generations[Review Officer generations]
    Generations --> Contracts[Inspect contracts, balances, and logs]
    List --> Refresh[Refresh platform list]
    Refresh --> List
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Platform administrator"]
  subgraph module["Module use cases"]
    uc0(["Access and inspect platform companies<br/>US-TEAM-OPS-001 · ✅ Done"])
    uc1(["Inspect a company profile<br/>US-TEAM-OPS-002 · ✅ Done"])
    uc2(["Investigate Officer contracts and balances<br/>US-TEAM-OPS-003 · 🚧 In Progress"])
  end
  actor0 --- uc0
  actor0 --- uc1
  actor0 --- uc2
```

## Status Overview

| User Story                                                                     | Feature                                    | Actor                  | Status         | Intended Scope |
| ------------------------------------------------------------------------------ | ------------------------------------------ | ---------------------- | -------------- | -------------- |
| [US-TEAM-OPS-001](#us-team-ops-001-access-and-inspect-platform-companies)      | Access and inspect platform companies      | Platform administrator | ✅ Done        | Not assessed   |
| [US-TEAM-OPS-002](#us-team-ops-002-inspect-a-company-profile)                  | Inspect a company profile                  | Platform administrator | ✅ Done        | Not assessed   |
| [US-TEAM-OPS-003](#us-team-ops-003-investigate-officer-contracts-and-balances) | Investigate Officer contracts and balances | Platform administrator | 🚧 In Progress | Not assessed   |

## Test Coverage Overview

Coverage targets compare each criterion with its required representative evidence. Static references are not a current passing run; the
generated coverage report inventories test references; CI retains execution results. Known assertion gaps remain insufficient even when a
static reference has the expected layer label.

| User Story      | Main Journey | Coverage Target                             | Gaps                                     |
| --------------- | ------------ | ------------------------------------------- | ---------------------------------------- |
| US-TEAM-OPS-001 | Not required | ⚠️ 1/11 met · 1 insufficient · 9 unverified | `AC-US-TEAM-OPS-001-01`; 9 AC unverified |
| US-TEAM-OPS-002 | Not required | 🔎 0/6 met · 6 unverified                   | 6 AC unverified                          |
| US-TEAM-OPS-003 | Not required | 🔎 0/14 met · 14 unverified                 | 14 AC unverified                         |

Proof obligations use the [shared proof-strategy registry](../../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-TEAM-OPS-001: Access and Inspect Platform Companies

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-TEAM-OPS-001: Access and Inspect Platform Companies

**As a** platform administrator\
**I want to** access and inspect the active companies across the platform\
**So that** I can identify the company that needs operational follow-up

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-TEAM-OPS-001-01` An authenticated administrator or super administrator can open Companies operations and load the active
      platform company list.
- [x] `AC-US-TEAM-OPS-001-02` The overview reports the number of listed companies, their combined membership count, the number with a
      current Officer, and the average members per listed company.
- [x] `AC-US-TEAM-OPS-001-03` An administrator can inspect the supported on-chain value held by listed companies and the current versus
      legacy Officer-beacon summary.
- [x] `AC-US-TEAM-OPS-001-04` An administrator can filter the list by company name, sort the available operational columns, paginate the
      filtered result, and open a selected company.

##### Business Rules

- [x] `AC-US-TEAM-OPS-001-05` A visitor without a session is redirected to sign in, and an authenticated user without an administrator role
      is sent to access denied before using the dashboard journey.
- [x] `AC-US-TEAM-OPS-001-06` The default platform list excludes archived companies.
- [x] `AC-US-TEAM-OPS-001-07` The dashboard list displays each company's membership count rather than individual member identities.
- [x] `AC-US-TEAM-OPS-001-08` The platform-wide company-list API, implemented by the technical `/teams` endpoint, independently restricts
      unfiltered results to administrator roles. _(API)_

##### Edge & Error Cases

- [x] `AC-US-TEAM-OPS-001-09` A failed company-list request is reported as a loading error instead of being presented as a successful
      refresh.
- [x] `AC-US-TEAM-OPS-001-10` A platform with no active companies produces an empty list and zero-valued company summary.
- [x] `AC-US-TEAM-OPS-001-11` An administrator can request a fresh platform company list after an earlier load.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy                          | Current Evidence | Status          |
| ----------------------- | --------------------------------------- | ---------------- | --------------- |
| `AC-US-TEAM-OPS-001-01` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | BACKEND-UNIT     | ⚠️ Insufficient |
| `AC-US-TEAM-OPS-001-02` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-03` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-04` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-05` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-06` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-07` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-08` | `PS-BACKEND-UNIT`                       | BACKEND-UNIT     | ✅ Met          |
| `AC-US-TEAM-OPS-001-09` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-10` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-TEAM-OPS-001-11` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified   |

**Dependencies:** Dashboard authentication and administrator roles

## FEAT-TEAM-OPS-002: Inspect a Company Profile

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-TEAM-OPS-002: Inspect a Company Profile

**As a** platform administrator\
**I want to** open a company and inspect its current identity and ownership\
**So that** I can establish the operational context before investigating its contracts

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-TEAM-OPS-002-01` An administrator can open a listed company and inspect its name, identifier, description when present, owner,
      creation date, and current Officer version when one exists.
- [x] `AC-US-TEAM-OPS-002-02` An administrator can return from the company profile to the platform company list.

##### Business Rules

- [x] `AC-US-TEAM-OPS-002-03` The company-detail API permits an administrator to inspect a company even when the administrator is not a
      member of that company.
- [x] `AC-US-TEAM-OPS-002-04` The dashboard exposes no administrator controls for creating, editing, archiving, deleting, or changing a
      company's membership.

##### Edge & Error Cases

- [x] `AC-US-TEAM-OPS-002-05` Loading a company profile displays a pending state until its details are available.
- [x] `AC-US-TEAM-OPS-002-06` An unavailable or failed company-detail request reports that the company could not be loaded.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy                          | Current Evidence | Status        |
| ----------------------- | --------------------------------------- | ---------------- | ------------- |
| `AC-US-TEAM-OPS-002-01` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-002-02` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-002-03` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-002-04` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-002-05` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-002-06` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |

**Dependencies:** US-TEAM-OPS-001

## FEAT-TEAM-OPS-003: Investigate Officer Contracts and Balances

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-TEAM-OPS-003: Investigate Officer Contracts and Balances

**As a** platform administrator\
**I want to** inspect a company's Officer generations, contracts, balances, and event history\
**So that** I can investigate its deployed operational surface and held value

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-TEAM-OPS-003-01` An administrator can inspect the current and legacy Officer generations associated with a listed company.
- [x] `AC-US-TEAM-OPS-003-02` An administrator can inspect contracts grouped by their Officer generation and separately identify shared,
      version-independent contracts.
- [x] `AC-US-TEAM-OPS-003-03` Each displayed contract exposes its type, address, deployer, and event-log history. The decoder includes
      generated event signatures from the V0, V0.1, V1, and V2 ABI snapshots.
- [x] `AC-US-TEAM-OPS-003-04` Supported value-holding contracts expose their current native-token and supported-stablecoin balances,
      including an explicit zero when no supported balance is held.

##### Business Rules

- [x] `AC-US-TEAM-OPS-003-05` A generation is identified as current only when it has no successor in that company's Officer sequence.
- [x] `AC-US-TEAM-OPS-003-06` Contracts that do not hold supported value are not assigned a balance in the contract detail view.
- [x] `AC-US-TEAM-OPS-003-07` Stablecoin totals remain an approximate dollar value, while native-token balances remain outside that dollar
      total.

##### Edge & Error Cases

- [x] `AC-US-TEAM-OPS-003-08` A company with no deployed Officer contracts reports that no contracts are available rather than implying a
      deployment.
- [x] `AC-US-TEAM-OPS-003-09` A failed Officer-generation request reports that contract versions could not be loaded.
- [x] `AC-US-TEAM-OPS-003-10` A failed event-log request reports the retrieval failure instead of presenting an empty event history as
      successful.
- [x] `AC-US-TEAM-OPS-003-11` A bounded scan that has not reached genesis is marked incomplete and offers a way to load older ranges.
- [x] `AC-US-TEAM-OPS-003-12` An event that cannot be decoded remains visible with its raw topics and data.
- [x] `AC-US-TEAM-OPS-003-13` A failed range preserves already loaded events and offers a retry of the remaining history.
- [x] `AC-US-TEAM-OPS-003-14` Each contract history can be scanned back to the configured chain's genesis without assuming that an imported
      contract was created after the CNC deployment.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy                          | Current Evidence | Status        |
| ----------------------- | --------------------------------------- | ---------------- | ------------- |
| `AC-US-TEAM-OPS-003-01` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-02` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-03` | `PS-DASHBOARD-UNIT` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-04` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-05` | `PS-BACKEND-UNIT`                       | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-06` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-07` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-08` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-09` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-10` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-11` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-12` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-13` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-TEAM-OPS-003-14` | `PS-DASHBOARD-UNIT`                     | Not assessed     | 🔎 Unverified |

**Dependencies:** US-TEAM-OPS-002 and available backend and chain data

## Human Validation

Validated on 2026-08-27 against the administrator access boundary, company-list and company-profile journeys, Officer and balance
investigation, and the independent API role enforcement described below.

The validation date is historical and does not validate the new progressive log investigation. The logs flow has unit/component evidence and
a bounded read-only RPC sample, but still requires a browser journey and human validation. A failed balance read can currently appear as
zero in the list recap or detail view; `AC-US-TEAM-OPS-001-03` and `AC-US-TEAM-OPS-003-04` still need failure-versus-confirmed-zero proof.

## Implementation Evidence

Contract log scanning starts from a pinned current block and reads older contiguous ranges in bounded batches. It reduces the range after
recognized provider range-limit errors, preserves successfully scanned ranges when a later request fails, and allows the operator to retry
or load older history. Genesis is the universal lower boundary because the backend does not record a deployment block for every team
contract and an imported Safe may predate CNC. The old Polygon-only boundary, block 79743826, corresponds to 2025-12-01 UTC and precedes the
V0–V2 CNC registry deployment dates, but it does not prove a complete history for imported contracts or other chains. Scanning is complete
only when the operator reaches genesis; a provider can still be unavailable or lack historical data.

The company payload lists every Safe the company registered, disabled ones included. The profile and balance recap keep only its default
Safe, the latest activated one not disabled, among the live contracts, so they count that Safe.

**Implementation evidence reviewed against:** `a8778ce35cf19d68ffd8f8875424b3a4c804bc31`

- [Dashboard navigation](../../../../dashboard/app/layouts/default.vue),
  [administrator route guard](../../../../dashboard/app/middleware/auth.global.ts), and
  [Companies operations entry page](../../../../dashboard/app/pages/teams/index.vue)
- [Company list, filtering, sorting, pagination, and value overview](../../../../dashboard/app/components/teams/TeamsList.vue),
  [project TVL summary](../../../../dashboard/app/components/teams/ProjectTvlCard.vue),
  [Officer history](../../../../dashboard/app/components/teams/TeamOfficersCell.vue),
  [company-list integration](../../../../dashboard/app/composables/useTeams.ts), and
  [supported balance recap](../../../../dashboard/app/composables/useTeamsBalanceRecaps.ts)
- [Company profile](../../../../dashboard/app/pages/teams/%5Bid%5D.vue),
  [Officer and contract grouping](../../../../dashboard/app/components/teams/TeamContractGroups.vue),
  [default Safe selection](../../../../dashboard/app/utils/teamSafes.ts),
  [contract balances](../../../../dashboard/app/components/teams/ContractBalance.vue),
  [stablecoin balance query](../../../../dashboard/app/queries/contractTokenBalances.query.ts), and
  [contract logs](../../../../dashboard/app/components/teams/ContractLogs.vue), and
  [contract log query](../../../../dashboard/app/queries/contractLogs.query.ts),
  [bounded log scanner and generation-aware decoding](../../../../dashboard/app/utils/contractLogPages.ts),
  [log scanner tests](../../../../dashboard/test/contractLogPages.spec.ts),
  [query tests](../../../../dashboard/test/contractLogsQuery.spec.ts), and
  [log state tests](../../../../dashboard/test/contractLogsView.spec.ts)
- [Company routes](../../../../backend/src/routes/teamRoutes.ts),
  [company controller](../../../../backend/src/controllers/teamController.ts), and
  [company-controller coverage](../../../../backend/src/controllers/__tests__/teamController.test.ts)

## Related Documentation

- [Companies and workspace](../../companies/README.md)
- [Backoffice Feature Inventory](../README.md)
- [Product Feature Inventory](../../README.md)

_[← Back to feature inventory](../../README.md)_
