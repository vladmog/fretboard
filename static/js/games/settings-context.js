// A Gauntlet entry temporarily owns only its game's settings key. Normal
// settings and statistics retain their existing storage keys and values.
const overrides = new Map();
const copy = value => JSON.parse(JSON.stringify(value));
export function readGameSettings(key) {
    const scoped=overrides.get(key);
    return scoped ? JSON.stringify(scoped.value) : localStorage.getItem(key);
}
export function writeGameSettings(key, serialized) {
    const scoped=overrides.get(key);
    if (!scoped) { localStorage.setItem(key,serialized); return; }
    scoped.value=JSON.parse(serialized);
    scoped.changed?.(copy(scoped.value));
}
export function enterGameConfiguration(game, values, changed) {
    const config=game.configuration;
    if (!config) return () => {};
    const previous=copy(config.get());
    const value=copy(values ?? previous);
    overrides.set(config.key,{value,changed});
    config.set(copy(value));
    return () => { overrides.delete(config.key); config.set(previous); };
}
