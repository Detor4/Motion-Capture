"""
outputs/pose3d.npy (MediaPipe 33 ta 3D nuqta) dan to'liq BVH animatsiya yasaydi.
Natija: outputs/animation.bvh

Usul:
  1. Har bir freymda skelet bo'g'inlari (joint) pozitsiyalari hisoblanadi.
  2. Rest-pozadan (T-poza) haqiqiy pozagacha bo'lgan burilishlar topiladi.
  3. Burilishlar lokal (ota bo'g'inga nisbatan) Euler ZXY burchaklariga aylantiriladi.
"""

import numpy as np
from scipy.signal import savgol_filter
from scipy.spatial.transform import Rotation as R

# ---------- MediaPipe landmark indekslari ----------
LM = {
    "nose": 0,
    "l_ear": 7, "r_ear": 8,
    "l_shoulder": 11, "r_shoulder": 12,
    "l_elbow": 13, "r_elbow": 14,
    "l_wrist": 15, "r_wrist": 16,
    "l_hip": 23, "r_hip": 24,
    "l_knee": 25, "r_knee": 26,
    "l_ankle": 27, "r_ankle": 28,
    "l_toe": 31, "r_toe": 32,
}

SCALE = 100.0  # metr -> santimetr


def load_data():
    data = np.load("outputs/pose3d.npy")  # [F, 33, 3]
    fps = float(np.load("outputs/video_fps.npy")[0])
    # MediaPipe: y pastga, z kameraga. BVH: y tepaga, z oldinga
    converted = data.copy()
    converted[:, :, 1] *= -1
    converted[:, :, 2] *= -1

    # Titrashni (jitter) kamaytirish uchun vaqt bo'yicha tekislash
    if converted.shape[0] >= 9:
        converted = savgol_filter(converted, window_length=9, polyorder=2, axis=0)

    return converted * SCALE, fps


def joint_positions(pts):
    """Bitta freym (33x3) dan skelet bo'g'inlari pozitsiyalarini hisoblaydi."""
    p = {name: pts[idx] for name, idx in LM.items()}

    hips = (p["l_hip"] + p["r_hip"]) / 2
    chest = (p["l_shoulder"] + p["r_shoulder"]) / 2
    spine = (hips + chest) / 2
    head = (p["l_ear"] + p["r_ear"]) / 2
    neck = chest + 0.3 * (head - chest)

    return {
        "Hips": hips,
        "Spine": spine,
        "Chest": chest,
        "Neck": neck,
        "Head": head,
        "LeftShoulder": p["l_shoulder"],
        "LeftElbow": p["l_elbow"],
        "LeftWrist": p["l_wrist"],
        "RightShoulder": p["r_shoulder"],
        "RightElbow": p["r_elbow"],
        "RightWrist": p["r_wrist"],
        "LeftUpLeg": p["l_hip"],
        "LeftKnee": p["l_knee"],
        "LeftAnkle": p["l_ankle"],
        "LeftToe": p["l_toe"],
        "RightUpLeg": p["r_hip"],
        "RightKnee": p["r_knee"],
        "RightAnkle": p["r_ankle"],
        "RightToe": p["r_toe"],
    }


# ---------- Skelet ierarxiyasi ----------
# joint: (ota, rest-pozadagi yo'nalish)
# Rest poza = T-poza: qo'llar yon tomonga (X o'qi), oyoqlar pastga (-Y)
HIERARCHY = {
    "Hips":          (None,      None),
    "Spine":         ("Hips",    np.array([0.0, 1.0, 0.0])),
    "Chest":         ("Spine",   np.array([0.0, 1.0, 0.0])),
    "Neck":          ("Chest",   np.array([0.0, 1.0, 0.0])),
    "Head":          ("Neck",    np.array([0.0, 1.0, 0.0])),
    "LeftShoulder":  ("Chest",   np.array([1.0, 0.0, 0.0])),
    "LeftElbow":     ("LeftShoulder", np.array([1.0, 0.0, 0.0])),
    "LeftWrist":     ("LeftElbow",    np.array([1.0, 0.0, 0.0])),
    "RightShoulder": ("Chest",   np.array([-1.0, 0.0, 0.0])),
    "RightElbow":    ("RightShoulder", np.array([-1.0, 0.0, 0.0])),
    "RightWrist":    ("RightElbow",    np.array([-1.0, 0.0, 0.0])),
    "LeftUpLeg":     ("Hips",    np.array([1.0, 0.0, 0.0])),
    "LeftKnee":      ("LeftUpLeg",  np.array([0.0, -1.0, 0.0])),
    "LeftAnkle":     ("LeftKnee",   np.array([0.0, -1.0, 0.0])),
    "LeftToe":       ("LeftAnkle",  np.array([0.0, 0.0, 1.0])),
    "RightUpLeg":    ("Hips",    np.array([-1.0, 0.0, 0.0])),
    "RightKnee":     ("RightUpLeg", np.array([0.0, -1.0, 0.0])),
    "RightAnkle":    ("RightKnee",  np.array([0.0, -1.0, 0.0])),
    "RightToe":      ("RightAnkle", np.array([0.0, 0.0, 1.0])),
}

# Burchak hisoblanadigan bo'g'inlar: joint -> (bola, rest yo'nalish)
CHILD_OF = {
    "Hips": ("Spine", HIERARCHY["Spine"][1]),
    "Spine": ("Chest", HIERARCHY["Chest"][1]),
    "Chest": ("Neck", HIERARCHY["Neck"][1]),
    "Neck": ("Head", HIERARCHY["Head"][1]),
    "LeftShoulder": ("LeftElbow", HIERARCHY["LeftElbow"][1]),
    "LeftElbow": ("LeftWrist", HIERARCHY["LeftWrist"][1]),
    "RightShoulder": ("RightElbow", HIERARCHY["RightElbow"][1]),
    "RightElbow": ("RightWrist", HIERARCHY["RightWrist"][1]),
    "LeftUpLeg": ("LeftKnee", HIERARCHY["LeftKnee"][1]),
    "LeftKnee": ("LeftAnkle", HIERARCHY["LeftAnkle"][1]),
    "LeftAnkle": ("LeftToe", HIERARCHY["LeftToe"][1]),
    "RightUpLeg": ("RightKnee", HIERARCHY["RightKnee"][1]),
    "RightKnee": ("RightAnkle", HIERARCHY["RightAnkle"][1]),
    "RightAnkle": ("RightToe", HIERARCHY["RightToe"][1]),
}

# BVH da yozilish tartibi (ichma-ich tuzilishga mos)
BVH_ORDER = [
    "Hips", "Spine", "Chest", "Neck", "Head",
    "LeftShoulder", "LeftElbow", "LeftWrist",
    "RightShoulder", "RightElbow", "RightWrist",
    "LeftUpLeg", "LeftKnee", "LeftAnkle", "LeftToe",
    "RightUpLeg", "RightKnee", "RightAnkle", "RightToe",
]


def normalize(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-8 else v


def shortest_arc(a, b):
    """a vektorni b ga buradigan eng qisqa rotatsiya."""
    a, b = normalize(a), normalize(b)
    dot = np.clip(np.dot(a, b), -1.0, 1.0)
    if dot > 0.999999:
        return R.identity()
    if dot < -0.999999:
        # 180 gradus: ixtiyoriy perpendikulyar o'q
        axis = np.cross(a, np.array([1.0, 0.0, 0.0]))
        if np.linalg.norm(axis) < 1e-6:
            axis = np.cross(a, np.array([0.0, 1.0, 0.0]))
        return R.from_rotvec(np.pi * normalize(axis))
    axis = normalize(np.cross(a, b))
    angle = np.arccos(dot)
    return R.from_rotvec(angle * axis)


def triad_rotation(x_dir, up_hint):
    """X o'qi va taxminiy yuqori yo'nalishdan to'liq rotatsiya matritsasi."""
    x = normalize(x_dir)
    z = normalize(np.cross(x, normalize(up_hint)))
    y = normalize(np.cross(z, x))
    m = np.column_stack([x, y, z])
    return R.from_matrix(m)


def compute_offsets(all_joints):
    """Barcha freymlar bo'yicha o'rtacha suyak uzunliklaridan rest-poza offsetlari."""
    lengths = {}
    for joint, (parent, rest_dir) in HIERARCHY.items():
        if parent is None:
            continue
        d = [np.linalg.norm(f[joint] - f[parent]) for f in all_joints]
        lengths[joint] = float(np.mean(d))
    offsets = {"Hips": np.zeros(3)}
    for joint, (parent, rest_dir) in HIERARCHY.items():
        if parent is None:
            continue
        offsets[joint] = rest_dir * lengths[joint]
    return offsets


def frame_rotations(jp):
    """Bitta freym uchun har bir bo'g'inning lokal rotatsiyasi."""
    globals_ = {}

    # Hips: to'liq orientatsiya (chanoq)
    x_dir = jp["LeftUpLeg"] - jp["RightUpLeg"]
    up = jp["Chest"] - jp["Hips"]
    globals_["Hips"] = triad_rotation(x_dir, up)

    locals_ = {"Hips": globals_["Hips"]}

    for joint in BVH_ORDER[1:]:
        parent = HIERARCHY[joint][0]
        pg = globals_[parent]

        if joint == "Chest":
            # ko'krak: yelka chizig'i bo'yicha to'liq orientatsiya
            x_dir = jp["LeftShoulder"] - jp["RightShoulder"]
            up = jp["Neck"] - jp["Spine"]
            g = triad_rotation(x_dir, up)
        elif joint in CHILD_OF:
            child, rest_dir = CHILD_OF[joint]
            cur_dir_world = jp[child] - jp[joint]
            cur_dir_parent = pg.inv().apply(cur_dir_world)
            local = shortest_arc(rest_dir, cur_dir_parent)
            g = pg * local
        else:
            # uchki bo'g'inlar (Head, Wrist, Toe) — rotatsiyasiz
            g = pg

        globals_[joint] = g
        locals_[joint] = pg.inv() * g

    return locals_


def euler_zxy(rot):
    z, x, y = rot.as_euler("ZXY", degrees=True)
    return z, x, y


def build_bvh(offsets, motion_lines, fps):
    o = {k: v for k, v in offsets.items()}

    def fmt(v):
        return f"{v[0]:.4f} {v[1]:.4f} {v[2]:.4f}"

    end_sites = {
        "Head": np.array([0.0, 10.0, 0.0]),
        "LeftWrist": np.array([10.0, 0.0, 0.0]),
        "RightWrist": np.array([-10.0, 0.0, 0.0]),
        "LeftToe": np.array([0.0, 0.0, 5.0]),
        "RightToe": np.array([0.0, 0.0, 5.0]),
    }

    def joint_block(name, indent):
        pad = "\t" * indent
        children = [j for j, (p, _) in HIERARCHY.items() if p == name]
        lines = []
        if name == "Hips":
            lines.append(f"{pad}ROOT {name}")
        else:
            lines.append(f"{pad}JOINT {name}")
        lines.append(f"{pad}{{")
        lines.append(f"{pad}\tOFFSET {fmt(o[name])}")
        if name == "Hips":
            lines.append(f"{pad}\tCHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation")
        else:
            lines.append(f"{pad}\tCHANNELS 3 Zrotation Xrotation Yrotation")
        if children:
            for c in children:
                lines.extend(joint_block(c, indent + 1))
        if name in end_sites:
            lines.append(f"{pad}\tEnd Site")
            lines.append(f"{pad}\t{{")
            lines.append(f"{pad}\t\tOFFSET {fmt(end_sites[name])}")
            lines.append(f"{pad}\t}}")
        lines.append(f"{pad}}}")
        return lines

    header = ["HIERARCHY"]
    header.extend(joint_block("Hips", 0))
    header.append("MOTION")
    header.append(f"Frames: {len(motion_lines)}")
    header.append(f"Frame Time: {1.0 / fps:.7f}")
    return "\n".join(header) + "\n" + "\n".join(motion_lines) + "\n"


def main():
    data, fps = load_data()
    print(f"Freymlar: {data.shape[0]}, FPS: {fps:.2f}")

    all_joints = [joint_positions(f) for f in data]
    offsets = compute_offsets(all_joints)

    motion_lines = []
    for i, jp in enumerate(all_joints):
        locals_ = frame_rotations(jp)

        # Root pozitsiyasi: pastki oyoq yerga tegib turishi uchun
        feet_y = min(jp["LeftToe"][1], jp["RightToe"][1],
                     jp["LeftAnkle"][1], jp["RightAnkle"][1])
        root_pos = jp["Hips"].copy()
        root_pos[1] = jp["Hips"][1] - feet_y

        vals = [root_pos[0], root_pos[1], root_pos[2]]
        for joint in BVH_ORDER:
            z, x, y = euler_zxy(locals_[joint])
            vals.extend([z, x, y])
        motion_lines.append(" ".join(f"{v:.4f}" for v in vals))

        if (i + 1) % 100 == 0:
            print(f"  {i + 1} freym hisoblandi...")

    bvh = build_bvh(offsets, motion_lines, fps)
    with open("outputs/animation.bvh", "w") as f:
        f.write(bvh)

    print(f"Saqlandi: outputs/animation.bvh ({len(motion_lines)} freym)")


if __name__ == "__main__":
    main()
