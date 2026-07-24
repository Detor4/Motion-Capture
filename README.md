<div align="center">

# Motion Capture Studio

**Videodagi odam harakatini 3D skelet animatsiyasiga aylantirib, FBX modelga retarget qiladigan lokal web ilova.**

<br/>

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Pose-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://developers.google.com/mediapipe)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org)
[![Blender](https://img.shields.io/badge/Blender-4.x-E87D0D?style=for-the-badge&logo=blender&logoColor=white)](https://blender.org)

<br/>

[![Run locally](https://img.shields.io/badge/▶_Ishga_tushirish-python_run_project.py-6366f1?style=for-the-badge)](#tezkor-start)
[![Export](https://img.shields.io/badge/Eksport-BVH_·_FBX-06b6d4?style=for-the-badge)](#imkoniyatlar)
[![API](https://img.shields.io/badge/API-127.0.0.1:8001-22c55e?style=for-the-badge)](#api)

</div>

<br/>

<table>
<tr>
<td width="65%">

### Pipeline

<img src="assets/readme-pipeline.svg" alt="Animated motion capture pipeline" width="100%"/>

</td>
<td width="35%" align="center">

<img src="assets/readme-skeleton.svg" alt="Animated skeleton walk cycle" width="180"/>

<br/>

*33 landmark → 19 joint → retarget*

</td>
</tr>
</table>

| | |
|---|---|
| **Stack** | Python · FastAPI · MediaPipe · Blender · Three.js |
| **Ishga tushirish** | `python run_project.py` → [http://127.0.0.1:8001](http://127.0.0.1:8001) |
| **Eksport** | BVH · FBX |

---

## Mundarija

| # | Bo'lim | Qisqa tavsif |
|---|--------|--------------|
| 1 | [Imkoniyatlar](#imkoniyatlar) | Video → animatsiya → model |
| 2 | [Tezkor start](#tezkor-start) | O'rnatish va ishga tushirish |
| 3 | [Foydalanish](#foydalanish) | UI qadamlari |
| 4 | [Loyiha tuzilmasi](#loyiha-tuzilmasi) | Fayl va papkalar |
| 5 | [Texnologiyalar](#texnologiyalar) | Backend / frontend stack |
| 6 | [Pipeline](#pipeline-1) | Video → BVH → FBX oqimi |
| 7 | [Frontend](#frontend-viewer-va-retarget) | Viewer, retarget, editor |
| 8 | [Avto-rig](#avto-rig-va-skinning) | Skeletsiz mesh uchun rig |
| 9 | [API](#api) | HTTP endpointlar |
| 10 | [Sozlash](#sozlash) | Port, skinning, defaults |
| 11 | [Cheklovlar](#cheklovlar) | Nimalar qo'llab-quvvatlanmaydi |

> **Interaktiv bo'limlar** — batafsil ma'lumot uchun ▶ belgisini bosing.

---

## Imkoniyatlar

<table>
<tr>
<td>🎬</td>
<td><strong>Video yuklash</strong></td>
<td>MP4 / MOV / AVI / MKV / WEBM</td>
</tr>
<tr>
<td>🦴</td>
<td><strong>Poza aniqlash</strong></td>
<td>Har freymda 33 ta MediaPipe 3D landmark</td>
</tr>
<tr>
<td>📐</td>
<td><strong>BVH yasash</strong></td>
<td>To'liq skelet ierarxiyasi + Euler burilishlari</td>
</tr>
<tr>
<td>📦</td>
<td><strong>FBX eksport</strong></td>
<td>Blender orqali Unity uslubidagi armature</td>
</tr>
<tr>
<td>🧍</td>
<td><strong>3D model</strong></td>
<td>Mixamo yoki skeletsiz mesh (FBX)</td>
</tr>
<tr>
<td>🎯</td>
<td><strong>Retarget</strong></td>
<td>Video animatsiyasini model suyaklariga o'tkazish</td>
</tr>
<tr>
<td>⚙️</td>
<td><strong>Avto-rig</strong></td>
<td>Skeletsiz mesh uchun skelet + distance-based skinning</td>
</tr>
<tr>
<td>✏️</td>
<td><strong>Editor</strong></td>
<td>Bo'g'inlarni sudrab moslash, suyaklarni yoqish/o'chirish</td>
</tr>
<tr>
<td>🔍</td>
<td><strong>Test mode</strong></td>
<td>Model ustida skelet overlay</td>
</tr>
</table>

---

## Tezkor start

<details open>
<summary><strong>📋 Talablar</strong></summary>
<br/>

- **Python 3.10+**
- Internet (birinchi marta: pip paketlar + MediaPipe model ~30 MB)
- **Blender 4.x** — `tools/` ichida portable yoki `PATH` da `blender`

</details>

<details open>
<summary><strong>🚀 Ishga tushirish (bitta buyruq)</strong></summary>
<br/>

```bash
cd MotionCaptureProject
python run_project.py
```

Skript avtomatik:

1. Pip paketlarini tekshiradi / o'rnatadi
2. MediaPipe modelini yuklab oladi (`models/`)
3. Blender mavjudligini tekshiradi
4. Serverni `http://127.0.0.1:8001` da ochadi

To'xtatish: `Ctrl+C`.

</details>

<details>
<summary><strong>🐍 Virtualenv (ixtiyoriy)</strong></summary>
<br/>

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python run_project.py
```

Agar boshqa venv ochiq bo'lsa va unda `opencv` / `mediapipe` yo'q bo'lsa:

```bash
deactivate
/usr/bin/python run_project.py
```

</details>

<details>
<summary><strong>🎨 Blender sozlash</strong></summary>
<br/>

Blender topilmasa BVH yasaladi, lekin FBX eksport ishlamaydi. Portable Blender ni [blender.org](https://www.blender.org/download/) dan yuklab `tools/` ga oching:

```text
tools/blender-4.2.9-linux-x64/
```

</details>

---

## Foydalanish

```mermaid
flowchart LR
    A[📹 Video yuklash] --> B[⚡ Animatsiya yaratish]
    B --> C[🦴 Skelet ko'rinish]
    C --> D{FBX model?}
    D -->|Ha| E[🎯 Retarget / Avto-rig]
    D -->|Yo'q| F[▶️ Playback]
    E --> G[✏️ Skeletni moslashtirish]
    G --> H[🔍 Test rejimi]
    H --> I[💾 BVH / FBX yuklab olish]
    F --> I
```

<details open>
<summary><strong>Qadam-baqadam ko'rsatma</strong></summary>
<br/>

1. **Video** ni sidebar ga drag-and-drop qiling yoki tanlang.
2. **Animatsiya yaratish** — backend quvuri ishlaydi (progress bar).
3. Natija 3D viewerdа skelet animatsiyasi sifatida ko'rinadi.
4. Ixtiyoriy: **3D model (FBX)** yuklang.
   - Mixamo / UE / Rigify suyaklari → **nom bo'yicha** moslanadi.
   - Aks holda → **avto-rig** (geometriya + skinning).
5. **Skeletni moslashtirish** — bo'g'inlarni sudrang, kerakli suyaklarni yoqing/o'chiring, **Qo'llash**.
6. **Test rejimi** — model + moslangan skelet birga.
7. Playbar: play / pause, timeline, tezlik.
8. Yuklab olish: **BVH** yoki **FBX**.

</details>

---

## Loyiha tuzilmasi

<details open>
<summary><strong>📁 Fayl tuzilmasi</strong></summary>
<br/>

```text
MotionCaptureProject/
├── run_project.py          # Bitta buyruq bilan ishga tushirish
├── pipeline.py             # Video → poza → BVH → FBX
├── create_bvh_full.py      # Landmark → joint → BVH
├── bvh_to_fbx.py           # Blender skripti (BVH → FBX)
├── requirements.txt
├── assets/                 # README animatsiyalari (SVG)
├── models/                 # MediaPipe .task (gitignore, avto-yuklanadi)
├── tools/                  # Portable Blender (gitignore)
├── videos/                 # Lokal namuna videolar (gitignore)
├── outputs/                # CLI chiqishlari (gitignore)
└── webapp/
    ├── server.py           # FastAPI
    ├── jobs/               # Job input/output (gitignore — maxfiylik!)
    └── static/
        ├── index.html
        ├── style.css
        ├── app.js          # Viewer, retarget, editor
        ├── rig.js          # Bone match, estimate, skinning
        └── vendor/three/   # Three.js + loaders
```

> **Muhim:** `webapp/jobs/`, videolar, model fayllari va Blender `.gitignore` da — GitHub ga tushmaydi.

</details>

---

## Texnologiyalar

<details>
<summary><strong>🐍 Backend</strong></summary>
<br/>

| Kutubxona | Vazifa |
|-----------|--------|
| OpenCV | Videoni freymlab o'qish |
| MediaPipe | `PoseLandmarker` — 3D world landmarks |
| NumPy / SciPy | Koordinatalar, Savitzky–Golay filtr, Rotation |
| FastAPI + Uvicorn | HTTP API + static |
| Blender (tashqi) | Headless BVH → FBX |

</details>

<details>
<summary><strong>🌐 Frontend</strong></summary>
<br/>

| Texnologiya | Vazifa |
|-------------|--------|
| Three.js | 3D sahnа, shadow, materiallar |
| FBXLoader | Animatsiya va model yuklash |
| OrbitControls | Kamera |
| AnimationMixer | Playback |
| Vanilla JS (ES modules) | UI — framework yo'q |

ML model: `pose_landmarker_heavy.task` (Heavy, float16) — birinchi ishga tushirishda avtomatik yuklanadi.

</details>

---

## Pipeline

<details open>
<summary><strong>⚙️ pipeline.py — asosiy oqim</strong></summary>
<br/>

| Funksiya | Vazifa |
|----------|--------|
| `video_to_pose3d` | MediaPipe VIDEO mode — `[F, 33, 3]` metrda |
| `pose3d_to_bvh` | Koordinata aylantirish, filtr, BVH |
| `bvh_to_fbx` | Blender subprocess |
| `run_pipeline` | To'liq oqim + progress callback |
| `find_blender` | `tools/blender-*/blender` yoki `PATH` |

**Koordinatalar**

- MediaPipe: Y pastga, Z kameraga
- BVH: Y tepaga, Z oldinga → `y *= -1`, `z *= -1`
- Scale: m → sm (`SCALE = 100`), FBX da sm → m (`global_scale=0.01`)

**Silliqlashtirish:** `savgol_filter` (window 9, polyorder 2).

</details>

<details>
<summary><strong>🦴 create_bvh_full.py va bvh_to_fbx.py</strong></summary>
<br/>

**create_bvh_full.py**

- 33 landmark → 19 joint
- Rest (T-poza) ga nisbatan lokal burilishlar
- Euler **ZXY**
- Root: oyoqlar yerga (`feet_y`)

**bvh_to_fbx.py**

Bo'sh sahnа → BVH import → faqat armature FBX (animatsiya bake, Unity uslubi).

</details>

<details>
<summary><strong>🌳 Skelet ierarxiyasi</strong></summary>
<br/>

```text
Hips
├── Spine → Chest → Neck → Head
│             ├── LeftShoulder → LeftElbow → LeftWrist
│             └── RightShoulder → RightElbow → RightWrist
├── LeftUpLeg → LeftKnee → LeftAnkle → LeftToe
└── RightUpLeg → RightKnee → RightAnkle → RightToe
```

Ta'rif: `JOINT_PARENT` / `JOINT_ORDER` — `rig.js`.

</details>

---

## Frontend: viewer va retarget

Asosiy fayllar: `app.js`, `rig.js`, `index.html`, `style.css`.

<details>
<summary><strong>🎯 Retarget algoritmi</strong></summary>
<br/>

1. Har suyakning **rest world quaternion** i saqlanadi.
2. Manba: `delta = currentWorld * restInv`.
3. Target: `world = delta * targetRest` → parent local.
4. Hips pozitsiyasi: `tgtHipsY / srcHipsY` scale.

</details>

<details>
<summary><strong>🧍 T-poza, Mixamo va cheklovlar</strong></summary>
<br/>

**T-poza muammosi** — Blender ba'zan rest ni birinchi freym (A-poza) qilib beradi. `buildSourceTPoseRest()` manba skeletini kanonik T-pozaga qayta quradi.

**Mixamo** — `normBoneName()`: `mixamorig:Hips`, `mixamorig9Hips` → `hips` — ko'pincha nom bo'yicha moslanadi.

**Inson-ga o'xshash cheklovlar**

- **Hips:** faqat X (yonga); Y/Z rest da qotadi
- **Hips / Spine / Chest:** pitch (X) rest da; roll/yaw ochiq

Kod: `TORSO_JOINTS`, `applyRetarget()`.

</details>

---

## Avto-rig va skinning

<details>
<summary><strong>⚙️ Skeletsiz mesh uchun avto-rig (rig.js)</strong></summary>
<br/>

1. `estimateMarkers` / `estimateJoints` — bounding box + antropometriya
2. `buildRig` — `THREE.Bone` + `SkinnedMesh`
3. Skinning: vertex → eng yaqin suyak segmentlari

**Qattiq bog'lanish** (rezina effekti emas):

- Asosan eng yaqin bitta suyak
- Blend faqat juft suyaklar juda yaqin bo'lsa (`HARD_RATIO ≈ 1.45`) — asosan bo'g'in atrofida
- O'chirilgan suyaklar → eng yaqin yoqilgan ota (`enAnc`)

</details>

---

## Skelet editori

<details open>
<summary><strong>✏️ Editor va test rejimi</strong></summary>
<br/>

- Rangli sharlar = bo'g'inlar (sudrash: raycast + drag plane)
- Ota surilsa — bolalar ham
- **Simmetriya**, **Avto joylash**, **Qo'llash**
- Saqlash: `localStorage` → `joints1:<fayl_nomi>`

**Default o'chiq suyaklar**

| Suyak | Sabab |
|-------|--------|
| `Neck`, `Head` | Shovqinli bo'lishi mumkin |
| `LeftWrist`, `RightWrist` | Meshni haddan tortishi mumkin |
| `LeftAnkle`, `RightAnkle` | Tizza yetarli |

`Hips` o'chirib bo'lmaydi. Kulrang shar = o'chirilgan.

**Test rejimi** — model + **moslangan target** skelet overlay (`depthTest: false`). Manba skeleti emas.

</details>

---

## API

Base: `http://127.0.0.1:8001`

| Method | Path | Tavsif |
|--------|------|--------|
| `POST` | `/api/process` | `multipart` — maydon `video` |
| `GET` | `/api/jobs/{job_id}` | `{ stage, percent, error, result }` |
| `GET` | `/api/jobs/{job_id}/animation.fbx` | FBX download |
| `GET` | `/api/jobs/{job_id}/animation.bvh` | BVH download |
| `GET` | `/` | Static UI |

`stage`: `queued` → poza/BVH/FBX → `done` / `error`.

<details>
<summary><strong>📡 Misol: video yuborish (curl)</strong></summary>
<br/>

```bash
curl -X POST http://127.0.0.1:8001/api/process \
  -F "video=@videos/sample.mp4"
```

Javob: `{ "job_id": "..." }` — keyin `/api/jobs/{job_id}` orqali progress kuzatiladi.

</details>

---

## Sozlash

<details>
<summary><strong>🔧 Skinning, defaults va port</strong></summary>
<br/>

**Skinning** — `webapp/static/rig.js`:

```js
const HARD_RATIO = 1.45;  // kichikroq = qattiqroq
const HARD_POW = 4;
```

**Default o'chiq suyaklar** — `webapp/static/app.js`:

```js
const DEFAULT_DISABLED = [
  "Neck", "Head", "LeftWrist", "RightWrist", "LeftAnkle", "RightAnkle",
];
```

**Port** — `run_project.py`:

```python
HOST = "127.0.0.1"
PORT = 8001
```

**localStorage tozalash** (brauzer konsoli):

```js
Object.keys(localStorage)
  .filter(k => k.startsWith("joints1:"))
  .forEach(k => localStorage.removeItem(k));
```

</details>

---

## Cheklovlar

| Cheklov | Tafsilot |
|---------|----------|
| 👤 Bitta odam | MediaPipe Pose — ko'p odam / barmoqlar alohida track qilinmaydi |
| 🧍 T-poza | Model taxminan T-poza va oldinga qaragan bo'lsa avto-rig yaxshiroq |
| 🎨 Weight paint | Avto-rig professional weight paint o'rnini to'liq bosmaydi |
| 📦 Blender | Blender bo'lmasa FBX yo'q (BVH mumkin) |

<details>
<summary><strong>🛠️ Muammolar tarixi</strong></summary>
<br/>

| Muammo | Yechim |
|--------|--------|
| T-poza model qo'llari A-poza videodan yuqori | `buildSourceTPoseRest` |
| Mixamo nomlari mos kelmasligi | `normBoneName` + `mixamorig\d*` |
| Brauzerda eski JS/CSS | FastAPI no-cache middleware |
| Test overlay o'lchami | Overlay = target skelet |
| Mesh "rezina" | Qattiq skinning (`HARD_RATIO`) |
| Bel liqillashi | Hips Y/Z lock + torso pitch lock |

</details>

---

## Tezkor buyruqlar

```bash
# Loyihani ishga tushirish
python run_project.py

# Faqat dependency
pip install -r requirements.txt

# Serverni to'g'ridan-to'g'ri
uvicorn webapp.server:app --host 127.0.0.1 --port 8001
```

---

<div align="center">

<br/>

**Motion Capture Studio**

*Video → 3D odam animatsiyasi → modelga moslash*

<br/>

<img src="assets/readme-pipeline.svg" alt="Pipeline animation" width="600"/>

</div>
