// The paper, the wood's grain and the pigment that never lies quite even. They stay put on the sheet, so they are worked out once for each size of the screen.
fn mixed(p: vec2u) -> u32 {
  var h = (p.x * 0x9E3779B9u) ^ (p.y * 0x85EBCA6Bu); h ^= h >> 15u; h *= 0x2C1B3C6Du; h ^= h >> 12u; h *= 0x297A2D39u;
  return h ^ (h >> 15u);
}
fn at(i: vec2i) -> f32 { return f32(mixed(vec2u(i + 20000)) & 0xffffu) / 65535.; }
fn rough(p: vec2f) -> f32 {
  let i = vec2i(floor(p)); var f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(at(i), at(i + vec2i(1, 0)), f.x), mix(at(i + vec2i(0, 1)), at(i + vec2i(1, 1)), f.x), f.y);
}
fn cloudy(start: vec2f, octaves: i32) -> f32 {
  var p = start; var sum = 0.; var part = .5; var all = 0.;
  for (var i = 0; i < octaves; i++) { sum += part * rough(p); all += part; part *= .5; p = p * 2.03 + 17.3; }
  return sum / all;
}
@fragment fn made(i: Screen) -> @location(0) vec4f {
  let p = i.at.xy / max(.5, print.paper.w);
  let tone = .5 + .55 * (cloudy(p / 170., 4) - .5) + .35 * (cloudy(p / 15., 2) - .5) + .28 * (rough(p / 1.6) - .5);
  var fibres = 0.;
  for (var k = 0; k < 3; k++) {
    let turn = at(vec2i(k, 7)) * 3.14; let q = mat2x2f(cos(turn), -sin(turn), sin(turn), cos(turn)) * p + vec2f(0., 9. * rough(p / 38. + f32(k) * 9.));
    fibres += smoothstep(.80, .93, rough(q / vec2f(30., 1.5)));
  }
  let grain = vec2f(p.x, p.y + .05 * p.x); let slow = cloudy(grain / vec2f(374., 59.5), 3); let ring = .5 + .5 * sin(6.2831 * (grain.y + 76.5 * (slow - .5)) / 8.5);
  let fine = clamp((cloudy(grain / vec2f(85., 3.4), 2) - .35) * 1.8, 0., 1.);
  let speckle = smoothstep(.62, .85, rough(p / 1.15)) * smoothstep(.5, .75, cloudy(p / 130. + 40., 2));
  return vec4f(tone - .16 * fibres, .55 * ring * ring + .45 * fine, cloudy(p / 75., 3), speckle);
}
