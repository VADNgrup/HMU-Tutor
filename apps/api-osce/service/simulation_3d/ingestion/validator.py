import json
import os
import zipfile
from dataclasses import dataclass, field
from typing import List, Dict, Any, Optional
from pygltflib import GLTF2


@dataclass
class ValidationResult:
    is_valid: bool
    package_root: str
    manifest: Dict[str, Any] = field(default_factory=dict)
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    landmarks_detected: List[str] = field(default_factory=list)
    asset_files: List[str] = field(default_factory=list)
    total_size_bytes: int = 0


class StationIngestionValidator:

    @staticmethod
    def extract_zip_safely(zip_source, extract_dir: str) -> str:
        os.makedirs(extract_dir, exist_ok=True)
        abs_extract_dir = os.path.abspath(extract_dir)

        with zipfile.ZipFile(zip_source, "r") as zf:
            for member in zf.infolist():
                target_path = os.path.abspath(os.path.join(extract_dir, member.filename))
                try:
                    common = os.path.commonpath([abs_extract_dir, target_path])
                except ValueError:
                    raise ValueError(f"Zip slip security violation detected in: {member.filename}")
                if common != abs_extract_dir:
                    raise ValueError(f"Zip slip security violation detected in: {member.filename}")
            zf.extractall(extract_dir)

        if os.path.exists(os.path.join(extract_dir, "station_manifest.json")):
            return extract_dir

        entries = [
            os.path.join(extract_dir, d)
            for d in os.listdir(extract_dir)
            if os.path.isdir(os.path.join(extract_dir, d))
        ]
        for sub in entries:
            if os.path.exists(os.path.join(sub, "station_manifest.json")):
                return sub

        return extract_dir

    @classmethod
    def validate_package(cls, package_dir: str) -> ValidationResult:
        errors: List[str] = []
        warnings: List[str] = []
        landmarks_detected: List[str] = []
        asset_files: List[str] = []
        total_size_bytes = 0

        manifest_path = os.path.join(package_dir, "station_manifest.json")
        if not os.path.isfile(manifest_path):
            errors.append("Không tìm thấy tệp station_manifest.json trong thư mục gốc của gói trạm")
            return ValidationResult(
                is_valid=False,
                package_root=package_dir,
                errors=errors,
                warnings=warnings,
                total_size_bytes=total_size_bytes,
            )

        try:
            with open(manifest_path, "r", encoding="utf-8") as f:
                manifest = json.load(f)
        except Exception as e:
            errors.append(f"Tệp station_manifest.json không đúng định dạng JSON: {str(e)}")
            return ValidationResult(
                is_valid=False,
                package_root=package_dir,
                errors=errors,
                warnings=warnings,
                total_size_bytes=total_size_bytes,
            )

        required_fields = ["station_code", "title", "specialty", "time_limit_seconds", "entry_point"]
        for field_name in required_fields:
            if not manifest.get(field_name):
                errors.append(f"Thiếu trường thông tin bắt buộc trong manifest: '{field_name}'")

        entry_point = manifest.get("entry_point")
        if entry_point:
            entry_path = os.path.join(package_dir, entry_point)
            if not os.path.isfile(entry_path):
                errors.append(f"Tệp điểm vào entry_point không tồn tại: '{entry_point}'")

        model_file = manifest.get("model_file")
        if model_file:
            model_path = os.path.join(package_dir, model_file)
            if not os.path.isfile(model_path):
                errors.append(f"Tệp mô hình 3D model_file không tồn tại: '{model_file}'")
            elif model_file.lower().endswith((".glb", ".gltf")):
                try:
                    gltf = GLTF2().load(model_path)
                    node_names = set(node.name for node in gltf.nodes if node.name)
                    landmarks_detected = [n for n in node_names if n.startswith("LM_")]

                    sockets = manifest.get("sockets", [])
                    for socket in sockets:
                        sock_id = socket.get("socket_id")
                        node_target = socket.get("node_name") or sock_id
                        if node_target and node_target not in node_names:
                            errors.append(
                                f"Mô hình 3D '{model_file}' thiếu mốc giải phẫu '{node_target}' đã khai báo trong manifest"
                            )
                except Exception as e:
                    errors.append(f"Lỗi khi đọc và xác thực cấu trúc file 3D '{model_file}': {str(e)}")

        sockets = manifest.get("sockets", [])
        for socket in sockets:
            if not socket.get("socket_id") or not socket.get("label"):
                errors.append("Mỗi mốc trong 'sockets' bắt buộc phải có 'socket_id' và 'label'")
            audio_file = socket.get("audio_file")
            if audio_file:
                audio_path = os.path.join(package_dir, audio_file)
                if not os.path.isfile(audio_path):
                    errors.append(f"Không tìm thấy tệp âm thanh '{audio_file}' của mốc '{socket.get('socket_id')}'")

        for root, _, files in os.walk(package_dir):
            for file in files:
                full_p = os.path.join(root, file)
                rel_p = os.path.relpath(full_p, package_dir).replace("\\", "/")
                asset_files.append(rel_p)
                total_size_bytes += os.path.getsize(full_p)

        is_valid = len(errors) == 0
        return ValidationResult(
            is_valid=is_valid,
            package_root=package_dir,
            manifest=manifest,
            errors=errors,
            warnings=warnings,
            landmarks_detected=landmarks_detected,
            asset_files=asset_files,
            total_size_bytes=total_size_bytes,
        )
