import asyncio
from passlib.context import CryptContext

from core.database import close_mongo, connect_to_mongo
from helpers import MediaAssetHelper, StationBankHelper, UserHelper, VideoCheckpointStationHelper
from models.enums import MediaType, QuestionType, RecordStatus, StationType, UserRole
from models.media_asset import MediaAsset
from models.station_bank import StationBank
from models.user import User
from models.video_checkpoint_station import QuestionOption, VideoCheckpointItem, VideoCheckpointStation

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

    station = await VideoCheckpointStation.find_one({"station_bank_id": bank.id})
    checkpoints_payload = [
        VideoCheckpointItem(
            timestamp_seconds=15,
            question_content="Truoc khi tien hanh thu thuat, thao tac an toan bat buoc dau tien la gi?",
            question_type=QuestionType.SINGLE_CHOICE,
            options=[
                QuestionOption(id="opt-1a", label="A", text="Doi chieu ho ten, ngay sinh nguoi benh va giai thich muc dich can thiep"),
                QuestionOption(id="opt-1b", label="B", text="Mang gang tay vo khuan ngay lap tuc ma khong can trao doi"),
                QuestionOption(id="opt-1c", label="C", text="Tiem ngay thuoc giam dau toan than"),
                QuestionOption(id="opt-1d", label="D", text="Boc lo toan bo co the nguoi benh"),
            ],
            accepted_answers=["opt-1a"],
            score=2.5,
            time_limit_seconds=45,
            explanation="Quy tac an toan nguoi benh bat buoc phai dinh danh chinh xac nguoi benh truoc moi can thiep y khoa.",
        ),
        VideoCheckpointItem(
            timestamp_seconds=35,
            question_content="Nhung nguyen tac sat khuan vung can thiep nao sau day la dung quy trinh? (Chon tat ca dap an dung)",
            question_type=QuestionType.MULTIPLE_CHOICE,
            options=[
                QuestionOption(id="opt-2a", label="A", text="Sat khuan tu trung tam ra ngoai vi theo hinh xoay oc"),
                QuestionOption(id="opt-2b", label="B", text="Dien sat khuan rong hon mep vung can thiep toi thieu 5cm"),
                QuestionOption(id="opt-2c", label="C", text="Dung gac da cham mep ngoai lau lai vao trung tam"),
                QuestionOption(id="opt-2d", label="D", text="Thoi bang mieng de dung dich con mau kho"),
            ],
            accepted_answers=["opt-2a", "opt-2b"],
            score=3.5,
            time_limit_seconds=60,
            explanation="Kiem soat nhiem khuan quy dinh di tu sach nhat ra ngoai vi va dien tiep xuc rong, khong dung lai gac bẩn.",
        ),
        VideoCheckpointItem(
            timestamp_seconds=60,
            question_content="Ke ten 2 dau hieu sinh ton hoac lam sang quan trong can kiem tra ngay sau khi hoan thanh thu thuat?",
            question_type=QuestionType.SHORT_ANSWER,
            options=None,
            accepted_answers=["mach", "huyet ap", "chay mau", "tri giac", "nhip tho", "spo2"],
            score=4.0,
            time_limit_seconds=60,
            explanation="Can danh gia ngay cac dau hieu sinh ton (mach, huyet ap, nhip tho) va vi tri vet can thiep de phong chay mau.",
        ),
    ]

    if not station:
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
    else:
        station.status = RecordStatus.ACTIVE
        station.video_asset_id = asset.id
        station.checkpoints = checkpoints_payload
        station.time_limit = 300
        await station.save()

    print(f"Seed completed successfully! Student: student01/123456, Admin: admin/admin123, Station ID: {station.id}")
    await close_mongo()


if __name__ == "__main__":
    asyncio.run(run_seed())