# """
# gemini_client.py - Google GenAI SDK integration for structured edge case analysis.

# Uses the Gemini 2.5 Flash model with enforced JSON structured output via
# a Pydantic response schema.
# """

# import logging
# import os
# from typing import List

# from google import genai
# from google.genai import types

# from .schemas import AnalysisResult, EdgeCase

# logger = logging.getLogger(__name__)

# SYSTEM_PROMPT = (
#     "You are a professional algorithms judge. Examine the LeetCode problem description, "
#     "the user's code, and the statically detected code vulnerabilities. "
#     "Target boundary limits (min/max values, empty arrays, null inputs, "
#     "identical/duplicate arrays) and output data matching the required schema structure perfectly."
# )


# def _get_client() -> genai.Client:
#     """
#     Instantiate and return a configured Google GenAI client.
#     Reads GEMINI_API_KEY from environment variables.

#     Raises:
#         EnvironmentError: If GEMINI_API_KEY is not set.
#     """
#     api_key = os.environ.get("GEMINI_API_KEY")
#     if not api_key:
#         raise EnvironmentError(
#             "GEMINI_API_KEY is not set. Please configure it in your .env file."
#         )
#     return genai.Client(api_key=api_key)


# def analyze_with_gemini(
#     problem_desc: str,
#     user_code: str,
#     ast_flags: List[str],
# ) -> AnalysisResult:
#     """
#     Send the problem description, user code, and AST vulnerability flags to
#     Gemini 2.5 Flash and return a structured AnalysisResult.

#     Args:
#         problem_desc: The full LeetCode problem description string.
#         user_code:    The user's Python solution code.
#         ast_flags:    A list of vulnerability strings from static AST analysis.

#     Returns:
#         An AnalysisResult Pydantic model populated by Gemini's response.

#     Raises:
#         RuntimeError: If the Gemini API call fails or returns an unexpected response.
#     """
#     logger.info("Initialising Gemini client and preparing prompt...")

#     client = _get_client()

#     # Build a structured user prompt with clear sections for Gemini to reason over.
#     ast_section = (
#         "\n".join(f"  - {flag}" for flag in ast_flags)
#         if ast_flags
#         else "  - None detected."
#     )

#     user_prompt = f"""## LeetCode Problem Description
# {problem_desc}

# ## User's Submitted Code
# ```python
# {user_code}
# ```

# ## Static AST Vulnerabilities Detected
# {ast_section}

# ---
# Based on all of the above:
# 1. Extract the key constraints from the problem description as a list of short strings.
# 2. Incorporate the AST vulnerabilities as-is into `ast_vulnerabilities`.
# 3. Predict at least 5 non-obvious edge cases. For each, provide the exact `input_data`,
#    the correct `expected_output`, and a concise `reasoning` explaining why it's tricky.

# Return your response strictly following the required JSON schema.
# """

#     logger.info("Sending request to Gemini 2.5 Flash with structured output config...")

#     try:
#         response = client.models.generate_content(
#             model="gemini-2.5-flash",
#             contents=[
#                 types.Content(
#                     role="user",
#                     parts=[types.Part(text=user_prompt)],
#                 )
#             ],
#             config=types.GenerateContentConfig(
#                 system_instruction=SYSTEM_PROMPT,
#                 response_mime_type="application/json",
#                 response_schema=AnalysisResult,
#                 temperature=0.2,
#             ),
#         )
#     except Exception as e:
#         logger.error(f"Gemini API call failed: {e}", exc_info=True)
#         raise RuntimeError(f"Gemini API request failed: {e}") from e

#     logger.info("Gemini response received. Parsing structured output...")

#     # The SDK automatically deserialises the JSON response into the Pydantic model
#     # when response_schema is provided. We access it via .parsed.
#     if hasattr(response, "parsed") and response.parsed is not None:
#         result: AnalysisResult = response.parsed
#         # Overlay the AST vulnerabilities so they are always present in the response,
#         # even if Gemini decided to omit them.
#         if ast_flags and not result.ast_vulnerabilities:
#             result.ast_vulnerabilities = ast_flags
#         logger.info(
#             f"Structured parse successful: "
#             f"{len(result.extracted_constraints)} constraints, "
#             f"{len(result.ast_vulnerabilities)} AST flags, "
#             f"{len(result.predicted_edge_cases)} edge cases."
#         )
#         return result

#     # Fallback: attempt manual JSON parse from the raw text.
#     logger.warning(
#         "response.parsed was None. Attempting manual JSON extraction from response text."
#     )
#     try:
#         import json

#         raw_text = response.text
#         data = json.loads(raw_text)
#         result = AnalysisResult(**data)
#         if ast_flags and not result.ast_vulnerabilities:
#             result.ast_vulnerabilities = ast_flags
#         logger.info("Manual JSON fallback parse successful.")
#         return result
#     except Exception as parse_error:
#         logger.error(
#             f"Manual JSON parse also failed: {parse_error}. "
#             f"Raw response text: {getattr(response, 'text', 'N/A')}",
#             exc_info=True,
#         )
#         raise RuntimeError(
#             "Gemini returned a response that could not be parsed into AnalysisResult. "
#             f"Detail: {parse_error}"
#         ) from parse_error

"""
gemini_client.py - Google GenAI SDK integration for structured edge case analysis.

Uses the Gemini 2.5 Flash model with enforced JSON structured output via
a Pydantic response schema.
"""

import logging
import os
from typing import List

from google import genai
from google.genai import types
from dotenv import load_dotenv

from .schemas import AnalysisResult, EdgeCase

logger = logging.getLogger(__name__)

# Force load the .env file globally when the module imports
load_dotenv()

SYSTEM_PROMPT = (
    "You are a professional algorithms judge. Examine the LeetCode problem description, "
    "the user's code, and the statically detected code vulnerabilities. "
    "Target boundary limits (min/max values, empty arrays, null inputs, "
    "identical/duplicate arrays) and output data matching the required schema structure perfectly."
)


def _get_client() -> genai.Client:
    """
    Instantiate and return a configured Google GenAI client.
    Reads GEMINI_API_KEY from environment variables.
    """
    # Double check environment reading
    api_key = os.getenv("GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY")
    
    if not api_key:
        raise EnvironmentError(
            "GEMINI_API_KEY is not set. Please configure it in your .env file."
        )
    return genai.Client(api_key=api_key)


def analyze_with_gemini(
    problem_desc: str,
    user_code: str,
    ast_flags: List[str],
) -> AnalysisResult:
    """
    Send the problem description, user code, and AST vulnerability flags to
    Gemini 2.5 Flash and return a structured AnalysisResult.
    """
    logger.info("Initialising Gemini client and preparing prompt...")

    client = _get_client()

    ast_section = (
        "\n".join(f"  - {flag}" for flag in ast_flags)
        if ast_flags
        else "  - None detected."
    )

    # Cleaned, safely closed triple-quoted f-string block
    user_prompt = (
        f"## LeetCode Problem Description\n"
        f"{problem_desc}\n\n"
        f"## User's Submitted Code\n"
        f"```python\n{user_code}\n```\n\n"
        f"## Static AST Vulnerabilities Detected\n"
        f"{ast_section}\n\n"
        f"---\n"
        f"Based on all of the above:\n"
        f"1. Extract the key constraints from the problem description as a list of short strings.\n"
        f"2. Incorporate the AST vulnerabilities as-is into `ast_vulnerabilities`.\n"
        f"3. Predict at least 5 non-obvious edge cases. For each, provide the exact `input_data`,\n"
        f"   the correct `expected_output`, and a concise `reasoning` explaining why it's tricky.\n\n"
        f"Return your response strictly following the required JSON schema."
    )

    logger.info("Sending request to Gemini 2.5 Flash with structured output config...")

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                types.Content(
                    role="user",
                    parts=[types.Part(text=user_prompt)],
                )
            ],
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=AnalysisResult,
                temperature=0.2,
              ),
         )
    except Exception as e:
        logger.error(f"Gemini API call failed: {e}", exc_info=True)
        raise RuntimeError(f"Gemini API request failed: {e}") from e

    logger.info("Gemini response received. Parsing structured output...")

    if hasattr(response, "parsed") and response.parsed is not None:
        result: AnalysisResult = response.parsed
        if ast_flags and not result.ast_vulnerabilities:
            result.ast_vulnerabilities = ast_flags
        return result

    # Fallback parsing mechanics
    try:
        import json
        raw_text = response.text
        data = json.loads(raw_text)
        result = AnalysisResult(**data)
        if ast_flags and not result.ast_vulnerabilities:
            result.ast_vulnerabilities = ast_flags
        return result
    except Exception as parse_error:
        logger.error(f"Manual JSON parse failed: {parse_error}", exc_info=True)
        raise RuntimeError(f"Gemini response could not be parsed: {parse_error}")