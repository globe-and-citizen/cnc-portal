# Accounts — User Stories

**Scope:** The complete Bank, Safe, Expense Account, and treasury cash-out journey exposed by the portal

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Submodules and Features

| Submodule       | Feature ID               | Feature                                                                                                         |
| --------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Bank            | `FEAT-ACCOUNTS-BANK-001` | [Fund the Bank](#feat-accounts-bank-001-fund-the-bank)                                                          |
| Bank            | `FEAT-ACCOUNTS-BANK-002` | [Transfer Bank funds](#feat-accounts-bank-002-transfer-bank-funds)                                              |
| Bank            | `FEAT-ACCOUNTS-BANK-003` | [Review the Bank position and history](#feat-accounts-bank-003-review-the-bank-position-and-history)            |
| Bank            | `FEAT-ACCOUNTS-BANK-004` | [Cash out available treasury funds](#feat-accounts-bank-004-cash-out-available-treasury-funds)                  |
| Expense Account | `FEAT-ACCOUNTS-EXP-001`  | [Grant a signed spending approval](#feat-accounts-exp-001-grant-a-signed-spending-approval)                     |
| Expense Account | `FEAT-ACCOUNTS-EXP-002`  | [Spend from the Expense Account](#feat-accounts-exp-002-spend-from-the-expense-account)                         |
| Expense Account | `FEAT-ACCOUNTS-EXP-003`  | [Deactivate or reactivate an approval](#feat-accounts-exp-003-deactivate-or-reactivate-an-approval)             |
| Expense Account | `FEAT-ACCOUNTS-EXP-004`  | [Review the Expense Account and its history](#feat-accounts-exp-004-review-the-expense-account-and-its-history) |
| Expense Account | `FEAT-ACCOUNTS-EXP-005`  | [Fund the Expense Account](#feat-accounts-exp-005-fund-the-expense-account)                                     |
| Expense Account | `FEAT-ACCOUNTS-EXP-006`  | [Return Expense Account funds to Bank](#feat-accounts-exp-006-return-expense-account-funds-to-bank)             |
| Safe            | `FEAT-ACCOUNTS-SAFE-001` | [Set up and manage the company Safes](#feat-accounts-safe-001-set-up-and-manage-the-company-safes)              |
| Safe            | `FEAT-ACCOUNTS-SAFE-002` | [Inspect Safe details](#feat-accounts-safe-002-inspect-safe-details)                                            |
| Safe            | `FEAT-ACCOUNTS-SAFE-003` | [Manage Safe funds](#feat-accounts-safe-003-manage-safe-funds)                                                  |
| Safe            | `FEAT-ACCOUNTS-SAFE-004` | [Manage Safe signers and threshold](#feat-accounts-safe-004-manage-safe-signers-and-threshold)                  |
| Safe            | `FEAT-ACCOUNTS-SAFE-005` | [Review Safe transactions](#feat-accounts-safe-005-review-safe-transactions)                                    |
| Safe            | `FEAT-ACCOUNTS-SAFE-006` | [Approve and execute a Safe transaction](#feat-accounts-safe-006-approve-and-execute-a-safe-transaction)        |
| Safe            | `FEAT-ACCOUNTS-SAFE-007` | [Review the Safe swap P&L](#feat-accounts-safe-007-review-the-safe-swap-pl)                                     |
| Safe            | `FEAT-ACCOUNTS-SAFE-008` | [Review the Safe swaps](#feat-accounts-safe-008-review-the-safe-swaps)                                          |

## Product Model

- **Bank** is the company's primary on-chain treasury. Members can inspect it, while the contract owner or the Board of Directors controls
  outgoing transfers.
- **Safe** is an optional shared multi-signature wallet. Company ownership and Safe signer permissions are separate concepts.
- **Expense Account** lets the current contract owner grant signed spending approvals. A recipient spends against the approval without
  receiving custody of the whole account.
- A wallet can fund an account directly, while a Bank-origin payment is initiated under the Bank transfer story. The destination account
  owns the credited balance and its availability. The [Accounting UC scenarios](../accounting/journal-entry-catalogue.md#use-case-overview)
  link all participating stories and their roles.
- Bank and Expense Account actions use the current contracts selected for the company. Safe actions use the company's default Safe on the
  active network. A company keeps every Safe it registers: the latest one added or made the default is the default Safe, and a disabled Safe
  stays in the Safe history with its movements, which Accounting books as its own numbered `Cash — Safe` account.
- A Bank transfer with a positive `BANK` fee sends that fee to the FeeCollector deployed for its contract generation. Native transfers
  assess the configured rate, while ERC-20 transfers are fee-bearing only when the token is supported by that FeeCollector. Activity feeds
  retain fees from every supported Bank generation for Accounting.
- A Bank owner can cash out available treasury funds by first consolidating Cash Remuneration and Expense Account balances into the Bank,
  then moving the Bank's held assets to the connected wallet. A historic generation can instead forward its available funds to the company's
  current Bank.
- Token administration, dividends, payroll, and community-credit repayments are owned by their respective features even when funds move
  through an account.

The [direct asset movement product contract](../accounting/direct-movement-policy.md) defines company custody, unsolicited receipts,
historical coverage, classification, and reconciliation across domains. Its target behaviour remains pending implementation; new ACs are
unchecked.

### Proposed token expansion

Treat token onboarding as a shared capability with a per-network eligibility matrix. For each proposed asset, record its address, decimals,
symbol, pricing source, and whether Bank, Expense, Payroll, and Accounting can each handle it. A contract's `getSupportedTokens()` result
controls its current on-chain eligibility; the product catalogue supplies trusted display and amount metadata. New approval or transfer
choices require both. A token becomes available in a journey only after its destination contract, write path, balance and activity views,
and Accounting classification have representative proof. Roll out each network and domain explicitly rather than assuming that adding a
token to one contract enables it everywhere. This is a proposal for product review; no additional token is enabled by this document.

## Lifecycle

```mermaid
flowchart LR
    Member[Company member opens Accounts] --> Bank[Bank]
    Member --> Safe[Safe]
    Member --> Expense[Expense Account]

    Bank --> FundBank[Fund treasury]
    Bank --> TransferBank[Transfer as owner or propose as Board]
    TransferBank --> ExpenseFunding[Fund Expense Account]
    Bank --> ReviewBank[Review balance and history]
    Bank --> CashOut[Cash out available treasury]
    CashOut --> OwnerWallet[Connected owner wallet]

    Safe --> SetupSafe[Deploy or import]
    SetupSafe --> ChangeSafe[Add, switch, disable, or enable a Safe]
    SetupSafe --> OperateSafe[Deposit, propose, approve, execute]
    Safe --> ReviewSafe[Review wallet and transactions]

    Expense --> Grant[Owner signs approval]
    Expense --> ExpenseFunding
    ExpenseFunding --> ReturnExpense[Return funds to Bank]
    Grant --> Spend[Recipient spends within approval]
    Grant --> Manage[Owner deactivates or reactivates]
    Expense --> ReviewExpense[Review balances, approvals, and history]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Company member"]
  actor1["Owner / Board member"]
  actor2["Bank owner"]
  actor3["Expense Account owner"]
  actor4["Approved recipient"]
  actor5["Company member / recipient"]
  actor6["Account funder"]
  actor7["Authorized treasury actor"]
  actor8["Company owner"]
  actor9["Safe owner"]
  subgraph module["Module use cases"]
    subgraph groupBANK["Bank"]
      uc0(["Fund the Bank<br/>US-ACCOUNTS-BANK-001 · 🧪 Validation"])
      uc1(["Transfer Bank funds<br/>US-ACCOUNTS-BANK-002 · 🧪 Validation"])
      uc2(["Review the Bank position and history<br/>US-ACCOUNTS-BANK-003 · 🚧 In Progress"])
      uc3(["Cash out available treasury funds<br/>US-ACCOUNTS-BANK-004 · 🧪 Validation"])
    end
    subgraph groupEXP["Expense Account"]
      uc4(["Grant a signed spending approval<br/>US-ACCOUNTS-EXP-001 · 🧪 Validation"])
      uc5(["Spend from the Expense Account<br/>US-ACCOUNTS-EXP-002 · 🚧 In Progress"])
      uc6(["Deactivate or reactivate an approval<br/>US-ACCOUNTS-EXP-003 · 🧪 Validation"])
      uc7(["Review the Expense Account and its history<br/>US-ACCOUNTS-EXP-004 · 🚧 In Progress"])
      uc8(["Fund the Expense Account<br/>US-ACCOUNTS-EXP-005 · 🚧 In Progress"])
      uc9(["Return Expense Account funds to Bank<br/>US-ACCOUNTS-EXP-006 · 🚧 In Progress"])
    end
    subgraph groupSAFE["Safe"]
      uc10(["Set up and manage the company Safes<br/>US-ACCOUNTS-SAFE-001 · 🧪 Validation"])
      uc11(["Inspect Safe details<br/>US-ACCOUNTS-SAFE-002 · 🚧 In Progress"])
      uc12(["Manage Safe funds<br/>US-ACCOUNTS-SAFE-003 · 🧪 Validation"])
      uc13(["Manage Safe signers and threshold<br/>US-ACCOUNTS-SAFE-004 · 🧪 Validation"])
      uc14(["Review Safe transactions<br/>US-ACCOUNTS-SAFE-005 · 🧪 Validation"])
      uc15(["Approve and execute a Safe transaction<br/>US-ACCOUNTS-SAFE-006 · 🧪 Validation"])
      uc16(["Review the Safe swap P&amp;L<br/>US-ACCOUNTS-SAFE-007 · 🧪 Validation"])
      uc17(["Review the Safe swaps<br/>US-ACCOUNTS-SAFE-008 · 🧪 Validation"])
    end
  end
  actor0 --- uc0
  actor1 --- uc1
  actor0 --- uc2
  actor2 --- uc3
  actor3 --- uc4
  actor4 --- uc5
  actor3 --- uc6
  actor5 --- uc7
  actor6 --- uc8
  actor7 --- uc9
  actor8 --- uc10
  actor0 --- uc11
  actor9 --- uc12
  actor9 --- uc13
  actor0 --- uc14
  actor9 --- uc15
  actor0 --- uc16
  actor0 --- uc17
```

## Status Overview

| User Story                                                                             | Feature                                    | Actor                      | Status         | Intended Scope | Submodule       |
| -------------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------- | -------------- | -------------- | --------------- |
| [US-ACCOUNTS-BANK-001](#us-accounts-bank-001-fund-the-bank)                            | Fund the Bank                              | Company member             | 🧪 Validation  | Not assessed   | Bank            |
| [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds)                      | Transfer Bank funds                        | Owner / Board member       | 🧪 Validation  | Not assessed   | Bank            |
| [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history)     | Review the Bank position and history       | Company member             | 🚧 In Progress | Not assessed   | Bank            |
| [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds)        | Cash out available treasury funds          | Bank owner                 | 🧪 Validation  | Not assessed   | Bank            |
| [US-ACCOUNTS-EXP-001](#us-accounts-exp-001-grant-a-signed-spending-approval)           | Grant a signed spending approval           | Expense Account owner      | 🧪 Validation  | Not assessed   | Expense Account |
| [US-ACCOUNTS-EXP-002](#us-accounts-exp-002-spend-from-the-expense-account)             | Spend from the Expense Account             | Approved recipient         | 🚧 In Progress | Not assessed   | Expense Account |
| [US-ACCOUNTS-EXP-003](#us-accounts-exp-003-deactivate-or-reactivate-an-approval)       | Deactivate or reactivate an approval       | Expense Account owner      | 🧪 Validation  | Not assessed   | Expense Account |
| [US-ACCOUNTS-EXP-004](#us-accounts-exp-004-review-the-expense-account-and-its-history) | Review the Expense Account and its history | Company member / recipient | 🚧 In Progress | Not assessed   | Expense Account |
| [US-ACCOUNTS-EXP-005](#us-accounts-exp-005-fund-the-expense-account)                   | Fund the Expense Account                   | Account funder             | 🚧 In Progress | Not assessed   | Expense Account |
| [US-ACCOUNTS-EXP-006](#us-accounts-exp-006-return-expense-account-funds-to-bank)       | Return Expense Account funds to Bank       | Authorized treasury actor  | 🚧 In Progress | Not assessed   | Expense Account |
| [US-ACCOUNTS-SAFE-001](#us-accounts-safe-001-set-up-and-manage-the-company-safes)      | Set up and manage the company Safes        | Company owner              | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-002](#us-accounts-safe-002-inspect-safe-details)                     | Inspect Safe details                       | Company member             | 🚧 In Progress | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-003](#us-accounts-safe-003-manage-safe-funds)                        | Manage Safe funds                          | Safe owner                 | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-004](#us-accounts-safe-004-manage-safe-signers-and-threshold)        | Manage Safe signers and threshold          | Safe owner                 | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-005](#us-accounts-safe-005-review-safe-transactions)                 | Review Safe transactions                   | Company member             | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-006](#us-accounts-safe-006-approve-and-execute-a-safe-transaction)   | Approve and execute a Safe transaction     | Safe owner                 | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-007](#us-accounts-safe-007-review-the-safe-swap-pl)                  | Review the Safe swap P&L                   | Company member             | 🧪 Validation  | Not assessed   | Safe            |
| [US-ACCOUNTS-SAFE-008](#us-accounts-safe-008-review-the-safe-swaps)                    | Review the Safe swaps                      | Company member             | 🧪 Validation  | Not assessed   | Safe            |

## Test Coverage Overview

Coverage targets compare each criterion's required evidence with direct `AC-US-*` references in tracked tests. They do not represent the
latest pass/fail result, which belongs to CI or the generated local report. Gaps identify criteria whose required evidence is missing or
insufficient; the detailed evidence distribution remains available in the generated report instead of being repeated here.

The main-journey column distinguishes a complete integrated path, a partial integrated path, a planned integrated path, and a deliberately
mocked browser path for the external Safe Transaction Service boundary.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story           | Main Journey  | Coverage Target | Gaps                                                                                                                  |
| -------------------- | ------------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| US-ACCOUNTS-BANK-001 | ✅ Integrated | ⚠️ 11/12        | `AC-US-ACCOUNTS-BANK-001-03`                                                                                          |
| US-ACCOUNTS-BANK-002 | ✅ Integrated | ⚠️ 11/13        | `AC-US-ACCOUNTS-BANK-002-01`, `AC-US-ACCOUNTS-BANK-002-02`                                                            |
| US-ACCOUNTS-BANK-003 | ✅ Integrated | ⚠️ 8/10 met     | `AC-US-ACCOUNTS-BANK-003-08`, `AC-US-ACCOUNTS-BANK-003-09`                                                            |
| US-ACCOUNTS-BANK-004 | 🚧 Partial    | ⚠️ 6/8          | `AC-US-ACCOUNTS-BANK-004-01`, `AC-US-ACCOUNTS-BANK-004-02`                                                            |
| US-ACCOUNTS-EXP-001  | ✅ Integrated | ⚠️ 15/17        | `AC-US-ACCOUNTS-EXP-001-01`, `AC-US-ACCOUNTS-EXP-001-02`                                                              |
| US-ACCOUNTS-EXP-002  | 🚧 Partial    | ⚠️ 12/16        | `AC-US-ACCOUNTS-EXP-002-01`, `AC-US-ACCOUNTS-EXP-002-02`, `AC-US-ACCOUNTS-EXP-002-07`, `AC-US-ACCOUNTS-EXP-002-09`    |
| US-ACCOUNTS-EXP-003  | ✅ Integrated | ✅ 9/9          | —                                                                                                                     |
| US-ACCOUNTS-EXP-004  | ✅ Integrated | ⚠️ 13/14 met    | `AC-US-ACCOUNTS-EXP-004-13`                                                                                           |
| US-ACCOUNTS-EXP-005  | 🚧 Partial    | ⚠️ 3/7          | `AC-US-ACCOUNTS-EXP-005-03`, `AC-US-ACCOUNTS-EXP-005-04`, `AC-US-ACCOUNTS-EXP-005-06`, `AC-US-ACCOUNTS-EXP-005-07`    |
| US-ACCOUNTS-EXP-006  | 🚧 Partial    | ⚠️ 1/8          | `AC-US-ACCOUNTS-EXP-006-01`–`AC-US-ACCOUNTS-EXP-006-05`, `AC-US-ACCOUNTS-EXP-006-07`, `AC-US-ACCOUNTS-EXP-006-08`     |
| US-ACCOUNTS-SAFE-001 | 🚧 Partial    | ⚠️ 18/21        | `AC-US-ACCOUNTS-SAFE-001-02`, `AC-US-ACCOUNTS-SAFE-001-03`, `AC-US-ACCOUNTS-SAFE-001-06`                              |
| US-ACCOUNTS-SAFE-002 | 🧪 Mocked     | ⚠️ 8/11 met     | `AC-US-ACCOUNTS-SAFE-002-01`, `AC-US-ACCOUNTS-SAFE-002-02`, `AC-US-ACCOUNTS-SAFE-002-09`                              |
| US-ACCOUNTS-SAFE-003 | 📋 Planned    | ⚠️ 6/11         | `AC-US-ACCOUNTS-SAFE-003-01`–`AC-US-ACCOUNTS-SAFE-003-03`, `AC-US-ACCOUNTS-SAFE-003-06`, `AC-US-ACCOUNTS-SAFE-003-07` |
| US-ACCOUNTS-SAFE-004 | 📋 Planned    | ⚠️ 4/9          | `AC-US-ACCOUNTS-SAFE-004-01`–`AC-US-ACCOUNTS-SAFE-004-04`, `AC-US-ACCOUNTS-SAFE-004-07`                               |
| US-ACCOUNTS-SAFE-005 | 🧪 Mocked     | ✅ 9/9          | —                                                                                                                     |
| US-ACCOUNTS-SAFE-006 | 🧪 Mocked     | ✅ 10/10        | —                                                                                                                     |
| US-ACCOUNTS-SAFE-007 | 📋 Planned    | ⚠️ 12/13 met    | `AC-US-ACCOUNTS-SAFE-007-01`                                                                                          |
| US-ACCOUNTS-SAFE-008 | 🧪 Mocked     | ✅ 6/6          | —                                                                                                                     |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## Submodule: Bank

### FEAT-ACCOUNTS-BANK-001: Fund the Bank

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-BANK-001: Fund the Bank

**As a** company member\
**I want to** deposit assets into the Bank\
**So that** the company treasury has funds for its operations

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-BANK-001-01` A member can deposit the native token into the Bank.
- [x] `AC-US-ACCOUNTS-BANK-001-02` A member can deposit a supported ERC-20 token into the Bank.
- [x] `AC-US-ACCOUNTS-BANK-001-03` A successful deposit increases the corresponding Bank balance.

###### Business Rules

- [x] `AC-US-ACCOUNTS-BANK-001-04` A deposit amount must be positive and cannot exceed the connected wallet balance.
- [x] `AC-US-ACCOUNTS-BANK-001-05` An ERC-20 deposit can use no more than six decimal places.
- [x] `AC-US-ACCOUNTS-BANK-001-06` The Bank accepts only ERC-20 tokens supported by its current configuration. _(contract)_
- [x] `AC-US-ACCOUNTS-BANK-001-07` An ERC-20 deposit authorizes the Bank only when the existing allowance is insufficient.
- [x] `AC-US-ACCOUNTS-BANK-001-11` A member can include the Bank transfer fee in a deposit, so a later Bank transfer of the entered amount
      delivers it exactly, with nothing missing and nothing left over from that deposit. The option starts unchecked, and the fee is added
      only for assets the Bank charges on transfer.
- [x] `AC-US-ACCOUNTS-BANK-001-12` When the fee is included, the largest amount a member can select keeps the deposit, fee included, within
      the wallet balance.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-BANK-001-08` An archived company cannot initiate a deposit.
- [x] `AC-US-ACCOUNTS-BANK-001-09` Cancelling or rejecting a deposit leaves the Bank balance unchanged.
- [x] `AC-US-ACCOUNTS-BANK-001-10` A failed deposit leaves the Bank balance unchanged.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence                     | Status          |
| ---------------------------- | --------------------- | ------------------------------------ | --------------- |
| `AC-US-ACCOUNTS-BANK-001-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-01` | `PS-CONTRACT`         | Integrated E2E + Frontend + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-02` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-02` | `PS-CONTRACT`         | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-03` | `PS-CHAIN-INTEGRATED` | Integrated E2E                       | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-03` | `PS-CONTRACT`         | Integrated E2E                       | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-001-04` | `PS-BROWSER`          | Mocked browser + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-04` | `PS-CONTRACT`         | Mocked browser + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-05` | `PS-BROWSER`          | Mocked browser + Frontend            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-06` | `PS-CONTRACT`         | Contract                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-07` | `PS-FRONTEND`         | Frontend                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-08` | `PS-BROWSER`          | Mocked browser                       | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-09` | `PS-BROWSER`          | Mocked browser                       | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-10` | `PS-BROWSER`          | Mocked browser                       | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-11` | `PS-FRONTEND`         | Frontend                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-001-12` | `PS-FRONTEND`         | Frontend                             | ✅ Met          |

**Accounting:** An external receipt is booked by [`UC-BANK-02`](../accounting/journal-entry-catalogue.md#uc-bank-02--external-cash-receipt).
A receipt from another known company pocket is an internal transfer instead.

**Dependencies:** Current Bank contract and a connected wallet

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                          | This story's responsibility                   | Other participating stories                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A direct Bank transfer funds another known Bank generation. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Receives the funding in the destination Bank. | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — initiates the transfer                                    |
| Safe funds Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                            | Receives the Bank funding.                    | [US-ACCOUNTS-SAFE-003](#us-accounts-safe-003-manage-safe-funds) — initiates the Safe transfer                                 |
| An approved Expense payout reaches Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                    | Receives the Bank funding.                    | [US-ACCOUNTS-EXP-002](#us-accounts-exp-002-spend-from-the-expense-account) — executes the approved payout to a company pocket |

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                         | This story owns        | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Bank without established purpose or facture evidence. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns received funding. | [US-ACCOUNTS-BANK-003](README.md#us-accounts-bank-003-review-the-bank-position-and-history) — owns Bank history; [US-PAYGATE-004](../payment-gate/README.md#us-paygate-004-review-payment-history) — keeps unmatched receipts outside invoice history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

### FEAT-ACCOUNTS-BANK-002: Transfer Bank Funds

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-BANK-002: Transfer Bank Funds

**As a** Bank owner or Board member\
**I want to** transfer assets from the Bank\
**So that** the company can use its treasury for authorized payments

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-BANK-002-01` The Bank owner can transfer a held native or supported ERC-20 balance to a valid recipient.
- [x] `AC-US-ACCOUNTS-BANK-002-02` A Board member can submit the same transfer as a Board action for approval.
- [x] `AC-US-ACCOUNTS-BANK-002-03` A successful transfer decreases the Bank balance and delivers the requested net amount to the recipient.

###### Business Rules

- [x] `AC-US-ACCOUNTS-BANK-002-04` Only the Bank owner can execute a direct transfer. _(contract)_
- [x] `AC-US-ACCOUNTS-BANK-002-05` A Board-submitted transfer identifies its approval requirement before submission.
- [x] `AC-US-ACCOUNTS-BANK-002-06` A transfer amount must be positive and cannot exceed the available balance after protocol fees.
- [x] `AC-US-ACCOUNTS-BANK-002-07` A transfer recipient cannot be the zero address. _(contract)_
- [x] `AC-US-ACCOUNTS-BANK-002-08` SHER transfers are not available through the Bank transfer journey.
- [x] `AC-US-ACCOUNTS-BANK-002-09` A native Bank transfer with a positive `BANK` rate pays its calculated fee to its generation's
      FeeCollector and delivers the net amount to the recipient. _(contract)_
- [x] `AC-US-ACCOUNTS-BANK-002-10` An ERC-20 Bank transfer with a positive `BANK` rate pays its calculated fee to its generation's
      FeeCollector only when that token is FeeCollector-supported; otherwise it delivers the full amount to the recipient. _(contract)_

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-BANK-002-11` An archived company cannot initiate a transfer or Board action.
- [x] `AC-US-ACCOUNTS-BANK-002-12` A paused Bank rejects outgoing transfers. _(contract)_
- [x] `AC-US-ACCOUNTS-BANK-002-13` Cancelling, rejecting, or failing a transfer leaves the Bank balance unchanged.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence                     | Status          |
| ---------------------------- | --------------------- | ------------------------------------ | --------------- |
| `AC-US-ACCOUNTS-BANK-002-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-01` | `PS-CONTRACT`         | Integrated E2E + Frontend            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-002-02` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-002-02` | `PS-CONTRACT`         | Mocked browser + Frontend            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-002-03` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-03` | `PS-CONTRACT`         | Integrated E2E + Frontend + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-04` | `PS-CONTRACT`         | Contract                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-05` | `PS-BROWSER`          | Mocked browser + Frontend            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-06` | `PS-FRONTEND`         | Frontend + Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-06` | `PS-CONTRACT`         | Frontend + Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-07` | `PS-CONTRACT`         | Contract                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-08` | `PS-FRONTEND`         | Frontend                             | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-09` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-09` | `PS-CONTRACT`         | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-10` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-10` | `PS-CONTRACT`         | Integrated E2E + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-11` | `PS-BROWSER`          | Mocked browser + Frontend            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-12` | `PS-CONTRACT`         | Mocked browser + Contract            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-002-13` | `PS-BROWSER`          | Mocked browser                       | ✅ Met          |

**Accounting:** The destination determines the rule: company-pocket funding uses
[`UC-BANK-03`](../accounting/journal-entry-catalogue.md#uc-bank-03--bank-funds-a-company-pocket), an external payment uses
[`CASH-OUT`](../accounting/journal-entry-catalogue.md#cash-out--external-bank-or-safe-payment), and any matched protocol fee is attached
through [`FEE`](../accounting/journal-entry-catalogue.md#fee--transaction-fee-component).

**Dependencies:** US-ACCOUNTS-BANK-001 and the Board action capability for non-owner proposals

**Cross-domain relationship:** A transfer into Expense or Payroll is a handoff to `US-ACCOUNTS-EXP-005` or `US-PAYROLL-003`. This story owns
the source authorization, transfer amount, and fee; each destination story owns the credited and usable funds.

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                                                                   | This story's responsibility                                          | Other participating stories                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bank funds Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                                                                  | Initiates the transfer and owns Bank authorization, amount, and fee. | [US-PAYROLL-003](../payroll/README.md#us-payroll-003-fund-the-payroll-contract) — owns the credited Payroll balance and payment availability                                                                                                         |
| Bank funds the Expense Account. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                                                      | Initiates the transfer and owns Bank authorization, amount, and fee. | [US-ACCOUNTS-EXP-005](#us-accounts-exp-005-fund-the-expense-account) — owns the credited Expense balance and spending availability                                                                                                                   |
| Bank funds Safe. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                                                                     | Initiates the transfer and owns the Bank fee.                        | [US-ACCOUNTS-SAFE-003](#us-accounts-safe-003-manage-safe-funds) — receives the Safe funding                                                                                                                                                          |
| A direct Bank transfer funds another known Bank generation. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                          | Initiates the transfer.                                              | [US-ACCOUNTS-BANK-001](#us-accounts-bank-001-fund-the-bank) — receives the funding in the destination Bank                                                                                                                                           |
| A historical-generation cash-out run forwards Bank funds to the current Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                        | Owns the Bank transfer and fee.                                      | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the forwarding step; [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history |
| A cash-out run makes its final external Bank payment without an established purpose. [UC-TREASURY-003](../accounting/journal-entry-catalogue.md#uc-treasury-003--external-payment-pending-classification)          | Owns the Bank transfer, authorization, amount, and fee.              | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the final payment                                                                                                                                     |
| A cash-out run makes its final external Bank payment with valid operating-expense evidence or classification. [UC-EXPENSE-001](../accounting/journal-entry-catalogue.md#uc-expense-001--operating-expense-payment) | Owns the Bank transfer, authorization, amount, and fee.              | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the final payment                                                                                                                                     |

### FEAT-ACCOUNTS-BANK-003: Review the Bank Position and History

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-BANK-003: Review the Bank Position and History

**As a** company member\
**I want to** inspect the Bank's holdings and activity\
**So that** I can understand the company's treasury position

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-BANK-003-01` A company member can inspect the Bank address, native balance, token holdings, and local-currency value.
- [x] `AC-US-ACCOUNTS-BANK-003-02` Bank history exposes each transaction's date, type, counterparty, value, and transaction hash when
      available.
- [x] `AC-US-ACCOUNTS-BANK-003-03` A company member can filter Bank history by date and transaction type.
- [ ] `AC-US-ACCOUNTS-BANK-003-09` Bank history includes evidenced direct native movements without a Bank event and exposes their shared
      Accounting movement reference.

###### Business Rules

- [x] `AC-US-ACCOUNTS-BANK-003-04` Every company member can inspect Bank balances and history regardless of transfer permission.
- [x] `AC-US-ACCOUNTS-BANK-003-05` Grouped events from one transaction remain attributable to the same transaction hash.
- [x] `AC-US-ACCOUNTS-BANK-003-06` Bank history surfaces money that arrives at or leaves the Bank by a direct token transfer, even when the
      Bank emitted no event of its own — for example, the funds swept in when a Community Credit round is funded, or a stablecoin sent
      straight to a first-generation Bank. A movement a Bank event already records is not shown a second time.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-BANK-003-07` A history filter with no matching events returns an empty result.
- [x] `AC-US-ACCOUNTS-BANK-003-08` A failed history read is distinguishable from a successfully loaded empty history.
- [x] `AC-US-ACCOUNTS-BANK-003-10` An unavailable current token quote is distinguishable from a real zero: token quantities remain visible,
      affected fiat values and totals stay unavailable, and a failed quote read offers retry.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy             | Current Evidence          | Status          |
| ---------------------------- | -------------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-BANK-003-01` | `PS-CHAIN-INTEGRATED`      | Integrated E2E + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-02` | `PS-CHAIN-INTEGRATED`      | Integrated E2E + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-03` | `PS-BROWSER`               | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-04` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-05` | `PS-FRONTEND`              | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-06` | `PS-FRONTEND`              | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-07` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-08` | `PS-BROWSER`               | Frontend                  | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-003-10` | `PS-FRONTEND`              | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-003-09` | `PS-BACKEND`               | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-BANK-003-09` | `PS-FULL-STACK-INTEGRATED` | None linked               | ❌ Missing      |

**Dependencies:** Current Bank contract and an available chain event provider

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                                            | This story's responsibility                  | Other participating stories                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expense funds return directly to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                     | Owns the receiving Bank balance and history. | [US-ACCOUNTS-EXP-006](#us-accounts-exp-006-return-expense-account-funds-to-bank) — initiates the source-account return                                                                                                                                  |
| Payroll funds return directly to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                     | Owns the receiving Bank balance and history. | [US-PAYROLL-014](../payroll/README.md#us-payroll-014-return-payroll-funds-to-bank) — initiates the source-account return                                                                                                                                |
| A cash-out run returns Expense funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)              | Owns the receiving Bank balance and history. | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the step and owns sequence recovery; [US-ACCOUNTS-EXP-006](#us-accounts-exp-006-return-expense-account-funds-to-bank) — owns the source-account return   |
| A cash-out run returns Payroll funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)              | Owns the receiving Bank balance and history. | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the step and owns sequence recovery; [US-PAYROLL-014](../payroll/README.md#us-payroll-014-return-payroll-funds-to-bank) — owns the source-account return |
| A historical-generation cash-out run forwards Bank funds to the current Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Owns the receiving Bank balance and history. | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the forwarding step; [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — owns the Bank transfer and fee                                  |

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                         | This story owns    | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| External wallet funds Bank without established purpose or facture evidence. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns bank history. | [US-ACCOUNTS-BANK-001](README.md#us-accounts-bank-001-fund-the-bank) — owns received funding; [US-PAYGATE-004](../payment-gate/README.md#us-paygate-004-review-payment-history) — keeps unmatched receipts outside invoice history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

### FEAT-ACCOUNTS-BANK-004: Cash Out Available Treasury Funds

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-BANK-004: Cash Out Available Treasury Funds

**As a** Bank owner\
**I want to** cash out the company's available treasury funds\
**So that** I can move them to my connected wallet or the company's current Bank

##### How It Works

1. The owner reviews the funded accounts and the destination before confirming the run. Funded-account eligibility comes from raw on-chain
   balances, so a temporarily unavailable fiat valuation does not block withdrawal.
2. When available, Cash Remuneration and Expense Account funds move into their generation's Bank first.
3. The Bank then forwards its native and supported token balances to the destination. A historic generation forwards its available funds to
   the company's current Bank.

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-BANK-004-01` The Bank owner can consolidate available Cash Remuneration and Expense Account funds into the current
      Bank, then transfer each held native or supported ERC-20 asset to the connected wallet.
- [x] `AC-US-ACCOUNTS-BANK-004-02` The owner of a historic contract generation can forward its available Bank funds to the company's current
      Bank, including eligible source-account sweeps.

###### Business Rules

- [x] `AC-US-ACCOUNTS-BANK-004-03` Only the relevant Bank owner can start a cash-out run, and an archived current company cannot start one.
- [x] `AC-US-ACCOUNTS-BANK-004-04` Each Bank transfer reads balances after the source-account steps, so zero-balance assets do not create
      transactions.
- [x] `AC-US-ACCOUNTS-BANK-004-05` Historic generations without source-account withdrawal support can transfer only their Bank balance and
      identify the funds that remain in their source accounts.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-BANK-004-06` A failed step stops the sequence, leaves later steps pending, and lets the owner retry from the failed
      step.
- [x] `AC-US-ACCOUNTS-BANK-004-07` Rejecting a wallet request leaves the remaining steps unrun and identifies the rejected step to the
      owner.
- [x] `AC-US-ACCOUNTS-BANK-004-08` A cash-out run does not start when no eligible funded account is available.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence          | Status          |
| ---------------------------- | --------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-BANK-004-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-01` | `PS-CONTRACT`         | Integrated E2E + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-004-02` | `PS-CHAIN-INTEGRATED` | Frontend                  | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-004-02` | `PS-CONTRACT`         | Frontend                  | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-BANK-004-03` | `PS-BROWSER`          | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-04` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-05` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-06` | `PS-BROWSER`          | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-06` | `PS-FRONTEND`         | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-07` | `PS-BROWSER`          | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-07` | `PS-FRONTEND`         | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-08` | `PS-BROWSER`          | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-BANK-004-08` | `PS-FRONTEND`         | Mocked browser + Frontend | ✅ Met          |

**Accounting:** Source-account sweeps are [`INTERNAL`](../accounting/journal-entry-catalogue.md#internal--other-company-pocket-transfer).
The final wallet payment is [`CASH-OUT`](../accounting/journal-entry-catalogue.md#cash-out--external-bank-or-safe-payment) with any matched
[`FEE`](../accounting/journal-entry-catalogue.md#fee--transaction-fee-component).

**Dependencies:** US-ACCOUNTS-BANK-001, US-ACCOUNTS-BANK-002, and the current Cash Remuneration and Expense Account contracts

**Cross-domain relationship:** This journey orchestrates the direct source-account returns in `US-ACCOUNTS-EXP-006` and `US-PAYROLL-014`
before the Bank's final wallet transfer. Its retry and partial-failure criteria apply to the sequence as a whole.

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                                                                   | This story's responsibility                       | Other participating stories                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A cash-out run returns Expense funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                     | Orchestrates the step and owns sequence recovery. | [US-ACCOUNTS-EXP-006](#us-accounts-exp-006-return-expense-account-funds-to-bank) — owns the source-account return; [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history   |
| A cash-out run returns Payroll funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                     | Orchestrates the step and owns sequence recovery. | [US-PAYROLL-014](../payroll/README.md#us-payroll-014-return-payroll-funds-to-bank) — owns the source-account return; [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history |
| A historical-generation cash-out run forwards Bank funds to the current Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                        | Orchestrates the forwarding step.                 | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — owns the Bank transfer and fee; [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history                  |
| A cash-out run makes its final external Bank payment without an established purpose. [UC-TREASURY-003](../accounting/journal-entry-catalogue.md#uc-treasury-003--external-payment-pending-classification)          | Orchestrates the final payment.                   | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — owns the Bank transfer, authorization, amount, and fee                                                                                                                            |
| A cash-out run makes its final external Bank payment with valid operating-expense evidence or classification. [UC-EXPENSE-001](../accounting/journal-entry-catalogue.md#uc-expense-001--operating-expense-payment) | Orchestrates the final payment.                   | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — owns the Bank transfer, authorization, amount, and fee                                                                                                                            |

## Submodule: Expense Account

### FEAT-ACCOUNTS-EXP-001: Grant a Signed Spending Approval

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-001: Grant a Signed Spending Approval

**As an** Expense Account owner\
**I want to** grant a member a signed spending approval\
**So that** they can pay authorized expenses without controlling the whole account

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-001-01` The current Expense Account owner can grant a spending approval to a recipient.
- [x] `AC-US-ACCOUNTS-EXP-001-02` A valid approval records its recipient, token, amount, schedule, expiry, and signature domain.
- [x] `AC-US-ACCOUNTS-EXP-001-03` A successfully granted approval becomes available to its recipient and the company.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-001-04` Only the current Expense Account owner can create a valid approval.
- [x] `AC-US-ACCOUNTS-EXP-001-05` An approval is bound to the current Expense Account contract and active network.
- [x] `AC-US-ACCOUNTS-EXP-001-06` The persisted approval signer must recover to the connected owner. _(API)_
- [x] `AC-US-ACCOUNTS-EXP-001-07` The signed Expense Account must match the company's current Expense Account. _(API)_
- [x] `AC-US-ACCOUNTS-EXP-001-14` A new approval offers the native asset and only product-recognized ERC-20 assets enabled by the current
      Expense Account contract.
- [x] `AC-US-ACCOUNTS-EXP-001-16` The owner can add an optional memo explaining an approval; company members see it with the approval, and
      it never appears in Accounting.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-EXP-001-08` An archived company cannot grant a spending approval.
- [x] `AC-US-ACCOUNTS-EXP-001-09` An invalid or mismatched signature is rejected without creating an approval.
- [x] `AC-US-ACCOUNTS-EXP-001-10` Cancelling or rejecting the signature leaves the recipient's approvals unchanged.
- [x] `AC-US-ACCOUNTS-EXP-001-11` An approval start date cannot be earlier than the current date.
- [x] `AC-US-ACCOUNTS-EXP-001-12` An approval end date must be later than its start date.
- [x] `AC-US-ACCOUNTS-EXP-001-13` A custom-frequency approval requires a positive period length.
- [x] `AC-US-ACCOUNTS-EXP-001-15` An unavailable token-support read prevents an ERC-20 approval instead of relying on a fixed token list.
- [x] `AC-US-ACCOUNTS-EXP-001-17` An approval memo longer than 500 characters is rejected without creating the approval.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy      | Current Evidence         | Status          |
| --------------------------- | ------------------- | ------------------------ | --------------- |
| `AC-US-ACCOUNTS-EXP-001-01` | `PS-API-INTEGRATED` | Integrated E2E           | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-01` | `PS-BACKEND`        | Integrated E2E           | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-001-02` | `PS-API-INTEGRATED` | Integrated E2E           | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-02` | `PS-BACKEND`        | Integrated E2E           | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-001-03` | `PS-API-INTEGRATED` | Integrated E2E + Backend | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-03` | `PS-BACKEND`        | Integrated E2E + Backend | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-04` | `PS-BACKEND`        | Backend                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-05` | `PS-CONTRACT`       | Contract                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-06` | `PS-BACKEND`        | Backend                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-07` | `PS-BACKEND`        | Backend                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-08` | `PS-BROWSER`        | Mocked browser           | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-09` | `PS-BACKEND`        | Backend                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-10` | `PS-BROWSER`        | Mocked browser           | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-11` | `PS-FRONTEND`       | Frontend                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-12` | `PS-FRONTEND`       | Frontend                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-13` | `PS-FRONTEND`       | Frontend                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-14` | `PS-FRONTEND`       | Frontend                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-15` | `PS-FRONTEND`       | Frontend                 | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-16` | `PS-BACKEND`        | Frontend + Backend       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-16` | `PS-FRONTEND`       | Frontend + Backend       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-001-17` | `PS-BACKEND`        | Backend                  | ✅ Met          |

**Accounting:** Creating an approval moves no money and creates no journal entry. A later spend owns the accounting operation.

**Dependencies:** Current Expense Account contract and connected contract owner

### FEAT-ACCOUNTS-EXP-002: Spend From the Expense Account

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-002: Spend From the Expense Account

**As an** approved recipient\
**I want to** spend within my approval\
**So that** I can pay an authorized expense from the company's funds

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-002-01` An approved recipient can transfer the authorized token to a valid destination.
- [x] `AC-US-ACCOUNTS-EXP-002-02` A successful spend decreases both the available approval amount and the Expense Account balance.
- [x] `AC-US-ACCOUNTS-EXP-002-03` A recurring approval remains available while it has remaining allowance in its active period.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-002-04` A spend cannot exceed the lower of the approval remainder and the Expense Account balance.
- [x] `AC-US-ACCOUNTS-EXP-002-05` A spend must use the approval's recipient, token, contract, network, and recovered owner signature.
- [x] `AC-US-ACCOUNTS-EXP-002-06` A one-time approval cannot be spent more than once. _(contract)_
- [ ] `AC-US-ACCOUNTS-EXP-002-07` Every ERC-20 spend, including a one-time approval, requires a supported token. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-002-13` A daily approval resets after each 24-hour interval measured from its signed start timestamp. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-002-14` A weekly approval resets each Monday at 00:00 UTC, including after a partial first week. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-002-15` A monthly approval resets on the first day of each calendar month at 00:00 UTC, including after a partial
      first month. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-002-16` A custom approval resets after each positive signed interval measured from its start timestamp.
      _(contract)_

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-EXP-002-08` An archived company cannot initiate a spend.
- [ ] `AC-US-ACCOUNTS-EXP-002-09` A paused Expense Account rejects spending. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-002-10` An expired or exhausted approval rejects spending.
- [x] `AC-US-ACCOUNTS-EXP-002-11` A mismatched or unverifiable approval rejects spending without changing balances.
- [x] `AC-US-ACCOUNTS-EXP-002-12` A failed balance read prevents spending until the available amount can be verified.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy        | Current Evidence          | Status          |
| --------------------------- | --------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-EXP-002-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E            | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-01` | `PS-CONTRACT`         | Integrated E2E            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-002-02` | `PS-CHAIN-INTEGRATED` | Integrated E2E            | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-02` | `PS-CONTRACT`         | Integrated E2E            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-002-03` | `PS-CONTRACT`         | Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-04` | `PS-FRONTEND`         | Frontend + Contract       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-04` | `PS-CONTRACT`         | Frontend + Contract       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-05` | `PS-FRONTEND`         | Frontend + Contract       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-05` | `PS-CONTRACT`         | Frontend + Contract       | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-06` | `PS-CONTRACT`         | Mocked browser + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-07` | `PS-CONTRACT`         | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-002-08` | `PS-BROWSER`          | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-09` | `PS-CONTRACT`         | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-002-10` | `PS-CONTRACT`         | Mocked browser + Contract | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-11` | `PS-CONTRACT`         | Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-12` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-13` | `PS-CONTRACT`         | Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-14` | `PS-CONTRACT`         | Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-15` | `PS-CONTRACT`         | Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-002-16` | `PS-CONTRACT`         | Contract                  | ✅ Met          |

**Accounting:** An external payout is booked by [`UC-EXP-01`](../accounting/journal-entry-catalogue.md#uc-exp-01--approved-expense-payout);
a transfer to another known company pocket is
[`INTERNAL`](../accounting/journal-entry-catalogue.md#internal--other-company-pocket-transfer).

**Dependencies:** US-ACCOUNTS-EXP-001 and US-ACCOUNTS-EXP-005

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                                   | This story's responsibility                              | Other participating stories                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An approved Expense payout reaches Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                             | Executes the approved payout to a company pocket.        | [US-ACCOUNTS-BANK-001](#us-accounts-bank-001-fund-the-bank) — receives the Bank funding                                                                  |
| An approved Expense payout reaches Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                          | Executes the approved payout to a company pocket.        | [US-PAYROLL-003](../payroll/README.md#us-payroll-003-fund-the-payroll-contract) — owns the credited Payroll balance and payment availability             |
| An approved Expense payout reaches Safe. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                             | Executes the approved payout to a company pocket.        | [US-ACCOUNTS-SAFE-003](#us-accounts-safe-003-manage-safe-funds) — receives the Safe funding                                                              |
| An approved Expense payout reaches another known Expense deployment. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Executes the approved payout from the source deployment. | [US-ACCOUNTS-EXP-005](#us-accounts-exp-005-fund-the-expense-account) — owns the credited balance and spending availability in the destination deployment |

### FEAT-ACCOUNTS-EXP-003: Deactivate or Reactivate an Approval

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-003: Deactivate or Reactivate an Approval

**As an** Expense Account owner\
**I want to** deactivate or reactivate a spending approval\
**So that** I can control whether the recipient may continue spending

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-003-01` The owner of the Expense Account that signed an approval can deactivate it, including after a new
      generation is deployed.
- [x] `AC-US-ACCOUNTS-EXP-003-02` The owner of that signing Expense Account can reactivate a disabled approval.
- [x] `AC-US-ACCOUNTS-EXP-003-03` A successful state change is reflected in the company and recipient approval records.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-003-04` Only the owner of the approval's signing Expense Account can change its active state.
- [x] `AC-US-ACCOUNTS-EXP-003-05` A deactivated approval cannot authorize a spend when its deployed Expense Account implementation enforces
      inactive state (2.0.2 or later). _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-003-06` Reactivation preserves the approval's original signed limits and expiry.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-EXP-003-07` An archived company cannot deactivate or reactivate an approval.
- [x] `AC-US-ACCOUNTS-EXP-003-08` A failed state change preserves the approval's prior reported state.
- [x] `AC-US-ACCOUNTS-EXP-003-09` Expired and exhausted approvals remain unavailable after state synchronization.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy        | Current Evidence                     | Status |
| --------------------------- | --------------------- | ------------------------------------ | ------ |
| `AC-US-ACCOUNTS-EXP-003-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend + Contract | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-01` | `PS-CONTRACT`         | Integrated E2E + Frontend + Contract | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-02` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Frontend + Contract | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-02` | `PS-CONTRACT`         | Integrated E2E + Frontend + Contract | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-03` | `PS-API-INTEGRATED`   | Integrated E2E + Frontend + Backend  | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-03` | `PS-BACKEND`          | Integrated E2E + Frontend + Backend  | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-04` | `PS-BACKEND`          | Backend + Contract                   | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-04` | `PS-CONTRACT`         | Backend + Contract                   | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-05` | `PS-CONTRACT`         | Integrated E2E + Contract            | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-06` | `PS-CONTRACT`         | Contract                             | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-07` | `PS-BROWSER`          | Mocked browser                       | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-08` | `PS-BROWSER`          | Mocked browser                       | ✅ Met |
| `AC-US-ACCOUNTS-EXP-003-09` | `PS-FRONTEND`         | Frontend                             | ✅ Met |

Owner activation and deactivation are transactions on the approval's signing Expense Account. The API creates signed approvals and reads
back their state; it does not accept a direct status update. The retired `PATCH /expense/:id` endpoint returns HTTP 404 for authenticated
callers, including the owner. Availability is derived from the registered signing contract's usage and active state together with chain
time, so a stale stored terminal status does not override current readback.

**Accounting:** Changing an approval's active state moves no money and creates no journal entry.

**Dependencies:** US-ACCOUNTS-EXP-001

### FEAT-ACCOUNTS-EXP-004: Review the Expense Account and Its History

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-004: Review the Expense Account and Its History

**As a** company member or approved recipient\
**I want to** inspect Expense Account funds, approvals, and activity\
**So that** I understand what can be spent and what has already happened

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-004-01` A company member can inspect the Expense Account address, balances, monthly spend, and approved total.
- [x] `AC-US-ACCOUNTS-EXP-004-02` A recipient can inspect approvals granted to their connected wallet.
- [x] `AC-US-ACCOUNTS-EXP-004-03` A company member can inspect company approvals and their current enabled, disabled, expired, or exhausted
      state.
- [x] `AC-US-ACCOUNTS-EXP-004-04` Expense history exposes transaction dates, types, counterparties, values, and transaction hashes when
      available.
- [x] `AC-US-ACCOUNTS-EXP-004-05` A company member can filter Expense history by date and transaction type.
- [ ] `AC-US-ACCOUNTS-EXP-004-13` Expense history includes direct native-token and ERC-20 movements without an Expense business event, using
      the same movement evidence as Accounting.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-004-06` Approval availability reflects on-chain usage, current time, and active-state synchronization.
- [x] `AC-US-ACCOUNTS-EXP-004-14` An approval signed on a registered earlier Expense Account on the supported network remains visible with a
      previous-version label, source-contract usage and effective availability. The recipient can spend from that source while its
      signature, limits, token support and balance permit. The owner can record deactivation when the source contract enforces it; earlier
      versions that ignore inactive state remain reported as spendable with a warning and an option to move their funds. The owner is
      directed to the older-generation funds workflow and told that moving funds does not revoke approvals. The spending warning appears
      only while at least one earlier approval is effectively enabled; the older-contracts link remains visible when earlier approvals are
      disabled, expired or exhausted. An approval with missing, wrong-network or unregistered signing provenance remains visible but
      unavailable until its origin can be verified.
- [x] `AC-US-ACCOUNTS-EXP-004-07` One recipient sees only approvals issued to their connected wallet in their personal approval scope.
- [x] `AC-US-ACCOUNTS-EXP-004-08` Every company member can inspect the shared Expense Account history.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-EXP-004-09` A scope with no approvals or transactions returns an empty result.
- [x] `AC-US-ACCOUNTS-EXP-004-10` A failed approval read is distinguishable from a successfully loaded empty approval scope.
- [x] `AC-US-ACCOUNTS-EXP-004-11` A failed transaction read is distinguishable from a successfully loaded empty history.
- [x] `AC-US-ACCOUNTS-EXP-004-12` When a previous-month baseline exists, the Expense Account summary reports the direction and percentage
      change in monthly spending without inventing a comparison when no baseline exists.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy             | Current Evidence                    | Status     |
| --------------------------- | -------------------------- | ----------------------------------- | ---------- |
| `AC-US-ACCOUNTS-EXP-004-01` | `PS-CHAIN-INTEGRATED`      | Integrated E2E + Frontend           | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-02` | `PS-CHAIN-INTEGRATED`      | Integrated E2E                      | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-03` | `PS-BROWSER`               | Mocked browser + Frontend           | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-03` | `PS-FRONTEND`              | Mocked browser + Frontend           | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-04` | `PS-CHAIN-INTEGRATED`      | Integrated E2E + Frontend           | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-05` | `PS-BROWSER`               | Mocked browser                      | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-06` | `PS-BROWSER`               | Mocked browser + Backend            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-06` | `PS-BACKEND`               | Mocked browser + Backend            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-07` | `PS-FRONTEND`              | Frontend                            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-08` | `PS-BROWSER`               | Mocked browser                      | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-09` | `PS-FRONTEND`              | Frontend                            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-10` | `PS-FRONTEND`              | Frontend                            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-11` | `PS-FRONTEND`              | Frontend                            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-12` | `PS-FRONTEND`              | Frontend                            | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-13` | `PS-BACKEND`               | None linked                         | ❌ Missing |
| `AC-US-ACCOUNTS-EXP-004-13` | `PS-FULL-STACK-INTEGRATED` | None linked                         | ❌ Missing |
| `AC-US-ACCOUNTS-EXP-004-14` | `PS-BACKEND`               | Integrated E2E + Frontend + Backend | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-14` | `PS-FRONTEND`              | Integrated E2E + Frontend + Backend | ✅ Met     |
| `AC-US-ACCOUNTS-EXP-004-14` | `PS-FULL-STACK-INTEGRATED` | Integrated E2E + Frontend + Backend | ✅ Met     |

**Dependencies:** Current and registered earlier Expense Account contracts on the supported network, and available API and chain providers

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                 | This story owns                    | Related stories and roles                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Expense without established business purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns expense position and history. | [US-ACCOUNTS-EXP-005](README.md#us-accounts-exp-005-fund-the-expense-account) — owns received funding and spending availability; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

### FEAT-ACCOUNTS-EXP-005: Fund the Expense Account

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-005: Fund the Expense Account

**As an** account funder\
**I want to** add assets to the company's Expense Account\
**So that** approved recipients have funds available for expenses

The funder may use a connected wallet directly or an authorized Bank transfer. The initiating Bank permissions, fees, and transfer failure
rules remain in `US-ACCOUNTS-BANK-002`; this story owns the receiving account's result.

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-005-01` Native currency sent from a wallet to the Expense Account increases its native balance. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-005-02` A supported ERC-20 deposited through the Expense Account increases that token's balance. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-005-03` A successful Bank transfer to the Expense Account increases the corresponding destination balance by the
      net amount received.
- [x] `AC-US-ACCOUNTS-EXP-005-04` A funded balance is available to an otherwise valid spending approval.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-005-05` The Expense Account deposit action rejects a zero amount or an ERC-20 that is not currently supported.
- [ ] `AC-US-ACCOUNTS-EXP-005-06` A Bank funding action offers an ERC-20 destination only when the receiving Expense Account supports that
      token.

###### Edge & Error Cases

- [ ] `AC-US-ACCOUNTS-EXP-005-07` An ERC-20 sent directly from a wallet without the Expense deposit action is identifiable in the account's
      history even when the Expense contract emits no deposit event.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy        | Current Evidence | Status          |
| --------------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-ACCOUNTS-EXP-005-01` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-005-02` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-005-03` | `PS-CHAIN-INTEGRATED` | Integrated E2E   | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-005-03` | `PS-CONTRACT`         | Integrated E2E   | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-005-04` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-005-04` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-005-05` | `PS-CONTRACT`         | Contract         | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-005-06` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-005-06` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-005-07` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |

**Cross-domain relationship:** Transfer handoff from `US-ACCOUNTS-BANK-002` for Bank-origin funding; direct wallet funding has no Bank
initiation story. [Accounting #2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878) owns direct-movement discovery and
reconciliation.

**Dependencies:** Current Expense Account contract, connected wallet or `US-ACCOUNTS-BANK-002`, and `US-ACCOUNTS-EXP-001` for approved
spending

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                                   | This story's responsibility                                                        | Other participating stories                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Bank funds the Expense Account. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                      | Owns the credited Expense balance and spending availability.                       | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — initiates the transfer and owns Bank authorization, amount, and fee |
| Safe funds the Expense Account. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                                      | Owns the credited Expense balance and spending availability.                       | [US-ACCOUNTS-SAFE-003](#us-accounts-safe-003-manage-safe-funds) — initiates the Safe transfer                                           |
| An approved Expense payout reaches another known Expense deployment. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Owns the credited balance and spending availability in the destination deployment. | [US-ACCOUNTS-EXP-002](#us-accounts-exp-002-spend-from-the-expense-account) — executes the approved payout from the source deployment    |

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                 | This story owns                                  | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Expense without established business purpose. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns received funding and spending availability. | [US-ACCOUNTS-EXP-004](README.md#us-accounts-exp-004-review-the-expense-account-and-its-history) — owns Expense position and history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

### FEAT-ACCOUNTS-EXP-006: Return Expense Account Funds to Bank

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-EXP-006: Return Expense Account Funds to Bank

**As an** authorized treasury actor\
**I want to** return available Expense Account funds to Bank\
**So that** the company can manage unused liquidity in its treasury

This direct account action is distinct from the multi-account `US-ACCOUNTS-BANK-004` cash-out run. A Board member can propose the action,
while only the Expense Account owner executes the contract write directly or after approved governance. Before moving an earlier
generation's funds, the owner can deactivate active approvals if that source implementation enforces inactive state. Older implementations
may record a deactivation without blocking a spend. The return moves funds through that generation's Bank and does not revoke signatures. If
the older account receives funds again, approvals left active can still authorize spending. A recipient who needs access to the new Expense
Account needs a fresh approval signed for that contract.

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-EXP-006-01` The Expense Account owner can return its native balance to the Bank of the same contract generation.
- [x] `AC-US-ACCOUNTS-EXP-006-02` The Expense Account owner can return balances of its currently supported ERC-20 assets to that Bank.
- [x] `AC-US-ACCOUNTS-EXP-006-03` An eligible Board member can submit the same return as a proposal requiring approval.
- [x] `AC-US-ACCOUNTS-EXP-006-04` A successful return decreases the source balance and increases the destination Bank balance for each moved
      asset.

###### Business Rules

- [x] `AC-US-ACCOUNTS-EXP-006-05` Only the Expense Account owner can execute a direct return. _(contract)_
- [x] `AC-US-ACCOUNTS-EXP-006-06` Before confirmation, the actor is informed that existing spending approvals remain valid but may lack
      funds after the return, and that older implementations may record deactivation without enforcing it.

###### Edge & Error Cases

- [ ] `AC-US-ACCOUNTS-EXP-006-07` An asset outside the contract's current supported-token set is not reported as returned when its balance
      remains in the Expense Account.
- [x] `AC-US-ACCOUNTS-EXP-006-08` Cancelling or rejecting the return leaves the account and Bank balances unchanged.

##### Test Coverage

| Acceptance Criterion        | Proof Strategy        | Current Evidence | Status          |
| --------------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-ACCOUNTS-EXP-006-01` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-01` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-02` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-02` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-03` | `PS-BROWSER`          | Frontend         | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-EXP-006-04` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-04` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-05` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-06` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-EXP-006-07` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-07` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-ACCOUNTS-EXP-006-08` | `PS-BROWSER`          | None linked      | ❌ Missing      |

**Accounting:** A source-account return is an [`INTERNAL`](../accounting/journal-entry-catalogue.md#internal--other-company-pocket-transfer)
movement, not an operating expense.

**Cross-domain relationship:** `US-ACCOUNTS-BANK-004` may orchestrate this source action as one step of a larger cash-out run. Bank owns its
later wallet transfer, while this story owns the source-account return.

**Dependencies:** Current or eligible historical Expense Account, its generation's Bank, and a connected authorized wallet

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                                               | This story's responsibility          | Other participating stories                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expense funds return directly to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)        | Initiates the source-account return. | [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history                                                                                                                                     |
| A cash-out run returns Expense funds to their generation's Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Owns the source-account return.      | [US-ACCOUNTS-BANK-004](#us-accounts-bank-004-cash-out-available-treasury-funds) — orchestrates the step and owns sequence recovery; [US-ACCOUNTS-BANK-003](#us-accounts-bank-003-review-the-bank-position-and-history) — owns the receiving Bank balance and history |

## Submodule: Safe

### FEAT-ACCOUNTS-SAFE-001: Set Up and Manage the Company Safes

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-001: Set Up and Manage the Company Safes

**As a** company owner\
**I want to** deploy or import a Safe, then add another one, switch between them, or disable and enable one\
**So that** my company always works from the right shared multi-signature wallet without losing any Safe's history

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-001-01` A company without a registered Safe can deploy a new Safe.
- [x] `AC-US-ACCOUNTS-SAFE-001-02` A company without a registered Safe can import an existing Safe from the active network.
- [x] `AC-US-ACCOUNTS-SAFE-001-03` A newly deployed or imported Safe is registered to the company.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-001-04` Only the company owner can deploy, import, or register a Safe for the company.
- [x] `AC-US-ACCOUNTS-SAFE-001-05` A newly deployed Safe starts with the company owner as its only signer and a threshold of one.
- [x] `AC-US-ACCOUNTS-SAFE-001-06` Importing a Safe preserves its owners, threshold, assets, and on-chain configuration.
- [x] `AC-US-ACCOUNTS-SAFE-001-07` An imported address must resolve to a Safe on the active network before registration.
- [x] `AC-US-ACCOUNTS-SAFE-001-08` Every valid registered Safe address is checksum-normalized before routing, reads, writes, SDK
      initialization, or transaction-service requests.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-001-09` The company owner can continue company creation without setting up a Safe.
- [x] `AC-US-ACCOUNTS-SAFE-001-10` If registration fails after deployment, the deployed Safe remains available for a registration retry.
- [x] `AC-US-ACCOUNTS-SAFE-001-11` An archived company cannot deploy, import, or retry Safe registration.
- [x] `AC-US-ACCOUNTS-SAFE-001-12` A company can deploy or import another Safe, even if its current one has no contract. The new Safe
      becomes the default; the old one stays in the history.
- [x] `AC-US-ACCOUNTS-SAFE-001-13` An address already in the company's Safe history, or registered to another company, is refused with its
      reason.
- [x] `AC-US-ACCOUNTS-SAFE-001-14` Only the owner can add, switch, disable, or enable a Safe, and not once the company is archived.
- [x] `AC-US-ACCOUNTS-SAFE-001-15` The owner and members see every Safe the company registered, with its status: default, previous, or
      disabled.
- [x] `AC-US-ACCOUNTS-SAFE-001-16` The owner can make a previous or disabled Safe the default again.
- [x] `AC-US-ACCOUNTS-SAFE-001-17` The owner can disable any Safe, even the last one, without losing its history. The latest remaining Safe
      becomes the default; with none left, Safe setup starts over.
- [x] `AC-US-ACCOUNTS-SAFE-001-18` The owner is warned before switching away from, disabling, or enabling a Safe over a default Safe that
      still holds tokens.
- [x] `AC-US-ACCOUNTS-SAFE-001-19` The Safe page offers no deposit router action, even when the router targets another Safe; pointing it at
      the default Safe stays on the SHER Token page.
- [x] `AC-US-ACCOUNTS-SAFE-001-20` Accounting books each Safe in its own numbered `Cash — Safe` account, a move between two company Safes
      once as internal, and a router deposit in the Safe that received it.
- [x] `AC-US-ACCOUNTS-SAFE-001-21` The owner can enable a disabled Safe again. It becomes the default again only if no Safe was made default
      after it.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence                           | Status          |
| ---------------------------- | --------------------- | ------------------------------------------ | --------------- |
| `AC-US-ACCOUNTS-SAFE-001-01` | `PS-CHAIN-INTEGRATED` | Integrated E2E                             | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-02` | `PS-CHAIN-INTEGRATED` | Mocked browser                             | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-001-03` | `PS-API-INTEGRATED`   | Integrated E2E + Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-03` | `PS-BACKEND`          | Integrated E2E + Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-001-04` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-05` | `PS-CHAIN-INTEGRATED` | Integrated E2E + Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-05` | `PS-CONTRACT`         | Integrated E2E + Contract                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-06` | `PS-CHAIN-INTEGRATED` | Mocked browser                             | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-001-07` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-08` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-09` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-10` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-11` | `PS-BROWSER`          | Mocked browser                             | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-12` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-12` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-13` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-13` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-14` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-14` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-15` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-16` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-16` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-17` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-17` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-18` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-19` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-20` | `PS-FRONTEND`         | Frontend                                   | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-21` | `PS-FRONTEND`         | Frontend + Backend                         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-001-21` | `PS-BACKEND`          | Frontend + Backend                         | ✅ Met          |

**Dependencies:** Current company and active network

### FEAT-ACCOUNTS-SAFE-002: Inspect Safe Details

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-002: Inspect Safe Details

**As a** company member\
**I want to** inspect the Safe's current details\
**So that** I understand the shared wallet and who controls it

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-002-01` A company member can inspect the Safe address, balances, token holdings, owners, and signature threshold.
- [x] `AC-US-ACCOUNTS-SAFE-002-02` A company member can inspect incoming native-token, ERC-20, and ERC-721 transfers.
- [x] `AC-US-ACCOUNTS-SAFE-002-03` Safe information refreshes after an account action succeeds.
- [ ] `AC-US-ACCOUNTS-SAFE-002-09` Safe asset history includes actual outgoing native-token and ERC-20 movements, including movements inside
      executed multi-action transactions, using the same evidence as Accounting.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-002-04` Inspecting Safe details does not require Safe signer permission.
- [x] `AC-US-ACCOUNTS-SAFE-002-05` The company's default Safe identifies the wallet whose balances, owners, and threshold are reported.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-002-06` A Safe with no incoming transfers returns an empty deposit history.
- [x] `AC-US-ACCOUNTS-SAFE-002-07` A failed Safe information read is reported without hiding unaffected Safe information.
- [x] `AC-US-ACCOUNTS-SAFE-002-08` A failed Safe information read can be retried without registering another Safe.
- [x] `AC-US-ACCOUNTS-SAFE-002-10` While Safe services have not yet indexed a newly deployed Safe, the overview explains the wait instead of
      reporting a failure, without retrying the 404, and its balances and signers load when the user tries again or at the next five-minute
      refresh of the Safe information.
- [x] `AC-US-ACCOUNTS-SAFE-002-11` When no contract exists at the registered Safe address on the configured network, the Safe page reports
      that no Safe exists at that address instead of an indexing wait, no longer presents the wallet as active or requests its balances,
      signers and transactions, including right after a page reload, and the check can be repeated without registering another Safe.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy             | Current Evidence          | Status          |
| ---------------------------- | -------------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-SAFE-002-01` | `PS-CHAIN-INTEGRATED`      | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-002-02` | `PS-CHAIN-INTEGRATED`      | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-002-03` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-04` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-05` | `PS-FRONTEND`              | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-06` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-07` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-08` | `PS-BROWSER`               | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-09` | `PS-BACKEND`               | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-SAFE-002-09` | `PS-FULL-STACK-INTEGRATED` | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-SAFE-002-10` | `PS-FRONTEND`              | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-002-11` | `PS-FRONTEND`              | Frontend                  | ✅ Met          |

**Dependencies:** US-ACCOUNTS-SAFE-001

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                            | This story owns              | Related stories and roles                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Safe without established purpose or investment evidence. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns safe asset history.     | [US-ACCOUNTS-SAFE-003](README.md#us-accounts-safe-003-manage-safe-funds) — owns funding; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |
| Owner-authorized Router recovery moves held tokens to the same company Safe. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)          | Owns receiving safe history. | [US-SHER-003](../shareholder-management/README.md#us-sher-003-review-shareholder-position-and-activity) — traces the Router receipt and recovery; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — correlates source and destination without a second receipt or SHER issuance                             |

### FEAT-ACCOUNTS-SAFE-003: Manage Safe Funds

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-003: Manage Safe Funds

**As a** Safe owner\
**I want to** deposit and transfer assets through the Safe\
**So that** the company can fund and use its shared treasury

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-003-01` A user can deposit the native token or a supported token into the Safe.
- [x] `AC-US-ACCOUNTS-SAFE-003-02` A Safe owner can propose a transfer of an asset held by the Safe.
- [x] `AC-US-ACCOUNTS-SAFE-003-03` A completed transfer refreshes the Safe balances and transaction state.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-003-04` Only a current Safe owner can propose an outgoing Safe transfer.
- [x] `AC-US-ACCOUNTS-SAFE-003-05` Company membership alone does not grant Safe signer permission.
- [x] `AC-US-ACCOUNTS-SAFE-003-06` An outgoing transfer follows the Safe's current approval threshold.
- [x] `AC-US-ACCOUNTS-SAFE-003-10` Assets acquired outside CNC retain their contract identity, currency and exact quantity in Safe holdings
      without expanding CNC payment permissions.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-003-07` A proposal below the approval threshold remains pending without moving funds.
- [x] `AC-US-ACCOUNTS-SAFE-003-08` A rejected or failed proposal leaves Safe balances unchanged.
- [x] `AC-US-ACCOUNTS-SAFE-003-09` An archived company cannot initiate a Safe deposit or transfer.
- [x] `AC-US-ACCOUNTS-SAFE-003-11` An unavailable discovered balance or valuation keeps the wallet total explicitly incomplete.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence          | Status          |
| ---------------------------- | --------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-SAFE-003-01` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-003-02` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-003-03` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-003-04` | `PS-BROWSER`          | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-04` | `PS-FRONTEND`         | Mocked browser + Frontend | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-05` | `PS-BROWSER`          | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-06` | `PS-CHAIN-INTEGRATED` | Mocked browser            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-003-07` | `PS-CHAIN-INTEGRATED` | Mocked browser            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-003-08` | `PS-BROWSER`          | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-09` | `PS-BROWSER`          | Mocked browser            | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-10` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-003-11` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |

**Accounting:** A confirmed transfer is classified as
[`UC-BANK-02`](../accounting/journal-entry-catalogue.md#uc-bank-02--external-cash-receipt),
[`CASH-OUT`](../accounting/journal-entry-catalogue.md#cash-out--external-bank-or-safe-payment), or
[`INTERNAL`](../accounting/journal-entry-catalogue.md#internal--other-company-pocket-transfer) from its counterparty evidence. Transfers
between Safe and known company contracts such as Bank, Payroll, and Expense are internal movements and do not incur a Safe protocol fee.
Bank transfers can incur the Bank's configured protocol fee; Accounting adds a matched fee to the Bank journal entry. See the
[Accounting test script](../accounting/accounting-test-script.md#treasury-scenarios).

Evidenced external exchanges use [`SAFE-SWAP`](../accounting/journal-entry-catalogue.md#safe-swap--evidenced-safe-asset-exchange); ambiguous
movements remain incomplete until classified. See the [Safe exchange review script](../accounting/safe-swap-test-script.md).

**Dependencies:** US-ACCOUNTS-SAFE-001 and US-ACCOUNTS-SAFE-006

**Shared accounting scenarios:**

Each row identifies the responsibilities shared with other stories for one accounting operation. Existing acceptance and evidence statuses
remain as recorded above.

| Scenario and accounting use case                                                                                                                       | This story's responsibility  | Other participating stories                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Bank funds Safe. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                         | Receives the Safe funding.   | [US-ACCOUNTS-BANK-002](#us-accounts-bank-002-transfer-bank-funds) — initiates the transfer and owns the Bank fee                             |
| Safe funds Bank. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                         | Initiates the Safe transfer. | [US-ACCOUNTS-BANK-001](#us-accounts-bank-001-fund-the-bank) — receives the Bank funding                                                      |
| Safe funds Payroll. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)                      | Initiates the Safe transfer. | [US-PAYROLL-003](../payroll/README.md#us-payroll-003-fund-the-payroll-contract) — owns the credited Payroll balance and payment availability |
| Safe funds the Expense Account. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer)          | Initiates the Safe transfer. | [US-ACCOUNTS-EXP-005](#us-accounts-exp-005-fund-the-expense-account) — owns the credited Expense balance and spending availability           |
| An approved Expense payout reaches Safe. [UC-TREASURY-001](../accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) | Receives the Safe funding.   | [US-ACCOUNTS-EXP-002](#us-accounts-exp-002-spend-from-the-expense-account) — executes the approved payout to a company pocket                |

##### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                            | This story owns | Related stories and roles                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Safe without established purpose or investment evidence. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Owns funding.   | [US-ACCOUNTS-SAFE-002](README.md#us-accounts-safe-002-inspect-safe-details) — owns Safe asset history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

### FEAT-ACCOUNTS-SAFE-004: Manage Safe Signers and Threshold

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-004: Manage Safe Signers and Threshold

**As a** Safe owner\
**I want to** change the Safe's signers and approval threshold\
**So that** its control rules match the company's current governance

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-004-01` A Safe owner can propose adding a signer.
- [x] `AC-US-ACCOUNTS-SAFE-004-02` A Safe owner can propose removing a signer.
- [x] `AC-US-ACCOUNTS-SAFE-004-03` A Safe owner can propose changing the approval threshold.
- [x] `AC-US-ACCOUNTS-SAFE-004-04` A completed change refreshes the reported owners and threshold.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-004-05` Only a current Safe owner can propose signer or threshold changes.
- [x] `AC-US-ACCOUNTS-SAFE-004-06` Signer and threshold changes follow the Safe's current approval threshold.
- [x] `AC-US-ACCOUNTS-SAFE-004-07` A signer change cannot leave the Safe with an invalid threshold.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-004-08` A user without Safe signer permission cannot propose a control change.
- [x] `AC-US-ACCOUNTS-SAFE-004-09` A rejected or failed change preserves the current signers and threshold.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy        | Current Evidence          | Status          |
| ---------------------------- | --------------------- | ------------------------- | --------------- |
| `AC-US-ACCOUNTS-SAFE-004-01` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-004-02` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-004-03` | `PS-CHAIN-INTEGRATED` | Mocked browser + Frontend | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-004-04` | `PS-CHAIN-INTEGRATED` | Mocked browser            | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-004-05` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-004-06` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-004-07` | `PS-CONTRACT`         | None linked               | ❌ Missing      |
| `AC-US-ACCOUNTS-SAFE-004-08` | `PS-FRONTEND`         | Frontend                  | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-004-09` | `PS-BROWSER`          | Mocked browser            | ✅ Met          |

**Dependencies:** US-ACCOUNTS-SAFE-006

### FEAT-ACCOUNTS-SAFE-005: Review Safe Transactions

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-005: Review Safe Transactions

**As a** company member\
**I want to** review Safe transactions\
**So that** I understand pending and completed company actions

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-005-01` Safe transactions expose their action, recipient, value, approval progress, status, and last update.
- [x] `AC-US-ACCOUNTS-SAFE-005-02` A company member can inspect transaction details and the on-chain hash when available.
- [x] `AC-US-ACCOUNTS-SAFE-005-03` A company member can filter transactions by approval, execution, conflict, and completion state.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-005-04` Reviewing transaction details does not require Safe signer permission.
- [x] `AC-US-ACCOUNTS-SAFE-005-05` Pending approval, ready to execute, conflicting, executed, and invalid transactions remain distinct
      states.
- [x] `AC-US-ACCOUNTS-SAFE-005-06` The available next action is derived from the transaction state and the connected signer's approvals.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-005-07` A Safe with no matching transactions returns an empty result.
- [x] `AC-US-ACCOUNTS-SAFE-005-08` A failed transaction read is distinguishable from a successfully loaded empty result.
- [x] `AC-US-ACCOUNTS-SAFE-005-09` A failed transaction read can be retried without hiding unaffected Safe information.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy | Current Evidence | Status |
| ---------------------------- | -------------- | ---------------- | ------ |
| `AC-US-ACCOUNTS-SAFE-005-01` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-02` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-03` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-04` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-05` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-06` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-07` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-08` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-005-09` | `PS-FRONTEND`  | Frontend         | ✅ Met |

**Dependencies:** US-ACCOUNTS-SAFE-001

### FEAT-ACCOUNTS-SAFE-006: Approve and Execute a Safe Transaction

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-006: Approve and Execute a Safe Transaction

**As a** Safe owner\
**I want to** approve and execute a Safe transaction\
**So that** the company can carry out an action after enough signers agree

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-006-01` A Safe owner can approve a pending transaction they have not already approved.
- [x] `AC-US-ACCOUNTS-SAFE-006-02` A Safe owner can execute a transaction after it reaches the required threshold.
- [x] `AC-US-ACCOUNTS-SAFE-006-03` Execution refreshes the transaction state and affected Safe information.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-006-04` Only current Safe owners can approve or execute a Safe transaction.
- [x] `AC-US-ACCOUNTS-SAFE-006-05` One signer cannot approve the same transaction twice.
- [x] `AC-US-ACCOUNTS-SAFE-006-06` Approval and execution remain separate actions after the threshold is reached.
- [x] `AC-US-ACCOUNTS-SAFE-006-07` Executed and stale-nonce transactions cannot be approved or executed again.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-006-08` Before approving a threshold-reaching transaction or executing a transaction while another valid
      transaction is pending, the Safe owner sees a warning that names the pending action and can cancel or continue.
- [x] `AC-US-ACCOUNTS-SAFE-006-09` A rejected or failed approval does not increase the approval count.
- [x] `AC-US-ACCOUNTS-SAFE-006-10` A rejected or failed execution leaves the transaction unexecuted.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy | Current Evidence | Status |
| ---------------------------- | -------------- | ---------------- | ------ |
| `AC-US-ACCOUNTS-SAFE-006-01` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-02` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-03` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-04` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-05` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-06` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-07` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-08` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-09` | `PS-BROWSER`   | Mocked browser   | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-006-10` | `PS-BROWSER`   | Mocked browser   | ✅ Met |

**Dependencies:** US-ACCOUNTS-SAFE-001

### FEAT-ACCOUNTS-SAFE-007: Review the Safe Swap P&L

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-007: Review the Safe Swap P&L

**As a** company member\
**I want to** see the profit or loss on the tokens the Safe's swaps touched, and the fees\
**So that** I know whether converting treasury assets created or lost value

Once the Safe has at least one swap, the Wallet overview shows the number of swaps, the P&L in USD with its percentage of the swaps' value,
and the transaction fees. Each token a swap gave or received is tracked at its weighted average cost through every movement of that token in
the Safe:

- **Entry** — a token received in a swap costs the exchange's value; a deposit costs its quantity at that day's price. The average cost is
  the total cost divided by the quantity held.
- **Exchange value** — the stablecoin side of the swap when there is one, otherwise the side given, valued on the swap's UTC day with the
  reported fee taken out. Several tokens received share it by their worth that day.
- **Exit** — a swap, a payment, or a transfer out fixes a result of quantity × (price that day − average cost) and leaves the average cost
  unchanged. Once a position is emptied, its average cost starts again from the next entry.
- **Still held** — the quantity held is valued at today's price against its average cost.
- **P&L** — the sum of every token's fixed and current results. USD stablecoins are worth $1 and keep a $1 average cost. The transaction
  fees CoW Protocol reports are a cost of their own: Accounting books them as Transaction Fee Expense and they stay out of the P&L.

Accounting books this P&L. Each swap's `Swap P&L` line carries what that swap changed in the P&L of the tokens it touched: what it received
against what it gave up, both valued at today's price, with the reported fee left out. A token received in one swap and given up in a later
one therefore counts once, and the books' `Swap P&L` equals this P&L as long as no deposit or payment moves a swapped token at a price other
than its average cost.

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-007-01` Once the Safe has swapped, the Wallet overview shows the number of swaps, the P&L in USD and as a
      percentage of the swaps' value, and the transaction fees.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-007-02` A swap is a transaction in which the Safe sends fungible assets and receives different ones. Deposits,
      withdrawals, NFTs, transfers to itself, and a refund of the sold asset in the same transaction are not counted as separate trades.
- [x] `AC-US-ACCOUNTS-SAFE-007-03` Each token a swap gave or received is tracked at its weighted average cost through all its movements in
      the Safe, including deposits and payments; a deposit enters at the price of its UTC day.
- [x] `AC-US-ACCOUNTS-SAFE-007-04` What leaves the Safe fixes its result at the price of the day it leaves; what the Safe still holds is
      valued at its current price from the Safe balances, or today's daily quote.
- [x] `AC-US-ACCOUNTS-SAFE-007-05` The P&L is the sum of the tokens' results and is marked as a gain or a loss.
- [x] `AC-US-ACCOUNTS-SAFE-007-06` USD stablecoins are valued at $1 and keep a $1 average cost.
- [x] `AC-US-ACCOUNTS-SAFE-007-07` Fees come only from the Safe's own fulfilled CoW Protocol orders, valued at the swap day's price; when no
      swap reports a fee, the fees show as unavailable.
- [x] `AC-US-ACCOUNTS-SAFE-007-10` A reported fee stays out of the P&L: it is taken out of the exchange's value, and the tokens it consumed
      leave at their average cost without a result.
- [x] `AC-US-ACCOUNTS-SAFE-007-11` An exchange is valued on its day by its stablecoin side, or else by the side given; several tokens
      received share that value by their worth that day.
- [x] `AC-US-ACCOUNTS-SAFE-007-12` Once a token's position is emptied, its average cost starts again from its next entry.
- [x] `AC-US-ACCOUNTS-SAFE-007-13` Interest that a token, such as an Aave aToken, mints to the Safe in the transaction that sends it is not
      part of the swap: it enters the token's position at that day's price and stays out of the P&L.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-007-08` A missing price, or a history in which a token leaves more than it held, leaves that token unvalued; the
      P&L is marked incomplete and names it instead of counting it as zero.
- [x] `AC-US-ACCOUNTS-SAFE-007-09` Without a swap, or while the history, balances, or prices are unavailable, the swap figures stay hidden.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy      | Current Evidence | Status          |
| ---------------------------- | ------------------- | ---------------- | --------------- |
| `AC-US-ACCOUNTS-SAFE-007-01` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-01` | `PS-API-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-ACCOUNTS-SAFE-007-02` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-03` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-04` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-05` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-06` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-07` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-08` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-09` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-10` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-11` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-12` | `PS-FRONTEND`       | Frontend         | ✅ Met          |
| `AC-US-ACCOUNTS-SAFE-007-13` | `PS-FRONTEND`       | Frontend         | ✅ Met          |

**Dependencies:** US-ACCOUNTS-SAFE-002

### FEAT-ACCOUNTS-SAFE-008: Review the Safe Swaps

**Intended scope:** Not assessed

**Specification status:** Not assessed

#### US-ACCOUNTS-SAFE-008: Review the Safe Swaps

**As a** company member\
**I want to** see each token the Safe's swaps touched and each swap it made\
**So that** I can tell which tokens and conversions produced the Safe's swap P&L

At the top of the Activity section, the Safe's swaps are detailed by token and by swap, with the valuation rules of the swap P&L
(`US-ACCOUNTS-SAFE-007`). For each token, what it held before a swap, the swap, and its fee show where its cost and P&L come from; its
deposits and payments stay in the Safe's transaction lists below.

##### Acceptance Criteria

###### Happy Path

- [x] `AC-US-ACCOUNTS-SAFE-008-01` Each swap shows its date, the tokens given and the tokens received with their quantities, fee excluded,
      the value of the exchange on its day, the reported fee, and the on-chain transaction.
- [x] `AC-US-ACCOUNTS-SAFE-008-05` Each token a swap touched shows the quantity the Safe still holds, its average buy price, the cost of
      what is held, today's price, and its P&L; a token the Safe no longer holds is identified as such and keeps only its P&L.
- [x] `AC-US-ACCOUNTS-SAFE-008-06` A token's history lists, for each swap, the quantity held just before it, the quantity the swap
      exchanged, and the quantity its fee took; the exchange and the fee show the token price they were valued at, and the exchange its
      result. What the Safe still holds is valued at today's price. Deposits and payments are left out of the history.

###### Business Rules

- [x] `AC-US-ACCOUNTS-SAFE-008-02` Swaps are listed newest first.

###### Edge & Error Cases

- [x] `AC-US-ACCOUNTS-SAFE-008-03` When a token cannot be valued, its unknown values show as unavailable and the token is named; its P&L is
      not marked as a gain or a loss.
- [x] `AC-US-ACCOUNTS-SAFE-008-04` Without a swap the section explains that none exists yet; it shows a loading state while the figures
      settle and an error when the history or balances cannot be loaded.

##### Test Coverage

| Acceptance Criterion         | Proof Strategy | Current Evidence | Status |
| ---------------------------- | -------------- | ---------------- | ------ |
| `AC-US-ACCOUNTS-SAFE-008-01` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-008-02` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-008-03` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-008-04` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-008-05` | `PS-FRONTEND`  | Frontend         | ✅ Met |
| `AC-US-ACCOUNTS-SAFE-008-06` | `PS-FRONTEND`  | Frontend         | ✅ Met |

**Dependencies:** US-ACCOUNTS-SAFE-007

## Known Gaps

- New Bank, Expense, and Safe movement-history criteria require shared direct-movement evidence and eventless movement coverage. Existing
  history criteria and their test references retain their current scope; the new criteria have no representative proof yet.

- A one-time Expense approval can spend an unsupported ERC-20 token held by the contract (`US-ACCOUNTS-EXP-002`).
- Pausing the Expense Account does not prevent spending (`US-ACCOUNTS-EXP-002`).
- A wallet-origin direct ERC-20 transfer to Expense emits no Expense deposit event and is absent from the current incoming-transfer feed,
  which reads Bank-origin transfers only (`US-ACCOUNTS-EXP-005`). Accounting discovery is planned in
  [#2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878).
- A Bank transfer can select an asset supported by Bank but not by the destination Expense Account. The Bank contract does not check the
  recipient's support set (`US-ACCOUNTS-EXP-005`).
- The direct return action does not yet explain how outstanding approvals may become unfunded, and an unsupported ERC-20 balance can remain
  after the supported-token sweep (`US-ACCOUNTS-EXP-006`).
- The selected approval end date is currently sent as local midnight. The product decision about whether that date includes the whole day
  remains open; the confirmed period-reset rules do not decide this separately signed expiry instant.

The [shared network-session recovery policy](../authentication/README.md#us-auth-004-resume-after-a-wallet-network-change) applies to
account actions, including historical Expense approvals and Safe operations. The global lock prevents workspace interaction on another
wallet network; account-specific authorization and signature-domain checks remain separate. Shared submission boundaries retain the
configured target for operations already being prepared.

## Board request failure feedback

Board-mediated Bank transfers and Expense Account treasury returns keep their forms open when preparation, submission or registration fails,
and expose the failure inline. Their loading state spans preparation and required registration. The
[shared Board failure contract](../contract-management/README.md#board-action-failure-and-recovery) distinguishes an already-confirmed
action with a missing backend record from a failed submission; notification failures do not undo success.

## Current fiat estimates and unavailable quotes

Balances and histories retain exact token quantities when a current quote is missing. The affected fiat values and complete totals display
the canonical unavailable marker instead of a fabricated zero or priced subset. A true zero quote remains zero; zero holdings contribute
zero without requiring a price. Transfer and Expense token choices use the selected-currency quote even when USD remains available. Deposit
and transfer amount inputs apply the same nullable estimate contract, including Safe provider quotes.
[Shared quote recovery](../../implementation/client-utilities/README.md#current-token-quote-and-fiat-availability) exposes failed or stale
reads with a targeted Try again action and preserves usable cached quotes.

Current and historical-generation withdrawal actions determine available funds from raw token balances. Unknown or zero fiat estimates do
not remove a funded account from the withdrawal plan; review estimates may remain unavailable while permissions and exact chain amounts
retain their existing rules. The existing SHER zero-price policy is preserved. Safe portfolio totals and Accounting rates/postings remain
independently owned; an invalid Safe total is unavailable to the combined company estimate rather than a zero contribution.

Frontend proofs cover the store/query lifecycle, amount-input estimates, balance/history presentation, partial aggregate rejection and
raw-balance withdrawal eligibility. They do not establish a live market-provider result, a new integrated chain journey or human acceptance.

## Expense spending row boundary

Expense spending requires the approval's signature, full budget and UI status. Optional balance reads and legacy signing metadata retain
their existing unavailable/verification behavior. After the existing source-contract, network and owner checks, the action forwards the
verified signature unchanged to native/ERC-20 transfer. A malformed hexadecimal signature is rejected before submission; budget hashing,
token precision, spendable limits and authorization rules are unchanged.

The frontend helper and action use the [domain row contract](../../implementation/client-utilities/README.md#domain-row-contracts), not a
generic table dictionary. This is a compile-time boundary; it does not claim validation of arbitrary API JSON or new business acceptance.

## Implementation Evidence

**Implementation evidence reviewed against:** `4bef8f450b6f87a33c2eef03dae4c73f058746a1`

- [`AddressTooltip.vue`](../../../app/src/components/ui/AddressTooltip.vue)

- [Bank deposit modal](../../../app/src/components/sections/BankView/forms/DepositModal.vue),
  [Bank transfer modal](../../../app/src/components/sections/BankView/forms/TransferModal.vue),
  [remaining Bank components](../../../app/src/components/sections/BankView/),
  [Expense Account components](../../../app/src/components/sections/ExpenseAccountView/),
  [Safe components](../../../app/src/components/sections/SafeView/), and
  [owner treasury withdrawal](../../../app/src/components/sections/OwnerTreasuryWithdrawAction.vue)
- [Token amount input](../../../app/src/components/ui/inputs/TokenAmountInput.vue) and
  [Safe transaction send orchestration](../../../app/src/composables/transactions/useSafeSendTransaction.ts)
- [Accounts routes](../../../app/src/router/index.ts) and [Accounts navigation](../../../app/src/composables/useSidebarNavItems.ts). The
  Community Credit round-detail view parameter does not alter Accounts entry points.
- [Bank page](../../../app/src/views/team/%5Bid%5D/Accounts/BankView.vue), [Bank writes](../../../app/src/composables/bank/writes.ts),
  [Bank transaction feed](../../../app/src/composables/bank/useBankEventsViaLogs.ts),
  [version-aware Bank fee normalization](../../../app/src/composables/bank/bankFees.ts),
  [Bank transfer fee](../../../app/src/composables/bank/useBankTransferFee.ts),
  [Bank deposit fee](../../../app/src/composables/bank/useBankDepositFee.ts),
  [Officer fee reads](../../../app/src/composables/officer/reads.ts),
  [incoming Bank transfer feed](../../../app/src/composables/bank/useIncomingBankTokenTransfersViaLogs.ts), and
  [Bank contract](../../../contract/contracts/Bank.sol)
- [Bank component tests](../../../app/src/components/sections/BankView/__tests__),
  [Bank deposit form tests](../../../app/src/components/sections/BankView/forms/__tests__/DepositBankForm.spec.ts),
  [Bank transfer fee tests](../../../app/src/composables/bank/__tests__/useBankTransferFee.spec.ts), and
  [Bank contract tests](../../../contract/test/Bank.spec.ts)
- [Bank transfer form](../../../app/src/components/forms/TransferForm.vue)
- [Current treasury cash-out action](../../../app/src/components/sections/DashboardView/CashOutAllAction.vue),
  [historic-generation withdrawal action](../../../app/src/components/sections/ContractManagementView/LegacyGenerationWithdrawAction.vue),
  and [cash-out orchestration](../../../app/src/composables/cashOut/useCashOutAll.ts)
- [Cash-out composable tests](../../../app/src/composables/cashOut/__tests__/useCashOutAll.spec.ts),
  [cash-out planning tests](../../../app/src/composables/cashOut/__tests__/plan.spec.ts), and
  [current-treasury action tests](../../../app/src/components/sections/DashboardView/__tests__/CashOutAllAction.spec.ts)
- [Safe page](../../../app/src/views/team/%5Bid%5D/Accounts/SafeView.vue),
  [Safe deposit form](../../../app/src/components/sections/SafeView/forms/DepositSafeForm.vue),
  [Safe deployment](../../../app/src/composables/safe/useSafeDeployment.ts),
  [Safe import](../../../app/src/composables/safe/useSafeImport.ts),
  [Safe signer role](../../../app/src/composables/safe/useSafeSignerRole.ts),
  [Safe SDK boundary](../../../app/src/composables/safe/useSafeSdk.ts),
  [Safe address normalization](../../../app/src/utils/safe/address.ts),
  [Safe transaction helpers](../../../app/src/lib/safe/transactions.ts), and
  [Safe transaction state](../../../app/src/utils/safe/transactionState.ts)
- [Safe transaction queue](../../../app/src/components/sections/SafeView/SafeTransactions.vue),
  [Safe transaction table](../../../app/src/components/sections/SafeView/SafeTransactionsTable.vue), and
  [Safe mobile transaction list](../../../app/src/components/sections/SafeView/SafeTransactionMobileList.vue),
  [Safe queries and cache keys](../../../app/src/queries/safe.queries.ts),
  [Safe Transaction Service requests](../../../app/src/queries/safe.api.ts),
  [Safe transaction mutations](../../../app/src/queries/safe.mutations.ts),
  [Safe transaction state and conflict rules](../../../app/src/utils/safe/transactionState.ts), and
  [Safe conflict warning](../../../app/src/components/sections/SafeView/SafeTransactionsWarning.vue)
- [Safe component tests](../../../app/src/components/sections/SafeView/__tests__),
  [Safe deployment tests](../../../app/src/composables/safe/__tests__/useSafeDeployment.spec.ts),
  [Safe import tests](../../../app/src/composables/safe/__tests__/useSafeImport.spec.ts), and
  [Safe signer-role tests](../../../app/src/composables/safe/__tests__/useSafeSignerRole.spec.ts)
- [Safe registration and default Safe API](../../../backend/src/controllers/contractController.ts),
  [contract routes](../../../backend/src/routes/contractRoutes.ts),
  [contract request validation](../../../backend/src/validation/schemas/contract.ts),
  [team payload with every registered Safe](../../../backend/src/controllers/teamController.ts), and
  [contract API tests](../../../backend/src/controllers/__tests__/contractController.test.ts)
- [default Safe and Safe history selection](../../../app/src/utils/safe/teamSafes.ts),
  [Safe history card](../../../app/src/components/sections/SafeView/SafeHistoryCard.vue),
  [add-a-Safe modal](../../../app/src/components/sections/SafeView/SafeAddModal.vue), and
  [multi-Safe accounting tests](../../../app/src/utils/accounting/__tests__/assemble.multiSafe.spec.ts)
- [Safe transaction queue tests](../../../app/src/components/sections/SafeView/__tests__/SafeTransactions.spec.ts),
  [Safe address normalization tests](../../../app/src/utils/safe/__tests__/address.spec.ts),
  [Safe transaction state tests](../../../app/src/utils/safe/__tests__/transactionState.spec.ts), and
  [Safe conflict warning tests](../../../app/src/components/sections/SafeView/__tests__/SafeTransactionsWarning.spec.ts)
- [Expense Account page](../../../app/src/views/team/%5Bid%5D/Accounts/ExpenseAccountView.vue),
  [expense approval form](../../../app/src/components/sections/ExpenseAccountView/forms/ApproveUsersEIP712Form.vue),
  [approval table](../../../app/src/components/sections/ExpenseAccountView/ExpenseAccountTable.vue),
  [previous-version notice](../../../app/src/components/sections/ExpenseAccountView/PreviousApprovalNotice.vue),
  [recipient approvals](../../../app/src/components/sections/ExpenseAccountView/MyApprovedExpenseSection.vue),
  [recipient spend action](../../../app/src/components/sections/ExpenseAccountView/TransferAction.vue),
  [member and token selector](../../../app/src/components/ui/inputs/SelectMemberWithTokenInput.vue),
  [Expense support-set read](../../../app/src/composables/expenseAccount/reads.ts),
  [Expense approval writes](../../../app/src/composables/expenseAccount/writes.ts),
  [source-owner check](../../../app/src/composables/expenseAccount/approvalOwner.ts),
  [older-generation retirement warning](../../../app/src/components/sections/ContractManagementView/LegacyExpenseApprovalWarning.vue),
  [approval token policy](../../../app/src/utils/expenses/tokenPolicy.ts),
  [approval token amounts and balances](../../../app/src/utils/expenses/model.ts),
  [Expense API controller](../../../backend/src/controllers/expenseController.ts),
  [Expense API routes](../../../backend/src/routes/expenseRoute.ts), and
  [Expense Account contract](../../../contract/contracts/expense-account/ExpenseAccountEIP712.sol)
- [Expense component tests](../../../app/src/components/sections/ExpenseAccountView/__tests__),
  [Expense API tests](../../../backend/src/controllers/__tests__/expenseController.test.ts),
  [Expense generation integrated scenario](../../../app/test/e2e/expense/expense-generations.integrated.spec.ts),
  [Expense contract tests](../../../contract/test/ExpenseAccountEIP712.spec.ts), and
  [Expense lifecycle tests](../../../contract/test/ExpenseAccountEIP712V2.spec.ts)
- [Payroll account page](../../../app/src/views/team/%5Bid%5D/Accounts/PayrollView.vue)

### Test-suite ownership

- [Real quote/store/presentation/recovery tests](../../../app/src/stores/__tests__/currencyStore.lifecycle.spec.ts),
  [nullable balance tests](../../../app/src/lib/balances/__tests__/tokenBalances.spec.ts),
  [Bank balance display tests](../../../app/src/components/sections/BankView/__tests__/BankBalanceSection.spec.ts), and
  [price-independent legacy withdrawal tests](../../../app/src/components/sections/ContractManagementView/__tests__/LegacyGenerationWithdrawAction.spec.ts)

- [Bank write tests](../../../app/src/composables/bank/__tests__/bankWrites.spec.ts),
  [cash-out orchestration tests](../../../app/src/composables/cashOut/__tests__/useCashOutAll.spec.ts), and
  [cash-out planning tests](../../../app/src/composables/cashOut/__tests__/plan.spec.ts)
- [Transfer-form tests](../../../app/src/components/forms/__tests__/TransferForm.spec.ts),
  [company-creation Safe setup tests](../../../app/src/components/sections/TeamView/forms/__tests__/AddTeamForm.safe-setup.spec.ts),
  [owner-withdrawal tests](../../../app/src/components/sections/__tests__/OwnerTreasuryWithdrawAction.spec.ts),
  [Safe account view tests](../../../app/src/views/team/%5Bid%5D/Accounts/__tests__/), and
  [Bank view tests](../../../app/src/views/team/%5Bid%5D/__tests__/BankView.spec.ts)
- [ERC20 producer tests](../../../app/src/composables/erc20/__tests__/writes.spec.ts) execute the real approve/transfer wrappers and V3
  mutation against shared mocked wagmi effects; they verify token/method/arguments, reactive address resolution, confirmed results and
  propagated failures. This is unit evidence, not a live token transaction.
- The Bank view suite above verifies that reactive balance changes reach the holdings section as updated quantities/valuations or empty rows
  and that loading state changes propagate. It does not claim balance-query acquisition or rendered formatting of the child table.
- [Safe schema tests](../../../app/src/types/__tests__/safe.schemas.spec.ts)
- [Expense calendar-period tests](../../../contract/test/ExpenseAccountEIP712V2.calendarBasedPeriods.spec.ts),
  [Expense custom-frequency tests](../../../contract/test/ExpenseAccountEIP712V2.customFrequency.spec.ts), and
  [Expense period-boundary tests](../../../contract/test/ExpenseAccountEIP712V2.isNewPeriod.spec.ts)

## Discovered Safe assets

Anyone can send tokens to the Safe address. Safe balances request the Gateway with `exclude_spam=true&trusted=true`, so holdings and the
wallet total show only the native coin and tokens Safe trusts; a fake token never makes the total incomplete. The frontend has no manual
contract blacklist. Transaction Service histories retain the provider's movements, and the deposit list still shows them, but Accounting
ignores a token that is neither a CNC token nor trusted by Safe. See
[provider filtering](../../implementation/client-data-access/README.md#safe-provider-filtering) and
[Safe source-mapping tests](../../../app/src/utils/accounting/__tests__/safe.spec.ts). Live product review remains pending.

The Safe account displays only the balances returned by the Safe Client Gateway in one holdings table, including assets acquired outside CNC
such as WETH. Provider order, token names, symbols, decimals and logos are retained. Returned zero balances remain visible; absent tokens
are not inserted from the CNC supported-token list. Before a response is available, no placeholder currencies are shown; an empty response
produces an empty holdings table. Contract identity is preserved by network and address rather than symbol, so WETH and AWETH remain
separate assets.

A token recognized elsewhere in CNC, such as USDT/USDT0, appears only when returned by the Gateway. A missing market price does not hide a
returned token. This read-only display does not add that token to payment allowlists or change its Accounting identity.

Deposits without ERC-20 metadata remain visible as `Token amount unavailable`: the raw value cannot be converted reliably without the
token's decimals. Their raw transfer objects retain the contract address and transaction hash for inspection. The transfer's `from` field is
the indexed event sender, not proof of who signed the outer transaction. Incoming assets do not require Safe signer approval, and a
displayed name or symbol does not establish a token's authenticity.

Bank, Payroll, Expense Account, and Safe use the same presentation-only holdings component. Their pages pass prepared rows and loading
state; Safe also passes valuation completeness. The original `Token Holding` presentation is retained, with `RANK`, `Token`, `Amount`,
`Coin Price`, and `Balance` columns. Additional assets use the same compact valuation format and unit-price suffix as the supported
currencies. Token identities show their symbol on one line (for example, DAI), with the full name and contract address available on hover.
Amounts show up to four decimal places with trailing zeros trimmed; the exact quantity remains available on hover. A positive quantity below
the displayed precision reads `<0.0001` rather than zero. All tokens use logos from Safe Client metadata. Missing or failed images use a
neutral initial.

Each holding retains its currency, exact quantity, contract identity, and available current valuation in the selected display currency
independently of the tokens allowed in CNC payment forms. An unavailable balance or price remains explicit, including while the first
balance read is pending. A missing or zero provider price for a nonzero holding makes its fiat total incomplete. A confirmed zero balance
has zero value without requiring a price. Token discovery does not enable an asset for payroll, deposits, or transfers proposed by CNC.

The portfolio refreshes periodically; the holdings section has no manual refresh button. Failed balance reads show a loading-error message;
the valuation warning is reserved for returned holdings whose values are unavailable. Provider failures remain retryable. The Safe Client
Gateway supplies token quantities, current prices and values directly in the selected fiat currency. A nonzero holding with a zero or
missing provider price remains explicitly unpriced; no value is invented. One Gateway item becomes one table row, and the overview reads the
provider total after checking completeness, without rebuilding display rows. The overview retains its USD total, so a non-USD display uses
an additional fiat query. See the [Accounting read model](../../implementation/accounting-read-model/README.md) for swap treatment.

Safe balances and complete transfer histories refresh approximately every minute while their page is active, and again when the tab regains
focus, so a new movement appears in the balance and in the history together. Safe information refreshes approximately every five minutes;
pending transactions refresh every minute when the queue contains an unexecuted transaction and every five minutes otherwise. Safe and
current-price queries inherit one-minute freshness from the moderate preset; verified historical-transfer token metadata uses the once
preset with 24-hour retention. Unused Transaction Service data follows the moderate preset's two-minute retention; Gateway balances and
current prices retain unused data for 30 minutes. Each query configures its refresh cadence; background tabs do not poll, and window focus
refreshes only the Safe balances and transfer histories. Transaction Service movement reads start one after another, at least half a second
apart, so several Safes read together stay within the provider's per-second limit; the signer list is read right away so it updates as soon
as a signer change is confirmed. Safe queries call their providers directly through the external Axios client; CoinGecko market queries use
that client to call the backend's [shared Redis market cache](../../implementation/market-data-cache/README.md). Transaction Service errors
affect the individual query. Gateway and Transaction Service reads retry temporary 408, 425, 429, server and network failures up to three
times. Ordinary retries wait five seconds between attempts; rate-limit retries wait thirty seconds, or longer when `Retry-After` requires
it. A 404 is never retried. Safe information and Gateway balances answer 404 until Safe services index a newly deployed Safe; balances then
stop polling, Safe information keeps its five-minute refresh with a single request each time, and the overview shows an indexing notice with
a Try again button instead of an error, so the Safe loads when the user tries again. Because a 404 alone cannot tell an unindexed Safe from
an address with no contract, the Safe page first reads the address code on the configured chain and starts its sections only after that
answer: with code they load as above, without code one notice that no Safe exists at the address replaces them and no Safe service request
is made for them. Like the other queries, that answer lives in the in-memory query cache, so a reload reads the chain again before any
section starts. Initial reads remain loading during recovery and update without a page reload. Other client errors, cancellation, malformed
responses and an explicit monthly-quota-exceeded response are not automatically retried. Periodic and explicit refresh remain available.
Movement and transaction reads share a queue. Each request follows its own rate-limit retry delay. Complete history pagination and contract
metadata recovery are retained. The Axios client sends the optional `VITE_APP_SAFE_API_KEY` only to GET requests on the direct production
Transaction Service. Keys must be issued by `developer.safe.global`; staging keys do not establish a production quota. The approval queue
identifies rate limiting instead of reporting a connection problem. Gateway keeps its own balance cadence. See
[Client Data Access](../../implementation/client-data-access/README.md#browser-request-coordination) for recovery and session boundaries.

Confirmed Safe transaction execution and directly executed transfers use one invalidation helper for all Safe service queries and the wallet
balance prefix shared by Gateway holdings in every queried fiat currency. A proposal refreshes the transaction queue without treating it as
a completed transfer. Histories can remain behind the chain until the Safe Transaction Service indexes the operation, and Gateway holdings
can lag until its balance provider updates; periodic refreshes continue to reconcile them. Existing balance invalidations also reach Gateway
holdings through the canonical balance-key prefix. Other account surfaces retain their existing balance cadence.

Executable evidence: [discovered holdings tests](../../../app/src/components/ui/__tests__/TokenHoldingsSection.safe.spec.ts),
[overview tests](../../../app/src/components/sections/SafeView/__tests__/SafeBalanceSection.rendering.spec.ts),
[Safe page tests](../../../app/src/views/team/[id]/Accounts/__tests__/SafeView.spec.ts) for a Safe missing on-chain, and
[Gateway request unit tests](../../../app/src/queries/__tests__/safeClient.queries.spec.ts).

[Safe recovery tests](../../../app/src/queries/__tests__/safe.recovery.spec.ts) verify the bounded 429 recovery, the absence of retries on
404, the absence of balance polling on 404 and the shared cache with real TanStack queries and simulated provider responses. The live
post-creation provider journey remains to be confirmed.

Implementation: [Safe Client balances](../../../app/src/queries/safeClient.queries.ts),
[Safe movement queries](../../../app/src/queries/safe.queries.ts), [Safe read recovery policy](../../../app/src/queries/safe.recovery.ts),
[shared balance reads](../../../app/src/composables/useContractBalance.ts),
[unified asset holdings](../../../app/src/components/ui/TokenHoldingsSection.vue),
[holdings presentation](../../../app/src/utils/safe/portfolio.ts),
[holdings presentation tests](../../../app/src/utils/safe/__tests__/portfolio.spec.ts), and
[contract asset identities](../../../app/src/utils/tokens/assets.ts). Human validation of external swaps remains pending.

The Safe Client query module also exposes a raw Gateway transaction-history page with transaction and date-label entries, pagination links,
and reactive cursor, timezone, trust and imitation filters. The query preserves the provider response and propagates read failures.

The swap P&L in the Wallet overview reads the Safe transfer history, the Gateway USD balances, daily CoinGecko quotes through the backend,
and the CoW Protocol orders of each swap transaction. A CoW lookup that fails or returns no order leaves the fee unreported and never hides
the other figures. A Gateway balances 404 means no Safe exists at the address: the report is empty rather than failed. The composable
filters the original transfer and balance rows without replacing their response types or objects; timestamps, metadata and raw amount
strings remain available. Refunds are netted in base units during valuation. A settled report is retained only while refreshing the same
Safe; switching or clearing the Safe hides the previous report immediately. Implementation:
[shared transfer grouping and netting](../../../app/src/utils/safe/swapTransfers.ts),
[swap valuation and CoW fees](../../../app/src/utils/safe/swapValuation.ts),
[swap P&L composable](../../../app/src/composables/safe/useSafeSwapPnl.ts), [CoW order query](../../../app/src/queries/cow.queries.ts),
[CoW order fields](../../../app/src/types/cow.ts), and
[overview swap figures](../../../app/src/components/sections/SafeView/SafeSwapPnlCard.vue). Executable evidence:
[swap valuation tests](../../../app/src/utils/safe/__tests__/swapValuation.spec.ts),
[composable tests](../../../app/src/composables/safe/__tests__/useSafeSwapPnl.spec.ts), and
[overview swap figure tests](../../../app/src/components/sections/SafeView/__tests__/SafeSwapPnlCard.spec.ts). The figures have not been
checked against a live Safe yet.

The [average-cost tracking](../../../app/src/utils/safe/costBasis.ts), built on the
[average-cost arithmetic](../../../app/src/utils/safe/averageCost.ts), reads every movement of the tokens the swaps touched, oldest first by
block, and feeds the Wallet overview, the Activity swaps and Accounting's `Swap P&L`, which posts each swap's change to the P&L. Its daily
quotes are requested by running the calculation once without quotes and collecting every quote it reads, so the requests cannot drift from
the rules. Executable evidence: [average-cost tests](../../../app/src/utils/safe/__tests__/costBasis.spec.ts) and
[average-cost arithmetic tests](../../../app/src/utils/safe/__tests__/averageCost.spec.ts).

The [Activity swaps](../../../app/src/components/sections/SafeView/SafeSwapsTable.vue) list the tokens, a token's history, and the swaps,
which they sort as a copy newest first. Executable evidence:
[swaps tests](../../../app/src/components/sections/SafeView/__tests__/SafeSwapsTable.spec.ts).

Company and Companies list summaries reuse the Gateway cache and its valued fiat total, including tokens outside the CNC payment-token list.
They keep the known provider valuation when another returned token has no price. Holdings keep exact quantities on hover and expose precise
unit prices and fiat values alongside the rounded display. Positive values below cent precision are shown as less than one cent.

## Related Documentation

- [Client Navigation implementation](../../implementation/client-navigation/README.md)
- [Date Picker implementation](../../implementation/date-picker/README.md)
- [Transaction History implementation](../../implementation/transaction-history/README.md)
- [Bank contract](../../contracts/features/bank/README.md)
- [Expense Account contract](../../contracts/features/expense-account/README.md)
- [Safe Deposit Router contract](../../contracts/features/safe-deposit-router/README.md)
- [Backoffice Micropayments](../backoffice/micropayments/README.md)
- [Accounting](../accounting/README.md)
- [Payroll & Cash Remuneration](../payroll/README.md)
- [Community Credit](../community-credit/README.md)

_[← Back to feature inventory](../README.md)_
