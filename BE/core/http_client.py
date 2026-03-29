import httpx
from config.config import Settings

class HTTPClient:
    client: httpx.AsyncClient = None

http_client = HTTPClient()

async def connect_to_http():
    if http_client.client is None:
        http_client.client = httpx.AsyncClient(
            limits=httpx.Limits(
                max_connections=Settings().HTTP_MAX_CONNECTIONS,
                max_keepalive_connections=20
            ),
            timeout=httpx.Timeout(Settings().HTTP_TIMEOUT)
        )
        print("HTTP Client Ready")

async def close_http():
    if http_client.client:
        await http_client.client.aclose()
        print("HTTP Client Closed")

def get_http_client() -> httpx.AsyncClient:
    return http_client.client