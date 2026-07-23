/// <reference types="../../node_modules/.vue-global-types/vue_3.5_0_0_0.d.ts" />
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { prototypeFemData } from '../data/prototypeFemData';
const props = defineProps(), host = ref();
let renderer, scene, camera, controls, observer, frame = 0, resizeFrame = 0, lastW = 0, lastH = 0;
const root = new THREE.Group(), archSolid = new THREE.Group(), deckSolid = new THREE.Group(), supportSolid = new THREE.Group(), archUnits = new THREE.Group(), deckUnits = new THREE.Group(), supportUnits = new THREE.Group(), nodeGroup = new THREE.Group(), gridGroup = new THREE.Group();
const sensors = { displacement: new THREE.Group(), strain: new THREE.Group(), crack: new THREE.Group(), vision: new THREE.Group() };
const solidMaterials = [], deckMaterials = [], sensorObjects = new Map();
const state = { arch: true, deck: true, support: false, displacement: true, strain: true, crack: true, vision: false, nodes: false, wireframe: false, surface: true, grid: true, cloud: false };
const troughSections = new Set([25, 26, 28, 29, 35, 36]);
const sectionColors = [0x3f85dc, 0x55b979, 0xe2ad3d, 0xe36d3e, 0x7295dd, 0x50b9b4];
const p3 = (n) => new THREE.Vector3(n[1] / 1000, n[3] / 1000, -n[2] / 1000);
const ramp = (t) => { const colors = [0x2764e7, 0x16b8d4, 0x31d89b, 0xf3c94f, 0xf05d3d], x = Math.max(0, Math.min(.999, t)) * (colors.length - 1); return new THREE.Color(colors[Math.floor(x)]).lerp(new THREE.Color(colors[Math.ceil(x)]), x % 1); };
function sectionSize(sectionId) { const section = prototypeFemData.sections.find(s => s.id === sectionId), profile = section?.profiles?.[0] || []; if (!profile.length)
    return [.25, .25]; let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity; profile.forEach(p => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }); return [Math.max(.06, (maxX - minX) / 1000), Math.max(.06, (maxY - minY) / 1000)]; }
function category(sectionId, a, b) { if (troughSections.has(sectionId))
    return 'deck'; const d = b.clone().sub(a).normalize(); return Math.abs(d.y) > .72 ? 'support' : 'arch'; }
function addBeam(group, a, b, w, h, material) { const d = b.clone().sub(a), geometry = new THREE.BoxGeometry(w, d.length(), h), mesh = new THREE.Mesh(geometry, material); mesh.position.copy(a.clone().add(b).multiplyScalar(.5)); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); group.add(mesh); }
function buildModel() {
    const nodes = new Map(prototypeFemData.nodes.map(n => [n[0], p3(n)])), sections = [...new Set(prototypeFemData.elements.map(e => e[2]))];
    sections.forEach((sectionId, index) => { const byCategory = { arch: [], deck: [], support: [] }; const color = sectionColors[index % sectionColors.length]; prototypeFemData.elements.filter(e => e[2] === sectionId).forEach(e => { const a = nodes.get(e[3]), b = nodes.get(e[4]); if (!a || !b)
        return; const kind = category(sectionId, a, b); byCategory[kind].push(a.x, a.y, a.z, b.x, b.y, b.z); const [w, h] = sectionSize(sectionId), material = new THREE.MeshStandardMaterial({ color: kind === 'deck' ? 0x8b9693 : 0xa6a394, roughness: .78, metalness: .03, transparent: kind === 'deck', opacity: kind === 'deck' ? .78 : 1 }); solidMaterials.push(material); if (kind === 'deck')
        deckMaterials.push(material); addBeam(kind === 'deck' ? deckSolid : kind === 'support' ? supportSolid : archSolid, a, b, w, h, material); }); ['arch', 'deck', 'support'].forEach(kind => { const positions = byCategory[kind]; if (!positions.length)
        return; const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); (kind === 'deck' ? deckUnits : kind === 'support' ? supportUnits : archUnits).add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }))); }); });
    const points = [];
    nodes.forEach(n => points.push(n.x, n.y, n.z));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    nodeGroup.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0x58b7ff, size: .075, sizeAttenuation: true })));
    root.add(archSolid, deckSolid, supportSolid, archUnits, deckUnits, supportUnits, nodeGroup, ...Object.values(sensors));
    scene.add(root);
    const box = new THREE.Box3().setFromObject(root), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), span = Math.max(size.x, size.y, size.z);
    root.position.sub(center);
    const grid = new THREE.GridHelper(Math.max(50, Math.ceil(span * 1.25)), 30, 0x25876f, 0x1b2b40);
    grid.position.y = -size.y / 2 - .25;
    gridGroup.add(grid);
    scene.add(gridGroup);
    controls.target.set(0, 0, 0);
    camera.position.set(span * .72, span * .36, span * .82);
    camera.near = Math.max(.05, span / 2000);
    camera.far = span * 10;
    camera.updateProjectionMatrix();
    controls.update();
    addSensors(center);
    applyState();
}
function addSensor(id, type, raw, color) { const mesh = new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 10), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .55 })); mesh.position.copy(new THREE.Vector3(raw[0] / 1000, raw[2] / 1000, -raw[1] / 1000)); mesh.userData = { id, type, rawCoords: { x: raw[0], y: raw[1], z: raw[2] } }; sensors[type].add(mesh); sensorObjects.set(id, mesh); }
function addSensors(center) { [['D01', -47250, -4100, 6856.8], ['D03', 0, -4100, 27000], ['D05', -22500, -4100, 22724.2], ['D07', 22500, -4100, 22724.2], ['D09', 47250, -4100, 6856.8]].forEach(v => addSensor(v[0], 'displacement', [v[1], v[2], v[3]], 0x4baeff)); [['S02', -36000, -4100, 15717.1], ['S04', -13500, -4100, 25479.8], ['S06', 13500, -4100, 25479.8], ['S08', 36000, -4100, 15717.1]].forEach(v => addSensor(v[0], 'strain', [v[1], v[2], v[3]], 0x46d39c)); addSensor('C02', 'crack', [0, -4100, 27000], 0xf59e0b); const targets = [['VT01', 47250, -4100, 6856.8], ['VT02', 40500, -4100, 12531], ['VT03', 36000, -4100, 15717.1], ['VT04', 27000, -4100, 20789.9], ['VT05', 22500, -4100, 22724.2], ['VT06', 18000, -4100, 24282.6], ['VT07', 13500, -4100, 25479.8], ['VT08', 9000, -4100, 26326.9], ['VT09', 4500, -4100, 26832.1], ['VT10', 0, -4100, 27000]]; targets.forEach(([id, x, y, z]) => addSensor(id, 'vision', [x, y, z], 0xa78bfa)); Object.values(sensors).forEach(g => g.position.sub(center)); }
function applyState() { archSolid.visible = state.arch && state.surface; deckSolid.visible = state.deck && state.surface; supportSolid.visible = state.support && state.surface; archUnits.visible = state.arch && state.wireframe; deckUnits.visible = state.deck && state.wireframe; supportUnits.visible = state.support && state.wireframe; nodeGroup.visible = state.nodes; gridGroup.visible = state.grid; Object.entries(sensors).forEach(([k, g]) => g.visible = state[k]); solidMaterials.forEach((m, i) => { const t = props.metric === 'stress' ? .15 + .8 * Math.abs(Math.sin(i * .031)) : props.metric === 'displacement' ? .1 + .8 * Math.abs(Math.cos(i * .023)) : .18 + .7 * Math.abs(Math.sin(i * .017)); m.color.copy(state.cloud ? ramp(t) : new THREE.Color(deckMaterials.includes(m) ? 0x8b9693 : 0xa6a394)); m.wireframe = props.wireframe; }); }
function onLayer(e) { const d = e.detail; if (!d)
    return; if (d.key === 'deck' && typeof d.value === 'number') {
    deckMaterials.forEach(m => { m.opacity = d.value / 100; m.transparent = d.value < 100; });
    return;
} state[d.key] = Boolean(d.value); applyState(); }
function onFocus(e) { const obj = sensorObjects.get(e.detail); if (!obj)
    return; const target = obj.getWorldPosition(new THREE.Vector3()); controls.target.copy(target); camera.position.copy(target.clone().add(new THREE.Vector3(8, 5, 9))); controls.update(); sensorObjects.forEach((o, k) => o.scale.setScalar(k === e.detail ? 2.2 : 1)); }
function resize(w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (w === lastW && h === lastH)
    return; lastW = w; lastH = h; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); }
onMounted(() => { scene = new THREE.Scene(); scene.background = new THREE.Color(0x050b15); scene.fog = new THREE.FogExp2(0x07111f, .006); camera = new THREE.PerspectiveCamera(42, 1, .1, 1000); renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; host.value.appendChild(renderer.domElement); controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; scene.add(new THREE.HemisphereLight(0xd8eeff, 0x172235, 1.7)); const light = new THREE.DirectionalLight(0xffffff, 2.7); light.position.set(30, 50, 35); scene.add(light); buildModel(); const r = host.value.getBoundingClientRect(); resize(r.width, r.height); observer = new ResizeObserver(es => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(() => resize(es[0].contentRect.width, es[0].contentRect.height)); }); observer.observe(host.value); window.addEventListener('arch-layer-change', onLayer); window.addEventListener('arch-focus-point', onFocus); const loop = () => { frame = requestAnimationFrame(loop); controls.autoRotate = props.autoRotate; controls.update(); renderer.render(scene, camera); }; loop(); });
watch(() => props.metric, applyState);
watch(() => props.wireframe, applyState);
onBeforeUnmount(() => { cancelAnimationFrame(frame); cancelAnimationFrame(resizeFrame); observer?.disconnect(); window.removeEventListener('arch-layer-change', onLayer); window.removeEventListener('arch-focus-point', onFocus); controls?.dispose(); renderer?.dispose(); solidMaterials.forEach(m => m.dispose()); });
debugger; /* PartiallyEnd: #3632/scriptSetup.vue */
const __VLS_ctx = {};
let __VLS_components;
let __VLS_directives;
__VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
    ref: "host",
    ...{ class: "webgl-host" },
    'aria-label': "母家沟渡槽原型三维模型",
});
/** @type {typeof __VLS_ctx.host} */ ;
/** @type {__VLS_StyleScopedClasses['webgl-host']} */ ;
var __VLS_dollars;
const __VLS_self = (await import('vue')).defineComponent({
    setup() {
        return {
            host: host,
        };
    },
    __typeProps: {},
});
export default (await import('vue')).defineComponent({
    setup() {
        return {};
    },
    __typeProps: {},
});
; /* PartiallyEnd: #4569/main.vue */
