import { readFileSync, writeFileSync } from 'node:fs';

const version = process.argv[2];
if (process.argv.length !== 3 || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-SNAPSHOT)?$/.test(version)) {
  throw new Error('Usage: node devops/prepare-release.mjs X.Y.Z[-SNAPSHOT]');
}

const updates = new Map();

function update(path, pattern, replacement, count = 1) {
  const file = new URL(`../${path}`, import.meta.url);
  const text = updates.get(file.href) ?? readFileSync(file, 'utf8');
  let matches = 0;
  const updated = text.replace(pattern, (match, prefix) => {
    matches += 1;
    return matches <= count ? prefix + replacement : match;
  });
  if (matches < count) {
    throw new Error(`Missing version field in ${path}`);
  }
  updates.set(file.href, updated);
}

function updatePomVersion(path, artifact) {
  const field = new RegExp(
    `(<artifactId>${artifact}</artifactId>\\s*<version>)\\d+\\.\\d+\\.\\d+(?:-SNAPSHOT)?(?=</version>)`,
    'g',
  );
  update(path, field, version);
}

updatePomVersion('backend/pom.xml', 'backend');
for (const module of ['parent', 'common', 'platform', 'notify-ms', 'telegram']) {
  updatePomVersion(`backend/${module}/pom.xml`, 'backend-parent');
}
for (const module of ['platform', 'notify-ms', 'telegram']) {
  updatePomVersion(`backend/${module}/pom.xml`, module);
}
update('backend/parent/pom.xml', /(<backend\.version>)\d+\.\d+\.\d+(?:-SNAPSHOT)?(?=<\/backend\.version>)/g, version);

for (const service of ['platform', 'notify-ms']) {
  update(`backend/${service}/src/main/resources/application.yaml`, /(    version: ')\d+\.\d+\.\d+(?:-SNAPSHOT)?(?=')/g, version);
}
update('backend/platform/README.md', /(target\/platform-)\d+\.\d+\.\d+(?:-SNAPSHOT)?(?=-exec\.jar)/g, version);

const packageVersion = /("version": ")\d+\.\d+\.\d+(?:-SNAPSHOT)?(?=")/g;
update('web/package.json', packageVersion, version);
update('web/package-lock.json', packageVersion, version, 2);

for (const [file, text] of updates) {
  writeFileSync(new URL(file), text);
}
