struct Print {
  view: vec4f,  // the middle of the picture, then what a unit is on screen
  clock: vec4f, // time, how far the pigment has travelled, how stirred the fish is, pixels to a unit
  flood: vec4f, // how far the music has spread from the player, how much of it, and how hard the piano was just played
  stage: vec4f, // where the piano's picture lies: its left, its bottom, its width and its height
  paper: vec4f, // its colour, and the pixels of the screen to a unit
  wake: vec4f,  // how far the fish has risen, how open its eye is, how far it has looked down, and how far the loud inks have spread from it
  life: vec4f,  // how full its lungs are, how loud it sings, how far its song has travelled, and where the piano comes in the drawing
  drops: array<vec4f, DROPS>, // when and where it landed, then the block, plus how wide it spreads
  limbs: array<vec4f, LIMBS3>,
  roots: array<vec4f, ROOTS>,
  inks: array<vec4f, INKS3>,
  streams: array<vec4f, STREAMS3>,
  blocks: array<vec4f, BLOCKS>, // where its ink landed, how far it has spread, and how much ink was there already, plus 2 while drops move in it
}
/** Depth is the place in the drawing, so what lies under something opaque is never coloured in. */
const ORDERS = 1048576.;
@group(0) @binding(2) var<uniform> print: Print;
@group(0) @binding(5) var air: texture_2d<f32>;
fn ink(which: i32, fresh: f32, loud: f32) -> vec3f { return mix(mix(print.inks[which * 3].rgb, print.inks[which * 3 + 1].rgb, fresh), print.inks[which * 3 + 2].rgb, loud); }
fn thinned(root: vec3f, load: f32) -> vec3f { return pow(max(root, vec3f(.02)), vec3f(load)); }
/** Until a block is printed it has no colour and little contrast: black ink with so much water in it that even the darkest is only `darkest`. */
fn washed(root: vec3f, darkest: f32) -> vec3f { return vec3f(mix(darkest, 1., pow(dot(root * root, vec3f(.2126, .7152, .0722)), .23))); }
fn laid(root: vec3f, printed: f32, load: f32) -> vec3f { return mix(washed(root, .5), thinned(root, load), printed); }
/** Lines keep a little more of their ink than shapes do, or the drawing falls apart. */
fn scored(root: vec3f, printed: f32) -> vec3f { return mix(washed(root, .2), root, printed); }
