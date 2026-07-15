import * as THREE from "three";
import { OrbitControls } from "/vendor/three/examples/jsm/controls/OrbitControls.js";
import { FBXLoader } from "/vendor/three/examples/jsm/loaders/FBXLoader.js";
import {
  JOINT_ORDER,
  JOINT_PARENT,
  normBoneName,
  collectBones,
  matchBonesByName,
  estimateMarkers,
  markersToJoints,
  buildRig,
} from "/rig.js";

/* ============================================================
   DOM
============================================================ */

const $ = (id) => document.getElementById(id);

const videoDrop = $("video-drop");
const videoInput = $("video-input");
const modelDrop = $("model-drop");
const modelInput = $("model-input");
const processBtn = $("process-btn");

let videoFile = null;

/* ============================================================
   Fayl tanlash (drag & drop)
============================================================ */

function fmtSize(bytes) {
  if (bytes > 1e6) return (bytes / 1e6).toFixed(1) + " MB";
  return (bytes / 1e3).toFixed(0) + " KB";
}

function setupDropzone(drop, input, onFile) {
  drop.addEventListener("click", (e) => {
    if (e.target.classList.contains("dz-clear")) return;
    input.click();
  });
  input.addEventListener("change", () => {
    if (input.files[0]) onFile(input.files[0]);
  });
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("dragover");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("dragover");
    if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
  });
}

setupDropzone(videoDrop, videoInput, (file) => {
  videoFile = file;
  $("video-name").textContent = file.name;
  $("video-size").textContent = fmtSize(file.size);
  const v = $("video-thumb");
  v.src = URL.createObjectURL(file);
  v.play().catch(() => {});
  $("video-dz-empty").classList.add("hidden");
  $("video-dz-file").classList.remove("hidden");
  updateBtn();
});

$("video-clear").addEventListener("click", (e) => {
  e.stopPropagation();
  videoFile = null;
  videoInput.value = "";
  $("video-dz-empty").classList.remove("hidden");
  $("video-dz-file").classList.add("hidden");
  updateBtn();
});

setupDropzone(modelDrop, modelInput, (file) => {
  if (!file.name.toLowerCase().endsWith(".fbx")) {
    toast("Model FBX formatida bo'lishi kerak");
    return;
  }
  onModelFile(file).catch((err) => {
    console.error(err);
    toast("Modelni o'qib bo'lmadi: " + err.message);
  });
});

$("model-clear").addEventListener("click", (e) => {
  e.stopPropagation();
  modelInput.value = "";
  clearModel();
  $("model-remap").classList.add("hidden");
  $("test-toggle").classList.add("hidden");
  $("rig-status").classList.add("hidden");
  $("model-dz-empty").classList.remove("hidden");
  $("model-dz-file").classList.add("hidden");
  connect();
  if (!srcRoot) $("viewer-empty").classList.remove("hidden");
});

$("test-mode").addEventListener("change", (e) => {
  testMode = e.target.checked;
  connect();
});

function updateBtn() {
  processBtn.disabled = !videoFile || processing;
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

/* ============================================================
   Server bilan ishlash
============================================================ */

let processing = false;
let currentJobId = null;

const STAGE_LABELS = {
  queued: "Navbatda...",
  pose: "Harakatlar aniqlanmoqda (AI)",
  bvh: "Skelet animatsiyasi yaratilmoqda",
  fbx: "FBX ga eksport qilinmoqda",
  done: "Tayyor!",
  error: "Xatolik",
};

// umumiy progress: upload 0-5, pose 5-80, bvh 80-90, fbx 90-99, done 100
function overallPercent(stage, percent) {
  if (stage === "queued") return 5;
  if (stage === "pose") return 5 + percent * 0.75;
  if (stage === "bvh") return 82;
  if (stage === "fbx") return 92;
  if (stage === "done") return 100;
  return 0;
}

function setStageList(stage) {
  const order = ["upload", "pose", "bvh", "fbx"];
  const mapped = stage === "queued" ? "upload" : stage;
  const idx = stage === "done" ? order.length : order.indexOf(mapped);
  document.querySelectorAll("#stages li").forEach((li, i) => {
    li.classList.toggle("done", i < idx);
    li.classList.toggle("active", i === idx);
  });
}

processBtn.addEventListener("click", async () => {
  if (!videoFile || processing) return;
  processing = true;
  updateBtn();

  $("progress-card").classList.remove("hidden");
  $("result-card").classList.add("hidden");
  $("progress-stage").textContent = "Video yuborilmoqda...";
  $("progress-detail").textContent = "";
  $("progress-fill").style.width = "2%";
  setStageList("queued");

  try {
    const fd = new FormData();
    fd.append("video", videoFile);
    const res = await fetch("/api/process", { method: "POST", body: fd });
    if (!res.ok) throw new Error((await res.json()).detail || "Server xatosi");
    const { job_id } = await res.json();
    currentJobId = job_id;
    await pollJob(job_id);
  } catch (err) {
    showError(err.message);
  }
});

async function pollJob(jobId) {
  while (true) {
    await new Promise((r) => setTimeout(r, 900));
    let job;
    try {
      const res = await fetch(`/api/jobs/${jobId}`);
      job = await res.json();
    } catch {
      continue;
    }

    if (job.stage === "error") {
      showError(job.error || "Noma'lum xatolik");
      return;
    }

    $("progress-stage").textContent = STAGE_LABELS[job.stage] || job.stage;
    $("progress-detail").textContent =
      job.stage === "pose" ? `${job.percent}%` : "";
    $("progress-fill").style.width =
      overallPercent(job.stage, job.percent) + "%";
    setStageList(job.stage);

    if (job.stage === "done") {
      onJobDone(jobId, job.result);
      return;
    }
  }
}

function showError(msg) {
  processing = false;
  updateBtn();
  $("progress-card").classList.add("hidden");
  toast("Xatolik: " + msg);
}

async function onJobDone(jobId, result) {
  processing = false;
  currentJobId = jobId;
  updateBtn();

  $("progress-card").classList.add("hidden");
  $("result-card").classList.remove("hidden");
  $("result-info").textContent =
    `${result.frames} freym · ${result.fps.toFixed(0)} FPS`;
  $("dl-fbx").href = `/api/jobs/${jobId}/animation.fbx`;
  $("dl-bvh").href = `/api/jobs/${jobId}/animation.bvh`;

  try {
    await loadAnimation(jobId);
  } catch (err) {
    console.error(err);
    toast("Preview xatosi: " + err.message);
  }
}

/* ============================================================
   3D sahna
============================================================ */

const canvas = $("canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d16);
scene.fog = new THREE.Fog(0x0a0d16, 8, 22);

const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 100);
camera.position.set(2.6, 1.7, 3.4);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.9, 0);
controls.enableDamping = true;
controls.maxDistance = 12;
controls.minDistance = 0.8;

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x1a1e2e, 1.1));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(3, 6, 4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 5;
keyLight.shadow.camera.bottom = -1;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38c8ff, 0.9);
rimLight.position.set(-4, 3, -3);
scene.add(rimLight);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(9, 64),
  new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(18, 36, 0x2b3350, 0x1c2236);
grid.position.y = 0.001;
scene.add(grid);

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w || canvas.height !== h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}
window.addEventListener("resize", resize);

function computeBBox(object) {
  const box = new THREE.Box3().setFromObject(object);
  object.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  object.traverse((o) => {
    if (o.isBone) box.expandByPoint(o.getWorldPosition(v));
  });
  return box;
}

function normalizeHeight(object, targetHeight = 1.7) {
  const box = computeBBox(object);
  if (!box.isEmpty()) {
    const h = box.max.y - box.min.y;
    if (h > 1e-6) object.scale.multiplyScalar(targetHeight / h);
  }
  object.updateMatrixWorld(true);
  const box2 = computeBBox(object);
  if (!box2.isEmpty()) {
    const cx = (box2.min.x + box2.max.x) / 2;
    const cz = (box2.min.z + box2.max.z) / 2;
    object.position.x -= cx;
    object.position.z -= cz;
    object.position.y -= box2.min.y;
    object.updateMatrixWorld(true);
  }
}

function frameView(object) {
  const box = computeBBox(object);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.5 || 1;
  const dist = radius / Math.tan((camera.fov * Math.PI) / 360) * 1.4;

  controls.target.copy(center);
  camera.position.set(
    center.x + dist * 0.55,
    center.y + dist * 0.35,
    center.z + dist * 0.85
  );
  controls.maxDistance = dist * 6;
  controls.minDistance = radius * 0.3;
  controls.update();
}

async function loadFBXFromURL(url) {
  const loader = new FBXLoader();
  return await loader.loadAsync(url);
}

async function loadFBXFromFile(file) {
  const buf = await file.arrayBuffer();
  const loader = new FBXLoader();
  return loader.parse(buf, "");
}

/* Skeletni shar (bo'g'in) va silindr (suyak) ko'rinishida chizish */
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function createSkeletonViz(root, onTop = false) {
  const group = new THREE.Group();
  const jointGeo = new THREE.SphereGeometry(onTop ? 0.024 : 0.03, 16, 12);
  const boneGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 10);
  // onTop (test rejimi): skelet har doim model ustida ko'rinsin — depthTest o'chirilgan
  const jointMat = new THREE.MeshStandardMaterial({
    color: onTop ? 0x00e0ff : 0x38c8ff, emissive: onTop ? 0x0a4d63 : 0x0a3346,
    roughness: 0.35, depthTest: !onTop, transparent: onTop, opacity: onTop ? 0.95 : 1,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: onTop ? 0xffb347 : 0x9d90ff, emissive: onTop ? 0x4d3313 : 0x241d55,
    roughness: 0.45, depthTest: !onTop, transparent: onTop, opacity: onTop ? 0.95 : 1,
  });

  const joints = [];
  const links = [];
  root.traverse((o) => {
    if (!o.isBone) return;
    const s = new THREE.Mesh(jointGeo, jointMat);
    s.castShadow = !onTop;
    if (onTop) s.renderOrder = 999;
    group.add(s);
    joints.push({ bone: o, mesh: s });
    if (o.parent && o.parent.isBone) {
      const c = new THREE.Mesh(boneGeo, boneMat);
      c.castShadow = !onTop;
      if (onTop) c.renderOrder = 999;
      group.add(c);
      links.push({ a: o.parent, b: o, mesh: c });
    }
  });
  return { group, joints, links };
}

function updateSkeletonViz(viz) {
  for (const j of viz.joints) {
    j.bone.getWorldPosition(_va);
    j.mesh.position.copy(_va);
  }
  for (const l of viz.links) {
    l.a.getWorldPosition(_va);
    l.b.getWorldPosition(_vb);
    l.mesh.position.copy(_va).add(_vb).multiplyScalar(0.5);
    _vb.sub(_va);
    const len = _vb.length();
    l.mesh.scale.set(1, Math.max(len, 1e-4), 1);
    l.mesh.quaternion.setFromUnitVectors(_up, _vb.normalize());
  }
}

/*
 * Test rejimi uchun: MODELGA moslangan (siz sozlagan) skeletni ko'rsatadi.
 * Manba animatsiya skeletini emas — shuning uchun o'lchamlar aynan siz
 * sozlaganingizdek bo'ladi va animatsiya shu skeletga moslanib turadi.
 */
function targetBoneOf(joint) {
  return model?.useMarkers ? model.rig?.bones?.[joint] : model?.boneMap?.[joint];
}

function createTargetSkeletonViz() {
  const group = new THREE.Group();
  const jointGeo = new THREE.SphereGeometry(0.024, 16, 12);
  const boneGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 10);
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x00e0ff, emissive: 0x0a4d63, roughness: 0.35,
    depthTest: false, transparent: true, opacity: 0.95,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xffb347, emissive: 0x4d3313, roughness: 0.45,
    depthTest: false, transparent: true, opacity: 0.95,
  });

  const useMarkers = model?.useMarkers;
  const joints = [];
  const links = [];
  for (const name of JOINT_ORDER) {
    if (useMarkers && !jointEnabled(name)) continue;
    const b = targetBoneOf(name);
    if (!b) continue;
    const s = new THREE.Mesh(jointGeo, jointMat);
    s.renderOrder = 999;
    group.add(s);
    joints.push({ bone: b, mesh: s });
  }
  for (const [name, parent] of Object.entries(JOINT_PARENT)) {
    if (!parent) continue;
    if (useMarkers && (!jointEnabled(name) || !jointEnabled(parent))) continue;
    const a = targetBoneOf(parent);
    const b = targetBoneOf(name);
    if (!a || !b) continue;
    const c = new THREE.Mesh(boneGeo, boneMat);
    c.renderOrder = 999;
    group.add(c);
    links.push({ a, b, mesh: c });
  }
  return { group, joints, links };
}

/* ============================================================
   Model boshqaruvi va rig kaskadi
============================================================ */

/*
 * model = {
 *   file, root, boneMap, joints, rig,
 *   useMarkers,          // true: avto-rig (foydalanuvchi skeleti) rejimi
 *   restWorldQuat,       // Map(Bone -> rest world quaternion)
 *   hipsRestPos,         // rest holatdagi Hips world pozitsiyasi
 *   restLocal,           // tahrir paytida pozani tiklash uchun
 * }
 * joints = { jointName: THREE.Vector3 (world) } — 19 ta bo'g'in, foydalanuvchi sudrab moslaydi.
 */
let model = null;

function snapshotRestPose(bones, hipsBone) {
  const restWorldQuat = new Map();
  const q = new THREE.Quaternion();
  for (const b of bones) {
    restWorldQuat.set(b, b.getWorldQuaternion(q.clone()).clone());
  }
  const hipsRestPos = hipsBone
    ? hipsBone.getWorldPosition(new THREE.Vector3())
    : null;
  return { restWorldQuat, hipsRestPos };
}

function snapshotLocal(root) {
  const list = [];
  root.traverse((o) => {
    if (o.isBone) {
      list.push({
        node: o,
        pos: o.position.clone(),
        quat: o.quaternion.clone(),
        scale: o.scale.clone(),
      });
    }
  });
  return list;
}

function restoreLocal(list) {
  for (const s of list) {
    s.node.position.copy(s.pos);
    s.node.quaternion.copy(s.quat);
    s.node.scale.copy(s.scale);
  }
}

function modelHasMesh(root) {
  let found = false;
  root.traverse((o) => {
    if (o.isMesh && o.geometry?.attributes?.position) found = true;
  });
  return found;
}

function setRigStatus(kind, text) {
  const el = $("rig-status");
  el.className = "rig-status " + kind;
  el.textContent = text;
  el.classList.remove("hidden");
}

function removeRig() {
  if (model?.rig) {
    scene.remove(model.rig.rigRoot);
    scene.remove(model.rig.skinnedGroup);
    model.rig = null;
  }
}

function clearModel() {
  if (!model) return;
  if (edit.active) cancelEdit();
  removeRig();
  scene.remove(model.root);
  hideEditor();
  model = null;
}

/* Modeldan 19 ta bo'g'in pozitsiyasini taxmin qiladi (world). */
function estimateJoints(root) {
  const est = estimateMarkers(root);
  return markersToJoints(est.markers, est.box);
}

async function onModelFile(file) {
  const root = await loadFBXFromFile(file);

  clearModel();

  normalizeHeight(root);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });
  scene.add(root);
  root.updateMatrixWorld(true);

  model = {
    file, root,
    boneMap: null, joints: null, rig: null,
    useMarkers: false,
    restWorldQuat: null, hipsRestPos: null,
    restLocal: snapshotLocal(root),
  };

  $("model-name").textContent = file.name;
  $("model-size").textContent = fmtSize(file.size);
  $("model-dz-empty").classList.add("hidden");
  $("model-dz-file").classList.remove("hidden");
  $("model-remap").classList.remove("hidden");
  $("test-toggle").classList.remove("hidden");
  $("viewer-empty").classList.add("hidden");

  analyzeAndRig();
  connect();
  frameView(model.rig?.skinnedGroup?.children.length ? model.rig.skinnedGroup : root);
}

/*
 * Kaskadli moslash — hech qachon rad etmaydi:
 *   1) foydalanuvchi oldin belgilagan nuqtalar (localStorage)
 *   2) suyak nomlari bo'yicha moslash (Mixamo, UE, Rigify ...)
 *   3) geometriyadan avtomatik skelet qo'yish (avto-rig)
 */
function analyzeAndRig() {
  model.boneMap = matchBonesByName(model.root);
  const hasMesh = modelHasMesh(model.root);

  const saved = hasMesh ? loadSavedJoints() : null;
  if (saved) {
    model.joints = saved;
    model.useMarkers = true;
    buildAutoRig();
    if (model.rig) {
      setRigStatus("ok", "Siz moslagan skelet qo'llandi ✓ (o'zgartirish uchun \u201cSkeletni moslashtirish\u201d)");
      return;
    }
  }

  if (model.boneMap) {
    model.useMarkers = false;
    const bones = collectBones(model.root);
    const rest = snapshotRestPose(bones, model.boneMap.Hips);
    model.restWorldQuat = rest.restWorldQuat;
    model.hipsRestPos = rest.hipsRestPos;
    const n = Object.keys(model.boneMap).length;
    setRigStatus("ok", `Skelet topildi — ${n} ta suyak nomi bo'yicha moslandi ✓`);
    return;
  }

  if (!hasMesh) {
    setRigStatus("warn", "Modelda mesh ham, mos skelet ham topilmadi — animatsiya skelet ko'rinishida ko'rsatiladi.");
    return;
  }

  model.joints = estimateJoints(model.root);
  model.useMarkers = true;
  buildAutoRig();
  setRigStatus(
    "info",
    "Skelet avtomatik qo'yildi. Aniqroq natija uchun \u201cSkeletni moslashtirish\u201d ni bosib, bo'g'inlarni sudrab modelga moslang."
  );
}

function buildAutoRig() {
  removeRig();
  if (!model.enabled) model.enabled = defaultEnabled();
  model.rig = buildRig(scene, model.root, model.joints, model.enabled);

  if (model.rig.skinnedGroup.children.length) {
    model.root.visible = false;
  } else {
    // meshsiz model — rigdan foyda yo'q
    removeRig();
    model.useMarkers = false;
    return;
  }

  const rest = snapshotRestPose(
    JOINT_ORDER.map((n) => model.rig.bones[n]),
    model.rig.bones.Hips
  );
  model.restWorldQuat = rest.restWorldQuat;
  model.hipsRestPos = rest.hipsRestPos;
  connect();
}

/* rig ishlatishga tayyormi? */
function rigReady() {
  if (!model) return false;
  if (model.useMarkers) return !!model.rig;
  return !!model.boneMap;
}

/* ============================================================
   Skeletni moslashtirish — bo'g'inlarni sudrab modelga moslash
============================================================ */

const JOINT_LABELS = {
  Hips: "Chanoq (Hips)", Spine: "Bel (Spine)", Chest: "Ko'krak (Chest)",
  Neck: "Bo'yin (Neck)", Head: "Bosh (Head)",
  LeftShoulder: "Chap yelka", LeftElbow: "Chap tirsak", LeftWrist: "Chap bilak (kaft)",
  RightShoulder: "O'ng yelka", RightElbow: "O'ng tirsak", RightWrist: "O'ng bilak (kaft)",
  LeftUpLeg: "Chap son", LeftKnee: "Chap tizza", LeftAnkle: "Chap to'piq", LeftToe: "Chap panja",
  RightUpLeg: "O'ng son", RightKnee: "O'ng tizza", RightAnkle: "O'ng to'piq", RightToe: "O'ng panja",
};

// Standart holatda o'chiq turadigan suyaklar (qo'lda yoqish mumkin)
const DEFAULT_DISABLED = [
  "Neck", "Head", "LeftWrist", "RightWrist", "LeftAnkle", "RightAnkle",
];
// Tana o'qi: chanoq/bel/ko'krak — oldinga/orqaga egilmasin, bel "liqillamasin"
const TORSO_JOINTS = new Set(["Hips", "Spine", "Chest"]);
function defaultEnabled() {
  const e = {};
  for (const n of JOINT_ORDER) e[n] = !DEFAULT_DISABLED.includes(n);
  return e;
}
function jointEnabled(name) {
  return !model?.enabled || model.enabled[name] !== false;
}

// JOINT_PARENT teskarisi — bola bo'g'inlar
const JOINT_CHILDREN = {};
for (const [j, p] of Object.entries(JOINT_PARENT)) {
  if (p) (JOINT_CHILDREN[p] = JOINT_CHILDREN[p] || []).push(j);
}
function jointDescendants(name) {
  const out = [];
  const stack = [...(JOINT_CHILDREN[name] || [])];
  while (stack.length) {
    const c = stack.pop();
    out.push(c);
    if (JOINT_CHILDREN[c]) stack.push(...JOINT_CHILDREN[c]);
  }
  return out;
}
function mirrorJoint(name) {
  if (name.startsWith("Left")) return "Right" + name.slice(4);
  if (name.startsWith("Right")) return "Left" + name.slice(5);
  return null;
}

// Tahrir holati
const edit = { active: false, selected: null, dragging: false, backup: null, symmetry: true };

// Editor vizuali (handle sharlar + suyak silindrlari) — doim model ustida ko'rinadi
const editGroup = new THREE.Group();
editGroup.visible = false;
scene.add(editGroup);

const jointHandleGeo = new THREE.SphereGeometry(0.03, 20, 14);
const editBoneGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 8);
const handleColor = (name) =>
  name.startsWith("Left") ? 0x38c8ff : name.startsWith("Right") ? 0xff6b81 : 0xffd166;

const jointHandles = {}; // name -> Mesh
const editBones = [];    // { a, b, mesh }

function buildEditorMeshes() {
  for (const m of Object.values(jointHandles)) editGroup.remove(m);
  for (const b of editBones) editGroup.remove(b.mesh);
  editBones.length = 0;
  for (const k of Object.keys(jointHandles)) delete jointHandles[k];

  for (const name of JOINT_ORDER) {
    const mesh = new THREE.Mesh(jointHandleGeo, new THREE.MeshBasicMaterial({
      color: handleColor(name), depthTest: false, transparent: true, opacity: 0.9,
    }));
    mesh.renderOrder = 1000;
    mesh.userData.joint = name;
    editGroup.add(mesh);
    jointHandles[name] = mesh;
  }
  for (const [name, parent] of Object.entries(JOINT_PARENT)) {
    if (!parent) continue;
    const mesh = new THREE.Mesh(editBoneGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, depthTest: false, transparent: true, opacity: 0.4,
    }));
    mesh.renderOrder = 999;
    editGroup.add(mesh);
    editBones.push({ a: parent, b: name, mesh });
  }
}

function syncEditorMeshes() {
  if (!model?.joints) return;
  for (const name of JOINT_ORDER) {
    const h = jointHandles[name];
    if (!h) continue;
    h.position.copy(model.joints[name]);
    const sel = edit.selected === name;
    const on = jointEnabled(name);
    h.material.color.setHex(on ? handleColor(name) : 0x555b66);
    h.scale.setScalar(sel ? 1.7 : on ? 1 : 0.6);
    h.material.opacity = sel ? 1 : on ? 0.85 : 0.35;
  }
  for (const b of editBones) {
    const pa = model.joints[b.a], pb = model.joints[b.b];
    b.mesh.position.copy(pa).add(pb).multiplyScalar(0.5);
    _vb.copy(pb).sub(pa);
    const len = _vb.length();
    b.mesh.scale.set(1, Math.max(len, 1e-4), 1);
    b.mesh.quaternion.setFromUnitVectors(_up, _vb.normalize());
    b.mesh.material.opacity = jointEnabled(b.b) ? 0.4 : 0.1;
  }
}

function hideEditor() { editGroup.visible = false; }

function cloneJoints(j) {
  const out = {};
  for (const k in j) out[k] = j[k].clone();
  return out;
}

function jointStorageKey() { return "joints1:" + model.file.name; }

function loadSavedJoints() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(jointStorageKey())); } catch {}
  if (!data) return null;
  const joints = {};
  for (const name of JOINT_ORDER) {
    if (!data[name]) return null;
    joints[name] = model.root.localToWorld(new THREE.Vector3().fromArray(data[name]));
  }
  const en = defaultEnabled();
  if (data._enabled) {
    for (const n of JOINT_ORDER) if (n in data._enabled) en[n] = !!data._enabled[n];
  }
  model.enabled = en;
  return joints;
}

function saveJoints() {
  const data = { _enabled: {} };
  for (const name of JOINT_ORDER) {
    data[name] = model.root.worldToLocal(model.joints[name].clone()).toArray();
    data._enabled[name] = jointEnabled(name);
  }
  try { localStorage.setItem(jointStorageKey(), JSON.stringify(data)); } catch {}
}

function updateEditPanel() {
  const sel = edit.selected;
  $("mark-selected").textContent = sel ? (JOINT_LABELS[sel] || sel) : "—";
  const wrap = $("mark-enable-wrap");
  if (sel && sel !== "Hips") {
    wrap.classList.remove("hidden");
    $("mark-enable-name").textContent = JOINT_LABELS[sel] || sel;
    $("mark-enable").checked = jointEnabled(sel);
  } else {
    wrap.classList.add("hidden");
  }
}

function startEdit() {
  if (!model) return;
  if (!modelHasMesh(model.root)) {
    toast("Bu modelda mesh yo'q — skeletni moslab bo'lmaydi");
    return;
  }
  if (!model.joints) model.joints = estimateJoints(model.root);
  if (!model.enabled) model.enabled = defaultEnabled();
  edit.active = true;
  edit.selected = null;
  edit.dragging = false;
  edit.backup = cloneJoints(model.joints);

  // modelni asl (T-poza) holatida ko'rsatamiz
  playing = false;
  syncPlayIcon();
  restoreLocal(model.restLocal);
  model.root.visible = true;
  model.root.updateMatrixWorld(true);
  if (model.rig) model.rig.skinnedGroup.visible = false;
  if (skelViz) skelViz.group.visible = false; // tahrir paytida animatsiya skeletini yashiramiz

  buildEditorMeshes();
  editGroup.visible = true;
  syncEditorMeshes();
  $("mark-panel").classList.remove("hidden");
  $("mark-status").textContent = "";
  updateEditPanel();
  frameView(model.root);
}

function stopEdit() {
  edit.active = false;
  edit.dragging = false;
  controls.enabled = true;
  $("mark-panel").classList.add("hidden");
  hideEditor();
  if (skelViz) skelViz.group.visible = true;
  if (model?.rig) {
    model.rig.skinnedGroup.visible = true;
    model.root.visible = false;
  }
  playing = true;
  syncPlayIcon();
}

function cancelEdit() {
  if (edit.backup) model.joints = edit.backup;
  stopEdit();
}

function applyEdit() {
  model.useMarkers = true;
  saveJoints();
  stopEdit();
  buildAutoRig();
  if (model.rig) setRigStatus("ok", "Skelet moslandi — mesh yangi skeletga bog'landi ✓");
  connect();
}

$("model-remap").addEventListener("click", startEdit);
$("mark-cancel").addEventListener("click", cancelEdit);
$("mark-done").addEventListener("click", applyEdit);
$("mark-auto").addEventListener("click", () => {
  model.joints = estimateJoints(model.root);
  edit.selected = null;
  syncEditorMeshes();
  updateEditPanel();
  $("mark-status").textContent = "Bo'g'inlar avtomatik joylashtirildi.";
});
$("mark-symmetry").addEventListener("change", (e) => {
  edit.symmetry = e.target.checked;
});
$("mark-enable").addEventListener("change", (e) => {
  if (!edit.selected) return;
  if (!model.enabled) model.enabled = defaultEnabled();
  model.enabled[edit.selected] = e.target.checked;
  if (edit.symmetry) {
    const mj = mirrorJoint(edit.selected);
    if (mj) model.enabled[mj] = e.target.checked;
  }
  syncEditorMeshes();
  $("mark-status").textContent = e.target.checked
    ? "Suyak yoqildi — endi hisobga olinadi."
    : "Suyak o'chirildi — ota qism bilan qattiq birga turadi.";
});

/* ---- Bo'g'inlarni sudrab tahrirlash ---- */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragOffset = new THREE.Vector3();
const _hitPt = new THREE.Vector3();

function pointerToRay(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

// Bo'g'inni (va uning butun tarmog'ini) delta ga suradi; simmetriya yoqilgan bo'lsa
// qarama-qarshi tomonni ham oynaviy suradi.
function applyJointDelta(name, delta) {
  for (const n of [name, ...jointDescendants(name)]) model.joints[n].add(delta);
  if (edit.symmetry) {
    const mj = mirrorJoint(name);
    if (mj && model.joints[mj]) {
      const md = new THREE.Vector3(-delta.x, delta.y, delta.z);
      for (const n of [mj, ...jointDescendants(mj)]) model.joints[n].add(md);
    }
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (!edit.active) return;
  pointerToRay(e);
  const handles = JOINT_ORDER.map((n) => jointHandles[n]).filter(Boolean);
  const hit = raycaster.intersectObjects(handles, false)[0];
  if (!hit) return; // bo'sh joy — kamera aylanadi (OrbitControls)

  edit.selected = hit.object.userData.joint;
  edit.dragging = true;
  controls.enabled = false; // sudrash paytida kamera qimirlamasin

  const jp = model.joints[edit.selected];
  const nrm = camera.getWorldDirection(new THREE.Vector3());
  dragPlane.setFromNormalAndCoplanarPoint(nrm, jp);
  if (raycaster.ray.intersectPlane(dragPlane, _hitPt)) {
    dragOffset.copy(jp).sub(_hitPt);
  } else {
    dragOffset.set(0, 0, 0);
  }
  syncEditorMeshes();
  updateEditPanel();
});

window.addEventListener("pointermove", (e) => {
  if (!edit.active || !edit.dragging || !edit.selected) return;
  pointerToRay(e);
  if (!raycaster.ray.intersectPlane(dragPlane, _hitPt)) return;
  _hitPt.add(dragOffset);
  const delta = _hitPt.clone().sub(model.joints[edit.selected]);
  applyJointDelta(edit.selected, delta);
  syncEditorMeshes();
});

window.addEventListener("pointerup", () => {
  if (edit.dragging) {
    edit.dragging = false;
    controls.enabled = true;
  }
});

/* ============================================================
   Animatsiya (video natijasi) va retarget
============================================================ */

let srcRoot = null;       // animatsiya skeleti (server FBX)
let srcRestWorldQuat = null;
let srcHipsRestPos = null;
let mixer = null;
let action = null;
let clipDuration = 0;
let skelViz = null;
let retarget = null;
let playing = true;
let testMode = false;     // test rejimi: skelet + modelni birga ko'rsatish

const clock = new THREE.Clock();

/*
 * Server FBX ning "rest" pozasi muammosi:
 * Blender BVH ni FBX ga eksport qilganda bind (rest) poza sifatida animatsiyaning
 * BIRINCHI freymini yozadi — ya'ni qo'llar pastda (A-poza), T-poza EMAS.
 * Retarget esa manba va nishon rest pozalari BIR XIL (ikkalasi ham T-poza) bo'lishini
 * talab qiladi. Model T-pozada bo'lgani uchun qo'llar yuqorida "yopishib" qoladi.
 *
 * Yechim: manba skeletining rest pozasini sun'iy ravishda T-pozaga keltiramiz —
 * har bir suyakni o'zining rest yo'nalishidan kanonik T-poza yo'nalishiga eng qisqa
 * burchak bilan buramiz. Bu qo'shimcha "twist" kiritmaydi, shuning uchun animatsiya
 * bilan mos keladi. Natijada manba rest = nishon rest = T-poza, retarget to'g'ri ishlaydi.
 */
function buildSourceTPoseRest(srcRoot) {
  srcRoot.updateMatrixWorld(true);
  const bones = {};
  for (const b of collectBones(srcRoot)) bones[normBoneName(b.name)] = b;

  const wpos = (n) => {
    const b = bones[n];
    if (!b) return null;
    return b.getWorldPosition(new THREE.Vector3());
  };

  // Personaj rest holatidagi world o'qlari (yuqori / o'ng / oldinga)
  const hips = wpos("hips");
  const chest = wpos("chest") || wpos("spine");
  const lHip = wpos("leftupleg"), rHip = wpos("rightupleg");
  const lSh = wpos("leftshoulder"), rSh = wpos("rightshoulder");
  let up = chest && hips ? chest.clone().sub(hips).normalize() : new THREE.Vector3(0, 1, 0);
  let right = (lHip && rHip) ? lHip.clone().sub(rHip).normalize()
    : (lSh && rSh) ? lSh.clone().sub(rSh).normalize() : new THREE.Vector3(1, 0, 0);
  const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
  up = new THREE.Vector3().crossVectors(fwd, right).normalize();
  right = new THREE.Vector3().crossVectors(up, fwd).normalize();

  const nRight = right.clone().negate();
  const nUp = up.clone().negate();
  const dirWorld = {
    spine: up, chest: up, neck: up,
    leftshoulder: right, leftelbow: right,
    rightshoulder: nRight, rightelbow: nRight,
    leftupleg: nUp, leftknee: nUp, rightupleg: nUp, rightknee: nUp,
    leftankle: fwd, rightankle: fwd,
  };
  const CHILD = {
    spine: "chest", chest: "neck", neck: "head",
    leftshoulder: "leftelbow", leftelbow: "leftwrist",
    rightshoulder: "rightelbow", rightelbow: "rightwrist",
    leftupleg: "leftknee", leftknee: "leftankle", leftankle: "lefttoe",
    rightupleg: "rightknee", rightknee: "rightankle", rightankle: "righttoe",
  };
  const LEAF = { leftwrist: 1, rightwrist: 1, head: 1, lefttoe: 1, righttoe: 1 };

  const correction = new Map(); // bone -> world burilish (rest yo'nalish -> T-poza yo'nalishi)
  const rest = new Map();
  for (const b of collectBones(srcRoot)) {
    const nn = normBoneName(b.name);
    const curQ = b.getWorldQuaternion(new THREE.Quaternion());
    const C = new THREE.Quaternion();
    const childN = CHILD[nn];
    if (childN && bones[childN] && dirWorld[nn]) {
      const cp = wpos(childN), bp = wpos(nn);
      const curDir = cp.clone().sub(bp);
      if (curDir.lengthSq() > 1e-8) C.setFromUnitVectors(curDir.normalize(), dirWorld[nn]);
    }
    correction.set(b, C);
    rest.set(b, C.clone().multiply(curQ)); // T-poza rest = C * (rest world quat)
  }
  // Uchki suyaklar (kaft, bosh, oyoq barmog'i) — ota suyakning burilishini meros oladi
  for (const b of collectBones(srcRoot)) {
    const nn = normBoneName(b.name);
    if (LEAF[nn] && b.parent) {
      const pc = correction.get(b.parent);
      if (pc) rest.set(b, pc.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())));
    }
  }
  return rest;
}

async function loadAnimation(jobId) {
  if (srcRoot) {
    scene.remove(srcRoot);
    srcRoot = null;
  }
  mixer = null;
  action = null;

  srcRoot = await loadFBXFromURL(`/api/jobs/${jobId}/animation.fbx`);
  const clip = srcRoot.animations[0];
  if (!clip) throw new Error("FBX ichida animatsiya topilmadi");

  scene.add(srcRoot);

  // Rest (T-poza) rotatsiyalarini animatsiya boshlanmasidan OLDIN yozib olamiz.
  // World-kvaternionlar keyingi masshtab/siljishga bog'liq emas.
  // DIQQAT: FBX ning o'z rest pozasi T-poza EMAS (Blender birinchi freymni bind
  // qilib yozadi — qo'llar pastda). Shuning uchun sun'iy T-poza rest quramiz,
  // aks holda model qo'llari retargetdan keyin yuqorida qolib ketadi.
  srcRoot.updateMatrixWorld(true);
  srcRestWorldQuat = buildSourceTPoseRest(srcRoot);

  mixer = new THREE.AnimationMixer(srcRoot);
  action = mixer.clipAction(clip);
  clipDuration = clip.duration;
  action.play();
  mixer.update(0);

  // Balandlik va yerga tekislash birinchi freym pozasi bo'yicha —
  // rest pozada Hips lokal 0 da bo'lib, oyoqlar yer ostiga tushadi.
  normalizeHeight(srcRoot);
  srcRoot.updateMatrixWorld(true);
  const srcHips = collectBones(srcRoot).find((b) => normBoneName(b.name) === "hips");
  srcHipsRestPos = srcHips
    ? srcHips.getWorldPosition(new THREE.Vector3())
    : new THREE.Vector3();

  $("viewer-empty").classList.add("hidden");
  playing = true;
  syncPlayIcon();
  $("playbar").classList.remove("hidden");

  connect();
  frameView(rigReady() && model.useMarkers && model.rig.skinnedGroup.children.length
    ? model.rig.skinnedGroup
    : (rigReady() ? model.root : srcRoot));
}

/*
 * Sahnani hozirgi holatga moslaydi:
 *   animatsiya + rigli model  -> retarget (model harakat qiladi)
 *   animatsiya + model yo'q   -> skelet vizualizatsiyasi
 *   faqat model               -> model shunchaki turadi
 */
function connect() {
  if (skelViz) {
    scene.remove(skelViz.group);
    skelViz = null;
  }
  retarget = null;

  if (!srcRoot) return;

  if (rigReady()) {
    setupRetarget();
  }

  if (retarget) {
    srcRoot.visible = false;
    // Test rejimi: model ustiga SIZ SOZLAGAN (modelga moslangan) skeletni
    // qo'yib ko'rsatamiz — o'lchamlari aynan sozlaganingizdek bo'ladi.
    if (testMode) {
      skelViz = createTargetSkeletonViz();
      scene.add(skelViz.group);
      updateSkeletonViz(skelViz);
    }
  } else {
    srcRoot.visible = true;
    skelViz = createSkeletonViz(srcRoot);
    scene.add(skelViz.group);
    srcRoot.updateMatrixWorld(true);
    updateSkeletonViz(skelViz);
  }
}

function setupRetarget() {
  const srcBones = {};
  for (const b of collectBones(srcRoot)) {
    srcBones[normBoneName(b.name)] = b;
  }

  const targetOf = (joint) =>
    model.useMarkers ? model.rig.bones[joint] : model.boneMap[joint];

  const pairs = [];
  for (const joint of JOINT_ORDER) {
    // o'chirilgan suyaklar animatsiyaga qo'shilmaydi — ota qism bilan qattiq turadi
    if (model.useMarkers && !jointEnabled(joint)) continue;
    const s = srcBones[joint.toLowerCase()];
    const t = targetOf(joint);
    if (!s || !t) continue;
    const srcRest = srcRestWorldQuat.get(s);
    const tgtRest = model.restWorldQuat.get(t);
    if (!srcRest || !tgtRest) continue;
    pairs.push({
      s, t,
      srcRestInv: srcRest.clone().invert(),
      tgtRest: tgtRest.clone(),
    });
  }

  const srcHips = srcBones["hips"];
  const tgtHips = targetOf("Hips");
  if (!pairs.length || !srcHips || !tgtHips || !model.hipsRestPos) {
    retarget = null;
    return;
  }

  // parent-first tartib
  const depth = (b) => {
    let d = 0, p = b;
    while (p.parent) { d++; p = p.parent; }
    return d;
  };
  pairs.sort((a, b) => depth(a.t) - depth(b.t));

  const ratio = srcHipsRestPos.y > 1e-6
    ? model.hipsRestPos.y / srcHipsRestPos.y
    : 1;

  // Torso juftliklariga rest world euler saqlaymiz (pitch ni "tik turgan" pozada qoldirish uchun)
  const _e = new THREE.Euler();
  for (const p of pairs) {
    const nn = normBoneName(p.t.name);
    const isTorso = TORSO_JOINTS.has(p.t.name) || ["hips", "spine", "chest"].includes(nn);
    if (isTorso) {
      p.torso = true;
      _e.setFromQuaternion(p.tgtRest, "YXZ");
      p.restPitch = _e.x; // oldinga/orqaga egilish (rest)
    }
  }

  retarget = {
    pairs, srcHips, tgtHips,
    srcHipsRest: srcHipsRestPos.clone(),
    tgtHipsRest: model.hipsRestPos.clone(),
    ratio,
  };
}

const _qs = new THREE.Quaternion();
const _qd = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _eTorso = new THREE.Euler(0, 0, 0, "YXZ");

function applyRetarget() {
  const r = retarget;
  srcRoot.updateMatrixWorld(true);

  // Chanoq pozitsiyasi: faqat YONGA (X).
  // Tepa-past (Y) va oldinga-orqaga (Z) — rest pozada qotadi (bel liqillamaydi).
  r.srcHips.getWorldPosition(_v);
  _v.sub(r.srcHipsRest).multiplyScalar(r.ratio);
  _v.y = 0;
  _v.z = 0;
  _v.add(r.tgtHipsRest);
  r.tgtHips.parent.updateWorldMatrix(true, false);
  r.tgtHips.position.copy(r.tgtHips.parent.worldToLocal(_v.clone()));

  // Rotatsiyalar (parent-first)
  for (const p of r.pairs) {
    p.s.getWorldQuaternion(_qs);
    _qd.copy(_qs).multiply(p.srcRestInv);          // delta (world)
    _qw.copy(_qd).multiply(p.tgtRest);             // target world

    // Ko'krak / bel / chanoq: oldinga-orqaga egilishni (pitch) rest pozada ushlab turamiz.
    // Yonaga egilish (roll) va burilish (yaw) qoladi.
    if (p.torso) {
      _eTorso.setFromQuaternion(_qw, "YXZ");
      _eTorso.x = p.restPitch;
      _qw.setFromEuler(_eTorso);
    }

    p.t.parent.getWorldQuaternion(_qp);
    p.t.quaternion.copy(_qp.invert()).multiply(_qw);
    p.t.updateMatrixWorld(true);
  }
}

/* ============================================================
   Playbar
============================================================ */

const timeline = $("timeline");
let scrubbing = false;

function syncPlayIcon() {
  $("icon-play").classList.toggle("hidden", playing);
  $("icon-pause").classList.toggle("hidden", !playing);
}

$("play-btn").addEventListener("click", () => {
  playing = !playing;
  syncPlayIcon();
});

timeline.addEventListener("pointerdown", () => (scrubbing = true));
timeline.addEventListener("pointerup", () => (scrubbing = false));
timeline.addEventListener("input", () => {
  if (action) {
    action.time = parseFloat(timeline.value) * clipDuration;
    mixer.update(0);
    if (retarget && !edit.active) applyRetarget();
  }
});

$("speed").addEventListener("change", (e) => {
  if (mixer) mixer.timeScale = parseFloat(e.target.value);
});

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/* ============================================================
   Render loop
============================================================ */

function animate() {
  requestAnimationFrame(animate);
  resize();
  controls.update();

  const dt = clock.getDelta();
  if (mixer && playing && !scrubbing && !edit.active) {
    mixer.update(dt);
    if (retarget) applyRetarget();
  }
  if (skelViz && srcRoot) {
    srcRoot.updateMatrixWorld(true);
    updateSkeletonViz(skelViz);
  }

  if (action && !scrubbing) {
    timeline.value = clipDuration ? (action.time % clipDuration) / clipDuration : 0;
  }
  if (action) {
    $("time-label").textContent = fmtTime(action.time % (clipDuration || 1));
  }

  renderer.render(scene, camera);
}

resize();
animate();

/* URL da ?job=ID bo'lsa, tayyor natijani darhol ko'rsatamiz */
const jobParam = new URLSearchParams(location.search).get("job");
if (jobParam) {
  fetch(`/api/jobs/${jobParam}`)
    .then((r) => r.json())
    .then((job) => {
      if (job.stage === "done") onJobDone(jobParam, job.result);
    })
    .catch(() => {});
}
