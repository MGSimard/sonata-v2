// Rewrites what WebGL2 has no place for: storage buffers become pictures of numbers, multisampled pictures arrive already averaged,
// a sample mask becomes an alpha that the card turns into samples, and compute shaders draw into what they would have written.

/** Finds the end of what opens at `from`, and the commas in between. */
function closing(code: string, from: number) {
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}" }, stack: string[] = [], commas: number[] = []
  for (let i = from; i < code.length; i++) {
    const c = code[i]!
    if (pairs[c]) stack.push(pairs[c])
    else if (c === stack.at(-1)) { stack.pop(); if (!stack.length) return { end: i, commas } }
    else if (c === "," && stack.length === 1) commas.push(i)
  }
  throw new Error("Nothing closes " + code.slice(from, from + 60))
}
/** Rewrites every call of a function whose first argument is one of `names`. */
function calls(code: string, called: string, names: string[], write: (args: string[]) => string): string {
  let out = "", at = 0
  for (const { index } of [...code.matchAll(new RegExp(`\\b${called}\\(`, "g"))]) {
    if (index < at) continue
    const open = index + called.length, { end, commas } = closing(code, open), cuts = [open, ...commas, end], args = cuts.slice(1).map((to, i) => code.slice(cuts[i]! + 1, to).trim())
    if (!names.includes(args[0]!)) continue
    out += code.slice(at, index) + write(args.map((arg, i) => i ? calls(arg, called, names, write) : arg))
    at = end + 1
  }
  return out + code.slice(at)
}
/** Rewrites every place that reads from an array. */
function reads(code: string, name: string, write: (at: string) => string) {
  let out = "", at = 0
  for (const { index } of [...code.matchAll(new RegExp(`\\b${name}\\[`, "g"))]) {
    const open = index + name.length, { end } = closing(code, open)
    out += code.slice(at, index) + write(code.slice(open + 1, end))
    at = end + 1
  }
  return out + code.slice(at)
}

/** How each kind of thing is put together from texels of four numbers. `t` reads one as floats, `b` as bits. */
const KINDS: Record<string, () => string> = {
  "vec4f": () => "t(i)",
  "mat4x4f": () => "mat4x4f(t(i * 4u), t(i * 4u + 1u), t(i * 4u + 2u), t(i * 4u + 3u))",
  "Finish": () => "Finish(t(i * 2u), t(i * 2u + 1u))",
  "Leaf": () => "Leaf(t(i * 3u), t(i * 3u + 1u), t(i * 3u + 2u))",
  "Point": () => "Point(t(i * 5u), t(i * 5u + 1u), t(i * 5u + 2u), t(i * 5u + 3u), t(i * 5u + 4u))",
  "Stem": () => "Stem(t(i * 2u), t(i * 2u + 1u).x, t(i * 2u + 1u).y, t(i * 2u + 1u).z, 0.)",
  "Paint": () => "Paint(t(i * 3u).xyz, t(i * 3u).w, t(i * 3u + 1u).xyz, t(i * 3u + 1u).w, t(i * 3u + 2u).x, b(i * 3u + 2u).y, b(i * 3u + 2u).z)",
  "Thread": () => "Thread(t(i * 2u).xy, vec2f(cos(t(i * 2u).z), sin(t(i * 2u).z)), t(i * 2u).w, t(i * 2u + 1u).x, t(i * 2u + 1u).y, t(i * 2u + 1u).z, t(i * 2u + 1u).w)",
}
function storage(code: string, row: number) {
  code = code.replace(/@group\(1\) @binding\(1\) var<storage, read_write> spun[^\n]*\n/, "")
  for (const [whole, place, name, kind] of [...code.matchAll(/(@group\(\d\) @binding\(\d+\)) var<storage, read> (\w+): (.+);/g)] as unknown as [string, string, string, string][]) {
    const texel = `fn ${name}_b(i: u32) -> vec4u { return textureLoad(${name}_, vec2i(i32(i % ${row}u), i32(i / ${row}u)), 0); }\nfn ${name}_t(i: u32) -> vec4f { return bitcast<vec4f>(${name}_b(i)); }\n`
    const declared = `${place} var ${name}_: texture_2d<u32>;\n${texel}`
    if (kind === "Held") {
      code = code.replace(whole, `${declared}fn ${name}_by(i: u32) -> vec2u { let w = i * 2u + 2u; let four = ${name}_b(w / 4u); return select(four.xy, four.zw, (w & 2u) != 0u); }`)
        .replace("held.by[vertex - held.first]", "held_by(vertex - held_b(0u).x)")
      continue
    }
    const of = kind.match(/^array<(\w+)>$/)?.[1], make = KINDS[of ?? ""]
    if (!make) throw new Error(`No way to read ${name}: ${kind}`)
    code = reads(code, name, at => `${name}_at(u32(${at}))`)
    code = code.replace(whole, `${declared}fn ${name}_at(i: u32) -> ${of} { return ${make().replace(/\b([tb])\(/g, `${name}_$1(`)}; }`)
  }
  return code
}

function pictures(code: string) {
  const named = (kind: RegExp) => [...code.matchAll(kind)].map(([, name]) => name!), many = named(/var (\w+): texture_(?:depth_)?multisampled_2d/g), deep = named(/var (\w+): texture_depth_\w+/g)
  code = calls(code, "textureLoad", many, ([name, at]) => `textureLoad(${name}, ${at}, 0)`)
  for (const called of ["textureLoad", "textureSampleLevel"]) code = calls(code, called, deep, args => `${called}(${args.join(", ").replace(/, 0$/, called === "textureLoad" ? ", 0" : ", 0.")}).x`)
  return code.replace(/texture_depth_multisampled_2d|texture_depth_2d|texture_multisampled_2d<f32>/g, "texture_2d<f32>").replace(/texture_depth_cube/g, "texture_cube<f32>")
}

const swap = (code: string, from: string, to: string) => {
  if (!code.includes(from)) throw new Error("The shader changed. Missing: " + from.slice(0, 120))
  return code.replace(from, () => to)
}
const from = (code: string, start: string) => { const at = code.indexOf(start); if (at < 0) throw new Error("The shader changed. Missing: " + start); return code.slice(at) }
/** The part of the code that a pattern finds. */
const part = (code: string, pattern: RegExp) => { const found = code.match(pattern); if (!found) throw new Error("The shader changed. Missing: " + pattern); return found[0] }
const PER_SLICE = "@group(3) @binding(0) var<uniform> slice: vec4u;\n"

interface Numbers { row: number; open: number }
/** What only one shader does, by a line that gives it away. */
const ALONE: [sign: string, change: (code: string, numbers: Numbers) => string][] = [
  // The kept picture fills whole pixels, because a mask can't leave some of its samples out.
  ["fn primed(p: vec2i) -> Primed", code => swap(swap(swap(code, ", @builtin(sample_mask) mask: u32 }", " }"), "let filled = clamp(round(c.a * 4.), 1., 4.);", ""), "Primed(c * 4. / filled, textureLoad(keptDepth, p, 0).r, (1u << u32(filled)) - 1u)", "Primed(c, textureLoad(keptDepth, p, 0).r)")],
  ["struct Stood", code => swap(swap(code, ", @builtin(sample_mask) mask: u32 }", " }"), "return Stood(vec4f(0.), textureLoad(keptDepth, p, 0).r, (1u << filled) - 1u);", "return Stood(vec4f(0., 0., 0., f32(filled) * .25), textureLoad(keptDepth, p, 0).r);")],
  ["/** Averages what stands still. An alpha of 2", (code, { open }) => swap(code, from(code, "/** Averages what stands still. An alpha of 2"), `
struct Taken { c: vec4f, share: f32 }
fn taken(at: vec4f) -> Taken { let one = textureLoad(drawn, vec2i(at.xy), 0); let open = clamp(floor((one.a + .5) / ${open / 4}.), 0., 4.); return Taken(vec4f(one.rgb, max(one.a - open * ${open / 4}., 0.)), 1. - open * .25); }
@fragment fn settle(i: Screen) -> @location(0) vec4f { return taken(i.at).c; }
@fragment fn cover(i: Screen) -> @location(0) vec4f { return vec4f(taken(i.at).share); }
@fragment fn nearest(i: Screen) -> @location(0) vec4f {
  if (taken(i.at).share == 0.) { return vec4f(0.); }
  var depth = textureLoad(depths, vec2i(i.at.xy), 0);
  // Only one sample's depth is left. Where that one is open, a neighbour knows.
  if (depth == 0.) { for (var k = 0; k < 9; k++) { depth = max(depth, textureLoad(depths, vec2i(i.at.xy) + vec2i(k % 3, k / 3) - 1, 0)); } }
  return vec4f(depth);
}
`)],
  ["fn average(at: vec2i) -> Settled", code => swap(code, part(code, /fn average\(at: vec2i\) -> Settled \{[^]*?\n\}/), `fn average(at: vec2i) -> Settled {
  let facts = textureLoad(drawnFacts, at, 0); return Settled(vec4f(textureLoad(drawn, at, 0).rgb, facts.a), vec4f(facts.rgb, min(facts.a, facts.b * 3.2)));
}`)],
  // Silent pictures say how much of a pixel is covered, and count the tree's samples in sixteens.
  ["let one = textureLoad(near, pixel, s); front += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25;", code => swap(code,
    "for (var s = 0; s < 4; s++) { let one = textureLoad(near, pixel, s); front += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25; object += (step(.1, one.a) * .2 + step(.5, one.a) * .8) * .25; }",
    "let one = textureLoad(near, pixel, 0); let tree = floor((one.a + .5) / 4.) * .25; let whole = one.a - tree * 16.; if (whole > .01) { front = vec4f(unpacked(one.rgb / whole) * whole, whole); object = whole * .2 + tree * .8; }")],
  ["let one = textureLoad(kept, at, s); c += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25;", code => swap(code,
    "for (var s = 0; s < 4; s++) { let one = textureLoad(kept, at, s); c += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25; }",
    "let one = textureLoad(kept, at, 0); let whole = one.a - floor((one.a + .5) / 4.) * 4.; if (whole > .01) { c = vec4f(unpacked(one.rgb / whole) * whole, whole); }")],
  ["return vec4f(packed(shade(i)), .3333)", code => swap(code, "return vec4f(packed(shade(i)), .3333)", "return vec4f(packed(shade(i)), 1.)")],
  ["return vec4f(packed(bark(i).c.rgb), 1.)", code => swap(swap(code, "return vec4f(packed(bark(i).c.rgb), 1.)", "return vec4f(packed(bark(i).c.rgb), 17.)"), "return vec4f(packed(blossom(i).c.rgb), 1.)", "return vec4f(packed(blossom(i).c.rgb), 17.)")],
  ["return vec4f(0., 0., 0., 2.)", (code, { open }) => code.replaceAll("return vec4f(0., 0., 0., 2.)", `return vec4f(0., 0., 0., ${open}.)`)],

  // Light that is worked out from scratch costs Windows a second of compiling for each surface, and three for the brass.
  // The back of a surface takes the cove's light and the fill from the map of its front, and the table that the brass mirrors takes them from the brass.
  ["shades = shadesAt(world, -N);", code => swap(code, "} else { shades = shadesAt(world, -N); }",
    "} else { let soft = textureSampleLevel(softLight, edge, i.kept, 0.); shades = Shades(lampVisibility(world, -N), soft.rgb, soft.a, 1.); }")],
  ["fn seenFrom(r: vec3f", code => swap(code, "(directLight(hit, face, foot) + fillLight(hit, face))",
    "(lampLight(hit, face, foot) + room.electric * coveSent(hit, face, max(dot(face, shades.cove), 0.)) + windowOnto(hit, face, true) + bounced(hit, face) * shades.fill)")],
  // The Pianist sits inside the grid of light that the piano reads, and takes half as long to compile with it.
  ["var light = directLight(p, n, lampVisibility(p, n));", code => swap(code, "var light = directLight(p, n, lampVisibility(p, n));", "var light = electricLight(p, n) + windowLight(p, n);")],
  // One picture can't be read through two samplers.
  ["textureSampleBias(layers, tiled,", code => code.replace("textureSampleBias(layers, tiled,", "textureSampleBias(layers, sharp,")],
  ["fn spin(@builtin(global_invocation_id) turn: vec3u) {", (code, { row }) => swap(swap(swap(code,
    "@compute @workgroup_size(64) fn spin(@builtin(global_invocation_id) turn: vec3u) {", `@fragment fn spin(i: Screen) -> @location(0) vec4u {\n  let texel = u32(i.at.x) + u32(i.at.y) * ${row}u; let turn = vec2u(texel / 2u, 0u);`),
    "if (which >= 5u) { return; }", "if (which >= 5u) { discard; }"),
    part(code, /spun\[turn\.x\] = Thread\([^\n]*\n/), `let run = normalize(VALLEY * q.x + right * q.y + 1e-6);
  return bitcast<vec4u>(select(vec4f(p, atan2(run.y, run.x), u), vec4f(bend, lift, 98. + 5. * swing(u / 45. + seed), patch_), (texel & 1u) == 1u));\n`)],
  ["fn gather(@builtin(global_invocation_id) id: vec3u) {", code => {
    code = code.replace(/@group\(1\) @binding\(\d\) var \w+: texture_storage_3d[^\n]*\n/g, "")
    for (const name of ["gather", "aroundPiano"]) code = swap(code, `@compute @workgroup_size(4, 4, 4) fn ${name}(@builtin(global_invocation_id) id: vec3u) {`, `@fragment fn ${name}(i: Screen) -> @location(0) vec4f { let id = vec3u(vec2u(i.at.xy), slice.x);`)
    return code.replace(/(let cells = [^\n]*)\{ return; \}/g, "$1{ discard; }").replace(/textureStore\(\w+, id, ([^\n]*)\);\n/g, "return $1;\n") + PER_SLICE
  }],
  ["var<workgroup> reach: array<atomic<u32>, 2>;", code => swap(code, from(code, "/** Leaves out what no view shows."), `${PER_SLICE}
@fragment fn gather(i: Screen) -> @location(0) vec4f {
  let p = GRID_AT + (vec3f(floor(i.at.xy), f32(slice.x)) + .5) / GRID_FIT; var sum = vec3f(0.); let count = u32(music.counts.x);
  if (length((p - vec3f(-1.8, 7.2, -8.8)) / vec3f(12., 8.5, 11.)) > 1.15) { return vec4f(0.); }
  for (var k = 0u; k < count; k++) {
    let lamp = music.lamp[k]; let d = (p - lamp.xyz) / lamp.w; let far = dot(d, d);
${part(code, /    if \(far > 6\.5\) \{ continue; \}[^]*?    sum \+= tint\.rgb \* near;\n/)}  }
${part(code, /  sum \/= 1\. \+ \.20[^]*?(?=  textureStore\(gathered, id, vec4f\(sum)/)}  return vec4f(sum, lamps / max(sum.r + sum.g + sum.b, .0001));
}
`)],
]

/** `row` and `open` are in src/render/webgl/key.ts, which the browser uses too. Also returns which fragment shaders answer with the share of the pixel that they cover. */
export function adapt(code: string, numbers: Numbers) {
  code = code.replaceAll("\r\n", "\n")
  for (const [sign, change] of ALONE) if (code.includes(sign)) code = change(code, numbers)
  const covering = [...code.matchAll(/@fragment fn (\w+)\([^\n]*\) -> @builtin\(sample_mask\) u32/g)].map(([, name]) => name)
  if (code.includes("struct Stood")) covering.push("stand")
  code = code.replace(/@builtin\(sample_mask\) u32/g, "@location(0) vec4f").replace(/return mask;/g, "return covering(mask);")
  if (code.includes("covering(mask)")) code += "\nfn covering(mask: u32) -> vec4f { return vec4f(0., 0., 0., f32((mask & 1u) + ((mask >> 1u) & 1u) + ((mask >> 2u) & 1u) + ((mask >> 3u) & 1u)) * .25); }"
  code = storage(pictures(code), numbers.row)
  if (code.includes("unpack4x8unorm(")) code = code.replaceAll("unpack4x8unorm(", "shares(") + "\nfn shares(four: u32) -> vec4f { return vec4f((vec4u(four) >> vec4u(0u, 8u, 16u, 24u)) & vec4u(255u)) / 255.; }"
  return { code, covering }
}
