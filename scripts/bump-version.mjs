#!/usr/bin/env node
/**
 * Yakunex Hub 4-Segment Version Bumper:
 *   Format: V<MAJOR>.<FEATURE>.<IMPROVEMENT>.<FIX>
 *
 *   1st - major       : Full Update / ප්‍රධාන Release / සම්පූර්ණ පද්ධති වෙනසක්
 *   2nd - feature     : New Additions / අලුත් Features එකතු කිරීම
 *   3rd - improvement : Enhancements / UI/UX, Security, Performance වැඩිදියුණු කිරීම
 *   4th - fix         : Bug / Error Fix / Bugs, Errors නිවැරදි කිරීම
 *
 * Usage:
 *   node scripts/bump-version.mjs major
 *   node scripts/bump-version.mjs feature
 *   node scripts/bump-version.mjs improvement
 *   node scripts/bump-version.mjs fix
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawKind = (process.argv[2] || '').toLowerCase();
const aliases = {
  major: 'major',
  feature: 'feature',
  minor: 'feature',
  improvement: 'improvement',
  enhance: 'improvement',
  fix: 'fix',
  patch: 'fix',
};
const kind = aliases[rawKind];

if (!kind) {
  console.error('Usage: node scripts/bump-version.mjs <major|feature|improvement|fix>');
  process.exit(1);
}

const versionTsPath = path.join(rootDir, 'apps', 'web', 'src', 'lib', 'version.ts');
const versionTs = fs.readFileSync(versionTsPath, 'utf8');

const readPart = (name) => {
  const m = versionTs.match(new RegExp(`${name}:\\s*(\\d+)`));
  return m ? Number.parseInt(m[1], 10) : 0;
};

let major = readPart('major');
let feature = readPart('feature');
let improvement = readPart('improvement');
let fix = readPart('fix');

const prev = `V${major}.${feature}.${improvement}.${fix}`;

if (kind === 'major') {
  major += 1;
  feature = 0;
  improvement = 0;
  fix = 0;
} else if (kind === 'feature') {
  feature += 1;
  improvement = 0;
  fix = 0;
} else if (kind === 'improvement') {
  improvement += 1;
  fix = 0;
} else if (kind === 'fix') {
  fix += 1;
}

const nextDisplay = `V${major}.${feature}.${improvement}.${fix}`;
const nextSemver = `${major}.${feature}.${improvement}`;

const updatedVersionTs = `export const APP_VERSION_PARTS = {
  major: ${major},
  feature: ${feature},
  improvement: ${improvement},
  fix: ${fix},
} as const;

export const APP_VERSION_NUMBER = \`\${APP_VERSION_PARTS.major}.\${APP_VERSION_PARTS.feature}.\${APP_VERSION_PARTS.improvement}.\${APP_VERSION_PARTS.fix}\`;
export const APP_VERSION = \`V\${APP_VERSION_NUMBER}\`;
export const APP_EDITION = 'Executive Studio';
`;

fs.writeFileSync(versionTsPath, updatedVersionTs, 'utf8');

const pkgFiles = [
  path.join(rootDir, 'package.json'),
  path.join(rootDir, 'apps', 'web', 'package.json'),
  path.join(rootDir, 'apps', 'api', 'package.json'),
];
for (const filePath of pkgFiles) {
  const raw = fs.readFileSync(filePath, 'utf8');
  fs.writeFileSync(filePath, raw.replace(/"version"\s*:\s*"[^"]+"/, `"version": "${nextSemver}"`), 'utf8');
}

console.log(`Bumped Yakunex Hub version (${kind.toUpperCase()}): ${prev} -> ${nextDisplay} (package.json: ${nextSemver})`);
