//merge data files from default English with each locale found in translations directory

import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import {join, dirname} from 'node:path';
import _ from 'lodash';

const [bin, script, locale] = process.argv;

const arkhamDatabaseRootPath = join(import.meta.dirname, '..');
const i18nDir = join(arkhamDatabaseRootPath, 'translations');
const things = ['cycles', 'encounters', 'factions', 'packs', 'types', 'subtypes', 'campaigns', 'scenarios'];

const stripProps = (json: any, props: string[]) => _.map(json, item => _.pick(item, props));

const loadThings = async function(root: string) {
    const result: any = {};
    for (let thing of things) {
        const file = `${thing}.json`;
        const filepath = join(root, file);
        try {
            const json = JSON.parse(await readFile(filepath, 'utf-8'));
            result[file] = stripProps(json, ["code", "name"]);
        } catch (error) {}
    }
    return result;
};


const loadCards = async function(root: string) {
    const result: any = {};
    const localeRoot = join(root, 'pack');
    try {
        await mkdir(localeRoot);
    } catch (error3) {}
    const files = await readdir(localeRoot);
    for (let file of files) {
        var error, fileContents, json;
        if (file.endsWith('.DS_Store')) { continue; }

        const s = await stat(join(localeRoot, file));
        if (s.isDirectory()) {
            const pack_files = await readdir(join(localeRoot, file));
            for (let pack_file of pack_files) {
                if (!pack_file.endsWith('.json')) { continue; }
                //console.log "Reading #{path.join(localeRoot, file, pack_file)}"
                fileContents = await readFile(join(localeRoot, file, pack_file), 'utf-8');
                if (!!fileContents.trim()) {
                    try {
                        json = JSON.parse(fileContents);
                        json = json.filter((card: any) => !!!card.duplicate_of);
                        result[`${join(file, pack_file)}`] = stripProps(json, ['code', 'flavor', 'name', 'subname', 'customization_text', 'customization_change', 'text', 'traits', 'back_name', 'back_flavor', 'back_text', 'slot']);
                    } catch (error1) {
                        error = error1;
                        console.error(`Failed to parse JSON for file: ${join(localeRoot, file)}`);
                        console.error(error);
                    }
                }
            }
        } else {
            //console.log "Reading regular #{path.join(localeRoot, file)}"
            fileContents = await readFile(join(localeRoot, file), 'utf-8');
            if (!!fileContents.trim()) {
                try {
                    json = JSON.parse(fileContents);
                    result[file] = stripProps(json, ['code', 'flavor', 'name', 'subname', 'customization_text', 'customization_change', 'text', 'traits', 'back_name', 'back_flavor', 'back_text', 'slot']);
                } catch (error2) {
                    error = error2;
                    console.error(`Failed to parse JSON for file: ${join(localeRoot, file)}`);
                    console.error(error);
                }
            }
        }
    }
    return result;
};

const merge_data = function(defaultLocale: { [x: string]: any; }, locale: { [x: string]: any; }) {
    const result: any = {};
    for (let file of _.union(_.keys(defaultLocale), _.keys(locale))) {
        result[file] = _(_.merge({}, _.keyBy(defaultLocale[file] || {}, 'code'), _.keyBy(locale[file] || {}, 'code'))).values().sortBy('code').value();
    }
    return result;
};

const things_en = await loadThings(arkhamDatabaseRootPath);
const cards_en = await loadCards(arkhamDatabaseRootPath);

const codes = await readdir(i18nDir);

for (let code of codes) {
    if ((locale == null) || (code === locale)) {    
        console.log(`Updating locale '${code}'...`);
        const localeRoot = join(i18nDir, code);

        const l_things = await loadThings(localeRoot);
        const l_cards = await loadCards(localeRoot);

        const m_things = merge_data(things_en, l_things);
        const m_cards = merge_data(cards_en, l_cards);

        for (const file of _.keys(m_things)) {
            let target = join(localeRoot, file);
            await mkdir(dirname(target), {recursive: true});
            if (!_.isEqual(l_things[file], m_things[file])) {
                await writeFile(target, JSON.stringify(m_things[file], null, 4)+"\n");
                console.log(`Written ${target}`);
            }
        }

        for (const file of _.keys(m_cards)) {
            let target = join(localeRoot, 'pack', file);
            await mkdir(dirname(target), {recursive: true});
            if (!_.isEqual(l_cards[file], m_cards[file])) {
                await writeFile(target, JSON.stringify(m_cards[file], null, 4)+"\n");
                console.log(`Written ${target}`);
            }
        }
    }
}