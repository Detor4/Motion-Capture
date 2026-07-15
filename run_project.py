"""
Loyihani bitta buyruq bilan ishga tushirish:

    python run_project.py

Nima qiladi:
  1. Kerakli Python kutubxonalarini tekshiradi (yo'q bo'lsa o'rnatadi)
  2. MediaPipe pose modelini tekshiradi (yo'q bo'lsa yuklab oladi)
  3. Blender mavjudligini tekshiradi
  4. Veb-serverni ishga tushiradi va brauzerni ochadi
"""

import importlib.util
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8001

MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
    "pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task"
)
MODEL_PATH = ROOT / "models" / "pose_landmarker_heavy.task"

REQUIRED = {
    "cv2": "opencv-python",
    "mediapipe": "mediapipe",
    "numpy": "numpy",
    "scipy": "scipy",
    "fastapi": "fastapi",
    "uvicorn": "uvicorn[standard]",
    "multipart": "python-multipart",
}


def check_deps():
    missing = [pkg for mod, pkg in REQUIRED.items()
               if importlib.util.find_spec(mod) is None]
    if missing:
        print(f"[1/4] Kutubxonalar o'rnatilmoqda: {', '.join(missing)}")
        # virtualenv ichida --user ishlamaydi
        in_venv = sys.prefix != getattr(sys, "base_prefix", sys.prefix)
        cmd = [sys.executable, "-m", "pip", "install"]
        if not in_venv:
            cmd.append("--user")
        subprocess.check_call(cmd + missing)
    else:
        print("[1/4] Kutubxonalar: OK")


def check_model():
    if MODEL_PATH.exists() and MODEL_PATH.stat().st_size > 1_000_000:
        print("[2/4] MediaPipe modeli: OK")
        return
    print("[2/4] MediaPipe modeli yuklab olinmoqda (~30 MB)...")
    MODEL_PATH.parent.mkdir(exist_ok=True)
    urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    print("      Yuklandi:", MODEL_PATH)


def check_blender():
    sys.path.insert(0, str(ROOT))
    from pipeline import find_blender
    blender = find_blender()
    if blender:
        print(f"[3/4] Blender: OK ({blender})")
    else:
        print("[3/4] DIQQAT: Blender topilmadi!")
        print("      FBX eksport ishlamaydi. Portable Blender yuklab oling:")
        print("      https://www.blender.org/download/ -> tools/ papkasiga oching")


def open_browser():
    time.sleep(1.5)
    webbrowser.open(f"http://{HOST}:{PORT}")


def main():
    print("=" * 52)
    print("  Motion Capture Studio")
    print("=" * 52)

    check_deps()
    check_model()
    check_blender()

    print(f"[4/4] Server ishga tushmoqda: http://{HOST}:{PORT}")
    print("      To'xtatish uchun: Ctrl+C")
    print("=" * 52)

    threading.Thread(target=open_browser, daemon=True).start()

    import uvicorn
    uvicorn.run("webapp.server:app", host=HOST, port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
