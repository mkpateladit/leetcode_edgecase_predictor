"""
ast_analyzer.py - Static code analysis using Python's native ast module.

Scans user-submitted Python code and returns a list of potential vulnerability
strings based on detected AST node patterns.
"""

import ast
import logging
from typing import List

logger = logging.getLogger(__name__)


def analyze_code(source_code: str) -> List[str]:
    """
    Parse the given Python source code and detect common vulnerability patterns.

    Args:
        source_code: A string containing the user's Python solution code.

    Returns:
        A list of human-readable vulnerability warning strings. Returns an
        empty list if no issues are found or if the code cannot be parsed.
    """
    vulnerabilities: List[str] = []

    if not source_code or not source_code.strip():
        logger.warning("ast_analyzer received empty source code.")
        return vulnerabilities

    try:
        tree = ast.parse(source_code)
        logger.info("AST parsing successful. Walking nodes...")
    except SyntaxError as e:
        logger.error(f"AST parsing failed due to SyntaxError: {e}")
        vulnerabilities.append(
            f"SyntaxError in submitted code: {e.msg} at line {e.lineno}. "
            "Static analysis could not complete."
        )
        return vulnerabilities

    division_found = False
    subscript_found = False
    while_found = False

    for node in ast.walk(tree):
        # --- Check for ZeroDivisionError risk ---
        if isinstance(node, ast.BinOp):
            if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
                if not division_found:
                    line = getattr(node, "lineno", "?")
                    op_name = type(node.op).__name__
                    vulnerabilities.append(
                        f"Potential ZeroDivisionError: Found '{op_name}' operation "
                        f"near line {line}. Ensure the divisor is never zero."
                    )
                    logger.debug(f"Division/Mod node detected at line {line}.")
                    division_found = True

        # --- Check for IndexError / KeyError risk ---
        if isinstance(node, ast.Subscript):
            if not subscript_found:
                line = getattr(node, "lineno", "?")
                vulnerabilities.append(
                    f"Potential IndexError / KeyError: Found subscript (bracket) "
                    f"access near line {line}. Verify index bounds and key existence "
                    "before access, especially for empty inputs."
                )
                logger.debug(f"Subscript node detected at line {line}.")
                subscript_found = True

        # --- Check for Infinite Loop risk ---
        if isinstance(node, ast.While):
            if not while_found:
                line = getattr(node, "lineno", "?")
                vulnerabilities.append(
                    f"Potential Infinite Loop: Found 'while' loop near line {line}. "
                    "Confirm loop termination conditions are always reachable."
                )
                logger.debug(f"While loop node detected at line {line}.")
                while_found = True

    if not vulnerabilities:
        logger.info("AST analysis complete. No vulnerabilities detected.")
    else:
        logger.info(
            f"AST analysis complete. Found {len(vulnerabilities)} potential issue(s)."
        )

    return vulnerabilities
