import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSettingsStore} from '../static/js/games/storage.js';
import {enterGameConfiguration,readGameSettings,writeGameSettings} from '../static/js/games/settings-context.js';
test('entry settings persist only to their entry, survive reload and restore normal values',()=>{
    const previous=globalThis.localStorage;
    const data=new Map([['game',JSON.stringify({mode:'normal',roots:['C']})]]);
    globalThis.localStorage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
    try {
        const store=createSettingsStore('game',{mode:'default',roots:[]});
        let saved=null;
        const restore=enterGameConfiguration({configuration:store.configuration},{mode:'reverse',roots:['D']},value=>saved=value);
        store.load();assert.equal(store.settings.mode,'reverse');
        store.settings.roots.push('E');store.save();assert.deepEqual(saved,{mode:'reverse',roots:['D','E']});
        assert.deepEqual(JSON.parse(data.get('game')),{mode:'normal',roots:['C']});
        writeGameSettings('unrelated',JSON.stringify({value:1}));assert.equal(JSON.parse(data.get('unrelated')).value,1);
        assert.equal(JSON.parse(readGameSettings('game')).mode,'reverse');
        restore();assert.deepEqual(store.settings,{mode:'normal',roots:['C']});
        assert.equal(JSON.parse(readGameSettings('game')).mode,'normal');
    } finally {globalThis.localStorage=previous;}
});
