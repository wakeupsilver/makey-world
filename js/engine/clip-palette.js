// The vivid Makey Makey clip palette for the toy-set overworld (docs/design/08-OVERWORLD-RESTYLE.md §5).
// Each clip color has four steps: hi (top light, hover) · base (the toon albedo) · shade (side faces, pressed)
// · deep (text and icons on white, outlines in that hue). palette.js stays for districts not converted yet.
export const CLIP = {
  lime:   { hi: '#b6f25c', base: '#8be12a', shade: '#5fae12', deep: '#2f6a00' },
  green:  { hi: '#35dc8a', base: '#00b85c', shade: '#00873f', deep: '#00552a' },
  banana: { hi: '#ffe566', base: '#ffd21a', shade: '#e0a400', deep: '#9a6a00' },
  orange: { hi: '#ff9450', base: '#ff6a13', shade: '#d94a00', deep: '#8f2f00' },
  red:    { hi: '#ff5068', base: '#e8112d', shade: '#b80c22', deep: '#7d0718' },
  white:  { hi: '#ffffff', base: '#ffffff', shade: '#e3e6ec', deep: '#b9bec8' },
  gray:   { hi: '#c5c9ce', base: '#9ea3a8', shade: '#6f757c', deep: '#3f444b' },
};
/** Shorthand: C.red === CLIP.red.base. */
export const C = Object.fromEntries(Object.entries(CLIP).map(([k, v]) => [k, v.base]));
export const INK = '#1f1a2e', SILVER = '#d5dae2', CYAN = '#2ee6e6', WOOD = '#b9793f';
/** The candy sky behind every tray (top → middle → bottom of the screen). */
export const SKY = ['#39c8ff', '#9be7ff', '#ffe3f1'];

/** District colors: rim, roofs and the bridge cable that leads there; ground tint + its trace color; glyph. */
export const DISTRICTS = {
  lot:         { clip: 'red',    ground: '#ffd6d0', trace: '#ffb0b6', glyph: '★' },
  junction:    { clip: 'red',    ground: '#ffd6d0', trace: '#ffb0b6', glyph: '★' },
  anglepark:   { clip: 'orange', ground: '#ffe3c2', trace: '#ffc890', glyph: '÷' },
  storyharbor: { clip: 'banana', ground: '#fff3b8', trace: '#ffe07a', glyph: '¶' },
  sparkworks:  { clip: 'green',  ground: '#cdf5dc', trace: '#9be8bb', glyph: 'Ω' },
};
/** Pathway → district clip color (the HUD stickers use these too). */
export const PATHWAY_CLIP = { start: 'red', math: 'orange', ela: 'banana', sci: 'green' };
