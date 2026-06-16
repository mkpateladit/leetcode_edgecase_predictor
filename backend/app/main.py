"""
main.py - FastAPI application entry point.

Exposes a single POST /analyze endpoint that:
  1. Validates the incoming request via Pydantic schemas.
  2. Runs static AST analysis on the user's code.
  3. Passes findings to the Gemini client for AI-powered edge case prediction.
  4. Returns the merged AnalysisResult as JSON.
"""

import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .ast_analyzer import analyze_code
from .gemini_client import analyze_with_gemini
from .schemas import AnalysisResult, AnalyzeRequest

# ---------------------------------------------------------------------------
# Logging configuration
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Startup / shutdown lifecycle
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load environment variables once at startup."""
    env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
    loaded = load_dotenv(dotenv_path=env_path)
    if loaded:
        logger.info(".env file loaded successfully.")
    else:
        logger.warning(
            ".env file not found or already loaded via shell environment. "
            "Ensure GEMINI_API_KEY is set."
        )
    yield
    logger.info("Application shutting down.")


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(
    title="LeetCode Edge Case Predictor",
    description=(
        "A backend service that combines static Python AST analysis with "
        "Google Gemini AI to predict edge cases for LeetCode solutions."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# CORS — allow the VS Code extension (running as a local webview) to call us.
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # Restrict to specific origins in production.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.get("/", tags=["Health"])
async def health_check():
    """Simple liveness probe."""
    return {"status": "ok", "service": "LeetCode Edge Case Predictor"}


@app.post(
    "/analyze",
    response_model=AnalysisResult,
    tags=["Analysis"],
    summary="Analyze a LeetCode solution for edge cases",
    response_description="Structured analysis containing constraints, AST flags, and predicted edge cases.",
)
async def analyze(request: AnalyzeRequest) -> AnalysisResult:
    """
    Accepts a LeetCode problem description and a Python solution, then returns
    a structured analysis with:
    - Extracted problem constraints
    - AST-detected code vulnerabilities
    - AI-predicted edge cases (via Gemini 2.5 Flash)
    """
    logger.info(
        f"POST /analyze — code length={len(request.user_code)} chars, "
        f"description length={len(request.problem_description)} chars."
    )

    # Step 1: Static AST analysis
    logger.info("Running static AST analysis...")
    try:
        ast_flags = analyze_code(request.user_code)
        logger.info(f"AST analysis returned {len(ast_flags)} flag(s).")
    except Exception as e:
        logger.error(f"Unexpected error during AST analysis: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Static analysis failed unexpectedly: {e}",
        )

    # Step 2: Gemini AI analysis
    logger.info("Dispatching to Gemini for AI-powered edge case prediction...")
    try:
        result: AnalysisResult = analyze_with_gemini(
            problem_desc=request.problem_description,
            user_code=request.user_code,
            ast_flags=ast_flags,
        )
    except EnvironmentError as e:
        logger.error(f"Environment configuration error: {e}")
        raise HTTPException(
            status_code=500,
            detail=str(e),
        )
    except RuntimeError as e:
        logger.error(f"Gemini analysis runtime error: {e}")
        raise HTTPException(
            status_code=502,
            detail=f"AI analysis service error: {e}",
        )
    except Exception as e:
        logger.error(f"Unexpected error during Gemini analysis: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Unexpected error during AI analysis: {e}",
        )

    logger.info("Analysis complete. Returning result to client.")
    return result
