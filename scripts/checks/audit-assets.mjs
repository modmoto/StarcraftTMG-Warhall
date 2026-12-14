import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { projectRoot } from '../../src/paths.mjs';
import { writeJson } from '../../src/io.mjs';

// Read-only inventory. A missing repository reference never proves a deployed skin is unused.
const git = (...args) =>
  execFileSync('git', args, {
    cwd: projectRoot,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  }).trim();
const release = git('rev-parse', 'origin/release');
const manifests = names => names.split('\n').filter(f => /^[^/]+\.json$/.test(f));
const current = (
  await Promise.all(
    (await readdir(projectRoot))
      .filter(name => name.endsWith('.json'))
      .map(f => readFile(path.join(projectRoot, f), 'utf8')),
  )
).join('\n');
const live = manifests(git('ls-tree', '--name-only', release))
  .map(f => git('show', release + ':' + f))
  .join('\n');
const retained = [],
  review = [];
for (const file of git('ls-files', 'model-assets').split('\n')) {
  const name = path.basename(file);
  if (!current.includes(name)) (live.includes(name) ? retained : review).push(file);
}
await writeJson(path.join(projectRoot, '.cache/wave-review/asset-references.json'), {
  release,
  retained,
  review,
});
console.log(
  `${retained.length} protected by release, ${review.length} require build and live skin checks. No files deleted.`,
);
