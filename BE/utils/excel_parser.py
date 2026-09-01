from typing import List, Dict, Optional
import pandas as pd
from io import BytesIO
from pydantic import ValidationError

class ExcelParser:
    
    @staticmethod
    def parse_users_excel(file_bytes: bytes) -> List[Dict]:
        df = pd.read_excel(BytesIO(file_bytes))
        
        required_cols = ['email', 'full_name', 'role']
        missing_cols = [col for col in required_cols if col not in df.columns]
        if missing_cols:
            raise ValueError(f"Missing required columns: {missing_cols}")
        
        users = []
        for _, row in df.iterrows():
            users.append({
                'email': row['email'].strip(),
                'full_name': row['full_name'].strip(),
                'role': row['role'].strip().upper(),
                'specialty_code': row.get('specialty_code', '').strip() if pd.notna(row.get('specialty_code')) else None
            })
        
        return users
    
    @staticmethod
    def parse_classes_excel(file_bytes: bytes) -> List[Dict]:
        df = pd.read_excel(BytesIO(file_bytes))
        
        required_cols = ['name', 'academic_year']
        missing_cols = [col for col in required_cols if col not in df.columns]
        if missing_cols:
            raise ValueError(f"Missing required columns: {missing_cols}")
        
        classes = []
        for _, row in df.iterrows():
            classes.append({
                'name': row['name'].strip(),
                'academic_year': row['academic_year'].strip()
            })
        
        return classes
