import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import xml2js from 'xml2js';
import {catalog, locales, redirectTranslations} from '../scripts/ui-locales.mjs';

const {version} = JSON.parse(await readFile('package.json'));
const zip = await JSZip.loadAsync(await readFile('out/SpeshTV-Roku-' + version + '.zip'));
const text = name => zip.file(name).async('string');
const read = async name => JSON.parse(await text(name));
const keys = await read('locale/en_US/keys.json');
const english = await catalog('.', 'en_US');
assert.deepEqual(keys, [...english.keys()]);
const settings = await text('components/settings/settings.brs');
const main = await text('source/Main.brs');
const tokens = s => (s.match(/%\d+|\^\d+|\{[\w.]+\}|%[ds]/g) ?? []).sort();
for (const locale of locales) {
    const table = await catalog('.', locale);
    assert.ok(settings.includes('"' + locale + '"'), locale);
    assert.ok(main.includes(locale), locale);
    const values = await read(locale === 'zh_Hans' ? 'source/static/zh_Hans.json' : 'locale/' + locale + '/strings.json');
    assert.equal(values.length, keys.length);
    for (const [i,key] of keys.entries()) {
        const value = table.get(key);
        assert.ok(value?.trim() && !value.includes('<unk>'), locale + ' missing ' + key);
        assert.equal(values[i] || key, value, locale + ' package mismatch ' + key);
        assert.deepEqual(tokens(value), tokens(english.get(key)), locale + ' tokens ' + key);
    }
}
assert.ok(zip.file('fonts/SpeshUISC.otf'));
assert.ok((await read('assets/licenses/notices.json'))['fonts/SpeshUISC-LICENSE.txt']);
assert.ok(settings.includes('registry_write("uiLanguage", selectedValue, "SpeshTV")'));
assert.ok(main.includes('section.read("uiLanguage")'));
assert.equal(redirectTranslations('print "tr(""test"")" + tr("Home")'), 'print "tr(""test"")" + speshUiText("Home")');
const parents = new Map();
for (const name of Object.keys(zip.files)) {
    if (name.startsWith('components/') && name.endsWith('.xml')) {
        const {component} = await xml2js.parseStringPromise(await text(name));
        parents.set(component.$.name.toLowerCase(), {
            parent:component.$.extends.toLowerCase(),
            count:(component.script || []).filter(s => s.$?.uri === 'pkg:/source/uiLanguage.brs').length
        });
    }
    if (name.endsWith('.brs') && name !== 'source/uiLanguage.brs') {
        const code = await text(name);
        assert.equal(redirectTranslations(code) === code, true, name);
        for (const [,key] of code.matchAll(/\bspeshUiText\("([^"\n]*)"\)/g)) {
            if (/[a-z]{2}/i.test(key)) assert.ok(english.has(key), name + ' missing ' + key);
        }
    }
}
for (const [name, info] of parents) {
    let current = info, count = 0;
    while (current) { count += current.count; current = parents.get(current.parent); }
    assert.equal(count, 1, name);
}
console.log(keys.length + ' keys × ' + locales.length + ' locales, ' + parents.size + ' component scopes verified');
