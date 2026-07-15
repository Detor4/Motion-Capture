# Motion Capture Studio

Videodagi odam harakatini **3D skelet animatsiyasiga** aylantirib, uni yuklagan **FBX modelga** retarget qiladigan lokal web ilova.

```
Video  →  MediaPipe (3D poza)  →  BVH  →  Blender (FBX)  →  Brauzer (Three.js)
                                                              ↓
                                              Modelga retarget + skinning
```

| | |
|---|---|
| **Stack** | Python · FastAPI · MediaPipe · Blender · Three.js |
| **Ishga tushirish** | `python run_project.py` → [http://127.0.0.1:8001](http://127.0.0.1:8001) |
| **Eksport** | BVH · FBX |

---

## Mundarija

1. [Imkoniyatlar](#imkoniyatlar)
2. [Tezkor start](#tezkor-start)
3. [Foydalanish](#foydalanish)
4. [Loyiha tuzilmasi](#loyiha-tuzilmasi)
5. [Texnologiyalar](#texnologiyalar)
6. [Pipeline](#pipeline)
7. [Frontend: viewer va retarget](#frontend-viewer-va-retarget)
8. [Avto-rig va skinning](#avto-rig-va-skinning)
9. [Skelet editori](#skelet-editori)
10. [API](#api)
11. [Sozlash](#sozlash)
12. [Cheklovlar](#cheklovlar)
13. [Muammolar tarixi](#muammolar-tarixi)

---

## Imkoniyatlar

| Bosqich | Natija |
|---------|--------|
| Video yuklash | MP4 / MOV / AVI / MKV / WEBM |
| Poza aniqlash | Har freymda 33 ta MediaPipe 3D landmark |
| BVH yasash | To‘liq skelet ierarxiyasi + Euler burilishlari |
| FBX eksport | Blender orqali Unity uslubidagi armature |
| 3D model | Mixamo yoki skeletsiz mesh (FBX) |
| Retarget | Video animatsiyasini model suyaklariga o‘tkazish |
| Avto-rig | Skeletsiz mesh uchun skelet + distance-based skinning |
| Editor | Bo‘g‘inlarni sudrab moslash, suyaklarni yoqish/o‘chirish |
| Test mode | Model ustida skelet overlay |

---

## Tezkor start

### Talablar

- **Python 3.10+**
- Internet (birinchi marta: pip paketlar + MediaPipe model ~30 MB)
- **Blender 4.x** — `tools/` ichida portable yoki `PATH` da `blender`

### Ishga tushirish

```bash
cd MotionCaptureProject
python run_project.py
```

Skript avtomatik:

1. Pip paketlarini tekshiradi / o‘rnatadi  
2. MediaPipe modelini yuklab oladi (`models/`)  
3. Blender mavjudligini tekshiradi  
4. Serverni `http://127.0.0.1:8001` da ochadi  

To‘xtatish: `Ctrl+C`.

### Virtualenv

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python run_project.py
```

Agar boshqa venv ochiq bo‘lsa va unda `opencv` / `mediapipe` yo‘q bo‘lsa:

```bash
deactivate
/usr/bin/python run_project.py
```

### Blender

Blender topilmasa BVH yasaladi, lekin FBX eksport ishlamaydi. Portable Blender ni [blender.org](https://www.blender.org/download/) dan yuklab `tools/` ga oching:

```text
tools/blender-4.2.9-linux-x64/
```

---

## Foydalanish

1. **Video** ni sidebar ga drag-and-drop qiling yoki tanlang.  
2. **Animatsiya yaratish** — backend quvuri ishlaydi (progress bar).  
3. Natija 3D viewerdа skelet animatsiyasi sifatida ko‘rinadi.  
4. Ixtiyoriy: **3D model (FBX)** yuklang.  
   - Mixamo / UE / Rigify suyaklari → **nom bo‘yicha** moslanadi.  
   - Aks holda → **avto-rig** (geometriya + skinning).  
5. **Skeletni moslashtirish** — bo‘g‘inlarni sudrang, kerakli suyaklarni yoqing/o‘chiring, **Qo‘llash**.  
6. **Test rejimi** — model + moslangan skelet birga.  
7. Playbar: play / pause, timeline, tezlik.  
8. Yuklab olish: **BVH** yoki **FBX**.

---

## Loyiha tuzilmasi

```text
MotionCaptureProject/
├── run_project.py          # Bitta buyruq bilan ishga tushirish
├── pipeline.py             # Video → poza → BVH → FBX
├── create_bvh_full.py      # Landmark → joint → BVH
├── bvh_to_fbx.py           # Blender skripti (BVH → FBX)
├── requirements.txt
├── .gitignore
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

---

## Texnologiyalar

### Backend

| Kutubxona | Vazifa |
|-----------|--------|
| OpenCV | Videoni freymlab o‘qish |
| MediaPipe | `PoseLandmarker` — 3D world landmarks |
| NumPy / SciPy | Koordinatalar, Savitzky–Golay filtr, Rotation |
| FastAPI + Uvicorn | HTTP API + static |
| Blender (tashqi) | Headless BVH → FBX |

### Frontend

| Texnologiya | Vazifa |
|-------------|--------|
| Three.js | 3D sahnа, shadow, materiallar |
| FBXLoader | Animatsiya va model yuklash |
| OrbitControls | Kamera |
| AnimationMixer | Playback |
| Vanilla JS (ES modules) | UI — framework yo‘q |

ML model: `pose_landmarker_heavy.task` (Heavy, float16) — birinchi ishga tushirishda avtomatik yuklanadi.

---

## Pipeline

### `pipeline.py`

| Funksiya | Vazifa |
|----------|--------|
| `video_to_pose3d` | MediaPipe VIDEO mode — `[F, 33, 3]` metrda |
| `pose3d_to_bvh` | Koordinata aylantirish, filtr, BVH |
| `bvh_to_fbx` | Blender subprocess |
| `run_pipeline` | To‘liq oqim + progress callback |
| `find_blender` | `tools/blender-*/blender` yoki `PATH` |

**Koordinatalar**

- MediaPipe: Y pastga, Z kameraga  
- BVH: Y tepaga, Z oldinga → `y *= -1`, `z *= -1`  
- Scale: m → sm (`SCALE = 100`), FBX da sm → m (`global_scale=0.01`)

**Silliqlashtirish:** `savgol_filter` (window 9, polyorder 2).

### `create_bvh_full.py`

- 33 landmark → 19 joint  
- Rest (T-poza) ga nisbatan lokal burilishlar  
- Euler **ZXY**  
- Root: oyoqlar yerga (`feet_y`)

### `bvh_to_fbx.py`

Bo‘sh sahnа → BVH import → faqat armature FBX (animatsiya bake, Unity uslubi).

### Skelet ierarxiyasi

```text
Hips
├── Spine → Chest → Neck → Head
│             ├── LeftShoulder → LeftElbow → LeftWrist
│             └── RightShoulder → RightElbow → RightWrist
├── LeftUpLeg → LeftKnee → LeftAnkle → LeftToe
└── RightUpLeg → RightKnee → RightAnkle → RightToe
```

Ta’rif: `JOINT_PARENT` / `JOINT_ORDER` — `rig.js`.

---

## Frontend: viewer va retarget

Asosiy fayllar: `app.js`, `rig.js`, `index.html`, `style.css`.

### Retarget

1. Har suyakning **rest world quaternion** i saqlanadi.  
2. Manba: `delta = currentWorld * restInv`.  
3. Target: `world = delta * targetRest` → parent local.  
4. Hips pozitsiyasi: `tgtHipsY / srcHipsY` scale.

### T-poza muammosi

Blender ba’zan rest ni birinchi freym (A-poza) qilib beradi. `buildSourceTPoseRest()` manba skeletini kanonik T-pozaga qayta quradi.

### Mixamo

`normBoneName()`: `mixamorig:Hips`, `mixamorig9Hips` → `hips` — ko‘pincha nom bo‘yicha moslanadi.

### Inson-ga o‘xshash cheklovlar

- **Hips:** faqat X (yonga); Y/Z rest da qotadi  
- **Hips / Spine / Chest:** pitch (X) rest da; roll/yaw ochiq  

Kod: `TORSO_JOINTS`, `applyRetarget()`.

---

## Avto-rig va skinning

Skeletsiz mesh uchun (`rig.js`):

1. `estimateMarkers` / `estimateJoints` — bounding box + antropometriya  
2. `buildRig` — `THREE.Bone` + `SkinnedMesh`  
3. Skinning: vertex → eng yaqin suyak segmentlari  

**Qattiq bog‘lanish** (rezina effekti emas):

- Asosan eng yaqin bitta suyak  
- Blend faqat juft suyaklar juda yaqin bo‘lsa (`HARD_RATIO ≈ 1.45`) — asosan bo‘g‘in atrofida  
- O‘chirilgan suyaklar → eng yaqin yoqilgan ota (`enAnc`)

---

## Skelet editori

- Rangli sharlar = bo‘g‘inlar (sudrash: raycast + drag plane)  
- Ota surilsa — bolalar ham  
- **Simmetriya**, **Avto joylash**, **Qo‘llash**  
- Saqlash: `localStorage` → `joints1:<fayl_nomi>`

### Default o‘chiq suyaklar

| Suyak | Sabab |
|-------|--------|
| `Neck`, `Head` | Shovqinli bo‘lishi mumkin |
| `LeftWrist`, `RightWrist` | Meshni haddan tortishi mumkin |
| `LeftAnkle`, `RightAnkle` | Tizza yetarli |

`Hips` o‘chirib bo‘lmaydi. Kulrang shar = o‘chirilgan.

### Test rejimi

Model + **moslangan target** skelet overlay (`depthTest: false`). Manba skeleti emas.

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

---

## Sozlash

**Skinning** — `webapp/static/rig.js`:

```js
const HARD_RATIO = 1.45;  // kichikroq = qattiqroq
const HARD_POW = 4;
```

**Default o‘chiq suyaklar** — `webapp/static/app.js`:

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

---

## Cheklovlar

- Bitta odam (MediaPipe Pose) — ko‘p odam / barmoqlar alohida track qilinmaydi.  
- Model taxminan **T-poza** va oldinga qaragan bo‘lsa avto-rig yaxshiroq.  
- Avto-rig professional weight paint o‘rnini to‘liq bosmaydi.  
- Blender bo‘lmasa FBX yo‘q (BVH mumkin).  

---

## Muammolar tarixi

| Muammo | Yechim |
|--------|--------|
| T-poza model qo‘llari A-poza videodan yuqori | `buildSourceTPoseRest` |
| Mixamo nomlari mos kelmasligi | `normBoneName` + `mixamorig\d*` |
| Brauzerda eski JS/CSS | FastAPI no-cache middleware |
| Test overlay o‘lchami | Overlay = target skelet |
| Mesh “rezina” | Qattiq skinning (`HARD_RATIO`) |
| Bel liqillashi | Hips Y/Z lock + torso pitch lock |

---

## Tezkor buyruqlar

```bash
# Loyihani ishga tushirish
python run_project.py

# Faqat dependency
pip install -r requirements.txt

# Serverni to‘g‘ridan-to‘g‘ri
uvicorn webapp.server:app --host 127.0.0.1 --port 8001
```

---

**Motion Capture Studio** — video → 3D odam animatsiyasi → modelga moslash uchun lokal toolchain.
