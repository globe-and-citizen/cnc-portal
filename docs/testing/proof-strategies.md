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

| Test type | Meaning                                                                                                                 |
| :-------- | :---------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a backend rule or a local collaboration, including an HTTP API boundary. Record real and simulated dependencies. |
| `E2E`     | Verify a backend journey directly through the real API and database, without starting the journey in the frontend.      |

### CONTRACT

| Test type | Meaning                                                                                                                                            |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a contract rule, state transition or local collaboration between contracts. Record real and simulated dependencies.                         |
| `E2E`     | Verify a contract journey directly through its actual on-chain operations and required dependencies, without starting the journey in the frontend. |

### DASHBOARD

| Test type | Meaning                                                                                                                                                              |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNIT`    | Verify a dashboard unit, component or local collaboration.                                                                                                           |
| `E2E`     | Verify a dashboard user journey through the real application boundaries required by the criterion. This type is planned; no dedicated suite has yet been identified. |

The absence of an identified dashboard E2E suite does not remove an existing requirement for an integrated dashboard journey.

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

An E2E strategy identifies the application where the journey starts. A frontend E2E journey can verify its real backend and contract
boundaries together. A backend E2E journey starts directly at the real API and database; a contract E2E journey starts directly at the
contract boundary. Do not add another application's E2E strategy merely because the frontend journey crosses that application.

For each criterion, its E2E journey must exercise the real application boundaries needed for the required outcome. When the outcome requires
the API and chain to work together, the same frontend E2E journey must verify both. Unrelated external services may remain simulated. A test
that mocks a required boundary does not establish that boundary. The existence of a test does not by itself prove its assertions, a passing
run, or product acceptance.
