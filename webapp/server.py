"""
Motion Capture veb-serveri.
Ishga tushirish:  python run_project.py   (yoki: uvicorn webapp.server:app)
"""

import shutil
import sys
import threading
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from pipeline import run_pipeline  # noqa: E402

JOBS_DIR = Path(__file__).resolve().parent / "jobs"
JOBS_DIR.mkdir(exist_ok=True)

app = FastAPI(title="Motion Capture Studio")


# Brauzer statik fayllarni (app.js, style.css, ...) kesh qilmasin —
# aks holda kodni o'zgartirsangiz ham eski versiya ko'rinaveradi.
@app.middleware("http")
async def no_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

# job_id -> {"stage": str, "percent": int, "error": str|None, "result": dict|None}
JOBS = {}
JOBS_LOCK = threading.Lock()

ALLOWED_VIDEO = {".mp4", ".mov", ".avi", ".mkv", ".webm"}


def _process(job_id: str, video_path: Path):
    def progress(stage, percent):
        with JOBS_LOCK:
            JOBS[job_id]["stage"] = stage
            JOBS[job_id]["percent"] = percent

    try:
        result = run_pipeline(video_path, video_path.parent, progress)
        with JOBS_LOCK:
            JOBS[job_id]["result"] = {"frames": result["frames"], "fps": result["fps"]}
            JOBS[job_id]["stage"] = "done"
            JOBS[job_id]["percent"] = 100
    except Exception as e:
        with JOBS_LOCK:
            JOBS[job_id]["stage"] = "error"
            JOBS[job_id]["error"] = str(e)


@app.post("/api/process")
async def process_video(video: UploadFile = File(...)):
    suffix = Path(video.filename or "video.mp4").suffix.lower()
    if suffix not in ALLOWED_VIDEO:
        raise HTTPException(400, f"Qo'llab-quvvatlanmaydigan format: {suffix}")

    job_id = uuid.uuid4().hex[:12]
    job_dir = JOBS_DIR / job_id
    job_dir.mkdir(parents=True)

    video_path = job_dir / f"input{suffix}"
    with open(video_path, "wb") as f:
        shutil.copyfileobj(video.file, f)

    with JOBS_LOCK:
        JOBS[job_id] = {"stage": "queued", "percent": 0, "error": None,
                        "result": None, "created": time.time()}

    threading.Thread(target=_process, args=(job_id, video_path), daemon=True).start()
    return {"job_id": job_id}


@app.get("/api/jobs/{job_id}")
def job_status(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(404, "Job topilmadi")
        return {k: job[k] for k in ("stage", "percent", "error", "result")}


def _job_file(job_id: str, filename: str) -> Path:
    path = JOBS_DIR / job_id / filename
    if not path.exists():
        raise HTTPException(404, "Fayl hali tayyor emas")
    return path


@app.get("/api/jobs/{job_id}/animation.fbx")
def download_fbx(job_id: str):
    return FileResponse(_job_file(job_id, "animation.fbx"),
                        media_type="application/octet-stream",
                        filename="animation.fbx")


@app.get("/api/jobs/{job_id}/animation.bvh")
def download_bvh(job_id: str):
    return FileResponse(_job_file(job_id, "animation.bvh"),
                        media_type="text/plain",
                        filename="animation.bvh")


app.mount("/", StaticFiles(directory=Path(__file__).resolve().parent / "static",
                           html=True), name="static")
