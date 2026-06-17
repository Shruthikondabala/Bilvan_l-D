import json

from app.ai.provider import chat

SYSTEM_PROMPT = """You are an expert at synthesizing employee learning feedback.
You will receive multiple anonymous feedback entries for a course.

Generate a single combined report in this JSON format:
{
  "sentiment": "positive|mixed|negative",
  "themes": ["theme1", "theme2"],
  "strengths": "What the course did well (2-3 sentences)",
  "improvements": "What could be improved (2-3 sentences)",
  "representative_quotes": ["quote1", "quote2", "quote3"]
}

Rules:
- Never identify or hint at individual respondents.
- Quotes must be generalized/paraphrased to prevent identification.
- Be honest — if feedback is negative, say so.
- Respond with ONLY the JSON."""


async def synthesize_feedback(feedback_entries: list[dict]) -> dict:
    """
    feedback_entries: list of {"ratings": {...}, "comments": "..."}
    employee_id is stripped before this is called.
    """
    entries_text = "\n\n".join(
        f"Entry {i+1}:\nRatings: {json.dumps(e['ratings'])}\nComments: {e.get('comments', 'No comments')}"
        for i, e in enumerate(feedback_entries)
    )
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"Synthesize this feedback for {len(feedback_entries)} responses:\n\n{entries_text}"},
    ]
    response = await chat(messages)
    text = response.strip()
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())
