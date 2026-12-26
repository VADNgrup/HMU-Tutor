from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# .env nằm ở thư mục gốc dự án (cha của package kg_builder)
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    # MinIO
    minio_endpoint: str = "localhost:9000"
    minio_access_key: str = "admin"
    minio_secret_key: str = "Abcd@1234"
    minio_secure: bool = False
    minio_bucket: str = "vmedtas"

    # Neo4j
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "password"
    neo4j_database: str = "neo4j"

    # LLM
    llm_enabled: bool = True
    # "ollama" = Ollama cục bộ (API gốc, không cần key); "openai" = API tương thích OpenAI
    llm_provider: str = "ollama"
    llm_api_key: str = ""
    llm_base_url: str = "http://localhost:11434"
    llm_model: str = "gemma4:latest"
    llm_timeout: float = 600.0  # giây cho mỗi lần gọi (model cục bộ chạy chậm)
    llm_max_chars: int = 20000  # số ký tự tối đa của mỗi chương gửi cho LLM
    ollama_num_ctx: int = 16384  # cửa sổ ngữ cảnh; mặc định của Ollama quá nhỏ (2k-4k)

    # Storage prefixes
    wiki_prefix: str = "spaces/wikis"
    image_prefix: str = "spaces/images"
    tuple_prefix: str = "spaces/tuples"
    source_prefix: str = "spaces/sources"  # nơi lưu PDF gốc trên MinIO
    chapter_prefix: str = "spaces/chapters"  # văn bản gốc (OCR) của từng chương, dùng cho RAG

    # Processing
    chunk_size: int = 12000
    min_image_bytes: int = 2048
    # Cách tách chương: auto (mục lục nếu dùng được, không thì theo nội dung) | toc | content | pages
    chapter_split: str = "auto"

    # OCR cho PDF scan (cần cài Tesseract + gói tiếng Việt)
    ocr_enabled: bool = True
    ocr_language: str = "vie"
    ocr_dpi: int = 300
    ocr_workers: int = 4
    ocr_min_text_chars: int = 30  # trang có ít ký tự hơn được coi là trang scan
    tesseract_cmd: str = ""  # để trống = tự tìm trong PATH hoặc C:\Program Files\Tesseract-OCR
    tessdata_dir: str = ""

    # RAG (hỏi đáp trên dữ liệu đã build)
    embed_provider: str = ""  # để trống = giống llm_provider
    embed_base_url: str = ""  # để trống = giống llm_base_url
    embed_model: str = "bge-m3"  # model embedding đa ngữ, hỗ trợ tiếng Việt tốt
    embed_batch_size: int = 16
    rag_chunk_chars: int = 1500
    rag_chunk_overlap: int = 200
    rag_top_k: int = 6
    rag_max_context_chars: int = 12000
    rag_max_facts: int = 30
    rag_temperature: float = 0.2
    rag_index_chapters: bool = True  # index cả văn bản gốc của chương (nếu đã lưu trên MinIO)
    rag_auto_index: bool = True  # tự index sau mỗi lần build

    def make_embedder(self):
        from .rag import Embedder
        return Embedder(
            provider=self.embed_provider or self.llm_provider,
            base_url=self.embed_base_url or self.llm_base_url,
            model=self.embed_model, api_key=self.llm_api_key,
            timeout=self.llm_timeout, batch_size=self.embed_batch_size,
        )

    def make_rag(self, **kwargs):
        from .rag import RAGService
        return RAGService(self, **kwargs)

    def make_llm(self):
        """Tạo LLMExtractor, hoặc None khi tắt LLM / thiếu API key (với provider openai)."""
        if not self.llm_enabled:
            return None
        if self.llm_provider.lower() != "ollama" and not self.llm_api_key:
            return None
        from .llm_extractor import LLMExtractor
        llm = LLMExtractor(
            api_key=self.llm_api_key, base_url=self.llm_base_url, model=self.llm_model,
            provider=self.llm_provider, num_ctx=self.ollama_num_ctx,
            timeout=self.llm_timeout, max_chars=self.llm_max_chars,
        )
        llm.check()
        return llm

    def make_pdf_extractor(self):
        from .ocr import TesseractOCR
        from .pdf_extractor import PDFExtractor
        ocr = TesseractOCR(
            language=self.ocr_language, dpi=self.ocr_dpi,
            tesseract_cmd=self.tesseract_cmd, tessdata_dir=self.tessdata_dir,
            workers=self.ocr_workers,
        ) if self.ocr_enabled else None
        return PDFExtractor(
            min_image_bytes=self.min_image_bytes, ocr=ocr,
            ocr_min_text_chars=self.ocr_min_text_chars,
            chapter_split=self.chapter_split,
        )


settings = Settings()