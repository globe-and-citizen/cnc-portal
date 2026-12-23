# Accounting Read Model

**Scope:** The client-side read model that turns company contract and portal feeds into typed source evidence and a validated double-entry
journal, including the persisted counter-account assignments it consumes. Accounting report projections consume that journal on demand. This
model does not create or persist manual journal entries.

**Last verified:** 2026-11-08

## Target Product Contract

The [direct movement policy](../../features/accounting/direct-movement-policy.md) and canonical
[US-ACCT-007–010](../../features/accounting/README.md#us-acct-007-review-direct-treasury-movements) define the next product boundary across
all verified company-held contracts. They require shared, incrementally synchronized evidence; stable movement identity across domain
histories and books; owner classification of eligible receipts; and reconciliation of asset quantities at a common block. Auxiliary holdings
retain a distinct deployment account and explicit spendability restrictions. Shared infrastructure is not automatically company custody. The
policy inventory records the inspected receivers and missing consumers.

These requirements are not implemented by the client-side runtime described below. In particular, `toJournalEntrySources` consumes
`rawContractTokenTransfers` only for an incoming Bank transfer from outside the company that no Bank event accounts for, booked as
`UC-BANK-02`; eventless Bank outflows are not booked; Payroll and Expense eventless wallet receipts are missing; their deposit mappers
assume internal funding; and Investor, Router, Campaign, Vesting, and governance holdings lack complete direct-movement discovery. Resolving
an unknown source to an unresolved Bank account does not establish an internal transfer.

The target shared backend snapshot must retain per-deployment and asset coverage, last verified block, source movement evidence,
classification audit, and revision/completeness state. Domain views and every Accounting projection consume the same verified journal
version. A requested sync discovers off-platform transfers; notification alone does not. Native evidence unavailable from the selected
provider remains an explicit gap. Detailed provider, storage, and delivery choices belong to the bounded implementation work under
[#2878](https://github.com/globe-and-citizen/cnc-portal/issues/2878); this product-definition change selects no new provider or runtime API.

## Consumers

- The [Accounting feature](../../features/accounting/README.md) uses this read model for its consolidated books, reports, drill-downs, and
  exports.
- The [six-question Accounting guide](../../features/accounting/accounting-model.md) projects the runtime rules into a business-level
  explanation and links back here for technical detail.
- [AccountingPage](../../../app/src/components/sections/AccountingView/AccountingPage.vue) is the persistent parent route that resolves one
  shared result for every nested report route. Reports require that accounting context instead of constructing another journal.

## Runtime Model

```mermaid
flowchart LR
    route[Accounting parent route] --> page[AccountingPage]
    page --> context[Shared accounting context]
    page --> dataLayer[useCNCAccounting]
    page --> gate{Source registry ready?}
    gate -->|Yes| outlet[Nested report RouterView]
    gate -->|No| diagnosticsUi[Loading or incomplete evidence notice]
    dataLayer --> history[Officer and contract history]
    dataLayer --> feeds[On-chain, Safe, and portal feeds]
    dataLayer --> assignments[Journal account assignment API]
    history --> input[CncAccountingInput]
    feeds --> input
    assignments --> input
    input --> mapped[Pure JournalEntryDraft mapping]
    mapped --> rateTargets[Asset and UTC date targets]
    rateTargets --> rateCache[Immutable historical rate cache]
    rateCache --> valued[Rate-stamped drafts]
    mapped --> valued
    valued --> evidence[Transaction and receipt evidence]
    evidence --> assembly[Reconcile, resolve, and validate once]
    assembly --> journal[JournalEntry collection]
    feeds --> sourceStatus[Reactive source states]
    sourceStatus --> gate
    assembly --> diagnostics[Typed reconciliation diagnostics]
    journal --> context
    diagnostics --> context
    outlet --> reports[Accounting reports and drill-downs]
    context --> reports
    context --> exports[Accounting exports]
```

`useCNCAccounting` calls the on-chain, Safe, and portal queries directly and owns their reactive state. It exposes only the journal, a
grouped status, and a refresh operation. Pure [generation resolution](../../../app/src/utils/accounting/contractGenerations.ts) owns
contract grouping, current-generation preference, and scan boundaries. `buildAccountingContractGenerations` retains every Officer deployment
and current contracts absent from its history; `flattenAccountingGenerationContracts` shapes their deployment identities;
`buildContractEventScanTargets` pairs each selected address with its own deployment block; `findPreferredCurrentContractAddress` selects the
current address by the caller's contract-type preference for live reads. Missing deployment blocks leave the scan fallback to the log
reader, and flattened administrative fields do not supply permission evidence;
[source-status utilities](../../../app/src/utils/accounting/sourceStatus.ts) own source definitions and availability projection. The
composables own computed dependencies and query orchestration. `useAccountingStatus` projects each applicable source into `loading`,
`ready`, `partial`, or `failed`; a source that does not apply is `not-applicable`. A fatal company failure takes precedence, then loading,
then partial evidence. Contract event feeds retain their domain events and completeness gaps together as `{ events, gaps, timestampGaps }`
in the standard TanStack query `data`. Only `ready` mounts the nested reports, so a balanced subset cannot be mistaken for final books.
Typed diagnostics identify source errors, contract-scan gaps, unavailable block timestamps, orphan fees, receipt failures, unavailable
rates, and asset classification or basis gaps. The parent Accounting route remains mounted while its report child changes, so the shared
context prevents those reports from independently fetching and assembling the same books. The team workspace gives that route owner a stable
key within one team and a new key when the team identifier changes. Its three pure runtime stages are
`buildCncJournalEntryDrafts(CncAccountingInput)`, `applyHistoricalRates(drafts, rateOfRecord)`, and
`assembleWithAccountEvidence(drafts, deploymentAccounts, evidence, accountAssignments)`, which returns the journal and reconciliation
diagnostics without Vue or network I/O.

Community Credit offer IDs and lifecycle balances are scoped by FixedReturn contract address because IDs restart after redeployment. The
creation event supplies each generation's token and fixed-return basis points; Accounting does not borrow current-contract terms for old
rounds. SHER multiplier-change events from every known SafeDepositRouter generation feed the date-ordered valuation timeline.

The actual-transfer Safe query remains disabled until the reactive company Safe address resolves. Once enabled, the address is
checksum-normalized before it enters the query key or Transaction Service request. The query follows the service's `next` links to
exhaustion before publishing its array to Accounting. The configured `limit` controls the request page size rather than the total history
returned. A later-page failure rejects the whole query instead of publishing a silently partial Safe history.

Contract logs do not carry timestamps. `eventsViaLogs` resolves every distinct mined block through the shared TanStack Query client, keyed
by network and block number with infinite staleness and garbage-collection time because a mined block is immutable. Concurrent event feeds
and later refetches therefore share one block read. A failed block read or a decoded log without a block number does not receive a synthetic
timestamp: the event is withheld and emitted as a typed source diagnostic, which keeps the Accounting route out of `ready`.

The provisional draft feed derives one unique non-pegged asset target per required UTC transaction date. The
[Accounting data layer](../../../app/src/composables/accounting/useCNCAccounting.ts) uses pure utilities to resolve configured coin
identities and verified Polygon contract metadata, then consumes the independent raw snapshot queries in `coingecko.queries.ts` directly.
Each snapshot uses an atomic `coinId + date + USD` identity and the once preset: successful data stays fresh without polling, and unused
cache entries are retained for the lifetime of the query client. Concurrent consumers and later refreshes reuse successful snapshots. Pure
response interpretation retains the existing six-decimal rate precision; malformed or missing prices stay explicit valuation gaps. Explicit
Accounting refresh retries failed provider queries without refetching successful dates. It never falls back to the current market price.
Stablecoins retain their one-dollar peg, and SHER remains under its separate multiplier realization policy.

Safe transfer histories refresh approximately every minute and when the tab regains focus, like the Safe balance, while retaining complete
pagination and stable transfer identities. CoinGecko queries use ordinary Axios/TanStack observers calling the CNC backend, with
cancellation and no automatic retries. The backend's [shared Redis market cache](../market-data-cache/README.md) preserves raw responses,
coordinates misses and provider admission, and shares a 429 cooldown while continuing to serve valid cache hits. Distinct historical dates
keep independent error states. Historical errors recover on explicit refresh rather than automatic polling. Current supported-token prices
retain the moderate preset and five-minute polling; verified contract identities and recovered token metadata use the once preset with
24-hour retention. Safe Transaction Service reads use direct Axios requests, apply the bounded Safe-specific retry policy, and expose
independent errors without a shared request queue or provider-wide cooldown. Their unused history cache inherits the moderate preset's
two-minute retention. Production GETs use the optional configured API key through Axios. Complete pagination and stable transfer identities
are preserved; metadata recovery shares the observer's TanStack client and copies enriched rows without mutating provider objects. Source
inclusion, exchange classification, precision and rate-of-record policy remain unchanged. A failed later Safe page never publishes a partial
replacement feed. See [Client Data Access](../client-data-access/README.md#browser-request-coordination) for the browser and shared-backend
boundaries.

Each contract-event query is also keyed by its normalized generation targets: lowercase address plus effective deployment `fromBlock`,
sorted independently of API order. A later or asynchronously resolved boundary therefore selects a distinct history range. Duplicate
addresses retain the earliest boundary so no known portion of that deployment's history is hidden.

Investor history still scans both `InvestorV1` and current `Investor` deployments. Live SHER identity is separate from that historical
collection: the current `Investor` address always takes precedence when both types exist in the current contract set, regardless of API
ordering, and `InvestorV1` is used only when no current `Investor` exists.

### Safe assets and exchanges

Safe queries retain provider movements without local contract exclusions. The Safe source mapper then ignores a movement whose contract is
neither a CNC token nor marked `trusted` by the Transaction Service, before exchange matching, mapping and historical-rate target
construction. A fake token sent to the Safe therefore creates no entry and no completeness gap. See
[provider filtering](../client-data-access/README.md#safe-provider-filtering). Existing exchange classification, missing-metadata and
historical-valuation rules apply to every retained movement. Executable evidence:
[Safe pagination and metadata unit tests](../../../app/src/queries/__tests__/safe.queries.spec.ts) and
[Safe source-mapping tests](../../../app/src/utils/accounting/__tests__/safe.spec.ts).

The authoritative Safe source is `/transfers/`, paginated to exhaustion, deduplicated by service `transferId`, and refreshed approximately
every minute and on window focus, together with the Safe balance. It includes real ERC-20 `transferFrom` settlements that cannot be inferred
from the Safe multisig call's top-level calldata. Missing token metadata is read from its contract when possible. Metadata must match the
transfer's contract address; unsupported or absent decimals retain raw movements with a completeness diagnostic. The exact monetary layer
currently supports token precision from zero through 18 decimals. A larger precision remains unavailable rather than being silently rounded
or interpreted as native.

Safe provider reads retry temporary 408, 425, 429, server and network failures up to three times at fixed intervals. Rate-limit recovery
respects `Retry-After`; cancellation, other client errors, malformed responses and an explicit monthly-quota-exceeded response do not retry
automatically. A failed history read still rejects the entire replacement, preserving previously cached complete history. A 404 is never
retried; Gateway holdings also stop polling while they answer 404, and Safe information keeps its five-minute refresh. Neither changes
journal classification or historical valuation.

Dynamic assets carry an `erc20:<chainId>:<contractAddress>` identity and per-movement metadata. The fixed CNC payment allowlist is
unchanged. Contract-address market discovery on Polygon resolves the provider coin identity before historical snapshots are requested. Local
and test-network assets retain their own identities and cannot borrow Polygon market evidence. Missing market coverage or rate limits remain
retryable gaps; current prices are used only in the Safe portfolio and in the Safe swap P&L that `Swap P&L` carries (below).

`SAFE-SWAP` matches opposing different-asset movements with the same transaction and external counterparty. Complex or unmatched multi-asset
operations are flagged for classification instead of treating their receipts as service revenue. A mint of a token the Safe sends in the
same transaction is the interest a yield-bearing token such as an Aave aToken accrued: it is booked to `Interest Income` (`INTEREST-IN`)
and, as a non-exchange receipt of the operation, enters the carrying basis before the exchange. The Safe swap P&L keeps that mint out of the
swap's legs (`splitAccruedInterest`) so the overview figure `Swap P&L` carries holds no interest. Other token mints in the same transaction
are retained separately in `Unclassified Receipts`; their economic nature is not inferred from mint evidence alone.

Journal finalization replays the full Safe history using weighted-average carrying basis. Outgoing exchange lines remove the evidenced
carrying amount. A fee CoW Protocol reports for the Safe's own fulfilled order in the swap transaction rides on the sold leg
(`feeRawAmount`) and is booked as `Transaction Fee Expense` at the carrying value of the part it took. When the sold token has several
outgoing transfers, they consume that reported fee in sequence, capped at the total sold; a smaller first transfer never drops the
remainder. Acquired assets carry the rest, the price actually paid, split exactly across their legs by quantity; no historical market rate
is requested for a swap. Each exchange line's displayed unit rate is its carrying amount per unit, unless that rate exceeds the six-decimal
range; exact carrying amounts avoid rate-rounding residues. When every received leg is a USD stablecoin, each keeps its $1.00 face value
instead, which realizes its difference from the price paid. Missing acquisition history produces zero-valued movement evidence and a partial
status, never an invented basis.

A realized result is posted as a USD-only `Swap P&L` line in the exchange's operation. Before assembly, the data layer attaches to the
default Safe's swap legs (`swapPnl`) each swap's change to the Safe overview's average-cost P&L, from the same composable the overview uses:
what the swap received against what it gave up, both at today's price, fee left out, so the swaps add up to the overview's P&L even once a
token received in one swap is given up in a later one. The exchange's `Swap P&L` line then books that figure, and a
`Safe Market Value Adjustment` line in the same operation books the part the cash legs do not carry, so `Cash — Safe` and its carrying basis
keep the price paid while `Swap P&L` totals the overview figure. A swap the overview does not value, such as a previous Safe's, keeps only
its realized result. The composable waits for fee lookups and keeps its last settled value while sources reload or a refresh fails for the
same Safe. Changing or clearing the Safe discards that settled report; reports wait for its first answer, and a read failure or an unpriced
asset makes Accounting partial. A Gateway balances 404 is not a read failure: no Safe exists at the address, so the report is empty and the
reports are not withheld. A prior non-exchange payment depleted at a different transaction-price valuation invalidates later automatic swap
basis; other payment rules remain unchanged. Reports wait for the order lookups to settle, so no report or export is shown without a fee
that is still loading; a missing or failed lookup never makes Accounting partial, and the fee then stays inside the acquired asset's price.
Network/DEX fees are not inferred. Cross-transaction swap intents and arbitrary DeFi operations require additional protocol evidence and
remain a boundary of automatic classification.

The read-only Safe holdings use the Safe Client Gateway balance response for current wallet valuation. A nonzero supported holding with a
missing, nonpositive, or nonfinite USD price keeps the total incomplete, just as unavailable discovered valuations do. A confirmed zero
holding does not require a price. These current-price completeness checks do not change historical journal valuation. Optional
contract-matched logo metadata is display-only. Safe holdings use compact amount labels while preserving the exact quantity for inspection;
the rounding and logo metadata do not alter source movements, accounting classification, carrying values, or historical rates.

Company summaries share the Gateway balance observers and read the known provider fiat total independently of holdings completeness. Price
and value details preserve provider precision behind rounded table labels; these summary and display adapters do not change journal
valuation.

Implementation: [asset identity](../../../app/src/utils/tokens/assets.ts),
[exchange carrying-value replay](../../../app/src/utils/accounting/safeExchanges.ts),
[Safe swap P&L attachment](../../../app/src/utils/accounting/safeSwapPnl.ts) and its
[data-layer adapter](../../../app/src/composables/accounting/useSafeSwapPnlEvidence.ts) of the
[shared P&L source](../../../app/src/composables/safe/useSafeSwapPnl.ts), consumed by the
[Accounting data layer](../../../app/src/composables/accounting/useCNCAccounting.ts),
[contract market discovery](../../../app/src/queries/coingecko.queries.ts),
[Safe Client balances](../../../app/src/queries/safeClient.queries.ts), [Safe movement queries](../../../app/src/queries/safe.queries.ts),
and [exchange regression tests](../../../app/src/utils/accounting/__tests__/safeExchanges.spec.ts) and
[price-paid regressions](../../../app/src/utils/accounting/__tests__/safeExchanges.pricePaid.spec.ts).

Gateway balance responses are cached by Safe address, chain and fiat currency and show only returned balances, including zero balances. No
configured base-currency rows are inserted. Provider metadata and order are retained. The global token resolver continues to supply existing
Accounting identities and stablecoin valuation rules; the holdings correction does not remap journal entries or broaden payment allowlists.

### Runtime Export Boundary

The production assembly API exposes only the two stages the reactive read model calls: source-draft mapping and evidence-aware finalization.
Fixture constructors, empty-book conveniences, draft-assembly shortcuts, and implementation details of account, price, fee, and presentation
shaping stay private to their modules. Tests exercise the public stages through a test-only fixture helper; they do not add runtime APIs
solely for test construction. The General Ledger, Trial Balance, Summary, Income Statement, Balance Sheet, and their exports project the
validated `JournalEntry` collection. Account and statement drill-downs project the same collection: they select complete entries by a
concrete `Account` or an account family and compute a running balance only from the selected account's own lines.

The reactive view context exposes the journal, not the source-draft feed, account registry, or precomputed report objects. The Summary
export dialog counts the journal entries inside the Summary's selected period, counting monetary and memo-only operations once. Export
snapshots contain only the journal. The table and exporters share `LedgerRow` from the journal presenter and import their column definitions
directly from `ledgerColumns`. Each report surface calls one focused presenter with the canonical journal and its optional scope. For
example, Summary calls `presentSummary(journal, from, to)`, while the Trial Balance card and both export formats call
`presentTrial(journal, asOf)`. The Summary filters flows to its period and accumulates balances up to the period's end. Its report gives
every section that same period, and `balanceExportRows` gives both export formats the Balance Sheet's on-screen sections. Each Accounting
page saves its selected date under a key containing the team id.

The route provider annotates that journal with the company's
[transaction memos](../../features/accounting/README.md#us-acct-011-annotate-a-transaction-with-a-memo): `applyTransactionMemos` attaches
each saved memo to the entries of its lowercase transaction hash as `transactionMemo` and never changes a line. The journal presenter puts
the memo on the entry's first ledger row only. The General Ledger and drill-downs show it read-only as a line of the Activity column, while
both exports give it a Memo column of its own; the Memo choice in the column selector governs both. Saved General Ledger and drill-down
column choices use new storage keys so the memos appear once for every user.

### Source Mapping Boundaries

The mapper directory exposes one public mapping function per accounting domain. A mapper may consume several forms of evidence when they
produce the same domain postings; event names and fallback mechanisms do not create additional public mappers.

| Domain              | Public boundary              | Evidence owned by the boundary                                       |
| ------------------- | ---------------------------- | -------------------------------------------------------------------- |
| Bank                | `mapBankEvents`              | Deposits, transfers, and transaction-bound protocol fees             |
| Payroll             | `mapPayroll`                 | Weekly claim accruals and CashRemuneration settlements               |
| Expense             | `mapExpense`                 | Indexed payouts and the portal drawn-balance fallback                |
| Community Credit    | `mapFixedReturnEvents`       | Credit funding, lending, repayment, and refund events                |
| Investor            | `mapInvestorEvents`          | Share mints, dividends, and evidence that prevents backed-mint reuse |
| Vesting             | `mapVestingEvents`           | Grant, release, and stop events                                      |
| Safe                | `mapSafeTransfers`           | Incoming and outgoing Safe transfers                                 |
| Safe Deposit Router | `mapSafeDepositRouterEvents` | Investment deposits that mint SHER                                   |

The mapper barrel publishes only the journal-draft orchestrator and its grouped input type. Tests that exercise one domain import that
domain module directly. Context construction, credit timelines, expense periods, and the shared internal-transfer posting are support
modules rather than source mappers. Account assignments apply only after journal construction, so source mappers remain responsible for
evidence inference rather than owner decisions. SHER realization settlement runs after rate stamping and therefore lives at the Accounting
assembly level, outside the mapper directory. So does the pass just before it, which re-books the part of a direct SHER mint that pays no
owed wage against `Deferred SHER Compensation`.

## Treasury Boundary and Transfer Classification

```mermaid
flowchart LR
    external[External counterparties]
    feeCollector[CNC protocol FeeCollector]

    subgraph books[Company-owned pockets in one journal]
        safe[Each company Safe, shared across redeployments]

        subgraph archived[Archived Officer generation]
            oldBank[Bank G1]
            oldPayroll[Payroll G1]
            oldExpense[Expense G1]
        end

        subgraph current[Current Officer generation]
            bank[Bank G2]
            payroll[Payroll G2]
            expense[Expense G2]
        end
    end

    external --> safe
    external --> bank
    safe --> bank
    safe --> payroll
    safe --> expense
    bank --> safe
    bank --> payroll
    bank --> expense
    payroll --> bank
    expense --> bank
    oldPayroll -->|V1+ owner sweep| oldBank
    oldExpense -->|V1+ owner sweep| oldBank
    oldBank --> bank
    safe --> external
    bank --> external
    payroll --> external
    expense --> external
    bank -.-> feeCollector
    oldBank -.-> feeCollector
```

Every known Bank, Payroll, Expense, Credit, and Safe address participates in company-pocket classification. Bank, Payroll, Expense, Credit,
and Safe are deployment-scoped. A Safe survives Officer redeployments, but a company can register several Safes over time (every Safe row in
the team's `teamContracts`, disabled ones included), and each one is its own numbered `Cash — Safe` account. Every registered Safe's
transfer feed is read; a move between two company Safes is booked once, from the sending Safe, and a SafeDepositRouter deposit is booked in
the Safe whose feed holds its transaction. The router itself holds no balance and is never a `Cash — Safe` instance. A transfer whose source
and destination are both known company pockets is internal even when the addresses belong to different generations. The FeeCollector is
deliberately absent from the internal-address registry: its receipt is CNC protocol revenue, while the paying company's matched Bank
operation includes a `Transaction Fee Expense` line.

Safe history is adapted from incoming transfers plus successfully executed outgoing multisig transactions. The outgoing adapter recognizes
direct native value and Transaction Service calls decoded as ERC-20 `transfer(to, amount)`. It does not infer cash legs hidden inside
MultiSend, module, or custom calls.

## Contract Generation Lifecycle and Cash Recovery

```mermaid
flowchart TB
    request[Redeploy Officer] --> deploy[Deploy new Officer and contract suite]
    deploy --> register[Register address, deployment block, and timestamp]
    register --> previous[Previous Officer remains as an archived generation]
    register --> current[New Officer becomes the current generation]
    register --> shareholder[Run separate shareholder migration]
    shareholder -->|failure| recovery[Retry or explicitly skip for later recovery]

    previous --> balances[Old contracts retain their own balances]
    current --> fresh[New contracts have separate balances and addresses]
    previous --> safe[Company Safe remains unchanged]
    current --> safe

    balances --> sources[Old Payroll and Expense balances]
    balances --> oldBank[Old Bank balance]
    sources --> folder{Archived artifact generation}
    folder -->|V1 or later| sweepSources[Payroll and Expense ownerWithdrawAllToBank]
    sweepSources --> oldBank
    folder -->|V0 or V0.1| manualSources[Only wage claim and Expense budget payout paths remain]
    manualSources --> recipients[Authorized legacy recipients]
    oldBank --> bankTransfer[Bank transfer or transferToken]
    bankTransfer --> currentBank[Current-generation Bank]

    previous --> historicalScan[Accounting scans archived generation]
    current --> currentScan[Accounting scans current generation]
    safe --> safeScan[Accounting loads Safe once]
    historicalScan --> journal[Consolidated journal]
    currentScan --> journal
    safeScan --> journal
```

Redeployment changes the current Officer head but does not move treasury balances. `ownerWithdrawAllToBank` resolves the Bank through the
source contract's own Officer, so a V1-or-later Payroll or Expense sweep always lands in the Bank of that archived generation. Only the
subsequent Bank transfer targets the current Bank. V0 and V0.1 source contracts cannot gain the newer function because each generation uses
its own frozen beacon set. They have no generic source-to-Bank sweep: only their business-specific wage-claim and expense-budget payout
paths remain, while their Bank can still transfer its own balance. The ordinary Bank transfer may include its generation's protocol fee.

Cash recovery is operationally independent from Accounting history. Archived activity remains in the journal whether or not the balances
have been consolidated. Shareholder migration is also independent from treasury recovery: it can be retried or skipped after the new Officer
is registered, and it does not move Bank, Payroll, Expense, or Safe cash.

## Multi-Generation Source Assembly

```mermaid
flowchart LR
    team[Current company and contracts] --> officerHistory[Officer history endpoint]
    officerHistory --> generations[All Officer generations]
    generations --> targets[Targets by address and deployment fromBlock]
    team --> officerless[Safe and other Officer-less contracts added once]

    targets --> eventFeeds[Per-domain contract event feeds]
    officerless --> safeFeeds[Safe and router feeds]
    portal[Claims, expenses, and account assignments] --> input[CncAccountingInput]
    eventFeeds --> input
    safeFeeds --> input

    input --> drafts[Business mappers produce JournalEntryDraft evidence]
    blocks[Immutable block timestamps] --> drafts
    drafts --> rates[Apply transaction-date rates]
    rates --> receipts[Resolve required receipt transfer evidence]

    generations --> deploymentRegistry[Known deployment accounts]
    receipts --> finalizer[Reconcile mirrors, duplicates, and matched fees]
    deploymentRegistry --> finalizer
    portal --> finalizer
    finalizer --> accounts[Resolve AccountId per proven deployment]
    accounts --> validate[Create and validate complete balanced entries]
    validate --> journal[One canonical JournalEntry collection]

    eventFeeds --> status[Source registry and diagnostics]
    safeFeeds --> status
    portal --> status
    blocks --> status
    rates --> status
    receipts --> status
    status --> gate{All applicable evidence ready?}
    gate -->|Yes| reports[Expose journal to reports and exports]
    gate -->|No| withheld[Retain diagnostics and withhold reports]
```

Each contract type is queried across normalized generation targets keyed by lower-case address and effective `fromBlock`. Duplicate targets
retain the earliest known boundary. Officer-less contracts are added once rather than once per generation. When Officer history is absent,
the current contracts form one boundary-less fallback generation.

Finalization uses mapper-provided instances and unambiguous ERC-20 receipt directions to resolve deployment-specific `AccountId` values. It
never chooses a generation from activity order or current status. A failed scan for one target leaves other generations internally
assembled, records a typed gap, and keeps the report gate out of `ready`.

## Main Assembly Flow

```mermaid
flowchart LR
    input[CncAccountingInput] --> context[JournalEntrySources and MapperContext]
    context --> mapped[Mapped JournalEntryDraft evidence]
    mapped --> rateTargets[Asset and UTC date targets]
    rateTargets --> rateCache[Immutable historical rate cache]
    rateCache --> drafts[Rate-resolved JournalEntryDraft evidence]
    mapped --> drafts
    drafts --> receipts[Resolve required receipt evidence]
    receipts --> finalizer[finalizeJournalEntryDrafts]
    finalizer --> reconciliation[Reconcile fees and proven transaction mirrors]
    reconciliation --> registry[Resolve canonical Accounts]
    registry --> inferredJournal[Derive exact lines and validate JournalEntry once]
    assignments[Persisted account assignments] --> assignmentProjection[applyJournalAccountAssignments]
    inferredJournal --> assignmentProjection
    assignmentProjection --> journal[Validated assigned JournalEntry collection]
    journal --> ledgerPresenter[General Ledger presenter]
    journal --> summaryPresenter[Summary presenter]
    journal --> incomePresenter[Income Statement presenter]
    journal --> balancePresenter[Balance Sheet presenter]
    journal --> trialPresenter[Trial Balance presenter]
    ledgerPresenter --> generalLedgerUi[General Ledger UI and exports]
    summaryPresenter --> summaryUi[Summary UI and exports]
    incomePresenter --> incomeUi[Income Statement UI and exports]
    balancePresenter --> balanceUi[Balance Sheet UI and exports]
    trialPresenter --> trialUi[Trial Balance UI and exports]
    journal --> drilldowns[Account and statement drill-downs]
    journal --> assignmentView[Account Assignments projection]
```

`JournalEntryDraft` is typed source evidence, not a report model. It retains raw token quantity, rate, transaction identity, emitting
contract, and provisional account-family facts until one finalization boundary reconciles and resolves them. `JournalEntry` is the canonical
double-entry representation for every financial report and drill-down. The Balance Sheet starts from the Trial Balance rows, preserving each
concrete account in the assets, liabilities, and equity sections. Income and expense rows remain visible in a separate calculation and
contribute to one `Earnings to date` equity line; only explicit statement totals aggregate accounts.

## Account Domain Model

```mermaid
classDiagram
    class AccountFamily {
        +id
        +name
        +accountClass
        +normalBalance
        +deploymentScoped
        +manualAssignment?
    }
    class Account {
        +id: AccountId
        +family: AccountFamily
        +contractAddress?
        +resolution: resolved | unresolved
    }
    class JournalEntry {
        +id
        +sourceOperationId
        +timestamp
        +description
        +lines
        +accountAssignment?
    }
    class JournalEntryLine {
        +account: Account
        +debit or credit: UsdAmount bigint
        +movement?: JournalEntryLineMovement
    }
    class JournalEntryLineMovement {
        +token
        +rawAmount: bigint
        +decimals
        +rate: UsdRate bigint
    }
    class TrialBalanceRow {
        +account: Account
        +accountLabel
        +debitTotal
        +creditTotal
        +balance
    }
    class BalanceSheetAccountLine {
        +account: Account
        +accountLabel
        +balance
        +contribution
    }
    class JournalAccountAssignment {
        +teamId
        +journalEntryId: txHash
        +accountId
        +memo?
    }

    AccountFamily "1" <-- "1" Account : family
    Account "1" <-- "many" JournalEntryLine : account
    JournalEntry "1" *-- "many" JournalEntryLine : lines
    JournalEntryLine "1" o-- "0..1" JournalEntryLineMovement : movement
    Account "1" <-- "1" TrialBalanceRow : account
    Account "1" <-- "1" BalanceSheetAccountLine : account
    AccountFamily "1" <-- "many" JournalAccountAssignment : selected by accountId
    JournalEntry "1" <-- "0..1" JournalAccountAssignment : targets by txHash
```

An `AccountFamily` is reusable chart metadata, including whether it can be selected for an external-outflow assignment. An `Account` is the
concrete accounting identity used by journal, Trial Balance, and Balance Sheet account lines. For deployment-scoped families, a source
contract address distinguishes each deployment. `accountLabel` is presentation text derived after identity has been resolved; it is never an
account key. A persisted `JournalAccountAssignment` selects an allowed account-family ID for one transaction-backed `JournalEntry`; it does
not store or replace journal amounts.

## Canonical Nomenclature

| Term                       | Meaning and boundary                                                                                                                                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source operation           | The on-chain transaction or off-chain record from which postings originate. For an indexed transaction, its hash is the `sourceOperationId`; the raw `<txHash>-<logIndex>` identifier remains event evidence. A synthetic operation uses its explicit stable identity. |
| `JournalEntryDraft`        | One balanced source posting awaiting reconciliation, canonical account resolution, exact line valuation, and validation. Several drafts can share one source-operation identity.                                                                                       |
| `AccountName`              | A provisional account-family name in a `JournalEntryDraft`, not a concrete `Account` identity.                                                                                                                                                                         |
| `AccountFamily`            | Canonical reusable chart metadata: stable family key, display name, class, normal balance, and deployment scope.                                                                                                                                                       |
| `Account`                  | Canonical concrete account object: `AccountId`, `AccountFamily`, optional `contractAddress`, and `resolution`.                                                                                                                                                         |
| `AccountId`                | Stable identity used to group journal lines and Trial Balance rows.                                                                                                                                                                                                    |
| `JournalEntry`             | Validated double-entry record for one source operation, with ordered monetary lines or an explicit memo-only entry. A transaction-backed entry uses its `txHash` for `id` and `sourceOperationId` and carries the contextual facts required for narration directly.    |
| `JournalEntryLine`         | One debit or credit line carrying exactly one concrete `Account` and optional token movement evidence for its display projection.                                                                                                                                      |
| `JournalEntryLineMovement` | Exact token evidence carried by a monetary line: token, `bigint` base units, token decimals, and the required fixed-scale rate of record used for valuation.                                                                                                           |
| `JournalAccountAssignment` | One owner-selected counter-account family for a transaction-backed `JournalEntry`, uniquely identified by company and lowercase transaction hash. It contains no debit, credit, quantity, rate, or fee.                                                                |
| `UsdAmount`                | USD value stored as a `bigint` with a shared 24-decimal scale throughout journal validation and report calculations.                                                                                                                                                   |
| `UsdRate`                  | USD price of one whole token stored as a `bigint` with the source rate's six-decimal scale.                                                                                                                                                                            |
| `TrialBalanceRow`          | Projection grouped by `AccountId`; the balance follows the family normal side.                                                                                                                                                                                         |
| `BalanceSheetAccountLine`  | A Trial Balance account row classified for the Balance Sheet, with its normal-side balance and signed section contribution.                                                                                                                                            |
| Earnings to date           | Current income-account contributions minus expense-account contributions through the selected date; it does not rename or replace a posted `Retained Earnings` account.                                                                                                |
| `accountLabel`             | Human-readable display text. It may include a deployment number or unresolved marker but must not be used for identity or filtering.                                                                                                                                   |

The `JournalEntryDraft.debit` and `JournalEntryDraft.credit` fields contain `AccountName` family values, while `debitInstance` and
`creditInstance` carry source-instance evidence such as a contract address. Finalization resolves those provisional facts into canonical
`Account` objects. Report and presentation code must use `AccountFamily`, `Account`, `contractAddress`, and `AccountId` according to the
model above rather than calling an unscoped string an account.

## Account Resolution Across Redeployments

```mermaid
flowchart LR
    raw[JournalEntryDraft family and source instance] --> family[Resolve AccountFamily]
    family --> scoped{Deployment scoped?}
    scoped -->|No| shared[One resolved family account]
    scoped -->|Yes| proof{Known source instance?}
    proof -->|Yes| concrete[Resolved AccountId per contract address]
    proof -->|No| receipt{One matching receipt Transfer direction?}
    receipt -->|Yes| concrete
    receipt -->|No or ambiguous| unresolved[Unresolved AccountId for that family]
    shared --> journal[JournalEntryLine account]
    concrete --> journal
    unresolved --> journal
    journal --> trial[Trial Balance grouped by AccountId]
```

Bank, Payroll, Expense, and Credit families are deployment-scoped. Their resolved addresses receive distinct account identities only when a
mapper names a known company deployment of the matching family, or when an ERC-20 `Transfer` in the operation receipt proves that known
deployment sent or received the cash. A missing, external, ambiguous, or native-only address remains unresolved; the registry never assigns
it to an earlier or later deployment based on activity order.

## Invariants and Failure Behaviour

### Invariants

- Source adapters emit `JournalEntryDraft` evidence. Only the finalization boundary reconciles it, resolves accounts, derives exact lines,
  groups source operations, and validates the resulting `JournalEntry` collection.
- One transaction-backed operation uses its `txHash` as its `JournalEntry.id` and `sourceOperationId`; all source events with that hash are
  assembled into that entry before compatible debit and credit lines are aggregated. A synthetic operation retains its explicit stable
  identity.
- Internal source postings are collapsed only when the same transaction, movement, and complementary emitting contract sides prove they
  mirror one another. Equal amounts or timestamps alone never establish duplication, and repeated equal transfers retain their count.
- A monetary `JournalEntryLine` has exactly one debit or credit amount and exactly one concrete `Account`.
- Journal finalization requires an explicit rate on every monetary source draft. An unavailable market rate is stamped as zero, retains its
  non-zero base-unit movement, and makes the source registry partial; no separately rounded source amount is a reporting fallback.
- Each monetary `JournalEntry` has equal debit and credit totals by exact integer equality. Invalid normalized postings are rejected before
  a journal projection can consume them.
- Token movement evidence retains the exact blockchain base-unit `bigint` and token decimals. The current maximum of 18 token decimals plus
  the six-decimal rate of record determines the common 24-decimal `UsdAmount` scale, so token-to-USD conversion requires no division or
  rounding.
- A SHER accrual realized across several rates retains separate exact raw-quantity/rate slices under one source-operation identity. The
  final `JournalEntry` adds their exact line amounts instead of encoding them in a rounded weighted-average rate.
- General Ledger, Trial Balance, account running balances, Summary, Income Statement, and Balance Sheet aggregate `UsdAmount` integers. A
  non-zero base-unit movement is never discarded because its rate is unavailable or its presentation value is below a display threshold.
- A native-token posting uses the provider snapshot for its source operation's UTC date. Current market prices cannot replace that rate or
  silently rewrite historical profit and loss; fair-value changes require explicit revaluation JournalEntries.
- The assembled Accounting result carries only the canonical journal and reconciliation diagnostics. UI and export consumers never receive
  source drafts, an account registry, or precomputed report projections beside the journal.
- Every material source has an explicit availability state. Accounting reports mount only when all applicable sources are ready; balanced
  entries assembled from partial evidence remain internal and are not presented as final reports.
- Every on-chain journal posting has a verified block timestamp. A missing or unavailable block timestamp withholds the source event rather
  than mapping it to Unix epoch time.
- A direct external deposit into Bank or Safe with no matching SafeDepositRouter transaction credits `Service Revenue` regardless of the
  sender address. Deposits and company-pocket transfers retain their source-evidence accounts and are never manual assignment targets.
- A persisted account assignment is keyed by company and lowercase transaction hash. It applies only to an editable transaction-backed
  external Bank/Safe outflow and replaces exactly one non-cash, non-fee debit account.
- Account assignment never changes a cash line, a transaction-bound `Transaction Fee Expense` line, a token movement, or a monetary value;
  the resulting journal entry is validated again before report projection.
- The assignable accounts come from canonical account-family metadata and are limited to Operating Expense, Owner Capital, Payroll Expense,
  Interest Expense, and Dividend Expense.
- A SafeDepositRouter operation that issues SHER owns the `Cash — Safe` and `Investor Equity` lines. Its Safe token transfer has the same
  transaction hash and is duplicate source evidence, so it cannot add `Service Revenue` or a second cash debit.
- Trial Balance grouping uses `AccountId`, not a display label or a contract-generation order. Each row sits on the side its debits and
  credits net to, a settled account shows no amount, and each total adds its own column.
- Balance Sheet account lines reuse the Trial Balance grouping by `AccountId`. The account's family supplies its account class and normal
  balance; a later deployment or unresolved account never merges into another deployment before the report line and drill-down are selected.
  Selecting the account label, Details indicator, or row opens the matching line by its stable account ID, including when the table wraps
  account objects in reactive proxies.
- Earnings to date is calculated from the same Trial Balance income and expense rows. The supporting rows remain concrete and drillable;
  their signed contributions are the only temporary-account aggregate added to total equity.
- A deployment-specific instance is resolved only when it is a known company deployment of the matching family, either named directly by the
  mapper or proven by an unambiguous ERC-20 receipt `Transfer` direction. Missing, external, ambiguous, and native-only evidence remains
  unresolved; activity order and current-generation status are never evidence.

### Failure Behaviour

- A company-query failure is fatal because Accounting cannot establish the contract set that owns the books.
- A failed on-chain scan for one contract generation leaves other generations internally assembled, marks that source partial, and withholds
  every report until the gap is resolved.
- A failed transaction-receipt read leaves its deployment-specific leg unresolved, marks receipt evidence partial, and withholds reports. A
  readable receipt with no matching or more than one matching company deployment is an explicit unresolved result rather than a read
  failure.
- Applicable Safe-service and portal enrichment queries participate in completeness. A pending query keeps Accounting loading; a failed
  query marks the books partial and identifies its source rather than silently publishing the available subset.
- A failed immutable block read withholds every decoded event from that block and marks the owning event source partial. A log without a
  block number is handled the same way; neither case creates a timestamp-zero posting.
- A failed historical-rate read leaves the token quantity in the journal at a zero rate, emits `rate-unavailable`, and withholds reports.
  Accounting refresh retries that date while every successful token/date snapshot remains cached.
- A report mounted outside the Accounting route context fails explicitly. This is a programming error rather than permission to construct a
  second journal implicitly.
- Changing the route team identifier remounts the Accounting owner, so the previous team's journal cannot survive into the new team scope.
- Transaction evidence reads only receipts needed to resolve deployment accounts. There is no additional signer lookup for a discarded
  source-posting presentation; receipt failures remain explicit reconciliation gaps.

## Current Report Boundaries

```mermaid
flowchart TB
    journal[Validated JournalEntry collection] --> ledgerUI[General Ledger UI and filters]
    journal --> ledgerExports[General Ledger PDF and Excel exports]
    journal --> trial[Trial Balance]
    trial --> trialExports[Trial Balance PDF and Excel exports]
    journal --> summary[Accounting summary]
    journal --> income[Income Statement]
    journal --> balance[Balance Sheet]
    journal --> drilldowns[Account and statement drill-downs]
    summary --> summaryExports[Summary exports]
    journal --> assignments[Account Assignments]
    assignments --> summaryExports
    income --> incomeExports[Income Statement PDF and Excel exports]
    balance --> balanceExports[Balance Sheet PDF and Excel exports]
    drilldowns --> drilldownExports[Drill-down PDF and Excel exports]
```

This is a current implementation boundary, not an accounting-policy distinction. The General Ledger filters reporting period, concrete
`AccountId`, and currency at the journal-entry level, retaining all lines of every selected entry. The Summary and Income Statement
aggregate the same journal lines by account family. The Balance Sheet reuses the Trial Balance's concrete rows, classifies permanent
accounts into assets, liabilities, and equity, and retains the same account identity and label for every drill-down. Its separate earnings
calculation shows each income and expense account's signed contribution before adding `Earnings to date` to total equity. Each UI card and
export section supplies `JournalEntry[]` to one responsibility-specific presenter; derived reports are local values, not reactive state kept
in parallel with the journal. Internal-transfer narration reads the source and destination display labels from the debit and credit
`JournalEntryLine` accounts, so later deployments and unresolved accounts remain explicit rather than being inferred from family-level event
text. Every transaction-backed journal group uses its transaction hash as its identity; a raw `<txHash>-<logIndex>` value remains
traceability evidence. A fee is an ordinary `Transaction Fee Expense` line in its source operation; there is no `Fee` pseudo-category or
separate fee entry in this projection. Ledger action and transaction labels are derived from the entry's assigned or inferred accounts and
source use-case evidence; no persisted presentation category participates. The General Ledger renders the transaction hash once on the
entry's first line; the spreadsheet export keeps its full value and the PDF prints the shortened form shown on screen. Synthetic operations
have no transaction-hash value. A transaction-backed hash links to the configured network block explorer in a separate tab. Activity
narration and exported activity text reuse the canonical address and duration formatters rather than maintaining Accounting-specific display
rules. Quantity cells use a separate six-decimal display label, also printed in the PDF and exported to Excel, while their complete
decimal-string quantity remains available for inspection. The PDF splits the page width in the default on-screen column proportions.
Positive quantities that would round to zero display `<0.000001`. Rate cells retain the recorded six-decimal rate with trailing zeros
trimmed; their details identify the recorded USD price per token rather than claiming precision beyond the journal's rate scale. Both cells
expose details through a hover tooltip, keyboard focus, or a tap-generated click, with Escape and focus loss dismissing the detail.
Unavailable and absent movements remain plain text. No formatted label participates in valuation, debit/credit sums, or running balances.
Every visible General Ledger column, including the account drill-down Balance column, has bounded widths and supports pointer, touch, and
keyboard resizing; a double-click restores its default width. JournalEntry assembly groups source postings and withholds a `FeePaid` source
without matching Bank-outflow evidence, returning it as a reconciliation gap. Bank fees are collected from each supported generation:
V0/V0.1 local events infer an ERC-20 currency only from the next movement in the same transaction and Bank, while V1/V2 query their
version-specific FeeCollectors by payer. Those protocol FeeCollectors are not part of the company's internal-pocket registry. Account and
statement drill-downs select complete JournalEntry records by a concrete Account or account family, then flatten their validated lines for
display and exports. Their running balances update only on lines posted to the selected account; an aggregate statement line has no single
running balance. Their "Total movements" row, on screen and in exports, sums the selected account's own debits and credits in the window; an
aggregate line repeats its statement figure in both columns. A fee remains an ordinary line of the source operation in every drill-down.

All report identities, totals, and drill-down running balances above use the exact fixed-scale journal integers. Presenters and exporters
convert those values to numbers and apply human-readable rounding only after the selected snapshot and its aggregates have been calculated;
running balances and spreadsheet numeric cells never parse already-formatted amount strings. Drill-down exports carry their exact numeric
footer amounts alongside the display text. Excel emits `Unavailable` when a value exceeds its supported 15-digit scaled precision.

## Account Assignment Boundary

Account Assignments selects complete journal entries containing an eligible external Bank/Safe withdrawal and reuses the General Ledger line
presentation. Account labels are resolved against the full journal, so filtering to eligible withdrawals does not renumber historical Bank
deployments. Amounts, currencies, fees, and concrete accounts come exclusively from validated journal lines.

Source mapping first infers a complete balanced entry. Before journal projection, the grouped source records mark whether the entry contains
exactly one supported external withdrawal. An entry with that one withdrawal and no other non-fee source movement is editable; a Bank fee
may remain another line of the same entry. Multiple withdrawals and other compound operations remain complete but read-only. Deposits,
company-pocket movements, standalone fees, and system-owned payouts do not receive assignment state.

After `finalizeJournalEntryDrafts`, `applyJournalAccountAssignments` matches persisted records by the lowercase transaction hash used as
`JournalEntry.id`. A valid record replaces only the entry's single non-cash, non-fee debit account with the selected canonical account. It
does not reconstruct the entry or map through a category. The utility ignores unmatched, ineligible, compound, and unsupported records and
revalidates every changed entry with `createJournalEntry`.

The team-scoped API stores one record per `(teamId, journalEntryId)`. Team members may read assignments; only the company owner may create,
replace, or remove one, and archived companies reject mutations. The API accepts the canonical transaction-hash format, a memo of at most
500 characters, and only the five account-family IDs exposed by the chart of accounts for external outflows.

The database migration preserves every former category decision by renaming the old table to an audit-only table that Prisma and production
runtime no longer map. For each company and transaction hash, the latest former expense, owner-capital, payroll-expense, interest-expense,
or dividend-expense decision becomes an active account assignment. Former revenue and internal-transfer records remain audit evidence only
because deposits and company-pocket transfers are not manual assignment targets.

## Optimisation Review

### Existing Protections

- The persistent Accounting route context shares one `useCNCAccounting` result across every report route for the same team. Report filters
  and projections remain local; the root exposes only `journal`, grouped `status`, and `refetch`. The backend queries are direct members of
  that root rather than a second feed wrapper.
- `types.ts` owns the cross-module Account, JournalEntry, exact-monetary, and financial-statement contracts through type-only imports.
  Responsibility-specific runtime utilities and their local mapper, export, composable, and presentation types remain colocated.
- Mapping and assembly are pure functions, which makes their cost and semantics independently testable.
- Source mapping has one public function per accounting domain. Bank owns its fees, Payroll owns accrual and settlement, and Expense owns
  indexed and fallback evidence instead of exposing event-specific public mappers.
- The account registry is built once inside assembly; each `JournalEntryLine` then carries its complete concrete `Account` downstream.
- The export count does not build table rows. No view-level source regrouping, fee folding or separate pocket-numbering index runs beside
  the journal presenter. Mapper inputs do not accept an ignored global FeeCollector address.

### Measure Before Changing

- Contract event queries fan out across every known contract generation. Safe history uses pages of 500 records and follows every available
  page. Measure source volume and user-visible load time before altering scan selection, page size, or request scheduling.
- Date-specific views perform their own projection work from a date-filtered journal. Account and statement drill-downs select whole
  JournalEntry records from that same boundary. Profile realistic multi-generation books before introducing caching or alternate snapshots.

## Known Gaps

- `JournalEntryDraft` still names provisional debit and credit account families before finalization resolves their concrete `Account`
  identities; adapters therefore must also preserve source-instance evidence whenever it exists.
- Historical market-data retention and publication timing are provider constraints. Accounting exposes an unavailable date as partial
  evidence instead of substituting the current price.

## Implementation Evidence

**Implementation evidence reviewed against:** `162ba4cb44b1b44b619a17d096c1c86b4404b6e9`

- [`LedgerAccountAssignmentCell.vue`](../../../app/src/components/sections/AccountingView/LedgerAccountAssignmentCell.vue)
- [`useActivityDestination.ts`](../../../app/src/composables/accounting/useActivityDestination.ts)
- [`useSectionExport.ts`](../../../app/src/composables/accounting/useSectionExport.ts)
- [`useFacetFilter.ts`](../../../app/src/composables/useFacetFilter.ts)

- [Accounting data layer](../../../app/src/composables/accounting/useCNCAccounting.ts),
  [source-status projection](../../../app/src/composables/accounting/useAccountingStatus.ts),
  [shared accounting context](../../../app/src/composables/accounting/useAccountingContext.ts),
  [reactive paginated Safe history queries](../../../app/src/queries/safe.queries.ts),
  [Safe pagination and metadata unit tests](../../../app/src/queries/__tests__/safe.queries.spec.ts)
- [Persistent Accounting route](../../../app/src/router/index.ts),
  [team route-owner lifetime](../../../app/src/views/team/%5Bid%5D/ShowIndex.vue), and
  [Accounting report route views](../../../app/src/views/team/%5Bid%5D/Accounting/)
- [Transaction evidence reader](../../../app/src/composables/accounting/useTransactionEvidence.ts)
- [Contract event scanner](../../../app/src/composables/eventsViaLogs.ts),
  [version-aware Bank event feed](../../../app/src/composables/bank/useBankEventsViaLogs.ts),
  [legacy Bank fee currency normalization](../../../app/src/composables/bank/bankFees.ts),
  [immutable block timestamp query](../../../app/src/queries/blockTimestamp.queries.ts),
  [shared query client](../../../app/src/queries/queryClient.ts), and
  [block timestamp cache tests](../../../app/src/queries/__tests__/blockTimestamp.queries.spec.ts),
  [event-query identity tests](../../../app/src/composables/__tests__/eventsViaLogs.spec.ts), and
  [Investor source-resolution tests](../../../app/src/composables/accounting/__tests__/useCNCAccounting.spec.ts)
- [Immutable historical token-rate query](../../../app/src/queries/coingecko.queries.ts),
  [Accounting data layer](../../../app/src/composables/accounting/useCNCAccounting.ts),
  [valuation utilities](../../../app/src/utils/accounting/toUsd.ts),
  [CoinGecko endpoint unit tests](../../../app/src/queries/__tests__/coingecko.queries.spec.ts), and
  [valuation and missing-rate retention tests](../../../app/src/utils/accounting/__tests__/toUsd.spec.ts)
- [Accounting source contracts](../../../app/src/utils/accounting/types.ts),
  [pure completeness projection](../../../app/src/utils/accounting/accountingCompleteness.ts), and
  [source-status integration tests](../../../app/src/composables/accounting/__tests__/useCNCAccounting.spec.ts)
- [Pure assembly](../../../app/src/utils/accounting/assemble.ts),
  [source-mapper orchestrator](../../../app/src/utils/accounting/mappers/index.ts),
  [Bank mapper](../../../app/src/utils/accounting/mappers/bank.ts), [Payroll mapper](../../../app/src/utils/accounting/mappers/payroll.ts),
  [Expense mapper](../../../app/src/utils/accounting/mappers/expenseAccount.ts),
  [SHER realization settlement](../../../app/src/utils/accounting/sherIssuance.ts),
  [unbacked SHER issuance](../../../app/src/utils/accounting/unbackedIssuance.ts),
  [internal-movement mirrors](../../../app/src/utils/accounting/internalMirrors.ts),
  [Safe transfer adapter](../../../app/src/utils/accounting/safeTransfers.ts),
  [SafeDepositRouter mapper](../../../app/src/utils/accounting/mappers/safeDepositRouter.ts), and
  [journal-draft model](../../../app/src/utils/accounting/journalEntryDraft.ts)
- [Shared Accounting domain contracts](../../../app/src/utils/accounting/types.ts),
  [canonical Account registry](../../../app/src/utils/accounting/accountRegistry.ts), and
  [concrete-account journal balances](../../../app/src/utils/accounting/journalBalances.ts)
- [Journal account-assignment projection](../../../app/src/utils/accounting/journalAccountAssignment.ts),
  [assignment presenter](../../../app/src/utils/accounting/journalAccountAssignmentPresenter.ts),
  [assignment query](../../../app/src/queries/journalAccountAssignment.queries.ts), and
  [Account Assignments route](../../../app/src/views/team/%5Bid%5D/Accounting/AccountAssignmentsView.vue)
- [Account-assignment controller](../../../backend/src/controllers/journalAccountAssignmentController.ts),
  [route](../../../backend/src/routes/journalAccountAssignmentRoute.ts),
  [validation](../../../backend/src/validation/schemas/journalAccountAssignment.ts),
  [persistence model](../../../backend/prisma/schema.prisma), and
  [audit-preserving migration](../../../backend/prisma/migrations/20260908000000_migrate_journal_account_assignments/)
- [Journal-only export snapshot](../../../app/src/utils/accounting/exportSpec.ts),
  [export orchestration](../../../app/src/composables/accounting/useAccountingExport.ts), and
  [PDF report projection](../../../app/src/lib/accounting/pdf.ts),
  [spreadsheet report projection](../../../app/src/lib/accounting/spreadsheet.ts), and
  [shared ledger columns](../../../app/src/utils/accounting/ledgerColumns.ts)
- [Balance Sheet projection](../../../app/src/utils/accounting/balanceSheet.ts),
  [statement presenter](../../../app/src/utils/accounting/presenter.ts), and
  [Balance Sheet route view](../../../app/src/views/team/%5Bid%5D/Accounting/BalanceSheetView.vue),
  [Balance Sheet table](../../../app/src/components/sections/AccountingView/BalanceSheetTable.vue), and
  [Balance Sheet tests](../../../app/src/utils/accounting/__tests__/balanceSheet.spec.ts) and
  [Balance Sheet drill-down tests](../../../app/src/views/team/%5Bid%5D/Accounting/__tests__/BalanceSheetDrilldown.spec.ts)
- [Chart of accounts](../../../app/src/utils/accounting/chartOfAccounts.ts) and
  [concrete account registry](../../../app/src/utils/accounting/accountRegistry.ts), and
  [account-instance evidence resolver](../../../app/src/utils/accounting/accountInstances.ts)
- [JournalEntry finalization](../../../app/src/utils/accounting/journalEntry.ts),
  [JournalEntry validation](../../../app/src/utils/accounting/journalEntryValidation.ts),
  [fixed-scale monetary domain](../../../app/src/utils/accounting/monetaryAmount.ts),
  [transaction-identity helper](../../../app/src/utils/accounting/journalEntryDraft.ts),
  [Trial Balance projection](../../../app/src/utils/accounting/generalLedger.ts), and
  [journal balance projection](../../../app/src/utils/accounting/journalBalances.ts),
  [journal summary projection](../../../app/src/utils/accounting/accountingSummary.ts),
  [Summary presenter](../../../app/src/utils/accounting/summaryCards.ts),
  [General Ledger journal presenter](../../../app/src/utils/accounting/journalLedgerPresenter.ts)
- [General Ledger route view](../../../app/src/views/team/%5Bid%5D/Accounting/GeneralLedgerView.vue),
  [General Ledger table](../../../app/src/components/sections/AccountingView/LedgerTable.vue),
  [precision detail cell](../../../app/src/components/sections/AccountingView/LedgerPrecisionCell.vue),
  [drill-down modal](../../../app/src/components/sections/AccountingView/LedgerDrilldownModal.vue),
  [drill-down composable](../../../app/src/composables/accounting/useLedgerDrilldown.ts), and
  [account drill-down utilities](../../../app/src/utils/accounting/accountLedger.ts),
  [General Ledger column header](../../../app/src/components/sections/AccountingView/LedgerColumnHeader.vue),
  [PDF projection](../../../app/src/lib/accounting/generalLedgerPdfTable.ts),
  [spreadsheet projection](../../../app/src/lib/accounting/generalLedgerSheet.ts), and
  [Trial Balance route view](../../../app/src/views/team/%5Bid%5D/Accounting/TrialBalanceView.vue)
- [Assembly tests](../../../app/src/utils/accounting/__tests__/assemble.spec.ts),
  [account-assignment assembly tests](../../../app/src/utils/accounting/__tests__/assemble.accountAssignment.spec.ts),
  [account-assignment presentation tests](../../../app/src/utils/accounting/__tests__/journalAccountAssignmentPresenter.spec.ts),
  [account-assignment owner and member tests](../../../app/src/views/team/%5Bid%5D/Accounting/__tests__/AccountAssignmentsView.spec.ts),
  [account-assignment API tests](../../../backend/src/controllers/__tests__/journalAccountAssignmentController.test.ts),
  [Accounting context tests](../../../app/src/composables/accounting/__tests__/useAccountingContext.spec.ts),
  [Accounting route-owner tests](../../../app/src/views/team/%5Bid%5D/__tests__/ShowIndex.spec.ts),
  [account-instance evidence tests](../../../app/src/utils/accounting/__tests__/accountInstances.spec.ts),
  [transaction evidence tests](../../../app/src/composables/accounting/__tests__/useTransactionEvidence.spec.ts),
  [account-registry tests](../../../app/src/utils/accounting/__tests__/accountRegistry.spec.ts),
  [General Ledger table tests](../../../app/src/components/sections/AccountingView/__tests__/LedgerRedeployLabel.spec.ts),
  [precision detail tests](../../../app/src/components/sections/AccountingView/__tests__/LedgerPrecisionCell.spec.ts),
  [export quantity regressions](../../../app/src/lib/accounting/__tests__/generalLedgerPrecision.spec.ts),
  [journal General Ledger tests](../../../app/src/utils/accounting/__tests__/journalLedgerPresenter.spec.ts), and
  [journal and Trial Balance tests](../../../app/src/utils/accounting/__tests__/generalLedger.spec.ts), and
  [journal statement-projection tests](../../../app/src/utils/accounting/__tests__/journalAssembly.spec.ts), and
  [exact-precision regression tests](../../../app/src/utils/accounting/__tests__/exactPrecision.spec.ts)
- [Summary journal-count tests](../../../app/src/views/team/%5Bid%5D/Accounting/__tests__/SummaryView.spec.ts) and
  [cross-report journal projections](../../../app/src/utils/accounting/__tests__/transactionFirst.spec.ts)
- [Accounting component test suite](../../../app/src/components/sections/AccountingView/__tests__/),
  [accounting composable test suite](../../../app/src/composables/accounting/__tests__/),
  [accounting export-projection test suite](../../../app/src/lib/accounting/__tests__/),
  [accounting domain test suite](../../../app/src/utils/accounting/__tests__/), and
  [accounting route-view test suite](../../../app/src/views/team/%5Bid%5D/Accounting/__tests__/)

## Related Documentation

- [Understanding Accounting through six questions](../../features/accounting/accounting-model.md)
- [Accounting user journey](../../features/accounting/README.md)
- [Accounting use cases, posting rules, and journal entries](../../features/accounting/journal-entry-catalogue.md)
- [Vesting accounting policy](../../features/accounting/vesting-accounting-restricted-stock.md)
- [Implementation Documentation Guide](../../platform/implementation-documentation-guide.md)
