# Backoffice Polymarket Accounting — User Stories

**Scope:** Administrator reconstruction and inspection of a public Polymarket wallet's financial summary, statements, ledger, and positions
at `/accounting`

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- Polymarket accounting is a read-only, platform-wide administrator capability. It analyzes a supplied public wallet address; it does not
  create transactions, move assets, or establish ownership of that wallet.
- An authenticated `ROLE_ADMIN` or `ROLE_SUPER_ADMIN` user can enter the dashboard route. A valid address can be analyzed even when it is
  not associated with a CNC Portal user or company.
- The address is shareable in the route query and retained as a browser default. A route address takes precedence, so separate browser tabs
  can analyze different wallets.
- The dashboard reconstructs accounting information from Polymarket activity and position feeds, a best-effort profile P&L feed, and a
  server-side on-chain USD-token transfer feed. It treats matching activity and transfer hashes as one settlement rather than two cash
  movements.
- Summary and balance-sheet historical snapshots carry open contracts at cost because no historical market-price feed is available. Live
  market value, unrealized P&L, and profile P&L apply only to the current snapshot.
- Polymarket includes its trading fee in each fill's execution price. The dashboard reads the fee as the gap between the quoted value and
  the USD amount actually settled, measures realized and unrealized results before fees, and reports the fees once as an expense.
- The results are a reconstructed operational view. Data-source availability, history limits, and reconciliation differences can affect the
  reported figures and are surfaced where the current journey supports them.

## Lifecycle

```mermaid
flowchart LR
    Admin[Administrator signs in] --> Guard{Administrator role?}
    Guard -->|No| Denied[Login or access denied]
    Guard -->|Yes| Accounting[Open Polymarket accounting]
    Accounting --> Address[Enter or open a wallet address]
    Address --> Valid{Valid address?}
    Valid -->|No| NoQuery[No data-source query]
    Valid -->|Yes| Sources[Fetch activities, positions, P&L, and transfers]
    Sources --> Primary{Primary data available?}
    Primary -->|No| Failed[Report data-load failure]
    Primary -->|Yes| Reconstruct[Reconstruct ledger and statements]
    Reconstruct --> Truncated{Transfer history truncated?}
    Truncated -->|Yes| Warning[Warn that cash totals may be incomplete]
    Truncated -->|No| Summary[Review summary and reconciliation]
    Warning --> Summary
    Summary --> Statements[Review income and balance sheet]
    Summary --> Ledger[Filter or export general ledger]
    Summary --> Positions[Inspect positions]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Platform administrator"]
  subgraph module["Module use cases"]
    uc0(["Access and select a public wallet<br/>US-POLY-ACCOUNTING-001 · 🚧 In Progress"])
    uc1(["Reconstruct and reconcile a wallet summary<br/>US-POLY-ACCOUNTING-002 · 🚧 In Progress"])
    uc2(["Review reconstructed financial statements<br/>US-POLY-ACCOUNTING-003 · 🧪 Validation"])
    uc3(["Investigate and export the activity ledger<br/>US-POLY-ACCOUNTING-004 · 🧪 Validation"])
    uc4(["Inspect Polymarket positions<br/>US-POLY-ACCOUNTING-005 · 🧪 Validation"])
  end
  actor0 --- uc0
  actor0 --- uc1
  actor0 --- uc2
  actor0 --- uc3
  actor0 --- uc4
```

## Status Overview

| User Story                                                                                   | Feature                                    | Actor                  | Status         | Intended Scope |
| -------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------- | -------------- | -------------- |
| [US-POLY-ACCOUNTING-001](#us-poly-accounting-001-access-and-select-a-public-wallet)          | Access and select a public wallet          | Platform administrator | 🚧 In Progress | Not assessed   |
| [US-POLY-ACCOUNTING-002](#us-poly-accounting-002-reconstruct-and-reconcile-a-wallet-summary) | Reconstruct and reconcile a wallet summary | Platform administrator | 🚧 In Progress | Not assessed   |
| [US-POLY-ACCOUNTING-003](#us-poly-accounting-003-review-reconstructed-financial-statements)  | Review reconstructed financial statements  | Platform administrator | 🧪 Validation  | Not assessed   |
| [US-POLY-ACCOUNTING-004](#us-poly-accounting-004-investigate-and-export-the-activity-ledger) | Investigate and export the activity ledger | Platform administrator | 🧪 Validation  | Not assessed   |
| [US-POLY-ACCOUNTING-005](#us-poly-accounting-005-inspect-polymarket-positions)               | Inspect Polymarket positions               | Platform administrator | 🧪 Validation  | Not assessed   |

## Test Coverage Overview

Coverage targets compare each criterion with its required representative evidence. Static references are not a current passing run; the
generated coverage report and CI retain file-level and execution evidence. Known assertion gaps remain insufficient even when a static
reference has the expected layer label.

| User Story             | Main Journey | Coverage Target | Gaps                                         |
| ---------------------- | ------------ | --------------- | -------------------------------------------- |
| US-POLY-ACCOUNTING-001 | ⬜ Planned   | 🔎 Not assessed | Assertions and boundaries require assessment |
| US-POLY-ACCOUNTING-002 | ⬜ Planned   | 🔎 Not assessed | Assertions and boundaries require assessment |
| US-POLY-ACCOUNTING-003 | ⬜ Planned   | 🔎 Not assessed | Assertions and boundaries require assessment |
| US-POLY-ACCOUNTING-004 | ⬜ Planned   | 🔎 Not assessed | Assertions and boundaries require assessment |
| US-POLY-ACCOUNTING-005 | ⬜ Planned   | 🔎 Not assessed | Assertions and boundaries require assessment |

Proof obligations use the [shared proof-strategy registry](../../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-POLY-ACCOUNTING-001: Access and Select a Public Wallet

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-POLY-ACCOUNTING-001: Access and Select a Public Wallet

**As a** platform administrator\
**I want to** open the Polymarket accounting capability and select a public wallet\
**So that** I can begin an operational analysis of that wallet's activity

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-POLY-ACCOUNTING-001-01` An authenticated administrator or super administrator can open Polymarket accounting.
- [x] `AC-US-POLY-ACCOUNTING-001-02` An administrator can enter a valid wallet address and load its accounting analysis.
- [x] `AC-US-POLY-ACCOUNTING-001-03` A valid wallet address is represented in the route query, enabling a separate browser tab to analyze a
      different address.

##### Business Rules

- [x] `AC-US-POLY-ACCOUNTING-001-04` Dashboard authentication and administrator-role authorization are enforced before the journey is
      entered.
- [x] `AC-US-POLY-ACCOUNTING-001-05` The journey reads any valid public wallet address; it does not require the address to be owned by, or
      linked to, the administrator, a portal user, or a company.
- [x] `AC-US-POLY-ACCOUNTING-001-06` An empty or invalid address does not start upstream accounting queries.

##### Edge & Error Cases

- [x] `AC-US-POLY-ACCOUNTING-001-07` An administrator who has not supplied an address is prompted to enter one before the statement views
      have data to show.
- [ ] `AC-US-POLY-ACCOUNTING-001-08` An invalid non-empty address produces a clear validation outcome instead of rendering empty
      reconstructed figures.
- [x] `AC-US-POLY-ACCOUNTING-001-09` A valid address can be opened on its Polymarket profile for a direct source comparison.

#### Test Coverage

| Acceptance Criterion           | Proof Strategy      | Current Evidence | Status        |
| ------------------------------ | ------------------- | ---------------- | ------------- |
| `AC-US-POLY-ACCOUNTING-001-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-001-09` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** Dashboard authentication and administrator roles

## FEAT-POLY-ACCOUNTING-002: Reconstruct and Reconcile a Wallet Summary

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-POLY-ACCOUNTING-002: Reconstruct and Reconcile a Wallet Summary

**As a** platform administrator\
**I want to** review a reconstructed wallet summary and its accounting checks\
**So that** I can understand capital, returns, and data-quality exceptions before investigating details

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-POLY-ACCOUNTING-002-01` The analysis combines wallet activity, positions, and on-chain USD-token transfers into deposits,
      withdrawals, cash, returns, rewards, fees, and position values.
- [x] `AC-US-POLY-ACCOUNTING-002-02` The summary exposes accounting identities for cash, capital, balance sheet, cost basis, P&L, lot
      tracking, trial balance, and statement consistency.
- [x] `AC-US-POLY-ACCOUNTING-002-03` The all-time profile P&L is used when available and the reconstructed summary remains available when
      that best-effort feed fails.
- [x] `AC-US-POLY-ACCOUNTING-002-04` An administrator can refresh all source feeds for the selected wallet.

##### Business Rules

- [x] `AC-US-POLY-ACCOUNTING-002-05` Transfers sharing a transaction hash with a Polymarket activity are reconciled as a single settlement
      instead of being counted as an external deposit or withdrawal.
- [x] `AC-US-POLY-ACCOUNTING-002-06` A difference between the on-chain settlement and activity cash flow is represented as a reconciliation
      adjustment rather than being silently discarded.
- [x] `AC-US-POLY-ACCOUNTING-002-07` When the transfer-history source reaches its safety limit, the journey warns that deposit and
      withdrawal totals may be incomplete.
- [x] `AC-US-POLY-ACCOUNTING-002-11` A deposit or withdrawal whose transaction moves several stablecoin transfers, such as a pUSD withdrawal
      paid out through the USDC.e vault, counts once, for the wallet's net movement in that transaction.

##### Edge & Error Cases

- [x] `AC-US-POLY-ACCOUNTING-002-08` A failure of activity, position, or transfer data is reported as an accounting data-load failure.
- [x] `AC-US-POLY-ACCOUNTING-002-12` The summary and its accounting identities appear only once the activity, position and transfer sources
      have all loaded, so a source still loading never shows as a reconciliation gap.
- [ ] `AC-US-POLY-ACCOUNTING-002-09` The journey reports when the activity or position history reaches its 10,000-row client fetch limit
      instead of presenting the partial history as complete.
- [ ] `AC-US-POLY-ACCOUNTING-002-10` When a summary is viewed as of a past date, its accounting-identity checks use the same historical
      snapshot rather than current all-time aggregates.

#### Test Coverage

| Acceptance Criterion           | Proof Strategy      | Current Evidence | Status        |
| ------------------------------ | ------------------- | ---------------- | ------------- |
| `AC-US-POLY-ACCOUNTING-002-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-09` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-10` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-11` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-002-12` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** US-POLY-ACCOUNTING-001 and availability of the external activity, position, profile, and transfer sources

## FEAT-POLY-ACCOUNTING-003: Review Reconstructed Financial Statements

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-POLY-ACCOUNTING-003: Review Reconstructed Financial Statements

**As a** platform administrator\
**I want to** review the reconstructed income statement and balance sheet for a reporting date or period\
**So that** I can assess realized performance, open exposure, and the accounting position

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-POLY-ACCOUNTING-003-01` An administrator can review realized wins, losses, rewards, net income, and comprehensive income for a
      selected reporting period.
- [x] `AC-US-POLY-ACCOUNTING-003-02` The income statement derives realized results by replaying activity with weighted-average-cost lot
      accounting, including resolved worthless positions that have no redemption transaction.
- [x] `AC-US-POLY-ACCOUNTING-003-03` An administrator can review a balance sheet with cash, open contracts at cost, owner capital, retained
      earnings, and the balance identity.
- [x] `AC-US-POLY-ACCOUNTING-003-04` An administrator can select a historical reporting date for the summary and balance sheet.

##### Business Rules

- [x] `AC-US-POLY-ACCOUNTING-003-05` Historical snapshots carry open contracts at cost; current market value, unrealized P&L, and the
      profile P&L are unavailable for a historical date.
- [x] `AC-US-POLY-ACCOUNTING-003-06` The balance sheet records no liabilities for the reconstructed Polymarket wallet and checks that assets
      equal liabilities plus equity.
- [x] `AC-US-POLY-ACCOUNTING-003-07` The income statement distinguishes realized income from unrealized changes on open positions.
- [x] `AC-US-POLY-ACCOUNTING-003-11` The income statement reports the trading fees paid on the period's buys and sells as an expense.
      Realized wins and losses exclude those fees, so each fee reduces net income once.
- [x] `AC-US-POLY-ACCOUNTING-003-12` A split adds one share of each outcome of its market to the lot accounting, each at half the split's
      cost, and a merge disposes of one share of each outcome at its weighted average cost, even though the activity rows name only the
      market. A split undone by a merge leaves no open contract and no realized result.

##### Edge & Error Cases

- [x] `AC-US-POLY-ACCOUNTING-003-08` A period without matching activity reports zero realized results and no trade rows.
- [x] `AC-US-POLY-ACCOUNTING-003-09` When Polymarket-reported realized P&L differs from the reconstructed lot result, the statement exposes
      the reconciliation difference.
- [x] `AC-US-POLY-ACCOUNTING-003-10` Missing live position pricing does not cause a historical snapshot to use today's price retroactively.

#### Test Coverage

| Acceptance Criterion           | Proof Strategy      | Current Evidence | Status        |
| ------------------------------ | ------------------- | ---------------- | ------------- |
| `AC-US-POLY-ACCOUNTING-003-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-09` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-10` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-003-11` | `PS-DASHBOARD-UNIT` | DASHBOARD-UNIT   | ✅ Met        |
| `AC-US-POLY-ACCOUNTING-003-12` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** US-POLY-ACCOUNTING-002

## FEAT-POLY-ACCOUNTING-004: Investigate and Export the Activity Ledger

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-POLY-ACCOUNTING-004: Investigate and Export the Activity Ledger

**As a** platform administrator\
**I want to** investigate and export the reconstructed general ledger\
**So that** I can trace the wallet's accounting entries and share a filtered audit record

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-POLY-ACCOUNTING-004-01` The ledger exposes dated activity and corresponding debit and credit lines for deposits, withdrawals,
      trades, settlements, rewards, and other reconstructed categories.
- [x] `AC-US-POLY-ACCOUNTING-004-02` An administrator can constrain the ledger by reporting period, categories, text search, and page size,
      then navigate the resulting pages.
- [x] `AC-US-POLY-ACCOUNTING-004-03` An administrator can choose visible ledger columns without changing the underlying accounting entries.
- [x] `AC-US-POLY-ACCOUNTING-004-04` An administrator can export the currently filtered ledger rows as CSV.
- [x] `AC-US-POLY-ACCOUNTING-004-05` The trial balance reports total debits, total credits, and whether they balance for the selected
      period.

##### Business Rules

- [x] `AC-US-POLY-ACCOUNTING-004-06` A search match on any journal line retains the complete activity bundle for that entry, rather than
      presenting an isolated line without its corresponding posting.
- [x] `AC-US-POLY-ACCOUNTING-004-07` Ledger pagination is tied to the current route so the selected page and page size can be shared and
      reloaded.
- [x] `AC-US-POLY-ACCOUNTING-004-08` An on-chain transfer and Polymarket activity remain distinguishable sources in the ledger.

##### Edge & Error Cases

- [x] `AC-US-POLY-ACCOUNTING-004-09` A filter combination with no matching entries produces an empty result rather than stale prior entries.
- [x] `AC-US-POLY-ACCOUNTING-004-10` Clearing all categories produces no ledger rows until a category is selected again.
- [x] `AC-US-POLY-ACCOUNTING-004-11` A missing market link or transaction hash does not prevent the corresponding ledger entry from being
      reviewed or exported.

#### Test Coverage

| Acceptance Criterion           | Proof Strategy      | Current Evidence | Status        |
| ------------------------------ | ------------------- | ---------------- | ------------- |
| `AC-US-POLY-ACCOUNTING-004-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-09` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-10` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-004-11` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** US-POLY-ACCOUNTING-002

## FEAT-POLY-ACCOUNTING-005: Inspect Polymarket Positions

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-POLY-ACCOUNTING-005: Inspect Polymarket Positions

**As a** platform administrator\
**I want to** inspect the selected wallet's Polymarket positions\
**So that** I can relate open and closed exposure to the reconstructed accounting results

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-POLY-ACCOUNTING-005-01` An administrator can inspect every loaded position's market, outcome, shares, average and current
      price, cost basis, current value, unrealized P&L, and realized P&L.
- [x] `AC-US-POLY-ACCOUNTING-005-02` The position feed includes zero-size closed positions as well as current exposure for accounting
      purposes.
- [x] `AC-US-POLY-ACCOUNTING-005-03` An administrator can search positions, paginate the matching result, and open a linked market when a
      market reference is available.

##### Business Rules

- [x] `AC-US-POLY-ACCOUNTING-005-04` Position values and P&L are supplied by the current Polymarket position feed, not inferred from the
      dashboard's presentation state.
- [x] `AC-US-POLY-ACCOUNTING-005-05` Changing a position search resets its pagination to the first matching page.

##### Edge & Error Cases

- [x] `AC-US-POLY-ACCOUNTING-005-06` A wallet with no loaded positions reports an empty position result.
- [x] `AC-US-POLY-ACCOUNTING-005-07` A position without a market reference remains reviewable without an external link.
- [x] `AC-US-POLY-ACCOUNTING-005-08` A failed position source is reported by the accounting journey rather than presented as a successful
      empty portfolio.

#### Test Coverage

| Acceptance Criterion           | Proof Strategy      | Current Evidence | Status        |
| ------------------------------ | ------------------- | ---------------- | ------------- |
| `AC-US-POLY-ACCOUNTING-005-01` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-02` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-03` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-04` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-05` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-06` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-07` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-POLY-ACCOUNTING-005-08` | `PS-DASHBOARD-UNIT` | Not assessed     | 🔎 Unverified |

**Dependencies:** US-POLY-ACCOUNTING-002

## Known Gaps

- An invalid non-empty wallet address starts no query but lacks an explicit validation error; statement components can instead render empty
  reconstructed values (`US-POLY-ACCOUNTING-001`).
- Activity and position fetches follow the Polymarket Data API v2 cursor to the last page, so the former 10,000-row client limit no longer
  applies and `AC-US-POLY-ACCOUNTING-002-09` needs re-specification. A very long history now costs many sequential requests instead of being
  cut short (`US-POLY-ACCOUNTING-002`).
- The analysis reads the address exactly as entered. A Polymarket login wallet returns no activity or positions because Polymarket holds
  them on the linked proxy wallet shown on the Portfolio page (`US-POLY-ACCOUNTING-001`).
- On-chain cash counts every token whose symbol contains "USD", so test tokens and look-alike scam tokens can inflate deposits, withdrawals
  and cash (`US-POLY-ACCOUNTING-002`).
- The profile P&L uses daily points, so the latest value can lag the live position P&L by up to one day (`US-POLY-ACCOUNTING-002`).
- The Summary's historical date selector does not scope the adjacent Accounting Identities card, which continues to use current all-time
  aggregates (`US-POLY-ACCOUNTING-002`).
- Summary and Balance Sheet have separate historical date selectors; `AC-US-POLY-ACCOUNTING-003-04` must not be read as one shared date
  setting. A source failure can show an alert while the Positions panel still says no positions were found, so `005-08` does not yet
  distinguish failure from a successful empty portfolio consistently.
- The dashboard page and table tests exercise selected wallet, source-failure, statement and ledger interactions with simulated sources.
  Their coverage is not exhaustive, and they do not establish an integrated browser journey or human validation against representative
  wallets.

## Implementation Evidence

**Implementation evidence reviewed against:** `c01affa2bd13fdad4bc548d5ede8cf39f8d054e0`

- [Dashboard navigation](../../../../dashboard/app/layouts/default.vue),
  [administrator route guard](../../../../dashboard/app/middleware/auth.global.ts), and
  [Polymarket accounting page](../../../../dashboard/app/pages/accounting.vue)
- [Accounting page tests](../../../../dashboard/test/accountingPage.spec.ts) and
  [accounting table tests](../../../../dashboard/test/accountingTables.spec.ts)
- [Wallet-address state](../../../../dashboard/app/composables/useWalletAddress.ts),
  [accounting orchestration](../../../../dashboard/app/composables/useAccounting.ts), and
  [source queries](../../../../dashboard/app/queries/polymarket.queries.ts)
- [Polymarket activity, positions, and P&L client](../../../../dashboard/app/api/polymarket.ts),
  [server-side transfer route](../../../../dashboard/server/api/polygonscan/transfers.get.ts), and
  [transfer-history pagination](../../../../dashboard/server/utils/etherscan.ts)
- [Ledger reconstruction](../../../../dashboard/app/utils/accounting.ts),
  [lot accounting](../../../../dashboard/app/utils/incomeStatement.ts), [trading fees](../../../../dashboard/app/utils/tradingFees.ts),
  [balance-sheet reconstruction](../../../../dashboard/app/utils/balanceSheet.ts),
  [general-ledger reconstruction](../../../../dashboard/app/utils/generalLedger.ts), and
  [CSV ledger serialization](../../../../dashboard/app/utils/mergedLedger.ts)
- [Summary](../../../../dashboard/app/components/accounting/AccountingSummary.vue),
  [accounting identities](../../../../dashboard/app/components/accounting/AccountingIdentitiesCard.vue),
  [income statement](../../../../dashboard/app/components/accounting/AccountingIncomeStatement.vue),
  [balance sheet](../../../../dashboard/app/components/accounting/AccountingBalanceSheet.vue),
  [activity ledger](../../../../dashboard/app/components/accounting/AccountingLedger.vue), and
  [positions](../../../../dashboard/app/components/accounting/AccountingPositions.vue)

## Related Documentation

- [Backoffice Feature Inventory](../README.md)
- [Product Feature Inventory](../../README.md)
- [Accounting](../../accounting/README.md)

_[← Back to feature inventory](../../README.md)_
