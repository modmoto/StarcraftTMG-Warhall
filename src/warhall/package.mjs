import { manifestUrl } from '../urls.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readJson, writeJson } from '../io.mjs';
import { defaultDataDirectory } from '../paths.mjs';
import { baseDefinition, loadBaseMapping, resolveFootprint } from './bases.mjs';
import { profileChildren } from './presentation.mjs';
import { describeProfile, describeUnit } from './descriptions.mjs';
import { createReport, unitReport } from './report.mjs';
import { loadKeywordRules, linkKeywordRules, linkFactionRules } from './rule-links.mjs';
import { addImportExtraItems } from './extra-items.mjs';
import { loadRulebookRules } from './rulebook.mjs';
import { consolidateRules, linkRuleIndex } from './rule-index.mjs';
import { addUpgradeOptions } from './upgrades.mjs';
import { validateData } from './validate.mjs';
import { nativeTokens, factionIcons, builtinTokenNames } from '../tokens/package.mjs';
import { projectRoot } from '../paths.mjs';
import { mergeCommandCenterCards } from './command-center-cards.mjs';
import { specialistIcon } from './specialist-icon.mjs';

const staticFiles = [
  'tokens.json',
  'terrains.json',
  'objectives.json',
  'deployments.json',
  'maps.json',
  'cards.json',
  'icons.json',
  'gameconfig.json',
  'version.json',
];
const unitCategories = ['Core', 'Elite', 'Support', 'Hero', 'Other'];

function recordId(faction, kind, sourceId) {
  return sourceId.startsWith('pdf_')
    ? `pdf_${faction}_${kind}_${sourceId.slice(4)}`
    : `nr_${faction}_${kind}_${sourceId}`;
}

function unitIds(unit, faction) {
  const marineIds = ['46b6-0bfa-70ea-ba86', 'pdf_marines'];
  if (faction === 'Terran' && marineIds.includes(unit.sourceId)) {
    return { unit: 'unit_marine', profile: 'prof_marine', statline: 'stat_marine' };
  }

  return {
    unit: recordId(faction, 'unit', unit.sourceId),
    profile: recordId(faction, 'profile', unit.sourceId),
    statline: recordId(faction, 'stat', unit.sourceId),
  };
}

function addProfileRecord(profile, faction, records) {
  const type = /Weapon$/.test(profile.type) ? 'Equipment' : 'Rule';
  const id = recordId(faction, type.toLowerCase(), profile.sourceId);
  const target = type === 'Equipment' ? records.equipment : records.rules;

  if (!target.has(id)) {
    target.set(id, {
      Id: id,
      Name: profile.name,
      Type: type,
      Description: describeProfile(profile),
    });
  }

  return id;
}

function addUnitRecords(unit, faction, records, bases, groups, report, baseMapping, glossary) {
  if (!/^\d+$/.test(unit.attributes.HP ?? '') || Number(unit.attributes.HP) <= 0) {
    throw new Error(`Missing/invalid HP: ${faction}/${unit.name}`);
  }

  const ids = unitIds(unit, faction);
  const footprint = resolveFootprint(unit, faction, baseMapping);
  const base = baseDefinition(footprint);
  const category = unit.categories.find(value => unitCategories.includes(value)) ?? 'Other';
  const references = unit.profiles.map(profile => addProfileRecord(profile, faction, records));

  const upgradeProfiles = unit.optionalUpgrades
    .flatMap(upgrade => upgrade.profiles)
    .filter(
      profile =>
        profile.type === 'Ability' ||
        profile.type?.startsWith('Rules (') ||
        /Weapon$/.test(profile.type),
    );
  const upgrades = upgradeProfiles.map(profile =>
    addProfileRecord({ ...profile, isUpgrade: true }, faction, records),
  );
  records.contexts.push([...references, ...upgrades]);
  for (const id of [...references, ...upgrades]) {
    if (!records.owners.has(id)) records.owners.set(id, new Set());
    records.owners.get(id).add(unit.name);
  }
  bases.set(base.Id, base);
  records.units.push({
    Id: ids.unit,
    Name: unit.name,
    Type: 'Unit',
    Description: describeUnit(unit),
    BasicProfileIds: [ids.profile],
    Children: [],
    DefaultFront: 1,
    Formation: 0,
  });
  records.profiles.push({
    Id: ids.profile,
    Name: unit.statlineName,
    Type: 'Profile',
    BaseId: base.Id,
    Children: profileChildren(unit, ids, references, records, glossary),
  });
  records.statlines.push({
    Id: ids.statline,
    Name: '',
    Type: 'Statline',
    Attributes: Object.fromEntries(
      Object.entries(unit.attributes).filter(
        ([key, value]) => !/^(?:Supply|Supl)$/i.test(key) && (key !== 'Shd' || Number(value) > 0),
      ),
    ),
    Children: [],
  });
  addUpgradeOptions(unit, ids, upgradeProfiles, upgrades, references, records, glossary);

  (groups[category] ??= []).push(ids.unit);
  report.units.push(unitReport(unit, faction, ids, footprint));
}

async function initialData(template) {
  const data = {};
  for (const name of staticFiles) {
    try {
      data[name] = await readJson(path.join(template, name));
    } catch (error) {
      if (['maps.json', 'cards.json'].includes(name) && error.code === 'ENOENT') data[name] = [];
      else throw error;
    }
  }

  const tokenArtwork = await readJson(path.join(projectRoot, 'token-artwork.json'));
  data['cards.json'] = data['cards.json'].filter(card => !card.Id.startsWith('sc_token_'));
  for (const card of data['cards.json']) {
    card.Description = card.Description.replace(
      /(?:<u>)?<link="(?:pdf|nr)_[^"]+">([\s\S]*?)<\/link>(?:<\/u>)?/g,
      '$1',
    );
  }
  data['tokens.json'] = [
    ...data['tokens.json'].filter(
      token =>
        !builtinTokenNames.includes(token.Id) &&
        !token.Id.startsWith('TokenWarhall') &&
        !['Token3Inch', 'Token5Inch'].includes(token.Id) &&
        !token.Id.startsWith('sc_token_') &&
        !token.Id.startsWith('Starcraft - Token - ') &&
        !token.Id.startsWith('Starcraft - Terrain - Mission marker '),
    ),
    ...nativeTokens(),
  ];
  data['icons.json'] = [
    ...data['icons.json'].filter(icon => !icon.Id.startsWith('sc_icon_')),
    ...factionIcons(tokenArtwork.icons),
    await specialistIcon(),
  ];

  data['gameconfig.json'].WoundsAttribute = 'HP';
  data['gameconfig.json'].DefaultCardConfig.Color2 = '';
  // Preserve the maintained native formation choice; use Cloud only for an empty template.
  data['gameconfig.json'].NoFormations = true;
  data['gameconfig.json'].Formations ??= [{ Index: 0, Type: 'Cloud' }];
  data['gameconfig.json'].DefaultFormation ??= 'Cloud';
  data['gameconfig.json'].DefaultSoldierSelectionMode = false;
  data['gameconfig.json'].MaxCloudSeparation = 0;
  data['gameconfig.json'].ShownButtons = (data['gameconfig.json'].ShownButtons ?? []).filter(
    name => name !== 'Reform' && name !== 'ButtonReform',
  );
  data['gameconfig.json'].HiddenButtons = [
    ...new Set([...(data['gameconfig.json'].HiddenButtons ?? []), 'Reform']),
  ];
  data['gameconfig.json'].ShowObjectiveSection = false;
  data['gameconfig.json'].ShowDeploymentSection = true;
  data['objectives.json'] = [];
  data['gameconfig.json'].ShowGroupHeader = false;
  data['gameconfig.json'].ShowStatlineHeader = false;
  data['bases.json'] = [];
  for (const name of ['rules', 'equipment', 'options']) data[`${name}.json`] = [];
  data['dummylist.json'] = '';

  return data;
}

function factionFiles(records) {
  return {
    units: records.units,
    profiles: records.profiles,
    statlines: records.statlines,
    equipment: [...records.equipment.values()],
    rules: [...records.rules.values()],
    options: [],
    modifiedprofile: records.modifiedprofile,
    modifiedunit: records.modifiedunit,
  };
}

export async function buildWarhallPackage(source, template = defaultDataDirectory) {
  const data = await initialData(template);
  const assets = new Map();
  const preservedRules =
    source.metadata.mode === 'command-center'
      ? await readJson(path.join(template, 'rules.json'))
      : null;
  const baseMapping = await loadBaseMapping(source.metadata.mode);
  const report = createReport(source.metadata, baseMapping);
  const glossary = await loadKeywordRules();
  const book = await loadRulebookRules();
  book.entries.find(rule => rule.Id === 'rule_chapter_11').Description +=
    '\n\n' +
    glossary.entries
      .map(entry => `<link="${entry.record.Id}">${entry.record.Name}</link>`)
      .join(', ');
  const owners = new Map();
  const options = new Map();
  report.ruleCleanup = {
    keywordSource: glossary.source,
    keywordDefinitions: glossary.entries.length,
    links: linkKeywordRules(glossary),
  };
  data['rules.json'] = [...glossary.entries.map(entry => entry.record), ...book.entries];
  const hierarchy = { Factions: {} };
  try {
    const previous = await readJson(path.join(template, 'hierarchy.json'));
    if (previous.Cards) hierarchy.Cards = previous.Cards;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (hierarchy.Cards) delete hierarchy.Cards.Tokens;
  if (source.metadata.mode === 'command-center')
    await mergeCommandCenterCards(data, hierarchy, source.metadata.cards, assets);
  const bases = new Map();

  for (const faction of source.factions) {
    if (!/^[\w -]+$/.test(faction.name) || hierarchy.Factions[faction.name]) {
      throw new Error(`Unsafe/duplicate faction: ${faction.name}`);
    }

    const records = {
      units: [],
      profiles: [],
      statlines: [],
      equipment: new Map(),
      rules: new Map(),
      contexts: [],
      owners,
      options,
      modifiedprofile: [],
      modifiedunit: [],
    };
    const groups = {};

    for (const unit of faction.units) {
      addUnitRecords(unit, faction.name, records, bases, groups, report, baseMapping, glossary);
    }

    report.ruleCleanup.links += linkFactionRules(records, glossary);
    for (const rule of records.rules.values()) {
      if (!/^Devastating Charge$/i.test(rule.Name)) continue;
      const effect = rule.Description.replace(/<[^>]*>/g, '');
      const impact = effect.match(/\bIMPACT\s*\([^)]+\)\s*\d\+/i);
      if (impact) rule.Name += ` ${impact[0]}`;
    }

    hierarchy.Factions[faction.name] = Object.fromEntries(
      unitCategories
        .filter(category => groups[category]?.length)
        .map(category => [category, groups[category]]),
    );
    for (const [name, values] of Object.entries(factionFiles(records))) {
      const key = item => item.Id ?? `${item.UnitId}/${item.ProfileId ?? ''}/${item.OptionId}`;
      data[`${faction.name}/${name}.json`] = values.sort((a, b) => {
        if (name === 'modifiedunit' || name === 'modifiedprofile') {
          const group = `${a.UnitId}/${a.ProfileId ?? ''}`.localeCompare(
            `${b.UnitId}/${b.ProfileId ?? ''}`,
            'en',
          );
          if (group) return group;
          const left = options.get(a.OptionId),
            right = options.get(b.OptionId);
          const rank = option => (option.Type === 4 ? Number.MAX_SAFE_INTEGER : option.Type);
          const typeOrder = rank(left) - rank(right);
          if (typeOrder) return typeOrder;
          const plain = option => option.Name.replace(/<[^>]+>/g, '');
          return (
            plain(left).localeCompare(plain(right), 'en') || key(a).localeCompare(key(b), 'en')
          );
        }
        return key(a).localeCompare(key(b), 'en');
      });
    }
  }

  data['bases.json'] = [...bases.values()].sort((a, b) => a.Width - b.Width || a.Length - b.Length);
  data['hierarchy.json'] = hierarchy;
  data['options.json'] = [...options.values()].sort((a, b) => a.Id.localeCompare(b.Id, 'en'));
  report.ruleCleanup.rulebookSource = book.source;
  report.ruleCleanup.chapters = book.entries.length;
  const preservedTargets = new Set(
    (preservedRules ?? []).flatMap(rule =>
      [...(rule.Description ?? '').matchAll(/<link="([^"]+)">/g)].map(match => match[1]),
    ),
  );
  report.ruleCleanup.duplicatesRemoved = consolidateRules(data, owners, preservedTargets);
  linkRuleIndex(data, glossary, book);
  report.ruleCleanup.links = Object.values(data)
    .filter(Array.isArray)
    .flat()
    .reduce(
      (total, record) => total + [...(record?.Description ?? '').matchAll(/<link=/g)].length,
      0,
    );
  for (const [file, records] of Object.entries(data)) {
    if (!/(?:^|\/)rules\.json$/.test(file)) continue;
    for (const rule of records) {
      if (rule.Name && rule.Description?.includes('<b>Upgrade ability</b>'))
        rule.Name = `<color=#2596be>${rule.Name}</color>`;
    }
  }

  for (const faction of source.factions) {
    const previous = await readJson(path.join(template, faction.name, 'units.json')).catch(
      error => {
        if (error.code === 'ENOENT') return [];
        throw error;
      },
    );
    for (const unit of data[`${faction.name}/units.json`] ?? []) {
      const extras = previous.find(item => item.Id === unit.Id)?.ExtraItems;
      if (extras?.length) unit.ExtraItems = extras;
    }
  }
  addImportExtraItems(data);
  const previousManifest = await readJson(path.join(template, 'manifest.json'));
  data['manifest.json'] = { version: previousManifest.version, files: Object.keys(data).sort() };
  data['version.json'].version = previousManifest.version;
  data['version.json'].url = manifestUrl;
  report.counts = { factions: source.factions.length, units: report.units.length };

  if (preservedRules) data['rules.json'] = preservedRules;
  validateData(data);
  return { data, report, assets };
}

export async function writePackage(output, data, report, assets = new Map()) {
  for (const [file, bytes] of assets) {
    const directory = path.join(output, 'assets/cards');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, file), bytes);
  }
  const files = Object.keys(data).filter(name => name !== 'manifest.json');
  for (const name of files) await writeJson(path.join(output, name), data[name]);

  await writeJson(path.join(output, 'import-report.json'), report);
  await writeJson(path.join(output, 'manifest.json'), data['manifest.json']);
}
