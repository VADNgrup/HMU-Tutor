from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from sqlalchemy.orm import selectinload
from uuid import uuid4, UUID
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from models.class_.class_ import Class
from models.class_.class_member import ClassMember
from models.auth.user import User, UserRole
from schemas.class_.class_ import ClassCreate, ClassUpdate

async def create_class(db: AsyncSession, class_in: ClassCreate) -> Class:
    new_class = Class(id=uuid4(), **class_in.model_dump())
    db.add(new_class)
    await db.commit()
    await db.refresh(new_class)
    return new_class

async def bulk_create_classes(db: AsyncSession, classes_in: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = {"success": 0, "failed": 0, "errors": [], "created_class_ids": []}
    for idx, data in enumerate(classes_in, start=1):
        try:
            existing = await db.execute(select(Class).where(Class.name == data["name"], Class.academic_year == data["academic_year"]))
            if existing.scalar_one_or_none():
                results["errors"].append(f"Row {idx}: Class '{data['name']}' year {data['academic_year']} already exist")
                results["failed"] += 1
                continue
            
            new_class = Class(
                id=str(uuid4()),
                name=data["name"],
                academic_year=data["academic_year"],
                is_active=True
            )
            db.add(new_class)
            await db.flush()
            
            results["success"] += 1
            results["created_class_ids"].append(new_class.id)
            
        except Exception as e:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(e)}")

    await db.commit()
    return results

async def update_class(db: AsyncSession, class_id: UUID, class_in: ClassUpdate) -> Optional[Class]:
    result = await db.execute(
        select(Class).where(Class.id == class_id)
    )
    class_obj = result.scalar_one_or_none()
    if not class_obj:
        return None

    update_data = class_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(class_obj, key, value)

    await db.commit()
    await db.refresh(class_obj)
    return class_obj

async def delete_class(db: AsyncSession, class_id: UUID) -> bool:
    result = await db.execute(
        select(Class).where(Class.id == class_id)
    )
    class_obj = result.scalar_one_or_none()
    
    if not class_obj:
        return False
        
    await db.delete(class_obj)
    await db.commit()
    return True

async def toggle_class_active(db: AsyncSession, class_id: UUID) -> Optional[Class]:
    result = await db.execute(
        select(Class).where(Class.id == class_id)
    )
    class_obj = result.scalar_one_or_none()
    
    if not class_obj:
        return None
        
    class_obj.is_active = not class_obj.is_active
    await db.commit()
    await db.refresh(class_obj)
    return class_obj

async def get_class(db: AsyncSession, class_id: UUID) -> Optional[Class]:
    result = await db.execute(
        select(Class).where(Class.id == class_id)
    )
    return result.scalar_one_or_none()

async def get_classes(
    db: AsyncSession, 
    current_user: User, 
    offset: int = 0, 
    limit: int = 20
) -> tuple[List[Class], int]:
    if current_user.role == UserRole.SYSTEM_ADMIN:
        count_result = await db.execute(
            select(func.count(Class.id))
        )
        total = count_result.scalar()

        result = await db.execute(
            select(Class).offset(offset).limit(limit).order_by(Class.created_at.desc())
        )
        classes = result.scalars().all()
    else:
        count_result = await db.execute(
            select(func.count(ClassMember.class_id))
            .join(Class, ClassMember.class_id == Class.id)
            .where(ClassMember.user_id == current_user.id)
        )
        total = count_result.scalar()

        result = await db.execute(
            select(Class)
            .join(ClassMember, ClassMember.class_id == Class.id)
            .where(ClassMember.user_id == current_user.id)
            .offset(offset).limit(limit)
            .order_by(Class.created_at.desc())
        )
        classes = result.scalars().all()

    return list(classes), total

async def search_classes(
    db: AsyncSession, 
    name: Optional[str] = None, 
    academic_year: Optional[str] = None, 
    is_active: Optional[bool] = None,
    offset: int = 0, 
    limit: int = 20
) -> tuple[List[Class], int]:
    conditions = []
    if name:
        conditions.append(Class.name.ilike(f"%{name}%"))
    if academic_year:
        conditions.append(Class.academic_year == academic_year)
    if is_active is not None:
        conditions.append(Class.is_active == is_active)

    where_clause = and_(*conditions) if conditions else True

    count_result = await db.execute(select(func.count(Class.id)).where(where_clause))
    total = count_result.scalar()

    result = await db.execute(
        select(Class).
        where(where_clause).
        offset(offset).
        limit(limit).
        order_by(Class.created_at.desc())
    )
    classes = result.scalars().all()

    return list(classes), total
