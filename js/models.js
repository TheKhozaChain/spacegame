/* Every ship is built here from extruded outlines and primitives, merged into one geometry per type.
   Ships point along +y, with +z towards the camera. A part's glow (0..1) turns paint into light. */
const MODELS = (() => {
  const WHITE = [.70, .75, .80], STEEL = [.16, .20, .26], DARK = [.06, .07, .09], CYAN = [.25, .85, 1], CORAL = [1, .23, .10], INK = [.085, .075, .10], BONE = [.40, .33, .31], GOLD = [1, .62, .18], VIOLET = [.62, .32, 1];
  const M = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
  const ext = (pts, d, bv = .12) => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -d / 2); return g; };
  const sym = (half) => [...half, ...half.slice().reverse().filter((p) => p[0] !== 0).map(([x, y]) => [-x, y])];
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), oct = (r, d = 0) => new THREE.OctahedronGeometry(r, d);
  const tor = (r, t, a = 6, b = 36, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc), sph = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b);

  const taper = (g, y0, y1, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))); p.setZ(i, p.getZ(i) * (1 - k * f)); } return g; }; // pinch a hull towards its nose

  function build(parts) {
    const pos = [], nor = [], col = [];
    for (const [geo, c, glow, m, mirror] of parts) for (const side of mirror ? [1, -1] : [1]) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
      const smooth = geo.type === 'SphereGeometry' || geo.type === 'TorusGeometry'; if (!smooth) g.computeVertexNormals();
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i += 9) for (const k of side > 0 ? [0, 3, 6] : [0, 6, 3]) {
        pos.push(p[i + k] * side, p[i + k + 1], p[i + k + 2]); nor.push(n[i + k] * side, n[i + k + 1], n[i + k + 2]); col.push(...c, glow); }
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('acol', new THREE.Float32BufferAttribute(col, 4)); return o;
  }

  const player = build([
    [taper(ext(sym([[0, 4.3], [.2, 3.2], [.5, 1.3], [.72, -.6], [.7, -1.2], [.46, -2.0]]), .72, .16), -.2, 4.3, .88), WHITE, 0],
    [taper(ext(sym([[0, 2.2], [.26, 1.0], [.34, -.9], [.18, -1.7]]), .5, .14), 0, 2.2, .7), STEEL, 0, M([0, -.1, .42])],
    [sph(.5), [.03, .10, .16], 0, M([0, .75, .62], [0, 0, 0], [.62, 1.7, .66])],
    [ext([[.5, .7], [1.2, -.05], [3.15, -1.55], [3.25, -2.25], [2.5, -2.0], [1.2, -1.55], [.5, -1.5]], .16, .07), WHITE, 0, M([0, 0, -.08], [0, .10, 0]), true],
    [ext([[1.25, -.28], [3.02, -1.62], [3.05, -1.8], [1.25, -.62]], .06, .02), CYAN, .85, M([0, 0, .16], [0, .10, 0]), true],
    [ext([[2.95, -.9], [3.25, -1.3], [3.35, -2.7], [3.1, -2.6]], .42, .05), STEEL, 0, M([0, 0, -.35], [0, .10, 0]), true],
    [ext([[.45, -1.0], [1.05, -1.9], [1.2, -2.8], [.8, -2.6], [.45, -2.0]], .12, .05), STEEL, 0, M([.05, 0, .5], [0, -.75, 0]), true],
    [cyl(.34, .42, 1.5), DARK, 0, M([.72, -1.55, 0]), true], [cyl(.27, .33, .18), CYAN, 1, M([.72, -2.36, 0]), true],
    [cyl(.07, .09, 1.5, 6), STEEL, 0, M([1.55, .15, -.22]), true], [cyl(.05, .05, .3, 6), CYAN, .7, M([1.55, .95, -.22]), true],
    [box(.10, 1.5, .05), CYAN, .7, M([.42, -.5, .5], [0, .5, 0]), true],
    [ext([[.72, 1.35], [1.35, .75], [1.3, .55], [.72, .75]], .08, .04), STEEL, 0, null, true],
  ]);
  const wing = build([ // wingman drone
    [ext(sym([[0, 1.2], [.35, .1], [.9, -.7], [.3, -.55]]), .22, .08), WHITE, 0], [sph(.26), CYAN, .9, M([0, .1, .24])], [cyl(.16, .2, .2, 8), CYAN, 1, M([0, -.6, 0])],
  ]);

  // The invaders: black ceramic, bone ribs, and always one watching eye.
  const eye = (r, p, c = CORAL) => [[sph(r * 1.35, 16, 10), DARK, 0, M(p)], [sph(r), c, 1, M([p[0], p[1] + r * .35, p[2] + r * .62])]];
  const drone = build([
    [ext(sym([[0, 1.9], [.55, .5], [.5, -.7], [0, -1.1]]), .5, .14), INK, 0],
    [ext([[.45, .2], [1.75, .95], [2.05, .3], [1.5, -1.25], [1.15, -.35], [.45, -.6]], .16, .07), INK, 0, M([0, 0, -.05], [0, -.28, 0]), true],
    [ext([[.75, .35], [1.62, .80], [1.70, .62], [.8, .08]], .06, .02), CORAL, .8, M([0, 0, .15], [0, -.28, 0]), true],
    [ext(sym([[0, 1.6], [.18, .5], [0, .3]]), .3, .05), BONE, 0, M([0, 0, .34])], ...eye(.27, [0, -.05, .38]), [cyl(.2, .26, .25, 6), CORAL, .9, M([.3, -.98, 0]), true],
  ]);
  const mite = build([[oct(.62), INK, 0, M([0, 0, 0], [0, 0, 0], [.8, 1.5, .7])], [oct(.36), CORAL, 1, M([0, .1, .26])],
    [ext([[.2, .3], [.95, -.45], [.7, -.9], [.3, -.2]], .1, .04), BONE, 0, M([0, 0, 0], [0, -.4, 0]), true]]);
  const hunter = build([
    [ext(sym([[0, 1.3], [.5, .8], [.62, -.6], [.3, -1.4]]), .55, .16), INK, 0],
    [ext([[.5, .5], [1.5, .2], [2.35, 1.0], [2.5, 2.5], [1.95, 1.35], [1.3, .95], [.5, 1.0]], .2, .08), BONE, 0, M([0, -.3, 0]), true],
    [ext([[.5, -.2], [1.4, -.5], [2.2, -1.7], [1.1, -1.15], [.5, -.9]], .2, .08), INK, 0, M([0, 0, -.1]), true],
    [ext([[2.12, 1.05], [2.36, 2.0], [2.02, 1.3]], .3, .03), CORAL, 1, M([0, -.3, 0]), true], ...eye(.42, [0, .15, .42]),
    [cyl(.24, .3, .3, 8), CORAL, .9, M([.32, -1.5, 0]), true]]);
  const lancer = build([
    [ext(sym([[0, 3.0], [.24, 1.0], [.5, -.4], [.34, -1.9]]), .4, .12), BONE, 0], [tor(1.25, .16, 6, 28), INK, 0, M([0, .1, 0], [.35, 0, 0])],
    [tor(1.25, .05, 5, 28), CORAL, 1, M([0, .1, .18], [.35, 0, 0])], [ext([[.3, -.6], [1.7, -1.5], [1.9, -2.5], [.3, -1.6]], .16, .06), INK, 0, null, true], ...eye(.38, [0, .1, .38])]);
  const pods = [0, 1, 2].flatMap((i) => { const a = i * Math.PI * 2 / 3, c = Math.cos(a), s = Math.sin(a);
    return [[oct(.72), INK, 0, M([c * 2, s * 2, 0], [0, 0, a], [1.5, .8, .8])], [oct(.36), VIOLET, 1, M([c * 2.35, s * 2.35, .3])], [box(1.6, .22, .22), BONE, 0, M([c * 1.0, s * 1.0, 0], [0, 0, a])]]; });
  const weaver = build([[sph(.85, 20, 14), INK, 0], [tor(2.0, .12, 6, 40), INK, 0], ...pods, ...eye(.45, [0, 0, .62], VIOLET)]);
  const bulwark = build([
    [ext(sym([[0, 1.4], [1.7, 1.9], [2.6, .8], [2.3, -1.2], [1.1, -1.9], [0, -1.5]]), .8, .22), INK, 0],
    [ext(sym([[0, 2.0], [1.9, 2.6], [3.2, 1.2], [2.9, .7], [1.75, 1.9], [0, 1.35]]), .55, .16), BONE, 0, M([0, .35, .22])],
    [ext([[.5, .3], [1.9, .6], [1.95, .3], [.5, 0]], .1, .03), GOLD, .9, M([0, 0, .6]), true], [cyl(.42, .5, 1.1, 8), DARK, 0, M([1.55, .9, .5]), true], [cyl(.26, .26, .1, 8), GOLD, 1, M([1.55, 1.48, .5]), true], ...eye(.5, [0, -.4, .62], GOLD)]);

  // Bosses
  const descent = build([
    [ext(sym([[0, 7.5], [1.5, 5.2], [2.2, 1], [3.4, -2.4], [2.4, -5], [0, -4]]), 1.8, .45), INK, 0], [ext(sym([[0, 6.2], [.75, 3.6], [.85, -2.5], [0, -3.5]]), 1.6, .3), BONE, 0, M([0, 0, .9])],
    [ext([[1.8, 1.8], [5, 3.6], [10.2, 1.4], [12.4, -2.8], [11.6, -5.6], [9, -2.6], [5, -1.2], [2.4, -3]], .9, .3), INK, 0, M([0, 0, -.2], [0, -.10, 0]), true],
    [ext([[4.6, 2.6], [9.7, .8], [11.5, -2.7], [10.7, -2.2], [9.0, .1], [4.6, 1.7]], .2, .06), CORAL, .75, M([0, 0, .75], [0, -.10, 0]), true],
    [ext([[3, .8], [4.4, 1.2], [4.2, -1.1], [3.1, -1.8]], .5, .12), BONE, 0, M([0, 0, .7], [0, -.1, 0]), true], [cyl(.9, 1.1, 1.8, 12), DARK, 0, M([1.5, -4.8, 0]), true], [cyl(.75, .75, .2, 12), CORAL, 1, M([1.5, -5.75, 0]), true],
    [tor(1.75, .3, 8, 36), BONE, 0, M([0, .6, 2.0])], ...eye(1.05, [0, .6, 1.8])]);
  const turret = build([[cyl(1.5, 1.8, .9, 8), INK, 0, M([0, 0, 0], [Math.PI / 2, 0, 0])], [cyl(.3, .4, 2.6, 8), BONE, 0, M([.5, 1.4, .4]), true], [cyl(.2, .2, .1, 8), CORAL, 1, M([.5, 2.75, .4]), true], [sph(.7), CORAL, .9, M([0, 0, .6])]]);
  const spikes = [...Array(12)].map((_, i) => { const a = i * Math.PI / 6; return [new THREE.ConeGeometry(.42, 2.2, 5), i % 2 ? BONE : INK, 0, M([Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0], [0, 0, a - Math.PI / 2])]; });
  const lattice = build([[new THREE.IcosahedronGeometry(2.7, 1), INK, 0], [new THREE.IcosahedronGeometry(2.0, 0), GOLD, .8, M([0, 0, 1.05])], [tor(3.1, .22, 6, 48), BONE, 0], ...spikes, ...eye(.95, [0, 0, 2.3], GOLD)]);
  const plate = build([[ext([[-2.1, -.5], [-1.6, .7], [1.6, .7], [2.1, -.5], [1.4, -.9], [-1.4, -.9]], .7, .16), BONE, 0], [box(2.4, .16, .1), GOLD, .9, M([0, .2, .55])]]);
  const halluc = build([
    [ext(sym([[0, 5.4], [.9, 3.2], [1.6, 0], [1.1, -3.2], [0, -4.4]]), 1.2, .35), INK, 0], [ext(sym([[0, 4.6], [.35, 2.2], [0, .6]]), .9, .12), VIOLET, .8, M([0, 0, .55])],
    [ext([[1.3, 1.5], [3.6, 3.4], [6.4, 3.0], [8, -.4], [7.2, -3.4], [6.1, -.2], [4.2, .8], [1.4, -.6]], .5, .18), BONE, 0, M([0, 0, 0], [0, -.22, 0]), true],
    [ext([[1.2, -1.2], [3.2, -2], [4.4, -5.6], [2.4, -3.6], [1, -3]], .4, .14), INK, 0, M([0, 0, -.3]), true], ...eye(.9, [0, -.3, .95], VIOLET), [cyl(.45, .6, .4, 8), VIOLET, 1, M([.65, -3.9, 0]), true]]);
  const lash = [...Array(18)].map((_, i) => { const a = i * Math.PI / 9; return [new THREE.ConeGeometry(.75, 4.6 + (i % 3) * 1.3, 4), i % 3 ? INK : BONE, 0, M([Math.cos(a) * 9.3, Math.sin(a) * 9.3, -.5], [0, 0, a - Math.PI / 2])]; });
  const overmind = build([[sph(7, 40, 28), INK, 0, M([0, 0, -2.4])], [tor(7.3, .95, 10, 72), BONE, 0], [tor(7.3, .16, 6, 72), CORAL, 1, M([0, 0, 1.0])], [tor(5.7, .22, 6, 60), INK, 0, M([0, 0, 2.6])], ...lash]);
  const iris = build([[sph(3.1, 30, 20), [.02, .01, .02], 0, M([0, 0, 0], [0, 0, 0], [1, 1, .5])], [tor(2.55, .5, 8, 48), CORAL, .9, M([0, 0, .9])], [tor(1.75, .14, 6, 40), GOLD, 1, M([0, 0, 1.35])], [sph(.75), [1, .85, .7], 1, M([0, 0, 1.4])],
    ...[...Array(16)].map((_, i) => { const a = i * Math.PI / 8; return [box(.8, .1, .1), GOLD, .9, M([Math.cos(a) * 2.2, Math.sin(a) * 2.2, 1.25], [0, 0, a])]; })]);
  const lid = build([[new THREE.SphereGeometry(7.15, 40, 14, 0, Math.PI, 0, Math.PI / 2), BONE, 0, M([0, 0, -2.2], [0, 0, 0])]]);
  // Hazards, scenery and the newer machines
  const rockGeo = (seed, r) => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n = 1 + .22 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) + .15 * Math.sin(v.z * 5.3 + seed * 3 + v.x * 2) + .08 * Math.cos(v.y * 9 + seed); p.setXYZ(i, v.x * n * r, v.y * n * r * .84, v.z * n * r * .9); } return g; };
  const ROCK = [.27, .235, .21], ICE = [.42, .66, .78], rock0 = build([[rockGeo(1, 1), ROCK, 0]]), rock1 = build([[rockGeo(4, 1), ROCK, 0]]), ice = build([[rockGeo(7, 1), ICE, .04]]);
  const rockFar = build([[rockGeo(1, 1), [.045, .042, .042], 0]]), iceFar = build([[rockGeo(7, 1), [.05, .10, .14], 0]]); // scenery is kept dark so it never reads as a threat
  const crystal = build([[oct(1), [.35, .9, 1], .62, M([0, 0, 0], [0, 0, 0], [.62, 1.5, .62])], [oct(.7), [.75, .97, 1], .8, M([.62, -.3, 0], [0, 0, -.6], [.5, 1.3, .5])], [oct(.62), [.35, .9, 1], .7, M([-.6, -.35, .1], [0, 0, .7], [.5, 1.35, .5])]]);
  const slab = build([[box(9.4, 9.4, 3), [.030, .029, .030], 0], [box(3.4, 7.4, 1.6), [.048, .044, .040], 0, M([-2.2, 0, 2])], [box(3.2, 3.0, 2.8), [.038, .036, .034], 0, M([2.4, 2.2, 2.4])], [cyl(.9, .9, 5, 10), [.045, .042, .040], 0, M([2.5, -2.3, 1.9], [0, 0, Math.PI / 2])], [box(.22, 7.2, .2), GOLD, .16, M([-.25, 0, 2.7])], [box(2.2, .24, .2), GOLD, .2, M([2.4, 2.2, 3.9])], [box(1.2, 1.2, .2), CORAL, .12, M([-2.2, -2, 2.9])]]);
  const rib = build([[ext([[0, 7], [3, 4.6], [4.2, 0], [3, -4.6], [0, -7], [1.6, -3.6], [2.2, 0], [1.6, 3.6]], 1.6, .3), [.12, .05, .06], 0], [ext([[1.0, 4.4], [2.5, 3], [3.1, 0], [2.5, -3], [1.0, -4.4], [2.1, -2.6], [2.6, 0], [2.1, 2.6]], .3, .04), CORAL, .3, M([0, 0, 1.2])]]);
  const brood = build([[sph(1.7, 20, 14), [.13, .06, .08], 0], [tor(1.75, .17, 6, 30), BONE, 0, M([0, 0, 0], [.5, .3, 0])], [tor(1.75, .17, 6, 30), BONE, 0, M([0, 0, 0], [-.6, -.4, 0])], ...[0, 1, 2, 3].map((i) => [sph(.42), CORAL, 1, M([Math.cos(i * 1.57 + .8) * .85, Math.sin(i * 1.57 + .8) * .85, 1.35])])]);
  const phantom = build([[ext(sym([[0, 2.6], [.4, .9], [1.0, .1], [2.9, -1.9], [1.3, -1.2], [.6, -2.2], [0, -1.3]]), .3, .09), [.10, .06, .16], 0], [ext(sym([[0, 2.0], [.16, .7], [0, -.6]]), .3, .04), VIOLET, .9, M([0, 0, .2])], [ext([[1.1, -.05], [2.6, -1.62], [1.3, -.55]], .1, .02), VIOLET, .8, M([0, 0, .16]), true], ...eye(.3, [0, -.2, .3], VIOLET)]);
  const quarry = build([[ext(sym([[0, 3.6], [2.4, 4.6], [4.6, 3], [5.2, -.5], [3.4, -3.6], [0, -2.8]]), 2.2, .5), [.15, .12, .10], 0], [ext(sym([[0, 2.6], [1.6, 3.2], [2.6, .4], [1.2, -2.4], [0, -2]]), 1.6, .3), BONE, 0, M([0, 0, 1])], [ext([[4.4, 2.4], [7.2, 4.6], [8.6, 7.8], [7.6, 8.6], [6.8, 6.2], [4.4, 4.2]], 1, .25), BONE, 0, null, true], [ext([[4.6, .4], [8.2, 1.6], [10.4, 5.2], [9.2, 5.6], [7.4, 3], [4.8, 2]], .8, .2), INK, 0, null, true], [tor(1.7, .3, 8, 32), GOLD, .8, M([0, .6, 2.1])], ...eye(1.1, [0, .6, 1.9], GOLD), [cyl(.7, .9, 1, 10), CORAL, .9, M([2.4, -3.8, 0]), true]]);
  const levhead = build([[ext(sym([[0, 5.6], [1.0, 3.8], [2.7, 1.4], [3.1, -1.4], [1.7, -2.9], [0, -2.4]]), 1.8, .45), [.09, .13, .17], 0], [ext(sym([[0, 4.4], [.6, 2.2], [.9, -1], [0, -1.8]]), 1.6, .25), [.20, .29, .34], 0, M([0, 0, .8])], [ext([[.55, 4.2], [2.0, 5.6], [2.9, 7.6], [2.7, 4.4], [1.9, 2.8]], .7, .15), [.24, .33, .38], 0, null, true], [sph(.55), [.35, .95, 1], 1, M([1.45, 1.2, 1.35]), true], [ext([[2.8, .8], [5.2, -1.4], [5.6, -3.6], [2.9, -1.4]], .4, .12), [.20, .29, .34], 0, null, true]]);
  const levseg = build([[ext(sym([[0, 2], [1.7, 1.5], [2.3, 0], [1.6, -1.5], [0, -1.9]]), 1.5, .35), [.09, .13, .17], 0], [ext([[1.8, .9], [3.9, -.4], [4.3, -2.2], [1.9, -.7]], .3, .1), [.20, .29, .34], 0, null, true], [box(.4, 2.2, .4), [.35, .95, 1], .9, M([0, 0, 1.15])], [sph(.42), [.35, .95, 1], .8, M([0, 0, 1.2])]]);
  const foundry = build([[box(34, 6.4, 3.4), [.13, .115, .10], 0, M([0, 3.4, 0])], [box(36, 2.2, 2.2), BONE, 0, M([0, 6.4, .8])], ...[-10.5, 0, 10.5].flatMap((x) => [[tor(3.1, .55, 8, 36), BONE, 0, M([x, -.4, .6])], [tor(3.1, .14, 6, 36), GOLD, .9, M([x, -.4, 1.2])], [cyl(2.9, 2.9, 1, 24), DARK, 0, M([x, -.4, -.4], [Math.PI / 2, 0, 0])]]), [box(2.4, 5, 2.4), STEEL, 0, M([5.25, .6, .4]), true], [box(.24, 4.4, .2), CORAL, .9, M([5.25, .6, 1.7]), true], [box(2.8, 8, 3), INK, 0, M([16.4, 1.4, .4]), true], [box(.3, 6.6, .2), GOLD, .9, M([16.4, 1.4, 2]), true]]);
  const core = build([[sph(2.1, 22, 16), INK, 0, M([0, 0, -.4])], [sph(1.5), GOLD, .9, M([0, 0, .2])], [sph(.6), [1, .95, .85], 1, M([0, 0, 1.4])]]), door = build([[cyl(2.75, 2.75, .7, 6), [.24, .21, .18], 0, M([0, 0, .2], [Math.PI / 2, 0, 0])], [box(4.4, .3, .3), CORAL, .6, M([0, 0, .6])]]);
  const echo = (() => { const g = player.clone(), c = g.attributes.acol = g.attributes.acol.clone(); for (let i = 0; i < c.count; i++) { if (c.getW(i) > .1) c.setXYZ(i, ...CORAL); else c.setXYZ(i, c.getX(i) * .17, c.getY(i) * .11, c.getZ(i) * .13); } return g; })();
  // Unlockable ships
  const YEL = [1, .74, .16], ORG = [1, .40, .12], LIL = [.72, .45, 1];
  const dart = build([[taper(ext(sym([[0, 5.0], [.24, 3], [.5, .4], [.46, -2.3]]), .5, .12), 0, 5, .85), WHITE, 0], [sph(.42), [.10, .07, .02], 0, M([0, .9, .42], [0, 0, 0], [.6, 2, .6])], [ext([[.4, 1.2], [1.0, .2], [2.5, -3.0], [2.2, -3.2], [1.0, -1.7], [.4, -1.8]], .12, .05), WHITE, 0, M([0, 0, 0], [0, .16, 0]), true], [ext([[.6, .5], [2.3, -2.95], [2.15, -3.05], [.6, -.3]], .06, .02), YEL, .9, M([0, 0, .14], [0, .16, 0]), true], [ext([[.2, -.9], [.75, -2.4], [.7, -3.1], [.2, -2.4]], .1, .04), STEEL, 0, M([0, 0, .4], [0, -1.0, 0]), true], [cyl(.26, .34, 1.4), DARK, 0, M([.42, -1.8, -.1]), true], [cyl(.24, .24, .14), YEL, 1, M([.42, -2.6, -.1]), true]]);
  const anvil = build([[ext(sym([[0, 2.9], [.9, 2.5], [1.35, .8], [1.5, -1.6], [.9, -2.4]]), 1.1, .22), WHITE, 0], [ext(sym([[0, 1.9], [.6, 1.4], [.7, -1.5]]), .9, .16), STEEL, 0, M([0, 0, .6])], [ext([[1.3, 1.6], [2.9, 1.0], [3.5, -.9], [3.0, -2.2], [1.3, -2.0]], .7, .16), STEEL, 0, null, true], [ext([[1.7, 1.0], [2.8, .55], [3.1, -.8], [1.7, -.4]], .1, .03), ORG, .8, M([0, 0, .46]), true], [cyl(.5, .62, 2.6, 12), DARK, 0, M([0, 3.0, .1])], [tor(.55, .13, 6, 24), ORG, 1, M([0, 4.3, .1], [Math.PI / 2, 0, 0])], [cyl(.2, .24, 1.6, 8), STEEL, 0, M([2.4, 1.8, 0]), true], [sph(.5), [.12, .05, .02], 0, M([0, .4, 1.1], [0, 0, 0], [.7, 1.4, .6])], [cyl(.5, .6, 1.0, 12), DARK, 0, M([1.0, -2.2, 0]), true], [cyl(.44, .44, .14, 12), ORG, 1, M([1.0, -2.75, 0]), true]]);
  const mirage = build([[taper(ext(sym([[0, 3.4], [.4, 1.8], [.6, -.4], [.3, -2.1]]), .6, .14), 0, 3.4, .8), WHITE, 0], [tor(2.5, .22, 8, 44, Math.PI * 1.25), WHITE, 0, M([0, -.1, 0], [0, 0, -Math.PI * .125 + Math.PI])], [tor(2.5, .09, 6, 44, Math.PI * 1.25), LIL, 1, M([0, -.1, .2], [0, 0, -Math.PI * .125 + Math.PI])], [ext([[.5, .4], [2.3, .5], [2.3, -.1], [.5, -.7]], .14, .05), STEEL, 0, null, true], [ext([[2.3, 1.0], [3.0, 1.9], [2.9, .2], [2.5, -.6]], .2, .06), WHITE, 0, null, true], [sph(.5), LIL, .9, M([0, .5, .5], [0, 0, 0], [.6, 1.1, .6])], [cyl(.26, .32, .8), DARK, 0, M([.5, -1.8, 0]), true], [cyl(.24, .24, .14), LIL, 1, M([.5, -2.25, 0]), true]]);
  // Set pieces
  const ark = build([[ext(sym([[0, 8], [1.6, 6.6], [2.4, 3], [2.6, -5], [1.8, -6.8]]), 2.2, .4), [.58, .62, .66], 0], [ext(sym([[0, 5.6], [.9, 4.6], [1.2, -4.4]]), 1.8, .3), STEEL, 0, M([0, 0, 1.2])], ...[-3.6, -1.4, .8, 3].flatMap((y) => [[box(.7, .28, .2), [1, .86, .55], 1, M([1.85, y, 1.4]), true], [box(.7, .28, .2), [1, .86, .55], 1, M([1.85, y + .8, 1.4]), true]]), [cyl(1.0, 1.0, 6, 14), WHITE, 0, M([3.6, -1.6, 0]), true], [sph(1.0), WHITE, 0, M([3.6, 1.4, 0]), true], [cyl(.7, .9, 1.2, 12), DARK, 0, M([1.5, -7.3, 0]), true], [cyl(.65, .65, .14, 12), CYAN, 1, M([1.5, -7.95, 0]), true]]);
  const flesh = build([[rockGeo(3, 1), [.022, .004, .009], 0]]), gut = build([[ext([[0, 4.2], [2.6, 3.4], [-1.9, .6], [-3.4, 0], [-1.7, -.7], [2.6, -3.0], [0, -3.8]], 2.4, .5), [.17, .05, .07], 0], [ext([[-3.1, 0], [-1.2, .32], [1.2, 1.2], [1.2, -1.2], [-1.2, -.36]], .3, .04), [.95, .16, .30], .34, M([0, 0, 1.7])]]);
  const heart = build([[rockGeo(2, 1.05), [.34, .03, .08], .12], [tor(1.02, .09, 6, 30), [1, .25, .4], .9, M([0, 0, 0], [.6, .4, 0])], [tor(.98, .07, 6, 30), [1, .25, .4], .8, M([0, 0, 0], [-.9, .7, 0])], [sph(.42), [1, .45, .4], 1, M([0, 0, .75])]]);
  const husk = echo.clone();
  const shard = build([[new THREE.TetrahedronGeometry(.6), INK, 0, M([0, 0, 0], [0, 0, 0], [1, 1.5, .6])]]);
  const shardP = build([[new THREE.TetrahedronGeometry(.6), WHITE, 0, M([0, 0, 0], [0, 0, 0], [1, 1.5, .6])]]);
  const missile = build([[cyl(.02, .16, .5, 6), CYAN, .5, M([0, .6, 0])], [cyl(.16, .16, .9, 6), WHITE, 0], [ext([[.1, -.2], [.4, -.6], [.1, -.5]], .04, 0), STEEL, 0, null, true]]);
  const blade = build([[ext([[-.35, -1.1], [0, 1.4], [.35, -1.1], [0, -.7]], .1, .06), CYAN, .75]]);

  const defs = { player: [player, 2], wing: [wing, 4], drone: [drone, 90], mite: [mite, 120], hunter: [hunter, 40], lancer: [lancer, 20], weaver: [weaver, 16], bulwark: [bulwark, 12], descent: [descent, 2], turret: [turret, 6],
    lattice: [lattice, 2], plate: [plate, 24], halluc: [halluc, 8], overmind: [overmind, 2], iris: [iris, 2], lid: [lid, 4], shard: [shard, 220], shardP: [shardP, 40], missile: [missile, 60], blade: [blade, 8],
    rock0: [rock0, 80], rock1: [rock1, 80], ice: [ice, 40], rockFar: [rockFar, 40], iceFar: [iceFar, 80], crystal: [crystal, 24], slab: [slab, 60], rib: [rib, 40], brood: [brood, 16], phantom: [phantom, 24], quarry: [quarry, 1], levhead: [levhead, 1], levseg: [levseg, 24], foundry: [foundry, 1], core: [core, 3], door: [door, 3], echo: [echo, 3], husk: [husk, 12], dart: [dart, 2], anvil: [anvil, 2], mirage: [mirage, 2], ark: [ark, 1], flesh: [flesh, 150], gut: [gut, 34], heart: [heart, 4] };

  // Pick-up glyphs, drawn once into an 8-cell atlas.
  function icons() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 64); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round';
    const at = (i, f) => { x.save(); x.translate(i * 64 + 32, 32); x.beginPath(); f(); x.restore(); };
    at(0, () => { x.moveTo(-14, 4); x.lineTo(0, -10); x.lineTo(14, 4); x.moveTo(-14, 18); x.lineTo(0, 4); x.lineTo(14, 18); x.stroke(); });                         // weapon: chevrons
    at(1, () => { x.moveTo(0, -18); x.lineTo(15, -11); x.quadraticCurveTo(15, 11, 0, 19); x.quadraticCurveTo(-15, 11, -15, -11); x.closePath(); x.stroke(); });       // shield
    at(2, () => { x.moveTo(0, -15); x.lineTo(0, 15); x.moveTo(-15, 0); x.lineTo(15, 0); x.lineWidth = 9; x.stroke(); });                                            // repair
    at(3, () => { x.moveTo(6, -19); x.lineTo(-10, 3); x.lineTo(1, 3); x.lineTo(-5, 19); x.lineTo(12, -4); x.lineTo(1, -4); x.closePath(); x.fill(); });               // rapid fire
    at(4, () => { for (const a of [-13, 0, 13]) { x.moveTo(a * .35, 15); x.lineTo(a, a ? -8 : -16); } x.stroke(); });                                                // triple shot
    at(5, () => { x.moveTo(-17, -6); x.quadraticCurveTo(-9, -20, 0, 0); x.quadraticCurveTo(9, 20, 17, 6); x.moveTo(-17, 8); x.quadraticCurveTo(-9, -6, 0, 12); x.stroke(); }); // vibe
    at(6, () => { x.arc(0, 0, 9, 0, 7); x.fill(); x.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); x.lineTo(Math.cos(a) * 20, Math.sin(a) * 20); } x.stroke(); }); // nova
    return c;
  }
  return { defs, icons };
})();
