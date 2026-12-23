import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

const {version} = JSON.parse(await readFile('package.json'));
const bytes = await readFile('out/SpeshTV-Roku-' + version + '.zip');
assert.ok(bytes.length < 4 * 1024 * 1024);
const archive = await JSZip.loadAsync(bytes, {checkCRC32:true});
const scripts = [];
for (const {name, dir} of Object.values(archive.files)) {
    if (dir) continue;
    assert.doesNotMatch(name, /\.(md|txt|ini|map|bs)$/i);
    if (name.startsWith('locale/')) assert.match(name, /^locale\/(de_DE|en_GB|en_US|es_ES|fr_CA|it_IT|pt_BR)\//);
    if (!name.endsWith('.brs')) continue;
    const code = await archive.file(name).async('string');
    assert.doesNotMatch(code, /InitClientCertificates\s*\(/i);
    assert.ok(code.split('\n').every(line => line.length <= 1000), name);
    scripts.push(code);
}
const code = scripts.join('\n');
for (const api of ['GetChannelMemoryLimit','EnableLowGeneralMemoryEvent','GetChannelAvailableMemory','EnableMemoryWarningEvent','GetMemoryLimitPercent','getUserData']) {
    assert.ok(code.includes(api), api);
}
const notes = JSON.parse(await archive.file('source/static/release.json').async('string'));
assert.equal(notes.history[0].version, version);
assert.equal(notes.history.at(-1).version, '0.5.24');
for (const entry of notes.history) {
    assert.equal(entry.notes, await readFile('source/static/whatsNew/' + entry.version + '.md', 'utf8'));
}
const notices = JSON.parse(await archive.file('assets/licenses/notices.json').async('string'));
assert.ok(Object.keys(notices).length >= 3);
console.log(version, bytes.length, 'bytes,', scripts.length, 'compiled scripts checked');
