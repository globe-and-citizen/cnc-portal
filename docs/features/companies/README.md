# Companies and Workspace — User Stories

**Scope:** Finding, creating, opening, managing, pausing, hiding, and permanently deleting a company workspace, including its initial
Officer-contract setup and membership

**Last reviewed:** 2026-08-27

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

- A **company workspace** is a company represented by the technical `team` record. Members can discover it from the Companies route and open
  it at `/teams/:id`; this document uses _company_ for the product outcome and _team_ only for technical identifiers.
- A **company owner** is the connected creator. The owner can change the company metadata, manage membership, archive or restore the
  workspace, and delete it. A **company member** can open its workspace and choose whether it appears in their own Companies list.
- **Hidden** is a per-member list preference: it does not change the workspace or another member's list. **Archived** is a workspace
  lifecycle state: it removes the company from the normal list and freezes company writes until its owner restores it.
- The connected creator becomes the company owner and is added to the company's members. A company can share a display name with another
  company; the backend assigns a unique slug for routing and storage.
- The Companies client always requests the connected member's explicitly scoped list. Platform-wide company inspection is an
  administrator-only Backoffice capability, not another way for a member to discover companies.
- Initial **Officer-contract setup** is separate from company creation. The owner supplies the SHER name and symbol, deploys the Officer
  suite, and registers the resulting Officer generation with the company.
- The owner may defer Officer setup or Safe setup. Safe deployment and import are documented by
  [US-ACCOUNTS-SAFE-001](../accounts/README.md#us-accounts-safe-001-set-up-and-manage-the-company-safes).
- The Company workspace's **Treasury Overview** includes the default Safe's Gateway fiat total, including its other valued token holdings.
  All account contributions use the selected display currency, which defaults to USD. The Safe contribution shares its cached balance query
  and refresh rules with Safe Account. It keeps the numeric display and counts the provider's valued total even when another returned token
  has no price; an absent or invalid total falls back to zero.
- Companies list cards use that same Safe valuation alongside the other registered treasury accounts. Their account proportions use the
  underlying values before display rounding. A positive treasury value below the displayed cent precision is shown as less than one cent, so
  a funded account is not presented as an empty treasury.
- The shared `/teams/:id/...` route namespace also hosts feature-specific child routes. Community Credit's optional round-view segment is
  specified in the [Community Credit documentation](../community-credit/README.md).

## Lifecycle

```mermaid
flowchart LR
    List[Member opens Companies] --> Existing[Browse accessible active companies]
    List --> Details[Enter company details]
    Details --> Members[Optionally add initial members]
    Members --> Workspace[Create company workspace]
    Workspace --> Officer[Choose SHER name and symbol]
    Officer --> Deploy[Deploy and register Officer suite]
    Officer --> DeferOfficer[Set up Officer later]
    Existing --> Open[Open workspace]
    Workspace --> Open
    Deploy --> Open
    DeferOfficer --> Open
    Open --> Manage[Owner manages metadata and membership]
    Manage --> Active[Active workspace]
    Active --> Archive[Owner archives workspace]
    Archive --> Archived[Archived workspace]
    Archived --> Restore[Owner restores workspace]
    Restore --> Active
    Open --> Visibility[Member hides or shows workspace in own list]
    Open --> Pin[Member pins or unpins workspace in own list]
    Open --> Delete[Owner permanently deletes workspace]
```

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Company creator"]
  actor1["Company owner"]
  actor2["Company member"]
  subgraph module["Module use cases"]
    uc0(["Create a company workspace<br/>US-COMPANIES-001 · ✅ Done"])
    uc1(["Deploy the initial Officer contract suite<br/>US-COMPANIES-002 · ✅ Done"])
    uc2(["Browse and open my companies<br/>US-COMPANIES-003 · ✅ Done"])
    uc3(["Update company details<br/>US-COMPANIES-004 · ✅ Done"])
    uc4(["Manage company members<br/>US-COMPANIES-005 · ✅ Done"])
    uc5(["Archive or restore a company<br/>US-COMPANIES-006 · ✅ Done"])
    uc6(["Control my company-list visibility<br/>US-COMPANIES-007 · ✅ Done"])
    uc7(["Permanently delete a company<br/>US-COMPANIES-008 · ✅ Done"])
    uc8(["Pin a company in my lists<br/>US-COMPANIES-009 · 🧪 Validation"])
  end
  actor0 --- uc0
  actor1 --- uc1
  actor2 --- uc2
  actor1 --- uc3
  actor1 --- uc4
  actor1 --- uc5
  actor2 --- uc6
  actor1 --- uc7
  actor2 --- uc8
```

## Status Overview

| User Story                                                                      | Feature                                   | Actor           | Status        | Intended Scope |
| ------------------------------------------------------------------------------- | ----------------------------------------- | --------------- | ------------- | -------------- |
| [US-COMPANIES-001](#us-companies-001-create-a-company-workspace)                | Create a company workspace                | Company creator | ✅ Done       | Not assessed   |
| [US-COMPANIES-002](#us-companies-002-deploy-the-initial-officer-contract-suite) | Deploy the initial Officer contract suite | Company owner   | ✅ Done       | Not assessed   |
| [US-COMPANIES-003](#us-companies-003-browse-and-open-my-companies)              | Browse and open my companies              | Company member  | ✅ Done       | Not assessed   |
| [US-COMPANIES-004](#us-companies-004-update-company-details)                    | Update company details                    | Company owner   | ✅ Done       | Not assessed   |
| [US-COMPANIES-005](#us-companies-005-manage-company-members)                    | Manage company members                    | Company owner   | ✅ Done       | Not assessed   |
| [US-COMPANIES-006](#us-companies-006-archive-or-restore-a-company)              | Archive or restore a company              | Company owner   | ✅ Done       | Not assessed   |
| [US-COMPANIES-007](#us-companies-007-control-my-company-list-visibility)        | Control my company-list visibility        | Company member  | ✅ Done       | Not assessed   |
| [US-COMPANIES-008](#us-companies-008-permanently-delete-a-company)              | Permanently delete a company              | Company owner   | ✅ Done       | Not assessed   |
| [US-COMPANIES-009](#us-companies-009-pin-a-company-in-my-lists)                 | Pin a company in my lists                 | Company member  | 🧪 Validation | Not assessed   |

## Test Coverage Overview

Coverage targets summarize the reviewed proof for each criterion. Test references are candidates, not proof by themselves. The latest
pass/fail result belongs to CI or a test-run record. Gaps identify criteria whose required evidence is missing or insufficient; the detailed
evidence distribution remains available in the generated report instead of being repeated here.

| User Story       | Main Journey  | Coverage Target                             | Gaps                                                                                                                   |
| ---------------- | ------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| US-COMPANIES-001 | ✅ Integrated | 🔎 6/8 met · 2 unverified                   | 2 AC unverified                                                                                                        |
| US-COMPANIES-002 | ✅ Integrated | 🔎 4/8 met · 4 unverified                   | 4 AC unverified                                                                                                        |
| US-COMPANIES-003 | ✅ Integrated | 🔎 7/12 met · 5 unverified                  | 5 AC unverified                                                                                                        |
| US-COMPANIES-004 | ✅ Integrated | ⚠️ 2/6 met · 2 insufficient · 2 unverified  | `AC-US-COMPANIES-004-01`, `AC-US-COMPANIES-004-04`; 2 AC unverified                                                    |
| US-COMPANIES-005 | ✅ Integrated | ⚠️ 3/10 met · 2 insufficient · 5 unverified | `AC-US-COMPANIES-005-02`, `AC-US-COMPANIES-005-03`; 5 AC unverified                                                    |
| US-COMPANIES-006 | ✅ Integrated | ⚠️ 0/7 met · 5 insufficient · 2 unverified  | `AC-US-COMPANIES-006-01`–`AC-US-COMPANIES-006-03`, `AC-US-COMPANIES-006-06`, `AC-US-COMPANIES-006-07`; 2 AC unverified |
| US-COMPANIES-007 | ✅ Integrated | ⚠️ 2/6 met · 3 insufficient · 1 unverified  | `AC-US-COMPANIES-007-01`, `AC-US-COMPANIES-007-02`, `AC-US-COMPANIES-007-04`; 1 AC unverified                          |
| US-COMPANIES-008 | ✅ Integrated | ⚠️ 2/6 met · 1 insufficient · 3 unverified  | `AC-US-COMPANIES-008-01`; 3 AC unverified                                                                              |
| US-COMPANIES-009 | ❌ Missing    | ⚠️ 2/7 met · 1 insufficient · 4 unverified  | `AC-US-COMPANIES-009-07`; 4 AC unverified                                                                              |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-COMPANIES-001: Create a Company Workspace

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-001: Create a Company Workspace

**As a** company creator\
**I want to** create a workspace and choose its initial members\
**So that** I can begin managing my company in CNC Portal

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-001-01` A creator can enter a required company name and an optional description.
- [x] `AC-US-COMPANIES-001-02` A creator can add zero or more members by wallet address before creating the workspace.
- [x] `AC-US-COMPANIES-001-03` A successful creation adds the creator as company owner and member, persists the workspace, and advances to
      initial Officer setup.

##### Business Rules

- [x] `AC-US-COMPANIES-001-04` A company name is required before the form can advance or submit.
- [x] `AC-US-COMPANIES-001-05` Every selected member address must be a valid wallet address before the workspace can be created.
- [x] `AC-US-COMPANIES-001-06` Companies with the same display name remain distinguishable by a generated unique slug.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-001-07` Returning to the previous setup step preserves the entered company details.
- [x] `AC-US-COMPANIES-001-08` A failed create request leaves the setup form available and reports that the company was not created.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                        | Current Evidence            | Status        |
| ------------------------ | ------------------------------------- | --------------------------- | ------------- |
| `AC-US-COMPANIES-001-01` | `PS-FRONTEND-E2E`                     | Not assessed                | 🔎 Unverified |
| `AC-US-COMPANIES-001-02` | `PS-FRONTEND-E2E`                     | Not assessed                | 🔎 Unverified |
| `AC-US-COMPANIES-001-03` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E + BACKEND-UNIT | ✅ Met        |
| `AC-US-COMPANIES-001-04` | `PS-FRONTEND-BROWSER`                 | FRONTEND-BROWSER            | ✅ Met        |
| `AC-US-COMPANIES-001-05` | `PS-FRONTEND-BROWSER`                 | FRONTEND-BROWSER            | ✅ Met        |
| `AC-US-COMPANIES-001-06` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT                | ✅ Met        |
| `AC-US-COMPANIES-001-07` | `PS-FRONTEND-BROWSER`                 | FRONTEND-BROWSER            | ✅ Met        |
| `AC-US-COMPANIES-001-08` | `PS-FRONTEND-BROWSER`                 | FRONTEND-BROWSER            | ✅ Met        |

**Dependencies:** Connected user with a portal account

## FEAT-COMPANIES-002: Deploy the Initial Officer Contract Suite

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-002: Deploy the Initial Officer Contract Suite

**As a** company owner\
**I want to** deploy and register the initial Officer contract suite\
**So that** my company can use CNC Portal's contract-backed features

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-002-01` A company owner can enter the initial SHER name and symbol after the workspace is created.
- [x] `AC-US-COMPANIES-002-02` A successful deployment registers the deployed Officer address and deployment metadata with the company.
- [x] `AC-US-COMPANIES-002-03` After registration, the portal refreshes Officer data and continues to the Safe-setup step.

##### Business Rules

- [x] `AC-US-COMPANIES-002-04` Both the SHER name and symbol are required before deployment can start.
- [x] `AC-US-COMPANIES-002-05` An archived company cannot start the deployment.
- [x] `AC-US-COMPANIES-002-06` The owner can defer the Officer deployment and return to it later.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-002-07` A failed on-chain deployment is shown in the deployment step without advancing the setup flow.
- [x] `AC-US-COMPANIES-002-08` A failed Officer registration is shown separately from a failed deployment and does not report setup success.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                                             | Current Evidence | Status        |
| ------------------------ | ---------------------------------------------------------- | ---------------- | ------------- |
| `AC-US-COMPANIES-002-01` | `PS-FRONTEND-E2E`                                          | FRONTEND-E2E     | ✅ Met        |
| `AC-US-COMPANIES-002-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` + `PS-CONTRACT-UNIT` | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-002-03` | `PS-FRONTEND-E2E`                                          | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-002-04` | `PS-FRONTEND-BROWSER`                                      | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-002-05` | `PS-BACKEND-UNIT`                                          | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-002-06` | `PS-FRONTEND-BROWSER`                                      | FRONTEND-BROWSER | ✅ Met        |
| `AC-US-COMPANIES-002-07` | `PS-FRONTEND-BROWSER`                                      | FRONTEND-BROWSER | ✅ Met        |
| `AC-US-COMPANIES-002-08` | `PS-FRONTEND-UNIT`                                         | FRONTEND-UNIT    | ✅ Met        |

**Dependencies:** US-COMPANIES-001, a connected wallet, and the active network

## FEAT-COMPANIES-003: Browse and Open My Companies

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-003: Browse and Open My Companies

**As a** company member\
**I want to** find and open the companies I belong to\
**So that** I can enter the workspace I need to use

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-003-01` A member can view their active, visible companies and open one workspace from the Companies route.
- [x] `AC-US-COMPANIES-003-02` An opened workspace exposes the company metadata, members, lifecycle state, and the feature-specific
      workspace routes available to that company.
- [x] `AC-US-COMPANIES-003-03` A member can include hidden and archived companies when browsing their list.
- [x] `AC-US-COMPANIES-003-10` The Companies list presents each company's combined available treasury balance from its registered Bank,
      Safe, Expense Account, and Cash Remuneration accounts, together with the contribution of each funded account.

##### Business Rules

- [x] `AC-US-COMPANIES-003-04` The Companies list is scoped to the connected member; a member cannot request another member's company list
      or an unfiltered platform-wide list. _(API)_
- [x] `AC-US-COMPANIES-003-05` The company-detail API permits a current member to read the workspace and rejects a requester who is not a
      member.
- [x] `AC-US-COMPANIES-003-06` A hidden or archived state remains visible when that company is included in the member's list.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-003-07` A member with no matching companies receives an empty result instead of a stale workspace entry.
- [x] `AC-US-COMPANIES-003-08` A failed company-list request reports that the list could not be retrieved.
- [x] `AC-US-COMPANIES-003-09` An unavailable workspace distinguishes a removed or unknown company from another loading failure.
- [x] `AC-US-COMPANIES-003-11` A company's treasury summary distinguishes loading, unavailable, and confirmed-zero results.
- [x] `AC-US-COMPANIES-003-12` A failed treasury-account read does not discard balances successfully read from the company's other accounts.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy        | Current Evidence | Status        |
| ------------------------ | --------------------- | ---------------- | ------------- |
| `AC-US-COMPANIES-003-01` | `PS-FRONTEND-E2E`     | FRONTEND-E2E     | ✅ Met        |
| `AC-US-COMPANIES-003-02` | `PS-FRONTEND-E2E`     | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-003-03` | `PS-FRONTEND-BROWSER` | FRONTEND-BROWSER | ✅ Met        |
| `AC-US-COMPANIES-003-04` | `PS-BACKEND-UNIT`     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-COMPANIES-003-05` | `PS-BACKEND-UNIT`     | FRONTEND-E2E     | 🔎 Unverified |
| `AC-US-COMPANIES-003-06` | `PS-FRONTEND-BROWSER` | FRONTEND-BROWSER | ✅ Met        |
| `AC-US-COMPANIES-003-07` | `PS-BACKEND-UNIT`     | BACKEND-UNIT     | ✅ Met        |
| `AC-US-COMPANIES-003-08` | `PS-BACKEND-UNIT`     | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-003-09` | `PS-BACKEND-UNIT`     | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-003-10` | `PS-FRONTEND-UNIT`    | Not assessed     | 🔎 Unverified |
| `AC-US-COMPANIES-003-11` | `PS-FRONTEND-UNIT`    | FRONTEND-UNIT    | ✅ Met        |
| `AC-US-COMPANIES-003-12` | `PS-FRONTEND-UNIT`    | FRONTEND-UNIT    | ✅ Met        |

**Dependencies:** Connected user with a portal account

## FEAT-COMPANIES-004: Update Company Details

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-004: Update Company Details

**As a** company owner\
**I want to** update my company's name and description\
**So that** its workspace remains accurate

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-004-01` An owner can save updated company metadata and see it reflected in the workspace and Companies list.

##### Business Rules

- [x] `AC-US-COMPANIES-004-02` Only the company owner can update company metadata.
- [x] `AC-US-COMPANIES-004-03` Company metadata must pass the update form's validation before it is submitted.
- [x] `AC-US-COMPANIES-004-04` An archived company must be restored before its metadata can be changed.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-004-05` A rejected metadata update leaves the company unchanged and keeps the update action available with an error.
- [x] `AC-US-COMPANIES-004-06` An update against an unavailable company is rejected without creating a replacement workspace.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                            | Current Evidence | Status          |
| ------------------------ | ----------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-004-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-004-02` | `PS-BACKEND-UNIT`                         | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-004-03` | `PS-FRONTEND-BROWSER`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-004-04` | `PS-FRONTEND-BROWSER` + `PS-BACKEND-UNIT` | FRONTEND-BROWSER | ⚠️ Insufficient |
| `AC-US-COMPANIES-004-05` | `PS-FRONTEND-BROWSER`                     | FRONTEND-BROWSER | ✅ Met          |
| `AC-US-COMPANIES-004-06` | `PS-BACKEND-UNIT`                         | Not assessed     | 🔎 Unverified   |

**Dependencies:** US-COMPANIES-003

## FEAT-COMPANIES-005: Manage Company Members

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-005: Manage Company Members

**As a** company owner\
**I want to** add or remove company members\
**So that** the workspace has the right participants

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-005-01` A member can inspect the current company membership from the workspace.
- [x] `AC-US-COMPANIES-005-02` An owner can add one or more eligible users who are not already members.
- [x] `AC-US-COMPANIES-005-03` An owner can remove an existing member other than the company owner.

##### Business Rules

- [x] `AC-US-COMPANIES-005-04` Only the company owner can add or remove members.
- [x] `AC-US-COMPANIES-005-05` Each added member must provide a valid wallet address and cannot already belong to the company.
- [x] `AC-US-COMPANIES-005-06` The company owner cannot be removed from its own workspace.
- [x] `AC-US-COMPANIES-005-07` An archived company cannot add or remove members.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-005-08` A request that includes an existing member is rejected without reporting that the member was added.
- [x] `AC-US-COMPANIES-005-09` A request to remove a missing member or the company owner is rejected without changing membership.
- [x] `AC-US-COMPANIES-005-10` A rejected membership change preserves the current membership list and reports the failure.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                        | Current Evidence | Status          |
| ------------------------ | ------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-005-01` | `PS-FRONTEND-E2E`                     | FRONTEND-E2E     | ✅ Met          |
| `AC-US-COMPANIES-005-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-005-03` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-005-04` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-005-05` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-005-06` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-005-07` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-005-08` | `PS-BACKEND-UNIT`                     | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-005-09` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-005-10` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |

**Dependencies:** US-COMPANIES-003

## FEAT-COMPANIES-006: Archive or Restore a Company

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-006: Archive or Restore a Company

**As a** company owner\
**I want to** archive or restore a company\
**So that** I can pause its operations without deleting it

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-006-01` An owner can archive an active company and later restore the same company.
- [x] `AC-US-COMPANIES-006-02` An archived company is excluded from the default Companies list and remains available when archived companies
      are included.
- [x] `AC-US-COMPANIES-006-03` Restoring a company returns it to the active Companies list and re-enables its writes.

##### Business Rules

- [x] `AC-US-COMPANIES-006-04` Only the company owner can archive or restore a company.
- [x] `AC-US-COMPANIES-006-05` Archiving freezes company settings, membership, contract operations, and claims until the company is
      restored.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-006-06` A member can still change their own list visibility for an archived company without changing its archived
      state.
- [x] `AC-US-COMPANIES-006-07` A request to change other company data while archived is rejected without applying that change.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                            | Current Evidence | Status          |
| ------------------------ | ----------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-006-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-006-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-006-03` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-006-04` | `PS-FRONTEND-BROWSER`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-006-05` | `PS-BACKEND-UNIT`                         | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-006-06` | `PS-FRONTEND-BROWSER` + `PS-BACKEND-UNIT` | FRONTEND-BROWSER | ⚠️ Insufficient |
| `AC-US-COMPANIES-006-07` | `PS-FRONTEND-BROWSER` + `PS-BACKEND-UNIT` | FRONTEND-BROWSER | ⚠️ Insufficient |

**Dependencies:** US-COMPANIES-003

## FEAT-COMPANIES-007: Control My Company-List Visibility

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-007: Control My Company-List Visibility

**As a** company member\
**I want to** hide or show a company in my Companies list\
**So that** I can focus on the workspaces relevant to me

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-007-01` A member can hide a company from their own default list and show it again later.
- [x] `AC-US-COMPANIES-007-02` A member can include hidden companies while browsing, so a hidden workspace remains recoverable.

##### Business Rules

- [x] `AC-US-COMPANIES-007-03` A visibility change applies only to the requesting member's relationship with the company.
- [x] `AC-US-COMPANIES-007-04` Every current company member can change their own list visibility, including for an archived company.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-007-05` A request from someone who is not a member is rejected without changing company visibility.
- [x] `AC-US-COMPANIES-007-06` A visibility change for an unavailable company is rejected without creating a new list preference.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                            | Current Evidence | Status          |
| ------------------------ | ----------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-007-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-007-02` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT`     | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-007-03` | `PS-FRONTEND-BROWSER`                     | FRONTEND-E2E     | 🔎 Unverified   |
| `AC-US-COMPANIES-007-04` | `PS-FRONTEND-BROWSER` + `PS-BACKEND-UNIT` | FRONTEND-BROWSER | ⚠️ Insufficient |
| `AC-US-COMPANIES-007-05` | `PS-BACKEND-UNIT`                         | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-007-06` | `PS-BACKEND-UNIT`                         | BACKEND-UNIT     | ✅ Met          |

**Dependencies:** US-COMPANIES-003

## FEAT-COMPANIES-008: Permanently Delete a Company

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-008: Permanently Delete a Company

**As a** company owner\
**I want to** permanently delete a company\
**So that** a workspace that is no longer needed is removed

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-008-01` An owner can confirm permanent deletion of a company and is returned to the Companies list after it succeeds.
- [x] `AC-US-COMPANIES-008-02` Deleting a company removes its related company records through the database's cascading relationships.

##### Business Rules

- [x] `AC-US-COMPANIES-008-03` Only the company owner can permanently delete a company.
- [x] `AC-US-COMPANIES-008-04` Permanent deletion is irreversible; a member must create a new workspace instead of restoring a deleted
      company.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-008-05` Cancelling the confirmation leaves the company unchanged.
- [x] `AC-US-COMPANIES-008-06` A rejected deletion leaves the company available and reports the failure.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                        | Current Evidence | Status          |
| ------------------------ | ------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-008-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | FRONTEND-E2E     | ⚠️ Insufficient |
| `AC-US-COMPANIES-008-02` | `PS-BACKEND-UNIT`                     | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-008-03` | `PS-FRONTEND-BROWSER`                 | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-008-04` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-008-05` | `PS-FRONTEND-E2E`                     | FRONTEND-E2E     | ✅ Met          |
| `AC-US-COMPANIES-008-06` | `PS-FRONTEND-BROWSER`                 | FRONTEND-BROWSER | ✅ Met          |

**Dependencies:** US-COMPANIES-003

## FEAT-COMPANIES-009: Pin a Company in My Lists

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-COMPANIES-009: Pin a Company in My Lists

**As a** company member\
**I want to** pin a company as a favorite\
**So that** the workspaces I use most are the first ones I find

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-COMPANIES-009-01` A member can pin a company and unpin it later, and the choice is still there on their next visit.
- [x] `AC-US-COMPANIES-009-02` Pinned companies come first in the Companies list and in the team switcher.

##### Business Rules

- [x] `AC-US-COMPANIES-009-03` A pin applies only to the requesting member's relationship with the company.
- [x] `AC-US-COMPANIES-009-04` Every current company member can pin or unpin a company, including an archived one.
- [x] `AC-US-COMPANIES-009-05` A pin changes only the order of the companies listed, so a pinned company the member hid stays out of the
      default list.

##### Edge & Error Cases

- [x] `AC-US-COMPANIES-009-06` A pin requested by someone who is not a member is rejected without changing anything.
- [x] `AC-US-COMPANIES-009-07` A pin that fails to save is reported and the company keeps its previous state.

#### Test Coverage

| Acceptance Criterion     | Proof Strategy                         | Current Evidence | Status          |
| ------------------------ | -------------------------------------- | ---------------- | --------------- |
| `AC-US-COMPANIES-009-01` | `PS-FRONTEND-UNIT` + `PS-BACKEND-UNIT` | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-009-02` | `PS-BACKEND-UNIT`                      | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-009-03` | `PS-BACKEND-UNIT`                      | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-009-04` | `PS-BACKEND-UNIT`                      | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-009-05` | `PS-BACKEND-UNIT`                      | Not assessed     | 🔎 Unverified   |
| `AC-US-COMPANIES-009-06` | `PS-BACKEND-UNIT`                      | BACKEND-UNIT     | ✅ Met          |
| `AC-US-COMPANIES-009-07` | `PS-FRONTEND-UNIT`                     | None verified    | ⚠️ Insufficient |

**Dependencies:** US-COMPANIES-003, US-COMPANIES-007

## Human Validation

Validated on 2026-08-27 against the reviewed Companies journeys, role and archived-state boundaries, and the implementation evidence below.
This validation does not attest to a live on-chain Officer deployment.

## Fiat summary availability

Company-card wage and treasury estimates follow the
[shared quote policy](../../implementation/client-utilities/README.md#current-token-quote-and-fiat-availability). An unpriced nonzero wage
component keeps the wage-status label without publishing a partial amount. A configured treasury whose held balance has a null valuation
keeps the company-card total unavailable. The overview total also stays unavailable when a contributing account cannot be valued, including
an invalid provider Safe total; a contract that is absent contributes known zero. Token quantities and account access are unaffected.

## Implementation Evidence

**Implementation evidence reviewed against:** `4bef8f450b6f87a33c2eef03dae4c73f058746a1`

- [`TeamArchivedBanner.vue`](../../../app/src/components/sections/DashboardView/TeamArchivedBanner.vue)
- [`useTeamWriteGuard.ts`](../../../app/src/composables/useTeamWriteGuard.ts)

- [Member deletion](../../../app/src/components/sections/DashboardView/DeleteMemberModal.vue),
  [team state](../../../app/src/stores/teamStore.ts), and
  [archived-team mutation errors](../../../app/src/composables/useArchivedTeamMutationError.ts)
- [Companies list and action routing](../../../app/src/views/team/ListIndex.vue),
  [list-owned treasury preparation](../../../app/src/composables/useTeamListTreasuryBalances.ts),
  [company-card display model](../../../app/src/utils/teams/treasury.ts),
  [company card permissions](../../../app/src/components/sections/TeamView/TeamCard.vue), and
  [list action tests](../../../app/src/views/team/__tests__/ListIndex.actions.spec.ts)
- [Company workspace treasury overview](../../../app/src/components/sections/DashboardView/CompanyOverview.vue) reuses the
  [Safe balance query](../../../app/src/queries/safeClient.queries.ts) for its Safe contribution; its
  [component tests](../../../app/src/components/sections/DashboardView/__tests__/CompanyOverview.spec.ts) cover other-token valuation,
  aggregate totals, reactive balance and currency changes, loading, and numeric fallbacks. These shared Gateway observers automatically
  retry temporary provider failures up to three times, with HTTP 429 `Retry-After` respected. A 404 for a Safe that Safe services do not
  know is not retried, and the Safe contribution stops polling until the query is refreshed. The Safe contribution counts only the native
  coin and tokens Safe trusts, so a fake token sent to the Safe address never leaves the overview total incomplete.
- [Workspace route and unavailable-state handling](../../../app/src/views/team/%5Bid%5D/ShowIndex.vue),
  [company queries](../../../app/src/queries/team.queries.ts), [company endpoints](../../../backend/src/routes/teamRoutes.ts), and
  [company controller](../../../backend/src/controllers/teamController.ts)
- [Company-creation form](../../../app/src/components/sections/TeamView/forms/AddTeamForm.vue),
  [request validation](../../../backend/src/validation/schemas/team.ts), and
  [company-creation tests](../../../app/src/components/sections/TeamView/forms/__tests__/AddTeamForm.spec.ts)
- [Company slug generation](../../../backend/src/utils/slug.util.ts) and
  [slug-generation tests](../../../backend/src/utils/__tests__/slug.util.test.ts)
- [Initial Officer setup](../../../app/src/components/sections/TeamView/forms/InvestorContractStep.vue),
  [deferred Officer setup](../../../app/src/components/sections/TeamView/forms/ContinueAddTeamForm.vue),
  [Officer deployment composable](../../../app/src/composables/contracts/useOfficerDeployment.ts), and
  [initial Officer setup tests](../../../app/src/components/sections/TeamView/forms/__tests__/InvestorContractStep.spec.ts)
- [Company header and its lifecycle actions](../../../app/src/components/sections/DashboardView/TeamMetaSection.vue),
  [company metadata update](../../../app/src/components/sections/DashboardView/TeamMetaUpdateModal.vue),
  [archive and restore](../../../app/src/components/sections/DashboardView/TeamMetaArchiveModal.vue),
  [member visibility](../../../app/src/components/sections/DashboardView/TeamMetaVisibilityModal.vue), and
  [company deletion](../../../app/src/components/sections/DashboardView/TeamMetaDeleteModal.vue)
- [Member management](../../../app/src/components/sections/DashboardView/MemberSection.vue),
  [member controller](../../../backend/src/controllers/memberController.ts), and
  [archived-workspace action tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaActions.archived.spec.ts)
- [Archived-workspace authorization](../../../backend/src/middleware/teamAuthzMiddleware.ts) and
  [company-controller tests](../../../backend/src/controllers/__tests__/teamController.test.ts)
- [Integrated company lifecycle E2E](../../../app/test/e2e/company/company.integrated.spec.ts) and
  [integrated member visibility and archive lifecycle](../../../app/test/e2e/company/company-access.integrated.spec.ts), which exercise
  user-accessible actions against externally prepared backend, database, and chain infrastructure
- [Mocked company browser variants](../../../app/test/e2e/company/company.mocked.spec.ts), which cover validation and injected failures
  without being counted as integrated E2E evidence
- Mocked lifecycle browser variants: [details update](../../../app/test/e2e/company/company-update.spec.ts),
  [archive and restore](../../../app/test/e2e/company/company-archive.spec.ts),
  [list visibility](../../../app/test/e2e/company/company-visibility.spec.ts), and
  [deletion](../../../app/test/e2e/company/company-delete.spec.ts), driven by the
  [lifecycle backend stub](../../../app/test/e2e/company/company-lifecycle-page.ts) for the owner and member roles

### Test-suite ownership

- [Company-card tests](../../../app/src/components/__tests__/),
  [company-creation form tests](../../../app/src/components/sections/TeamView/forms/__tests__/AddTeamForm.spec.ts),
  [Officer setup tests](../../../app/src/components/sections/TeamView/forms/__tests__/InvestorContractStep.spec.ts), and
  [company-list tests](../../../app/src/views/team/__tests__/)
- [Company header tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaSection.spec.ts),
  [company update tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaUpdateModal.spec.ts),
  [company archive tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaArchiveModal.spec.ts),
  [company visibility tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaVisibilityModal.spec.ts),
  [company deletion tests](../../../app/src/components/sections/DashboardView/__tests__/TeamMetaDeleteModal.spec.ts),
  [member deletion tests](../../../app/src/components/sections/DashboardView/__tests__/DeleteMemberModal.spec.ts),
  [member-list tests](../../../app/src/components/sections/DashboardView/__tests__/MemberSection.spec.ts),
  [member form tests](../../../app/src/components/sections/DashboardView/forms/__tests__/AddMemberForm.spec.ts),
  [company treasury-list tests](../../../app/src/composables/__tests__/useTeamListTreasuryBalances.spec.ts), and
  [company store tests](../../../app/src/stores/__tests__/teamStore.spec.ts)
- [Company authorization tests](../../../backend/src/middleware/__tests__/teamAuthzMiddleware.test.ts)

## Related Documentation

- [Accounts](../accounts/README.md)
- [Contract Management](../contract-management/README.md)
- [Community Credit](../community-credit/README.md)
- [Product feature inventory](../README.md)

## Known Gaps

- `AC-US-COMPANIES-009-07`: the focused list test checks the failed-save notification with the mutation mocked, but does not assert that the
  previous pin state remains unchanged.

- The marked add/remove-member tests for `AC-US-COMPANIES-005-02` and `AC-US-COMPANIES-005-03` do not assert the saved membership change.
  The marked `AC-US-COMPANIES-006-01` backend test covers restoration but not archiving. These ACs retain integrated evidence; their backend
  obligations remain insufficient until representative assertions cover the full owned results.

_[← Back to feature inventory](../README.md)_
