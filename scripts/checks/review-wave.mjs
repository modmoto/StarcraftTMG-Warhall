import path from 'node:path';
import { parseArgs } from 'node:util';
import { readFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { readJson, writeJson, sha256 } from '../../src/io.mjs';
import { projectRoot } from '../../src/paths.mjs';
import { sourceGeometry, renderGeometry } from '../../src/models/render-thumbnail.mjs';
import { bounds, transformPoint } from '../../src/models/calibration.mjs';
import { modelAssetBaseUrl, dataAssetBaseUrl } from '../../src/urls.mjs';

const { values: flags } = parseArgs({
  options: { 'data-dir': { type: 'string', default: 'Starcraft' }, images: { type: 'boolean' } },
});
const read = file => readJson(path.join(projectRoot, file));
const data = file => readJson(path.resolve(projectRoot, flags['data-dir'], file));
const out = path.join(projectRoot, '.cache/wave-review');
await mkdir(out, { recursive: true });
const { entries, gameNames } = await read('model-catalogue.json');
const profiles = new Map(),
  units = new Map();
const bases = await data('bases.json');
const issues = [],
  models = [],
  placeholders = [];
if (gameNames.test !== 'Starcraft' || gameNames.prod !== 'Starcraft')
  issues.push('Unexpected game registration');
for (const faction of ['Protoss', 'Terran', 'Zerg']) {
  for (const p of await data(faction + '/profiles.json')) profiles.set(p.Id, p);
  for (const u of await data(faction + '/units.json')) {
    const id = u.BasicProfileIds[0];
    units.set(u.Id, id);
    if (!entries.some(e => e.profileId === id)) issues.push('Missing model ' + u.Id);
  }
}
for (const card of await data('cards.json')) {
  const url = card.UIConfig?.ImageURL;
  if (!url?.includes('_placeholder-')) continue;
  placeholders.push(card.Name);
  const file = path.basename(url);
  const bytes = await readFile(
    path.resolve(projectRoot, flags['data-dir'], 'assets/cards', file),
  ).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return readFile(path.join(projectRoot, 'Starcraft/assets/cards', file));
  });
  if (
    url !== dataAssetBaseUrl + '/assets/cards/' + file ||
    !file.endsWith('-' + sha256(bytes).slice(0, 12) + '.png')
  )
    issues.push('Invalid artwork ' + card.Name);
}
const rows = await read('unit-model-report.json');
const targets = rows
  .filter(r => r.file)
  .map(row => ({ row, entry: entries.find(e => e.profileId === units.get(row.unitId)) }));
for (const entry of entries.filter(e => e.kind === 'specialist')) targets.push({ entry });
for (const { entry, row } of targets) {
  if (!entry) {
    issues.push('Unknown unit ' + row.unitId);
    continue;
  }
  const part = entry.parts[0],
    id = entry.profileId;
  const file = row?.file ?? path.basename(part.modelUrl);
  const bytes = await readFile(path.join(projectRoot, 'model-assets', file));
  if (
    part.modelUrl !== modelAssetBaseUrl + '/' + file ||
    file !== sha256(bytes) + '.glb' ||
    part.previewGeometryFile !== 'model-assets/' + file + '.preview.json'
  )
    issues.push('Stale asset ' + id);
  const { geometry } = await sourceGeometry(part);
  const transform = part.previewTransforms ?? {
    ...part.transforms,
    scale: part.transforms.scale * 2.54,
  };
  for (const mesh of geometry) mesh.vertices = mesh.vertices.map(p => transformPoint(p, transform));
  const box = bounds(geometry.flatMap(m => m.vertices));
  const sizeMm = box.size.map(n => 10 * n);
  const bottom = 10 * box.min[1];
  if (Math.abs(bottom - (entry.flightClearanceMm ?? 0)) > 0.05)
    issues.push('Ground clearance ' + id);
  if (
    row &&
    (geometry.length !== row.meshCount || sizeMm.some((n, i) => Math.abs(n - row.sizeMm[i]) > 0.05))
  )
    issues.push('Unexpected dimensions ' + id);
  const base = bases.find(b => b.Id === profiles.get(entry.assignmentProfileId ?? id)?.BaseId);
  if (!base) issues.push('Missing footprint ' + id);
  models.push({ id, sizeMm, bottom, base: base?.Name });
  if (flags.images && base) {
    const size = 256,
      margin = 12;
    const radius = Math.max(
      base.Width / 20,
      base.Length / 20,
      ...[0, 2].flatMap(i => [Math.abs(box.min[i]), Math.abs(box.max[i])]),
    );
    const px = (size - 2 * margin) / (2 * radius * 10);
    const outline = Buffer.from(
      `<svg width="256" height="256"><ellipse cx="128" cy="128" rx="${(px * base.Width) / 2}" ry="${(px * base.Length) / 2}" stroke="#ffbb55" stroke-width="2" fill="none"/></svg>`,
    );
    const views = [];
    for (const angle of [0, 90, 180]) {
      const meshes = geometry.map(m => ({
        ...m,
        vertices: m.vertices.map(p =>
          transformPoint(p, {
            scale: 1,
            rotationX: 0,
            rotationY: angle,
            rotationZ: 0,
            positionX: 0,
            positionY: 0,
            positionZ: 0,
          }),
        ),
      }));
      views.push(await renderGeometry(meshes, { size, margin }));
    }
    views.push(
      await sharp(
        await renderGeometry(geometry, {
          size,
          margin,
          topDown: true,
          frame: [-radius, -radius, radius, radius],
        }),
      )
        .composite([{ input: outline }])
        .png()
        .toBuffer(),
    );
    await sharp({ create: { width: 4 * size, height: size, channels: 3, background: '#1b232f' } })
      .composite(views.map((input, i) => ({ input, left: i * size, top: 0 })))
      .png()
      .toFile(path.join(out, encodeURIComponent(id) + '.png'));
  }
}
await writeJson(path.join(out, 'review.json'), { models, placeholders, issues });
console.log(
  `${units.size} units, ${models.length} geometry checks, ${placeholders.length} placeholder cards. Review: ${out}`,
);
if (issues.length) {
  console.error(issues);
  process.exitCode = 1;
}
