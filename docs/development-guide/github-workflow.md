# CNC-specific GitHub workflow

Use `w3-git-github` as the primary Git and GitHub lifecycle workflow. This guide adds CNC-specific requirements. Use `gh` under `AGENTS.md`
and follow the shared contribution contract.

## Sprint, Goal and Release issue titles

Follow the shared
[Sprint, Goal, release issue and promotion PR title rules](../../.github/copilot-instructions/commit-conventions.md#sprint-goal-and-release-issue-titles).
That guide owns the formats for every contributor; this section retains the existing navigation anchor.

## Create or organize an issue

1. Search open issues before creating a duplicate. For audits, fetch `origin/develop` and compare delivered code before treating an item as
   shipped.
2. Resolve the assignee dynamically unless the user names another owner:

   ```bash
   gh api user --jq .login
   ```

3. Give the issue a concise problem, scope boundary, acceptance criteria, and validation evidence expected. Complete its relationship plan
   using [Development Relationship Validation](../../docs/development-guide/relationship-validation.md), including affected consumers,
   applicability, and completion proposals. Assign it to the current authenticated user.
4. Identify the native parent before creating or reusing an issue. Attach Goals and transverse categories to the Sprint. Keep work directly
   required by a Goal under that Goal; otherwise use the category matching the work as described in
   [CONTRIBUTION.md](../../CONTRIBUTION.md#sprint-categories). A native issue has one parent; use links for additional classification.
   Attach backlog work under its appropriate backlog parent. Establish any missing parent before attaching a child; do not leave work
   orphaned. Verify cross-repository relationships and report any unsupported relationship. Attach a child using its database id:

   ```bash
   CHILD_ID=$(gh api "repos/globe-and-citizen/cnc-portal/issues/<child-number>" --jq .id)
   gh api --method POST "repos/globe-and-citizen/cnc-portal/issues/<parent-number>/sub_issues" -F sub_issue_id="$CHILD_ID"
   ```

   Before starting work during an active Sprint, include the delivery scope in that Sprint. Identify the current Sprint from its plan and
   Project iteration; do not infer the Sprint from the calendar alone. Read each work issue and its complete native parent chain through the
   Sprint root, including cross-repository ancestors. A matching iteration, a checklist entry, or a related-issue link does not replace this
   chain. For a new or reused backlog issue outside the current tree, place the committed scope under the appropriate current Goal or
   category. If its entire scope is moving, reparent it and retain links to its former context; if only part is committed, create or reuse a
   bounded delivery issue under the current Sprint and link it to the older issue without moving unrelated scope. Preserve previous Sprint
   outcomes, dates, acceptance and other descendants; reconcile both affected parent chains and Project fields. Verify the full resulting
   chain and the relevant parent child lists by readback. If the Sprint, scope, ownership, or supported native relationship is unclear,
   leave the discrepancy visible and resolve it before treating placement as complete; do not silently assign unrelated work to the Sprint.

5. Create specific Sprint outcomes using the [Sprint Goal template](../../.github/ISSUE_TEMPLATE/sprint_goal.md) and transverse coordinators
   using the [Sprint Category template](../../.github/ISSUE_TEMPLATE/sprint_category.md). Preserve Goal outcomes and keep delivery criteria
   and evidence on each owning issue.
6. Add the issue to the CNC Kanban Board and initialize every applicable field using the
   [Kanban Project field contract](../../docs/development-guide/kanban-project.md). Inspect live field options and iterations, set Size,
   Status and Priority, resolve Sprint Iteration from agreed scope, and assess Blocking and actual implementation dates. This also applies
   to reused issues and cross-repository children. Do not rely on auto-add workflows or native parent attachment to populate the card.
7. Read back the child's native parent, the parent's sub-issue list, and the exact Project item with all applicable fields. Resolve any
   mismatch before treating issue setup as complete; report unavailable access or missing evidence explicitly.

## Maintain the issue's kanban card

1. Before implementation, verify the full native Sprint ancestry as described above, then verify the tracking issue's membership and fields
   under the [field contract](../../docs/development-guide/kanban-project.md). When implementation actually begins, set Start date and the
   appropriate Status. Preserve an earlier evidenced Start date when resuming work.
2. At implementation completion, set End date to the actual finish date and move to Implementation Done or Validation as appropriate.
   Required review or acceptance remains pending under the issue's own criteria.
3. On an agreed scope, Sprint, priority, blocker or lifecycle change, reconcile the affected card fields. Reopening implementation clears
   its current End date while preserving the previous completion evidence and original Start date.
4. At closure and any eligible parent closure, reconcile each issue's own fields and required validation; do not copy a child's dates or
   completion status into its parent.
5. Read back the exact Project item after each update. Check the lifecycle's required values and justified blanks before reporting success;
   preserve unrelated Project cards and manual values unless the authorized change requires correcting them.

## Propagate issue changes through the hierarchy

Each level owns a different contract. Classify an issue by its role and agreed scope, not merely by the presence of children:

| Level                          | Information it owns                                                                                       | When an update is warranted                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Ordinary parent or coordinator | Delivery lots, dependencies, sequence, integration milestones, remaining work and technical blockers.     | A child changes a coordinated deliverable, dependency, milestone or blocker.                                 |
| Sprint Goal                    | Expected outcome, exit criteria, required evidence, owner/validator acceptance and risks to that outcome. | A result or criterion is achieved, becomes blocked, needs a decision, or lacks required proof or acceptance. |
| Sprint plan                    | Agreed objectives and scope, major Sprint-level blockers, arbitrations and verified Goal outcomes.        | Commitments change, a major blocker needs Sprint-level action, or a Goal outcome is verified.                |

Goals may be Product, Quality, Technical, Documentation, or another agreed outcome type. Do not force technical or coordination outcomes
into product User Stories. Routine PR publication, commits, CI runs and test logs belong on the delivery issue or PR.

Use `w3-git-github` to trace impacts through ancestors, sibling branches and descendants, update affected issues, and report the results to
the user in its shared format. Reconcile both parent chains when scope moves. Apply the role-specific boundaries above and the
[Kanban Project field contract](./kanban-project.md).

Update the Sprint root only for a change to agreed objectives or scope, a major Sprint-level blocker, or a verified Goal outcome. PR
publication, commits, CI, tests and a PR merge alone do not meet that threshold. Keep execution logs on the delivery issue or PR; do not add
a technical progress journal to the Sprint plan.

## Reassess and close parents after delivery

Follow `w3-git-github` to evaluate and close eligible ancestors, record evidence, and read back the outcome. Apply each CNC issue's own
contract:

- Ordinary parent or coordinator: all promised delivery lots, integration milestones and required validations are complete, with no
  remaining work or blocker in scope.
- Sprint Goal: its expected outcome and exit criteria are satisfied with the required proof and acceptance from its named validator.
- Sprint plan: all agreed commitments, including approved scope changes and corrective work, are resolved and required Sprint review or
  acceptance is recorded. Explicitly accepted deferrals remain identified as deferred rather than delivered.

Do not weaken criteria, invent acceptance, or remove or reparent unfinished work merely to permit closure. Open-ended backlog and
coordination roots need an explicitly completed scope before they can close. Align each eligible issue's Project status with its own
completion under the [field contract](./kanban-project.md). A verified Goal closure warrants a concise Sprint outcome update.

## Publish CNC changes

Use the shared skill for branches, commits, push and pull requests. Run the
[shared validation](../../CONTRIBUTION.md#required-validation-before-pushing) for every touched subproject, including documentation
freshness. Open a draft PR against `develop` unless instructed otherwise. Use the PR template, complete relationship validation and keep
unresolved required guarantees visible. Reconcile the tracking issue's Project fields and actual implementation dates; publication or
passing CI does not establish acceptance.

## Wait for pull request checks

Follow `w3-git-github` for current-head verification, expected checks, grouped reads and reporting. For CNC, prefer a verified event-driven
listener; otherwise use these evidence-informed polling starting points:

- Pending frontend E2E: check around 15 minutes after start, then every 3 minutes; if early failure detection matters, add one grouped read
  around 2 minutes.
- Frontend Vitest as the longest expected pending workflow: check around 5 minutes, then every 2 minutes.
- Short checks alone: check around 2 minutes, then every 2 minutes.

Adjust for actual workflow duration and queueing. If E2E is still pending after 30 minutes, inspect queued and running jobs and report an
unresolved blockage. These are starting points, not deadlines; E2E timing was informed by six successful runs and Vitest by one. Do not use
default short-interval `gh run watch` or `gh pr checks --watch` as a substitute for this procedure.

## Release preparation and follow-up

For a repository release, follow the canonical [release procedure](../../docs/platform/RELEASE_AUTOMATION.md). Create or reuse its tracking
issue from the [release issue template](../../.github/ISSUE_TEMPLATE/release.md), complete native hierarchy and Project setup, and use the
[release PR template](../../.github/PULL_REQUEST_TEMPLATE/release.md) for promotion from `release/vX.Y.Z` to `main`.

Assess combined-release relationships and record exact revisions, applicable evidence, independent review and required human decisions.
After merge, verify publication and the need for `main` → `develop` synchronization under the guide. Keep the issue open, or reopen it,
while its required publication or follow-up evidence is missing; a closing keyword or workflow success does not establish its completion.

## Review routing

Use `cnc-pr-review` for a full PR review. Post genuine findings inline through the reviews API, use `REQUEST_CHANGES` for real bugs or unmet
requirements, and never auto-approve.

Before an authorized merge, apply the guide's final validation stage to the exact PR head and current target revision. Refresh results
affected by new commits or synchronization and verify live required checks; prior green results do not establish current readiness.
