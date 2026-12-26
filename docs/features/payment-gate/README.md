# Payment Gate — User Stories

**Scope:** Configuring, embedding, and paying through the CNC Pay widget from a company's Setup, Reference, and History pages at
`/teams/:id/payment-gate`, `/reference`, and `/history`

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- **CNC Pay** is an embeddable widget: a merchant — called **Layer8** in this document — drops one script tag on their own page so their
  customers can pay them directly. Payments settle straight into Layer8's existing CNC company Bank contract; no separate CNC Pay account or
  key exists.
- A **facture ID** is an opaque, merchant-defined order reference (e.g. an invoice or usage-period ID). CNC Pay does not interpret it — it
  is carried as length-prefixed bytes appended after the standard `depositToken(token, amount)` calldata (see
  [`factureCalldata.ts`](../../../app/src/utils/paymentGate/factureCalldata.ts)) and read back later to reconstruct history.
- This version only supports **`depositToken()` targets** (USDC, USDCe). Native POL cannot carry a facture ID: `Bank.sol`'s `receive()`
  reverts on any non-empty calldata and has no `fallback()`, so the widget itself always refuses a native-token configuration (see
  `US-PAYGATE-003`).
- **No backend exists for this capability.** Payment history is read directly from the Bank contract's deposit events (see
  `US-PAYGATE-004`); recalling a payment by facture ID (`US-PAYGATE-005`) has no implemented mechanism yet, on-chain or off-chain.

The [direct asset movement product contract](../accounting/direct-movement-policy.md) defines company custody, unsolicited receipts,
historical coverage, classification, and reconciliation across domains. Its target behaviour remains pending implementation; new ACs are
unchecked.

## Lifecycle

1. The merchant selects the token the widget will accept on the Setup page and gets a copyable HTML/JavaScript, Vue 3, or React embed
   snippet built around their company's Bank address.
2. The merchant pastes that snippet onto their own page. Whatever triggers checkout for a specific order calls
   `CncPay.setFactureId`/`setAmount`/`show()` with that order's real ID and amount.
3. The widget shows a payment recap (amount and facture ID), then the customer pays.
4. The widget reports the outcome — success or failure, with the facture ID — to the merchant's page through the `onStatus` callback.
5. Confirmed payments become visible on the merchant's History page, read directly from their Bank contract.

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Merchant"]
  actor1["Layer8 customer"]
  subgraph module["Module use cases"]
    uc0(["Configure the Widget&#x27;s Accepted Token<br/>US-PAYGATE-001 · 🧪 Validation"])
    uc1(["Embed the Widget on the Merchant&#x27;s Page<br/>US-PAYGATE-002 · 🧪 Validation"])
    uc2(["Pay Through the Widget<br/>US-PAYGATE-003 · 🚧 In Progress"])
    uc3(["Review Payment History<br/>US-PAYGATE-004 · 🧪 Validation"])
    uc4(["Recall a Payment&#x27;s Status by Facture ID<br/>US-PAYGATE-005 · 📝 Draft"])
  end
  actor0 --- uc0
  actor0 --- uc1
  actor1 --- uc2
  actor0 --- uc3
  actor0 --- uc4
```

## Status Overview

| User Story                                                               | Feature                                 | Actor           | Status         | Intended Scope |
| ------------------------------------------------------------------------ | --------------------------------------- | --------------- | -------------- | -------------- |
| [US-PAYGATE-001](#us-paygate-001-configure-the-widgets-accepted-token)   | Configure the Widget's Accepted Token   | Merchant        | 🧪 Validation  | Not assessed   |
| [US-PAYGATE-002](#us-paygate-002-embed-the-widget-on-the-merchants-page) | Embed the Widget on the Merchant's Page | Merchant        | 🧪 Validation  | Not assessed   |
| [US-PAYGATE-003](#us-paygate-003-pay-through-the-widget)                 | Pay Through the Widget                  | Layer8 customer | 🚧 In Progress | Not assessed   |
| [US-PAYGATE-004](#us-paygate-004-review-payment-history)                 | Review Payment History                  | Merchant        | 🧪 Validation  | Not assessed   |
| [US-PAYGATE-005](#us-paygate-005-recall-a-payments-status-by-facture-id) | Recall a Payment's Status by Facture ID | Merchant        | 📝 Draft       | Not assessed   |

## Test Coverage Overview

Coverage targets compare required proof with direct representative `AC-US-*` references, not with the latest test run. The merchant-page and
widget-payment paths are planned; a source-only widget assertion is not integrated payment evidence.

Runs of at least three consecutive missing criteria use inclusive ranges with full AC IDs at both endpoints.

| User Story     | Main Journey | Coverage Target | Gaps                                                                                                                                          |
| -------------- | ------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| US-PAYGATE-001 | ⬜ Planned   | ⚠️ 1/3 met      | `AC-US-PAYGATE-001-01`, `AC-US-PAYGATE-001-02`                                                                                                |
| US-PAYGATE-002 | ⬜ Planned   | ⚠️ 2/6 met      | `AC-US-PAYGATE-002-01`–`AC-US-PAYGATE-002-03`, `AC-US-PAYGATE-002-06`                                                                         |
| US-PAYGATE-003 | ⬜ Planned   | ⚠️ 6/13         | `AC-US-PAYGATE-003-02`–`AC-US-PAYGATE-003-04`, `AC-US-PAYGATE-003-06`, `AC-US-PAYGATE-003-08`, `AC-US-PAYGATE-003-09`, `AC-US-PAYGATE-003-12` |
| US-PAYGATE-004 | ⬜ Planned   | ⚠️ 3/7 met      | `AC-US-PAYGATE-004-01`–`AC-US-PAYGATE-004-04`                                                                                                 |
| US-PAYGATE-005 | 📝 Draft     | 📝 Not assessed | Authoritative facture-ID lookup boundary undecided                                                                                            |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-PAYGATE-001: Configure the Widget's Accepted Token

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYGATE-001: Configure the Widget's Accepted Token

**As a** merchant\
**I want to** choose which token the widget accepts\
**So that** my embed snippet and live preview reflect a payment configuration my customers can actually complete

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYGATE-001-01` The merchant can select an accepted token from the options offered on the Setup page, and the embed snippet and
      live preview update immediately to reflect that choice.

##### Business Rules

- [x] `AC-US-PAYGATE-001-02` The accepted token is the merchant's only configurable payment parameter in this version.
- [x] `AC-US-PAYGATE-001-03` Only tokens the widget can actually accept payment in are offered as selectable options.

##### Edge & Error Cases

Unsupported payment-token configurations are handled by `AC-US-PAYGATE-003-04`; no separate token-selection failure outcome is currently
specified for this story.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy | Current Evidence | Status     |
| ---------------------- | -------------- | ---------------- | ---------- |
| `AC-US-PAYGATE-001-01` | `PS-FRONTEND`  | None linked      | ❌ Missing |
| `AC-US-PAYGATE-001-02` | `PS-FRONTEND`  | None linked      | ❌ Missing |
| `AC-US-PAYGATE-001-03` | `PS-FRONTEND`  | Frontend         | ✅ Met     |

**Dependencies:** none — this is the capability's entry point

## FEAT-PAYGATE-002: Embed the Widget on the Merchant's Page

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYGATE-002: Embed the Widget on the Merchant's Page

**As a** merchant (Layer8)\
**I want to** copy a ready-to-use embed snippet, in the format my site is built with, carrying my company's Bank address and configured
token\
**So that** I can accept payments on my own page without creating or managing a separate account or key

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYGATE-002-01` The merchant can view and copy their company's Bank address.
- [x] `AC-US-PAYGATE-002-02` The merchant can view and copy a complete embed snippet — script tag, mount point, and example checkout wiring
      — reflecting the current Bank address and selected token.
- [x] `AC-US-PAYGATE-002-06` The merchant can choose between HTML / JavaScript (the default), Vue 3, and React embed snippets; every format
      carries the same Bank address and token, and is shown as two separately copied steps: step 1 adds the widget (the script tag, or a
      named component file), and step 2 is a usage sample passing the order's `factureId` and `amount`.

##### Business Rules

- [x] `AC-US-PAYGATE-002-03` The Bank address shown is the company's own existing Bank contract; embedding the widget requires no separate
      account or key.

##### Edge & Error Cases

- [x] `AC-US-PAYGATE-002-04` When the company has no deployed Bank contract yet, the Setup page shows an explicit "no Bank" state instead of
      a snippet built around a placeholder address.
- [x] `AC-US-PAYGATE-002-05` When the widget's script URL isn't configured for this deployment, the Setup page shows an explicit
      "unavailable" state instead of a snippet whose script tag would never actually load a widget.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy           | Current Evidence | Status          |
| ---------------------- | ------------------------ | ---------------- | --------------- |
| `AC-US-PAYGATE-002-01` | `PS-FRONTEND`            | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-002-02` | `PS-FRONTEND-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-PAYGATE-002-03` | `PS-CHAIN-INTEGRATED`    | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-002-04` | `PS-FRONTEND`            | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-002-05` | `PS-FRONTEND`            | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-002-06` | `PS-FRONTEND-INTEGRATED` | Frontend         | ⚠️ Insufficient |

**Dependencies:** US-PAYGATE-001 and a company with a deployed Bank contract

## FEAT-PAYGATE-003: Pay Through the Widget

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYGATE-003: Pay Through the Widget

**As a** Layer8 customer\
**I want to** pay directly from the embedded widget\
**So that** I can settle my facture without leaving the merchant's page

#### How It Works

1. The widget shows a recap of the amount and facture ID.
2. On submit, it connects the customer's wallet, approves the token spend only if the existing allowance is insufficient, then submits the
   payment.
3. It reports the outcome to the merchant's page through `onStatus`.

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYGATE-003-01` The widget shows a payment recap — amount and facture ID — before the customer pays.
- [x] `AC-US-PAYGATE-003-02` A successful payment settles the exact configured amount to the company's Bank and shows the customer a
      confirmation with the amount, facture ID, and transaction hash.
- [x] `AC-US-PAYGATE-003-03` The widget reports the payment's outcome — success or failure, with the facture ID — to the merchant's page
      through the `onStatus` callback.

##### Business Rules

- [x] `AC-US-PAYGATE-003-04` Configuring the widget with an unsupported payment token (including native POL) shows an explicit "unsupported
      token" message instead of a payment form.
- [x] `AC-US-PAYGATE-003-05` The widget only requests an ERC-20 approval when the customer's existing allowance is insufficient for the
      configured amount.
- [x] `AC-US-PAYGATE-003-06` The facture ID must be 1-64 characters of letters, digits, and `- _ . / :` before use — it's permanently
      readable on-chain and rendered as-is in every transaction table, so free text (a sentence, a pasted note) is rejected at the source
      instead of reaching an irreversible on-chain transaction; an invalid value throws synchronously to the merchant's own integration
      code. _(system)_
- [x] `AC-US-PAYGATE-003-07` The amount must be a non-negative decimal number before use; an invalid value throws synchronously to the
      merchant's own integration code rather than reaching the review pane or the chain. _(system)_

##### Edge & Error Cases

- [ ] `AC-US-PAYGATE-003-08` A transaction confirmed on-chain is only reported as a successful payment when the Bank's deposit event for
      that payment is present in the receipt. _(contract)_
- [x] `AC-US-PAYGATE-003-09` A transaction that reverts on-chain after broadcast is reported to the customer as failed, not successful.
- [x] `AC-US-PAYGATE-003-10` A wallet-rejected payment shows a clear cancellation message, not the raw wallet/SDK error.
- [x] `AC-US-PAYGATE-003-11` An on-chain revert (e.g. insufficient balance) shows a decoded, readable reason, not the raw contract/SDK
      error.
- [x] `AC-US-PAYGATE-003-12` After a failed payment, the customer can retry without leaving the widget or the merchant reloading their page.
- [x] `AC-US-PAYGATE-003-13` If the merchant's page embeds the widget with a missing or invalid-format `data-bank`/`data-token` script
      attribute, the customer sees an explicit "payment unavailable" message instead of a payment form built around bad data, and the
      merchant gets a console diagnostic naming exactly what's wrong.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-PAYGATE-003-01` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-003-02` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-02` | `PS-CONTRACT`         | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-03` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-04` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-05` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-003-06` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-07` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-003-08` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-08` | `PS-FRONTEND`         | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-09` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-PAYGATE-003-10` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-003-11` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-003-12` | `PS-BROWSER`          | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-003-13` | `PS-FRONTEND`         | Frontend         | ✅ Met          |

**Dependencies:** US-PAYGATE-002, a connected wallet, and a sufficient token balance

## FEAT-PAYGATE-004: Review Payment History

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYGATE-004: Review Payment History

**As a** merchant\
**I want to** see the payments made through the widget\
**So that** I can track what my customers have paid without a separate backend record

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PAYGATE-004-01` The merchant can view a table of confirmed payments made through the widget, each showing its facture ID, date,
      amount and token, and a link to the underlying transaction.
- [x] `AC-US-PAYGATE-004-02` Selecting a payment's transaction opens its on-chain detail — initiator, block, timestamp, status, decoded
      call, and events.

##### Business Rules

- [x] `AC-US-PAYGATE-004-03` History is derived directly from the company's Bank contract's token-deposit events; no separate backend record
      exists to fall out of sync.
- [x] `AC-US-PAYGATE-004-04` Only deposits carrying a decodable facture ID are listed; a plain, non-widget Bank deposit is excluded.

##### Edge & Error Cases

- [x] `AC-US-PAYGATE-004-05` An empty history is shown as an explicit empty state, not an empty table with no explanation.
- [x] `AC-US-PAYGATE-004-06` A failed history read is shown as an explicit error instead of a silently empty or stale table.
- [x] `AC-US-PAYGATE-004-07` When only part of history can be read, already resolved payments remain visible with an incompleteness notice.
      The merchant can retry unresolved transaction reads or failed Bank-feed sources without rereading successful cached calldata; the
      notice clears after all required reads recover.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy        | Current Evidence | Status          |
| ---------------------- | --------------------- | ---------------- | --------------- |
| `AC-US-PAYGATE-004-01` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-004-02` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-004-03` | `PS-CHAIN-INTEGRATED` | None linked      | ❌ Missing      |
| `AC-US-PAYGATE-004-04` | `PS-CHAIN-INTEGRATED` | Frontend         | ⚠️ Insufficient |
| `AC-US-PAYGATE-004-04` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-004-05` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-004-06` | `PS-FRONTEND`         | Frontend         | ✅ Met          |
| `AC-US-PAYGATE-004-07` | `PS-FRONTEND`         | Frontend         | ✅ Met          |

**Dependencies:** US-PAYGATE-003

**Shared policy:** A plain Bank receipt without facture evidence remains excluded by `AC-US-PAYGATE-004-04`.
[US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) retains its asset movement, while
[US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) owns eligible receipt classification. The shared
movement does not establish an invoice payment from amount, sender, or timing alone.

#### Direct Movement Scenarios

Target behaviour follows the [direct movement policy](../accounting/direct-movement-policy.md). Each row represents the same evidenced
movement across the participating stories.

| Scenario                                                                                                                                                                                         | This story owns                                   | Related stories and roles                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External wallet funds Bank without established purpose or facture evidence. [UC-TREASURY-002](../accounting/journal-entry-catalogue.md#uc-treasury-002--external-receipt-pending-classification) | Keeps unmatched receipts outside invoice history. | [US-ACCOUNTS-BANK-001](../accounts/README.md#us-accounts-bank-001-fund-the-bank) — owns received funding; [US-ACCOUNTS-BANK-003](../accounts/README.md#us-accounts-bank-003-review-the-bank-position-and-history) — owns Bank history; [US-ACCT-007](../accounting/README.md#us-acct-007-review-direct-treasury-movements) — owns movement evidence and identity; [US-ACCT-010](../accounting/README.md#us-acct-010-classify-direct-external-receipts) — owns eligible receipt classification |

## FEAT-PAYGATE-005: Recall a Payment's Status by Facture ID

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PAYGATE-005: Recall a Payment's Status by Facture ID

**As a** merchant\
**I want to** look up a payment's status directly by facture ID\
**So that** I can still find a payment if the widget's `onStatus` callback never reached my page

#### Acceptance Criteria

##### Happy Path

- [ ] `AC-US-PAYGATE-005-01` A merchant can submit a facture ID and Bank address and receive that payment's real current status.

##### Business Rules

- [ ] `AC-US-PAYGATE-005-02` The same facture ID and Bank address resolve to the corresponding payment status even if the merchant page did
      not receive the widget callback.

##### Edge & Error Cases

Unknown or ambiguous facture IDs, as well as the authoritative lookup mechanism, remain product and implementation decisions for this draft
story; no error outcome is claimed as implemented.

**Dependencies:** US-PAYGATE-003

## Known Gaps

- The history producer/card tests prove frontend classification and failure/recovery with simulated Bank/RPC effects. Real-chain evidence
  for `AC-US-PAYGATE-004-01`–`AC-US-PAYGATE-004-04` remains missing or insufficient; this does not establish the full merchant history
  journey on a deployed Bank.
- A payment is reported to the customer as successful whenever the transaction receipt's status is `success`, without confirming the Bank's
  deposit event actually appears in that receipt. A transaction sent to an address with no contract code — a stale or misconfigured Bank
  address — is treated by the EVM as a no-op value transfer and can report a false success (`US-PAYGATE-003`).
- Payment history offers no filtering or pagination; a company with a long payment history sees every confirmed payment in one unbounded
  table (`US-PAYGATE-004`).
- Recall/recheck by facture ID (`US-PAYGATE-005`) has no implementation and no decided mechanism. The Reference page is a static
  illustration of the intended request/response shape only.

## Implementation Evidence

**Implementation evidence reviewed against:** `00d699610bb0caa1dab2251174158af2b94b3fe3`

- [Setup page](../../../app/src/views/team/[id]/PaymentGate/IntegrationView.vue), combining
  [Bank address + embed snippet, with a snippet format selector and explicit no-Bank/no-widget-URL states](../../../app/src/components/sections/PaymentGateView/IntegrationCard.vue),
  [HTML / Vue 3 / React snippet builders](../../../app/src/utils/paymentGate/widgetSnippet.ts),
  [accepted-token configuration](../../../app/src/components/sections/PaymentGateView/TokenConfigCard.vue), a
  [live widget preview](../../../app/src/components/sections/PaymentGateView/WidgetPreviewCard.vue), and their shared
  [pane markup](../../../app/src/components/sections/PaymentGateView/PaymentGateWidgetView.vue) (`US-PAYGATE-001`, `002`).
- [Widget entry point](../../../app/src/widget/main.ts) — including its
  [misconfigured-embed fallback](../../../app/src/widget/WidgetMisconfigured.vue) for a `<script>` tag missing `data-bank`/`data-token` —
  [payment flow](../../../app/src/widget/payment.ts), [widget root component](../../../app/src/widget/WidgetApp.vue), and the
  [facture-ID calldata encoding](../../../app/src/utils/paymentGate/factureCalldata.ts) (`US-PAYGATE-002`, `003`).
- [History page](../../../app/src/views/team/[id]/PaymentGate/HistoryView.vue),
  [history table card](../../../app/src/components/sections/PaymentGateView/HistoryCard.vue),
  [transaction-detail slide-over](../../../app/src/components/ui/TransactionDetailSlideover.vue), and
  [useFactureHistory](../../../app/src/composables/paymentGate/useFactureHistory.ts) (`US-PAYGATE-004`).
- [Reference page](../../../app/src/views/team/[id]/PaymentGate/ReferenceView.vue) and its
  [recall-by-facture-ID card](../../../app/src/components/sections/PaymentGateView/ReferenceCard.vue) (`US-PAYGATE-005`).
- [Widget error decoder](../../../app/src/widget/errorMessage.ts) and
  [shared contract-error catalog](../../../app/src/utils/errors/contractCatalog.ts) (`US-PAYGATE-003`). The
  [contract interaction guide](../../implementation/contract-interactions/README.md#invariants-and-failure-behaviour) describes how the
  message uses partial error details.
- [Current Bank contract](../../../contract/contracts/Bank.sol) — the on-chain target every payment settles into.
- [Facture-ID calldata encoding tests](../../../app/src/utils/paymentGate/__tests__/factureCalldata.spec.ts),
  [widget payment-flow tests](../../../app/src/widget/__tests__/payment.spec.ts),
  [widget entry-point tests](../../../app/src/widget/__tests__/main.spec.ts),
  [error-message decoding tests](../../../app/src/widget/__tests__/errorMessage.spec.ts),
  [embed snippet builder tests](../../../app/src/utils/paymentGate/__tests__/widgetSnippet.spec.ts), and
  [Setup page integration-card tests](../../../app/src/components/sections/PaymentGateView/__tests__/IntegrationCard.spec.ts).

### History availability and recovery

The history read model combines the Bank event feed and individual transaction-calldata queries. Its `data` holds resolved payments and
unresolved transaction hashes; `status` distinguishes loading, complete, partial and unavailable history, and `refetch` retries only
unresolved calldata or a failed/partial Bank source. This is a multi-source read model rather than a second owner of query state: TanStack
owns the underlying caches, errors and request lifecycle. The merchant card reuses the
[transaction history availability alert](../../../app/src/components/sections/TransactionHistoryStatusAlert.vue) and keeps usable rows
visible while showing an incomplete/error state and its `Try again` action.

Successful raw calldata is cached by configured chain and transaction hash with infinite freshness while retained in the query cache. Adding
a deposit or remounting the view reuses retained successes. Failed lookups remain query errors (`retry: false`) until a manual retry or a
later observer starts a new attempt; they are never cached as confirmed absence of a facture. A successful plain deposit is excluded by the
existing decoder, while missing or invalid transaction input remains unresolved. Bank scan gaps, timestamp gaps and refresh errors also keep
history incomplete. A true `No payments yet.` state appears only after a complete read, including a successful classification of all
candidate deposits.

The [real history producer and merchant recovery tests](../../../app/src/composables/paymentGate/__tests__/useFactureHistory.spec.ts) mount
actual Vue Query observers, the real facture decoder, the history card/table and shared availability alert; only Bank/RPC effects are
simulated. They establish frontend failure/recovery guarantees, not a real-chain settlement result, deployed behavior or human acceptance.
Existing chain-integrated history evidence gaps remain unchanged.

### Test-suite ownership

- [History producer and recovery tests](../../../app/src/composables/paymentGate/__tests__/useFactureHistory.spec.ts)
- [Token configuration card tests](../../../app/src/components/sections/PaymentGateView/__tests__/TokenConfigCard.spec.ts) and
  [transaction detail tests](../../../app/src/components/ui/__tests__/TransactionDetailSlideover.spec.ts)

## Related Documentation

- [Bank contract behaviour](../../contracts/features/bank/README.md)
- [Transaction History implementation](../../implementation/transaction-history/README.md)
- [Product feature inventory](../README.md)

_[← Back to feature inventory](../README.md)_
