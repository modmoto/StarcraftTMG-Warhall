---
name: warhall-markers-tokens
description: Create StarCraft gameplay tokens and objective markers, publish shared skins, and preserve Warhall web editor token order and bindings.
---

# Warhall markers and tokens

Determine token needs from the inventory and source wording. Ask only about unresolved choices. Check official materials and confirm artwork, size and distinct faces or states before creating them. Use docs/tokens.md and the current Test data for the existing inventory.

## Gameplay tokens

Use the definitions and SVG artwork under src/tokens and token-artwork. Use the current reviewed token bundles; sizes and supported flip faces are maintained in the token definitions and overrides. Keep the canonical sc_token_* publication IDs. The emitted Token records contain Id, Name and Type, with stable Id matching the shared skin/menu identity; Name may be a shorter display label. Map and deployment token placements resolve by Name and must follow display-name changes. All ordinary gameplay tokens and objectives use RadiusBaseDiameterMm=32 for native base-edge measurement; preserve explicitly sized templates.

1. Run npm run tokens:update, npm run convert -- --offline and npm run models:catalogue. Inspect artwork, dimensions and thumbnails, then run npm run check:local.
2. Push hosted assets and Test data before uploading changed token skins. Use warhall-publish-skins with kind token, then synchronize the exact-name menu assignments with models:menus.
3. Refresh the Test catalogue and check token placement. Export the web editor draft as ZIP and compare it with the repository using scripts/imports/compare-wds-export.py.
4. When the catalogue changes, review the exported token IDs and update token-menu-order.json to match the verified editor sequence. The editor takes its order from the public catalogue followed by shared results, deduplicated by skin ID. Replacements can change that sequence. Regenerate and verify the resulting token array. Merge the reviewed order into the generator inputs and preserve other files from the repository.

## Objective markers

Use src/deployments/marker-assets.mjs and docs/mission-markers.md. Keep the five current objectives as Token records with the existing exact skin-name IDs and canonical sc_mission_* publication bindings. The historical Terrain word in these stable IDs does not determine item type. Remove objective definitions from terrains.json. Deployments reference their exact names in DeploymentTerrains with IsToken=true. Set RadiusBaseDiameterMm=32 (diameter, not radius). Reuse unchanged published skins. Automatic movement locking is unsupported by the current deployment schema; do not invent fields or disable measurement colliders. Preserve placement and color assignments. The current unnumbered design uses a decorated 32 mm centre and an open control outline.

Build with models:catalogue, inspect the previews, push the assets, and publish changed skins with kind marker. Synchronize menu bindings and verify a fresh deployment in Test. Check the terrain picker and ZIP roundtrip separately from battlefield placement. See docs/wds-editor-compatibility.md for omitted helper records and rounded dimensions. Merge intended edits into the source generators after reviewing the ZIP diff.

## Map loading activation stacks

Every map loads four token stacks outside the standard board edge: each player side has 15 blue Movement/Assault markers and 15 red (60 markers total). src/tokens/tray.mjs owns the placements. No other token is automatically spawned. Separate Assault definitions are removed; Movement is the front and Assault the reverse of each 32 mm activation marker. The Shield token is removed from definitions, artwork, menu ordering and the active catalogue; native unit shield stats remain.

## Native templates and flipping

Blast Template keeps WDS Id Token5Inch, Name Blast Template and IsTemplate=true, with a flat orange 130 mm ring and no visible fill or cylinder. Do not reset this profile to the built-in 127 mm skin. Warhall forces an opaque shader on uploaded renderers, so alpha cannot hide an interior mesh. The dedicated BuildBlastTemplate builder uses a static one-bone SkinnedMeshRenderer for the visible annulus and a full circular root MeshCollider. The inspected native TemplateArea reads MeshFilters, then falls back to colliders when none exist; preserve that asset arrangement and test it after client changes. Do not restore an alpha-zero contact renderer. Renderer.forceRenderingOff did not survive bundle reload. Build with tools/unity-assets/tokens/BuildBlastTemplate.cs and retain blast-template.json. Local checks verify the baked ring, no fill or MeshFilter, and centre/rim collider hits; gameplay highlighting remains a client test.


Native token Flip rotates the model 180 degrees around local Z. Activation models therefore need opposing textured faces and a centred collider/pivot; no WDS flip flag or custom script is required. Use BuildTokenColliders.RunActivationTokens, preserve the two reviewed output bundles in token-model-overrides.json, and validate back-face normals and stable height after rotation. Keep the active-ID manifest so deleted cache inputs do not return on export. New native features are Test-only until production publication is requested.

## Click and selection outline for custom token bundles

Keep the sized BoxCollider on the prefab root so the remote token loader does not create a small fallback collider. Give each visible renderer GameObject the Unity Token tag. Warhall applies Token to the parent game item and changes renderer layers, but its hover and selection outlines look for the Token, Base or Selection tag on the renderer objects themselves. Match the native TokenWarhallPurple renderer tag ID (20020). A freshly declared Token can serialize as 20000 and pass the local name check while failing in Warhall. The builder reserves custom tag slot 20 and requires a Unity restart if the slot changed. Force a full bundle rebuild and independently inspect the serialized renderer tags before publishing. Use scripts/tokens/prepare-token-colliders.mjs and tools/unity-assets/tokens/BuildTokenColliders.cs, then verify that the loaded bundle retains both the root collider and each renderer tag. Reload Warhall Test and check hover, selection and edge dragging on a fresh token. The local bundle check does not establish the in-game outline. Current builds target Windows.

Preserve token-model-overrides.json when regenerating catalogues: its reviewed Unity bundles retain the working collider and renderer tags. Generated GLBs are preview/source geometry and must not replace those bundles during routine publication.

The generated Test token menu excludes built-in Warhall colour tokens and the old 3-inch template; read its current entries from tokens.json. Keep the custom 130mm Blast Template (stable Id Token5Inch) first, then blue/red activation, faction pairs, Buff/Debuff, and remaining effects alphabetically with Corrosive Bile immediately after Bile Bomb. The five objective token entries follow the existing gameplay token entries. token-menu-order.json owns this order. Remove inactive current-game associations with the observed RemoveSkinUsage API (itemInstanceId, skinId, costumeDefault), verify readback, and retain shared assets used by other games. Do not restore the former native defaults during menu synchronization.

## Default gameplay-token contract and cleanup

All ordinary gameplay tokens use a 32 mm physical base and RadiusBaseDiameterMm=32. Build both native flip faces around a centred pivot/collider; activation markers retain Movement/Assault, other flat tokens repeat their symbol, and 3D effect tokens preserve upright visuals on either side. Keep objectives at 32 mm diameter and preserve their reviewed skins. Explicitly sized templates are an exception: the Blast Template remains a flat 130 mm ring, not a 32 mm gameplay token.

On every asset update, remove superseded files that are no longer needed. Before deleting, check main and release data/catalogues, generator/source inputs, retained manual previews, and live skin resources/default assignments on both servers. Replace canonical and menu assignments before removing an owned obsolete skin. Retain files still used by production or release and revisit them after promotion. Remove newly generated unused intermediate assets before committing. Never delete active source caches or another user's assets. Commit and push authorized work directly to main.

Fire Wall is an explicitly sized native template exception: orange open oval, 40 x 100 mm outer dimensions, matching the Hydralisk footprint. Preserve its stable token identity, set IsTemplate=true and omit RadiusBaseDiameterMm. Use src/tokens/fire-wall-template.mjs, fire-wall-template.json and BuildFireWallTemplate; do not send it through the ordinary 32 mm token builder. Reuse the Blast Template skinned-ring/collider workflow.

The shared oval template is named Wall Template (40 x 100 mm), for Firebat and other wall effects. Preserve canonical sc_token_fire_wall but use the exact new native/menu identity Starcraft - Token - Wall Template. Migrate existing ExtraItems references without duplicate spawns and retire the old Fire Wall alias only after the new canonical/menu bindings work. Flamer Template is separate: adopt only TTS Firebat v5 dimensions (210.4825627 x 61.2930484 mm), without copying automatic attachment or AIM/END behavior. Use flamer-template.json, flamer-template.mjs and BuildFlamerTemplate for its independent orange, unfilled native template.

## Objective centre and Infestation selection

Objectives and Infestation must use native bundles rather than GLB fallback skins so they get the same outline as Stim. marker-model-overrides.json owns the five objective bundle URLs; token-model-overrides.json owns Infestation. BuildTokenColliders.RunMarkerHighlights builds only these six. prepare-token-colliders.mjs includes both marker and token catalogue kinds and writes highlight-parts.txt. For objectives, keep tag 20020 (native Selection, local Token alias) on centre layers. Set both decorative control-outline layers to NoOutline (20014) to exclude them from the native link sensor. Keep IsTemplate=true and RadiusBaseDiameterMm=32 together. Use a double-sided 32 mm circular root MeshCollider and skinned artwork without MeshFilters so the decorative ring cannot become a contact area. Check template highlighting and counts in Test. Validate the serialized bundle tags independently after Unity reload, then verify fresh native hover/selection in Test.

Preserve the shorter display labels Activation - blue/red and Mission marker 1..5. Immutable WDS IDs and skin-name aliases remain unchanged. Map token Id placement fields and deployment Name placement fields must refer to these display names because the native loader uses GetTokenByName.
