"""
Video -> 3D poza -> BVH -> FBX quvurining funksiyalari.
Veb-server (webapp/server.py) ham, terminal ham shu moduldan foydalanadi.
"""

import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
from scipy.signal import savgol_filter

from create_bvh_full import (
    SCALE,
    BVH_ORDER,
    joint_positions,
    compute_offsets,
    frame_rotations,
    euler_zxy,
    build_bvh,
)

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "models" / "pose_landmarker_heavy.task"


def find_blender():
    candidates = sorted((ROOT / "tools").glob("blender-*/blender"))
    if candidates:
        return str(candidates[0])
    # tizimga o'rnatilgan blenderni ham qidiramiz
    import shutil
    return shutil.which("blender")


def video_to_pose3d(video_path, progress_cb=None):
    """Videodan MediaPipe bilan 3D world landmarks oladi.
    Qaytaradi: (frames [F,33,3] metrlarda, fps)."""

    options = vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(MODEL_PATH)),
        running_mode=vision.RunningMode.VIDEO,
        min_pose_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    )

    cap = cv2.VideoCapture(str(video_path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    if fps <= 0:
        fps = 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1

    all_frames = []
    last_valid = None

    with vision.PoseLandmarker.create_from_options(options) as landmarker:
        frame_id = 0
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            timestamp_ms = int(frame_id * 1000 / fps)

            result = landmarker.detect_for_video(mp_image, timestamp_ms)

            if result.pose_world_landmarks:
                lms = result.pose_world_landmarks[0]
                pts = np.array([[lm.x, lm.y, lm.z] for lm in lms], dtype=np.float32)
                last_valid = pts
            elif last_valid is not None:
                pts = last_valid.copy()
            else:
                frame_id += 1
                continue

            all_frames.append(pts)
            frame_id += 1

            if progress_cb and frame_id % 10 == 0:
                progress_cb(frame_id, total)

    cap.release()

    if not all_frames:
        raise RuntimeError("Videoda odam aniqlanmadi")

    return np.stack(all_frames), fps


def pose3d_to_bvh(frames, fps, bvh_path):
    """3D pozalardan to'liq BVH fayl yasaydi."""

    # MediaPipe: y pastga, z kameraga. BVH: y tepaga, z oldinga
    converted = frames.copy()
    converted[:, :, 1] *= -1
    converted[:, :, 2] *= -1

    if converted.shape[0] >= 9:
        converted = savgol_filter(converted, window_length=9, polyorder=2, axis=0)

    converted = converted * SCALE

    all_joints = [joint_positions(f) for f in converted]
    offsets = compute_offsets(all_joints)

    motion_lines = []
    for jp in all_joints:
        locals_ = frame_rotations(jp)

        feet_y = min(jp["LeftToe"][1], jp["RightToe"][1],
                     jp["LeftAnkle"][1], jp["RightAnkle"][1])
        root_pos = jp["Hips"].copy()
        root_pos[1] = jp["Hips"][1] - feet_y

        vals = [root_pos[0], root_pos[1], root_pos[2]]
        for joint in BVH_ORDER:
            z, x, y = euler_zxy(locals_[joint])
            vals.extend([z, x, y])
        motion_lines.append(" ".join(f"{v:.4f}" for v in vals))

    bvh = build_bvh(offsets, motion_lines, fps)
    Path(bvh_path).write_text(bvh)
    return len(motion_lines)


def bvh_to_fbx(bvh_path, fbx_path):
    """Blender orqali BVH ni Unity ga mos FBX ga aylantiradi."""
    blender = find_blender()
    if not blender:
        raise RuntimeError(
            "Blender topilmadi. tools/ papkasiga portable Blender qo'ying "
            "yoki tizimga o'rnating."
        )

    result = subprocess.run(
        [blender, "--background", "--python", str(ROOT / "bvh_to_fbx.py"),
         "--", str(bvh_path), str(fbx_path)],
        capture_output=True, text=True, timeout=600,
    )
    if result.returncode != 0 or not Path(fbx_path).exists():
        raise RuntimeError(f"Blender xatosi:\n{result.stdout[-2000:]}\n{result.stderr[-2000:]}")


def run_pipeline(video_path, out_dir, progress_cb=None):
    """To'liq quvur. progress_cb(stage, percent) chaqiriladi.
    Qaytaradi: {"bvh": path, "fbx": path, "frames": n, "fps": fps}"""

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    def pose_progress(done, total):
        if progress_cb:
            progress_cb("pose", min(99, int(done / total * 100)))

    if progress_cb:
        progress_cb("pose", 0)
    frames, fps = video_to_pose3d(video_path, pose_progress)

    if progress_cb:
        progress_cb("bvh", 0)
    bvh_path = out_dir / "animation.bvh"
    n_frames = pose3d_to_bvh(frames, fps, bvh_path)

    if progress_cb:
        progress_cb("fbx", 0)
    fbx_path = out_dir / "animation.fbx"
    bvh_to_fbx(bvh_path, fbx_path)

    if progress_cb:
        progress_cb("done", 100)

    return {"bvh": str(bvh_path), "fbx": str(fbx_path),
            "frames": n_frames, "fps": fps}


if __name__ == "__main__":
    video = sys.argv[1] if len(sys.argv) > 1 else "videos/Human.mp4"
    info = run_pipeline(video, "outputs", lambda s, p: print(f"[{s}] {p}%"))
    print(info)
