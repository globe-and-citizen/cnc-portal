# Vesting — User Stories

**Scope:** The Vesting V2 journey exposed by the portal, from creating a schedule to seeing it in the company books

**Last reviewed:** 2026-08-21

**As a** team owner **I want to** create and manage a vesting schedule for SHERs to a team member **so that** I can incentivize and retain
my team members.

These stories describe the Vesting V2 journey exposed by the portal. Legacy Vesting versions are outside this feature scope. Its acceptance
criteria follow the [feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- A vesting schedule is an on-chain **promise of future team shares**, not a token transfer.
- Creating a schedule neither mints nor locks shares. The Investor contract mints only the amount that has become releasable when the
  beneficiary claims, or when the owner stops the schedule.
- Accrual is linear from the start to the fully vested boundary. A cliff blocks claims; it does not delay the beginning of accrual.
- One beneficiary may have several concurrent schedules. Every action targets one schedule by its index.
- The portal reads and writes only the current Vesting V2 contract selected for the team.
- Portal boundaries are selected in local time with minute precision, shown in UTC for verification, and submitted on-chain with zero
  seconds.
- A schedule is recorded in the company books as a **restricted-stock grant**: the whole award is committed to equity when the schedule is
  defined, released shares become issued equity, and a stop cancels the unvested remainder. Vesting never affects the company profit.

The [direct asset movement product contract](../accounting/direct-movement-policy.md) defines company custody, unsolicited receipts,
historical coverage, classification, and reconciliation across domains. Its target behaviour remains pending implementation; new ACs are
unchecked.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: Owner creates schedule
    Active --> Active: Beneficiary releases accrued shares
    Active --> Completed: Full grant released
    Active --> Cancelled: Owner stops schedule
    Completed --> [*]
    Cancelled --> [*]

    note right of Active
      Shares accrue linearly.
      Claims remain locked until the cliff ends.
    end note

    note right of Completed
      UI status only: the on-chain schedule
      remains active after full release.
    end note

    note left of Cancelled
      The books keep the released shares
      and cancel the unvested remainder.
    end note
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Team owner"]
  actor1["Member / Owner"]
  actor2["Beneficiary"]
  subgraph module["Module use cases"]
    uc0(["Create a minute-precise vesting schedule<br/>US-VESTING-001 · ✅ Done"])
    uc1(["View schedules and aggregate totals<br/>US-VESTING-002 · 🚧 In Progress"])
    uc2(["Release accrued shares<br/>US-VESTING-003 · ✅ Done"])
    uc3(["Stop an active vesting schedule<br/>US-VESTING-004 · ✅ Done"])
    uc4(["Understand vested and claimable progress<br/>US-VESTING-005 · ✅ Done"])
    uc5(["See vesting in the company books<br/>US-VESTING-006 · 🔗 Reference"])
  end
  actor0 --- uc0
  actor1 --- uc1
  actor2 --- uc2
  actor0 --- uc3
  actor1 --- uc4
  actor1 --- uc5
```

## Status Overview

| User Story                                                                 | Feature                                  | Actor          | Status         | Intended Scope |
| -------------------------------------------------------------------------- | ---------------------------------------- | -------------- | -------------- | -------------- |
| [US-VESTING-001](#us-vesting-001-create-a-minute-precise-vesting-schedule) | Create a minute-precise vesting schedule | Team owner     | ✅ Done        | Not assessed   |
| [US-VESTING-002](#us-vesting-002-view-schedules-and-aggregate-totals)      | View schedules and aggregate totals      | Member / Owner | 🚧 In Progress | Not assessed   |
| [US-VESTING-003](#us-vesting-003-release-accrued-shares)                   | Release accrued shares                   | Beneficiary    | ✅ Done        | Not assessed   |
| [US-VESTING-004](#us-vesting-004-stop-an-active-vesting-schedule)          | Stop an active vesting schedule          | Team owner     | ✅ Done        | Not assessed   |
| [US-VESTING-005](#us-vesting-005-understand-vested-and-claimable-progress) | Understand vested and claimable progress | Member / Owner | ✅ Done        | Not assessed   |
| [US-VESTING-006](#us-vesting-006-see-vesting-in-the-company-books)         | See vesting in the company books         | Member / Owner | 🔗 Reference   | Not assessed   |

## Test Coverage Overview

Coverage targets compare each criterion with its required representative evidence. Static references are not a current passing run; the
generated coverage report and CI retain file-level and execution evidence. Known assertion gaps remain insufficient even when a static
reference has the expected layer label.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story     | Main Journey | Coverage Target | Gaps                                                                                                                                         |
| -------------- | ------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| US-VESTING-001 | ⬜ Planned   | ⚠️ 3/14         | `AC-US-VESTING-001-01`–`AC-US-VESTING-001-04`, `AC-US-VESTING-001-07`–`AC-US-VESTING-001-11`, `AC-US-VESTING-001-13`, `AC-US-VESTING-001-14` |
| US-VESTING-002 | ⬜ Planned   | ❌ 0/12 met     | `AC-US-VESTING-002-01`–`AC-US-VESTING-002-12`                                                                                                |
| US-VESTING-003 | ⬜ Planned   | ⚠️ 2/11         | `AC-US-VESTING-003-01`–`AC-US-VESTING-003-05`, `AC-US-VESTING-003-08`–`AC-US-VESTING-003-11`                                                 |
| US-VESTING-004 | ⬜ Planned   | ❌ 0/10         | `AC-US-VESTING-004-01`–`AC-US-VESTING-004-10`                                                                                                |
| US-VESTING-005 | ⬜ Planned   | ⚠️ 2/8          | `AC-US-VESTING-005-01`–`AC-US-VESTING-005-06`                                                                                                |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-VESTING-001: Create a Minute-Precise Vesting Schedule

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-VESTING-001: Create a Minute-Precise Vesting Schedule

**As a** team owner\
**I want to** configure and review a beneficiary's vesting schedule\
**So that** the grant is recorded with unambiguous amounts and time boundaries

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-VESTING-001-01` The team owner can create a vesting schedule for a current team member.
- [x] `AC-US-VESTING-001-02` The owner can use duration and cliff presets or provide custom boundaries.
- [x] `AC-US-VESTING-001-03` The owner can review a schedule before confirmation without losing the entered values.
- [x] `AC-US-VESTING-001-04` A successfully created schedule becomes available in the team's schedules.
- [x] `AC-US-VESTING-001-05` The same beneficiary can receive multiple schedules.

##### Business Rules

- [x] `AC-US-VESTING-001-06` Only the team owner can create a schedule.
- [x] `AC-US-VESTING-001-07` Archived teams cannot create a schedule.
- [x] `AC-US-VESTING-001-08` A schedule grant must be positive and use no more than six decimal places.
- [x] `AC-US-VESTING-001-09` Start, end, and optional cliff boundaries use minute precision and preserve their exact UTC values.
- [x] `AC-US-VESTING-001-10` The end boundary must be after the start boundary.
- [x] `AC-US-VESTING-001-11` An optional cliff must be between the start and end boundaries.
- [x] `AC-US-VESTING-001-12` Creating a schedule records an on-chain commitment without minting shares.

##### Edge & Error Cases

- [x] `AC-US-VESTING-001-13` Cancelling schedule creation does not create an on-chain schedule.
- [x] `AC-US-VESTING-001-14` A failed schedule creation does not create an on-chain schedule and preserves the entered context.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-VESTING-001-01` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-01` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-02` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-03` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-04` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-05` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-001-06` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-001-07` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-08` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-09` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-001-09` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-VESTING-001-10` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-11` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-11` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-12` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-001-13` | `PS-BROWSER`          | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-001-14` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-001-14` | `PS-CONTRACT`         | None linked      | ❌ Missing      |

**Accounting:** Creating the grant records its full commitment through
[`UC-VEST-01`](../accounting/journal-entry-catalogue.md#uc-vest-01--vesting-grant) without minting shares.

**Dependencies:** Current team, current Vesting contract, current Investor contract

## FEAT-VESTING-002: View Schedules and Aggregate Totals

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-VESTING-002: View Schedules and Aggregate Totals

**As a** team member or owner\
**I want to** see the team's vesting commitments and releases\
**So that** I can understand the current vesting position

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-VESTING-002-01` Users can access Promised, Vested, Claimable, and Released totals.
- [x] `AC-US-VESTING-002-02` Every grant has one schedule entry, including grants for a repeated beneficiary.
- [x] `AC-US-VESTING-002-03` Users can switch between their own schedules and all team schedules.
- [x] `AC-US-VESTING-002-04` Users can filter schedules by All, Active, Claimable, Completed, or Cancelled.
- [x] `AC-US-VESTING-002-05` Creating, releasing, or stopping a schedule refreshes the schedules and aggregate totals.
- [ ] `AC-US-VESTING-002-11` A member can inspect direct assets held by Vesting separately from schedule totals, using the same evidence as
      Accounting.

##### Business Rules

- [x] `AC-US-VESTING-002-06` A schedule is Completed when its full grant has been released.
- [x] `AC-US-VESTING-002-07` A schedule is Cancelled when the team owner has stopped it.
- [ ] `AC-US-VESTING-002-12` An unsolicited asset receipt does not create a vesting schedule or increase granted or claimable SHER.

##### Edge & Error Cases

- [x] `AC-US-VESTING-002-08` An empty schedule scope returns zero aggregate totals and no schedule entries.
- [x] `AC-US-VESTING-002-09` A failed active- or archived-schedule contract read is reported without being treated as successfully loaded
      data.
- [ ] `AC-US-VESTING-002-10` A malformed successful schedule payload is reported instead of being treated as an empty schedule scope.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy             | Current Evidence | Status          |
| ---------------------- | -------------------------- | ---------------- | --------------- |
| `AC-US-VESTING-002-01` | `PS-CHAIN-INTEGRATED`      | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-002-02` | `PS-CHAIN-INTEGRATED`      | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-02` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-03` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-04` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-05` | `PS-CHAIN-INTEGRATED`      | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-06` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-07` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-08` | `PS-BROWSER`               | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-09` | `PS-BROWSER`               | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-002-10` | `PS-BROWSER`               | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-11` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-11` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-12` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-12` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-VESTING-002-12` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |

**Dependencies:** US-VESTING-001

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                             | This story owns                                       | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External tokens reach Vesting without a grant operation or established purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Separates holdings from granted and claimable shares. | [US-CONTRACT-001](../contract-management/README.md#us-contract-001-review-the-current-contract-suite) — exposes custody and recovery limits; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

## FEAT-VESTING-003: Release Accrued Shares

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-VESTING-003: Release Accrued Shares

**As a** vesting beneficiary\
**I want to** release shares accrued by one of my schedules\
**So that** the earned shares are minted to my wallet

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-VESTING-003-01` A beneficiary can release accrued shares from one of their active schedules.
- [x] `AC-US-VESTING-003-02` A successful release updates the schedule's released and claimable amounts.

##### Business Rules

- [x] `AC-US-VESTING-003-03` Only the schedule beneficiary can release its shares.
- [x] `AC-US-VESTING-003-04` A release affects only the selected schedule.
- [x] `AC-US-VESTING-003-05` A release is available only when the selected schedule has a positive claimable amount.
- [x] `AC-US-VESTING-003-06` A release mints the claimable amount without exceeding the grant.
- [x] `AC-US-VESTING-003-07` Repeated releases cannot mint the same shares twice.
- [x] `AC-US-VESTING-003-08` Archived teams and paused Vesting contracts cannot release shares.

##### Edge & Error Cases

- [x] `AC-US-VESTING-003-09` Cancelling a release does not change the schedule or mint shares.
- [x] `AC-US-VESTING-003-10` A failed release does not change the schedule or mint shares.
- [x] `AC-US-VESTING-003-11` An open release review stays synchronized with the selected schedule's latest claimable and released amounts
      before confirmation.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-VESTING-003-01` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-003-01` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-003-02` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-02` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-03` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-04` | `PS-CONTRACT`         | Contract         | ⚠️ Insufficient |
| `AC-US-VESTING-003-05` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-05` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-06` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-003-07` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-003-08` | `PS-BROWSER`          | Contract         | ⚠️ Insufficient |
| `AC-US-VESTING-003-08` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-003-09` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-10` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-003-11` | `PS-FRONTEND`         | Frontend         | ⚠️ Insufficient |

**Accounting:** A successful release moves promised shares into Investor Equity through
[`UC-VEST-02`](../accounting/journal-entry-catalogue.md#uc-vest-02--vested-sher-released). Its matching Investor mint is not booked again.

**Dependencies:** US-VESTING-001

## FEAT-VESTING-004: Stop an Active Vesting Schedule

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-VESTING-004: Stop an Active Vesting Schedule

**As a** team owner\
**I want to** stop one active vesting schedule\
**So that** future unvested shares are cancelled without losing accrued shares

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-VESTING-004-01` The team owner can stop one active vesting schedule.
- [x] `AC-US-VESTING-004-02` Stopping a schedule releases its claimable shares to the beneficiary and cancels its unvested remainder.
- [x] `AC-US-VESTING-004-03` A stopped schedule remains available with a Cancelled status.

##### Business Rules

- [x] `AC-US-VESTING-004-04` Only the team owner can stop an active schedule.
- [x] `AC-US-VESTING-004-05` Stopping affects only the selected schedule.
- [x] `AC-US-VESTING-004-06` Stopping a schedule before its cliff mints no shares.
- [x] `AC-US-VESTING-004-07` A stopped schedule cannot be used again.
- [x] `AC-US-VESTING-004-08` Archived teams and paused Vesting contracts cannot stop a schedule.

##### Edge & Error Cases

- [x] `AC-US-VESTING-004-09` Cancelling a stop does not change the active schedule.
- [x] `AC-US-VESTING-004-10` A failed stop leaves the schedule active.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-VESTING-004-01` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-01` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-02` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-02` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-03` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-03` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-04` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-05` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-06` | `PS-CONTRACT`         | Contract         | ⚠️ Insufficient |
| `AC-US-VESTING-004-07` | `PS-CONTRACT`         | Contract         | ⚠️ Insufficient |
| `AC-US-VESTING-004-08` | `PS-BROWSER`          | Contract         | ⚠️ Insufficient |
| `AC-US-VESTING-004-08` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-VESTING-004-09` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-VESTING-004-10` | `PS-CONTRACT`         | None linked      | ❌ Missing      |

**Accounting:** A stop may group an accrued release (`UC-VEST-02`) with cancellation of the unvested remainder through
[`UC-VEST-03`](../accounting/journal-entry-catalogue.md#uc-vest-03--unvested-grant-cancelled) in one journal entry.

**Dependencies:** US-VESTING-001

## FEAT-VESTING-005: Understand Vested and Claimable Progress

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-VESTING-005: Understand Vested and Claimable Progress

**As a** team member or owner\
**I want to** understand each schedule's accrued, released, and claimable shares\
**So that** I know what can happen now and what remains locked

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-VESTING-005-01` Each schedule exposes its promised, vested, released, claimable, and unvested shares.
- [x] `AC-US-VESTING-005-02` Each schedule exposes its next boundary to the minute in local time and UTC.
- [x] `AC-US-VESTING-005-03` Upcoming, Cliff locked, Accruing, Claimable, Fully vested, Completed, and Cancelled remain distinct states.

##### Business Rules

- [x] `AC-US-VESTING-005-04` Releasing a schedule is available only when its claimable amount is positive.
- [x] `AC-US-VESTING-005-05` Fully vested and fully released schedules have distinct statuses.

##### Edge & Error Cases

- [x] `AC-US-VESTING-005-06` Accrued shares remain locked before the cliff boundary.
- [x] `AC-US-VESTING-005-07` A Cancelled schedule exposes both its released amount and its cancelled amount.
- [x] `AC-US-VESTING-005-08` A positive base-unit share amount remains visibly positive instead of being rounded to zero.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-VESTING-005-01` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-005-01` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-005-02` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-005-03` | `PS-FRONTEND`         | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-005-04` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-005-04` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-005-05` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-VESTING-005-06` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-VESTING-005-06` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-VESTING-005-07` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-VESTING-005-08` | `PS-FRONTEND`         | Frontend         | ✅ Met          |

**Dependencies:** US-VESTING-002, US-VESTING-003, US-VESTING-004

## Referenced Story: See Vesting in the Company Books

### US-VESTING-006: See Vesting in the Company Books

This is a reference story. Accounting owns the user journey and acceptance criteria for viewing vesting entries. The
[Accounting rule catalogue](../accounting/journal-entry-catalogue.md#shareholder-and-vesting-rules) defines how creation, release, and stop
evidence becomes `UC-VEST-01`, `UC-VEST-02`, and `UC-VEST-03` in the General Ledger. The focused
[Vesting accounting policy](../accounting/vesting-accounting-restricted-stock.md) explains the restricted-stock treatment.

**Dependencies:** US-VESTING-001, US-VESTING-003, US-VESTING-004, and US-ACCT-002

## Human Validation

Validated on 2026-08-21 against the current contract behaviour, automated evidence, and product review, for `US-VESTING-001` through
`US-VESTING-005`. Subsequent implementation review returned `US-VESTING-002` to In Progress because malformed successful payloads are still
treated as an empty schedule scope. The other checked criteria retain their prior product review. `US-VESTING-006` is a reference to the
Accounting-owned acceptance contract and has no independent validation status.

## Implementation Evidence

**Implementation evidence reviewed against:** `162ba4cb44b1b44b619a17d096c1c86b4404b6e9`

- [`VestingScheduleDetailsModal.vue`](../../../app/src/components/sections/VestingView/VestingScheduleDetailsModal.vue)
- [`VestingScheduleList.vue`](../../../app/src/components/sections/VestingView/VestingScheduleList.vue)
- [`useBlockTimestamp.ts`](../../../app/src/composables/useBlockTimestamp.ts)

- [Vesting actions](../../../app/src/components/sections/VestingView/VestingActions.vue) and
  [schedule totals](../../../app/src/components/sections/VestingView/VestingStats.vue)
- [Vesting page and read orchestration](../../../app/src/views/team/%5Bid%5D/VestingView.vue)
- [Schedule overview and actions](../../../app/src/components/sections/VestingView/VestingFlow.vue)
- [V2 schedule calculations](../../../app/src/utils/vesting/schedule.ts)
- [Release and Stop review](../../../app/src/components/sections/VestingView/VestingActionReviewModal.vue)
- [Schedule creation, validation, and submission](../../../app/src/components/sections/VestingView/forms/CreateVesting.vue)
- [Vesting beneficiary selection](../../../app/src/components/sections/VestingView/forms/VestingGrantDetails.vue)
- [Frontend vesting reads](../../../app/src/composables/vesting/reads.ts)
- [Frontend vesting writes](../../../app/src/composables/vesting/writes.ts)
- [Vesting event feed for accounting (getLogs)](../../../app/src/composables/vesting/useVestingEventsViaLogs.ts)
- [Vesting accounting entries](../../../app/src/utils/accounting/mappers/vesting.ts)
- [Current Vesting contract](../../../contract/contracts/Vesting.sol)

## Related Documentation

- [Vesting V2 contract behaviour](../../contracts/features/vesting/README.md)
- [Vesting accounting policy](../accounting/vesting-accounting-restricted-stock.md)
- [Accounting — User Stories](../accounting/README.md)
- [Shared member-selection implementation](../../implementation/member-selection/README.md)
- [Contract features index](../../contracts/features/README.md)

## Known Gaps

- The schedule journey does not expose unsolicited token holdings separately from vested compensation. Direct custody and its correlation to
  Accounting remain unimplemented (`AC-US-VESTING-002-11–12`).

- A successfully decoded Vesting response whose member, index, and schedule arrays have inconsistent lengths is currently reduced to an
  empty schedule list, making malformed data indistinguishable from a company with no schedules (`US-VESTING-002`).
- Existing markers for cancellation, creation, stop, and cliff progress (`001-13`, `003-01`, `004-06`, `005-06`) assert narrower UI or
  contract branches than their full acceptance outcomes. In particular, the marked `004-06` test covers a stop before start, not every
  after-start pre-cliff case; its static Contract label is conservatively `⚠️ Insufficient`.
- The archive/pause criteria `003-08` and `004-08` currently cover only part of the combined gate. A read failure on the active schedule is
  tested, but `002-09` also promises the archived read state. Those branches need distinct representative proof.
- The test marked `003-04` leaves the second grant locked, so it cannot prove release is limited to the selected claimable grant. `003-11`
  checks a child prop but not both latest review amounts; `004-07` checks repeat stop but not release after stop; and `005-03` marks only
  Claimable, not all seven stated states.
