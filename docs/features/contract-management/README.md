# Contract Management — User Stories

**Scope:** The current-contract, campaign-management, and deployment-history journeys exposed by the portal

**Last reviewed:** 2026-10-21

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- An **Officer generation** groups the contracts currently used by a company. Its current suite excludes Campaign Manager contracts, which
  have their own management journey.
- A company member can inspect the suite. A direct owner action is available only to the current contract owner; when the Board of Directors
  owns the contract, a Board member manages the action through the Board workflow.
- A **pending Board action** is an action awaiting review or approval. It is distinct from a direct owner action and can be executed only
  under the Board contract's rules.
- A contract's **pause capability** is an explicit policy for its Officer generation. The policy records whether pause is supported, the
  protected operation scope, and the selectors used to read and change the state; ABI presence alone is not sufficient evidence.
- The current suite reports pause state as **Active**, **Paused**, **Not supported**, or **Unavailable**. Active and Paused require a
  successful supported-state read. An unknown generation, a missing capability, or a failed read is Unavailable and exposes no status
  action.
- A **Campaign Manager** defines advertising rates and the Bank destination for validated advertising spend. It is managed separately from
  the current contract suite.
- A previous Officer generation remains available as deployment history. It is not the active suite used for current operations.
- **Redeploying an Officer** creates a new Officer generation and its workspace contracts. The previous generation remains in deployment
  history, while the company's Safe is not changed by this action.

The [direct asset movement product contract](../accounting/direct-movement-policy.md) defines company custody, unsolicited receipts,
historical coverage, classification, and reconciliation across domains. Its target behaviour remains pending implementation; new ACs are
unchecked.

## Lifecycle

```mermaid
flowchart LR
    Member[Company member opens Contract Management] --> Current[Current contracts]
    Member --> Campaigns[Campaigns]
    Member --> History[Deployment history]

    Current --> Inspect[Inspect contract state]
    Inspect --> Direct[Owner transfers ownership or changes a supported status]
    Inspect --> Board[Board member reviews pending Board actions]
    Current --> Redeploy[Company owner redeploys Officer]
    Redeploy --> Migration[Set shareholder migration root or recover later]

    Campaigns --> CampaignManager[Manage Campaign Manager and campaigns]
    History --> Previous[Review previous Officer generations]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Company member"]
  actor1["Owner / Board member"]
  actor2["Authorized company member"]
  actor3["Company owner"]
  subgraph module["Module use cases"]
    uc0(["Review the current contract suite<br/>US-CONTRACT-001 · 🚧 In Progress"])
    uc1(["Manage current contract operations<br/>US-CONTRACT-002 · 🧪 Validation"])
    uc2(["Manage advertising campaigns<br/>US-CONTRACT-003 · 🚧 In Progress"])
    uc3(["Review deployment history<br/>US-CONTRACT-004 · 🚧 In Progress"])
    uc4(["Redeploy an Officer generation<br/>US-CONTRACT-005 · 🧪 Validation"])
  end
  actor0 --- uc0
  actor1 --- uc1
  actor2 --- uc2
  actor0 --- uc3
  actor3 --- uc4
```

## Status Overview

| User Story                                                             | Feature                            | Actor                     | Status         | Intended Scope |
| ---------------------------------------------------------------------- | ---------------------------------- | ------------------------- | -------------- | -------------- |
| [US-CONTRACT-001](#us-contract-001-review-the-current-contract-suite)  | Review the current contract suite  | Company member            | 🚧 In Progress | Not assessed   |
| [US-CONTRACT-002](#us-contract-002-manage-current-contract-operations) | Manage current contract operations | Owner / Board member      | 🧪 Validation  | Not assessed   |
| [US-CONTRACT-003](#us-contract-003-manage-advertising-campaigns)       | Manage advertising campaigns       | Authorized company member | 🚧 In Progress | Not assessed   |
| [US-CONTRACT-004](#us-contract-004-review-deployment-history)          | Review deployment history          | Company member            | 🚧 In Progress | Not assessed   |
| [US-CONTRACT-005](#us-contract-005-redeploy-an-officer-generation)     | Redeploy an Officer generation     | Company owner             | 🧪 Validation  | Not assessed   |

## Test Coverage Overview

Coverage targets compare each criterion with its required representative evidence. Static references are not a current passing run; the
generated coverage report and CI retain file-level and execution evidence. Known assertion gaps remain insufficient even when a static
reference has the expected layer label.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story      | Main Journey | Coverage Target | Gaps                                                                                                                                                                          |
| --------------- | ------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| US-CONTRACT-001 | ⬜ Planned   | ⚠️ 5/12 met     | `AC-US-CONTRACT-001-01`, `AC-US-CONTRACT-001-03`, `AC-US-CONTRACT-001-04`, `AC-US-CONTRACT-001-06`, `AC-US-CONTRACT-001-07`, `AC-US-CONTRACT-001-11`, `AC-US-CONTRACT-001-12` |
| US-CONTRACT-002 | ⬜ Planned   | ⚠️ 2/12         | `AC-US-CONTRACT-002-01`–`AC-US-CONTRACT-002-10`                                                                                                                               |
| US-CONTRACT-003 | ⬜ Planned   | ⚠️ 1/8 met      | `AC-US-CONTRACT-003-02`–`AC-US-CONTRACT-003-08`                                                                                                                               |
| US-CONTRACT-004 | ⬜ Planned   | ⚠️ 2/10 met     | `AC-US-CONTRACT-004-01`–`AC-US-CONTRACT-004-04`, `AC-US-CONTRACT-004-06`, `AC-US-CONTRACT-004-07`, `AC-US-CONTRACT-004-09`, `AC-US-CONTRACT-004-10`                           |
| US-CONTRACT-005 | ⬜ Planned   | ⚠️ 2/11         | `AC-US-CONTRACT-005-01`–`AC-US-CONTRACT-005-04`, `AC-US-CONTRACT-005-06`–`AC-US-CONTRACT-005-10`                                                                              |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-CONTRACT-001: Review the Current Contract Suite

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-001: Review the Current Contract Suite

**As a** company member\
**I want to** inspect the active Officer generation and its contracts\
**So that** I can understand the contracts currently used by the company

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-001-01` A company member can view the active Officer address, its version, and its current non-Campaign contracts.
- [x] `AC-US-CONTRACT-001-02` A company member can filter the current contract suite by verified active or paused status; unsupported and
      unavailable states remain visible in the unfiltered suite instead of being classified as active.
- [x] `AC-US-CONTRACT-001-03` A company member can inspect a contract's address, owner, deployer, current status, and available on-chain
      read data.
- [ ] `AC-US-CONTRACT-001-11` A member can inspect direct asset movements for each verified company contract, including auxiliary and
      governance contracts, using the same evidence as Accounting.

##### Business Rules

- [x] `AC-US-CONTRACT-001-04` Campaign Manager contracts are managed through the Campaigns journey rather than the current contract suite.
- [x] `AC-US-CONTRACT-001-05` A contract's pause state remains distinguishable as active, paused, not supported, or unavailable according to
      its Officer-generation capability and the latest read evidence.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-001-06` A company without an active Officer generation receives an unavailable-state message instead of a contract
      table.
- [x] `AC-US-CONTRACT-001-07` A failed Officer-generation history read is reported without hiding the current company contracts.
- [x] `AC-US-CONTRACT-001-08` Contract read data distinguishes loading, no eligible reads, partial failure, and total failure, and a failed
      read can be retried.
- [x] `AC-US-CONTRACT-001-09` For contracts that hold value, the current suite distinguishes loading, unavailable, zero, and populated
      balances and exposes the supported-asset breakdown.
- [x] `AC-US-CONTRACT-001-10` An unknown Officer generation, a missing pause capability, or a failed supported-state read is reported as
      unavailable instead of active.
- [ ] `AC-US-CONTRACT-001-12` An unexpected holding exposes restricted or unknown recovery capability without promising an unsupported
      withdrawal action.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy             | Current Evidence | Status          |
| ----------------------- | -------------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-001-01` | `PS-API-INTEGRATED`        | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-02` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-001-03` | `PS-CHAIN-INTEGRATED`      | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-04` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-05` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-001-06` | `PS-BROWSER`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-07` | `PS-BROWSER`               | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-001-08` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-001-09` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-001-10` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-001-11` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-11` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-12` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-001-12` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |

**Dependencies:** Current company and its active Officer generation

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                                                              | This story owns                      | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External assets reach Investor or SafeDepositRouter without an investment, distribution, or established purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Exposes custody and recovery limits. | [US-SHER-003](../shareholder-management/README.md#us-sher-003-review-shareholder-position-and-activity) — separates direct holdings from shares and dividends; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |
| External tokens reach Vesting without a grant operation or established purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification)                                  | Exposes custody and recovery limits. | [US-VESTING-002](../vesting/README.md#us-vesting-002-view-schedules-and-aggregate-totals) — separates holdings from granted and claimable shares; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification              |
| External tokens reach another verified company-held contract without an established purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification)                     | Owns auxiliary contract inspection.  | [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification                                                                                                                                                                |
| A verified auxiliary company contract makes an evidenced external payment without established purpose. [UC-TREASURY-003](../accounting/journal-entry-catalogue.md#uc-treasury-003--external-payment-pending-classification)           | Exposes the contract movement.       | [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns evidence and pending-payment identity                                                                                                                                                                                                                                                                                      |

## FEAT-CONTRACT-002: Manage Current Contract Operations

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-002: Manage Current Contract Operations

**As a** current contract owner or eligible Board member\
**I want to** transfer ownership, change contract status, and review pending Board actions\
**So that** the company can safely maintain its active contract suite

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-002-01` An eligible user can transfer ownership of a current contract to a selected recipient.
- [x] `AC-US-CONTRACT-002-02` An eligible user can pause an active contract or resume a paused contract when the Officer-generation
      capability explicitly supports the operation and its current state was verified.
- [x] `AC-US-CONTRACT-002-03` An eligible Board member can open, review, and approve pending Board actions for a contract.
- [x] `AC-US-CONTRACT-002-04` A successful direct operation refreshes the displayed contract state.

##### Business Rules

- [x] `AC-US-CONTRACT-002-05` Direct contract actions are unavailable to users who are neither the current owner nor an eligible Board
      member for a Board-owned contract.
- [x] `AC-US-CONTRACT-002-06` A Board-owned contract uses a Board action for an ownership transfer instead of a direct ownership write.
- [x] `AC-US-CONTRACT-002-07` A Board-submitted ownership transfer identifies its approval requirement before submission.
- [x] `AC-US-CONTRACT-002-08` An archived company cannot initiate a contract operation or approve a pending Board action.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-002-09` Rejecting a wallet request does not report a successful contract operation.
- [x] `AC-US-CONTRACT-002-10` A failed direct ownership transfer is shown in the transfer context without changing the displayed owner.
- [x] `AC-US-CONTRACT-002-11` Transferring the current Investor contract grants ownership, administrator authority, and minter authority to
      the successor atomically; the previous owner loses those two roles while unrelated technical minters remain unchanged. _(contract)_
- [x] `AC-US-CONTRACT-002-12` Contracts whose pause capability is unsupported or unavailable do not expose pause or resume actions.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy        | Current Evidence | Status          |
| ----------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-002-01` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-01` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-02` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-02` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-03` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-03` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-04` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-05` | `PS-FRONTEND`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-06` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-06` | `PS-CONTRACT`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-07` | `PS-FRONTEND`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-08` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-002-09` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-002-10` | `PS-FRONTEND`         | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-002-11` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-CONTRACT-002-12` | `PS-FRONTEND`         | Frontend         | ✅ Met          |

**Dependencies:** US-CONTRACT-001, current contract permissions, and a connected wallet

## FEAT-CONTRACT-003: Manage Advertising Campaigns

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-003: Manage Advertising Campaigns

**As an** authorized company member\
**I want to** manage the Campaign Manager and its advertising campaigns\
**So that** validated advertising spend uses the intended rates and Bank destination

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-003-01` A user can identify the Campaign Manager configured for the company.
- [x] `AC-US-CONTRACT-003-02` An authorized user can manage Campaign Manager administrators and settings.
- [x] `AC-US-CONTRACT-003-03` An authorized user can create, review, and close advertising campaigns.
- [ ] `AC-US-CONTRACT-003-07` The Campaigns journey exposes direct holdings and movements that have not been allocated to a campaign, using
      the same evidence as Accounting.

##### Business Rules

- [ ] `AC-US-CONTRACT-003-04` Campaign Manager rates and Bank destination determine how validated advertising spend is handled.
- [ ] `AC-US-CONTRACT-003-08` An unsolicited receipt does not create a campaign or increase a recorded campaign budget.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-003-05` A company without a Campaign Manager receives an actionable unavailable-state message.
- [x] `AC-US-CONTRACT-003-06` The campaign workspace distinguishes loading, a failed read with recovery, a confirmed empty result, and
      populated campaigns.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy             | Current Evidence | Status          |
| ----------------------- | -------------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-003-01` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-003-02` | `PS-CHAIN-INTEGRATED`      | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-02` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-03` | `PS-CHAIN-INTEGRATED`      | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-03` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-04` | Decision pending           | None linked      | 📝 Pending      |
| `AC-US-CONTRACT-003-05` | `PS-FRONTEND`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-003-06` | `PS-FRONTEND`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-003-07` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-07` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-08` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-08` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-003-08` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |

**Dependencies:** Current company and a configured Campaign Manager

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                                          | This story owns                                       | Related stories and roles                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| External assets reach AdCampaignManager without a campaign operation or established purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Separates unallocated holdings from campaign budgets. | [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

## FEAT-CONTRACT-004: Review Deployment History

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-004: Review Deployment History

**As a** company member\
**I want to** review previous Officer generations\
**So that** I can understand the company's contract deployment history

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-004-01` A company member can view previous Officer generations separately from the active suite.
- [x] `AC-US-CONTRACT-004-04` An eligible legacy-contract owner can review funded source accounts and move recoverable balances through the
      legacy Officer into the current company Bank.
- [ ] `AC-US-CONTRACT-004-10` Historical deployments retain direct movement history and holdings after replacement, with the same evidence
      as Accounting.

##### Business Rules

- [x] `AC-US-CONTRACT-004-02` Previous generations are not presented as contracts currently used for company operations.
- [x] `AC-US-CONTRACT-004-05` An archived company cannot start legacy balance recovery.
- [x] `AC-US-CONTRACT-004-06` A wallet that does not own the legacy contracts cannot start balance recovery.
- [x] `AC-US-CONTRACT-004-07` Recovery remains unavailable while the generation is unresolved or unreadable, has no legacy Bank, points to
      the current Bank, or has no recoverable balance.
- [x] `AC-US-CONTRACT-004-08` A generation without full-sweep support offers Bank-only recovery and identifies any funded accounts that the
      operation will leave behind.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-004-03` An empty deployment history remains distinguishable from a failed history read.
- [x] `AC-US-CONTRACT-004-09` A failed recovery step identifies the failure and can be retried without rebuilding the completed sequence.

#### Test Coverage

| Acceptance Criterion    | Proof Strategy             | Current Evidence | Status          |
| ----------------------- | -------------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-004-01` | `PS-API-INTEGRATED`        | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-004-04` | `PS-CHAIN-INTEGRATED`      | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-004-04` | `PS-CONTRACT`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-004-02` | `PS-API-INTEGRATED`        | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-004-05` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-004-06` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-004-06` | `PS-CONTRACT`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-004-07` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-004-08` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-004-03` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-004-09` | `PS-FRONTEND`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-004-10` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-004-10` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |

**Dependencies:** Current company and the Officer-generation history read

**Shared policy:** [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) owns movement evidence for every
generation; [US-ACCT-009](../accounting/README.md#us-acct-009-investigate-treasury-balance-differences) owns quantity reconciliation.
Historical deployments preserve the same per-domain scenarios and UC selection as current deployments.

## FEAT-CONTRACT-005: Redeploy an Officer Generation

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-CONTRACT-005: Redeploy an Officer Generation

**As a** company owner\
**I want to** replace the active Officer generation with a new one\
**So that** the company can continue using a fresh set of workspace contracts

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-CONTRACT-005-01` The company owner can open the redeploy form from the active Officer generation and choose the new share token
      name and symbol.
- [x] `AC-US-CONTRACT-005-02` A successful redeploy registers the new Officer generation, refreshes the displayed contract data, and keeps
      the company's Safe unchanged.
- [x] `AC-US-CONTRACT-005-03` When a previous Officer has shareholders, the owner can sign the follow-up transaction that sets the migration
      root for the new Investor contract.

##### Business Rules

- [x] `AC-US-CONTRACT-005-04` The redeploy action is available only to the current company owner and is unavailable for an archived company.
- [x] `AC-US-CONTRACT-005-05` The redeploy form requires a share token name and symbol that each contain non-whitespace text.
- [x] `AC-US-CONTRACT-005-06` A previous Officer generation and its workspace contracts remain visible in deployment history; they are not
      deleted by a redeployment.
- [x] `AC-US-CONTRACT-005-07` A shareholder migration can be skipped after a failure and completed later from the Share Token journey.

##### Edge & Error Cases

- [x] `AC-US-CONTRACT-005-08` A failed deploy, Officer registration, or follow-up lookup keeps the form open and identifies the step that
      failed.
- [x] `AC-US-CONTRACT-005-09` A failed shareholder migration keeps the form open with options to retry the migration or skip it and close
      the form.
- [x] `AC-US-CONTRACT-005-10` A malformed pending Board-action description remains discoverable with fallback action details and does not
      hide other actions.
- [x] `AC-US-CONTRACT-005-11` A newly deployed Investor ends with the company owner holding ownership, administrator authority, and minter
      authority; the Officer retains neither temporary role and configured technical minters remain authorized. _(contract)_

#### Test Coverage

| Acceptance Criterion    | Proof Strategy             | Current Evidence | Status          |
| ----------------------- | -------------------------- | ---------------- | --------------- |
| `AC-US-CONTRACT-005-01` | `PS-FRONTEND`              | Frontend         | ⚠️ Insufficient |
| `AC-US-CONTRACT-005-02` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-02` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-02` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-03` | `PS-FULL-STACK-INTEGRATED` | Integrated E2E   | ✅ Met          |
| `AC-US-CONTRACT-005-03` | `PS-CONTRACT`              | Integrated E2E   | ⚠️ Insufficient |
| `AC-US-CONTRACT-005-04` | `PS-BROWSER`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-04` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-05` | `PS-FRONTEND`              | Frontend         | ✅ Met          |
| `AC-US-CONTRACT-005-06` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-06` | `PS-BACKEND`               | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-07` | `PS-FULL-STACK-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-07` | `PS-CONTRACT`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-08` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-09` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-10` | `PS-FRONTEND`              | None linked      | ❌ Missing      |
| `AC-US-CONTRACT-005-11` | `PS-CONTRACT`              | Contract         | ✅ Met          |

**Dependencies:** US-CONTRACT-001, a current company owner, a connected wallet, and an active Officer generation

The [shared network-session recovery policy](../authentication/README.md#us-auth-004-resume-after-a-wallet-network-change) governs this
workspace and deployment actions. Officer and Safe factory deployment use the shared write executor; Campaign deployment requests a wallet
client and tracks its receipt on the configured chain.

## Board action failure and recovery

Board-mediated requests use one observable mutation lifecycle for preparation, the confirmed contract write and required backend
registration. Missing company/Board context, a failed action-count read and a rejected write remain errors; the request stays pending
through registration. Ownership transfer keeps its form open and displays the Board error instead of treating a resolved empty result as
success. Ownership error feedback follows the active direct or Board submission mode, so a previous Board failure cannot mask a new direct
transfer error. Bank transfers, treasury returns and dividends use this same shared contract.

If registration fails after the chain confirms, the error explicitly identifies the confirmed Board action and missing record. The workflow
does not automatically retry the chain write; inspect Contract Management before submitting again. Board-member discovery and notification
delivery remain best-effort and cannot turn a registered action into failure. Each request retains the company and Board address captured
when preparation begins.

## Managed row and ownership-target boundaries

The current and historical contract tables consume the actual enriched read model, including address, ABI, kind, deployer, owner and pause
state. Desktop/mobile actions preserve that row rather than converting it to a generic dictionary. Generation metadata retains unknown
contract kinds for inspection; that does not add pause support or management rights.

An absent selection is represented as null. Action surfaces remain absent in that state, and ownership transfer requires an actual selected
target. The transfer boundary consumes only its address, ABI and kind; direct and Board actions keep the same target, encoded method and
success handling. A shared generation-metadata type connects current/archived producers without a broad row cast.

[Compiler row checks](../../implementation/client-utilities/README.md#domain-row-contracts) reject missing fields and cross-domain rows.
These static contracts do not replace runtime authorization, schema validation or product acceptance; unrelated generic table and Board
action consumers remain outside this bounded migration.

## Campaign Manager settings draft

Manager settings retain the typed `CampaignManagerSettings` read result through the settings form. The form owns a local draft of click and
impression rates and a confirmed-rate baseline; it does not convert the model to generic string rows or send edits back into the query
result. The Bank destination remains read-only. Input normalization, positive changed-rate validation, 18-decimal write arguments and the
archived-company guard retain their existing rules.

Opening the settings panel with loaded data mounts a fresh draft. Closing discards unsaved edits; reopening uses the latest loaded rates.
Changing manager or chain replaces the form for that identity. A background settings refresh updates a pristine draft and its baseline but
does not overwrite active edits. Each confirmed field advances its own baseline, so an unconfirmed field remains editable/retryable; the
panel closes only after all writes submitted by that save have confirmed. These frontend tests use controlled query data and write
callbacks, not real wallet transactions or product acceptance.

## Implementation Evidence

**Implementation evidence reviewed against:** `429f743f8c789836eeb0bca323530f9b493ba2e4`

- [`BodApprovalContent.vue`](../../../app/src/components/sections/ContractManagementView/BodApprovalContent.vue)
- [`CreateAdvertisingCampaignForm.vue`](../../../app/src/components/sections/ContractManagementView/forms/CreateAdvertisingCampaignForm.vue)
- [`WithdrawAdvertisingCampaignForm.vue`](../../../app/src/components/sections/ContractManagementView/forms/WithdrawAdvertisingCampaignForm.vue)

- [Real Board mutation lifecycle tests](../../../app/src/composables/bod/__tests__/writes.spec.ts)
- [Board reads](../../../app/src/composables/bod/reads.ts), [Board writes](../../../app/src/composables/bod/writes.ts),
  [shared contract reads](../../../app/src/composables/contracts/useContractReadData.ts), and
  [shared contract writes](../../../app/src/composables/contracts/useContractWritesV3.ts)
- [Contract Management page and Officer-generation derivation](../../../app/src/views/team/%5Bid%5D/ContractManagementView.vue)
- [Current contract section](../../../app/src/components/sections/ContractManagementView/CurrentOfficerContractsSection.vue)
- [Current contract table and selected action boundary](../../../app/src/components/sections/ContractManagementView/ManagedContractsTable.vue)
- [Version-aware pause capability policy](../../../app/src/utils/contracts/pauseCapabilities.ts) and
  [capability-backed contract reads](../../../app/src/composables/contracts/readManagedContracts.ts)
- [Current contract desktop table](../../../app/src/components/sections/ContractManagementView/ManagedContractsDesktopTable.vue)
- [Current contract action menu](../../../app/src/components/sections/ContractManagementView/ManagedContractActionMenu.vue)
- [Current contract mobile card](../../../app/src/components/sections/ContractManagementView/ManagedContractMobileCard.vue)
- [Current contract action surfaces](../../../app/src/components/sections/ContractManagementView/ManagedContractActionDialogs.vue)
- [Current contract table row model](../../../app/src/components/sections/ContractManagementView/ManagedContractsTable.types.ts)
- [Ownership recipient selection](../../../app/src/components/sections/ContractManagementView/forms/TransferOwnershipForm.vue)
- [Ownership transfer behaviour](../../../app/src/composables/contracts/useContractOwnershipTransfer.ts)
- [Contract-status behaviour](../../../app/src/composables/contracts/useContractPauseToggle.ts)
- [Pending Board-action behaviour](../../../app/src/components/sections/ContractManagementView/ManagedContractActionDialogs.vue)
- [Pending Board-action data formatting](../../../app/src/utils/contracts/management.ts)
- [Integrated Board dividend approval and quorum execution](../../../app/test/e2e/shareholder/shareholder-issuance-dividends.integrated.spec.ts),
  including persistence of the first zero-based Board action
- [Campaign Manager administrator controls](../../../app/src/components/sections/ContractManagementView/CampaignManagerAdminsSection.vue),
  [pending Board action table](../../../app/src/components/sections/ContractManagementView/PendingBodActionsTable.vue), and
  [Board action party details](../../../app/src/components/sections/ContractManagementView/BodApprovalDetails.vue)
- [Campaign Manager selection and settings lifetime](../../../app/src/components/sections/ContractManagementView/CampaignManagersSection.vue),
  [typed rate form](../../../app/src/components/sections/ContractManagementView/forms/CampaignManagerRatesForm.vue),
  [draft/confirmation tests](../../../app/src/components/sections/ContractManagementView/forms/__tests__/CampaignManagerRatesForm.spec.ts),
  and [parent/form lifetime tests](../../../app/src/components/sections/ContractManagementView/__tests__/CampaignManagersSection.spec.ts)
- [Campaign Management section](../../../app/src/components/sections/ContractManagementView/AdvertisingCampaignsSection.vue)
- [Advertising campaign workspace](../../../app/src/components/sections/ContractManagementView/AdvertisingCampaignWorkspace.vue)
- [Campaign Manager setup form](../../../app/src/components/sections/ContractManagementView/forms/DeployCampaignManagerForm.vue) and
  [Campaign Manager deployment mutation](../../../app/src/composables/useContractFunctions.ts)
- [Deployment history section](../../../app/src/components/sections/ContractManagementView/OfficerDeploymentHistorySection.vue)
- [Officer redeploy entry point](../../../app/src/components/sections/ContractManagementView/CurrentOfficerContractsSection.vue)
- [Company dashboard warning and owner shortcut for legacy contracts](../../../app/src/components/sections/DashboardView/LegacyContractBanner.vue)
- [Officer redeploy form and recovery actions](../../../app/src/components/sections/ContractManagementView/RedeployOfficerModal.vue)
- [Officer redeploy workflow](../../../app/src/composables/contracts/useOfficerRedeploy.ts)
- [Integrated shareholder migration lifecycle](../../../app/test/e2e/shareholder/shareholder-migration.integrated.spec.ts), which reuses the
  Officer redeployment and migration-root commit journey for `AC-US-CONTRACT-005-03`
- [Officer deployment authority cleanup](../../../contract/contracts/Officer.sol) and
  [Investor ownership authority transfer](../../../contract/contracts/Investor/Investor.sol)
- [Current contract action tests](../../../app/src/components/sections/ContractManagementView/__tests__/ManagedContractActionDialogs.spec.ts)
- [Current contract table tests](../../../app/src/components/sections/ContractManagementView/__tests__/ManagedContractsTable.spec.ts)
- [Current contract action-menu tests](../../../app/src/components/sections/ContractManagementView/__tests__/ManagedContractActionMenu.spec.ts)
- [Pause capability policy tests](../../../app/src/utils/contracts/__tests__/pauseCapabilities.spec.ts),
  [pause-state read tests](../../../app/src/composables/contracts/__tests__/readManagedContracts.spec.ts), and
  [pause-state presentation tests](../../../app/src/components/sections/ContractManagementView/__tests__/ManagedContractsPauseStatus.spec.ts)
- [Officer redeploy form tests](../../../app/src/components/sections/ContractManagementView/__tests__/RedeployOfficerModal.spec.ts)
- [Officer deployment tests](../../../contract/test/Officer.spec.ts) and [Investor authority tests](../../../contract/test/Investor.spec.ts)

## Known Gaps

- Direct movement history is not implemented for every current or historical company contract. Campaign unallocated holdings and
  contract-specific recovery limitations need the new cross-domain evidence (`AC-US-CONTRACT-001-11–12`, `AC-US-CONTRACT-003-07–08`,
  `AC-US-CONTRACT-004-10`).

- Pause semantics are not yet uniform across the Solidity suite. The current Expense Account pause does not stop signed expense transfers,
  Officer beacon configuration remains available while the Officer is paused, and Proposals inherits pause state without pause controls or
  pause-guarded proposal operations. The capability policy reflects the deployed behaviour; changing these semantics requires a separate,
  versioned contract upgrade and deployment rather than a frontend-only change.
- Campaign Manager click and impression rates are configurable and readable, but the current portal and contract accept cumulative spend as
  an input; they do not derive validated spend from those rates. `AC-US-CONTRACT-003-04` therefore remains incomplete, and its proof
  strategy cannot be settled until the spend authority and validation rule are defined.
- The marked direct-transfer test only checks a mocked mutation call, not successor ownership on-chain (`AC-US-CONTRACT-002-04`). The
  legacy-recovery component test checks a recovery plan, not completed movement into the current Bank (`004-04`). An integrated shareholder
  migration test supports the migration-root transition but not every redeploy/history outcome in `US-CONTRACT-005`.
- The Board-transfer alert test checks only that a message appears (`002-07`), and its "at least half" wording understates the contract's
  majority threshold for an even-sized Board. The direct-transfer failure test (`002-10`) checks logging and an open form, not the visible
  error or unchanged owner. Permission-menu `002-05` bypasses the actual owner/Board eligibility derivation.
- The missing-Campaign-Manager test (`003-05`) does not establish an actionable setup path; the read-failure test (`003-06`) does not
  exercise retry. Recovery `004-09` lacks a marked assertion that prior completed steps stay completed. Redeploy `005-01` does not traverse
  the active-generation entry point, and `005-05` checks a blank name but not a blank symbol.
- Historic balance recovery overlaps the Bank account result in `AC-US-ACCOUNTS-BANK-004-02`. Contract Management owns initiating recovery;
  Accounts owns verifying the receiving Bank balance. Their combined evidence must not be counted twice as separate completed transfers.
- CampaignEventsTable exercises a component that no current product surface imports. That suite remains intentionally unmapped pending
  cleanup or restoration of a reachable journey. Manager-settings draft/confirmation coverage is consolidated in CampaignManagerRatesForm;
  parent lifetime checks exercise the real form with controlled settings reads and shared mutation mocks.

## Related Documentation

- [Contract feature documentation](../../contracts/features/README.md)
- [Campaign data-access implementation](../../implementation/campaign-data-access/README.md)
- [Contract interaction implementation](../../implementation/contract-interactions/README.md)
- [Officer generation lifecycle implementation](../../implementation/officer-generation-lifecycle/README.md)
- [Shared member-selection implementation](../../implementation/member-selection/README.md)
- [Product feature inventory](../README.md)
