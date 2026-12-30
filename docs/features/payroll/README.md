# Payroll & Cash Remuneration — User Stories

**Scope:** Wage configuration, weekly goals, daily work claims, approval, withdrawal, and payroll history

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

A wage is an off-chain, versioned record that defines a member's standard and optional overtime rates, weekly allowance, and daily
allowance. A daily claim records work in ten-minute increments. Each company member has at most one weekly claim per ISO week. The first
submitted daily claim binds that weekly claim to the current wage; every later claim for the same week reuses that row and wage, even when
the owner changes the member's current wage. A goals-only weekly row has priced no work yet, so its first daily claim can bind it to the
wage that is current at submission time.

A wage change creates a new current version immediately. Payroll does not schedule wage changes or delay their effective date. Existing
weekly claims keep their stored wage so historical hours, limits, approvals, and payments are not repriced.

Member-wage summaries in company-list responses remain scoped to the requesting member's explicitly selected companies. They do not make
platform-wide company or payroll data available to regular users.

When historical data contains more than one weekly claim for the same company member and ISO week, the database migration stops before it
changes the uniqueness rule. The affected claims, goals, signatures, and terminal states must be reconciled explicitly; no payroll data is
silently merged or discarded.

Approval is an EIP-712 signature from the current Cash Remuneration contract owner. It does not move funds. The member submits the signed
weekly claim on-chain to receive native tokens and supported ERC-20 assets; SHER compensation is minted when the current contract
configuration supports it.

Each token of a weekly claim pays what its wage defines: the regular rate for hours within the weekly allowance and the overtime rate for
hours beyond it. A token without an overtime rate earns nothing for overtime hours, and a token rated only for overtime earns only for those
hours. A wage with no overtime rate at all pays every hour at its regular rate. The contract pays one hourly rate per token for the whole
week, so approval signs a blended rate that can pay a few base units under the weekly total and never above it. A signature matches only the
rates it was issued for; a claim whose rates no longer match it is rejected before the wallet request and goes through the disable and
re-sign flow.

Daily-claim creation accepts only its documented request fields. The authenticated session determines the member; caller-supplied member
identity fields are rejected. Product withdrawal requires a signed claim with a stored signature before any wallet request is made.

The company Bank can fund the Cash Remuneration contract through its normal transfer actions. A wallet can also send native currency or
ERC-20 assets directly to the Payroll address. Bank owns the initiated transfer and its fee; Payroll owns the receiving balance and whether
that asset can pay a claim. The
[internal-transfer UC scenarios](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) link the two
journeys.

The [direct asset movement product contract](../accounting/direct-movement-policy.md) defines company custody, unsolicited receipts,
historical coverage, classification, and reconciliation across domains. Its target behaviour remains pending implementation; new ACs are
unchecked.

## Lifecycle

1. The company owner sets a wage for the member.
2. The owner funds the Cash Remuneration contract when non-mintable assets are required.
3. The member sets weekly goals (mandatory when the owner requires them) and submits daily claims.
4. The member can edit or delete claims while the week is pending.
5. Once the week is complete, the Cash Remuneration owner signs the weekly claim.
6. The member withdraws the signed claim on-chain.
7. The portal reconciles the stored status with the current contract.

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Company owner"]
  actor1["Account funder"]
  actor2["Company member"]
  actor3["Claim owner"]
  actor4["Cash Remuneration owner"]
  actor5["Authorized treasury actor"]
  subgraph module["Module use cases"]
    uc0(["Set a Member&#x27;s Wage<br/>US-PAYROLL-001 · 🧪 Validation"])
    uc1(["Pause or Resume a Member&#x27;s Wage<br/>US-PAYROLL-002 · 🧪 Validation"])
    uc2(["Fund the Payroll Contract<br/>US-PAYROLL-003 · 🚧 In Progress"])
    uc3(["Set Weekly Goals<br/>US-PAYROLL-004 · 🧪 Validation"])
    uc4(["Submit a Daily Claim<br/>US-PAYROLL-005 · 🧪 Validation"])
    uc5(["Edit a Daily Claim<br/>US-PAYROLL-006 · 🧪 Validation"])
    uc6(["Delete a Daily Claim<br/>US-PAYROLL-007 · 🧪 Validation"])
    uc7(["Sign a Completed Weekly Claim<br/>US-PAYROLL-008 · 🧪 Validation"])
    uc8(["Disable or Re-enable a Signed Weekly Claim<br/>US-PAYROLL-009 · 🧪 Validation"])
    uc9(["Withdraw an Approved Weekly Claim<br/>US-PAYROLL-010 · 🧪 Validation"])
    uc10(["Reconcile Weekly Claims With the Chain<br/>US-PAYROLL-011 · 🧪 Validation"])
    uc11(["Review Payroll History<br/>US-PAYROLL-012 · 🧪 Validation"])
    uc12(["Review the Payroll Account Position<br/>US-PAYROLL-013 · 🚧 In Progress"])
    uc13(["Return Payroll funds to Bank<br/>US-PAYROLL-014 · 🚧 In Progress"])
    uc14(["Require Weekly Goals<br/>US-PAYROLL-015 · 🧪 Validation"])
  end
  actor0 --- uc0
  actor0 --- uc1
  actor1 --- uc2
  actor2 --- uc3
  actor2 --- uc4
  actor3 --- uc5
  actor3 --- uc6
  actor4 --- uc7
  actor4 --- uc8
  actor3 --- uc9
  actor2 --- uc10
  actor2 --- uc11
  actor2 --- uc12
  actor5 --- uc13
  actor0 --- uc14
```

## Status Overview

| User Story                                                                   | Feature                                    | Actor                     | Status         | Intended Scope |
| ---------------------------------------------------------------------------- | ------------------------------------------ | ------------------------- | -------------- | -------------- |
| [US-PAYROLL-001](#us-payroll-001-set-a-members-wage)                         | Set a Member's Wage                        | Company owner             | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-002](#us-payroll-002-pause-or-resume-a-members-wage)             | Pause or Resume a Member's Wage            | Company owner             | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-003](#us-payroll-003-fund-the-payroll-contract)                  | Fund the Payroll Contract                  | Account funder            | 🚧 In Progress | Not assessed   |
| [US-PAYROLL-004](#us-payroll-004-set-weekly-goals)                           | Set Weekly Goals                           | Company member            | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-005](#us-payroll-005-submit-a-daily-claim)                       | Submit a Daily Claim                       | Company member            | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-006](#us-payroll-006-edit-a-daily-claim)                         | Edit a Daily Claim                         | Claim owner               | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-007](#us-payroll-007-delete-a-daily-claim)                       | Delete a Daily Claim                       | Claim owner               | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-008](#us-payroll-008-sign-a-completed-weekly-claim)              | Sign a Completed Weekly Claim              | Cash Remuneration owner   | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-009](#us-payroll-009-disable-or-re-enable-a-signed-weekly-claim) | Disable or Re-enable a Signed Weekly Claim | Cash Remuneration owner   | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-010](#us-payroll-010-withdraw-an-approved-weekly-claim)          | Withdraw an Approved Weekly Claim          | Claim owner               | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-011](#us-payroll-011-reconcile-weekly-claims-with-the-chain)     | Reconcile Weekly Claims With the Chain     | Company member            | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-012](#us-payroll-012-review-payroll-history)                     | Review Payroll History                     | Company member            | 🧪 Validation  | Not assessed   |
| [US-PAYROLL-013](#us-payroll-013-review-the-payroll-account-position)        | Review the Payroll Account Position        | Company member            | 🚧 In Progress | Not assessed   |
| [US-PAYROLL-014](#us-payroll-014-return-payroll-funds-to-bank)               | Return Payroll funds to Bank               | Authorized treasury actor | 🚧 In Progress | Not assessed   |
| [US-PAYROLL-015](#us-payroll-015-require-weekly-goals)                       | Require Weekly Goals                       | Company owner             | 🧪 Validation  | Not assessed   |

## Test Coverage Overview

Coverage targets summarize the reviewed proof for each criterion. Test references are candidates, not proof by themselves. The latest
pass/fail result belongs to CI or a test-run record. The per-story tables show the required layer, linked evidence, and any missing or
insufficient proof.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story     | Main Journey  | Coverage Target                              | Gaps                                                            |
| -------------- | ------------- | -------------------------------------------- | --------------------------------------------------------------- |
| US-PAYROLL-001 | ✅ Integrated | 🔎 13/27 met · 14 unverified                 | 14 AC unverified                                                |
| US-PAYROLL-002 | ✅ Integrated | ⚠️ 9/12 met · 1 insufficient · 2 unverified  | `AC-US-PAYROLL-002-03`; 2 AC unverified                         |
| US-PAYROLL-003 | 🚧 Partial    | 🔎 3/8 met · 5 unverified                    | 5 AC unverified                                                 |
| US-PAYROLL-004 | ✅ Integrated | 🔎 7/11 met · 4 unverified                   | 4 AC unverified                                                 |
| US-PAYROLL-005 | ✅ Integrated | ⚠️ 14/25 met · 2 insufficient · 9 unverified | `AC-US-PAYROLL-005-01`, `AC-US-PAYROLL-005-05`; 9 AC unverified |
| US-PAYROLL-006 | ✅ Integrated | 🔎 8/13 met · 5 unverified                   | 5 AC unverified                                                 |
| US-PAYROLL-007 | ✅ Integrated | ⚠️ 6/8 met · 1 insufficient · 1 unverified   | `AC-US-PAYROLL-007-01`; 1 AC unverified                         |
| US-PAYROLL-008 | ✅ Integrated | ⚠️ 11/17 met · 1 insufficient · 5 unverified | `AC-US-PAYROLL-008-01`; 5 AC unverified                         |
| US-PAYROLL-009 | ✅ Integrated | ⚠️ 1/8 met · 4 insufficient · 3 unverified   | `AC-US-PAYROLL-009-01`–`AC-US-PAYROLL-009-04`; 3 AC unverified  |
| US-PAYROLL-010 | ✅ Integrated | ⚠️ 11/18 met · 4 insufficient · 3 unverified | `AC-US-PAYROLL-010-01`–`AC-US-PAYROLL-010-04`; 3 AC unverified  |
| US-PAYROLL-011 | ✅ Integrated | 🔎 9/12 met · 3 unverified                   | 3 AC unverified                                                 |
| US-PAYROLL-012 | ✅ Integrated | 🔎 12/14 met · 2 unverified                  | 2 AC unverified                                                 |
| US-PAYROLL-013 | ✅ Integrated | ⚠️ 3/9 met · 1 insufficient · 5 unverified   | `AC-US-PAYROLL-013-04`; 5 AC unverified                         |
| US-PAYROLL-014 | 🚧 Partial    | 🔎 0/8 met · 8 unverified                    | 8 AC unverified                                                 |
| US-PAYROLL-015 | Not required  | ⚠️ 2/4 met · 1 insufficient · 1 unverified   | `AC-US-PAYROLL-015-04`; 1 AC unverified                         |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-PAYROLL-001: Set a Member's Wage

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-001: Set a Member's Wage

**As a** company owner\
**I want to** set a member's hourly rates and hour limits\
**So that** they can submit claims for fair, bounded compensation

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-001-01` A company owner can set a wage for any company member.
- [x] `AC-US-PAYROLL-001-02` A successful wage request persists a new version that subsequent member-wage reads return.
- [x] `AC-US-PAYROLL-001-03` Member-wage reads expose the standard rates, overtime rates, weekly allowance, and daily allowance.

##### Business Rules

- [x] `AC-US-PAYROLL-001-04` A wage belongs to one member and stores standard rates separately from optional overtime rates.
- [x] `AC-US-PAYROLL-001-05` Standard rates support the network-native token, USDC, and SHER.
- [x] `AC-US-PAYROLL-001-06` At least one standard token rate must be enabled with a positive value.
- [x] `AC-US-PAYROLL-001-07` A disabled token rate is submitted as zero.
- [x] `AC-US-PAYROLL-001-08` The regular weekly allowance is a whole number from 1 to 40 hours.
- [x] `AC-US-PAYROLL-001-09` The daily allowance is a whole number from 1 to 24 hours.
- [x] `AC-US-PAYROLL-001-10` The daily allowance defaults to 8 hours.
- [x] `AC-US-PAYROLL-001-11` The daily allowance remains a per-day cap even when the weekly allowance still has unused capacity.
- [x] `AC-US-PAYROLL-001-12` Overtime configuration requires at least one positive overtime rate.
- [x] `AC-US-PAYROLL-001-13` The overtime allowance is a whole number from 1 to 20 hours.
- [x] `AC-US-PAYROLL-001-14` A replacement wage references the operative wage as its predecessor without overwriting version history.
- [x] `AC-US-PAYROLL-001-15` A new wage version becomes current immediately without a future activation option.
- [x] `AC-US-PAYROLL-001-16` A weekly claim containing daily claims retains its initial wage for the pricing and validation of all later
      claims in that ISO week.
- [x] `AC-US-PAYROLL-001-17` The first daily claim in a goals-only weekly row uses the member's current wage.
- [x] `AC-US-PAYROLL-001-18` _(database)_ At most one weekly claim can exist for each company, member, and ISO week.
- [x] `AC-US-PAYROLL-001-19` _(migration)_ Legacy duplicate member-week records stop the migration for explicit reconciliation instead of
      losing claims, goals, signatures, or terminal states.
- [x] `AC-US-PAYROLL-001-20` The wage lifecycle has no cancellation operation.
- [x] `AC-US-PAYROLL-001-21` Only company owners can set wages.
- [x] `AC-US-PAYROLL-001-22` Every wage version is stored off-chain.
- [x] `AC-US-PAYROLL-001-23` The wage endpoint returns the current wage.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-001-24` Member-wage reads distinguish members who do not have a wage.
- [x] `AC-US-PAYROLL-001-25` A disabled wage cannot be replaced until the owner resumes it.
- [x] `AC-US-PAYROLL-001-26` Archived companies cannot create wages.
- [x] `AC-US-PAYROLL-001-27` Archived companies cannot replace wages.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status        |
| ---------------------- | ------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-001-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-03` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-04` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-05` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-06` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-07` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-08` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-09` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-11` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-12` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-13` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-001-14` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-15` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-16` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-17` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-18` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-19` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-20` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-21` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-22` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-23` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-24` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-001-25` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-26` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-001-27` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |

**Dependencies:** Companies and Workspace

## FEAT-PAYROLL-002: Pause or Resume a Member's Wage

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-002: Pause or Resume a Member's Wage

**As a** company owner\
**I want to** pause a member's wage and resume it later\
**So that** I can freeze payroll activity without deleting wage history

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-002-01` The owner can pause an active wage.
- [x] `AC-US-PAYROLL-002-02` The owner can resume a paused wage.
- [x] `AC-US-PAYROLL-002-03` Resuming a wage restores daily-claim actions.
- [x] `AC-US-PAYROLL-002-04` Resuming a wage permits the owner to replace it.

##### Business Rules

- [x] `AC-US-PAYROLL-002-05` A paused wage blocks new daily claims.
- [x] `AC-US-PAYROLL-002-06` A paused wage blocks daily-claim edits.
- [x] `AC-US-PAYROLL-002-07` A paused wage blocks daily-claim deletion.
- [x] `AC-US-PAYROLL-002-08` A paused wage blocks replacement wages.
- [x] `AC-US-PAYROLL-002-09` Non-owners cannot change the wage status.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-002-10` The status of a missing wage cannot be changed.
- [x] `AC-US-PAYROLL-002-11` The status of a historical wage cannot be changed.
- [x] `AC-US-PAYROLL-002-12` The wage status of an archived company cannot be changed.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence            | Status          |
| ---------------------- | ------------------------------------- | --------------------------- | --------------- |
| `AC-US-PAYROLL-002-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E + BACKEND-UNIT | ✅ Met          |
| `AC-US-PAYROLL-002-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E + BACKEND-UNIT | ✅ Met          |
| `AC-US-PAYROLL-002-03` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E                | ⚠️ Insufficient |
| `AC-US-PAYROLL-002-04` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT               | ✅ Met          |
| `AC-US-PAYROLL-002-05` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-06` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-07` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-08` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-09` | `PS-BACKEND-UNIT`                     | Not assessed                | 🔎 Unverified   |
| `AC-US-PAYROLL-002-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-11` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met          |
| `AC-US-PAYROLL-002-12` | `PS-BACKEND-UNIT`                     | Not assessed                | 🔎 Unverified   |

**Dependencies:** US-PAYROLL-001

## FEAT-PAYROLL-003: Fund the Payroll Contract

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-003: Fund the Payroll Contract

**As an** account funder\
**I want to** add assets to the Cash Remuneration account\
**So that** members can withdraw compensation paid in non-mintable assets

The funder may use a wallet directly or an authorized Bank transfer. `US-ACCOUNTS-BANK-002` owns the Bank-side action and its fee; this
story owns the Payroll balance and payment availability. Native transfers call the receiver, while direct ERC-20 transfers do not emit a
Payroll deposit event.

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-003-01` The Bank owner can send native assets to the Cash Remuneration address.
- [x] `AC-US-PAYROLL-003-02` The Bank owner can send supported ERC-20 assets to the Cash Remuneration address.
- [x] `AC-US-PAYROLL-003-03` Native currency sent from a wallet to Cash Remuneration increases its native balance. _(contract)_
- [x] `AC-US-PAYROLL-003-04` A supported ERC-20 sent directly from a wallet to Cash Remuneration increases that token's balance.
      _(contract)_

##### Business Rules

- [x] `AC-US-PAYROLL-003-05` _(contract)_ SHER compensation follows the configured Investor minting path instead of requiring a prefunded
      SHER balance.
- [ ] `AC-US-PAYROLL-003-07` A Bank funding action offers an ERC-20 destination only when Cash Remuneration supports that token.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-003-06` _(contract)_ A withdrawal in a non-mintable asset fails when the Cash Remuneration contract lacks the required
      balance.
- [ ] `AC-US-PAYROLL-003-08` A wallet-origin ERC-20 transfer is identifiable in Payroll account history even though the Cash Remuneration
      contract emits no deposit event.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                         | Current Evidence | Status        |
| ---------------------- | -------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-003-01` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-003-02` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-003-03` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-003-04` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-003-05` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-003-06` | `PS-CONTRACT-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-003-07` | `PS-FRONTEND-E2E`                      | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-003-08` | `PS-FRONTEND-E2E`                      | Not assessed     | 🔎 Unverified |

**Accounting:** Bank-origin funding is a company-pocket movement booked by
[`UC-BANK-03`](../accounting/journal-entry-catalogue.md#uc-bank-03--bank-funds-a-company-pocket). Direct wallet funding requires the source
and purpose classification planned in [#2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878); receiving funds is not itself a
wage expense.

**Cross-domain relationship:** Transfer handoff from `US-ACCOUNTS-BANK-002` for Bank-origin funding; direct wallet funding has no Bank
initiation story. [Accounting #2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878) owns direct-movement discovery and
reconciliation.

**Dependencies:** Current Cash Remuneration contract and a connected wallet or `US-ACCOUNTS-BANK-002`

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                          | This story's responsibility                                 | Other participating stories                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bank funds Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                         | Owns the credited Payroll balance and payment availability. | [US-ACCOUNTS-BANK-002](../accounts/README.md#us-accounts-bank-002-transfer-bank-funds) — initiates the transfer and owns Bank authorization, amount, and fee |
| Safe funds Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                         | Owns the credited Payroll balance and payment availability. | [US-ACCOUNTS-SAFE-003](../accounts/README.md#us-accounts-safe-003-manage-safe-funds) — initiates the Safe transfer                                           |
| An approved Expense payout reaches Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Owns the credited Payroll balance and payment availability. | [US-ACCOUNTS-EXP-002](../accounts/README.md#us-accounts-exp-002-spend-from-the-expense-account) — executes the approved payout to a company pocket           |

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                 | This story owns                                 | Related stories and roles                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Payroll without established business purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns received funding and payment availability. | [US-PAYROLL-013](README.md#us-payroll-013-review-the-payroll-account-position) — owns Payroll position and history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

## FEAT-PAYROLL-004: Set Weekly Goals

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-004: Set Weekly Goals

**As a** company member\
**I want to** record my goals for an ISO week\
**So that** my planned work is visible beside my submitted claims

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-004-01` A member with a wage can submit a free-form Markdown goals memo.
- [x] `AC-US-PAYROLL-004-02` Goals can create a pending weekly claim before any daily hours are submitted.
- [x] `AC-US-PAYROLL-004-03` Saving again updates the single goals memo for that member and week.
- [x] `AC-US-PAYROLL-004-04` Goals can be cleared with an empty memo.

##### Business Rules

- [x] `AC-US-PAYROLL-004-05` Each member and ISO week has at most one goals memo.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-004-06` A member without an applicable wage cannot create a weekly goals record.
- [x] `AC-US-PAYROLL-004-07` Goals are read-only once the week is signed.
- [x] `AC-US-PAYROLL-004-08` Goals are read-only once the week is withdrawn.
- [x] `AC-US-PAYROLL-004-09` Goals are read-only once the week is disabled.
- [x] `AC-US-PAYROLL-004-10` Archived companies cannot create weekly goals.
- [x] `AC-US-PAYROLL-004-11` Archived companies cannot update weekly goals.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status        |
| ---------------------- | ------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-004-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-004-02` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-03` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-004-04` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-004-05` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-004-06` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-07` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-08` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-09` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-004-11` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |

**Dependencies:** US-PAYROLL-001

## FEAT-PAYROLL-005: Submit a Daily Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-005: Submit a Daily Claim

**As a** company member\
**I want to** log the work completed on a given day\
**So that** it can be included in my weekly compensation

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-005-01` A member can submit a daily claim for themselves.
- [x] `AC-US-PAYROLL-005-02` A successful submission persists the daily claim and exposes it through subsequent weekly-claim reads.

##### Business Rules

- [x] `AC-US-PAYROLL-005-03` A daily claim stores its work date in UTC.
- [x] `AC-US-PAYROLL-005-04` A daily-claim duration must be greater than 0.
- [x] `AC-US-PAYROLL-005-05` A daily-claim duration must use ten-minute increments.
- [x] `AC-US-PAYROLL-005-06` A daily-claim duration cannot exceed 24 hours.
- [x] `AC-US-PAYROLL-005-07` A daily-claim duration cannot exceed the wage's lower daily allowance.
- [x] `AC-US-PAYROLL-005-08` A daily-claim memo must contain 1 to 3,000 characters after trimming.
- [x] `AC-US-PAYROLL-005-09` A daily claim can contain at most ten attachments.
- [x] `AC-US-PAYROLL-005-10` Daily-allowance validation adds the new duration to the existing claims for the selected work date.
- [x] `AC-US-PAYROLL-005-11` _(API)_ The weekly total cannot exceed the combined regular and overtime allowances.
- [x] `AC-US-PAYROLL-005-12` _(API)_ The server enforces the daily allowance with an 8-hour fallback for legacy wages.
- [x] `AC-US-PAYROLL-005-13` When submission restriction is active, the portal accepts claims only for the current ISO week.
- [x] `AC-US-PAYROLL-005-14` _(API)_ When submission restriction is active, the API accepts claims only for the current ISO week.
- [x] `AC-US-PAYROLL-005-15` When submission restriction is active, the portal accepts work dates at most four days in the past.
- [x] `AC-US-PAYROLL-005-16` _(API)_ When submission restriction is active, the API accepts work dates at most four days in the past.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-005-17` A daily claim submitted for another member is rejected.
- [x] `AC-US-PAYROLL-005-18` A daily claim submitted without an applicable wage is rejected.
- [x] `AC-US-PAYROLL-005-19` A signed week or a week that already carries a signature rejects new daily claims.
- [x] `AC-US-PAYROLL-005-20` A withdrawn week rejects new daily claims.
- [x] `AC-US-PAYROLL-005-21` A disabled week rejects new daily claims.
- [x] `AC-US-PAYROLL-005-22` A paused wage rejects new claims.
- [x] `AC-US-PAYROLL-005-23` A rejected submission leaves the daily-claim state unchanged and returns its rejection reason.
- [x] `AC-US-PAYROLL-005-24` An attachment with an unsupported file type is rejected before the daily claim is submitted.
- [x] `AC-US-PAYROLL-005-25` An attachment larger than 10 MB is rejected before the daily claim is submitted.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status          |
| ---------------------- | ------------------------------------- | ---------------- | --------------- |
| `AC-US-PAYROLL-005-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-005-02` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-03` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-04` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-05` | `PS-FRONTEND-UNIT`                    | None verified    | ⚠️ Insufficient |
| `AC-US-PAYROLL-005-06` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-07` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-08` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-09` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-10` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-11` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-12` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-13` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-14` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-15` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-005-16` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-17` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-18` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-19` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-20` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-21` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-22` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-005-23` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-24` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-005-25` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |

When the company requires weekly goals, submission also depends on the member's goals for that week
([US-PAYROLL-015](#us-payroll-015-require-weekly-goals)).

**Accounting:** The daily claim changes the source amount for
[`UC-CASH-02`](../accounting/journal-entry-catalogue.md#uc-cash-02--weekly-wage-accrual). The journal entry is created only after the
containing work week ends and remains eligible.

**Dependencies:** US-PAYROLL-001

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                          | This story's responsibility                          | Other participating stories                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A work week ends with submitted daily claims and an eligible weekly claim. [UC-PAYROLL-001](../accounting/journal-entry-catalogue.md#uc-payroll-001--weekly-wage-accrual) | Supplies the daily claims used to calculate accrual. | [US-PAYROLL-009](#us-payroll-009-disable-or-re-enable-a-signed-weekly-claim) — controls claim eligibility; changing status creates no separate entry |

## FEAT-PAYROLL-006: Edit a Daily Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-006: Edit a Daily Claim

**As a** company member\
**I want to** correct a daily claim\
**So that** mistakes can be fixed before the week is approved

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-006-01` The claim owner can edit the duration, memo, and attachments while the week is pending.
- [x] `AC-US-PAYROLL-006-02` A successful edit persists the new claim values.

##### Business Rules

- [x] `AC-US-PAYROLL-006-03` Editing cannot change the claim's original work date.
- [x] `AC-US-PAYROLL-006-04` The update API permits a partial update without a memo.
- [x] `AC-US-PAYROLL-006-05` A supplied memo must contain 1 to 3,000 characters after trimming.
- [x] `AC-US-PAYROLL-006-06` The combined existing and new attachment count cannot exceed ten.
- [x] `AC-US-PAYROLL-006-07` _(API)_ The weekly allowance is rechecked while excluding the claim being edited.
- [x] `AC-US-PAYROLL-006-08` _(API)_ The daily allowance is rechecked for the original work date while excluding the claim being edited.
- [x] `AC-US-PAYROLL-006-09` A user other than the claim owner cannot edit the claim.
- [x] `AC-US-PAYROLL-006-10` The API rejects claim edits when the weekly claim is disabled.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-006-11` A paused wage blocks claim editing.
- [x] `AC-US-PAYROLL-006-12` A rejected edit leaves the stored claim unchanged and returns its rejection reason.
- [x] `AC-US-PAYROLL-006-13` Archived companies cannot edit claims.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status        |
| ---------------------- | ------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-006-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-006-02` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-006-03` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-006-04` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-006-05` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-006-06` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-006-07` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-006-08` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-006-09` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-006-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-006-11` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-006-12` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-006-13` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |

When the company requires weekly goals, editing also depends on the member's goals for that week
([US-PAYROLL-015](#us-payroll-015-require-weekly-goals)).

**Dependencies:** US-PAYROLL-005

## FEAT-PAYROLL-007: Delete a Daily Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-007: Delete a Daily Claim

**As a** company member\
**I want to** delete a daily claim entered by mistake\
**So that** it is removed before the week is approved

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-007-01` A confirmed deletion removes the claim and its stored attachments from subsequent weekly-claim reads.

##### Business Rules

- [x] `AC-US-PAYROLL-007-02` Deleting a daily claim requires its owner's confirmation before stored data changes.
- [x] `AC-US-PAYROLL-007-03` Deleting the final daily claim removes an otherwise empty weekly claim but preserves one that still contains
      goals.
- [x] `AC-US-PAYROLL-007-04` A user other than the claim owner cannot delete the claim.
- [x] `AC-US-PAYROLL-007-05` The API rejects claim deletion when the weekly claim is disabled.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-007-06` A paused wage blocks claim deletion.
- [x] `AC-US-PAYROLL-007-07` Archived companies cannot delete claims.
- [x] `AC-US-PAYROLL-007-08` A failed deletion leaves the stored claim unchanged and returns a failure outcome.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status          |
| ---------------------- | ------------------------------------- | ---------------- | --------------- |
| `AC-US-PAYROLL-007-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-007-02` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-007-03` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-007-04` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-007-05` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-007-06` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-007-07` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-007-08` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |

**Dependencies:** US-PAYROLL-005

## FEAT-PAYROLL-008: Sign a Completed Weekly Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-008: Sign a Completed Weekly Claim

**As a** Cash Remuneration contract owner\
**I want to** sign a member's completed weekly claim\
**So that** the member is authorised to withdraw that week's compensation

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-008-01` Only the current Cash Remuneration contract owner can initiate signing through the product journey.
- [x] `AC-US-PAYROLL-008-02` Signing requests an EIP-712 wallet signature bound to Cash Remuneration version 1, the active contract, and the
      active chain.

##### Business Rules

- [x] `AC-US-PAYROLL-008-03` The API authorizes only the current Cash Remuneration contract owner.
- [x] `AC-US-PAYROLL-008-04` The product journey permits signing only when the weekly claim contains at least one daily claim.
- [x] `AC-US-PAYROLL-008-05` _(API)_ The backend rejects signing a goals-only weekly claim before storing a signature or changing its
      status.
- [x] `AC-US-PAYROLL-008-06` Normal signing applies only to pending weeks.
- [x] `AC-US-PAYROLL-008-07` A disabled claim uses the explicit re-sign flow.
- [x] `AC-US-PAYROLL-008-08` Re-signing a disabled current-contract claim re-enables its existing signature before storing the replacement.
- [x] `AC-US-PAYROLL-008-09` _(API)_ The signed-against contract must match the company's current Cash Remuneration contract.
- [x] `AC-US-PAYROLL-008-10` _(API)_ The recovered signer must match the caller.
- [x] `AC-US-PAYROLL-008-17` The signed claim pays each token what the wage defines and the weekly claim displays: the regular rate for
      regular hours, the overtime rate for overtime hours, and nothing for overtime hours in a token without an overtime rate. The
      contract's single weekly rate can round the paid amount down by a few base units.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-008-11` The current week cannot be signed.
- [x] `AC-US-PAYROLL-008-12` A future week cannot be signed.
- [x] `AC-US-PAYROLL-008-13` Archived companies cannot sign weekly claims.
- [x] `AC-US-PAYROLL-008-14` Companies that have not migrated to the current Officer generation cannot sign weekly claims.
- [x] `AC-US-PAYROLL-008-15` Rejecting the wallet signature leaves the weekly claim's stored status and signature unchanged.
- [x] `AC-US-PAYROLL-008-16` Reconciliation clears a previous-contract signature and returns its weekly claim to pending.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status          |
| ---------------------- | ------------------------------------- | ---------------- | --------------- |
| `AC-US-PAYROLL-008-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-008-02` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-008-03` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-008-04` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-008-05` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-008-06` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-008-07` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-008-08` | `PS-FRONTEND-UNIT`                    | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-008-09` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-008-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-008-11` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-008-12` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-008-13` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-008-14` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-008-15` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-008-16` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-008-17` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met          |

**Accounting:** Signing authorizes settlement but does not trigger the wage accrual; `UC-CASH-02` is dated at the end of the eligible work
week.

**Dependencies:** US-PAYROLL-005

## FEAT-PAYROLL-009: Disable or Re-enable a Signed Weekly Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-009: Disable or Re-enable a Signed Weekly Claim

**As a** Cash Remuneration contract owner\
**I want to** disable a signed weekly claim and re-enable it if appropriate\
**So that** I can stop its payout before the member withdraws

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-009-01` The current Cash Remuneration owner can disable a signed claim on-chain.
- [x] `AC-US-PAYROLL-009-02` The owner can re-enable a disabled claim that has an existing signature.
- [x] `AC-US-PAYROLL-009-03` A successful on-chain disable operation reconciles the stored weekly claim to disabled.
- [x] `AC-US-PAYROLL-009-04` A successful on-chain enable operation reconciles the stored weekly claim to signed.

##### Business Rules

- [x] `AC-US-PAYROLL-009-05` Users who are not the Cash Remuneration owner cannot invoke the contract actions.
- [x] `AC-US-PAYROLL-009-06` The legacy weekly-claim update API does not change stored status without the matching on-chain action.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-009-07` A withdrawn claim cannot transition to disabled.
- [x] `AC-US-PAYROLL-009-08` A withdrawn claim cannot transition to enabled.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                         | Current Evidence  | Status          |
| ---------------------- | -------------------------------------- | ----------------- | --------------- |
| `AC-US-PAYROLL-009-01` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | FRONTEND-E2E      | ⚠️ Insufficient |
| `AC-US-PAYROLL-009-02` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | FRONTEND-UNIT-E2E | ⚠️ Insufficient |
| `AC-US-PAYROLL-009-03` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`  | FRONTEND-UNIT-E2E | ⚠️ Insufficient |
| `AC-US-PAYROLL-009-04` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`  | FRONTEND-UNIT-E2E | ⚠️ Insufficient |
| `AC-US-PAYROLL-009-05` | `PS-FRONTEND-UNIT`                     | Not assessed      | 🔎 Unverified   |
| `AC-US-PAYROLL-009-06` | `PS-BACKEND-UNIT`                      | BACKEND-UNIT      | ✅ Met          |
| `AC-US-PAYROLL-009-07` | `PS-FRONTEND-UNIT`                     | Not assessed      | 🔎 Unverified   |
| `AC-US-PAYROLL-009-08` | `PS-FRONTEND-UNIT`                     | Not assessed      | 🔎 Unverified   |

**Accounting:** A disabled weekly claim is excluded from
[`UC-CASH-02`](../accounting/journal-entry-catalogue.md#uc-cash-02--weekly-wage-accrual); re-enabling it restores eligibility.

**Dependencies:** US-PAYROLL-008

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                          | This story's responsibility                                            | Other participating stories                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| A work week ends with submitted daily claims and an eligible weekly claim. [UC-PAYROLL-001](../accounting/journal-entry-catalogue.md#uc-payroll-001--weekly-wage-accrual) | Controls claim eligibility; changing status creates no separate entry. | [US-PAYROLL-005](#us-payroll-005-submit-a-daily-claim) — supplies the daily claims used to calculate accrual |

## FEAT-PAYROLL-010: Withdraw an Approved Weekly Claim

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-010: Withdraw an Approved Weekly Claim

**As a** paid company member\
**I want to** withdraw my signed weekly claim\
**So that** I receive the approved compensation in my wallet

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-010-01` Only the member named by a signed weekly claim can initiate its withdrawal.
- [x] `AC-US-PAYROLL-010-02` Withdrawal sends the complete native-token, ERC-20, and mintable-token wage payload on-chain.
- [x] `AC-US-PAYROLL-010-03` A successful withdrawal transfers the approved compensation.
- [x] `AC-US-PAYROLL-010-04` A successful withdrawal reconciles the stored status with the contract.

##### Business Rules

- [x] `AC-US-PAYROLL-010-05` _(API)_ Only the member named by the weekly claim can mark it as withdrawn.
- [x] `AC-US-PAYROLL-010-06` A signature bound to another Cash Remuneration contract or network is rejected before the transaction.
- [x] `AC-US-PAYROLL-010-07` A signature that no longer recovers the current contract owner is rejected.
- [x] `AC-US-PAYROLL-010-08` _(contract)_ The caller must match the employee encoded by the signed claim.
- [x] `AC-US-PAYROLL-010-09` Product withdrawal requires both signed status and a stored signature.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-010-10` A paid claim cannot be withdrawn.
- [x] `AC-US-PAYROLL-010-11` A claim belonging to an archived company cannot be withdrawn.
- [x] `AC-US-PAYROLL-010-12` _(contract)_ A paid claim reverts.
- [x] `AC-US-PAYROLL-010-13` _(contract)_ A disabled claim reverts.
- [x] `AC-US-PAYROLL-010-14` _(contract)_ A claim with an unsupported token reverts.
- [x] `AC-US-PAYROLL-010-15` _(contract)_ A claim reverts when the Cash Remuneration contract lacks the required balance.
- [x] `AC-US-PAYROLL-010-16` _(contract)_ A withdrawal reverts while the Cash Remuneration contract is paused.
- [x] `AC-US-PAYROLL-010-17` Cancelling the wallet transaction leaves the claim unpaid and its stored status unchanged.
- [x] `AC-US-PAYROLL-010-18` _(contract)_ A claim funded with the weekly total of each asset pays in full, whichever of the native, ERC-20
      and SHER rates it combines, and no asset pays more than its weekly total.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                         | Current Evidence | Status          |
| ---------------------- | -------------------------------------- | ---------------- | --------------- |
| `AC-US-PAYROLL-010-01` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-010-02` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-010-03` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-010-04` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`  | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-PAYROLL-010-05` | `PS-BACKEND-UNIT`                      | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-010-06` | `PS-FRONTEND-UNIT`                     | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-07` | `PS-FRONTEND-UNIT`                     | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-08` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-09` | `PS-FRONTEND-UNIT`                     | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-10` | `PS-BACKEND-UNIT`                      | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-010-11` | `PS-FRONTEND-UNIT`                     | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-12` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-13` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-14` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-15` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-16` | `PS-CONTRACT-UNIT`                     | CONTRACT-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-010-17` | `PS-FRONTEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-010-18` | `PS-CONTRACT-UNIT`                     | Not assessed     | 🔎 Unverified   |

**Accounting:** A successful withdrawal settles the obligation through
[`UC-CASH-03`](../accounting/journal-entry-catalogue.md#uc-cash-03--wage-settlement). Cash credits Payroll cash; SHER moves promised shares
into Investor Equity.

**Dependencies:** US-PAYROLL-008, US-PAYROLL-003

## FEAT-PAYROLL-011: Reconcile Weekly Claims With the Chain

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-011: Reconcile Weekly Claims With the Chain

**As a** system\
**I want to** reconcile signed and disabled weekly claims with the active contract\
**So that** the portal reflects paid, disabled, and stale-signature state

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-011-01` Reconciliation evaluates every signed or disabled weekly claim.
- [x] `AC-US-PAYROLL-011-02` Reconciliation updates a paid weekly claim to withdrawn.
- [x] `AC-US-PAYROLL-011-03` Reconciliation updates an on-chain-disabled weekly claim to disabled.
- [x] `AC-US-PAYROLL-011-04` Reconciliation runs when company data loads.
- [x] `AC-US-PAYROLL-011-05` Reconciliation runs after a successful withdrawal.
- [x] `AC-US-PAYROLL-011-06` Reconciliation runs after a successful disable operation.
- [x] `AC-US-PAYROLL-011-07` Reconciliation runs after a successful enable operation.
- [x] `AC-US-PAYROLL-011-08` Reconciliation reports the numbers of processed, updated, and skipped claims.
- [x] `AC-US-PAYROLL-011-09` Subsequent weekly-claim reads expose the reconciled statuses.

##### Business Rules

- [x] `AC-US-PAYROLL-011-10` A signature bound to a previous Cash Remuneration contract is cleared and its weekly claim returns to pending.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-011-11` A missing or invalid signature skips only the affected weekly claim.
- [x] `AC-US-PAYROLL-011-12` A failed contract read skips only the affected weekly claim.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence | Status        |
| ---------------------- | ------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-011-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-011-02` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-011-03` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-011-04` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-011-05` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-011-06` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-011-07` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-011-08` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-011-09` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-011-10` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-011-11` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-011-12` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified |

**Dependencies:** US-PAYROLL-008

## FEAT-PAYROLL-012: Review Payroll History

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-012: Review Payroll History

**As a** company member or owner\
**I want to** review weekly claims and their status\
**So that** I can track recorded work and completed payments

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-012-01` A member can review each weekly claim's status, total duration, token amounts, daily breakdown, goals, and
      attachments.
- [x] `AC-US-PAYROLL-012-14` The daily breakdown folds a claim memo longer than three lines until the member selects "Read more".
- [x] `AC-US-PAYROLL-012-02` Company-wide payroll history provides each claim's member, week, duration, rates, computed amounts, status, and
      valid transitions.
- [x] `AC-US-PAYROLL-012-03` A company member can select another current member to review that member's claim history. The selector and
      member header display wallet addresses in the CNC abbreviated format (`0x098C...9DFB`); search, navigation, copying, and explorer
      links use the complete address.
- [x] `AC-US-PAYROLL-012-04` _(API)_ Weekly claims can be filtered by status.
- [x] `AC-US-PAYROLL-012-05` _(API)_ Weekly claims can be filtered by member.
- [x] `AC-US-PAYROLL-012-06` _(API)_ Weekly-claim total minutes are derived from their daily claims.

##### Business Rules

- [x] `AC-US-PAYROLL-012-07` Paginated company-wide payroll history returns at most 100 rows per page.
- [x] `AC-US-PAYROLL-012-08` Unpaginated company-wide payroll history uses the `{ data, total }` response shape.
- [x] `AC-US-PAYROLL-012-09` Every authenticated company member can retrieve company-wide payroll records so that compensation remains
      transparent within the company.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-012-10` An invalid status filter is rejected.
- [x] `AC-US-PAYROLL-012-11` An invalid member-address filter is rejected.
- [x] `AC-US-PAYROLL-012-12` An invalid page filter is rejected.
- [x] `AC-US-PAYROLL-012-13` An invalid limit filter is rejected.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy     | Current Evidence | Status        |
| ---------------------- | ------------------ | ---------------- | ------------- |
| `AC-US-PAYROLL-012-01` | `PS-FRONTEND-E2E`  | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-012-02` | `PS-FRONTEND-UNIT` | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-PAYROLL-012-03` | `PS-FRONTEND-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-012-04` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-05` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-06` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-07` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-08` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-09` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-10` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-11` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-12` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-13` | `PS-BACKEND-UNIT`  | BACKEND-UNIT     | ✅ Met        |
| `AC-US-PAYROLL-012-14` | `PS-FRONTEND-UNIT` | FRONTEND-UNIT    | ✅ Met        |

**Dependencies:** US-PAYROLL-005

## FEAT-PAYROLL-013: Review the Payroll Account Position

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-013: Review the Payroll Account Position

**As a** company member\
**I want to** inspect the Cash Remuneration account position and activity\
**So that** I can understand payroll liquidity, pending obligations, and account movements

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-013-01` A company member can inspect the Cash Remuneration address, total balance, and token holdings.
- [x] `AC-US-PAYROLL-013-02` The account summary reports the value of signed claims that remain pending for withdrawal.
- [x] `AC-US-PAYROLL-013-03` Account activity lists native deposits, token deposits, and withdrawals with their monetary values.
- [x] `AC-US-PAYROLL-013-04` A company member can filter Cash Remuneration activity by date and transaction type.
- [ ] `AC-US-PAYROLL-013-07` Payroll activity includes direct native-token and ERC-20 movements without a Cash Remuneration event, using the
      same movement evidence as Accounting.

##### Business Rules

- [x] `AC-US-PAYROLL-013-05` Inspecting the Payroll account position does not require signing or withdrawal permission.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-013-06` The withdrawn-compensation summary includes only claims withdrawn during the current UTC calendar month.
- [x] `AC-US-PAYROLL-013-08` The withdrawn and pending summaries value each claim at what its wage pays: the regular rate up to the weekly
      limit, then the overtime rate, each in the tokens it names.
- [x] `AC-US-PAYROLL-013-09` Each summary shows its real change: the balance and the pending claims against seven days ago, the withdrawn
      compensation against the same elapsed days of last month. Both sides use today's prices. No change is shown when the earlier value is
      zero or unknown, for example when the signature date of a claim was not recorded.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                        | Current Evidence  | Status          |
| ---------------------- | ------------------------------------- | ----------------- | --------------- |
| `AC-US-PAYROLL-013-01` | `PS-FRONTEND-UNIT`                    | Not assessed      | 🔎 Unverified   |
| `AC-US-PAYROLL-013-02` | `PS-FRONTEND-UNIT`                    | FRONTEND-E2E      | 🔎 Unverified   |
| `AC-US-PAYROLL-013-03` | `PS-FRONTEND-UNIT`                    | FRONTEND-E2E      | 🔎 Unverified   |
| `AC-US-PAYROLL-013-04` | `PS-FRONTEND-UNIT`                    | FRONTEND-E2E      | ⚠️ Insufficient |
| `AC-US-PAYROLL-013-05` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT-E2E | ✅ Met          |
| `AC-US-PAYROLL-013-06` | `PS-FRONTEND-UNIT`                    | Not assessed      | 🔎 Unverified   |
| `AC-US-PAYROLL-013-07` | `PS-BACKEND-UNIT` + `PS-FRONTEND-E2E` | Not assessed      | 🔎 Unverified   |
| `AC-US-PAYROLL-013-08` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-013-09` | `PS-FRONTEND-UNIT`                    | FRONTEND-UNIT     | ✅ Met          |

**Dependencies:** US-PAYROLL-003, Accounts

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                 | This story owns                    | Related stories and roles                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Payroll without established business purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns payroll position and history. | [US-PAYROLL-003](README.md#us-payroll-003-fund-the-payroll-contract) — owns received funding and payment availability; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

## FEAT-PAYROLL-014: Return Payroll Funds to Bank

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-014: Return Payroll Funds to Bank

**As an** authorized treasury actor\
**I want to** return available Cash Remuneration funds to Bank\
**So that** the company can manage unused payroll liquidity in its treasury

This direct Payroll action is distinct from the multi-account `US-ACCOUNTS-BANK-004` cash-out run. A Board member can propose the action,
while only the Cash Remuneration owner executes the contract write directly or after approved governance.

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-014-01` The Cash Remuneration owner can return its native balance to the Bank of the same contract generation.
- [x] `AC-US-PAYROLL-014-02` The Cash Remuneration owner can return balances of its currently supported ERC-20 assets to that Bank.
- [x] `AC-US-PAYROLL-014-03` An eligible Board member can submit the same return as a proposal requiring approval.
- [x] `AC-US-PAYROLL-014-04` A successful return decreases the source balance and increases the destination Bank balance for each moved
      asset.

##### Business Rules

- [x] `AC-US-PAYROLL-014-05` Only the Cash Remuneration owner can execute a direct return. _(contract)_
- [x] `AC-US-PAYROLL-014-06` Before confirmation, the actor is informed that signed claims remain valid but may lack funds after the return.

##### Edge & Error Cases

- [ ] `AC-US-PAYROLL-014-07` An asset outside the contract's current supported-token set is not reported as returned when its balance
      remains in Cash Remuneration.
- [x] `AC-US-PAYROLL-014-08` Cancelling or rejecting the return leaves the Payroll and Bank balances unchanged.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                         | Current Evidence | Status        |
| ---------------------- | -------------------------------------- | ---------------- | ------------- |
| `AC-US-PAYROLL-014-01` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-02` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-03` | `PS-FRONTEND-BROWSER`                  | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-04` | `PS-FRONTEND-E2E` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-05` | `PS-CONTRACT-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-06` | `PS-FRONTEND-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-07` | `PS-CONTRACT-UNIT`                     | Not assessed     | 🔎 Unverified |
| `AC-US-PAYROLL-014-08` | `PS-FRONTEND-BROWSER`                  | Not assessed     | 🔎 Unverified |

**Accounting:** A source-account return is an [`INTERNAL`](../accounting/journal-entry-catalogue.md#internal--other-company-pocket-transfer)
movement, not wage expense.

**Cross-domain relationship:** `US-ACCOUNTS-BANK-004` may orchestrate this return as one step of a larger cash-out run. Bank owns its later
wallet transfer, while this story owns the source-account return.

**Dependencies:** Current or eligible historical Cash Remuneration account, its generation's Bank, and a connected authorized wallet

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                               | This story's responsibility          | Other participating stories                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payroll funds return directly to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)        | Initiates the source-account return. | [US-ACCOUNTS-BANK-003](../accounts/README.md#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history                                                                                                                                                          |
| A cash-out run returns Payroll funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Owns the source-account return.      | [US-ACCOUNTS-BANK-004](../accounts/README.md#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the step and owns sequence recovery; [US-ACCOUNTS-BANK-003](../accounts/README.md#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history |

## FEAT-PAYROLL-015: Require Weekly Goals

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYROLL-015: Require Weekly Goals

**As a** company owner\
**I want to** require members to set their weekly goals before they log work\
**So that** every week of claimed work has its planned goals recorded

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYROLL-015-01` The company owner can turn the weekly goals requirement on or off; only the owner can change it, and it is off
      by default.

##### Business Rules

- [x] `AC-US-PAYROLL-015-02` While the requirement is on, the portal opens a daily-claim submission only once the member has set non-blank
      weekly goals for that week; otherwise it tells the member to set them first.
- [x] `AC-US-PAYROLL-015-03` _(API)_ While the requirement is on, the API rejects a daily claim for a week without non-blank goals, and
      rejects clearing the goals of a week that already holds hours.

##### Edge & Error Cases

- [x] `AC-US-PAYROLL-015-04` While the requirement is on, a claim of a week without non-blank goals cannot be edited, in the portal or
      through the API, even if it was submitted before the requirement was turned on; it can still be deleted.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                         | Current Evidence | Status          |
| ---------------------- | -------------------------------------- | ---------------- | --------------- |
| `AC-US-PAYROLL-015-01` | `PS-BACKEND-UNIT` + `PS-FRONTEND-UNIT` | Not assessed     | 🔎 Unverified   |
| `AC-US-PAYROLL-015-02` | `PS-FRONTEND-UNIT`                     | FRONTEND-UNIT    | ✅ Met          |
| `AC-US-PAYROLL-015-03` | `PS-BACKEND-UNIT`                      | BACKEND-UNIT     | ✅ Met          |
| `AC-US-PAYROLL-015-04` | `PS-BACKEND-UNIT` + `PS-FRONTEND-UNIT` | FRONTEND-UNIT    | ⚠️ Insufficient |

**Dependencies:** US-PAYROLL-004, US-PAYROLL-005, US-PAYROLL-006

## Human Validation

Not yet completed. The feature owner must run every Payroll `@integrated` journey through Playwright UI against the prepared local G5 stack,
then review the owner wage-management journey, member claim preparation, approval and on-chain withdrawal, reconciliation, and Payroll
account position before marking the applicable stories `Done`.

## Known Gaps

- `AC-US-PAYROLL-005-05`: the duration test checks several valid increments and rejects 5 minutes, but does not check other non-increment
  values such as 11 minutes.
- `AC-US-PAYROLL-013-04`: the date-filter test checks an empty out-of-range result but does not establish that an in-range entry remains
  visible.

- The new `AC-US-PAYROLL-013-07` requires direct movement discovery and shared evidence; current tests of `AC-US-PAYROLL-013-03` cover the
  existing event and Bank-transfer feeds. A native external receipt can still be mapped to internal funding with an unresolved Bank account.

The focused backend test marked `AC-US-PAYROLL-001-02` asserts wage creation, but not that a subsequent member-wage read returns the new
version. The backend obligation remains insufficient; the integrated journey is a separate proof boundary.

Wallet-origin ERC-20 funding has no Cash Remuneration deposit event and is absent from the current incoming-transfer feed, which reads
Bank-origin transfers only (`US-PAYROLL-003`). A Bank asset can also be unsupported by the receiving Cash Remuneration contract. Direct
return does not yet explain how signed claims may become unfunded, and unsupported ERC-20 balances can remain after the supported-token
sweep (`US-PAYROLL-014`). [#2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878) plans direct-movement discovery and
reconciliation. Other Payroll stories retain their existing implementation and human-validation status.

## Board request failure feedback

A Board-mediated Payroll return keeps its confirmation open and displays an inline error when the shared Board request fails. Loading covers
preparation and required registration. The
[shared Board failure contract](../contract-management/README.md#board-action-failure-and-recovery) distinguishes a confirmed action whose
backend record could not be saved and prevents automatic chain resubmission. Notification delivery remains best-effort.

## Attachment preview availability

Claim-edit previews keep each stored file key. Attachment galleries resolve stored files on opening and downloading through the
[File Storage URL owner](../../implementation/file-storage/README.md#client-attachment-url-renewal), so a long-open claim does not reuse an
expired URL indefinitely. Local files keep their local previews. Renewal failures offer retryable feedback instead of opening a stale URL;
removing a file, closing the preview or leaving the view prevents a delayed opening from restoring it. These display actions preserve claim
editing rights, submission, signing and deletion rules.

## Fiat display availability

The local-currency wage, claim recap, monthly withdrawn/pending summaries and transaction totals use the
[shared nullable quote policy](../../implementation/client-utilities/README.md#current-token-quote-and-fiat-availability). If any nonzero
token contribution lacks a quote, the complete fiat estimate is unavailable; the known subset is not presented as a total. Zero quantities
need no quote, numeric zero quotes remain zero, and token rates, worked minutes, signed payout quantities and the explicit SHER pricing
policy remain unchanged. A currency change revalues retained data; quote failure/retry belongs to the shared query observers and application
notice, not to wage or claim persistence. No payroll posting or signature rule changes.

## Summary change evidence

The balance of seven days ago is read from the blockchain at a block estimated from the recent block time, so it needs a node that keeps
past states. The pending amount of seven days ago is rebuilt from the date each claim was signed and the date it was withdrawn or disabled.
The signature date is recorded since the `signedAt` column exists; claims still signed at that time took their last update instead, and
claims already withdrawn or disabled have none. When a claim was signed again, re-enabled or sent back to pending during these seven days,
its earlier state is not recorded, so no change is shown. The `approvalResetAt` column keeps the date of that event.

## Implementation Evidence

**Implementation evidence reviewed against:** `9c227ef9f73191ac9f2651b121d22ef6f66dda24`

- [`CashRemunerationTotalBalance.vue`](../../../app/src/components/sections/CashRemunerationView/CashRemunerationTotalBalance.vue)
- [`DeleteClaimConfirmation.vue`](../../../app/src/components/sections/CashRemunerationView/DeleteClaimConfirmation.vue)
- [`MonthSelector.vue`](../../../app/src/components/sections/ClaimHistoryView/MonthSelector.vue)
- [`WeeklyClaimActionEnable.vue`](../../../app/src/components/sections/WeeklyClaimView/WeeklyClaimActionEnable.vue)
- [`useWeeklyClaimDropdown.ts`](../../../app/src/components/sections/WeeklyClaimView/useWeeklyClaimDropdown.ts)
- [`reads.ts`](../../../app/src/composables/cashRemuneration/reads.ts)
- [`writes.ts`](../../../app/src/composables/cashRemuneration/writes.ts)
- [`WeeklyClaimView.vue`](../../../app/src/views/team/%5Bid%5D/Accounts/WeeklyClaimView.vue)

- [Pending claim fiat summary](../../../app/src/components/sections/CashRemunerationView/CashRemunerationPendingClaim.vue),
  [claim-week recap](../../../app/src/components/sections/ClaimHistoryView/WeeklyRecap.vue), and
  [claim recap availability tests](../../../app/src/components/sections/ClaimHistoryView/__tests__/WeeklyRecap.spec.ts)
- [Cash Remuneration overview](../../../app/src/components/sections/CashRemunerationView/CashRemunerationOverview.vue),
  [monthly withdrawn summary](../../../app/src/components/sections/CashRemunerationView/CashRemunerationMonthlyClaim.vue),
  [percentage display](../../../app/src/components/ui/TrendIndicator.vue),
  [past balance reads](../../../app/src/composables/usePastContractBalance.ts),
  [past pending claims](../../../app/src/utils/claims/pendingClaims.ts),
  [incoming Bank transfer feed](../../../app/src/composables/bank/useIncomingBankTokenTransfersViaLogs.ts),
  [claim history](../../../app/src/components/sections/ClaimHistoryView/ClaimHistory.vue),
  [claim-week navigation](../../../app/src/components/sections/ClaimHistoryView/ClaimHistoryWeekNavigator.vue),
  [weekly-claim screen](../../../app/src/components/sections/WeeklyClaimView/WeeklyClaim.vue), and
  [weekly-claim actions](../../../app/src/components/sections/WeeklyClaimView/WeeklyClaimActionDropdown.vue)
- [Wage standard step](../../../app/src/components/sections/DashboardView/SetMemberWageStandardStep.vue),
  [overtime wage step](../../../app/src/components/sections/DashboardView/SetMemberWageOvertimeStep.vue), and
  [rate-dot presentation](../../../app/src/components/ui/RateDotList.vue)
- [Wage configuration](../../../app/src/components/sections/DashboardView/SetMemberWageModal.vue)
- [Member wage overview](../../../app/src/components/sections/DashboardView/MemberSection.vue)
- [Member claim action alerts](../../../app/src/components/sections/ClaimHistoryView/ClaimHistoryActionAlerts.vue)
- [Wage client query and mutations](../../../app/src/queries/wage.queries.ts)
- [Daily claim form](../../../app/src/components/sections/CashRemunerationView/Form/ClaimForm.vue)
- [Attachment gallery renewal tests](../../../app/src/components/sections/CashRemunerationView/Form/__tests__/FilePreviewGallery.lifecycle.spec.ts)
- [Daily claim file upload](../../../app/src/components/sections/CashRemunerationView/Form/UploadFileDB.vue)
- [Claim submission flow](../../../app/src/components/sections/CashRemunerationView/SubmitClaims.vue)
- [Claim editing flow](../../../app/src/components/sections/CashRemunerationView/EditClaims.vue)
- [Claim history daily breakdown](../../../app/src/components/sections/ClaimHistoryView/ClaimHistoryDailyBreakdown.vue)
- [Claim memo in the daily breakdown](../../../app/src/components/sections/ClaimHistoryView/ClaimMemoContent.vue)
- [Claim history claim actions](../../../app/src/components/sections/ClaimHistoryView/ClaimActions.vue)
- [Claim history member selector](../../../app/src/components/sections/ClaimHistoryView/ClaimHistoryMemberHeader.vue)
- [Daily claim form rules](../../../app/src/utils/claims/form.ts)
- [Wage configuration validation](../../../app/src/utils/wages/validation.ts)
- [Claim payout and signed rates](../../../app/src/utils/wages/model.ts) and
  [their tests](../../../app/src/utils/wages/__tests__/model.spec.ts)
- [Weekly goals](../../../app/src/components/sections/CashRemunerationView/SubmitWeeklyGoals.vue),
  [weekly goals requirement switch](../../../app/src/components/sections/WeeklyClaimView/RequireWeeklyGoalsToggle.vue), and
  [its tests](../../../app/src/components/sections/WeeklyClaimView/__tests__/RequireWeeklyGoalsToggle.spec.ts)
- [Claim history](../../../app/src/components/sections/ClaimHistoryView/ClaimHistory.vue)
- [Weekly claim actions](../../../app/src/components/sections/WeeklyClaimView/WeeklyClaimActionDropdown.vue)
- [Signature flow](../../../app/src/components/sections/CashRemunerationView/CRSigne.vue)
- [Withdrawal flow](../../../app/src/components/sections/CashRemunerationView/CRWithdrawClaim.vue)
- [Wage API](../../../backend/src/controllers/wageController.ts)
- [Daily claim API](../../../backend/src/controllers/claimController.ts)
- [Member wage API](../../../backend/src/controllers/teamController.ts)
- [Wage routes](../../../backend/src/routes/wageRoute.ts)
- [Wage request validation](../../../backend/src/validation/schemas/wage.ts)
- [Payroll persistence models](../../../backend/prisma/schema.prisma)
- [Daily claim request validation](../../../backend/src/validation/schemas/claim.ts)
- [Daily claim validation tests](../../../backend/src/validation/__tests__/claim.test.ts)
- [Cash Remuneration ownership boundary](../../../backend/src/utils/cashRemunerationUtil.ts) and
  [week-start calculation](../../../backend/src/utils/dayUtils.ts)
- [Weekly claim API and reconciliation](../../../backend/src/controllers/weeklyClaimController.ts)
- [Weekly-claim route definitions](../../../backend/src/routes/weeklyClaimRoute.ts) and
  [request schemas](../../../backend/src/validation/schemas/weeklyClaim.ts)
- [Weekly-claim client queries and mutations](../../../app/src/queries/weeklyClaim.queries.ts)
- [Cash Remuneration contract](../../../contract/contracts/CashRemunerationEIP712.sol)
- [Bank contract](../../../contract/contracts/Bank.sol)
- [Direct Payroll return](../../../app/src/components/sections/OwnerTreasuryWithdrawAction.vue),
  [Payroll activity](../../../app/src/components/sections/CashRemunerationView/CashRemunerationTransactions.vue), and
  [incoming Bank token-transfer feed](../../../app/src/composables/bank/useIncomingBankTokenTransfersViaLogs.ts)
- [Frontend Payroll tests](../../../app/src/components/sections/CashRemunerationView/__tests__)
- [Wage API tests](../../../backend/src/controllers/__tests__/wageController.test.ts)
- [Claim API tests](../../../backend/src/controllers/__tests__/claimController.test.ts)
- [Weekly claim API tests](../../../backend/src/controllers/__tests__/weeklyClaimController.test.ts)
- [Cash Remuneration contract tests](../../../contract/test/CashRemunerationEIP712.spec.ts)
- [Integrated Payroll compensation and claim E2E journeys](../../../app/test/e2e/payroll/payroll.integrated.spec.ts)
- [Integrated Payroll payment E2E journey](../../../app/test/e2e/payroll/payroll-payment.integrated.spec.ts)
- [Integrated Payroll insufficient-funding E2E journey](../../../app/test/e2e/payroll/payroll-insufficient-funds.integrated.spec.ts)
- [Company Payroll history component tests](../../../app/src/components/sections/WeeklyClaimView/__tests__/WeeklyClaim.spec.ts)

### Test-suite ownership

- [Payroll member tests](../../../app/src/components/sections/DashboardView/__tests__/MemberSection.spec.ts),
  [wage-modal tests](../../../app/src/components/sections/DashboardView/__tests__/SetMemberWageModal.spec.ts),
  [standard-wage tests](../../../app/src/components/sections/DashboardView/__tests__/SetMemberWageStandardStep.spec.ts),
  [overtime-wage tests](../../../app/src/components/sections/DashboardView/__tests__/SetMemberWageOvertimeStep.spec.ts),
  [weekly-claim query tests](../../../app/src/queries/__tests__/weeklyClaim.queries.spec.ts),
  [weekly-goal query tests](../../../app/src/queries/__tests__/weeklyClaimGoals.queries.spec.ts), and
  [payroll view tests](../../../app/src/views/team/%5Bid%5D/__tests__/PayrollView.spec.ts)
- [Cash-remuneration ownership tests](../../../backend/src/utils/__tests__/cashRemunerationUtil.test.ts),
  [week-boundary tests](../../../backend/src/utils/__tests__/dayUtils.test.ts),
  [wage-resolution tests](../../../backend/src/utils/__tests__/wageResolution.test.ts), and
  [wage-format tests](../../../backend/src/utils/__tests__/wageUtil.test.ts)
- [Cash Remuneration withdrawal tests](../../../contract/test/CashRemunerationEIP712.withdrawSher.spec.ts)

## Related Documentation

- [Payroll integrated path catalogue](../../testing/e2e-paths.md#g5--payroll-lifecycle)
- [File Storage implementation](../../implementation/file-storage/README.md)
- [Request Validation implementation](../../implementation/request-validation/README.md)
- [Client Navigation implementation](../../implementation/client-navigation/README.md)
- [Cash Remuneration contract](../../contracts/features/cash-remuneration/README.md)
- [Bank contract](../../contracts/features/bank/README.md)
- [ADR-0001: Use member-week identity for payroll claims](../../adr/0001-member-week-payroll-identity.md)
- [Product Feature Inventory](../README.md)
