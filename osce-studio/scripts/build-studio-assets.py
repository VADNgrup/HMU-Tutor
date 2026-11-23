#!/usr/bin/env python3
"""Build the curated Studio library from bundled Servier PPTX files and local PDFs.

Medical illustrations are extracted from the supplied PPTX packages (not the
Servier website). PDF images are optional; when PyMuPDF is installed, embedded
page images are extracted into a review-needed shared folder.
"""

from __future__ import annotations

import json
import mimetypes
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
LIBRARY = PUBLIC / "studio-assets"
OUTPUT = ROOT / "data" / "studio-assets.json"

items: list[dict] = []


def add_local(
    *,
    asset_id: str,
    discipline: str,
    folder: str,
    folder_label: str,
    title: str,
    relative_path: str,
    author: str,
    license_name: str,
    attribution: str,
    source_url: str | None = None,
    description: str = "",
    asset_type: str = "image",
    preview_path: str | None = None,
    mime_type: str | None = None,
) -> None:
    path = PUBLIC / relative_path
    if not path.is_file():
        return
    asset_record = {
        "id": asset_id,
        "discipline": discipline,
        "folder": folder,
        "folderLabel": folder_label,
        "title": title,
        "description": description,
        "type": asset_type,
        "originalFilename": path.name,
        "mimeType": mime_type or mimetypes.guess_type(path.name)[0] or "application/octet-stream",
        "sizeBytes": path.stat().st_size,
        "previewUrl": "/" + (preview_path or relative_path),
        "filePath": relative_path,
        "sourceUrl": source_url,
        "author": author,
        "license": license_name,
        "attribution": attribution,
    }
    items.append(asset_record)


def extract_pptx(deck: str, image_name: str, relative_path: str) -> bool:
    source = ROOT / "assets" / deck
    if not source.is_file():
        return False
    target = PUBLIC / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        with zipfile.ZipFile(source) as archive:
            target.write_bytes(archive.read(f"ppt/media/{image_name}"))
    except (KeyError, zipfile.BadZipFile):
        return False
    return True


def copy_scene(scene: str, relative_path: str) -> bool:
    source = PUBLIC / "scenes" / scene
    if not source.is_file():
        return False
    target = PUBLIC / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
    return True


def add_scene(
    *,
    asset_id: str,
    discipline: str,
    folder: str,
    folder_label: str,
    title: str,
    scene: str,
    description: str,
) -> None:
    relative_path = f"studio-assets/{discipline}/{folder}/{scene}"
    if copy_scene(scene, relative_path):
        add_local(
            asset_id=asset_id,
            discipline=discipline,
            folder=folder,
            folder_label=folder_label,
            title=title,
            relative_path=relative_path,
            author="Đội phát triển Trạm học",
            license_name="Nội bộ · minh họa prototype",
            attribution="Sơ đồ minh họa do dự án Trạm học xây dựng; cần giảng viên chuyên môn rà soát trước khi xuất bản.",
            source_url=None,
            description=description,
        )


def add_servier(
    *,
    asset_id: str,
    discipline: str,
    folder: str,
    folder_label: str,
    title: str,
    deck: str,
    image_name: str,
    output_name: str,
) -> None:
    relative_path = f"studio-assets/{discipline}/{folder}/{output_name}"
    if extract_pptx(deck, image_name, relative_path):
        add_local(
            asset_id=asset_id,
            discipline=discipline,
            folder=folder,
            folder_label=folder_label,
            title=title,
            relative_path=relative_path,
            author="Servier Medical Art",
            license_name="CC BY 4.0",
            attribution="Image provided by Servier Medical Art (https://smart.servier.com/), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Extracted from the supplied PPTX deck.",
            source_url="https://smart.servier.com/",
            description=f"Trích từ {deck}; giữ nguyên hình, cần rà soát nội dung trước khi đưa vào trạm chính thức.",
        )


def add_pdf_images() -> None:
    pdfs = sorted({*ROOT.glob("assets/**/*.pdf"), *ROOT.glob(".docs/**/*.pdf"), *ROOT.glob("assets/**/*.PDF"), *ROOT.glob(".docs/**/*.PDF")})
    if not pdfs:
        print("Không tìm thấy PDF trong assets/ hoặc .docs/; bỏ qua trích xuất PDF.")
        return
    try:
        import fitz  # type: ignore[import-not-found]
    except ImportError:
        print("Có PDF nhưng chưa có PyMuPDF; cài pymupdf rồi chạy lại để trích ảnh.")
        return

    for pdf in pdfs:
        try:
            document = fitz.open(pdf)
            for page_index, page in enumerate(document, start=1):
                for image_index, image in enumerate(page.get_images(full=True), start=1):
                    xref = image[0]
                    extracted = document.extract_image(xref)
                    extension = extracted.get("ext", "png").lower()
                    if extension not in {"png", "jpg", "jpeg", "webp"}:
                        continue
                    name = f"{pdf.stem}-trang-{page_index}-anh-{image_index}.{extension}"
                    relative = f"studio-assets/shared/pdf-extracted/{name}"
                    destination = PUBLIC / relative
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(extracted["image"])
                    add_local(
                        asset_id=f"pdf-{pdf.stem.lower()}-{page_index}-{image_index}".replace(" ", "-"),
                        discipline="shared",
                        folder="pdf-extracted",
                        folder_label="Ảnh trích từ PDF · cần phân loại",
                        title=f"{pdf.stem} · trang {page_index} · ảnh {image_index}",
                        relative_path=relative,
                        author="Tài liệu do người dùng cung cấp",
                        license_name="Chưa xác định",
                        attribution=f"Trích từ {pdf.relative_to(ROOT)}. Xác nhận tác giả và giấy phép trước khi chia sẻ hoặc xuất bản.",
                        description="Ảnh trích tự động từ PDF; cần kiểm tra độ phân giải, nội dung và quyền sử dụng.",
                    )
        except Exception as error:  # Keep building other sources if one PDF is malformed.
            print(f"Không trích được {pdf.relative_to(ROOT)}: {error}")


def add_human_atlas_assets() -> None:
    """Register the selected 2D projections generated from BodyParts3D meshes."""
    source_url = "https://github.com/ashemag/human-atlas/blob/main/public/ATTRIBUTION.md"
    author = "The Database Center for Life Science · BodyParts3D via Human Atlas"
    license_name = "BodyParts3D 4.0 · CC BY 4.0"
    base_attribution = (
        "BodyParts3D, © The Database Center for Life Science, licensed under CC BY 4.0. "
        "Source geometry: BodyParts3D 4.0; selected using the ashemag/human-atlas project. "
        "Adapted as a frontal 2D projection, rasterized to PNG, and cropped where stated. "
        "Adult male reference anatomy; educational reference, not a clinical tool. "
        "Source data: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html · "
        "License: https://creativecommons.org/licenses/by/4.0/ · "
        "Human Atlas attribution: https://github.com/ashemag/human-atlas/blob/main/public/ATTRIBUTION.md. "
    )
    entries = [
        {
            "asset_id": "human-atlas-heart-bodyparts3d",
            "discipline": "tim-mach",
            "folder": "tim-va-mach-mau",
            "folder_label": "Tim và mạch máu · Human Atlas",
            "title": "Tim · BodyParts3D 4.0 · hình chiếu trước",
            "relative_path": "studio-assets/tim-mach/tim-va-mach-mau/heart-bodyparts3d.png",
            "description": "Hình chiếu trước dẫn xuất từ concept tim FMA7088. Mesh giải phẫu tham khảo để tạo bài nhận diện; cần giảng viên xác nhận vùng/nhãn.",
            "source_ids": "Source concept ID: FMA7088 (heart); các mesh thành phần theo manifest Human Atlas.",
        },
        {
            "asset_id": "human-atlas-tracheobronchial-tree-bodyparts3d",
            "discipline": "ho-hap",
            "folder": "giai-phau",
            "folder_label": "Giải phẫu hô hấp · Human Atlas",
            "title": "Cây khí-phế quản · BodyParts3D 4.0 · hình chiếu trước",
            "relative_path": "studio-assets/ho-hap/giai-phau/tracheobronchial-tree-bodyparts3d.png",
            "description": "Hình chiếu trước dẫn xuất từ concept cây khí-phế quản FMA12224. Hình không bao gồm nhu mô phổi.",
            "source_ids": "Source concept ID: FMA12224 (segment of tracheobronchial tree); các mesh thành phần theo manifest Human Atlas.",
        },
        {
            "asset_id": "human-atlas-skeleton-front-bodyparts3d",
            "discipline": "chan-thuong",
            "folder": "giai-phau",
            "folder_label": "Giải phẫu cơ xương khớp · Human Atlas",
            "title": "Bộ xương · BodyParts3D 4.0 · hình chiếu trước",
            "relative_path": "studio-assets/chan-thuong/giai-phau/skeleton-front-bodyparts3d.png",
            "description": "Hình chiếu trước của các mesh thuộc nhóm skeletal trong manifest Human Atlas; phù hợp tạo bài định hướng xương.",
            "source_ids": "Source selection: all meshes with system=skeletal in the Human Atlas BodyParts3D manifest.",
        },
        {
            "asset_id": "human-atlas-knee-bones-left-bodyparts3d",
            "discipline": "chan-thuong",
            "folder": "kham-khop",
            "folder_label": "Khám khớp · Human Atlas",
            "title": "Xương quanh khớp gối trái · BodyParts3D 4.0",
            "relative_path": "studio-assets/chan-thuong/kham-khop/knee-bones-left-bodyparts3d.png",
            "description": "Ảnh crop vùng khớp gối trái từ mesh xương đùi, xương mác, xương bánh chè và xương chày; dùng làm nền nhận diện giải phẫu.",
            "source_ids": "Source mesh IDs: FJ3259 (left femur), FJ3260 (left fibula), FJ3275 (left patella), FJ3282 (left tibia).",
        },
    ]
    for entry in entries:
        attribution = base_attribution + entry["source_ids"]
        add_local(
            asset_id=entry["asset_id"],
            discipline=entry["discipline"],
            folder=entry["folder"],
            folder_label=entry["folder_label"],
            title=entry["title"],
            relative_path=entry["relative_path"],
            author=author,
            license_name=license_name,
            attribution=attribution,
            source_url=source_url,
            description=entry["description"],
        )
        model_path = entry["relative_path"].removesuffix(".png") + ".glb"
        model_title = entry["title"].replace("hình chiếu trước", "mô hình 3D")
        if model_title == entry["title"]:
            model_title += " · mô hình 3D"
        model_note = entry["source_ids"] + " Selected source meshes are packaged in GLB in their BodyParts3D coordinates; no 2D crop is applied to the model."
        model_description = entry["description"] + " Mô hình GLB giữ mesh 3D để xoay và đặt marker theo tọa độ xyz."
        if entry["asset_id"] == "human-atlas-knee-bones-left-bodyparts3d":
            model_description = "Mô hình 3D toàn bộ xương đùi trái, xương mác trái, xương bánh chè trái và xương chày trái; ảnh PNG đi kèm được crop để phóng to vùng khớp gối."
        add_local(
            asset_id=entry["asset_id"] + "-3d",
            discipline=entry["discipline"],
            folder=entry["folder"],
            folder_label=entry["folder_label"],
            title=model_title,
            relative_path=model_path,
            author=author,
            license_name=license_name,
            attribution=(
                "BodyParts3D, © The Database Center for Life Science, licensed under CC BY 4.0. "
                "Source geometry: BodyParts3D 4.0, selected using the ashemag/human-atlas project. "
                "Adapted by selecting meshes and packaging them as a self-contained GLB while retaining source coordinates. "
                "Adult male reference anatomy; educational reference, not a clinical tool. "
                "Source data: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html · "
                "License: https://creativecommons.org/licenses/by/4.0/ · "
                "Human Atlas attribution: https://github.com/ashemag/human-atlas/blob/main/public/ATTRIBUTION.md. "
                + model_note
            ),
            source_url=source_url,
            description=model_description,
            asset_type="model3d",
            preview_path=entry["relative_path"],
            mime_type="model/gltf-binary",
        )

    source_manifest = ROOT / "data" / "sources" / "human-atlas" / "bodyparts3d-4.0" / "models" / "atlas.json"
    if source_manifest.is_file():
        source_data = json.loads(source_manifest.read_text(encoding="utf-8"))
        systems: dict[str, list[dict]] = {}
        for part in source_data.get("parts", []):
            systems.setdefault(part["system"], []).append(part)
        labels = {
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
        for system, parts in sorted(systems.items()):
            label, discipline, folder = labels.get(system, (system.title(), "shared", "giai-phau"))
            relative_path = f"studio-assets/human-atlas/bodyparts3d-4.0/{system}.glb"
            preview_path = f"studio-assets/human-atlas/bodyparts3d-4.0/{system}.svg"
            count = len(parts)
            add_local(
                asset_id=f"human-atlas-bodyparts3d-{system}-full",
                discipline=discipline,
                folder=folder,
                folder_label=f"{label} · Human Atlas / BodyParts3D",
                title=f"{label} · BodyParts3D 4.0 · {count} mesh · 3D",
                relative_path=relative_path,
                preview_path=preview_path,
                asset_type="model3d",
                mime_type="model/gltf-binary",
                author=author,
                license_name=license_name,
                source_url=source_url,
                description=f"Nhóm hệ {system} gồm đủ {count} mesh trong BodyParts3D 4.0. Mesh giữ tên, source mesh ID, concept ID và tọa độ đã chuyển đổi như Human Atlas; dùng GLB để xoay và đặt marker.",
                attribution=(
                    "BodyParts3D, © The Database Center for Life Science, licensed under CC BY 4.0. "
                    "Source geometry: BodyParts3D 4.0; complete system group selected from the ashemag/human-atlas manifest. "
                    f"Adapted by repacking all {count} meshes from system={system} into one self-contained GLB; source mesh IDs and concept IDs are retained in node extras. "
                    "The project retains the original compressed model chunks and atlas manifest in data/sources/human-atlas/bodyparts3d-4.0. "
                    "Adult male reference anatomy; educational reference, not a clinical tool. "
                    "Source data: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html · "
                    "License: https://creativecommons.org/licenses/by/4.0/ · "
                    "Human Atlas attribution: https://github.com/ashemag/human-atlas/blob/main/public/ATTRIBUTION.md"
                ),
            )

    female_model = "studio-assets/human-atlas/hra-reference-female-v1.5/3d-vh-f-united.glb.br"
    add_local(
        asset_id="human-atlas-hra-female-reference-v1-5",
        discipline="shared",
        folder="giai-phau",
        folder_label="Giải phẫu toàn thân · Human Reference Atlas",
        title="Giải phẫu nữ tham chiếu · HRA v1.5 · 3D · tài nguyên lịch sử",
        relative_path=female_model,
        preview_path="studio-assets/human-atlas/hra-reference-female-v1.5/preview.svg",
        asset_type="model3d",
        mime_type="model/gltf-binary",
        author="Kristen Browne · Heidi Schlehlein · Human Reference Atlas / HuBMAP",
        license_name="CC BY 4.0",
        source_url="https://doi.org/10.48539/HBM352.BTSQ.586",
        description="Mô hình 3D toàn thân nữ tham chiếu HRA v1.5 (2023), gồm toàn thân và các cơ quan chọn lọc. Mục này nằm trong phần historical assets của Human Atlas ATTRIBUTION.md, không thuộc bản Human Atlas hiện hành. File được nén Brotli không mất dữ liệu; server giải nén trong luồng khi hiển thị.",
        attribution=(
            "Kristen Browne and Heidi Schlehlein, Human Reference Atlas / HuBMAP, 3D Reference Organ Set for Female v1.5 (2023), CC BY 4.0. "
            "Original GLB: https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.5/assets/3d-vh-f-united.glb · "
            "Source DOI: https://doi.org/10.48539/HBM352.BTSQ.586 · "
            "Dataset: https://lod.humanatlas.io/ref-organ/united-female/v1.5 · "
            "Compressed losslessly with Brotli for storage; geometry is unmodified. Historical asset, not included in the current Human Atlas release. "
            "License: https://creativecommons.org/licenses/by/4.0/"
        ),
    )

def add_remote(
    *,
    asset_id: str,
    discipline: str,
    folder: str,
    folder_label: str,
    title: str,
    filename: str,
    mime_type: str,
    preview_url: str,
    download_url: str,
    source_url: str,
    author: str,
    license_name: str,
    attribution: str,
    description: str,
    fallback_preview_url: str,
) -> None:
    asset_record = {
        "id": asset_id,
        "discipline": discipline,
        "folder": folder,
        "folderLabel": folder_label,
        "title": title,
        "description": description,
        "type": "image",
        "originalFilename": filename,
        "mimeType": mime_type,
        "sizeBytes": None,
        "previewUrl": preview_url,
        "fallbackPreviewUrl": fallback_preview_url,
        "downloadUrl": download_url,
        "filePath": None,
        "sourceUrl": source_url,
        "author": author,
        "license": license_name,
        "attribution": attribution,
    }
    local_file = PUBLIC / "studio-assets" / discipline / folder / filename
    if local_file.is_file():
        asset_record["filePath"] = str(local_file.relative_to(PUBLIC))
        asset_record["previewUrl"] = "/" + asset_record["filePath"]
        asset_record["sizeBytes"] = local_file.stat().st_size
        asset_record.pop("downloadUrl", None)
    items.append(asset_record)


def main() -> None:
    LIBRARY.mkdir(parents=True, exist_ok=True)

    # Cardiology: project-built diagrams plus a reviewed open ECG electrode image.
    add_scene(asset_id="cardio-electrode-map", discipline="tim-mach", folder="ecg", folder_label="ECG · điện tâm đồ", title="Sơ đồ đặt điện cực ECG · nội bộ", scene="electrode-map.svg", description="Sơ đồ đơn giản do prototype dựng; dùng làm nền tham khảo, chưa phải hình giải phẫu chi tiết.")
    add_scene(asset_id="cardio-heart-map", discipline="tim-mach", folder="tim-va-mach-mau", folder_label="Tim và mạch máu", title="Sơ đồ vùng tim", scene="heart-map.svg", description="Sơ đồ vị trí nghe tim do dự án dựng.")
    add_scene(asset_id="cardio-bp-measure", discipline="tim-mach", folder="thu-thuat", folder_label="Thăm khám và thủ thuật", title="Minh họa đo huyết áp", scene="bp-measure.svg", description="Minh họa thao tác đo huyết áp; cần đối chiếu quy trình học phần.")
    add_remote(
        asset_id="ecg-electrode-placement-opencc", discipline="tim-mach", folder="ecg", folder_label="ECG · điện tâm đồ",
        title="Đặt điện cực ECG 12 chuyển đạo · Open Critical Care / WHO", filename="ecg-electrode-placement.png", mime_type="image/png",
        preview_url="https://upload.wikimedia.org/wikipedia/commons/4/48/ECG_Electrode_Placement.png",
        download_url="https://upload.wikimedia.org/wikipedia/commons/4/48/ECG_Electrode_Placement.png",
        source_url="https://commons.wikimedia.org/wiki/File:ECG_Electrode_Placement.png",
        author="Open Critical Care & World Health Organization", license_name="CC BY 4.0",
        attribution="ECG Electrode Placement, Open Critical Care & World Health Organization, via Wikimedia Commons, CC BY 4.0. https://commons.wikimedia.org/wiki/File:ECG_Electrode_Placement.png",
        description="Ảnh nguồn mở có mốc điện cực; cần giảng viên xác nhận tương thích checklist và cách đặt tại học phần.",
        fallback_preview_url="/studio-assets/tim-mach/ecg/electrode-map.svg",
    )

    # Respiratory: supplied Servier PPTX illustrations and bundled station diagrams.
    add_servier(asset_id="respiratory-thorax-servier", discipline="ho-hap", folder="giai-phau", folder_label="Giải phẫu hô hấp", title="Lồng ngực và phổi · Servier Medical Art", deck="SMART-Respiratory-system.pptx", image_name="image6.png", output_name="thorax-lungs-servier.png")
    add_servier(asset_id="respiratory-gas-measure-servier", discipline="ho-hap", folder="thiet-bi", folder_label="Thiết bị hô hấp", title="Minh họa phép đo hô hấp · Servier Medical Art", deck="SMART-Respiratory-system.pptx", image_name="image8.png", output_name="respiratory-measurement-servier.png")
    add_scene(asset_id="respiratory-lung-map", discipline="ho-hap", folder="kham-ho-hap", folder_label="Khám hô hấp", title="Sơ đồ nghe phổi", scene="lung-map.svg", description="Sơ đồ vùng nghe phổi do dự án dựng.")
    add_scene(asset_id="respiratory-inhaler", discipline="ho-hap", folder="dung-cu", folder_label="Dụng cụ hô hấp", title="Bình hít định liều và buồng đệm", scene="inhaler.svg", description="Sơ đồ dụng cụ mô phỏng.")
    add_scene(asset_id="respiratory-oxygen-kit", discipline="ho-hap", folder="dung-cu", folder_label="Dụng cụ hô hấp", title="Bộ dụng cụ oxy mô phỏng", scene="oxygen-kit.svg", description="Sơ đồ bộ oxy mô phỏng.")
    add_scene(asset_id="respiratory-chest-xray", discipline="ho-hap", folder="chan-doan-hinh-anh", folder_label="Chẩn đoán hình ảnh", title="Sơ đồ X-quang ngực minh họa", scene="chest-xray.svg", description="Sơ đồ giả lập, không phải phim chẩn đoán.")

    # Orthopedics.
    add_servier(asset_id="ortho-skeleton-servier", discipline="chan-thuong", folder="giai-phau", folder_label="Giải phẫu cơ xương khớp", title="Bộ xương người · Servier Medical Art", deck="SMART-Bones.pptx", image_name="image6.png", output_name="skeleton-servier.png")
    add_scene(asset_id="ortho-limb-map", discipline="chan-thuong", folder="kham-chi", folder_label="Khám chi", title="Sơ đồ khám bàn tay và cẳng tay", scene="limb-map.svg", description="Sơ đồ định hướng điểm khám chi.")
    add_scene(asset_id="ortho-knee-map", discipline="chan-thuong", folder="kham-khop", folder_label="Khám khớp", title="Sơ đồ vùng khám khớp gối", scene="knee-map.svg", description="Sơ đồ vùng khám khớp gối.")
    add_scene(asset_id="ortho-wrist-xray", discipline="chan-thuong", folder="chan-doan-hinh-anh", folder_label="Chẩn đoán hình ảnh", title="Sơ đồ X-quang cổ tay", scene="wrist-xray.svg", description="Minh họa học tập, không phải phim chẩn đoán.")
    add_scene(asset_id="ortho-fractures", discipline="chan-thuong", folder="chan-doan-hinh-anh", folder_label="Chẩn đoán hình ảnh", title="Các hình thái đường gãy", scene="fracture-patterns.svg", description="Sơ đồ thuật ngữ đường gãy xương.")
    add_scene(asset_id="ortho-splint", discipline="chan-thuong", folder="thu-thuat", folder_label="Thủ thuật", title="Sơ đồ cố định chi", scene="splint.svg", description="Sơ đồ cố định chi mô phỏng.")

    # Reusable people and emergency equipment are shared across specialties.
    for asset_id, title, image_name, filename, folder in [
        ("staff-doctor-servier", "Bác sĩ · Servier Medical Art", "image13.png", "doctor-servier.png", "nhan-vat"),
        ("staff-doctor-woman-servier", "Bác sĩ nữ · Servier Medical Art", "image31.png", "doctor-woman-servier.png", "nhan-vat"),
        ("staff-surgeon-servier", "Phẫu thuật viên · Servier Medical Art", "image37.png", "surgeon-servier.png", "nhan-vat"),
        ("emergency-ambulance-servier", "Xe cứu thương · Servier Medical Art", "image6.png", "ambulance-servier.png", "cap-cuu"),
        ("emergency-helicopter-servier", "Trực thăng cấp cứu · Servier Medical Art", "image8.png", "helicopter-servier.png", "cap-cuu"),
        ("emergency-stretcher-servier", "Cáng cấp cứu · Servier Medical Art", "image10.png", "stretcher-servier.png", "cap-cuu"),
        ("emergency-kit-servier", "Túi sơ cứu · Servier Medical Art", "image12.png", "first-aid-kit-servier.png", "cap-cuu"),
    ]:
        discipline = "shared"
        folder_label = "Nhân vật mô phỏng" if folder == "nhan-vat" else "Dụng cụ cấp cứu"
        deck = "SMART-People.pptx" if folder == "nhan-vat" else "SMART-Emergency-equipment.pptx"
        add_servier(asset_id=asset_id, discipline=discipline, folder=folder, folder_label=folder_label, title=title, deck=deck, image_name=image_name, output_name=filename)

    add_pdf_images()
    add_human_atlas_assets()

    # These Commons files are remote until explicitly imported into a station package.
    add_remote(
        asset_id="respiratory-system-commons", discipline="ho-hap", folder="giai-phau", folder_label="Giải phẫu hô hấp",
        title="Hệ hô hấp hoàn chỉnh · Wikimedia Commons", filename="respiratory-system-complete-en.svg", mime_type="image/svg+xml",
        preview_url="https://upload.wikimedia.org/wikipedia/commons/5/5e/Respiratory_system_complete_en.svg",
        download_url="https://upload.wikimedia.org/wikipedia/commons/5/5e/Respiratory_system_complete_en.svg",
        source_url="https://commons.wikimedia.org/wiki/File:Respiratory_system_complete_en.svg",
        author="LadyofHats, Jmarchn", license_name="Public domain",
        attribution="Respiratory system complete en.svg by LadyofHats and Jmarchn, Wikimedia Commons, public domain.",
        description="Sơ đồ nguồn mở về đường thở, phổi và cơ hô hấp.",
        fallback_preview_url="/studio-assets/ho-hap/giai-phau/thorax-lungs-servier.png",
    )
    add_remote(
        asset_id="ortho-skeleton-commons", discipline="chan-thuong", folder="giai-phau", folder_label="Giải phẫu cơ xương khớp",
        title="Bộ xương người · Wikimedia Commons", filename="human-skeleton-front-no-labels.svg", mime_type="image/svg+xml",
        preview_url="https://upload.wikimedia.org/wikipedia/commons/d/df/Human_skeleton_front_-_no_labels.svg",
        download_url="https://upload.wikimedia.org/wikipedia/commons/d/df/Human_skeleton_front_-_no_labels.svg",
        source_url="https://commons.wikimedia.org/wiki/File:Human_skeleton_front_-_no_labels.svg",
        author="Mikael Häggström", license_name="Public domain",
        attribution="Human skeleton front - no labels.svg by Mikael Häggström, Wikimedia Commons, public domain.",
        description="Sơ đồ bộ xương không nhãn, phù hợp để tạo bài nhận diện cấu trúc.",
        fallback_preview_url="/studio-assets/chan-thuong/giai-phau/skeleton-servier.png",
    )

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    items.sort(key=lambda entry: (entry["discipline"], entry["folderLabel"], entry["title"]))
    OUTPUT.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Đã tạo thư viện Studio gồm {len(items)} tài nguyên tại {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
