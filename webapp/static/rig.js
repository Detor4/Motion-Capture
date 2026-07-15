/*
 * Avto-rigging moduli (Mixamo Auto-Rigger uslubida).
 *
 * Uch xil imkoniyat:
 *   1. matchBonesByName  — modeldagi suyaklarni nomi bo'yicha bizning skeletga
 *      moslaydi (Mixamo, Unreal, Blender/Rigify va boshqa keng tarqalgan nomlar).
 *   2. estimateMarkers   — skeletsiz mesh geometriyasidan tana nuqtalarini
 *      (iyak, chorraha, tirsak, kaft, tizza, to'piq) avtomatik taxmin qiladi.
 *   3. buildRig          — nuqtalardan skelet yasab, meshning har bir vertexini
 *      eng yaqin suyaklarga bog'laydi (masofaga asoslangan skinning).
 */

import * as THREE from "three";

/* ---------- Skelet ta'rifi (backend BVH bilan bir xil) ---------- */

export const JOINT_PARENT = {
  Hips: null,
  Spine: "Hips",
  Chest: "Spine",
  Neck: "Chest",
  Head: "Neck",
  LeftShoulder: "Chest",
  LeftElbow: "LeftShoulder",
  LeftWrist: "LeftElbow",
  RightShoulder: "Chest",
  RightElbow: "RightShoulder",
  RightWrist: "RightElbow",
  LeftUpLeg: "Hips",
  LeftKnee: "LeftUpLeg",
  LeftAnkle: "LeftKnee",
  LeftToe: "LeftAnkle",
  RightUpLeg: "Hips",
  RightKnee: "RightUpLeg",
  RightAnkle: "RightKnee",
  RightToe: "RightAnkle",
};

export const JOINT_ORDER = Object.keys(JOINT_PARENT);

/* ---------- Suyak nomlarini moslash ---------- */

export function normBoneName(name) {
  return name
    .replace(/^mixamorig\d*[:_]?/i, "") // Mixamo: "mixamorig:", "mixamorig9:", "mixamorig9" (FBX kolonni olib tashlaydi)
    .replace(/^.*:/, "")
    .toLowerCase();
}

export function collectBones(root) {
  const bones = [];
  root.traverse((o) => {
    if (o.isBone) bones.push(o);
  });
  return bones;
}

function boneDepth(bone) {
  let d = 0, p = bone;
  while (p.parent) { d++; p = p.parent; }
  return d;
}

/* nomdan tomonni (chap/o'ng) ajratib olish */
function splitSide(raw) {
  let n = raw;
  if (n.includes("left")) return ["Left", n.replace(/left/g, "")];
  if (n.includes("right")) return ["Right", n.replace(/right/g, "")];
  let m = n.match(/^l[._\-](.+)$/);        // l_arm
  if (m) return ["Left", m[1]];
  m = n.match(/^(.+)[._\-]l$/);            // arm.l, arm_l
  if (m) return ["Left", m[1]];
  m = n.match(/^r[._\-](.+)$/);
  if (m) return ["Right", m[1]];
  m = n.match(/^(.+)[._\-]r$/);
  if (m) return ["Right", m[1]];
  return [null, n];
}

const SIDED_SYNONYMS = [
  [/^(upperarm|uparm|arm|bicep)\d*$/, "Shoulder"],
  [/^(forearm|lowerarm|lowarm|elbow)\d*$/, "Elbow"],
  [/^(hand|wrist)$/, "Wrist"],
  [/^(upleg|thigh|upperleg)\d*$/, "UpLeg"],
  [/^(leg|calf|shin|knee|lowerleg|lowleg)\d*$/, "Knee"],
  [/^(foot|ankle)$/, "Ankle"],
  [/^(toe|toes|toebase|ball)\d*$/, "Toe"],
];

const CENTER_SYNONYMS = [
  [/^(hips?|pelvis)$/, "Hips"],
  [/^neck\d*$/, "Neck"],
  [/^head$/, "Head"],
];

/*
 * Modeldagi suyaklarni nomlari bo'yicha bizning skeletga moslaydi.
 * Qaytaradi: {ourJointName: Bone} yoki (juda kam topilsa) null.
 */
export function matchBonesByName(root) {
  const bones = collectBones(root);
  if (!bones.length) return null;

  const map = {};
  const spineChain = []; // {bone, depth}

  for (const bone of bones) {
    const raw = normBoneName(bone.name).replace(/\s+/g, "");
    const [side, baseRaw] = splitSide(raw);
    const base = baseRaw.replace(/[._\-]/g, "");

    if (!side) {
      if (/^(spine|chest|upperchest)\d*$/.test(base)) {
        spineChain.push({ bone, depth: boneDepth(bone), base });
        continue;
      }
      for (const [re, joint] of CENTER_SYNONYMS) {
        if (re.test(base) && !map[joint]) { map[joint] = bone; break; }
      }
    } else {
      for (const [re, suffix] of SIDED_SYNONYMS) {
        const joint = side + suffix;
        if (re.test(base) && !map[joint]) { map[joint] = bone; break; }
      }
    }
  }

  // umurtqa zanjiri: eng yuqoridagisi Spine, eng pastdagisi Chest
  spineChain.sort((a, b) => a.depth - b.depth);
  if (spineChain.length === 1) {
    map.Spine = spineChain[0].bone;
  } else if (spineChain.length >= 2) {
    map.Spine = spineChain[0].bone;
    map.Chest = spineChain[spineChain.length - 1].bone;
  }

  const count = Object.keys(map).length;
  if (!map.Hips || count < 8) return null;
  return map;
}

/* ---------- Mesh geometriyasidan nuqtalarni yig'ish ---------- */

/*
 * Vertexning world pozitsiyasi. Suyaklar rest holatda bo'lganda SkinnedMesh
 * uchun ham matrixWorld * pos to'g'ri natija beradi (skinMatrix = I).
 */
function vertexWorld(mesh, i, target) {
  return target
    .fromBufferAttribute(mesh.geometry.attributes.position, i)
    .applyMatrix4(mesh.matrixWorld);
}

export function samplePoints(root, maxPts = 25000) {
  root.updateMatrixWorld(true);
  let total = 0;
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh && o.geometry?.attributes?.position) {
      meshes.push(o);
      total += o.geometry.attributes.position.count;
    }
  });
  const stride = Math.max(1, Math.ceil(total / maxPts));
  const pts = [];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += stride) {
      pts.push(vertexWorld(m, i, v).clone());
    }
  }
  return pts;
}

/* ---------- Tana nuqtalarini avtomatik taxmin qilish (T-poza) ---------- */

export const MARKER_IDS = [
  "chin", "groin",
  "lWrist", "lElbow", "rWrist", "rElbow",
  "lKnee", "lAnkle", "rKnee", "rAnkle",
];

function meanZ(pts, fallback) {
  if (!pts.length) return fallback;
  let s = 0;
  for (const p of pts) s += p.z;
  return s / pts.length;
}

function legCluster(pts, cx, left, yLo, yHi, rel, fxX, fxZ) {
  const band = pts.filter(
    (p) => p.y > yLo && p.y < yHi && (left ? p.x > cx : p.x < cx)
  );
  if (!band.length) return new THREE.Vector3(fxX, rel, fxZ);
  let sx = 0, sz = 0;
  for (const p of band) { sx += p.x; sz += p.z; }
  return new THREE.Vector3(sx / band.length, rel, sz / band.length);
}

/*
 * Skeletsiz model uchun tana nuqtalarini geometriyadan taxmin qiladi.
 * Model taxminan T-pozada va +Z ga qaragan deb olinadi; T-poza bo'lmasa ham
 * antropometrik nisbatlar bo'yicha baribir natija qaytaradi (hech qachon null emas).
 */
export function estimateMarkers(root) {
  const pts = samplePoints(root);
  const box = new THREE.Box3();
  for (const p of pts) box.expandByPoint(p);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.3, 0, -0.2), new THREE.Vector3(0.3, 1.7, 0.2));

  const minY = box.min.y;
  const H = Math.max(box.max.y - minY, 1e-6);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const rel = (t) => minY + t * H;

  const torsoZ = meanZ(
    pts.filter((p) => Math.abs(p.x - cx) < 0.09 * H && p.y > rel(0.4) && p.y < rel(0.7)),
    cz
  );
  const headZ = meanZ(
    pts.filter((p) => Math.abs(p.x - cx) < 0.08 * H && p.y > rel(0.78) && p.y < rel(0.95)),
    torsoZ
  );

  const m = {};
  m.chin = new THREE.Vector3(cx, rel(0.86), headZ);
  m.groin = new THREE.Vector3(cx, rel(0.47), torsoZ);

  // qo'llar: eng chetki vertexlar (T-pozada qo'l uchi)
  let lTip = null, rTip = null;
  for (const p of pts) {
    if (!lTip || p.x > lTip.x) lTip = p;
    if (!rTip || p.x < rTip.x) rTip = p;
  }

  const shoulderOff = 0.105 * H;
  const armFor = (tip, sign) => {
    if (tip && sign * (tip.x - cx) > 0.28 * H) {
      const wristX = tip.x - sign * 0.055 * H;
      const shoulderX = cx + sign * shoulderOff;
      return [
        new THREE.Vector3(wristX, tip.y, tip.z),
        new THREE.Vector3((wristX + shoulderX) / 2, tip.y, tip.z),
      ];
    }
    // T-poza aniqlanmadi — standart nisbatlar bo'yicha
    return [
      new THREE.Vector3(cx + sign * 0.32 * H, rel(0.72), torsoZ),
      new THREE.Vector3(cx + sign * 0.2 * H, rel(0.72), torsoZ),
    ];
  };
  [m.lWrist, m.lElbow] = armFor(lTip, 1);
  [m.rWrist, m.rElbow] = armFor(rTip, -1);

  // oyoqlar: pastki qismdagi vertex klasterlari
  m.lKnee = legCluster(pts, cx, true, rel(0.22), rel(0.34), rel(0.28), cx + 0.06 * H, cz);
  m.rKnee = legCluster(pts, cx, false, rel(0.22), rel(0.34), rel(0.28), cx - 0.06 * H, cz);
  m.lAnkle = legCluster(pts, cx, true, rel(0.02), rel(0.1), rel(0.06), cx + 0.06 * H, cz);
  m.rAnkle = legCluster(pts, cx, false, rel(0.02), rel(0.1), rel(0.06), cx - 0.06 * H, cz);

  return { markers: m, box };
}

/* ---------- Nuqtalardan skelet bo'g'inlari pozitsiyalari ---------- */

export function markersToJoints(markers, box) {
  const minY = box.min.y;
  const H = Math.max(box.max.y - minY, 1e-6);
  const m = markers;

  const jp = {};
  jp.Hips = new THREE.Vector3(m.groin.x, m.groin.y + 0.05 * H, m.groin.z);
  jp.Neck = new THREE.Vector3(m.chin.x, m.chin.y - 0.01 * H, m.chin.z);
  jp.Head = new THREE.Vector3(m.chin.x, m.chin.y + 0.045 * H, m.chin.z);
  jp.Spine = jp.Hips.clone().lerp(jp.Neck, 0.35);
  jp.Chest = jp.Hips.clone().lerp(jp.Neck, 0.72);

  const armSide = (elbow, wrist, prefix) => {
    const dir = elbow.clone().sub(wrist);
    const len = dir.length();
    if (len > 1e-6) dir.divideScalar(len);
    jp[prefix + "Shoulder"] = elbow.clone().add(dir.multiplyScalar(len * 0.95));
    jp[prefix + "Elbow"] = elbow.clone();
    jp[prefix + "Wrist"] = wrist.clone();
  };
  armSide(m.lElbow, m.lWrist, "Left");
  armSide(m.rElbow, m.rWrist, "Right");

  const legSide = (knee, ankle, prefix) => {
    jp[prefix + "UpLeg"] = new THREE.Vector3(knee.x, jp.Hips.y - 0.03 * H, knee.z);
    jp[prefix + "Knee"] = knee.clone();
    jp[prefix + "Ankle"] = ankle.clone();
    jp[prefix + "Toe"] = new THREE.Vector3(ankle.x, minY + 0.02 * H, ankle.z + 0.09 * H);
  };
  legSide(m.lKnee, m.lAnkle, "Left");
  legSide(m.rKnee, m.rAnkle, "Right");

  return jp;
}

/* ---------- Skinning uchun suyak segmentlari ---------- */

/*
 * Bog'lanish qattiqligi:
 *   HARD_RATIO — boshqa suyak eng yaqin suyak masofasining necha barobarigacha
 *                bo'lsa ta'sir qiladi (kichik = qattiqroq, kamroq cho'zilish).
 *   HARD_POW   — blend egri chizig'ining tezligi (katta = keskinroq).
 */
const HARD_RATIO = 1.45;
const HARD_POW = 4;

function buildSegments(jp, H, enabled) {
  const segs = [];
  const idx = {};
  JOINT_ORDER.forEach((n, i) => (idx[n] = i));

  // O'chirilgan bo'g'in eng yaqin YOQILGAN ota suyagiga qo'shiladi — shunda u
  // alohida harakatlanmaydi, ota qism bilan qattiq birga turadi.
  const enAnc = (name) => {
    let n = name;
    while (n && enabled && enabled[n] === false) n = JOINT_PARENT[n];
    return n || "Hips";
  };

  for (const [joint, parent] of Object.entries(JOINT_PARENT)) {
    if (!parent) continue;
    segs.push({ a: jp[parent], b: jp[joint], bone: idx[enAnc(parent)] });
  }

  // uchki suyaklar uchun qo'shimcha segmentlar (bosh, kaft, oyoq barmoqlari)
  const ends = [
    ["Head", new THREE.Vector3(0, 0.1 * H, 0)],
    ["LeftWrist", jp.LeftWrist.clone().sub(jp.LeftElbow).normalize().multiplyScalar(0.09 * H)],
    ["RightWrist", jp.RightWrist.clone().sub(jp.RightElbow).normalize().multiplyScalar(0.09 * H)],
    ["LeftToe", new THREE.Vector3(0, 0, 0.03 * H)],
    ["RightToe", new THREE.Vector3(0, 0, 0.03 * H)],
  ];
  for (const [joint, dir] of ends) {
    segs.push({ a: jp[joint], b: jp[joint].clone().add(dir), bone: idx[enAnc(joint)] });
  }
  return segs;
}

function distSqToSegment(p, seg) {
  const ax = seg.a.x, ay = seg.a.y, az = seg.a.z;
  let bx = seg.b.x - ax, by = seg.b.y - ay, bz = seg.b.z - az;
  const lenSq = bx * bx + by * by + bz * bz;
  let t = 0;
  if (lenSq > 1e-12) {
    t = ((p.x - ax) * bx + (p.y - ay) * by + (p.z - az) * bz) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const dx = ax + bx * t - p.x;
  const dy = ay + by * t - p.y;
  const dz = az + bz * t - p.z;
  return dx * dx + dy * dy + dz * dz;
}

/* ---------- Skelet yasash + avtomatik skinning ---------- */

/*
 * jointPos (world) dan skelet yasaydi, modelRoot dagi barcha meshlarni
 * SkinnedMesh sifatida qayta yaratib, vertexlarni suyaklarga bog'laydi.
 * Qaytaradi: { rigRoot, bones, skeleton, skinnedGroup }.
 * rigRoot va skinnedGroup ni chaqiruvchi sahnaga qo'shib bo'lgan bo'lishi kerak emas —
 * bu funksiya o'zi scene ga qo'shadi (bind uchun world matritsalar kerak).
 */
export function buildRig(scene, modelRoot, jointPos, enabled) {
  const bones = {};
  for (const name of JOINT_ORDER) {
    const b = new THREE.Bone();
    b.name = name;
    const parent = JOINT_PARENT[name];
    if (parent) {
      b.position.copy(jointPos[name]).sub(jointPos[parent]);
      bones[parent].add(b);
    } else {
      b.position.copy(jointPos[name]);
    }
    bones[name] = b;
  }

  const rigRoot = new THREE.Group();
  rigRoot.name = "AutoRig";
  rigRoot.add(bones.Hips);
  scene.add(rigRoot);
  rigRoot.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(JOINT_ORDER.map((n) => bones[n]));

  const box = new THREE.Box3().setFromObject(modelRoot);
  const H = Math.max(box.max.y - box.min.y, 1e-6);
  const segs = buildSegments(jointPos, H, enabled);

  const skinnedGroup = new THREE.Group();
  skinnedGroup.name = "AutoRigMeshes";
  scene.add(skinnedGroup);

  modelRoot.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const best = [
    { i: 0, d: 0 }, { i: 0, d: 0 }, { i: 0, d: 0 }, { i: 0, d: 0 },
  ];

  modelRoot.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    // asl geometriya buzilmasligi uchun klon ustida ishlaymiz
    const geo = o.geometry.clone();
    const n = geo.attributes.position.count;

    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);

    for (let i = 0; i < n; i++) {
      vertexWorld(o, i, v);

      for (let k = 0; k < 4; k++) { best[k].d = Infinity; best[k].i = 0; }
      for (let s = 0; s < segs.length; s++) {
        const d = distSqToSegment(v, segs[s]);
        if (d < best[3].d) {
          best[3].d = d;
          best[3].i = segs[s].bone;
          for (let k = 3; k > 0 && best[k].d < best[k - 1].d; k--) {
            const tmp = best[k]; best[k] = best[k - 1]; best[k - 1] = tmp;
          }
        }
      }

      // Deyarli qattiq bog'lanish: vertex asosan ENG YAQIN suyakka biriktiriladi.
      // Faqat boshqa segment shu masofaga juda yaqin bo'lsa (ya'ni bo'g'in —
      // tirsak, tizza, yelka atrofida) blend qilamiz. Shunda tananing katta
      // qismi qattiq harakatlanadi, faqat bo'g'inlar atrofidagina sal cho'ziladi.
      const dMin = Math.sqrt(best[0].d);
      let total = 0;
      const o4 = i * 4;
      for (let k = 0; k < 4; k++) {
        const dk = Math.sqrt(best[k].d);
        const rel = dk / (dMin + 1e-6); // 1 = eng yaqin, kattaroq = uzoqroq
        let w = 0;
        if (rel <= HARD_RATIO) {
          const t = (rel - 1) / (HARD_RATIO - 1);      // 0..1
          w = Math.pow(1 - t, HARD_POW);               // dMin da 1, HARD_RATIO da 0
        }
        si[o4 + k] = best[k].i;
        sw[o4 + k] = w;
        total += w;
      }
      if (total < 1e-8) { sw[o4] = 1; total = 1; }     // zaxira: faqat eng yaqin
      for (let k = 0; k < 4; k++) sw[o4 + k] /= total;
    }

    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));

    const sm = new THREE.SkinnedMesh(geo, o.material);
    sm.castShadow = true;
    sm.frustumCulled = false;
    sm.matrixAutoUpdate = false;
    sm.matrix.copy(o.matrixWorld);
    sm.matrixWorld.copy(o.matrixWorld);
    skinnedGroup.add(sm);
    sm.bind(skeleton, o.matrixWorld.clone());
  });

  return { rigRoot, bones, skeleton, skinnedGroup };
}
