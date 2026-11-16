import asyncio
from passlib.context import CryptContext

from core.database import close_mongo, connect_to_mongo
from helpers import MediaAssetHelper, StationBankHelper, UserHelper, VideoCheckpointStationHelper
from models.enums import MediaType, QuestionType, RecordStatus, StationType, UserRole
from models.media_asset import MediaAsset
from models.station_bank import StationBank
from models.user import User
from models.video_checkpoint_station import VideoCheckpointItem, VideoCheckpointStation

hash_helper = CryptContext(schemes=["bcrypt"], deprecated="auto")
user_helper = UserHelper()
media_helper = MediaAssetHelper()
bank_helper = StationBankHelper()
station_helper = VideoCheckpointStationHelper()


async def run_seed():
    await connect_to_mongo()

    student = await user_helper.get_by_username("student01")
    if not student:
        student = User(
            code="SV001",
            full_name="Sinh vien HMU",
            username="student01",
            password=hash_helper.hash("123456"),
            email="student01@hmu.edu.vn",
            role=UserRole.USER,
            google_sub="student01_sub",
        )
        student = await user_helper.create(student)
    else:
        student.password = hash_helper.hash("123456")
        await student.save()

    admin = await user_helper.get_by_username("admin")
    if not admin:
        admin = User(
            code="GV001",
            full_name="Admin Dao Tao",
            username="admin",
            password=hash_helper.hash("admin123"),
            email="admin@hmu.edu.vn",
            role=UserRole.ADMIN,
            google_sub="admin_sub",
        )
        admin = await user_helper.create(admin)
    else:
        admin.password = hash_helper.hash("admin123")
        await admin.save()

    asset = await MediaAsset.find_one({"original_filename": "video_demo.mp4"})
    if not asset:
        asset = MediaAsset(
            media_type=MediaType.VIDEO,
            object_key="content/station-resources/video_demo.mp4",
            original_filename="video_demo.mp4",
            mime_type="video/mp4",
            size_bytes=7525223,
        )
        asset = await media_helper.create(asset)
    else:
        asset.object_key = "content/station-resources/video_demo.mp4"
        await asset.save()

    bank = await StationBank.find_one({"title": "Ky nang Thu thuat Ngoai khoa", "type": StationType.VIDEO_CHECKPOINT})
    if not bank:
        bank = StationBank(
            title="Ky nang Thu thuat Ngoai khoa",
            specialty="Ngoai khoa",
            subject="Thu thuat lam sang",
            description="Ngan hang tram video danh gia ky nang thu thuat vo khuan va xu ly tai cho",
            type=StationType.VIDEO_CHECKPOINT,
            created_by=admin.id,
        )
        bank = await bank_helper.create(bank)

    await VideoCheckpointStation.get_motor_collection().delete_many({"station_bank_id": bank.id})
    checkpoints_payload = [
        VideoCheckpointItem(
            timestamp_seconds=15,
            question_content="Truoc khi tien hanh thu thuat, thao tac an toan bat buoc dau tien la gi?",
            question_type=QuestionType.SHORT_ANSWER,
            accepted_answers=["dinh danh", "doi chieu ho ten", "giai thich", "kiem tra thong tin"],
            score=3.0,
            time_limit_seconds=45,
            explanation="Quy tac an toan nguoi benh bat buoc phai dinh danh chinh xac nguoi benh truoc moi can thiep y khoa.",
        ),
        VideoCheckpointItem(
            timestamp_seconds=35,
            question_content="Neu ngan gon nguyen tac sat khuan vung da can thiep theo quy trinh vo khuan chuan.",
            question_type=QuestionType.SHORT_ANSWER,
            accepted_answers=["tu trong ra ngoai", "tu trung tam ra ngoai vi", "hinh xoay oc", "khong quay lai"],
            score=3.0,
            time_limit_seconds=60,
            explanation="Kiem soat nhiem khuan quy dinh di tu sach nhat ra ngoai vi va dien tiep xuc rong, khong dung lai gac ban.",
        ),
        VideoCheckpointItem(
            timestamp_seconds=60,
            question_content="Ke ten 2 dau hieu sinh ton hoac lam sang quan trong can kiem tra ngay sau khi hoan thanh thu thuat?",
            question_type=QuestionType.SHORT_ANSWER,
            accepted_answers=["mach", "huyet ap", "chay mau", "tri giac", "nhip tho", "spo2"],
            score=4.0,
            time_limit_seconds=60,
            explanation="Can danh gia ngay cac dau hieu sinh ton (mach, huyet ap, nhip tho) va vi tri vet can thiep de phong chay mau.",
        ),
    ]

    station = VideoCheckpointStation(
        station_bank_id=bank.id,
        status=RecordStatus.ACTIVE,
        title="Quy trinh can thiep thu thuat lam sang chuan",
        time_limit=300,
        video_asset_id=asset.id,
        instruction="Thi sinh theo doi video clip va tra loi cac cau hoi xuat hien tai tung moc checkpoint thoi gian.",
        checkpoints=checkpoints_payload,
        created_by=admin.id,
    )
    station = await station_helper.create(station)

    print(f"Seed completed successfully! Student: student01/123456, Admin: admin/admin123, Station ID: {station.id}")
    await close_mongo()


if __name__ == "__main__":
    asyncio.run(run_seed())