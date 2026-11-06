from fastapi import HTTPException
from models.class_ import Class, ClassRole
from models.user import UserRole
from core.objectid import parse_object_id


async def class_members(user, class_id):
    if user.role not in {UserRole.TEACHER, UserRole.SYSTEM_ADMIN}:
        raise HTTPException(status_code=403, detail="Teacher access required")
    class_oid = parse_object_id(class_id)
    classroom = await Class.get(class_oid) if class_oid else None
    if classroom is None:
        raise HTTPException(status_code=404, detail="Class not found")
    if user.role != UserRole.SYSTEM_ADMIN and not any(
        member.user_id == user.id and member.class_role == ClassRole.TEACHER
        for member in classroom.members
    ):
        raise HTTPException(status_code=403, detail="Teacher is not assigned as a teacher in this class")
    return [member.user_id for member in classroom.members]


async def can_view_learner(actor_id, learner_id):
    return await Class.find_one({
        "members": {"$elemMatch": {"user_id": parse_object_id(actor_id), "class_role": ClassRole.TEACHER.value}},
        "members.user_id": learner_id,
    }) is not None
