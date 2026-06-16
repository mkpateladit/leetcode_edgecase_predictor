# LeetCode Edge Case Predictor

AI-powered edge case prediction for your LeetCode solutions — right inside VS Code.

## Features

- **Static AST Analysis** — Detects `ZeroDivisionError`, `IndexError`, and infinite loop risks in your Python code before even talking to AI.
- **Gemini AI Predictions** — Uses Google Gemini 2.5 Flash to predict boundary and edge cases based on the problem description and your solution.
- **Structured Results** — View extracted constraints, AST flags, and detailed edge cases in a clean, side-by-side webview panel.

## Requirements

- The FastAPI backend must be running locally on `http://127.0.0.1:8000`.
- A valid `GEMINI_API_KEY` must be set in `backend/.env`.

## Setup

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 2. Extension

```bash
cd extension
npm install
npm run compile
```

Then press **F5** in VS Code to launch the Extension Development Host.

## Usage

1. Open your Python LeetCode solution in VS Code.
2. Optionally highlight the specific code you want analyzed.
3. Press **Ctrl+Shift+E** (or **Cmd+Shift+E** on Mac), or open the Command Palette and run **"Predict LeetCode Edge Cases"**.
4. Paste the full LeetCode problem description into the input box that appears.
5. A results panel will open beside your editor with the complete analysis.

## Extension Settings

No configuration required — the backend URL defaults to `http://127.0.0.1:8000`.

## Known Issues

- Only Python solutions are fully supported for AST analysis. Other languages will still receive AI-based predictions but no static analysis.
- Gemini API calls can take 5–20 seconds depending on code complexity.

## License

MIT
