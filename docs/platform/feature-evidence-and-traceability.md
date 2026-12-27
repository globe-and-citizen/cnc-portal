# CNC Feature Documentation Conventions

The globally installed `w3-feature-documentation` skill owns the feature documentation, proof assessment, and acceptance-traceability
method. The following are CNC-specific conventions and tools:

- Client modules use `docs/features/<kebab-case-module>/README.md`; backoffice modules use
  `docs/features/backoffice/<kebab-case-module>/README.md`.
- In product documentation, call the user-facing workspace a **company**. Use _team_ alongside _company_ only for a technical model, API,
  source identifier, or `/teams` route.
- The [CNC proof-strategy registry](../testing/proof-strategies.md) defines the available applications, test types, and E2E attribution.
- Run `npm run report:acceptance-coverage -- --feature <feature-slug>` for a local feature inventory, or omit `--feature` for all features.
  Reports under `reports/acceptance-coverage/` distinguish direct story or criterion markers, feature-level links, and technical-only test
  links. They inventory tracked tests; they do not establish assertion quality or a successful test run. See
  [local reports](../development-guide/local-reports.md) for generated artifact ownership.
- Follow the [documentation freshness policy](./documentation-freshness-policy.md) for the required implementation-evidence revision
  attestation and [CONTRIBUTION.md](../../CONTRIBUTION.md#agent-instructions-and-documentation-governance) for validation commands.
