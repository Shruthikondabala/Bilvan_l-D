import json

from app.ai.provider import chat

SYSTEM_PROMPT = """You are an expert assessment designer. You will receive a transcript from a live training session.

Your job:
1. Identify all distinct topics/concepts covered in the transcript.
2. Generate 2–3 MCQ questions per topic (minimum 5 questions, maximum 20 total).
3. Questions must be directly based on what was discussed in the transcript.

Output ONLY valid JSON — no markdown, no extra text:
{
  "topic_summary": "One-sentence summary of topics covered",
  "questions": [
    {
      "prompt": "Question text",
      "options": {"a": "...", "b": "...", "c": "...", "d": "..."},
      "answer_key": "b",
      "difficulty": "easy|medium|hard",
      "outcome_ref": "The topic/concept this question tests"
    }
  ]
}

Rules:
- Exactly 4 options per question (a, b, c, d).
- answer_key must be one of: a, b, c, d.
- Mix difficulty: ~40% easy, 40% medium, 20% hard.
- Do NOT invent content not mentioned in the transcript."""


async def generate_from_transcript(transcript_text: str) -> dict:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                "Generate MCQ questions from this session transcript:\n\n"
                + transcript_text[:10000]
            ),
        },
    ]
    response = await chat(messages)
    text = response.strip()
    if "```" in text:
        parts = text.split("```")
        text = parts[1] if len(parts) > 1 else parts[0]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())
