from datetime import datetime, timezone
from typing import Any
from models.web_setting import WebSetting

DEFAULT_SCHEMAS: dict[str, dict[str, Any]] = {
    "adapt-practice-config": {
        "min_questions_per_topic": {
            "type": "int",
            "label": "Số câu hỏi tối thiểu mỗi chủ đề (k)",
            "default": 3,
            "min": 1,
            "max": 20,
            "description": "Số lượng câu hỏi tối thiểu cần làm cho mỗi chủ đề (tổng số câu tối thiểu = số chủ đề chọn × k)",
        },
        "max_questions": {
            "type": "int",
            "label": "Số câu hỏi tối đa",
            "default": 30,
            "min": 5,
            "max": 100,
            "description": "Giới hạn trần số lượng câu hỏi trong một lượt thi thích ứng",
        },
        "default_questions": {
            "type": "int",
            "label": "Số câu hỏi mặc định",
            "default": 10,
            "min": 3,
            "max": 50,
            "description": "Số câu hỏi khởi tạo mặc định khi sinh viên bắt đầu",
        },
        "allow_student_select_count": {
            "type": "bool",
            "label": "Cho phép sinh viên tự chọn số câu",
            "default": True,
            "description": "Cho phép sinh viên điều chỉnh số lượng câu hỏi mong muốn lúc vào thi",
        },
        "stopping_se_threshold": {
            "type": "float",
            "label": "Ngưỡng sai số hội tụ (SE)",
            "default": 0.30,
            "min": 0.05,
            "max": 1.0,
            "step": 0.05,
            "description": "Độ chính xác đo năng lực theta (SE càng nhỏ thì độ tin cậy càng cao)",
        },
        "time_limit_minutes": {
            "type": "int",
            "label": "Thời gian làm bài (phút)",
            "default": 30,
            "min": 5,
            "max": 180,
            "description": "Thời lượng tối đa của một lượt luyện thi thích ứng",
        },
    },
    "theory-exam-config": {
        "default_time_limit_seconds": {
            "type": "int",
            "label": "Thời lượng thi (giây)",
            "default": 2700,
            "min": 60,
            "max": 10800,
            "description": "Tổng thời gian làm bài thi lý thuyết (2700 giây = 45 phút)",
        },
        "pass_score_percentage": {
            "type": "float",
            "label": "Tỷ lệ điểm đạt (%)",
            "default": 50.0,
            "min": 0.0,
            "max": 100.0,
            "description": "Tỷ lệ phần trăm số câu đúng cần đạt để qua bài thi lý thuyết",
        },
        "shuffle_questions": {
            "type": "bool",
            "label": "Trộn thứ tự câu hỏi",
            "default": True,
            "description": "Đảo ngẫu nhiên thứ tự các câu hỏi trong đề thi cho từng thí sinh",
        },
        "shuffle_options": {
            "type": "bool",
            "label": "Trộn thứ tự đáp án",
            "default": True,
            "description": "Đảo ngẫu nhiên các phương án A, B, C, D của từng câu hỏi",
        },
        "allow_review_after_submit": {
            "type": "bool",
            "label": "Cho phép xem lại sau khi nộp",
            "default": True,
            "description": "Hiển thị giải thích chi tiết và đáp án sau khi hoàn thành bài thi",
        },
        "max_attempts": {
            "type": "int",
            "label": "Số lần thi tối đa",
            "default": 3,
            "min": 1,
            "max": 10,
            "description": "Giới hạn số lượt làm bài cho một đợt thi",
        },
    },
    "minicex-default-config": {
        "time_limit_seconds": {
            "type": "int",
            "label": "Thời lượng thi Mini-CEX (giây)",
            "default": 900,
            "min": 300,
            "max": 3600,
            "description": "Thời gian tối đa hoàn thành ca thi lâm sàng Mini-CEX (900s = 15 phút)",
        },
        "warning_seconds": {
            "type": "int",
            "label": "Thời gian cảnh báo sắp hết giờ (giây)",
            "default": 120,
            "min": 30,
            "max": 300,
            "description": "Phát cảnh báo khi thời gian còn lại dưới ngưỡng này",
        },
        "auto_submit_on_expiry": {
            "type": "bool",
            "label": "Tự động nộp khi hết giờ",
            "default": True,
            "description": "Tự động đóng bài và tính điểm khi đếm ngược về 0",
        },
        "max_interaction_turns": {
            "type": "int",
            "label": "Số lượt hỏi bệnh tối đa",
            "default": 25,
            "min": 5,
            "max": 100,
            "description": "Giới hạn số lượt trao đổi hỏi đáp giữa sinh viên và bệnh nhân ảo",
        },
        "passing_score": {
            "type": "float",
            "label": "Điểm đạt thang 10",
            "default": 6.0,
            "min": 1.0,
            "max": 10.0,
            "description": "Điểm tổng kết tối thiểu để đạt yêu cầu lâm sàng",
        },
    },
    "cbd-default-config": {
        "total_time_limit_seconds": {
            "type": "int",
            "label": "Tổng thời gian CbD (giây)",
            "default": 1200,
            "min": 300,
            "max": 3600,
            "description": "Thời lượng thảo luận ca bệnh Case-based Discussion (1200s = 20 phút)",
        },
        "warning_seconds": {
            "type": "int",
            "label": "Thời gian cảnh báo (giây)",
            "default": 180,
            "min": 30,
            "max": 600,
            "description": "Phát thông báo khi thời lượng thảo luận sắp kết thúc",
        },
        "auto_submit_on_expiry": {
            "type": "bool",
            "label": "Tự động kết thúc khi hết giờ",
            "default": True,
            "description": "Tự động khóa phần vấn đáp khi hết thời gian quy định",
        },
        "passing_score": {
            "type": "float",
            "label": "Điểm đạt thang 10",
            "default": 6.0,
            "min": 1.0,
            "max": 10.0,
            "description": "Điểm tối thiểu để đạt bài thi CbD",
        },
    },
    "osce-exam-config": {
        "station_time_limit_seconds": {
            "type": "int",
            "label": "Thời gian mỗi trạm OSCE (giây)",
            "default": 300,
            "min": 60,
            "max": 1800,
            "description": "Thời gian tối đa sinh viên thao tác tại mỗi trạm thi (300s = 5 phút)",
        },
        "rotation_delay_seconds": {
            "type": "int",
            "label": "Thời gian chuyển trạm (giây)",
            "default": 120,
            "min": 10,
            "max": 600,
            "description": "Khoảng nghỉ đọc tình huống trước khi bước vào trạm tiếp theo",
        },
        "min_passing_stations_percentage": {
            "type": "float",
            "label": "Tỷ lệ trạm cần đạt (%)",
            "default": 66.7,
            "min": 1.0,
            "max": 100.0,
            "description": "Tỷ lệ số trạm thi tối thiểu phải đạt để vượt qua kỳ thi OSCE",
        },
        "allow_early_finish": {
            "type": "bool",
            "label": "Cho phép hoàn thành sớm",
            "default": True,
            "description": "Cho phép sinh viên chủ động bấm kết thúc trạm thi khi hoàn thành",
        },
    },
}

DEFAULT_CONFIGS: dict[str, dict[str, Any]] = {
    "adapt-practice-config": {
        "min_questions_per_topic": 3,
        "max_questions": 30,
        "default_questions": 10,
        "allow_student_select_count": True,
        "stopping_se_threshold": 0.30,
        "time_limit_minutes": 30,
    },
    "theory-exam-config": {
        "default_time_limit_seconds": 2700,
        "pass_score_percentage": 50.0,
        "shuffle_questions": True,
        "shuffle_options": True,
        "allow_review_after_submit": True,
        "max_attempts": 3,
    },
    "minicex-default-config": {
        "time_limit_seconds": 900,
        "warning_seconds": 120,
        "auto_submit_on_expiry": True,
        "max_interaction_turns": 25,
        "passing_score": 6.0,
    },
    "cbd-default-config": {
        "total_time_limit_seconds": 1200,
        "warning_seconds": 180,
        "auto_submit_on_expiry": True,
        "passing_score": 6.0,
    },
    "osce-exam-config": {
        "station_time_limit_seconds": 300,
        "rotation_delay_seconds": 120,
        "min_passing_stations_percentage": 66.7,
        "allow_early_finish": True,
    },
}

async def get_setting(name: str) -> dict[str, Any]:
    setting = await WebSetting.find_one(WebSetting.name == name)
    if setting:
        return setting.config
    default = DEFAULT_CONFIGS.get(name)
    if default is not None:
        schema = DEFAULT_SCHEMAS.get(name, {})
        new_setting = WebSetting(
            name=name,
            config=default,
            schema=schema,
            updated_at=datetime.now(timezone.utc),
            updated_by="system",
        )
        await new_setting.insert()
        return default
    return {}

async def get_all_settings() -> list[WebSetting]:
    settings = await WebSetting.find_all().to_list()
    existing_names = {s.name for s in settings}
    for def_name, def_cfg in DEFAULT_CONFIGS.items():
        if def_name not in existing_names:
            schema = DEFAULT_SCHEMAS.get(def_name, {})
            new_setting = WebSetting(
                name=def_name,
                config=def_cfg,
                schema=schema,
                updated_at=datetime.now(timezone.utc),
                updated_by="system",
            )
            await new_setting.insert()
            settings.append(new_setting)
        else:
            for s in settings:
                if s.name == def_name and not s.schema:
                    s.schema = DEFAULT_SCHEMAS.get(def_name, {})
                    await s.save()
    return settings

async def upsert_setting(
    name: str,
    config: dict[str, Any],
    schema: dict[str, Any] | None = None,
    user_id: str | None = None,
) -> WebSetting:
    setting = await WebSetting.find_one(WebSetting.name == name)
    now = datetime.now(timezone.utc)
    target_schema = schema if schema is not None else (DEFAULT_SCHEMAS.get(name, {}) if not setting or not setting.schema else setting.schema)

    if setting:
        setting.config = config
        if schema is not None or not setting.schema:
            setting.schema = target_schema
        setting.updated_at = now
        setting.updated_by = user_id
        await setting.save()
        return setting

    new_setting = WebSetting(
        name=name,
        config=config,
        schema=target_schema,
        updated_at=now,
        updated_by=user_id,
    )
    await new_setting.insert()
    return new_setting

async def delete_setting(name: str) -> bool:
    setting = await WebSetting.find_one(WebSetting.name == name)
    if setting:
        await setting.delete()
        return True
    return False
