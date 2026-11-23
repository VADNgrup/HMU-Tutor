#!/usr/bin/env python3
"""Import the complete BodyParts3D model set and export Studio-ready assets.

Usage:
  python3 scripts/build-human-atlas-assets.py /path/to/human-atlas

The script intentionally exports only a few images used by the 2D station
studio. It does not copy the repository's full 3D model into the app.
Requires numpy and Pillow: python3 -m pip install numpy pillow
"""

from __future__ import annotations

import argparse
import gzip
import json
import shutil
import struct
import subprocess
import sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw
except ImportError as error:  # pragma: no cover - environment setup message
    raise SystemExit(
        "Thiếu thư viện dựng ảnh. Cài bằng: python3 -m pip install numpy pillow"
    ) from error


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
BODY_PARTS = "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html"
LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"
HUMAN_ATLAS = "https://github.com/ashemag/human-atlas"

SYSTEM_COLORS: dict[str, tuple[int, int, int]] = {
    "skeletal": (219, 207, 173),
    "cardiac": (183, 103, 96),
    "muscular": (168, 91, 80),
    "respiratory": (185, 137, 145),
    "connective": (174, 195, 187),
    "arterial": (192, 82, 69),
    "venous": (82, 124, 159),
    "nervous": (225, 190, 112),
    "digestive": (179, 139, 94),
    "sensory": (157, 173, 203),
    "reproductive": (181, 139, 172),
    "urinary": (116, 157, 192),
    "integumentary": (207, 162, 130),
    "endocrine": (195, 173, 108),
    "lymphatic": (125, 171, 143),
}

SYSTEM_LABELS = {
    "arterial": ("Mạch động mạch", "tim-mach", "tim-va-mach-mau"),
    "venous": ("Mạch tĩnh mạch", "tim-mach", "tim-va-mach-mau"),
    "cardiac": ("Tim", "tim-mach", "tim-va-mach-mau"),
    "respiratory": ("Hệ hô hấp", "ho-hap", "giai-phau"),
    "skeletal": ("Bộ xương", "chan-thuong", "giai-phau"),
    "muscular": ("Hệ cơ", "chan-thuong", "giai-phau"),
    "connective": ("Mô liên kết", "chan-thuong", "giai-phau"),
    "digestive": ("Hệ tiêu hóa", "shared", "giai-phau"),
    "nervous": ("Hệ thần kinh", "shared", "giai-phau"),
    "sensory": ("Cơ quan cảm giác", "shared", "giai-phau"),
    "reproductive": ("Hệ sinh sản", "shared", "giai-phau"),
    "urinary": ("Hệ tiết niệu", "shared", "giai-phau"),
    "integumentary": ("Hệ da", "shared", "giai-phau"),
    "endocrine": ("Hệ nội tiết", "shared", "giai-phau"),
    "lymphatic": ("Hệ bạch huyết", "shared", "giai-phau"),
}


def load_mesh(part: dict, chunks: dict[int, bytes]) -> tuple[np.ndarray, np.ndarray]:
    data = chunks[part["chunk"]]
    vertices = np.frombuffer(
        data,
        dtype="<f4",
        count=part["vertexCount"] * 3,
        offset=part["positions"],
    ).reshape(-1, 3)
    indices = np.frombuffer(
        data,
        dtype="<u4",
        count=part["indexCount"],
        offset=part["indices"],
    ).reshape(-1, 3)
    return vertices, indices


def render_front_projection(
    *,
    name: str,
    parts: list[dict],
    chunks: dict[int, bytes],
    destination: Path,
    crop_y: tuple[float, float] | None = None,
    size: tuple[int, int] = (960, 1000),
) -> None:
    mesh_data: list[tuple[np.ndarray, np.ndarray, str]] = []
    bounds: list[np.ndarray] = []

    for part in parts:
        vertices, indices = load_mesh(part, chunks)
        mesh_data.append((vertices, indices, part["system"]))
        if crop_y is None:
            bounds.append(vertices[:, :2])
        else:
            inside = vertices[(vertices[:, 1] >= crop_y[0]) & (vertices[:, 1] <= crop_y[1]), :2]
            if len(inside):
                bounds.append(inside)

    if not bounds:
        raise ValueError(f"Không tìm thấy điểm mesh để dựng {name}.")

    all_points = np.concatenate(bounds, axis=0)
    xmin, ymin = all_points.min(axis=0)
    xmax, ymax = all_points.max(axis=0)
    if crop_y is not None:
        ymin, ymax = crop_y
    width, height = size
    padding = 48
    scale = min(
        (width - 2 * padding) / max(float(xmax - xmin), 1e-7),
        (height - 2 * padding) / max(float(ymax - ymin), 1e-7),
    )
    offset_x = (width - (xmax - xmin) * scale) / 2
    offset_y = (height - (ymax - ymin) * scale) / 2
    canvas = Image.new("RGBA", (width * 2, height * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas, "RGBA")
    triangles: list[tuple[float, np.ndarray, tuple[int, int, int]]] = []
    light = np.array([-0.25, 0.45, 1.0])
    light /= np.linalg.norm(light)

    for vertices, indices, system in mesh_data:
        faces = vertices[indices]
        normals = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
        lengths = np.linalg.norm(normals, axis=1)
        normals /= np.maximum(lengths[:, None], 1e-8)
        intensity = 0.42 + 0.58 * np.maximum(0, np.abs(normals @ light))
        depths = faces[:, :, 2].mean(axis=1)
        base = np.array(SYSTEM_COLORS.get(system, (175, 185, 179)))
        colors = np.clip(base[None, :] * intensity[:, None], 0, 255).astype(np.uint8)
        projected = faces[:, :, :2]
        for xy, depth, color in zip(projected, depths, colors):
            rgb = (int(color[0]), int(color[1]), int(color[2]))
            triangles.append((float(depth), xy, rgb))

    # Painter's ordering keeps the simple 2D export dependency-free.
    triangles.sort(key=lambda triangle: triangle[0])
    for _depth, points, color in triangles:
        pixels = [
            (
                (offset_x + (float(x) - xmin) * scale) * 2,
                (height - (offset_y + (float(y) - ymin) * scale)) * 2,
            )
            for x, y in points
        ]
        draw.polygon(pixels, fill=(*color, 255))

    destination.parent.mkdir(parents=True, exist_ok=True)
    canvas.resize(size, Image.Resampling.LANCZOS).save(destination, optimize=True)
    print(f"Đã dựng {name}: {destination.relative_to(ROOT)} ({destination.stat().st_size:,} bytes)")


def write_glb(*, parts: list[dict], chunks: dict[int, bytes], destination: Path) -> None:
    """Pack selected manifest meshes into a self-contained glTF 2.0 binary."""
    binary = bytearray()
    buffer_views: list[dict] = []
    accessors: list[dict] = []
    meshes: list[dict] = []
    nodes: list[dict] = []
    materials: list[dict] = []
    material_ids: dict[str, int] = {}

    def append_buffer(data: bytes, target: int) -> tuple[int, int]:
        while len(binary) % 4:
            binary.append(0)
        offset = len(binary)
        binary.extend(data)
        index = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        return index, len(data)

    for part in parts:
        vertices, indices = load_mesh(part, chunks)
        position_bytes = vertices.astype("<f4", copy=False).tobytes()
        index_bytes = indices.astype("<u4", copy=False).reshape(-1).tobytes()
        position_view, _ = append_buffer(position_bytes, 34962)
        index_view, _ = append_buffer(index_bytes, 34963)

        position_accessor = len(accessors)
        accessors.append({
            "bufferView": position_view,
            "componentType": 5126,
            "count": len(vertices),
            "type": "VEC3",
            "min": vertices.min(axis=0).astype(float).tolist(),
            "max": vertices.max(axis=0).astype(float).tolist(),
        })
        index_accessor = len(accessors)
        accessors.append({
            "bufferView": index_view,
            "componentType": 5125,
            "count": int(indices.size),
            "type": "SCALAR",
            "min": [int(indices.min())],
            "max": [int(indices.max())],
        })

        system = part["system"]
        if system not in material_ids:
            color = SYSTEM_COLORS.get(system, (175, 185, 179))
            material_ids[system] = len(materials)
            materials.append({
                "name": f"{system} · BodyParts3D",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [channel / 255 for channel in color] + [1],
                    "metallicFactor": 0,
                    "roughnessFactor": 0.84,
                },
                "doubleSided": True,
            })

        meshes.append({
            "name": part["name"],
            "primitives": [{
                "attributes": {"POSITION": position_accessor},
                "indices": index_accessor,
                "material": material_ids[system],
                "mode": 4,
            }],
            "extras": {"sourceMeshId": part["id"], "sourceConceptId": part["conceptId"]},
        })
        nodes.append({"mesh": len(meshes) - 1, "name": part["name"]})

    gltf = {
        "asset": {"version": "2.0", "generator": "Tram Hoc Studio · BodyParts3D exporter"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "extras": {"dataset": "BodyParts3D 4.0", "source": HUMAN_ATLAS, "license": LICENSE_URL},
    }
    json_chunk = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_chunk += b" " * ((4 - len(json_chunk) % 4) % 4)
    binary_chunk = bytes(binary) + b"\0" * ((4 - len(binary) % 4) % 4)
    total_length = 12 + 8 + len(json_chunk) + 8 + len(binary_chunk)
    glb = b"glTF" + struct.pack("<II", 2, total_length)
    glb += struct.pack("<I", len(json_chunk)) + struct.pack("<I", 0x4E4F534A) + json_chunk
    glb += struct.pack("<I", len(binary_chunk)) + struct.pack("<I", 0x004E4942) + binary_chunk
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(glb)
    print(f"Đã dựng 3D {destination.name}: {destination.stat().st_size:,} bytes")


def write_system_preview(system: str, label: str, destination: Path) -> None:
    color = "#%02x%02x%02x" % SYSTEM_COLORS.get(system, (175, 185, 179))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
  <rect width="480" height="360" rx="24" fill="#f3f6f1"/>
  <g fill="none" stroke="{color}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <path d="M240 55v48m0 0c-38-12-73 5-78 45l-11 72m89-117c38-12 73 5 78 45l11 72M162 148l-48 78m204-78 48 78M160 228l-22 91m182-91 22 91M210 105v112m60-112v112M210 217l-32 102m92-102 32 102M190 195h100"/>
    <circle cx="240" cy="78" r="25" fill="{color}" fill-opacity=".12"/>
  </g>
  <rect x="190" y="292" width="100" height="38" rx="19" fill="{color}"/>
  <text x="240" y="317" fill="#fff" font-family="Arial,sans-serif" font-size="18" font-weight="700" text-anchor="middle">3D</text>
  <text x="240" y="350" fill="#52675a" font-family="Arial,sans-serif" font-size="16" text-anchor="middle">{label}</text>
</svg>'''
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(svg, encoding="utf-8")


def copy_source_dataset(repository: Path, atlas: dict) -> None:
    source_models = repository / "public" / "models"
    destination = ROOT / "data" / "sources" / "human-atlas" / "bodyparts3d-4.0"
    (destination / "models").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source_models / "atlas.json", destination / "models" / "atlas.json")
    attribution = repository / "public" / "ATTRIBUTION.md"
    if attribution.is_file():
        shutil.copyfile(attribution, destination / "ATTRIBUTION.md")
    try:
        revision = subprocess.check_output(["git", "-C", str(repository), "rev-parse", "HEAD"], text=True).strip()
        (destination / "SOURCE_REVISION.txt").write_text(f"{revision}\n", encoding="utf-8")
    except (OSError, subprocess.CalledProcessError):
        pass
    for chunk in atlas["chunks"]:
        source = source_models / Path(chunk["gzip"]).name
        if not source.is_file():
            raise SystemExit(f"Thiếu chunk nguồn {source}.")
        shutil.copyfile(source, destination / "models" / source.name)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repository", type=Path, help="Đường dẫn tới checkout ashemag/human-atlas")
    args = parser.parse_args()
    model_dir = args.repository / "public" / "models"
    atlas_file = model_dir / "atlas.json"
    if not atlas_file.is_file():
        raise SystemExit(f"Không tìm thấy {atlas_file}; cần checkout repository Human Atlas đầy đủ.")

    atlas = json.loads(atlas_file.read_text(encoding="utf-8"))
    parts: list[dict] = atlas["parts"]
    concepts = {concept["id"]: concept for concept in atlas["concepts"]}
    parts_by_id = {part["id"]: part for part in parts}

    selections: list[tuple[str, list[dict], str, str, tuple[float, float] | None]] = []
    for concept_id, name, path, note in [
        (
            "FMA7088",
            "heart-bodyparts3d.png",
            "tim-mach/tim-va-mach-mau/heart-bodyparts3d.png",
            "Hình chiếu trước của concept tim (FMA7088), gồm các mesh thuộc concept tim.",
        ),
        (
            "FMA12224",
            "tracheobronchial-tree-bodyparts3d.png",
            "ho-hap/giai-phau/tracheobronchial-tree-bodyparts3d.png",
            "Hình chiếu trước cây khí-phế quản (FMA12224); không mô tả nhu mô phổi.",
        ),
    ]:
        if concept_id not in concepts:
            raise SystemExit(f"Human Atlas manifest không có concept {concept_id}.")
        selected_ids = set(concepts[concept_id]["elements"])
        selected = [part for part in parts if part["id"] in selected_ids]
        selections.append((name, selected, path, note, None))

    skeleton = [part for part in parts if part["system"] == "skeletal"]
    selections.append((
        "skeleton-front-bodyparts3d.png",
        skeleton,
        "chan-thuong/giai-phau/skeleton-front-bodyparts3d.png",
        "Hình chiếu trước của các mesh được Human Atlas phân nhóm skeletal.",
        None,
    ))

    knee_ids = {"FJ3259", "FJ3260", "FJ3275", "FJ3282"}
    if not knee_ids.issubset(parts_by_id):
        raise SystemExit(f"Thiếu mesh khớp gối trong manifest: {', '.join(sorted(knee_ids - parts_by_id.keys()))}")
    selections.append((
        "knee-bones-left-bodyparts3d.png",
        [parts_by_id[part_id] for part_id in sorted(knee_ids)],
        "chan-thuong/kham-khop/knee-bones-left-bodyparts3d.png",
        "Hình chiếu trước vùng gối trái, crop theo tọa độ model; mesh FJ3259, FJ3260, FJ3275, FJ3282.",
        (0.34, 0.55),
    ))

    parts_by_system: dict[str, list[dict]] = {}
    for part in parts:
        parts_by_system.setdefault(part["system"], []).append(part)

    chunks: dict[int, bytes] = {}
    for chunk_id in sorted({part["chunk"] for part in parts}):
        chunk_path = model_dir / f"body-{chunk_id}.bin.gz"
        if not chunk_path.is_file():
            raise SystemExit(f"Thiếu chunk {chunk_path}; lấy đủ public/models/body-*.bin.gz từ Human Atlas.")
        with gzip.open(chunk_path, "rb") as chunk_file:
            chunks[chunk_id] = chunk_file.read()

    for output_name, selected, relative_path, _note, crop_y in selections:
        render_front_projection(
            name=output_name,
            parts=selected,
            chunks=chunks,
            destination=PUBLIC / "studio-assets" / relative_path,
            crop_y=crop_y,
            size=(960, 1000) if crop_y is None else (960, 960),
        )
        model_path = (PUBLIC / "studio-assets" / relative_path).with_suffix(".glb")
        write_glb(parts=selected, chunks=chunks, destination=model_path)

    all_models_dir = PUBLIC / "studio-assets" / "human-atlas" / "bodyparts3d-4.0"
    for system, selected in sorted(parts_by_system.items()):
        label = SYSTEM_LABELS.get(system, (system.title(), "shared", "giai-phau"))[0]
        write_glb(parts=selected, chunks=chunks, destination=all_models_dir / f"{system}.glb")
        write_system_preview(system, label, all_models_dir / f"{system}.svg")

    copy_source_dataset(args.repository, atlas)
    print(f"Đã nhập đầy đủ {len(parts)} mesh thuộc {len(parts_by_system)} hệ cơ quan; giữ manifest và các chunk nguồn nén để tái dựng.")

    print(f"Nguồn: {HUMAN_ATLAS}; BodyParts3D {atlas.get('version', '4.0')}; giấy phép dữ liệu CC BY 4.0.")
    print(f"Giấy phép: {LICENSE_URL} · dữ liệu gốc: {BODY_PARTS}")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, json.JSONDecodeError) as error:
        print(f"Lỗi dựng Human Atlas assets: {error}", file=sys.stderr)
        raise SystemExit(1) from error
