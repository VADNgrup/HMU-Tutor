from pydantic import BaseModel, EmailStr
from fastapi.security import HTTPBasicCredentials
from typing import Optional, Any

class UserSignIn(HTTPBasicCredentials):
    class Config:
        json_schema_extra = {
            "example": {"username": "OSCE_001", "password": "123456"}
        }

class UserCreate(BaseModel):
    name: str
    username: str
    password: str
    email: EmailStr
    role: str = "user"

    class Config:
        json_schema_extra = {
            "example": {
                "name": "Nguyen Van A",
                "username": "OSCE_001",
                "password": "123456",
                "email": "HMU@gmail.com",
                "role": "user"
            }
        }

class UserData(BaseModel):
    id: Any
    full_name: str
    username: Optional[str] = None
    email: EmailStr
    role: str

    class Config:
        json_schema_extra = {
            "example": {
                "id": "69a2f1b5f3c42f3227ac9405",
                "name": "Nguyen Van A",
                "username": "OSCE_001",
                "email": "HMU@gmail.com",
                "role": "user (không cần thiết gửi nếu từ trang user đăng ký)"
            }
        }