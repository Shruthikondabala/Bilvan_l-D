from app.ai.provider import chat

SYSTEM_PROMPT = """You are an expert L&D course reviewer assisting an admin.
Given a course curriculum, check for:
1. Coverage gaps — outcomes that no session addresses
2. Assessment alignment — outcomes that have no questions mapped
3. Workload estimate — total learner hours
4. Any sessions that seem too short or too long for their content

Return a concise, actionable review comment that the admin can send to the trainer.
Be specific and constructive. Keep it under 200 words."""


async def review_course(curriculum_summary: str, assessment_summary: str) -> str:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": f"Curriculum:\n{curriculum_summary}\n\nAssessment:\n{assessment_summary}",
        },
    ]
    return await chat(messages)
