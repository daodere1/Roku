// Zips the transpiled channel. bsc would leave this to roku-deploy, which stores images as they are
// and only lightly deflates the rest, and that puts the store package over its 4 MB cap.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { packageLocales, redirectTranslations } from './ui-locales.mjs';

const stagingDir = 'build/staging';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const outFile = `out/SpeshTV-Roku-${version}.zip`;

// Comment lines go blank rather than away, so line numbers in a crash log still match the staged code
function trimScript(text) {
    return text.split('\n').map((line) => {
        const code = line.trimStart();
        return /^('|rem\b)/i.test(code) ? '' : code;
    }).join('\n');
}

const zip = new JSZip();
const entries = await readdir(stagingDir, { recursive: true, withFileTypes: true });
const files = entries.filter((entry) => entry.isFile())
    .map((entry) => path.relative(stagingDir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();

await packageLocales(zip, stagingDir);
const componentBases = new Set();
for (const file of files.filter(f => f.startsWith('components/') && f.endsWith('.xml'))) {
    const xml = await readFile(path.join(stagingDir, file), 'utf8');
    componentBases.add(xml.match(/<component\b[^>]*\bname="([^"]+)"/i)?.[1]?.toLowerCase());
}
const notices = {};
const notes = 'source/static/whatsNew/' + version + '.md';
if (!files.includes(notes)) throw new Error('Missing release notes for ' + version);
// 0.5.24 summarizes 0.5.19 through 0.5.24. Include later revisions in numeric order.
const compareVersions = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const history = [];
for (const file of files) {
    const match = /^source[/]static[/]whatsNew[/]([0-9]+[.][0-9]+[.][0-9]+)[.]md$/.exec(file);
    if (!match || compareVersions(match[1], '0.5.24') < 0 || compareVersions(match[1], version) > 0) continue;
    const text = await readFile(path.join(stagingDir, file), 'utf8');
    if (!text.trim()) throw new Error('Empty release notes for ' + match[1]);
    history.push({ version: match[1], notes: text });
}
history.sort((a, b) => compareVersions(b.version, a.version));
for (const file of files) {
    if (file.startsWith('locale/')) continue;
    // Large moon animations share medium sheets to leave space for CJK glyphs.
    if (/^images\/loading\/moon_(natural|moonfin|neonfin)_170\.webp$/.test(file)) continue;
    if (file === notes) {
        zip.file('source/static/release.json', JSON.stringify({ history }));
        continue;
    }
    if (file.startsWith('assets/licenses/') || /license\.txt$/i.test(file)) {
        notices[file] = await readFile(path.join(stagingDir, file), 'utf8');
        continue;
    }
    if (/\.(md|ini)$/i.test(file)) continue;
    let data = await readFile(path.join(stagingDir, file));
    if (file.endsWith('.brs')) {
        data = trimScript(data.toString('utf8'));
        if (file !== 'source/uiLanguage.brs') data = redirectTranslations(data);
    } else if (file.startsWith('components/') && file.endsWith('.xml')) {
        const xml = data.toString('utf8');
        const parent = xml.match(/<component\b[^>]*\bextends="([^"]+)"/i)?.[1]?.toLowerCase();
        // Descendants inherit the helper from their root SceneGraph component.
        if (!componentBases.has(parent)) {
            data = xml.replace(/<\/component>/i, '<script type="text/brightscript" uri="pkg:/source/uiLanguage.brs" />\n</component>');
        }
    }
    zip.file(file, data);
}

zip.file('assets/licenses/notices.json', JSON.stringify(notices));
await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }));
process.stdout.write(`${outFile} (${Object.values(zip.files).filter(entry => !entry.dir).length} files)\n`);
