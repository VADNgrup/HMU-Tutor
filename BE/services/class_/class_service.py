from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from core.objectid import parse_object_id
from models import User, UserRole, Class
from schemas.class_.class_ import ClassCreate, ClassUpdate


async def create_class(db, class_in: ClassCreate) -> Class:
    new_class = Class(**class_in.model_dump())
    await new_class.insert()
    return new_class


async def bulk_create_classes(db, classes_in: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = {"success": 0, "failed": 0, "errors": [], "created_class_ids": []}
    for idx, data in enumerate(classes_in, start=1):
        try:
            existing = await Class.find_one(
                Class.name == data["name"],
                Class.academic_year == data["academic_year"],
            )
            if existing:
                results["errors"].append(f"Row {idx}: Class '{data['name']}' year {data['academic_year']} already exist")
                results["failed"] += 1
                continue

            new_class = Class(
                name=data["name"],
                academic_year=data["academic_year"],
                specialty_code=data.get("specialty_code"),
                is_active=True,
            )
            await new_class.insert()

            results["success"] += 1
            results["created_class_ids"].append(str(new_class.id))

        except Exception as e:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(e)}")

    return results


async def update_class(db, class_id: str, class_in: ClassUpdate) -> Optional[Class]:
    class_obj = await get_class(db, class_id)
    if not class_obj:
        return None

    update_data = class_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(class_obj, key, value)
    class_obj.updated_at = datetime.now(timezone.utc)

    await class_obj.save()
    return class_obj


async def delete_class(db, class_id: str) -> bool:
    class_obj = await get_class(db, class_id)
    if not class_obj:
        return False

    await class_obj.delete()
    return True


async def toggle_class_active(db, class_id: str) -> Optional[Class]:
    class_obj = await get_class(db, class_id)
    if not class_obj:
        return None

    class_obj.is_active = not class_obj.is_active
    class_obj.updated_at = datetime.now(timezone.utc)
    await class_obj.save()
    return class_obj


async def get_class(db, class_id: str) -> Optional[Class]:
    oid = parse_object_id(class_id)
    if oid is None:
        return None
    return await Class.get(oid)


async def get_classes(
    db,
    current_user: User,
    offset: int = 0,
    limit: int = 20,
) -> tuple[List[Class], int]:
    if current_user.role == UserRole.SYSTEM_ADMIN:
        total = await Class.find_all().count()
        classes = await Class.find_all(skip=offset, limit=limit).sort("-created_at").to_list()
    else:
        user_id = current_user.id
        query = {"members.user_id": user_id}
        total = await Class.find(query).count()
        classes = await Class.find(query, skip=offset, limit=limit).sort("-created_at").to_list()

    return list(classes), total


async def search_classes(
    db,
    name: Optional[str] = None,
    academic_year: Optional[str] = None,
    is_active: Optional[bool] = None,
    offset: int = 0,
    limit: int = 20,
) -> tuple[List[Class], int]:
    query: dict[str, Any] = {}
    if name:
        query["name"] = {"$regex": name, "$options": "i"}
    if academic_year:
        query["academic_year"] = academic_year
    if is_active is not None:
        query["is_active"] = is_active

    total = await Class.find(query).count()
    classes = await Class.find(query, skip=offset, limit=limit).sort("-created_at").to_list()

    return list(classes), total
