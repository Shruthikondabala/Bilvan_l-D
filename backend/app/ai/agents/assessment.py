import json

from app.ai.provider import chat

SYSTEM_PROMPT = """You are an expert assessment designer. Given a course curriculum, generate MCQ questions.

For each question output JSON in this format:
{
  "questions": [
    {
      "prompt": "Question text",
      "options": {"a": "...", "b": "...", "c": "...", "d": "..."},
      "answer_key": "b",
      "difficulty": "easy|medium|hard",
      "outcome_ref": "The learning outcome this maps to"
    }
  ]
}

Rules:
- Generate 3-5 questions per session/module outcome.
- Each question must have exactly 4 options (a, b, c, d).
- answer_key must be one of: a, b, c, d.
- Difficulty must be easy, medium, or hard.
- Respond with ONLY the JSON (no markdown, no explanation)."""


async def generate_assessment(curriculum_summary: str, num_questions: int = 10) -> dict:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": f"Generate {num_questions} MCQ questions for this curriculum:\n\n{curriculum_summary}",
        },
    ]
    response = await chat(messages)
    text = response.strip()
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())
