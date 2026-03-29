import pymongo
from typing import Dict, Any

from helpers._mongo_base import BeanieBaseHelper
from models.tutor.chatbot_message import ChatbotMessage


class TutorHelper(BeanieBaseHelper[ChatbotMessage]):
    def __init__(self):
        super().__init__(ChatbotMessage)

    
