# Profile — User Stories

**Scope:** Updating the authenticated portal user's display name and profile image from the client navigation

**Last reviewed:** Not yet reviewed

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).

## Product Model

A portal user has a wallet address and a profile identity. The wallet address identifies the user and cannot be edited from this journey.
The display name and profile image can be changed from the client navigation and are saved through the user profile API.

## Lifecycle

1. An authenticated portal user opens the profile action from the navigation.
2. The user changes the display name or selects a supported profile image.
3. A successful image upload supplies the image URL to the profile draft.
4. Saving persists the changed identity and refreshes the displayed profile.

## Use-Case Diagram

This view mirrors the [status overview](#status-overview): actors, story identifiers and statuses describe the documented product contract,
not current access, test results or a new acceptance assessment. Update the diagram when the corresponding overview changes.

```mermaid
flowchart LR
  actor0["Portal user"]
  subgraph module["Module use cases"]
    uc0(["Update profile identity<br/>US-PROFILE-001 · 🚧 In Progress"])
  end
  actor0 --- uc0
```

## Status Overview

| User Story                                                | Feature                 | Actor       | Status         | Intended Scope |
| --------------------------------------------------------- | ----------------------- | ----------- | -------------- | -------------- |
| [US-PROFILE-001](#us-profile-001-update-profile-identity) | Update profile identity | Portal user | 🚧 In Progress | Not assessed   |

## Test Coverage Overview

Coverage targets assess the required proof below, not the latest test run. The reviewed tests provide only partial evidence; other
candidates and required boundaries remain unverified, so the coverage target is not yet assessed. A mocked browser journey exercises a name
update but not the complete image journey or real API hand-off.

| User Story     | Main Journey | Coverage Target             | Gaps                                          |
| -------------- | ------------ | --------------------------- | --------------------------------------------- |
| US-PROFILE-001 | 🚧 Partial   | ⚠️ 0/9 met · 9 insufficient | `AC-US-PROFILE-001-01`–`AC-US-PROFILE-001-09` |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md). Multiple IDs for one AC are cumulative.

## FEAT-PROFILE-001: Update Profile Identity

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-PROFILE-001: Update Profile Identity

**As a** portal user\
**I want to** update my display name and profile image\
**So that** the portal presents my current identity to other users

#### Acceptance Criteria

##### Happy Path

- [x] `AC-US-PROFILE-001-01` An authenticated portal user can open the profile form from the client navigation and save a changed display
      name or profile image.
- [x] `AC-US-PROFILE-001-02` A successful profile-image upload applies the returned URL to the profile draft before it is saved.

##### Business Rules

- [x] `AC-US-PROFILE-001-03` The wallet address is displayed but is not editable in the profile form.
- [ ] `AC-US-PROFILE-001-04` A display name must contain between 3 and 100 characters.
- [x] `AC-US-PROFILE-001-05` A profile image must use a supported image type and be no larger than 10 MB.
- [x] `AC-US-PROFILE-001-08` Profile identity surfaces show the user's current name and image when available and use a fallback identity
      when either value is absent.
- [x] `AC-US-PROFILE-001-09` A user can update only their own profile; a missing or different authenticated wallet is rejected.

##### Edge & Error Cases

- [x] `AC-US-PROFILE-001-06` An invalid image is rejected without changing the profile draft.
- [x] `AC-US-PROFILE-001-07` An upload or profile-save failure leaves the form available and exposes the failure to the user.

#### Test Coverage

| Acceptance Criterion   | Proof Strategy                                                | Current Evidence | Status          |
| ---------------------- | ------------------------------------------------------------- | ---------------- | --------------- |
| `AC-US-PROFILE-001-01` | `PS-FRONTEND-E2E` + `PS-BACKEND-UNIT` + `PS-FRONTEND-BROWSER` | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-02` | `PS-FRONTEND-E2E` + `PS-FRONTEND-UNIT`                        | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-03` | `PS-FRONTEND-UNIT`                                            | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-04` | `PS-FRONTEND-UNIT` + `PS-BACKEND-UNIT`                        | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-05` | `PS-FRONTEND-UNIT`                                            | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-06` | `PS-FRONTEND-UNIT`                                            | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-07` | `PS-FRONTEND-BROWSER` + `PS-FRONTEND-UNIT`                    | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-08` | `PS-FRONTEND-UNIT`                                            | None verified    | ⚠️ Insufficient |
| `AC-US-PROFILE-001-09` | `PS-BACKEND-UNIT`                                             | None verified    | ⚠️ Insufficient |

**Dependencies:** An authenticated portal user and the user-profile API

## Implementation Evidence

**Implementation evidence reviewed against:** `162ba4cb44b1b44b619a17d096c1c86b4404b6e9`

- [Navigation profile entry](../../../app/src/components/layout/NavBar.vue) and
  [sidebar profile entry](../../../app/src/components/ui/SidebarLayout.vue)
- [Profile form](../../../app/src/components/forms/EditUserForm.vue) and
  [profile-image upload](../../../app/src/components/forms/ProfileImageUpload.vue)
- [User profile query and update mutation](../../../app/src/queries/user.queries.ts) and
  [single-file upload mutation](../../../app/src/queries/file.queries.ts)
- [User API controller](../../../backend/src/controllers/userController.ts)
- [User request schema](../../../backend/src/validation/schemas/user.ts) and
  [user-schema tests](../../../backend/src/validation/schemas/__tests__/user.test.ts)
- [Profile-image component tests](../../../app/src/components/forms/__tests__/ProfileImageUpload.spec.ts) and
  [profile form tests](../../../app/src/components/forms/__tests__/EditUserForm.spec.ts)

### Test-suite ownership

- [Profile browser test with a simulated backend](../../../app/test/e2e/profile-session.spec.ts),
  [profile form tests](../../../app/src/components/forms/__tests__/EditUserForm.spec.ts),
  [profile API tests](../../../app/src/api/__tests__/user.api.spec.ts), and
  [profile-image upload tests](../../../app/src/components/forms/__tests__/ProfileImageUpload.spec.ts)
- [Profile navigation tests](../../../app/src/components/layout/__tests__/NavBar.spec.ts),
  [sidebar tests](../../../app/src/components/ui/__tests__/SidebarLayout.spec.ts), and
  [user-identity tests](../../../app/src/components/ui/__tests__/UserIdentity.spec.ts)
- [User API controller tests](../../../backend/src/controllers/__tests__/userController.test.ts) and
  [user request-schema tests](../../../backend/src/validation/schemas/__tests__/user.test.ts)

## Known Gaps

The following gaps describe the assertions examined so far. They do not establish that no other relevant tests exist; each required strategy
still needs a complete assessment. Authentication, persistence and upload dependencies are simulated in the focused tests cited below.

- `AC-US-PROFILE-001-01`: the reviewed backend test mocks authentication and persistence; the browser test stubs the API and checks a name
  change, not an image change. Neither establishes real persistence of the complete update.
- `AC-US-PROFILE-001-02` and `001-03`: the reviewed tests do not establish that the emitted image URL updates the parent draft or that the
  displayed wallet address cannot be edited.
- `AC-US-PROFILE-001-05`–`001-07`: the reviewed tests do not establish the exact allowed image-size boundary, an unchanged draft after
  rejection, or that the form remains available after an error.
- `AC-US-PROFILE-001-08` and `001-09`: the reviewed tests do not establish independent missing-field fallbacks across profile surfaces or
  that rejected requests cannot update a profile; the own-profile route tests simulate authentication and persistence.
- `AC-US-PROFILE-001-04`: the backend request schema accepts names of one or two characters, while the criterion requires at least three.
  The frontend representative test checks the two invalid samples but does not assert acceptance at the exact valid boundaries. The backend
  schema test covers the maximum, not the minimum. This assessment does not claim that an HTTP request or a database update was executed.

## Related Documentation

- [File Storage implementation](../../implementation/file-storage/README.md)
- [Request Validation implementation](../../implementation/request-validation/README.md)
- [Client data access implementation](../../implementation/client-data-access/README.md)
- [Authentication](../authentication/README.md)

_[← Back to feature inventory](../README.md)_
