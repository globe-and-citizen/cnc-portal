# Shared Proof Strategies

The tables list proof types identified for each application. A type can be selected as a requirement even when a particular acceptance
criterion has no test yet. Selecting a type does not claim that its tests exist for that criterion, pass, or prove it.

## Applications and test types

Test type order: `UNIT`, `BROWSER`, `E2E`.

The `UNIT` type temporarily includes both isolated and local integration tests until the planned project-wide assessment establishes a clear
separation.

### FRONTEND

| Test type | Meaning                                                                                                                                                                                                        |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a focused frontend unit, component, or local collaboration between frontend units, using the existing local frontend test suite. Record simulated dependencies and the actual boundary.                 |
| `BROWSER` | Verify a frontend interaction in a browser at the browser-acceptance boundary, without claiming an integrated full-stack journey. API or chain boundaries may be simulated or local; record which ones matter. |
| `E2E`     | Verify an integrated business journey through the browser and the real local application boundaries required by the criterion, as defined by CNC's integrated E2E profile.                                     |

### BACKEND

| Test type | Meaning                                                                                                                      |
| :-------- | :--------------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a backend rule or a local collaboration, including an HTTP API boundary. Record real and simulated dependencies.      |
| `E2E`     | Verify a backend-owned outcome through an integrated CNC business journey when the test's assertions establish that outcome. |

### CONTRACT

| Test type | Meaning                                                                                                                       |
| :-------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a contract rule, state transition or local collaboration between contracts. Record real and simulated dependencies.    |
| `E2E`     | Verify a contract-owned outcome through an integrated CNC business journey when the test's assertions establish that outcome. |

### DASHBOARD

| Test type | Meaning                                                                                            |
| :-------- | :------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a dashboard unit, component or local collaboration. Record real and simulated dependencies. |

No dedicated dashboard browser or E2E suite was identified during the inventory. Add a new type to this application when its scope and proof
boundary are defined; do not treat this absence as proof of product coverage.

## Using the types

Use `PS-<APPLICATION>-<TYPE>[-<TYPE>...]`, with the order `UNIT`, `BROWSER`, `E2E`. For example, `PS-FRONTEND-UNIT-BROWSER` requires both a
focused frontend proof and a browser-acceptance proof. An acceptance criterion can require multiple strategies, including for different
applications; every type in every assigned strategy is required.

Classify each test by the behavior its assertions establish and the real boundaries they exercise, not solely by runner, directory, script
name or fixtures. To keep the types distinct, apply this precedence: an integrated journey that meets the CNC E2E boundary is `E2E`; another
browser-acceptance test is `BROWSER`; otherwise, local unit and integration tests use `UNIT` until their separation is clearly established
for the application. Record the actual verified boundaries and dependencies alongside the evidence. A file can contain tests of different
types. The existence of a fixture or a call to a dependency alone does not prove its behavior.

A test file does not need a type prefix such as `[UNIT]` in its name. Record the relevant real and simulated boundaries with the
acceptance-criterion evidence. Security, accessibility, gas, upgrades and snapshots describe the concern or technique being tested; they can
be checked at the relevant proof type without creating an additional type by default.

For CNC, `E2E` means an integrated frontend journey with the actual local frontend, backend, database and chain boundaries needed by the
criterion; an external dependency may remain simulated. A browser test that mocks a required boundary does not establish that boundary. A
test located in the frontend can also prove a backend or contract obligation, but only when its actual assertions and boundaries establish
that obligation.

## Proof Strategy Reference

The following historical definitions remain authoritative for existing legacy assessments during the transition. Their meanings and existing
assignments are unchanged; migrate each obligation only after reviewing its evidence and boundary. The guidance in this section applies to
legacy strategies and tables.

| Strategy                      | Proof Obligation             | Required Evidence | Proof Rationale                                                                                           |
| ----------------------------- | ---------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| `PS-FRONTEND`                 | Frontend rule                | Frontend          | A client-side rule, derivation, or state transition needs a focused frontend assertion.                   |
| `PS-BACKEND`                  | Backend rule                 | Backend           | An API rule, authorization decision, or persisted outcome needs a backend assertion.                      |
| `PS-CONTRACT`                 | Contract rule                | Contract          | An on-chain rule or state transition needs a contract assertion.                                          |
| `PS-DASHBOARD`                | Dashboard rule               | Dashboard         | A backoffice presentation or local interaction needs a dashboard assertion.                               |
| `PS-BROWSER`                  | Browser behavior             | Mocked browser    | A user interaction or controlled failure branch needs browser evidence with explicit mocked dependencies. |
| `PS-FRONTEND-INTEGRATED`      | Integrated client journey    | Integrated E2E    | Client behavior must work in the primary integrated browser journey, not only in isolation.               |
| `PS-API-INTEGRATED`           | Real API boundary            | Integrated E2E    | The browser/API hand-off and resulting user-visible state must work together.                             |
| `PS-CHAIN-INTEGRATED`         | Real chain boundary          | Integrated E2E    | A browser journey must use the real chain and observe the intended state or transaction outcome.          |
| `PS-FULL-STACK-INTEGRATED`    | Real API and chain boundary  | Integrated E2E    | Browser, API, and chain must jointly produce the observable outcome.                                      |
| `PS-DASHBOARD-INTEGRATED`     | Integrated dashboard journey | Integrated E2E    | A dashboard journey must produce the user-visible result through its real required dependencies.          |
| `PS-DASHBOARD-API-INTEGRATED` | Real dashboard/API boundary  | Integrated E2E    | A dashboard action must cross the real API boundary and show the resulting state.                         |

Several IDs on one acceptance criterion mean **all** listed obligations are required. Each ID has its own row and status; the criterion
counts as met only when every row is `✅ Met`. Choose proof obligations from the AC's actual owners and material boundaries, not every
technology used by its journey. If the backend owns a rule, authorization decision, or persisted outcome, require `PS-BACKEND`; if a
contract owns an on-chain rule or state transition, require `PS-CONTRACT`. An integrated test does not replace either focused test. A layer
that only transports data does not automatically own the AC.

For an AC with frontend-owned behavior, require `PS-FRONTEND` for an independently failing client rule, `PS-BROWSER` for a user interaction
or controlled error branch, or an integrated ID when the real hand-off is the behavior to prove. Do not automatically require a frontend
test for a backend-only or contract-only rule, or a unit test when the same frontend behavior is already fully proved at the appropriate
browser boundary. Add multiple IDs when distinct rules or boundaries can fail independently. Focused frontend and backend tests do not imply
`PS-API-INTEGRATED`; focused browser and contract tests do not imply `PS-CHAIN-INTEGRATED`.

`Current Evidence` lists every test type directly linked to the AC through representative `AC-US-*` references, even when that type does not
satisfy the strategy on the row. Repeat the same complete inventory on every row of a multi-strategy AC; use `None linked` only when the AC
has no direct references. Each row's status compares its own required evidence with that inventory. A static reference is not by itself an
assertion review or a passing-run report; keep a conservative `⚠️ Insufficient` or `🔎 Unverified` status when the linked assertion has not
established the full obligation. Latest executions belong in CI and test-run records. The
[CNC Feature Evidence and Traceability](../platform/feature-evidence-and-traceability.md) owns the per-story table format and review rules.
