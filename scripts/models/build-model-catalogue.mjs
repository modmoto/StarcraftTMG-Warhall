import { createFlamerTemplateAsset } from '../../src/tokens/flamer-template.mjs';
import { createFireWallTemplateAsset } from '../../src/tokens/fire-wall-template.mjs';
import { createBlastTemplateAsset } from '../../src/tokens/blast-template.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { projectRoot } from '../../src/paths.mjs';
import { transforms, validateCatalogue } from '../../src/models/catalogue.mjs';
import { createDeploymentAssets } from '../../src/deployments/line-assets.mjs';
import { createTokenAssets } from '../../src/tokens/model-assets.mjs';
import { createMarkerAssets } from '../../src/deployments/marker-assets.mjs';
import { calibrateCatalogue } from '../../src/models/calibration.mjs';

const read = async file => JSON.parse(await readFile(path.join(projectRoot, file), 'utf8'));
const { values } = parseArgs({
  options: {
    'data-dir': { type: 'string', default: 'Starcraft' },
    'figures-only': { type: 'boolean' },
    'preserve-existing': { type: 'boolean', default: false },
    'refresh-profile': { type: 'string', multiple: true, default: [] },
  },
});
const dataDirectory = path.resolve(projectRoot, values['data-dir']);
const figuresOnly = values['figures-only'];
const previousCatalogue =
  figuresOnly || values['preserve-existing'] ? await read('model-catalogue.json') : null;
const refresh = new Set(values['refresh-profile']);
if (refresh.size && !previousCatalogue)
  throw new Error('--refresh-profile requires --preserve-existing');
const previous = new Map((previousCatalogue?.entries ?? []).map(e => [e.profileId, e]));
const keep = e => previous.has(e.profileId) && !refresh.has(e.profileId);
const units = await read('model-selections.json');
const terrain = await read('terrain-models.json');
const entries = [];
for (const selection of [...units.models, ...terrain.models].filter(m => m.status === 'selected')) {
  let profileId = selection.terrainId ?? selection.tokenId;
  let flying = false;
  if (!profileId) {
    const faction = JSON.parse(
      await readFile(path.join(dataDirectory, selection.faction, 'units.json'), 'utf8'),
    );
    const unit = faction.find(unit => unit.Id === selection.unitId);
    if (unit?.BasicProfileIds.length !== 1) throw new Error(`Unknown unit: ${selection.unitName}`);
    [profileId] = unit.BasicProfileIds;
    flying = /\bFlying\b/.test(unit.Description.split('\n')[0]);
  }
  entries.push({
    profileId,
    name: `Starcraft - ${selection.unitName}`,
    kind: selection.terrainId ? 'terrain' : 'unit',
    ...(!selection.terrainId ? { faction: selection.faction } : {}),
    ...(selection.preserveSourceColors ? { preserveSourceColors: true } : {}),
    ...(flying
      ? {
          flightClearanceMm:
            selection.unitId === 'pdf_Terran_unit_point_defense_drone'
              ? 25
              : selection.unitId === 'pdf_Terran_unit_raven'
                ? 75
                : 150,
        }
      : {}),
    ...(selection.calibration ? { calibration: selection.calibration } : {}),
    parts: [selection.model, ...(selection.attachments ?? [])].map(part => ({
      modelUrl: part.meshUrl,
      textureUrl: part.textureUrl ?? null,
      transforms: transforms(part.layout ?? selection.layout, part.ttsTransform?.scaleY),
      ...(part.hostedAsset
        ? { hostedAsset: true, previewGeometryFile: part.previewGeometryFile }
        : {}),
    })),
  });
}
const overrides = await read('model-publication-overrides.json');
for (const [profileId, override] of Object.entries(overrides)) {
  const entry = entries.find(entry => entry.profileId === profileId);
  if (!entry) throw new Error(`Unknown published profile: ${profileId}`);
  if (override.parts && override.parts.length !== entry.parts?.length) {
    throw new Error(`Published part count differs: ${profileId}`);
  }
  if (override.parts) {
    entry.parts = entry.parts.map((part, index) => ({ ...part, ...override.parts[index] }));
  }
  if (override.existingSkinId) entry.existingSkinId = override.existingSkinId;
  if (override.thumbnailFile) entry.thumbnailFile = override.thumbnailFile;
}
const raw = validateCatalogue({
  schemaVersion: 1,
  serverUrl: 'https://apptest.warhall.eu',
  gameName: 'Starcraft',
  gameNames: { test: 'Starcraft', prod: 'Starcraft' },
  entries,
});
const specialists = (await read('specialist-models.json')).entries;
const prepared = await calibrateCatalogue({ ...raw, entries: raw.entries.filter(e => !keep(e)) });
const calibrated = new Map(prepared.catalogue.entries.map(e => [e.profileId, e]));
const catalogue = {
  ...raw,
  entries: raw.entries.map(e =>
    keep(e) ? previous.get(e.profileId) : calibrated.get(e.profileId),
  ),
};
const reports = new Map(
  [
    ...(previousCatalogue ? await read('model-calibration-report.json') : []),
    ...prepared.report,
  ].map(r => [r.profileId, r]),
);
const report = catalogue.entries.map(e => reports.get(e.profileId)).filter(Boolean);
if (figuresOnly) {
  catalogue.entries.push(
    ...previousCatalogue.entries.filter(e => ['marker', 'token', 'deployment'].includes(e.kind)),
  );
  for (const id of refresh)
    if (
      ![...raw.entries, ...specialists].some(
        e => e.profileId === id && ['unit', 'specialist'].includes(e.kind),
      )
    )
      throw new Error('Expected unit or specialist: ' + id);
} else {
  const markerAssets = await createMarkerAssets();
  catalogue.entries.push(...markerAssets);
  catalogue.entries.push(...(await createTokenAssets()));
  catalogue.entries.push(await createBlastTemplateAsset());
  catalogue.entries.push(await createFireWallTemplateAsset());
  catalogue.entries.push(await createFlamerTemplateAsset());
  catalogue.entries.push(
    ...(await createDeploymentAssets(await read('deployment-templates.json'))),
  );
}
catalogue.entries.push(...specialists);
for (const id of refresh)
  if (!catalogue.entries.some(e => e.profileId === id))
    throw new Error('Unknown refresh profile ' + id);
catalogue.entries = catalogue.entries.map(e => (keep(e) ? previous.get(e.profileId) : e));
validateCatalogue(catalogue);
await writeFile(
  path.join(projectRoot, 'model-calibration-report.json'),
  JSON.stringify(report, null, 2) + '\n',
);
await writeFile(
  path.join(projectRoot, 'model-catalogue.json'),
  JSON.stringify(catalogue, null, 2) + '\n',
);
console.log(`Built model-catalogue.json: ${catalogue.entries.length} shared mappings`);
