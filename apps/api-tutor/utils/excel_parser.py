from typing import List, Dict, Optional
import pandas as pd
from io import BytesIO
import json
from pydantic import ValidationError

class ExcelParser:

    @staticmethod
    def parse_questions_excel(file_bytes: bytes) -> List[Dict]:
        df = pd.read_excel(BytesIO(file_bytes)).fillna("")
        required_cols = ['code', 'type', 'stem']
        missing_cols = [col for col in required_cols if col not in df.columns]
        if missing_cols:
            raise ValueError(f"Missing required columns: {missing_cols}")

        def parse_array(row, column):
            value = row.get(column)
            if value is None or pd.isna(value) or not str(value).strip():
                return []
            parsed = json.loads(str(value))
            if not isinstance(parsed, list):
                raise ValueError(f"{column} must contain a JSON array")
            return parsed

        questions = []
        for _, row in df.iterrows():
            question_type = str(row['type']).strip().upper()
            content = {
                'type': question_type,
                'stem': str(row['stem']).strip() if pd.notna(row['stem']) else '',
                'explanation': str(row.get('explanation', '')).strip() or None,
            }
            if question_type == 'MCQ':
                content['mcq_content'] = {
                    'options': [
                        {'key': key.upper(), 'text': str(row[f'option_{key}']).strip()}
                        for key in 'abcdef'
                        if str(row.get(f'option_{key}', '')).strip()
                    ],
                    'correct_key': str(row.get('correct_key', '')).strip().upper(),
                }
            elif question_type == 'SA':
                content['sa_content'] = {
                    'reference_answer': str(row.get('reference_answer', '')).strip() or None,
                    'answer_points': parse_array(row, 'answer_points'),
                }
            questions.append({
                'code': str(row['code']).strip(),
                'topic_codes': parse_array(row, 'topic_codes'),
                'competency_refs': parse_array(row, 'competency_refs'),
                'content': content,
            })
        return questions
    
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
                'academic_year': row['academic_year'].strip(),
                'specialty_code': str(row['specialty_code']).strip() if pd.notna(row.get('specialty_code')) else None
            })
        
        return classes
