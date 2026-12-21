// Renderer, lighting, reflections and post effects.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {SEG, at} from './path.js';
import {VOL, REFL, volAt} from './gi.js';
import {LITE} from './lite.js';

const GRADE = {uniforms: {tDiffuse: {value: null}, t: {value: 0}}, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse; uniform float t; varying vec2 u;
void main(){ vec3 c = texture2D(tDiffuse, u).rgb; float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, 1.07); c = mix(c, c*c*(3.-2.*c), .16); vec2 q = u - .5; c *= 1. - dot(q,q) * .34; c += (fract(sin(dot(gl_FragCoord.xy + t, vec2(12.9898,78.233))) * 43758.5453) - .5) * .011; gl_FragColor = vec4(c, 1.); }`};
const REFLECT = new THREE.Vector3(), LOOK = new THREE.Vector3(), PL = new THREE.Plane(), CP = new THREE.Vector4(), Q4 = new THREE.Vector4(), UP = new THREE.Vector3(0, 1, 0);

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.localClippingEnabled = true;
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), weak = /Intel(?!.*Arc)|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|Basic Render|Radeon\(TM\) Graphics|Vega/i.test(gpu);
    this.gpu = gpu; this.weak = weak; r.shadowMap.enabled = true; r.shadowMap.type = weak ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#b9d3e6');
    this.scene.fog = new THREE.Fog('#c9d0d2', 40, 120);
    this.cam = new THREE.PerspectiveCamera(55, 1, .08, 160);
    this.hemi = new THREE.HemisphereLight('#fffaf0', '#a89f92', .9); this.scene.add(this.hemi);
    const d = this.sun = new THREE.DirectionalLight('#fff3df', 1.5); d.castShadow = true; d.shadow.mapSize.setScalar(LITE > 1 ? 512 : weak ? 1024 : 2048);
    Object.assign(d.shadow.camera, {left: -8, right: 8, top: 8, bottom: -8, near: .5, far: 24}); d.shadow.bias = -.0004; d.shadow.normalBias = .02; d.shadow.radius = 5;
    this.scene.add(d, d.target);
    this.auto = LITE > 1 ? 0 : weak || LITE ? 1 : 2; this.quality = this.auto; this.lock = false; this.slow = 0; this.ft = 16; this.floor = {y: 0, k: 0}; this.fine = 1; this.try = null;
    this.mc = new THREE.PerspectiveCamera(); this.mc.layers.enable(1); this.mrt = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter});
    addEventListener('resize', () => this.size());
  }
  // 0 auto, 1 best picture, 2 smoothest
  choose(k) { this.lock = k > 0; this.quality = k === 1 ? 2 : k === 2 ? 0 : this.auto; this.slow = 0; this.ft = 16; this.fine = 1; this.try = null; this.size(); }
  build() {
    const rt = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: this.weak ? 2 : 4});
    const c = this.comp = new EffectComposer(this.r, rt);
    c.addPass(new RenderPass(this.scene, this.cam));
    this.gtao = new GTAOPass(this.scene, this.cam, 4, 4); this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.updateGtaoMaterial({radius: .35, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12, screenSpaceRadius: false});
    this.gtao.updatePdMaterial({lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.5, rings: 2, samples: 12});
    // fur shells, hair cards, labels and mist must not feed the ambient occlusion
    this.gtao.overrideVisibility = () => { const V = this.gtao._visibilityCache; this.scene.traverse(o => { V.set(o, o.visible); if (o.isSprite || o.isPoints || o.isLine || o.isMesh && (o.material.alphaTest > 0 || o.material.transparent)) o.visible = false; }); };
    c.addPass(this.gtao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .16, .6, 2.6); c.addPass(this.bloom);
    c.addPass(new OutputPass()); this.grade = new ShaderPass(GRADE); c.addPass(this.grade);
    this.size();
  }
  size() {
    const w = innerWidth, h = innerHeight, q = this.quality, fit = (n, m) => Math.min(m, Math.sqrt(n / (w * h))), pr = Math.min(devicePixelRatio, q > 1 ? (this.weak ? 1 : fit(3.2e6, 1.5)) : q ? fit(this.weak ? .95e6 : 2.1e6, 1) : fit(.6e6, .72)) * (this.lock ? 1 : this.fine);
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.gtao.enabled = q > 1 && !this.weak; } this.mrt.setSize(Math.ceil(w * pr * .5), Math.ceil(h * pr * .5));
  }
  // Capture what each hall really looks like and use it for reflections.
  capture(train) {
    const pm = new THREE.PMREMGenerator(this.r), rt = new THREE.WebGLCubeRenderTarget([256, 128, 64][LITE], {type: THREE.HalfFloatType}), cc = new THREE.CubeCamera(.1, 90, rt), p = new THREE.Vector3();
    this.scene.add(cc); const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping;
    for (const [id, seg, t, box] of [['entry', 'entry', 1], ['esc1', 'esc1', 11], ['land1', 'land1', 5, 1], ['hall', 'hall', 8, 1], ['conc', 'conc', 6, 1], ['blue', 'blue', 13], ['stair', 'stair', 5], ['land2', 'land2', 4.5, 1], ['pass', 'pass', 3.5, 1], ['orange', 'orange', 11, 1], ['car', null, 0]]) {
      if (seg) { const o = at(SEG[seg].s0 + t, 0); p.set(o.x, o.y + 1.5, o.z); } else { p.set(.0, 1.5, -8); train.localToWorld(p); }
      cc.position.copy(p); cc.update(this.r, this.scene); const V = VOL[id]; V.env = pm.fromCubemap(rt.texture).texture; V.bpos.value.copy(p); V.box.value = box || 0;
    }
    for (const id in VOL) for (const m of VOL[id].list) { m.envMap = VOL[id].env; m.needsUpdate = true; }
    this.r.toneMapping = tm; this.scene.remove(cc); pm.dispose(); rt.dispose();
  }
  zone(s, car) {
    const k = car ? 'car' : volAt(s); if (k === this.zk) return; this.zk = k; this.scene.environment = VOL[k].env; const outside = k === 'entry';
    this.scene.background.set(outside || k === 'esc1' ? '#b9d3e6' : '#15181a'); this.scene.fog.color.set(outside || k === 'esc1' ? '#c9d0d2' : '#6d7274');
    this.goal = {sun: outside ? 2.6 : car ? .7 : 1.1, exp: {entry: .47, esc1: .68, car: .62}[k] || .7};
    if (this.first === undefined) { this.first = 0; this.sun.intensity = this.goal.sun; this.r.toneMappingExposure = this.goal.exp; }
  }
  follow(x, y, z, dt) {
    const g = this.goal, k = 1 - Math.exp(-dt * 2); if (g) { this.sun.intensity += (g.sun - this.sun.intensity) * k; this.r.toneMappingExposure += (g.exp - this.r.toneMappingExposure) * k; }
    this.sun.position.set(x + 2.2, y + 11, z + 1.8); this.sun.target.position.set(x, y, z);
  }
  // the scene seen from under the floor, for polished stone
  mirror() {
    const {cam, mc, r} = this, Y = this.floor.y; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements;
    mc.position.set(e[12], 2 * Y - e[13], e[14]); LOOK.set(-e[8], e[9], -e[10]).add(mc.position); mc.up.set(e[4], -e[5], e[6]); mc.lookAt(LOOK); mc.near = cam.near; mc.far = cam.far; mc.updateMatrixWorld(); mc.projectionMatrix.copy(cam.projectionMatrix);
    REFL.mat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    PL.setFromNormalAndCoplanarPoint(UP, REFLECT.set(0, Y - .01, 0)).applyMatrix4(mc.matrixWorldInverse); CP.set(PL.normal.x, PL.normal.y, PL.normal.z, PL.constant); const P = mc.projectionMatrix.elements; Q4.set((Math.sign(CP.x) + P[8]) / P[0], (Math.sign(CP.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); CP.multiplyScalar(2 / CP.dot(Q4)); P[2] = CP.x; P[6] = CP.y; P[10] = CP.z + 1; P[14] = CP.w; mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
    REFL.map.value = null; REFL.k.value = 0; const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.mrt); r.clear(); r.render(this.scene, mc); r.setRenderTarget(null); r.shadowMap.autoUpdate = au;
    REFL.map.value = this.mrt.texture; REFL.y.value = Y; REFL.k.value = this.floor.k;
  }
  render(dt) {
    if (this.quality > 1) { if (this.floor.k > .01 && this.cam.position.y > this.floor.y) this.mirror(); else REFL.k.value = 0; this.grade.uniforms.t.value = (this.grade.uniforms.t.value + 7.3) % 100; this.comp.render(dt); }
    else { REFL.k.value = 0; this.r.render(this.scene, this.cam); }
  }
  // Drop effects when the machine cannot keep up.
  watch(ms) {
    if (this.lock || ms > 250) return; this.ft += (ms - this.ft) * .05; this.slow = this.ft > 20.5 ? this.slow + (this.ft > 34 ? 3 : 1) : Math.max(0, this.slow - 2);
    if (this.slow < 60) return; this.slow = 0;
    if (this.quality > 1) { this.auto = --this.quality; this.ft = 16; return this.size(); }
    // fewer pixels only as long as that really makes it faster
    if (this.try && this.ft > this.try.ft * .95) { this.fine = this.try.fine; this.try = {done: 1}; return this.size(); }
    if (this.try?.done || this.fine < .65) return; this.try = {ft: this.ft, fine: this.fine}; this.fine *= .84; this.size();
  }
}
