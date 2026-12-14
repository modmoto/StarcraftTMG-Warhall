# Repository scripts

Run scripts from the repository root. Existing npm commands remain the supported entry points; see package.json for their current paths.

| Folder | Purpose |
| --- | --- |
| data | DB wave imports, base footprints, rules and data validation |
| cards | Official card artwork extraction and formatting |
| models | Model extraction, calibration, previews and shared skin publication |
| terrain | Terrain data, map layouts and Unity input preparation |
| tokens | Token artwork and Unity input preparation |
| deployments | Deployment data and overlays |
| imports | List planning and WDS editor-export comparison |
| auth | Local credential enrollment and GitHub authentication |
| release | Promotion of tested main commits to release |
| checks | Local verification and Test-server setup |

Unity editor asset builders live in tools/unity-assets/terrain and tools/unity-assets/tokens. They generate mod assets and do not modify the Warhall client.

For TTS specialist figures, run `npm run models:specialists` for preview and repeat with `-- --apply` after inspection, then rebuild the catalogue. See [specialist models](../docs/specialists.md) for native single-model options, rank badges and option-specific skins.

## Routine maintenance on main

Run `npm run wave:review -- --images` to inspect baked figures, base outlines and remaining placeholder cards. See [model preparation](../docs/model-calibration.md) for targeted rebuilds.

Fetch origin before `npm run assets:audit`. It compares tracked model filenames with root JSON references in the working tree and origin/release. Inspect `.cache/wave-review/asset-references.json` for files retained for production and unresolved candidates. Verify build inputs and both servers' skin references before removing any file on main. The audit never deletes assets or updates release.
