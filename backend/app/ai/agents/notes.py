import json

from app.ai.provider import chat, vision

OCR_PROMPT = """You are a notes processing assistant. The image contains handwritten or typed notes.

1. Perform OCR — extract all text accurately.
2. Structure the content: use clear headings, bullet points, numbered lists, and code blocks where appropriate.
3. Identify the primary technology or subject (e.g. "React", "Python", "AWS", "Data Science").
4. Return a JSON response with this format:
{
  "technology": "detected technology/subject",
  "folder": "slugified-folder-name",
  "structured_content": "Full structured markdown content here"
}

Respond with ONLY the JSON."""

DOCUMENT_PROMPT = """You are a notes processing assistant. The following is raw text from an uploaded document.

1. Clean and structure the content: headings, bullet points, numbered lists, code blocks.
2. Identify the primary technology or subject.
3. Return a JSON response:
{
  "technology": "detected technology/subject",
  "folder": "slugified-folder-name",
  "structured_content": "Full structured markdown content here"
}

Respond with ONLY the JSON."""


async def process_image_note(image_url: str) -> dict:
    response = await vision(image_url, OCR_PROMPT)
    return _parse(response)


async def process_text_note(raw_text: str) -> dict:
    messages = [
        {"role": "system", "content": DOCUMENT_PROMPT},
        {"role": "user", "content": raw_text},
    ]
    response = await chat(messages)
    return _parse(response)


def _parse(response: str) -> dict:
    text = response.strip()
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())
