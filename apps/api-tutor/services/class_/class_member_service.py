from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from core.objectid import parse_object_id
from models.user import User
from models import Class, ClassMember
from schemas.class_.class_member import ClassMemberResponse, ClassRole


def _member_response(class_id: str, member: ClassMember) -> ClassMemberResponse:
    return ClassMemberResponse(
        user_id=str(member.user_id),
        class_id=str(class_id),
        class_role=member.class_role,
        joined_at=member.joined_at,
        user_email=member.user_email,
        user_full_name=member.user_full_name,
    )


async def add_member(
    db,
    class_id: str,
    user_id: str,
    class_role: ClassRole = ClassRole.RESIDENT,
) -> Optional[ClassMemberResponse]:
    class_oid = parse_object_id(class_id)
    user_oid = parse_object_id(user_id)
    if class_oid is None or user_oid is None:
        return None

    class_obj = await Class.get(class_oid)
    user = await User.get(user_oid)
    if not class_obj or not user:
        return None

    if any(member.user_id == user_oid for member in class_obj.members):
        return None

    new_member = ClassMember(
        user_id=user_oid,
        user_email=user.email,
        user_full_name=user.full_name,
        class_role=class_role,
    )
    class_obj.members.append(new_member)
    class_obj.updated_at = datetime.now(timezone.utc)
    await class_obj.save()
    return _member_response(str(class_obj.id), new_member)


async def bulk_add_class_members(db, class_id: str, members_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = {"success": 0, "failed": 0, "errors": []}
    for idx, data in enumerate(members_data, start=1):
        try:
            user = None
            if data.get("user_email"):
                user = await User.find_one(User.email == data["user_email"])
            if not user and data.get("bsnt_code"):
                user = await User.find_one(User.code == data["bsnt_code"])

            if not user:
                results["failed"] += 1
                results["errors"].append(f"Row {idx}: User not found")
                continue

            member = await add_member(db, class_id, str(user.id), ClassRole(data.get("class_role", "RESIDENT")))
            if not member:
                results["failed"] += 1
                results["errors"].append(f"Row {idx}: User is already a member of this class or class not found")
                continue

            results["success"] += 1
        except Exception as e:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(e)}")

    return results


async def remove_member(db, class_id: str, user_id: str) -> bool:
    class_oid = parse_object_id(class_id)
    user_oid = parse_object_id(user_id)
    if class_oid is None or user_oid is None:
        return False

    class_obj = await Class.get(class_oid)
    if not class_obj:
        return False

    original_count = len(class_obj.members)
    class_obj.members = [member for member in class_obj.members if member.user_id != user_oid]
    if len(class_obj.members) == original_count:
        return False

    class_obj.updated_at = datetime.now(timezone.utc)
    await class_obj.save()
    return True


async def assign_class_role(
    db,
    class_id: str,
    user_id: str,
    new_role: ClassRole,
) -> Optional[ClassMemberResponse]:
    class_oid = parse_object_id(class_id)
    user_oid = parse_object_id(user_id)
    if class_oid is None or user_oid is None:
        return None

    class_obj = await Class.get(class_oid)
    if not class_obj:
        return None

    for member in class_obj.members:
        if member.user_id == user_oid:
            member.class_role = new_role
            class_obj.updated_at = datetime.now(timezone.utc)
            await class_obj.save()
            return _member_response(str(class_obj.id), member)

    return None


async def get_class_roster(
    db,
    class_id: str,
    offset: int = 0,
    limit: int = 50,
) -> tuple[List[ClassMemberResponse], int]:
    class_obj = await Class.get(parse_object_id(class_id)) if parse_object_id(class_id) else None
    if not class_obj:
        return [], 0

    total = len(class_obj.members)
    members = class_obj.members[offset:offset + limit]
    roster = [_member_response(str(class_obj.id), member) for member in members]
    return roster, total


async def check_membership(
    db,
    class_id: str,
    user_id: str,
) -> Optional[ClassMember]:
    class_oid = parse_object_id(class_id)
    user_oid = parse_object_id(user_id)
    if class_oid is None or user_oid is None:
        return None

    class_obj = await Class.get(class_oid)
    if not class_obj:
        return None

    for member in class_obj.members:
        if member.user_id == user_oid:
            return member
    return None
