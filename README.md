# Motion Capture Studio

Videodagi odam harakatini **3D skelet animatsiyasiga** aylantirib, uni o‘zingiz yuklagan **3D modelga** (FBX) retarget qiladigan web ilova.

Oddiy oqim:

```
Video  →  MediaPipe (3D poza)  →  BVH  →  Blender (FBX)  →  Brauzer (Three.js)
                                                              ↓
                                                     Modelga retarget + skinning
```

---

## Mundarija

1. [Nima qiladi](#1-nima-qiladi)
2. [Texnologiyalar](#2-texnologiyalar)
3. [Loyiha tuzilmasi](#3-loyiha-tuzilmasi)
4. [O‘rnatish va ishga tushirish](#4-ornatish-va-ishga-tushirish)
5. [Foydalanish (foydalanuvchi oqimi)](#5-foydalanish-foydalanuvchi-oqimi)
6. [Backend quvuri (pipeline)](#6-backend-quvuri-pipeline)
7. [Frontend: 3D viewer va retarget](#7-frontend-3d-viewer-va-retarget)
8. [Avto-rig va skinning](#8-avto-rig-va-skinning)
9. [Skeletni moslashtirish (editor)](#9-skeletni-moslashtirish-editor)
10. [Suyaklarni yoqish / o‘chirish](#10-suyaklarni-yoqish--ochirish)
11. [Inson-ga o‘xshash tana cheklovlari](#11-inson-ga-oxshash-tana-cheklovlari)
12. [Test rejimi](#12-test-rejimi)
13. [API](#13-api)
14. [Skelet ierarxiyasi](#14-skelet-ierarxiyasi)
15. [Muammolar va yechimlar (tarix)](#15-muammolar-va-yechimlar-tarix)
16. [Sozlash](#16-sozlash)

---

## 1. Nima qiladi

| Bosqich | Natija |
|--------|--------|
| Videoni yuklash | MP4 / MOV / AVI / MKV / WEBM |
| Poza aniqlash | Har freymda 33 ta MediaPipe 3D landmark |
| BVH yasash | To‘liq skelet hierarchiyasi + Euler burilishlari |
| FBX eksport | Blender orqali Unity uslubidagi armature |
| 3D model | FBX model yuklash (Mixamo yoki skeletsiz mesh) |
| Retarget | Video animatsiyasini model suyaklariga o‘tkazish |
| Avto-rig | Skeletsiz mesh uchun skelet + distance-based skinning |
| Editor | Bo‘g‘inlarni sudrab modelga moslash |
| Test mode | Model ustida skelet overlay |

Natijani brauzerda ko‘rish, **BVH** yoki **FBX** sifatida yuklab olish mumkin.

---

## 2. Texnologiyalar

### Backend (Python)

| Kutubxona | Vazifa |
|-----------|--------|
| **OpenCV** (`opencv-python`) | Videoni freymlab o‘qish |
| **MediaPipe** | `PoseLandmarker` — 3D world landmarks |
| **NumPy** | Massivlar, koordinata aylantirish |
| **SciPy** | Savitzky–Golay filtr (jitter kamaytirish), Rotation |
| **FastAPI** | HTTP API + static fayllar |
| **Uvicorn** | ASGI server |
| **python-multipart** | Video upload |
| **Blender** (tashqi) | Headless BVH → FBX eksport |

### Frontend (brauzer)

| Texnologiya | Vazifa |
|-------------|--------|
| **Three.js** (vendor) | 3D sahnа, materiallar, shadow |
| **FBXLoader** | Animatsiya va model FBX yuklash |
| **OrbitControls** | Kamerani aylantirish / zoom |
| **AnimationMixer** | Animatsiya playback |
| Vanila JS (ES modules) | UI, retarget, editor — framework yo‘q |

### ML model

- `models/pose_landmarker_heavy.task` — MediaPipe Pose Landmarker (Heavy, float16)
- Birinchi ishga tushirishda `run_project.py` avtomatik yuklab oladi (~30 MB)

---

## 3. Loyiha tuzilmasi

```
MotionCaptureProject/
├── run_project.py          # Bitta buyruq bilan ishga tushirish
├── pipeline.py             # Video → poza → BVH → FBX
├── create_bvh_full.py      # Landmark → joint → BVH hierarchy/motion
├── bvh_to_fbx.py           # Blender skripti (BVH import + FBX export)
├── requirements.txt
├── README.md
├── models/
│   └── pose_landmarker_heavy.task
├── tools/
│   └── blender-4.x.../     # Portable Blender (ixtiyoriy, lekin FBX uchun kerak)
├── videos/                 # Namuna videolar
├── outputs/                # CLI/test chiqishlari
└── webapp/
    ├── server.py           # FastAPI: /api/process, job status, download
    ├── jobs/               # Har bir job uchun input + animation.bvh/fbx
    └── static/
        ├── index.html      # UI
        ├── style.css
        ├── app.js          # Viewer, upload, retarget, editor, test mode
        ├── rig.js          # Bone match, estimate, buildRig (skinning)
        └── vendor/three/   # Three.js + OrbitControls + FBXLoader
```

---

## 4. O‘rnatish va ishga tushirish

### Talablar

- Python 3.10+ (tizim Python tavsiya etiladi)
- Internet (birinchi marta MediaPipe model va pip paketlar uchun)
- Blender 4.x — `tools/` ichida portable yoki `PATH` da `blender`

### Ishga tushirish

```bash
cd MotionCaptureProject
python run_project.py
```

Skript quyidagilarni qiladi:

1. Kerakli pip paketlarni tekshiradi / o‘rnatadi  
2. MediaPipe modelini tekshiradi / yuklaydi  
3. Blender topilishini tekshiradi  
4. `http://127.0.0.1:8001` da server ochadi va brauzerni ishga tushiradi  

To‘xtatish: `Ctrl+C`.

### Eslatma (virtualenv)

Agar `mlvenv` yoki boshqa venv ochiq bo‘lsa va unda `opencv` / `mediapipe` yo‘q bo‘lsa, server ishlamasligi mumkin. Shunda:

```bash
deactivate
/usr/bin/python run_project.py
```

yoki venv ichiga `requirements.txt` ni o‘rnating:

```bash
pip install -r requirements.txt
python run_project.py
```

### Blender

Agar Blender topilmasa, BVH yasaladi, lekin FBX eksport ishlamaydi. Portable Blender ni [blender.org](https://www.blender.org/download/) dan yuklab `tools/` papkasiga oching (masalan `tools/blender-4.2.9-linux-x64/`).

---

## 5. Foydalanish (foydalanuvchi oqimi)

1. **Video** ni sidebar ga drag-and-drop qiling yoki tanlang.  
2. **Animatsiya yaratish** — backend quvuri ishlaydi (progress bar).  
3. Natija 3D viewerdа skelet animatsiyasi sifatida ko‘rinadi.  
4. Ixtiyoriy: **3D model (FBX)** yuklang.  
   - Agar modelda Mixamo/UE/Rigify uslubidagi suyaklar bo‘lsa — **nom bo‘yicha** moslanadi.  
   - Aks holda — **avto-rig**: geometriyadan skelet + mesh skinning.  
5. **Skeletni moslashtirish** — bo‘g‘inlarni sudrab modelga to‘g‘rilang, kerakli suyaklarni yoqing/o‘chiring, **Qo‘llash**.  
6. **Test rejimi** (tepa o‘ng) — model + siz moslagan skelet birga ko‘rinadi.  
7. Playbar: play/pause, timeline, tezlik.  
8. Yuklab olish: **BVH** yoki **FBX**.

---

## 6. Backend quvuri (pipeline)

### `pipeline.py`

| Funksiya | Vazifa |
|----------|--------|
| `video_to_pose3d` | MediaPipe VIDEO mode — `[F, 33, 3]` metrda |
| `pose3d_to_bvh` | Koordinata aylantirish, filtr, BVH yozish |
| `bvh_to_fbx` | Blender subprocess |
| `run_pipeline` | To‘liq oqim + progress callback |
| `find_blender` | `tools/blender-*/blender` yoki `PATH` |

**Koordinatalar:**

- MediaPipe: Y pastga, Z kameraga  
- BVH: Y tepaga, Z oldinga → `y *= -1`, `z *= -1`  
- Scale: metr → santimetr (`SCALE = 100`), FBX eksportida sm → m (`global_scale=0.01`)

**Silliqlashtirish:** `savgol_filter` (window 9, polyorder 2) — landmark jitter kamayadi.

### `create_bvh_full.py`

- 33 landmark → 19 joint (`Hips`, `Spine`, `Chest`, qo‘llar, oyoqlar, …)  
- Rest (T-poza) yo‘nalishlariga nisbatan lokal burilishlar  
- Euler **ZXY** tartibi  
- Root pozitsiyasi: oyoqlar yerga tegib tursin deb `feet_y` ga bog‘lanadi  

### `bvh_to_fbx.py` (Blender)

- Bo‘sh sahnа  
- BVH import (`axis_forward=-Z`, `axis_up=Y`)  
- FAQAT armature FBX eksport, animatsiya bake, Unity uslubi  

### `webapp/server.py`

- Video upload → `jobs/<job_id>/`  
- Fon thread da `run_pipeline`  
- Progress poll (`stage`, `percent`)  
- Natija: `animation.bvh`, `animation.fbx`  
- **No-cache** middleware — `app.js` / `style.css` brauzerda eski versiyada qolib ketmasin  

---

## 7. Frontend: 3D viewer va retarget

### Asosiy fayllar

- `static/app.js` — sahna, yuklash, playback, retarget, skeleton editor, test mode  
- `static/rig.js` — bone matching, marker estimate, `buildRig`  
- `static/index.html` + `style.css` — UI  

### Retarget printsipi

Video skeleti (`srcRoot`) va model skeleti (`target`) uchun:

1. Har bir suyakning **rest world quaternion** i saqlanadi.  
2. Animatsiyada manba suyak: `delta = currentWorld * restInv`.  
3. Target: `world = delta * targetRest`, keyin parent local ga aylantiriladi.  
4. Hips **pozitsiyasi** scale ratio bilan moslanadi (`tgtHipsY / srcHipsY`).

### T-poza muammosi (manba FBX)

Blender FBX export ba’zan rest pozani animatsiyaning birinchi freymi (A-poza) sifatida beradi. Frontendda `buildSourceTPoseRest()` manba skeletini **kanonik T-pozaga** qayta quradi — shunda T-poza model qo‘llari A-poza videodan noto‘g‘ri yuqoriga ko‘tarilib ketmaydi.

### Mixamo bone nomlari

`normBoneName()` prefixlarni tozalaydi:

- `mixamorig:Hips`, `mixamorig9Hips` → `hips`  

Shuning uchun Mixamo modellari ko‘pincha **nom bo‘yicha** moslanadi, avto-rig shart emas.

---

## 8. Avto-rig va skinning (`rig.js`)

Skeletsiz (yoki moslanmagan) mesh uchun:

1. **`estimateMarkers` / `estimateJoints`** — bounding box + antropometriya bo‘yicha bo‘g‘in taxmini.  
2. **`buildRig`** — `THREE.Bone` ierarxiyasi + har meshdan `SkinnedMesh`.  
3. **Skinning:** har vertex eng yaqin suyak **segmentlariga** masofa bo‘yicha bog‘lanadi.

### Qattiq bog‘lanish (elastik “rezina” muammosi)

Eski usul: 4 ta yaqin suyakka `1/d⁴` — butun tana cho‘zilib ketardi.

Yangi usul:

- Vertex asosan **eng yaqin bitta** suyakka  
- Blend faqat boshqa suyak masofa jihatdan juda yaqin bo‘lsa (`HARD_RATIO ≈ 1.45`) — ya’ni asosan **bo‘g‘in** atrofida  
- Natija: tana qattiqroq, faqat bo‘g‘inlarda biroz cho‘zilish  

O‘chirilgan suyaklar segment indeksida **eng yaqin yoqilgan ota** ga yoziladi (`enAnc`).

---

## 9. Skeletni moslashtirish (editor)

Sidebar: **Skeletni moslashtirish**.

- 3D da rangli sharlar = bo‘g‘inlar  
- Sudrash: raycast + kamera tekisligi (drag plane)  
- Ota bo‘g‘in surilsa — bolalar ham suriladi  
- **Simmetriya** — chap/o‘ng birga  
- **Avto joylash** — taxminni qayta hisoblash  
- **Qo‘llash** — `localStorage` ga saqlash + `buildAutoRig()`  

Saqlash kaliti: `joints1:<fayl_nomi>` (pozitsiyalar + `_enabled` holati).

Tahrir paytida animatsiya skeleti yashirinadi, model T-poza (rest) da ko‘rinadi.

---

## 10. Suyaklarni yoqish / o‘chirish

Editor panelida tanlangan bo‘g‘in uchun:

> **Bu suyakni hisobga olish**

### Standart holatda o‘CHIQ

| Suyak | Sabab (oddiy) |
|-------|----------------|
| `Neck`, `Head` | Bosh/bo‘yin shovqinli bo‘lishi mumkin |
| `LeftWrist`, `RightWrist` | Kaftlar meshni haddan tashqari tortishi mumkin |
| `LeftAnkle`, `RightAnkle` | To‘piqlar — oyoq terminali; ota (tizza) yetarli |

Kulrang kichik shar = o‘chirilgan. Qo‘lda yoqish mumkin.

O‘chirilgan suyak:

- Skinningda ota bilan qattiq birga  
- Retargetda animatsiya qabul qilmaydi  
- Test overlay da ham chiqmasligi mumkin  

`Hips` ni o‘chirib bo‘lmaydi (root).

---

## 11. Inson-ga o‘xshash tana cheklovlari

Animatsiya odamlarga mo‘ljallangan. Retargetda **chanoq / bel / ko‘krak** maxsus:

### Hips pozitsiyasi

- Faqat **yonga (X)** siljiydi  
- **Tepa–past (Y)** va **oldinga–orqaga (Z)** rest pozada qotadi  
- Bel “liqillab” yuqoriga-pastga suzmaydi  

### Hips / Spine / Chest rotatsiya

- World Euler `YXZ` da **pitch (X)** rest qiymatida ushlanadi  
- Yonaga egilish (roll) va burilish (yaw) qoladi  
- Oldinga–orqaga egilib ketmaydi  

Kod: `TORSO_JOINTS`, `applyRetarget()` ichida.

---

## 12. Test rejimi

Viewer tepa o‘ng burchakdagi switch (model yuklangach).

- Model + **siz moslagan target skelet** overlay  
- Manba (video) skeleti emas — shuning uchun o‘lchamlar editor dagi bilan bir xil  
- Overlay `depthTest: false`, `renderOrder` baland — model ustida ko‘rinadi  

---

## 13. API

Base URL: `http://127.0.0.1:8001`

| Method | Path | Tavsif |
|--------|------|--------|
| `POST` | `/api/process` | `multipart/form-data` — maydon `video` |
| `GET` | `/api/jobs/{job_id}` | `{ stage, percent, error, result }` |
| `GET` | `/api/jobs/{job_id}/animation.fbx` | FBX yuklab olish |
| `GET` | `/api/jobs/{job_id}/animation.bvh` | BVH yuklab olish |
| `GET` | `/` | Static UI |

`stage` misollari: `queued`, poza ishlash jarayoni, `done`, `error`.

---

## 14. Skelet ierarxiyasi

Frontend va BVH bir xil joint to‘plami:

```
Hips
├── Spine → Chest → Neck → Head
│             ├── LeftShoulder → LeftElbow → LeftWrist
│             └── RightShoulder → RightElbow → RightWrist
├── LeftUpLeg → LeftKnee → LeftAnkle → LeftToe
└── RightUpLeg → RightKnee → RightAnkle → RightToe
```

Ta’rif: `JOINT_PARENT` / `JOINT_ORDER` — `rig.js` da.

---

## 15. Muammolar va yechimlar (tarix)

Loyiha ustida qilingan asosiy tuzatishlar:

| Muammo | Yechim |
|--------|--------|
| T-poza model qo‘llari A-poza videodan yuqori | `buildSourceTPoseRest` — manba uchun sintetik T-poza rest |
| Mixamo nomlari mos kelmasligi | `normBoneName` da `mixamorig\d*` regex |
| O‘zgarishlar brauzerda ko‘rinmasligi | FastAPI no-cache middleware; venv da dependency yo‘qligi |
| Test mode skeleti editordan kattaroq | Overlay = **target** skelet, manba emas |
| Mesh “rezinaga” tortilishi | Qattiq skinning (`HARD_RATIO` / eng yaqin suyak) |
| Keraksiz terminal suyaklar | Default disabled: neck, head, wrists, ankles |
| Bel liqillashi / oldinga egilish | Hips Y/Z lock + torso pitch lock |

---

## 16. Sozlash

### Skinning qattiqligi — `rig.js`

```js
const HARD_RATIO = 1.45;  // kichikroq = qattiqroq
const HARD_POW = 4;
```

### Default o‘chiq suyaklar — `app.js`

```js
const DEFAULT_DISABLED = [
  "Neck", "Head", "LeftWrist", "RightWrist", "LeftAnkle", "RightAnkle",
];
```

### Server port — `run_project.py`

```python
HOST = "127.0.0.1"
PORT = 8001
```

### localStorage

Eski moslashmalarni tozalash (brauzer konsoli):

```js
Object.keys(localStorage).filter(k => k.startsWith("joints1:")).forEach(k => localStorage.removeItem(k));
```

---

## Qisqa cheklovlar

- Bitta odam (MediaPipe Pose) — ko‘p odam / qo‘l barmoqlari alohida track qilinmaydi.  
- Model taxminan **T-poza** va oldinga qaragan bo‘lishi avto-rig uchun yaxshiroq.  
- Avto-rig professional weight paint o‘rnini bosmaydi — murakkab meshda editor + disabled suyaklar yordam beradi.  
- Blender bo‘lmasa FBX yo‘q (BVH bo‘lishi mumkin, lekin viewer asosan FBX kutadi).  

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
# Motion-Capture
