import { readFile } from 'node:fs/promises';
import xml2js from 'xml2js';

export const locales = ['en_US', 'en_GB', 'de_DE', 'es_ES', 'fr_CA', 'it_IT', 'pt_BR', 'zh_Hans'];

export async function catalog(dir, locale) {
    const xml = await readFile(dir + '/locale/' + locale + '/translations.ts', 'utf8');
    const { TS } = await xml2js.parseStringPromise(xml);
    const table = new Map();
    for (const {source, translation} of TS.context.flatMap(c => c.message)) {
        const value = translation?.[0];
        if (typeof value === 'string' && value) table.set(source[0], value);
    }
    return table;
}

// Share the English keys across all languages to fit the Roku ZIP budget.
// Keep native startup strings for screens created before the app dictionary exists.
export async function packageLocales(zip, dir) {
    const english = await catalog(dir, 'en_US');
    const keys = [...english.keys()];
    zip.file('locale/en_US/keys.json', JSON.stringify(keys));
    for (const locale of locales) {
        const table = locale === 'en_US' ? english : await catalog(dir, locale);
        const values = keys.map(key => {
            const translated = table.get(key) ?? english.get(key);
            return translated === key ? '' : translated;
        });
        // Chinese is a manual UI choice outside Roku's native locale list.
        if (locale === 'zh_Hans') {
            zip.file('source/static/zh_Hans.json', JSON.stringify(values));
            continue;
        }
        const base = 'locale/' + locale + '/';
        zip.file(base + 'strings.json', JSON.stringify(values));
        const native = ['Home','Search','Requests','Settings','Sign In','Cancel','Back','Username','Password','Loading...','Loading Stream...','Play','Continue Watching','App Language'];
        const message = native.map(key => ({source: key, translation: table.get(key) ?? english.get(key) ?? key}));
        const ts = new xml2js.Builder({renderOpts:{pretty:false}}).buildObject({
            TS: {$:{version:'2.0',language:locale,sourcelanguage:'en_US'}, context:{name:'default',message}}
        });
        zip.file(base + 'translations.ts', ts);
    }
}

// Transform only standalone calls in compiled BrightScript. Skip quoted
// strings (including doubled quotes), member calls and apostrophe comments.
export function redirectTranslations(code) {
    return code.replace(/"(?:[^"\n]|"")*"|'[^\n]*|(?<![\w.])tr(?=\s*\()/gi,
        match => match.toLowerCase() === 'tr' ? 'speshUiText' : match);
}
