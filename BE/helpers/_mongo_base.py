from typing import TypeVar, Generic, List, Optional, Any, Dict, Type, Union
from beanie import Document, PydanticObjectId
from pydantic import BaseModel
from pymongo.collection import Collection, ReturnDocument
from pymongo.database import Database
from bson import ObjectId
from bson.errors import InvalidId
import re
import logging

T = TypeVar("T", bound=Document)

logger = logging.getLogger(__name__)


class MongoBaseHelper(Generic[T]):
    """
    Generic helper for MongoDB CRUD operations using Pydantic models.
    Follows the same pattern as CaStudy-BE's _mongo_base.py.
    """

    def __init__(self, collection_name: str, model_class: Type[T], db: Database):
        self.collection_name = collection_name
        self.collection: Collection = db[collection_name]
        self.model_class = model_class

    def _ensure_objectid(self, id: Any) -> Any:
        if isinstance(id, str) and ObjectId.is_valid(id):
            try:
                return ObjectId(id)
            except InvalidId:
                return id
        return id

    def get_all(self, filter_query: Dict = None, skip: int = 0, limit: int = 100, sort: List = None) -> List[T]:
        if filter_query is None:
            filter_query = {}
        cursor = self.collection.find(filter_query).skip(skip).limit(limit)
        if sort:
            cursor = cursor.sort(sort)
        return [self.model_class(**doc) for doc in cursor]

    def get_by_id(self, id: Any) -> Optional[T]:
        id = self._ensure_objectid(id)
        doc = self.collection.find_one({"_id": id})
        if doc:
            return self.model_class(**doc)
        return None

    def get_one(self, filter_query: Dict) -> Optional[T]:
        doc = self.collection.find_one(filter_query)
        if doc:
            return self.model_class(**doc)
        return None

    def create(self, item: T) -> T:
        data = item.model_dump(by_alias=True, exclude_none=True, mode='python')
        result = self.collection.insert_one(data)
        item.id = str(result.inserted_id)
        return item

    def create_many(self, items: List[T]) -> List[Any]:
        if not items:
            return []
        data_list = [item.model_dump(by_alias=True, exclude_none=True, mode='python') for item in items]
        result = self.collection.insert_many(data_list)
        return result.inserted_ids

    def update(self, id: Any, update_data: Union[Dict, T]) -> Optional[T]:
        id = self._ensure_objectid(id)
        if isinstance(update_data, BaseModel):
            update_dict = update_data.model_dump(exclude_unset=True, by_alias=True, mode='python')
        else:
            update_dict = update_data

        update_dict.pop("_id", None)

        updated_doc = self.collection.find_one_and_update(
            {"_id": id},
            {"$set": update_dict},
            return_document=ReturnDocument.AFTER
        )
        if updated_doc:
            return self.model_class(**updated_doc)
        return None

    def delete(self, id: Any) -> bool:
        id = self._ensure_objectid(id)
        result = self.collection.delete_one({"_id": id})
        return result.deleted_count > 0

    def count(self, filter_query: Dict = None) -> int:
        if filter_query is None:
            filter_query = {}
        return self.collection.count_documents(filter_query)

    def get_list_page(
        self,
        filter_dict: Dict = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None
    ) -> Dict[str, Any]:
        if filter_dict is None:
            filter_dict = {}

        total_records = self.collection.count_documents(filter_dict)
        skip = max(page - 1, 0) * page_size

        cursor = (
            self.collection.find(filter_dict)
            .skip(skip)
            .limit(page_size)
        )
        if sort:
            cursor = cursor.sort(sort)

        data = [self.model_class(**doc) for doc in cursor]

        return {
            "total_records": total_records,
            "data": data,
        }

    def search(
        self,
        search_text: str,
        search_fields: List[str],
        filter_dict: Dict = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None
    ) -> Dict[str, Any]:
        """
        Text search across multiple fields using regex.
        Returns paginated results.
        """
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

        return self.get_list_page(
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort,
        )
