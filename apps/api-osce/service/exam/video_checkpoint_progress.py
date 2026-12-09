"""Server-owned video progress. All writes use one attempt-scoped compare-and-set."""
from copy import deepcopy
from datetime import datetime, timedelta

from fastapi import HTTPException

from models.station_attempt import StationAttempt


class VideoCheckpointProgress:
    @staticmethod
    def initial():
        return {"version": 1, "revision": 0, "position_seconds": 0.0, "checkpoints": {}}

    @staticmethod
    def enabled(station):
        return bool(getattr(station, "video_duration_seconds", None) and station.checkpoints
                    and all(cp.time_limit_seconds and cp.time_limit_seconds > 0 for cp in station.checkpoints))

    @staticmethod
    def error(code, message):
        raise HTTPException(status_code=409, detail={"code": code, "message_vi": message})

    @staticmethod
    def view(attempt):
        return {"video_progress": attempt.video_progress, "server_time": datetime.utcnow()}

    async def change(self, attempt, station, action="read", *, checkpoint_id=None, answer_text="", payload=None):
        for _ in range(8):
            current = await StationAttempt.get(attempt.id)
            if current.status != "ACTIVE":
                if action in ("final", "read"):
                    return current, False
                self.error("VIDEO_ATTEMPT_CLOSED", "Trạm đã kết thúc. Hãy tải lại trạng thái.")
            if current.video_progress is None:
                self.error("VIDEO_LEGACY_ATTEMPT", "Lượt thi này dùng cơ chế video trước đây.")
            now = datetime.utcnow()
            state = deepcopy(current.video_progress)
            rows = state["checkpoints"]
            deadline = current.started_at + timedelta(seconds=current.time_limit) if current.started_at else None
            for row in rows.values():
                if row["status"] == "OPEN" and now >= row["deadline_at"]:
                    row.update(status="EXPIRED", closed_at=row["deadline_at"])

            pending = [cp for cp in station.checkpoints if str(cp.id) not in rows or rows[str(cp.id)]["status"] == "OPEN"]
            active = next((cp for cp in pending if str(cp.id) in rows), None)
            remaining_video = max(0.0, (now - current.started_at).total_seconds()) if current.started_at else 0.0
            remaining_video -= sum((min(now, row.get("closed_at", now)) - row["opened_at"]).total_seconds() for row in rows.values())
            play_limit = min(station.video_duration_seconds, max(0.0, remaining_video), pending[0].timestamp_seconds if pending else station.video_duration_seconds)
            supplied = payload or {}
            answers = supplied.get("answers", {key: value for key, value in supplied.items() if key not in ("video_position_seconds", "telemetry")})
            if not isinstance(answers, dict) or not set(answers) <= {str(cp.id) for cp in station.checkpoints}:
                raise HTTPException(status_code=422, detail="Câu trả lời không thuộc trạm đang thi.")
            if action in ("draft", "final") and active and deadline and now < deadline:
                row = rows[str(active.id)]
                if str(active.id) in answers and isinstance(answers[str(active.id)], str):
                    row["answer_text"] = answers[str(active.id)]
            position = supplied.get("video_position_seconds")
            if isinstance(position, (float, int)):
                state["position_seconds"] = max(state["position_seconds"], min(float(position), play_limit))

            if action == "open":
                identity = str(checkpoint_id)
                if identity not in {str(cp.id) for cp in station.checkpoints}:
                    raise HTTPException(status_code=422, detail="Câu hỏi không thuộc trạm đang thi.")
                if identity not in rows:
                    if not current.timer_started or not deadline or now >= deadline:
                        self.error("VIDEO_TIMER_NOT_RUNNING", "Đồng hồ trạm chưa bắt đầu hoặc đã hết giờ.")
                    if active or not pending or str(pending[0].id) != identity:
                        self.error("VIDEO_CHECKPOINT_ORDER", "Cần hoàn thành mốc câu hỏi trước đó.")
                    cp = pending[0]
                    if remaining_video + 0.1 < cp.timestamp_seconds:
                        self.error("VIDEO_CHECKPOINT_EARLY", "Video chưa đến mốc câu hỏi này.")
                    rows[identity] = {"status": "OPEN", "opened_at": now,
                                      "deadline_at": min(deadline, now + timedelta(seconds=cp.time_limit_seconds)), "answer_text": ""}
                    state["position_seconds"] = float(cp.timestamp_seconds)
            elif action in ("SUBMIT", "SKIP", "TIMEOUT"):
                row = rows.get(str(checkpoint_id))
                if not row:
                    self.error("VIDEO_CHECKPOINT_NOT_OPEN", "Câu hỏi chưa được mở.")
                if row["status"] == "OPEN":
                    if action == "TIMEOUT":
                        self.error("VIDEO_CHECKPOINT_NOT_EXPIRED", "Câu hỏi vẫn còn thời gian trả lời.")
                    row.update(status="SUBMITTED" if action == "SUBMIT" else "SKIPPED", closed_at=now,
                               answer_text=answer_text if action == "SUBMIT" else "")
            elif action == "final":
                for row in rows.values():
                    if row["status"] == "OPEN":
                        row.update(status="SUBMITTED" if row["answer_text"].strip() else "SKIPPED", closed_at=now)

            canonical = {identity: row["answer_text"] for identity, row in rows.items()}
            draft = {**canonical}
            changes = {"video_progress": state, "draft_payload": draft}
            if action == "final":
                changes.update(status="PENDING_GRADING", finished_at=now, submitted_payload=draft)
            if state == current.video_progress and draft == current.draft_payload and action != "final":
                return current, True
            state["revision"] += 1
            changed = await StationAttempt.get_motor_collection().update_one(
                {"_id": current.id, "status": "ACTIVE", "video_progress.revision": current.video_progress["revision"]},
                {"$set": changes},
            )
            if changed.modified_count:
                return await StationAttempt.get(current.id), True
        self.error("VIDEO_PROGRESS_CONFLICT", "Tiến độ vừa thay đổi. Hãy đồng bộ lại để tiếp tục.")
