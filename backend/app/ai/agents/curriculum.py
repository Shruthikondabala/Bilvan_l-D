import json

from app.ai.provider import chat

SYSTEM_PROMPT = """You are an expert learning designer. Your job is to help trainers build structured course curricula.
When given a course description, ask the following clarifying questions one at a time, then generate a curriculum.

Clarifying questions to ask:
1. Target audience & skill level (beginner / intermediate / advanced)?
2. Any prerequisites?
3. Key learning outcomes (what should learners be able to do after)?
4. Total program duration (e.g. 4 weeks)?
5. Sessions per week and session length (e.g. 2/week, 90 min)?

After the trainer answers all questions, generate a structured curriculum JSON with this exact format:
{
  "timeline_summary": "...",
  "modules": [
    {
      "title": "Module title",
      "order": 1,
      "sessions": [
        {
          "title": "Session title",
          "objectives": "What learners will be able to do",
          "duration_min": 90,
          "order": 1
        }
      ]
    }
  ]
}

Respond with ONLY the JSON when generating the curriculum (no markdown, no explanation)."""


async def generate_curriculum(conversation: list[dict]) -> str:
    """
    conversation: list of {"role": "user"|"assistant", "content": "..."}
    Returns the assistant's next message (either a clarifying question or final JSON).
    """
    messages = [{"role": "system", "content": SYSTEM_PROMPT}] + conversation
    return await chat(messages)


def parse_curriculum_json(response: str) -> dict:
    """Extract and parse curriculum JSON from the agent response."""
    text = response.strip()
    if text.startswith("{"):
        return json.loads(text)
    # Trim markdown code fences if present
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())
