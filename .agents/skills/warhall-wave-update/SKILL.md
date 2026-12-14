---
name: warhall-wave-update
description: Prepare a StarCraft miniature game wave for Warhall Test from official releases. Route unit rules, models, deployments, scenarios, layout and publication to their respective workflows.
---

# StarCraft wave update

Treat “Wave N, mach los” as an end-to-end Test update. Own the inventory, sourcing, implementation, review and corrections. Keep one Starcraft/ dataset. Work and clean up only on main. Leave release and production untouched until an explicit release request.

## Workflow

1. Check git status and fetch origin. Preserve local work and fast-forward main when possible. Check release ancestry read-only and report any divergence separately. Read docs/command-center-updates.md. Run npm run wave:update once and pin .cache/wave-update/command-center.json with --source-input on every retry. Use Command Center army_units and tactical_cards only. Keep rules_sections and the glossary unchanged. Resolve missing footprints via wave:bases with official PDFs. Preserve mapped IDs.
2. Compare the candidate with the applied snapshot. Follow warhall-unit-rules and present separate blue and green lists only for actual changes. Use the current report fingerprint for each explicitly approved list. Continue independent preparation while decisions are pending.
3. Source ordinary and specialist models from the Workshop using warhall-model-extraction. Follow docs/model-calibration.md for focused builds. Use the candidate data directory for new profiles. Derive reserve models, token states, templates and artwork needs from the DB wording. Resolve routine cases independently. Ask only for genuine ambiguities or required approvals.
4. Perform the sanity check below yourself. Correct recurring faults in the shared generator and add a regression check. Keep one-off decisions in source metadata. Rerun affected steps and inspect their output. Avoid wave-numbered scripts.
5. Apply the pinned candidate with the required approvals, check the diff, run npm run check:local and follow warhall-wave-release for main and Test. Publish changed Test skins and verify menu assignments. Report version, coverage, missing assets and remaining multiplayer checks. Test play and subsequent fixes on main are expected. Never promote implicitly.

## Sanity check before Test

Run npm run wave:review -- --images --data-dir .cache/wave-update/Starcraft after the candidate and catalogue are current. Inspect the relevant PNGs and review.json in .cache/wave-review. Compare poses, colours, ground or flight height, stance, scale, mounts and missing components against ordinary models. Inspect reused or external models separately with the thumbnail tools. The geometry checks cover baked units and specialists. Visually check base overhang without rescaling to fit.

Review the generated diff for unintended changes to existing units, option combinations, blue links, wrapping, native ExtraItems, tokens, templates, card faces and placeholders. Check the original source for each changed effect. Distinguish missing content from client-only checks. Recheck the applied dataset after fixes.

## Specialist workflows

- **Importer reserve models.** For every wave, use warhall-importer-reserve-models to audit new and revised unit rules, upgrades and cards for required reserve models, then update native WDS ExtraItems definitions.
- **Deployments.** Use warhall-deployments for official entry layouts and marker placement. Update maps only when official map changes are in scope.
- **Scenarios.** Use warhall-scenarios for scoring cards and mission choices.
- **Card artwork.** Use warhall-card-artwork when non-unit faces or text change.
- **Layout.** Use warhall-profile-layout when the request involves visual grouping, spacing or wrapping.
- **Delivery.** Use warhall-wave-release for validation, Test publication and playtesting. Promote to live only when the user requests it.

- **Tokens.** Use warhall-markers-tokens for states, ordering, footprint and templates.
- **Skins.** Use warhall-publish-skins for preview, Test assignments and verification.
