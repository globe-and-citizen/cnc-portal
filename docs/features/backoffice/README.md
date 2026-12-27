# Backoffice — Module Inventory

**Scope:** Administrator-only capabilities exposed by the Nuxt dashboard

**Last verified:** 2026-08-28

The backoffice is one product surface containing several administrator modules. This README owns their current-access grouping and
navigation. Each module groups related features and their canonical user stories under `docs/features/backoffice/<module>/README.md`. The
[product catalogue](../README.md#features) lists individual features, including planned or incomplete stories.

Access requires an authenticated user with `ROLE_ADMIN` or `ROLE_SUPER_ADMIN`. Authentication and role guards are entry conditions, not
separate backoffice features.

```mermaid
flowchart TB
  admin[Platform administrator] --> guard{Authenticated admin role?}
  guard -->|No| denied[Login or access denied]
  guard -->|Yes| dashboard[Backoffice dashboard]

  dashboard --> overview[Overview and statistics]
  dashboard --> companies[Companies operations]
  dashboard --> fees[Micropayments]
  dashboard --> accounting[Polymarket accounting]
  dashboard --> restrictions[Feature restrictions]
  dashboard --> contracts[Contract operations]
```

## Use-Case Overview

The administrator participates in these areas; management of fee contracts also requires the relevant owner role. Detailed stories and their
statuses remain in the module documents linked below.

```mermaid
flowchart LR
  admin["Platform administrator"]
  owner["FeeCollector owner"]
  subgraph backoffice["Backoffice use cases"]
    stats(["Review platform statistics"])
    companies(["Inspect companies"])
    inspectfees(["Inspect fee deployments"])
    managefees(["Manage fees and collected funds"])
    accounting(["Review Polymarket accounting"])
    restrictions(["Manage feature restrictions"])
    operations(["Inspect and synchronize contract records"])
  end
  admin --- stats
  admin --- companies
  admin --- inspectfees
  admin --- accounting
  admin --- restrictions
  admin --- operations
  owner --- managefees
```

## Current Capabilities

| Capability              | User-visible outcome                                                                             | Routes                                      | Documentation                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------ |
| Overview and statistics | Inspect platform company, user, claim, wage, expense, contract, governance, and activity metrics | `/`                                         | [Canonical stories](./statistics/README.md)            |
| Companies operations    | Inspect companies, membership counts, balances, contracts, and Officer generations               | `/teams`, `/teams/:id`                      | [Canonical stories](./companies-operations/README.md)  |
| Micropayments           | Inspect versioned FeeCollectors and manage fee policy, recipients, and collected funds           | `/micropayments`                            | [Canonical stories](./micropayments/README.md)         |
| Polymarket accounting   | Reconstruct a wallet's statements, activity, and positions                                       | `/accounting`                               | [Canonical stories](./polymarket-accounting/README.md) |
| Feature restrictions    | Manage global feature states and company overrides                                               | `/features`, `/features/:id`                | [Canonical stories](./feature-restrictions/README.md)  |
| Contract operations     | Inspect deployment history and synchronize Officer version metadata                              | `/contracts/history`, `/contracts/versions` | [Canonical stories](./contract-operations/README.md)   |

## Routes That Do Not Define Backoffice Features

| Route or area              | Why it is excluded                                           |
| -------------------------- | ------------------------------------------------------------ |
| `/login`, `/access-denied` | Authentication and authorization states                      |
| `/date-picker-demo`        | Development playground                                       |
| `/stats`                   | Unlinked duplicate of the statistics exposed at `/`          |
| `/contracts`               | Placeholder landing page; no administrator outcome yet       |
| `/customers`, `/inbox`     | Nuxt dashboard template screens backed by fixture data       |
| `/settings*`               | Template profile, member, notification, and security screens |

These routes can become features only after CNC Portal provides a real user journey through them. Their presence in the filesystem or router
is not sufficient.

## Current Evidence

**Implementation evidence reviewed against:** `2edb2b55584d00ef87084f798c729713ee690842`

- [Fixture inbox list](../../../dashboard/app/components/inbox/InboxList.vue)
- [Fixture inbox message](../../../dashboard/app/components/inbox/InboxMail.vue)
- [Dashboard navigation and module entry points](../../../dashboard/app/layouts/default.vue)
- [Administrator access guard](../../../dashboard/app/middleware/auth.global.ts)
- [Overview and statistics page](../../../dashboard/app/pages/index.vue)
- [Companies operations](../../../dashboard/app/pages/teams/index.vue)
- [Micropayments](../../../dashboard/app/pages/micropayments.vue)
- [Polymarket accounting](../../../dashboard/app/pages/accounting.vue)
- [Feature restrictions](../../../dashboard/app/pages/features/index.vue)
- [Contract history](../../../dashboard/app/pages/contracts/history.vue)
- [Officer version synchronization](../../../dashboard/app/pages/contracts/versions.vue)
- [Canonical dashboard display formatting](../../../dashboard/app/utils/format/), shared by every current backoffice route

## Related Documentation

- [Product Feature Inventory](../README.md)
- [Feature Documentation Guide](../../platform/feature-specification-guide.md)
- [Feature flag evaluation](../../implementation/feature-flags/README.md)
- [Security Standards](../../platform/security.md)
- [Testing Strategy](../../platform/testing-strategy.md)
