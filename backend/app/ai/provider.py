from openai import AsyncOpenAI

from app.core.config import settings

# DeepSeek uses an OpenAI-compatible API — same client, different base_url
_client = AsyncOpenAI(
    api_key=settings.DEEPSEEK_API_KEY,
    base_url=settings.DEEPSEEK_BASE_URL,
)


async def chat(messages: list[dict], model: str = "deepseek-chat", **kwargs) -> str:
    """Send a chat completion request to DeepSeek and return the text response."""
    response = await _client.chat.completions.create(
        model=model,
        messages=messages,
        **kwargs,
    )
    return response.choices[0].message.content


async def vision(image_url: str, prompt: str, model: str = "deepseek-chat") -> str:
    """Send an image + text prompt (for OCR / notes enhancement)."""
    response = await _client.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": image_url}},
                    {"type": "text", "text": prompt},
                ],
            }
        ],
    )
    return response.choices[0].message.content
