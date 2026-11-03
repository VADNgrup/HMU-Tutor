from core.objectid import parse_object_id
from pymongo.errors import DuplicateKeyError
from models.class_ import Class
from datetime import datetime, timezone
from models import LearningProfile, User


async def auto_create_profile(user_id: str, db):
    user_oid = parse_object_id(user_id)
    if user_oid is None:
        return None

    existing = await LearningProfile.find_one(LearningProfile.user_id == user_oid)
    if existing:
        return existing

    user = await User.get(user_oid)
    if user is None:
        return None
    profile = LearningProfile(user_id=user_oid, specialty_code=user.specialty_code)
    try:
        await profile.insert()
    except DuplicateKeyError:
        return await LearningProfile.find_one({"user_id": user_oid})
    return profile


async def get_profile_by_user_id(user_id: str, db):
    user_oid = parse_object_id(user_id)
    if user_oid is None:
        return None
    from services.learning.learning_profile_updater import LearningProfileUpdater
    return await LearningProfileUpdater().refresh(user_oid)


async def get_profiles_by_class_id(class_id: str, db):
    class_oid = parse_object_id(class_id)
    if class_oid is None:
        return []

    class_obj = await Class.get(class_oid)
    if not class_obj or not class_obj.members:
        return []

    user_ids = [member.user_id for member in class_obj.members]
    from services.learning.learning_profile_updater import LearningProfileUpdater
    from services.training.topic_graph_service import TopicGraphService
    graph = await TopicGraphService().load()
    profiles = await LearningProfile.find({"user_id": {"$in": user_ids}}).to_list()
    return [await LearningProfileUpdater().refresh(profile.user_id, graph) for profile in profiles]


async def sync_profile_specialty(user_id: str, specialty_code: str | None) -> None:
    user_oid = parse_object_id(user_id)
    if user_oid is None:
        return
    await LearningProfile.find({"user_id": user_oid}).update({"$set": {
        "specialty_code": specialty_code,
        "graph_version": None,
        "updated_at": datetime.now(timezone.utc),
    }, "$inc": {"progress_version": 1}})
