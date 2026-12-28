/**
 * Writes the notices of the third-party code inside the app. Reads the source
 * map of an Android export, so only what ships is listed:
 *   npx expo export -p android --source-maps && npm run licenses
 */
import fs from 'node:fs';
import path from 'node:path';

const folder = 'dist/_expo/static/js/android';
const map = fs.readdirSync(folder).find((name) => name.endsWith('.map'));
if (!map) throw new Error('Run "npx expo export -p android --source-maps" first');
const { sources } = JSON.parse(fs.readFileSync(path.join(folder, map), 'utf8'));

const roots = new Set();
for (const source of sources) {
  const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(source.replaceAll('\\', '/'));
  if (match) roots.add(match[1].slice(match[1].indexOf('node_modules/')));
}
// Expo modules with only native code never show up in the JavaScript bundle.
for (const name of fs.readdirSync('node_modules')) {
  if (/^expo-/.test(name) && fs.existsSync(`node_modules/${name}/android`)) roots.add(`node_modules/${name}`);
}

const readNotice = (directory) => {
  // Font packages carry one license for the code and another for the font.
  const files = fs.readdirSync(directory).filter((name) => /^(licen[sc]e|copying)/i.test(name));
  return files.length
    ? files.map((file) => fs.readFileSync(path.join(directory, file), 'utf8').replace(/\r\n/g, '\n').trim()).join('\n\n')
    : null;
};
const ownerNotice = {
  // Published without their license file; it is in the repository they come from.
  '@react-native/': 'node_modules/react-native',
  'expo': 'node_modules/expo',
  '@expo/': 'node_modules/expo',
};

const byText = new Map();
for (const root of [...roots].sort()) {
  const { name, version, license } = JSON.parse(fs.readFileSync(`${root}/package.json`, 'utf8'));
  const owner = Object.entries(ownerNotice).find(([prefix]) => name.startsWith(prefix))?.[1];
  const text = readNotice(root) ?? (owner && fs.existsSync(owner) ? readNotice(owner) : null) ?? `License: ${license}`;
  const entry = byText.get(text) ?? { packages: [], text };
  const label = `${name} ${version} (${license})`;
  if (!entry.packages.includes(label)) entry.packages.push(label);
  byText.set(text, entry);
}

const apache = fs.readFileSync('node_modules/typescript/LICENSE.txt', 'utf8').replace(/\r\n/g, '\n').trim();
const native = {
  packages: ['Native Android libraries: AndroidX, Kotlin, Material Components, Fresco, Glide, OkHttp, Okio, Folly and others (mostly Apache-2.0)'],
  text: apache,
};
const notices = [native, ...[...byText.values()].sort((a, b) => a.packages[0].localeCompare(b.packages[0]))];

fs.writeFileSync('assets/licenses.json', `${JSON.stringify(notices, null, 1)}\n`);
fs.writeFileSync(
  'THIRD_PARTY_NOTICES.txt',
  `Mis Costos includes the following third-party software.\n\n${notices
    .map(({ packages, text }) => `${'='.repeat(78)}\n${packages.join('\n')}\n${'='.repeat(78)}\n\n${text}\n`).join('\n')}`,
);
console.log(`${roots.size} packages, ${notices.length} notices`);
const bare = notices.filter(({ text }) => text.startsWith('License: '));
if (bare.length) console.log('Without license text:', bare.flatMap(({ packages }) => packages).join(', '));
