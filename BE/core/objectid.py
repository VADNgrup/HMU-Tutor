from beanie import PydanticObjectId

def parse_object_id(value: str | PydanticObjectId) -> PydanticObjectId | None:
    if isinstance(value, PydanticObjectId):
        return value
    try:
        return PydanticObjectId(value)
    except Exception:
        return None

def validate_object_id(value: str) -> str:
    if parse_object_id(value) is None:
        raise ValueError("Invalid ObjectId format")
    return value
