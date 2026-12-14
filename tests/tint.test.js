const assert = require('assert'), fs = require('fs'), vm = require('vm'), ts = require('typescript');
function load(file, imports) {
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2015 },
    }).outputText;
    const box = { exports: {}, require: name => imports[name] || {} };
    vm.runInNewContext(code, box);
    return box.exports;
}
const sketch = { Types: { Group: 'Group', Text: 'Text' }, Style: { FillType: { Color: 'Color' } } };
const compat = load('src/sketch/compat.ts', { '.': { sketch } });
const styles = load('src/meaxure/helpers/styles.ts', { '../../sketch': { sketch } });
const layerImports = {};
const tint = load('src/meaxure/export/tint.ts', {
    '../../sketch': { sketch }, '../../sketch/compat': compat,
    '../helpers/styles': styles, './layers': layerImports,
});
Object.assign(layerImports, load('src/meaxure/export/layers.ts', {
    '../../sketch': { sketch }, '../../sketch/compat': compat, './tint': tint,
}));
const fill = color => ({ enabled: true, fillType: 'Color', color });
const white = fill('#FFFFFFFF'), gray = fill('#F8F8FAFF'), red = fill('#FF0000FF');
const label = id => ({ id, type: 'Text', layers: [], style: {} });
const group = (id, style, layers) => ({ id, type: 'Group', style, layers, exportFormats: [] });
const root = group('modal', { tint: undefined, fills: [white] }, [
    group('notice', { tint: undefined, fills: [gray] }, [label('notice-text')]),
    group('tinted', { tint: red, fills: [white] }, [label('tinted-text')]),
    label('sibling'),
]);
const [layers] = layerImports.getChildrenForExport(root);
const colors = {};
for (const layer of layers) {
    if (layer instanceof layerImports.LayerPlaceholder) {
        tint.pushTintStack(layer.getValue());
        continue;
    }
    tint.updateTintStackBeforeLayer(layer);
    if (layer.type !== 'Text') continue;
    const data = { color: styles.parseColor('#828C94FF') };
    tint.applyTint(layer, data);
    colors[layer.id] = data.color['rgba-hex'];
}
assert.deepStrictEqual(colors, { 'notice-text': '#828C94FF', 'tinted-text': '#FF0000FF', sibling: '#828C94FF' });
assert.strictEqual(tint.getTintFill({ tint: { ...red, enabled: false }, fills: [white] }), undefined);
assert.strictEqual(tint.getTintFill({ fills: [white] }), white, 'legacy group fills remain tints');
assert.strictEqual(tint.getTintFill({ fills: [{ ...white, sketchObject: { layeringType: () => 0 } }] }), undefined);
const nativeTint = { ...red, sketchObject: { layeringType: () => 1 } };
assert.strictEqual(tint.getTintFill({ fills: [nativeTint] }), nativeTint);
assert.strictEqual(tint.getTintFill({ fills: [{ ...white, enabled: false }] }), undefined);
assert.strictEqual(tint.getTintFill(undefined), undefined);
console.log('PASS: container backgrounds preserve #828C94, explicit tints remain scoped, disabled and legacy tints handled');
