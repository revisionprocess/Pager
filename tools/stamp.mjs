// Run by the publish workflow: marks every file address with this release, so a
// phone can never mix cached files from two versions. Usage: node tools/stamp.mjs <version>
import fs from 'node:fs';
const v = process.argv[2];
if (!/^[\w.-]+$/.test(v || '')) throw new Error('give a version');
const edit = (f, fn) => { const a = fs.readFileSync(f, 'utf8'), b = fn(a); if (a === b) throw new Error(`nothing to stamp in ${f}`); fs.writeFileSync(f, b); };
for (const f of fs.readdirSync('js')) {
  if (/from '\.\/\w+\.js'/.test(fs.readFileSync(`js/${f}`, 'utf8'))) edit(`js/${f}`, (s) => s.replace(/(from '\.\/\w+\.js)'/g, `$1?v=${v}'`));
}
edit('index.html', (s) => s.replace(/((?:href|src)="(?:css|js)\/\w+\.(?:css|js))"/g, `$1?v=${v}"`).replace('name="version" content="dev"', `name="version" content="${v}"`));
fs.writeFileSync('version.txt', v);
