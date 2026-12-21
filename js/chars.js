// People: loading, materials, animation, blinking.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';
import {human} from './gi.js';
import {LITE} from './lite.js';

const gltf = new GLTFLoader();
// Models, clips and textures travel as JSON files: {file name: base64 data}
const pack = {};
export const loadPack = async on => {
  const files = LITE ? ['lite-1', 'lite-2'] : ['models-1', 'models-2', 'textures-1', 'textures-2'], got = files.map(() => 0), size = LITE ? 11.06e6 : 31.4e6, sum = a => a.reduce((x, y) => x + y, 0);
  await Promise.all(files.map(async (k, i) => {
    const r = await fetch(`assets/${k}.json`); if (!r.ok) throw new Error(k + ' ' + r.status);
    const rd = r.body.getReader(), parts = []; for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); got[i] += value.length; on?.(Math.min(1, sum(got) / size)); }
    Object.assign(pack, JSON.parse(await new Blob(parts).text()));
  }));
};
const file = n => { const b = atob(pack[n]), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); delete pack[n]; return u.buffer; };
const glb = n => gltf.parseAsync(file(n), '');
export const CROWD = LITE ? ['Female_Adult_05', 'Male_Adult_09', 'Male_Adult_14', 'Female_Adult_02', 'Male_Adult_02', 'Female_Adult_07', 'Male_Adult_16'].slice(0, LITE > 1 ? 5 : 7) : ['Female_Adult_02', 'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_07', 'Female_Adult_08', 'Male_Adult_02', 'Male_Adult_09', 'Male_Adult_10', 'Male_Adult_12', 'Male_Adult_14', 'Male_Adult_16', 'Male_Adult_20'];
const NO_OPACITY = ['Female_Child_01', 'Male_Child_01', 'Male_Adult_12', 'Male_Adult_14', 'Male_Adult_16', 'Male_Adult_20'];

export const loadTex = async (url, srgb = true) => {
  const t = new THREE.Texture(await createImageBitmap(new Blob([file(url)], {type: 'image/webp'}), {imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none'})); t.flipY = false; t.needsUpdate = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

export const clips = {};
export const loadAnims = async () => {
  const g = await glb('anims.glb');
  for (const c of [...g.animations, ...(await glb('foes.glb')).animations]) clips[c.name] = c;
};

// Loads one person. `variant` names an alternative body texture.
const templates = {};
export const loadChar = async name => {
  if (templates[name]) return templates[name];
  // on a phone every playable character is a small file of its own, fetched when chosen
  if (!pack[name + '.glb']) { const r = await fetch(`assets/star-${name}.json`); if (!r.ok) throw new Error(name + ' ' + r.status); Object.assign(pack, await r.json()); }
  const P = name, has = !NO_OPACITY.includes(name);
  const [g, bc, hc, bn, hn, oc] = await Promise.all([
    glb(P + '.glb'), loadTex(P + '_body_color.webp'), loadTex(P + '_head_color.webp'),
    loadTex(P + '_body_normal.webp', false), loadTex(P + '_head_normal.webp', false), has ? loadTex(P + '_opacity_color.webp') : null]);
  g.scene.traverse(o => { o.name = o.name.replace('Bip02', 'Bip01'); });
  const mats = {
    body: new THREE.MeshStandardMaterial({map: bc, normalMap: bn, roughness: .82, envMapIntensity: .8}),
    head: new THREE.MeshStandardMaterial({map: hc, normalMap: hn, roughness: .52, envMapIntensity: .8}),
    opacity: has && new THREE.MeshStandardMaterial({map: oc, alphaTest: .38, side: THREE.DoubleSide, roughness: .5, envMapIntensity: .7})
  };
  return templates[name] = {name, scene: g.scene, mats, female: name.startsWith('Female')};
};

// A person with a third of the bones, for the crowd on a phone: no fingers, no face muscles.
const FINE = /Finger|Toe|Eye|brow|Cheek|[Ll]ip|Mouth|Jaw|Tongue|Masseter|Nose|Caninus/, fine = n => FINE.test(n) && !/R_Finger1$/.test(n), few = {};
export const slim = t => {
  if (t.few) return t.few; const scene = skClone(t.scene), gone = new Set();
  scene.traverse(o => { if (o.isBone && fine(o.name)) gone.add(o); });
  scene.traverse(o => { if (!o.isSkinnedMesh) return; const B = o.skeleton.bones, keep = B.filter(b => !gone.has(b)), to = B.map(b => { while (gone.has(b)) b = b.parent; return Math.max(0, keep.indexOf(b)); });
    const g = new THREE.BufferGeometry(), a = o.geometry.attributes, q = a.skinIndex, s = new Uint8Array(q.count * 4); g.index = o.geometry.index; Object.assign(g.attributes, a); g.groups = o.geometry.groups; g.boundingSphere = o.geometry.boundingSphere; g.boundingBox = o.geometry.boundingBox;
    for (let i = 0; i < q.count; i++) for (let k = 0; k < 4; k++) s[i * 4 + k] = to[q.getComponent(i, k)]; g.setAttribute('skinIndex', new THREE.BufferAttribute(s, 4)); o.geometry = g; o.bind(new THREE.Skeleton(keep, keep.map(b => o.skeleton.boneInverses[B.indexOf(b)])), o.bindMatrix); });
  gone.forEach(b => b.removeFromParent()); return t.few = {...t, scene, few: null, slim: true};
};
const clipOf = (n, t) => t.slim ? few[n] ||= new THREE.AnimationClip(n, clips[n].duration, clips[n].tracks.filter(k => !fine(k.name.replace(/\.\w+$/, '')) && !/\.scale$/.test(k.name))) : clips[n];

export const newLight = () => ({pE: {value: new THREE.Vector3(2.6, 2.5, 2.4)}, pD: {value: new THREE.Vector3(0, .5, 0)}});
// everything somebody wears or carries takes the light of that person
export const dress = (root, L) => root.traverse(o => { if (o.isMesh && !o.isSprite && o.material.isMeshStandardMaterial && !o.material.userData.gi) human(o.material, L); });

export class Person {
  constructor(t, mats = t.mats) {
    this.t = t; this.light = mats.light || newLight(); const own = {}, mat = k => { if (!mats[k]) return null; if (own[k]) return own[k]; const m = mats.light ? mats[k] : mats[k].clone(); m.name = k; return own[k] = human(m, this.light); };
    this.root = new THREE.Group();
    const m = skClone(t.scene);
    m.scale.setScalar(.01);
    this.root.add(m);
    this.bones = {};
    this.meshes = [];
    m.traverse(o => {
      if (o.isBone) this.bones[o.name.replace('Bip01_', '')] = o;
      if (o.isSkinnedMesh) {
        const k = o.userData.k = o.material.name;
        o.material = mat(k) || o.material;
        o.castShadow = k !== 'opacity';
        o.receiveShadow = false;
        o.frustumCulled = false;
        this.meshes.push(o);
      }
    });
    const sk = this.meshes[0]?.skeleton; for (const o of this.meshes) if (o.skeleton !== sk && o.skeleton.bones.length === sk.bones.length && o.skeleton.bones.every((b, i) => b === sk.bones[i]) && o.skeleton.boneInverses.every((b, i) => b.equals(sk.boneInverses[i]))) o.skeleton = sk;
    this.mixer = new THREE.AnimationMixer(m);
    this.acts = {};
    this.cur = null;
    this.blink = Math.random() * 4;
    this.lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(k => this.bones[k]).filter(Boolean).map(b => [b, b.quaternion.clone(), b.position.clone()]);
  }
  play(name, fade = .25, speed = 1, offset) {
    if (this.cur === name) { this.acts[name].timeScale = speed; return this.acts[name]; }
    const a = this.acts[name] || (this.acts[name] = this.mixer.clipAction(clipOf(name, this.t)));
    a.reset();
    a.timeScale = speed;
    a.time = offset ?? Math.random() * clips[name].duration;
    a.play();
    if (this.cur) { a.enabled = true; this.acts[this.cur].crossFadeTo(a, fade, false); }
    this.cur = name;
    return a;
  }
  update(dt) {
    this.mixer.update(dt);
  }
  dispose() { this.mixer.stopAllAction(); this.root.parent?.remove(this.root); }
}
