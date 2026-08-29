from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func
from uuid import UUID
from typing import List, Optional

from models.class_.class_member import ClassMember
from models.auth.user import User
from schemas.class_.class_member import ClassRole, ClassMemberResponse

async def add_member(
    db: AsyncSession, 
    class_id: UUID, 
    user_id: UUID, 
    class_role: ClassRole = ClassRole.RESIDENT
) -> Optional[ClassMember]:
    result = await db.execute(
        select(ClassMember).where(
            ClassMember.class_id == class_id, 
            ClassMember.user_id == user_id
        )
    )
    if result.scalar_one_or_none():
        return None 

    new_member = ClassMember(
        class_id=class_id, 
        user_id=user_id, 
        class_role=class_role
    )
    db.add(new_member)
    await db.commit()
    await db.refresh(new_member)
    return new_member

async def bulk_add_members(
    db: AsyncSession, 
    class_id: UUID, 
    user_ids: List[UUID], 
    class_role: ClassRole = ClassRole.RESIDENT
) -> List[ClassMember]:
    added_members = []
    for user_id in user_ids:
        member = await add_member(db, class_id, user_id, class_role)
        if member:
            added_members.append(member)
    return added_members

async def remove_member(db: AsyncSession, class_id: UUID, user_id: UUID) -> bool:
    result = await db.execute(
        delete(ClassMember).where(
            ClassMember.class_id == class_id, 
            ClassMember.user_id == user_id
        )
    )
    await db.commit()
    return result.rowcount > 0

async def assign_class_role(
    db: AsyncSession, 
    class_id: UUID, 
    user_id: UUID, 
    new_role: ClassRole
) -> Optional[ClassMember]:
    result = await db.execute(
        select(ClassMember).where(
            ClassMember.class_id == class_id, 
            ClassMember.user_id == user_id
        )
    )
    member = result.scalar_one_or_none()
    
    if not member:
        return None
        
    member.class_role = new_role
    await db.commit()
    await db.refresh(member)
    return member

async def get_class_roster(
    db: AsyncSession, 
    class_id: UUID, 
    offset: int = 0, 
    limit: int = 50
) -> tuple[List[ClassMemberResponse], int]:
    count_result = await db.execute(
        select(func.count(ClassMember.user_id)).
        where(ClassMember.class_id == class_id)
    )
    total = count_result.scalar()

    result = await db.execute(
        select(ClassMember, User.email, User.full_name, User.role)
        .join(User, ClassMember.user_id == User.id)
        .where(ClassMember.class_id == class_id)
        .offset(offset).limit(limit)
    )
    rows = result.all()

    roster = []
    for row in rows:
        member = row[0]
        roster.append(ClassMemberResponse(
            user_id=member.user_id,
            class_id=member.class_id,
            class_role=member.class_role,
            joined_at=member.joined_at,
            user_email=row[1],
            user_full_name=row[2],
            user_global_role=row[3].value
        ))
        
    return roster, total

async def check_membership(
    db: AsyncSession, 
    class_id: UUID, 
    user_id: UUID
) -> Optional[ClassMember]:
    result = await db.execute(
        select(ClassMember).where(
            ClassMember.class_id == class_id, 
            ClassMember.user_id == user_id
        )
    )
    return result.scalar_one_or_none()