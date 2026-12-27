---
name: cnc-feature-documentation
description: Apply CNC-specific evidence, traceability and review procedures when creating or updating product feature documentation. Use with the shared W3 feature documentation skill.
---

# CNC feature documentation

Use the globally installed `w3-feature-documentation` skill as the primary method. Follow the shared guide through the
[feature documentation entry point](../../../docs/platform/feature-specification-guide.md), and apply the CNC-specific
[evidence and traceability contract](../../../docs/platform/feature-evidence-and-traceability.md). If the shared skill or its source
guidance is unavailable, report the limitation and follow the remaining repository instructions without inventing missing rules.

1. Apply [Development Relationship Validation](../../../docs/development-guide/relationship-validation.md) to the requested scope, affected
   consumers, implementation evidence, and proof claims. Record the assessment and completion proposals in the issue and PR.
2. Identify the relevant CNC module and its canonical owners. Inspect current navigation, permissions, actions, implementation, and
   representative tests before asserting current access or implementation. Record unresolved product decisions and unverified behavior.
3. Use the evidence contract for CNC paths, terminology, story order, proof strategies, representative test markers, coverage reports, and
   implementation-evidence attestations. For coverage work, establish the responsible layers and material boundary obligations before
   assessing each criterion. Human product validation remains distinct from implementation and automated proof.
4. Update the owning module, affected catalogue entries, and relevant links. Preserve existing IDs and requirements unless an authorized
   migration updates known consumers. Use `cnc-docs-governance` for shared runtime documentation. Do not implement a discovered product gap
   unless the user also asks for it; track it only when requested or required by the active GitHub workflow.
5. Review the exact diff and run the checks below. Report inspected evidence, story and criterion changes, unresolved decisions, and any
   required human validation. If a skill changes, validate its frontmatter and run the Skill Creator `quick_validate.py` script when
   available; report an unavailable validator rather than claiming it passed.

```bash
npm run lint:docs-freshness
npm run lint:md
npm run format:md:check
npm run test:acceptance-traceability
npm run lint:acceptance-traceability
bash scripts/audit-doc-drift.sh
git diff --check
```
