from typing import TypeVar, Generic, List, Optional, Any, Dict, Type, Union
from beanie import Document, PydanticObjectId
from pydantic import BaseModel
import re

T = TypeVar("T", bound=Document)

class BeanieBaseHelper(Generic[T]):
    def __init__(self, model_class: Type[T]):
        self.model_class = model_class

    def _ensure_objectid(self, document_id: Any) -> Any:
        if isinstance(document_id, str):
            try:
                return PydanticObjectId(document_id)
            except Exception:
                return document_id
        return document_id

    async def get_all(self, filter_query: Dict = None, skip: int = 0, limit: int = 100, sort: Any = None) -> List[T]:
        if filter_query is None:
            filter_query = {}
        
        query = self.model_class.find(filter_query).skip(skip).limit(limit)
        if sort:
            query = query.sort(sort)
            
        return await query.to_list()

    async def get_by_id(self, document_id: Any) -> Optional[T]:
        document_id = self._ensure_objectid(document_id)
        return await self.model_class.get(document_id)

    async def get_one(self, filter_query: Dict) -> Optional[T]:
        return await self.model_class.find_one(filter_query)

    async def create(self, item: T) -> T:
        return await item.insert()

    async def create_many(self, items: List[T]) -> List[PydanticObjectId]:
        if not items:
            return []
        result = await self.model_class.insert_many(items)
        return result.inserted_ids

    async def update(self, document_id: Any, update_data: Union[Dict, BaseModel]) -> Optional[T]:
        document_id = self._ensure_objectid(document_id)
        
        doc = await self.model_class.get(document_id)
        if not doc:
            return None

        if isinstance(update_data, BaseModel):
            update_dict = update_data.model_dump(exclude_unset=True, by_alias=True)
        else:
            update_dict = update_data

        update_dict.pop("_id", None)
        update_dict.pop("id", None)

        if update_dict:
            await doc.update({"$set": update_dict})
            
        return doc

    async def delete(self, document_id: Any) -> bool:
        document_id = self._ensure_objectid(document_id)
        result = await self.model_class.find_one({"_id": document_id}).delete()
        return result.deleted_count > 0

    async def count(self, filter_query: Dict = None) -> int:
        if filter_query is None:
            filter_query = {}
        return await self.model_class.find(filter_query).count()
    
    # nếu chưa tồn tại thì thêm mới, nếu đã có thì update
    async def upsert(self, filter_query: Dict, update_data: Union[Dict, BaseModel]) -> T:
        if isinstance(update_data, BaseModel):
            update_dict = update_data.model_dump(exclude_unset=True, by_alias=True)
        else:
            update_dict = update_data

        update_dict.pop("_id", None)
        update_dict.pop("id", None)

        from pymongo import ReturnDocument
        doc = await self.model_class.find_one(filter_query).upsert(
            {"$set": update_dict}, 
            on_insert=self.model_class(**update_dict), 
            response_type="NEW_DOCUMENT"
        )
        return doc

    async def sample_random(self, filter_query: Dict = None, size: int = 1) -> List[T]:
        if filter_query is None:
            filter_query = {}

        pipeline = [{"$match": filter_query}, {"$sample": {"size": size}}]
        return await self.model_class.aggregate(pipeline, projection_model=self.model_class).to_list()

    async def get_list_page(
        self,
        filter_dict: Dict = None,
        page: int = 1,
        page_size: int = 20,
        sort: Any = None
    ) -> Dict[str, Any]:
        if filter_dict is None:
            filter_dict = {}

        query = self.model_class.find(filter_dict)
        total_records = await query.count()
        
        skip = max(page - 1, 0) * page_size
        query = query.skip(skip).limit(page_size)
        
        if sort:
            query = query.sort(sort)
            
        data = await query.to_list()

        return {
            "total_records": total_records,
            "data": data,
        }

    async def search(
        self,
        search_text: str,
        search_fields: List[str],
        filter_dict: Dict = None,
        page: int = 1,
        page_size: int = 20,
        sort: Any = None
    ) -> Dict[str, Any]:
       
        if filter_dict is None:
            filter_dict = {}

        if search_text:
            escaped = re.escape(search_text)
            or_conditions = [
                {field: {"$regex": escaped, "$options": "i"}}
                for field in search_fields
            ]
            if or_conditions:
                filter_dict = {**filter_dict, "$or": or_conditions}

        return await self.get_list_page(
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort,
        )

