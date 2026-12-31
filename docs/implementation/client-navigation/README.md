# Client Navigation — Implementation

**Scope:** Shared client routing, authentication redirects, application-shell route rendering, and sidebar navigation for the portal.

**Last verified:** 2026-09-08

This capability owns the shared navigation boundary. Product goals, permissions, and acceptance criteria remain in the linked feature
READMEs.

## Consumers

- [Authentication](../../features/authentication/README.md) relies on the route guard around the login journey.
- [Companies](../../features/companies/README.md), [Accounts](../../features/accounts/README.md),
  [Payroll](../../features/payroll/README.md), and [Accounting](../../features/accounting/README.md) use team-scoped routes and sidebar
  entries.
- [Community Credit](../../features/community-credit/README.md) and [Board Elections](../../features/elections/README.md) use the same
  workspace and Administration navigation.
- The [Product Feature Inventory](../../features/README.md) records the currently reachable client capabilities.

## Runtime Model

```mermaid
flowchart LR
  browser[Browser location] --> router[Vue Router]
  router --> guard{Authentication guard}
  guard -->|unauthenticated| login[Login named view]
  guard -->|authenticated| route[Lazy-loaded route component]
  route --> app[Application shell]
  app --> sidebar[Sidebar layout]
  router --> navigation[Sidebar navigation composable]
  team[Team store] --> navigation
  user[Session composable] --> navigation
  navigation --> sidebar
```

## Main Flow

1. Vue Router resolves the browser location. The root location redirects to the Companies route and team routes resolve under a team ID.
2. The guard waits for the backend's response when restoring a saved session. It directs unauthenticated visitors to Login and redirects
   authenticated visitors from Login to Companies.
3. The application shell renders the named login view or, for an authenticated session, the team workspace and its default route view. An
   account mismatch retains the account lock. Otherwise, an unexpected or unknown wallet network replaces the workspace with the
   [shared network lock](../../features/authentication/README.md#us-auth-004-resume-after-a-wallet-network-change), unmounting its dialogs.
   Returning to the configured network renders the same route without navigation or another login.
4. The sidebar derives its entries, disabled state, active section, and active child from the current route plus the current team and user.
5. Accounting report and account-assignment routes render below one persistent Accounting parent route. Moving between children replaces
   only the nested view; changing the team replaces the parent and its team-scoped journal.

## Invariants and Failure Behaviour

- Route records lazy-load their view components; the shared router owns their names, paths, redirects, and authentication redirect policy.
- Board Proposals is suspended and has no active portal journey. Its routes and sidebar entry are removed. Election creation and Safe
  transaction proposals remain separate journeys.
- Login, the wallet lock screens, and the protected workspace are mutually exclusive rendering branches.
- Workspace navigation remains disabled until the URL or team store identifies a current team.
- A parent menu section is active and initially open when its route-name group matches the current route. The sidebar keeps at most one
  manually expanded section open at a time.
- Sidebar targets use named routes. A route-name change therefore requires the corresponding navigation target and its regression coverage
  to be updated together.
- Team-route outlet keys remain stable across sibling Accounting reports for one team and change with the team identifier. This preserves
  the Accounting read-model owner without allowing state to cross company boundaries.

The team shell's active observers synchronize missing contract metadata and payroll once contracts are available. The routed Accounting
owner remains keyed by company rather than by report navigation. These lifecycle owners do not rely on an additional route/Officer/count
observer with no side effect; removing that inert observer does not replace or alter synchronization or route-owner rules.

## Implementation Evidence

**Implementation evidence reviewed against:** `162ba4cb44b1b44b619a17d096c1c86b4404b6e9`

- [`NavBreadcrumb.vue`](../../../app/src/components/layout/NavBreadcrumb.vue)
- [`NotificationDropdown.vue`](../../../app/src/components/layout/NotificationDropdown.vue)

- [Team selection menu](../../../app/src/components/layout/TeamSelectMenu.vue)
- [Router definition and authentication guard](../../../app/src/router/index.ts)
- [Team route-owner lifetime](../../../app/src/views/team/%5Bid%5D/ShowIndex.vue)
- [Application shell and route-view rendering](../../../app/src/App.vue)
- [Sidebar layout and controlled accordion](../../../app/src/components/ui/SidebarLayout.vue)
- [Sidebar navigation derivation](../../../app/src/composables/useSidebarNavItems.ts)
- [Router behaviour tests](../../../app/src/router/__tests__/index.spec.ts)
- [Team route-owner tests](../../../app/src/views/team/%5Bid%5D/__tests__/ShowIndex.spec.ts)
- [Sidebar navigation behaviour tests](../../../app/src/composables/__tests__/useSidebarNavItems.spec.ts)
- [Sidebar layout tests](../../../app/src/components/ui/__tests__/SidebarLayout.spec.ts)
- [Breadcrumb tests](../../../app/src/components/layout/__tests__/NavBreadcrumb.spec.ts),
  [notification navigation tests](../../../app/src/components/layout/__tests__/NotificationDropdown.spec.ts), and
  [team-selection navigation tests](../../../app/src/components/layout/__tests__/TeamSelectMenu.spec.ts)

## Related Documentation

- [Product Feature Inventory](../../features/README.md)
- [Authentication implementation](../authentication/README.md)
- [Implementation Documentation Guide](../../platform/implementation-documentation-guide.md)
