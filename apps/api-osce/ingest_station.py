import argparse
import asyncio
import os
import sys
import tempfile

from beanie import PydanticObjectId

from core.database import close_mongo, connect_to_mongo
from service.simulation_3d.ingestion.importer import StationIngestionImporter
from service.simulation_3d.ingestion.validator import StationIngestionValidator


async def run_ingestion(package_dir: str, package_zip: str | None, bank_id: str | None):
    target_dir = package_dir
    temp_dir_obj = None

    if package_zip:
        if not os.path.isfile(package_zip):
            print(f"[ERROR] Zip file not found: {package_zip}")
            sys.exit(1)
        temp_dir_obj = tempfile.TemporaryDirectory()
        try:
            target_dir = StationIngestionValidator.extract_zip_safely(package_zip, temp_dir_obj.name)
        except Exception as e:
            print(f"[ERROR] Failed to extract zip: {e}")
            sys.exit(1)

    if not target_dir or not os.path.isdir(target_dir):
        print(f"[ERROR] Target directory not found: {target_dir}")
        sys.exit(1)

    print(f"[*] Validating package at: {target_dir}")
    val_res = StationIngestionValidator.validate_package(target_dir)

    if not val_res.is_valid:
        print("[ERROR] Validation failed with errors:")
        for err in val_res.errors:
            print(f"  - {err}")
        sys.exit(1)

    print(f"[+] Validation OK! Detected {len(val_res.landmarks_detected)} landmarks: {val_res.landmarks_detected}")

    print("[*] Connecting to database...")
    await connect_to_mongo()

    bank_oid = None
    if bank_id:
        try:
            bank_oid = PydanticObjectId(bank_id)
        except Exception:
            print(f"[WARNING] Invalid bank_id: {bank_id}, fallback to auto bank")

    print("[*] Uploading assets to MinIO and syncing MongoDB...")
    importer = StationIngestionImporter()
    import_res = await importer.import_package(
        validation_result=val_res,
        station_bank_id=bank_oid,
    )

    await close_mongo()

    if temp_dir_obj:
        temp_dir_obj.cleanup()

    if not import_res.success:
        print("[ERROR] Import failed:")
        for err in import_res.errors:
            print(f"  - {err}")
        sys.exit(1)

    print("\n=======================================================")
    print(f"[SUCCESS] Station '{import_res.station_code}' ingested successfully!")
    print(f"  - Station ID: {import_res.station_id}")
    print(f"  - Title: {import_res.title}")
    print(f"  - Specialty: {import_res.specialty}")
    print(f"  - Time Limit: {import_res.time_limit}s")
    print(f"  - Assets Uploaded: {import_res.asset_count}")
    print(f"  - Total Size: {import_res.total_size_bytes} bytes")
    print(f"  - Preview URL: {import_res.preview_url}")
    print(f"  - Status: {import_res.status}")
    print("=======================================================\n")


def main():
    parser = argparse.ArgumentParser(description="HMU-Tutor OSCE 3D Station Ingestion Tool")
    parser.add_argument("--package-dir", type=str, default="", help="Path to station package folder")
    parser.add_argument("--package-zip", type=str, default="", help="Path to station package .zip file")
    parser.add_argument("--bank-id", type=str, default="", help="Optional Station Bank ID")

    args = parser.parse_args()

    if not args.package_dir and not args.package_zip:
        parser.print_help()
        sys.exit(1)

    asyncio.run(run_ingestion(args.package_dir, args.package_zip, args.bank_id or None))


if __name__ == "__main__":
    main()
