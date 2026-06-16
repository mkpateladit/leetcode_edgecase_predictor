// /**
//  * extension.ts — LeetCode Edge Case Predictor VS Code Extension
//  *
//  * Workflow:
//  *  1. User triggers "Predict LeetCode Edge Cases" from the command palette
//  *     or the editor context menu (or via Ctrl+Shift+E / Cmd+Shift+E).
//  *  2. The extension grabs highlighted code (or the whole file if nothing selected).
//  *  3. A multi-step input flow collects the LeetCode problem description.
//  *  4. An HTTP POST is sent to the local FastAPI backend at http://127.0.0.1:8000/analyze.
//  *  5. Results are rendered in an elegant VS Code WebviewPanel side-by-side.
//  */

// import * as vscode from "vscode";

// // ---------------------------------------------------------------------------
// // Types mirroring backend Pydantic schemas
// // ---------------------------------------------------------------------------
// interface EdgeCase {
//   input_data: string;
//   expected_output: string;
//   reasoning: string;
// }

// interface AnalysisResult {
//   extracted_constraints: string[];
//   ast_vulnerabilities: string[];
//   predicted_edge_cases: EdgeCase[];
// }

// // ---------------------------------------------------------------------------
// // Constants
// // ---------------------------------------------------------------------------
// const BACKEND_URL = "http://127.0.0.1:8000/analyze";
// const PANEL_TITLE = "Edge Case Analysis";
// const COMMAND_ID = "leetcode-predictor.analyze";

// // ---------------------------------------------------------------------------
// // Extension activation
// // ---------------------------------------------------------------------------
// export function activate(context: vscode.ExtensionContext): void {
//   console.log("[LeetCode Predictor] Extension activated.");

//   const disposable = vscode.commands.registerCommand(
//     COMMAND_ID,
//     async () => {
//       await runAnalysis(context);
//     }
//   );

//   context.subscriptions.push(disposable);
// }

// export function deactivate(): void {
//   console.log("[LeetCode Predictor] Extension deactivated.");
// }

// // ---------------------------------------------------------------------------
// // Main command handler
// // ---------------------------------------------------------------------------
// async function runAnalysis(context: vscode.ExtensionContext): Promise<void> {
//   // --- Step 1: Get the active editor and extract code ---
//   const editor = vscode.window.activeTextEditor;
//   if (!editor) {
//     vscode.window.showErrorMessage(
//       "LeetCode Predictor: No active text editor found. Please open your solution file first."
//     );
//     return;
//   }

//   const selection = editor.selection;
//   const userCode = selection.isEmpty
//     ? editor.document.getText()
//     : editor.document.getText(selection);

//   if (!userCode.trim()) {
//     vscode.window.showErrorMessage(
//       "LeetCode Predictor: The editor is empty. Please open or write your solution first."
//     );
//     return;
//   }

//   console.log(
//     `[LeetCode Predictor] Code extracted: ${userCode.length} characters ` +
//     `(${selection.isEmpty ? "full file" : "selection"}).`
//   );

//   // --- Step 2: Collect the problem description from the user ---
//   const problemDescription = await vscode.window.showInputBox({
//     title: "LeetCode Problem Description",
//     prompt:
//       "Paste the full LeetCode problem description (title, constraints, examples) here.",
//     placeHolder:
//       'e.g. "Given an array of integers nums, return indices of the two numbers such that they add up to target..."',
//     ignoreFocusOut: true,
//     validateInput: (value: string) => {
//       if (!value || value.trim().length < 10) {
//         return "Please enter at least 10 characters describing the problem.";
//       }
//       return null;
//     },
//   });

//   if (!problemDescription) {
//     // User cancelled the input box — exit gracefully.
//     console.log("[LeetCode Predictor] User cancelled input. Aborting.");
//     return;
//   }

//   // --- Step 3: Show a loading webview while the request is in flight ---
//   const panel = createWebviewPanel(context);
//   panel.webview.html = buildLoadingHtml();

//   // --- Step 4: POST to the FastAPI backend ---
//   console.log(`[LeetCode Predictor] Sending POST to ${BACKEND_URL}...`);

//   let result: AnalysisResult;
//   try {
//     result = await postToBackend(problemDescription, userCode);
//     console.log(
//       `[LeetCode Predictor] Response received: ` +
//       `${result.predicted_edge_cases.length} edge case(s), ` +
//       `${result.extracted_constraints.length} constraint(s), ` +
//       `${result.ast_vulnerabilities.length} AST flag(s).`
//     );
//   } catch (error: unknown) {
//     const message = error instanceof Error ? error.message : String(error);
//     console.error(`[LeetCode Predictor] Backend request failed: ${message}`);
//     panel.webview.html = buildErrorHtml(message);
//     return;
//   }

//   // --- Step 5: Render the results in the webview ---
//   panel.webview.html = buildResultsHtml(result);
// }

// // ---------------------------------------------------------------------------
// // HTTP helper
// // ---------------------------------------------------------------------------
// async function postToBackend(
//   problemDescription: string,
//   userCode: string
// ): Promise<AnalysisResult> {
//   const body = JSON.stringify({
//     problem_description: problemDescription,
//     user_code: userCode,
//   });

//   // We use the Node.js built-in https / http module via a fetch-compatible
//   // approach supported in VS Code's Node runtime (Node 18+).
//   const response = await fetch(BACKEND_URL, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//     },
//     body,
//     signal: AbortSignal.timeout(120_000), // 2-minute timeout for Gemini
//   });

//   if (!response.ok) {
//     let detail = `HTTP ${response.status} ${response.statusText}`;
//     try {
//       const errBody = await response.json() as { detail?: string };
//       if (errBody.detail) {
//         detail = `${detail} — ${errBody.detail}`;
//       }
//     } catch {
//       // ignore JSON parse errors on error responses
//     }
//     throw new Error(
//       `Backend returned an error: ${detail}. ` +
//       "Ensure the FastAPI server is running on http://127.0.0.1:8000."
//     );
//   }

//   const data = (await response.json()) as AnalysisResult;
//   return data;
// }

// // ---------------------------------------------------------------------------
// // Webview panel factory
// // ---------------------------------------------------------------------------
// function createWebviewPanel(context: vscode.ExtensionContext): vscode.WebviewPanel {
//   const panel = vscode.window.createWebviewPanel(
//     "leetcodeEdgeCasePredictor",
//     PANEL_TITLE,
//     vscode.ViewColumn.Beside, // Open side-by-side with the editor
//     {
//       enableScripts: true,
//       retainContextWhenHidden: true,
//     }
//   );

//   // Dispose panel when extension deactivates
//   context.subscriptions.push(panel);

//   return panel;
// }

// // ---------------------------------------------------------------------------
// // HTML builders
// // ---------------------------------------------------------------------------

// /** Shared CSS + HTML shell for the webview. */
// function buildHtmlShell(bodyContent: string): string {
//   return /* html */ `<!DOCTYPE html>
// <html lang="en">
// <head>
//   <meta charset="UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <title>${PANEL_TITLE}</title>
//   <style>
//     /* ---- Reset & base ---- */
//     *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

//     :root {
//       --bg:        #0d1117;
//       --surface:   #161b22;
//       --border:    #30363d;
//       --accent:    #58a6ff;
//       --accent2:   #3fb950;
//       --warn:      #d29922;
//       --danger:    #f85149;
//       --muted:     #8b949e;
//       --text:      #c9d1d9;
//       --text-hi:   #e6edf3;
//       --radius:    8px;
//       --font-mono: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
//       --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
//     }

//     body {
//       font-family: var(--font-sans);
//       background: var(--bg);
//       color: var(--text);
//       padding: 0;
//       min-height: 100vh;
//     }

//     /* ---- Header ---- */
//     .header {
//       background: var(--surface);
//       border-bottom: 1px solid var(--border);
//       padding: 16px 24px;
//       display: flex;
//       align-items: center;
//       gap: 12px;
//       position: sticky;
//       top: 0;
//       z-index: 10;
//     }
//     .header-icon { font-size: 22px; }
//     .header h1 {
//       font-size: 16px;
//       font-weight: 600;
//       color: var(--text-hi);
//       letter-spacing: 0.01em;
//     }
//     .header .badge {
//       margin-left: auto;
//       background: var(--accent);
//       color: var(--bg);
//       font-size: 11px;
//       font-weight: 700;
//       padding: 2px 8px;
//       border-radius: 20px;
//       letter-spacing: 0.04em;
//     }

//     /* ---- Main layout ---- */
//     .main {
//       padding: 24px;
//       display: grid;
//       gap: 20px;
//     }

//     /* ---- Section cards ---- */
//     .section {
//       background: var(--surface);
//       border: 1px solid var(--border);
//       border-radius: var(--radius);
//       overflow: hidden;
//     }
//     .section-header {
//       display: flex;
//       align-items: center;
//       gap: 8px;
//       padding: 12px 16px;
//       border-bottom: 1px solid var(--border);
//       background: rgba(255,255,255,0.02);
//     }
//     .section-header .icon { font-size: 16px; }
//     .section-header h2 {
//       font-size: 13px;
//       font-weight: 600;
//       color: var(--text-hi);
//       flex: 1;
//     }
//     .section-header .count {
//       background: var(--border);
//       color: var(--muted);
//       font-size: 11px;
//       font-weight: 600;
//       padding: 2px 7px;
//       border-radius: 20px;
//     }

//     /* ---- Pill / chip lists ---- */
//     .chip-list {
//       display: flex;
//       flex-wrap: wrap;
//       gap: 8px;
//       padding: 14px 16px;
//     }
//     .chip {
//       background: rgba(88, 166, 255, 0.1);
//       border: 1px solid rgba(88, 166, 255, 0.25);
//       color: var(--accent);
//       font-size: 12px;
//       padding: 4px 10px;
//       border-radius: 20px;
//       line-height: 1.4;
//     }

//     /* ---- AST vulnerability list ---- */
//     .vuln-list { padding: 8px 16px 14px; }
//     .vuln-item {
//       display: flex;
//       gap: 10px;
//       align-items: flex-start;
//       padding: 8px 0;
//       border-bottom: 1px solid var(--border);
//       font-size: 12.5px;
//       line-height: 1.5;
//     }
//     .vuln-item:last-child { border-bottom: none; }
//     .vuln-item .dot {
//       width: 8px;
//       height: 8px;
//       border-radius: 50%;
//       background: var(--warn);
//       margin-top: 5px;
//       flex-shrink: 0;
//     }
//     .vuln-item span { color: var(--text); }

//     /* ---- Edge case cards ---- */
//     .edge-case-list { padding: 12px 16px; display: grid; gap: 12px; }
//     .edge-card {
//       background: var(--bg);
//       border: 1px solid var(--border);
//       border-radius: 6px;
//       overflow: hidden;
//     }
//     .edge-card-header {
//       display: flex;
//       align-items: center;
//       gap: 8px;
//       padding: 8px 12px;
//       background: rgba(255,255,255,0.03);
//       border-bottom: 1px solid var(--border);
//     }
//     .edge-num {
//       background: var(--accent);
//       color: var(--bg);
//       font-size: 10px;
//       font-weight: 800;
//       padding: 2px 7px;
//       border-radius: 20px;
//     }
//     .edge-body { padding: 12px; display: grid; gap: 10px; }
//     .field { display: grid; gap: 3px; }
//     .field-label {
//       font-size: 10px;
//       font-weight: 700;
//       text-transform: uppercase;
//       letter-spacing: 0.08em;
//       color: var(--muted);
//     }
//     .field-value {
//       font-family: var(--font-mono);
//       font-size: 12px;
//       background: rgba(255,255,255,0.04);
//       border: 1px solid var(--border);
//       border-radius: 4px;
//       padding: 6px 10px;
//       color: var(--text-hi);
//       word-break: break-all;
//     }
//     .field-value.output { color: var(--accent2); }
//     .field-value.reasoning {
//       font-family: var(--font-sans);
//       font-size: 12.5px;
//       color: var(--text);
//       line-height: 1.55;
//     }

//     /* ---- Empty state ---- */
//     .empty {
//       padding: 20px 16px;
//       color: var(--muted);
//       font-size: 13px;
//       font-style: italic;
//     }

//     /* ---- Loading ---- */
//     .loading-wrap {
//       display: flex;
//       flex-direction: column;
//       align-items: center;
//       justify-content: center;
//       min-height: 60vh;
//       gap: 20px;
//     }
//     .spinner {
//       width: 44px; height: 44px;
//       border: 3px solid var(--border);
//       border-top-color: var(--accent);
//       border-radius: 50%;
//       animation: spin 0.9s linear infinite;
//     }
//     @keyframes spin { to { transform: rotate(360deg); } }
//     .loading-text { color: var(--muted); font-size: 14px; }

//     /* ---- Error ---- */
//     .error-wrap {
//       display: flex;
//       flex-direction: column;
//       align-items: center;
//       justify-content: center;
//       min-height: 60vh;
//       gap: 16px;
//       padding: 24px;
//       text-align: center;
//     }
//     .error-icon { font-size: 40px; }
//     .error-title { font-size: 18px; font-weight: 600; color: var(--danger); }
//     .error-detail {
//       font-size: 13px;
//       color: var(--muted);
//       max-width: 480px;
//       line-height: 1.6;
//       font-family: var(--font-mono);
//       background: var(--surface);
//       border: 1px solid var(--border);
//       padding: 12px 16px;
//       border-radius: var(--radius);
//       text-align: left;
//       word-break: break-word;
//     }
//   </style>
// </head>
// <body>
//   ${bodyContent}
// </body>
// </html>`;
// }

// function buildLoadingHtml(): string {
//   return buildHtmlShell(/* html */ `
//     <div class="header">
//       <span class="header-icon">🔬</span>
//       <h1>LeetCode Edge Case Predictor</h1>
//       <span class="badge">ANALYZING</span>
//     </div>
//     <div class="main">
//       <div class="loading-wrap">
//         <div class="spinner"></div>
//         <p class="loading-text">Running AST analysis and querying Gemini AI…<br>This may take a few seconds.</p>
//       </div>
//     </div>
//   `);
// }

// function buildErrorHtml(errorMessage: string): string {
//   const escaped = escapeHtml(errorMessage);
//   return buildHtmlShell(/* html */ `
//     <div class="header">
//       <span class="header-icon">🔬</span>
//       <h1>LeetCode Edge Case Predictor</h1>
//       <span class="badge" style="background: var(--danger);">ERROR</span>
//     </div>
//     <div class="main">
//       <div class="error-wrap">
//         <div class="error-icon">⚠️</div>
//         <div class="error-title">Analysis Failed</div>
//         <pre class="error-detail">${escaped}</pre>
//       </div>
//     </div>
//   `);
// }

// function buildResultsHtml(result: AnalysisResult): string {
//   const constraintsHtml = buildConstraintsSection(result.extracted_constraints);
//   const vulnsHtml = buildVulnerabilitiesSection(result.ast_vulnerabilities);
//   const edgeCasesHtml = buildEdgeCasesSection(result.predicted_edge_cases);

//   return buildHtmlShell(/* html */ `
//     <div class="header">
//       <span class="header-icon">🔬</span>
//       <h1>LeetCode Edge Case Predictor</h1>
//       <span class="badge">${result.predicted_edge_cases.length} EDGE CASES</span>
//     </div>
//     <div class="main">
//       ${constraintsHtml}
//       ${vulnsHtml}
//       ${edgeCasesHtml}
//     </div>
//   `);
// }

// function buildConstraintsSection(constraints: string[]): string {
//   const inner =
//     constraints.length === 0
//       ? `<p class="empty">No constraints extracted.</p>`
//       : `<div class="chip-list">${constraints
//           .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
//           .join("")}</div>`;

//   return /* html */ `
//     <section class="section">
//       <div class="section-header">
//         <span class="icon">📋</span>
//         <h2>Extracted Constraints</h2>
//         <span class="count">${constraints.length}</span>
//       </div>
//       ${inner}
//     </section>`;
// }

// function buildVulnerabilitiesSection(vulns: string[]): string {
//   const inner =
//     vulns.length === 0
//       ? `<p class="empty">No static vulnerabilities detected. ✅</p>`
//       : `<div class="vuln-list">${vulns
//           .map(
//             (v) => `<div class="vuln-item">
//               <div class="dot"></div>
//               <span>${escapeHtml(v)}</span>
//             </div>`
//           )
//           .join("")}</div>`;

//   return /* html */ `
//     <section class="section">
//       <div class="section-header">
//         <span class="icon">🔍</span>
//         <h2>AST Static Vulnerabilities</h2>
//         <span class="count">${vulns.length}</span>
//       </div>
//       ${inner}
//     </section>`;
// }

// function buildEdgeCasesSection(edgeCases: EdgeCase[]): string {
//   const inner =
//     edgeCases.length === 0
//       ? `<p class="empty">No edge cases predicted.</p>`
//       : `<div class="edge-case-list">${edgeCases
//           .map(
//             (ec, i) => /* html */ `
//             <div class="edge-card">
//               <div class="edge-card-header">
//                 <span class="edge-num">#${i + 1}</span>
//               </div>
//               <div class="edge-body">
//                 <div class="field">
//                   <span class="field-label">Input</span>
//                   <div class="field-value">${escapeHtml(ec.input_data)}</div>
//                 </div>
//                 <div class="field">
//                   <span class="field-label">Expected Output</span>
//                   <div class="field-value output">${escapeHtml(ec.expected_output)}</div>
//                 </div>
//                 <div class="field">
//                   <span class="field-label">Why it's tricky</span>
//                   <div class="field-value reasoning">${escapeHtml(ec.reasoning)}</div>
//                 </div>
//               </div>
//             </div>`
//           )
//           .join("")}</div>`;

//   return /* html */ `
//     <section class="section">
//       <div class="section-header">
//         <span class="icon">⚡</span>
//         <h2>Predicted Edge Cases</h2>
//         <span class="count">${edgeCases.length}</span>
//       </div>
//       ${inner}
//     </section>`;
// }

// // ---------------------------------------------------------------------------
// // Utility
// // ---------------------------------------------------------------------------
// function escapeHtml(text: string): string {
//   return text
//     .replace(/&/g, "&amp;")
//     .replace(/</g, "&lt;")
//     .replace(/>/g, "&gt;")
//     .replace(/"/g, "&quot;")
//     .replace(/'/g, "&#039;");
// }


/**
 * extension.ts — LeetCode Edge Case Predictor VS Code Extension
 *
 * Workflow:
 * 1. User triggers "Predict LeetCode Edge Cases" from the command palette
 * or the editor context menu (or via Ctrl+Shift+E / Cmd+Shift+E).
 * 2. The extension grabs highlighted code (or the whole file if nothing selected).
 * 3. A multi-step input flow collects the LeetCode problem description.
 * 4. An HTTP POST is sent to the local FastAPI backend at http://127.0.0.1:8000/analyze.
 * 5. Results are rendered in an elegant VS Code WebviewPanel side-by-side.
 */

import * as vscode from "vscode";

// ---------------------------------------------------------------------------
// Types mirroring backend Pydantic schemas
// ---------------------------------------------------------------------------
interface EdgeCase {
  input_data: string;
  expected_output: string;
  reasoning: string;
}

interface AnalysisResult {
  extracted_constraints: string[];
  ast_vulnerabilities: string[];
  predicted_edge_cases: EdgeCase[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const BACKEND_URL = "http://127.0.0.1:8000/analyze";
const PANEL_TITLE = "Edge Case Analysis";
const COMMAND_ID = "leetcode-predictor.analyze";

// ---------------------------------------------------------------------------
// Extension activation
// ---------------------------------------------------------------------------
export function activate(context: vscode.ExtensionContext): void {
  console.log("[LeetCode Predictor] Extension activated.");

  const disposable = vscode.commands.registerCommand(
    COMMAND_ID,
    async () => {
      await runAnalysis(context);
    }
  );

  context.subscriptions.push(disposable);
}

export function deactivate(): void {
  console.log("[LeetCode Predictor] Extension deactivated.");
}

// ---------------------------------------------------------------------------
// Main command handler
// ---------------------------------------------------------------------------
async function runAnalysis(context: vscode.ExtensionContext): Promise<void> {
  // --- Step 1: Get the active editor and extract code ---
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage(
      "LeetCode Predictor: No active text editor found. Please open your solution file first."
    );
    return;
  }

  const selection = editor.selection;
  const userCode = selection.isEmpty
    ? editor.document.getText()
    : editor.document.getText(selection);

  if (!userCode.trim()) {
    vscode.window.showErrorMessage(
      "LeetCode Predictor: The editor is empty. Please open or write your solution first."
    );
    return;
  }

  console.log(
    `[LeetCode Predictor] Code extracted: ${userCode.length} characters ` +
    `(${selection.isEmpty ? "full file" : "selection"}).`
  );

  // --- Step 2: Collect the problem description from the user ---
  const problemDescription = await vscode.window.showInputBox({
    title: "LeetCode Problem Description",
    prompt:
      "Paste the full LeetCode problem description (title, constraints, examples) here.",
    placeHolder:
      'e.g. "Given an array of integers nums, return indices of the two numbers such that they add up to target..."',
    ignoreFocusOut: true,
    validateInput: (value: string) => {
      if (!value || value.trim().length < 10) {
        return "Please enter at least 10 characters describing the problem.";
      }
      return null;
    },
  });

  if (!problemDescription) {
    // User cancelled the input box — exit gracefully.
    console.log("[LeetCode Predictor] User cancelled input. Aborting.");
    return;
  }

  // --- Step 3: Show a loading webview while the request is in flight ---
  const panel = createWebviewPanel(context);
  panel.webview.html = buildLoadingHtml();

  // --- Step 4: POST to the FastAPI backend ---
  console.log(`[LeetCode Predictor] Sending POST to ${BACKEND_URL}...`);

  let result: AnalysisResult;
  try {
    result = await postToBackend(problemDescription, userCode);
    console.log(
      `[LeetCode Predictor] Response received: ` +
      `${result.predicted_edge_cases.length} edge case(s), ` +
      `${result.extracted_constraints.length} constraint(s), ` +
      `${result.ast_vulnerabilities.length} AST flag(s).`
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[LeetCode Predictor] Backend request failed: ${message}`);
    
    if (message.includes("aborted") || message.includes("timeout")) {
      panel.webview.html = buildErrorHtml("The backend request timed out. Please verify your Gemini API key context or try with a smaller problem scope.");
    } else {
      panel.webview.html = buildErrorHtml(message);
    }
    return;
  }

  // --- Step 5: Render the results in the webview ---
  panel.webview.html = buildResultsHtml(result);
}

// ---------------------------------------------------------------------------
// HTTP helper
// ---------------------------------------------------------------------------
async function postToBackend(
  problemDescription: string,
  userCode: string
): Promise<AnalysisResult> {
  const body = JSON.stringify({
    problem_description: problemDescription,
    user_code: userCode,
  });

  // Explicitly configure an AbortController loop for safety in VS Code Environments
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, 90000); // Generous 90-second execution window

  try {
    const response = await fetch(BACKEND_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body,
      signal: controller.signal,
    });

    // Clear timeout loop upon success
    clearTimeout(timeoutId);

    if (!response.ok) {
      let detail = `HTTP ${response.status} ${response.statusText}`;
      try {
        const errBody = await response.json() as { detail?: string };
        if (errBody.detail) {
          detail = `${detail} — ${errBody.detail}`;
        }
      } catch {
        // ignore JSON parse errors on error responses
      }
      throw new Error(
        `Backend returned an error: ${detail}. ` +
        "Ensure the FastAPI server is running on http://127.0.0.1:8000."
      );
    }

    const data = (await response.json()) as AnalysisResult;
    return data;

  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error("The operation was aborted due to a 90-second pipeline timeout.");
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Webview panel factory
// ---------------------------------------------------------------------------
function createWebviewPanel(context: vscode.ExtensionContext): vscode.WebviewPanel {
  const panel = vscode.window.createWebviewPanel(
    "leetcodeEdgeCasePredictor",
    PANEL_TITLE,
    vscode.ViewColumn.Beside, // Open side-by-side with the editor
    {
      enableScripts: true,
      retainContextWhenHidden: true,
    }
  );

  // Dispose panel when extension deactivates
  context.subscriptions.push(panel);

  return panel;
}

// ---------------------------------------------------------------------------
// HTML builders
// ---------------------------------------------------------------------------

/** Shared CSS + HTML shell for the webview. */
function buildHtmlShell(bodyContent: string): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${PANEL_TITLE}</title>
  <style>
    /* ---- Reset & base ---- */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg:        #0d1117;
      --surface:   #161b22;
      --border:    #30363d;
      --accent:    #58a6ff;
      --accent2:   #3fb950;
      --warn:      #d29922;
      --danger:    #f85149;
      --muted:     #8b949e;
      --text:      #c9d1d9;
      --text-hi:   #e6edf3;
      --radius:    8px;
      --font-mono: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    body {
      font-family: var(--font-sans);
      background: var(--bg);
      color: var(--text);
      padding: 0;
      min-height: 100vh;
    }

    /* ---- Header ---- */
    .header {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 16px 24px;
      display: flex;
      align-items: center;
      gap: 12px;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .header-icon { font-size: 22px; }
    .header h1 {
      font-size: 16px;
      font-weight: 600;
      color: var(--text-hi);
      letter-spacing: 0.01em;
    }
    .header .badge {
      margin-left: auto;
      background: var(--accent);
      color: var(--bg);
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 20px;
      letter-spacing: 0.04em;
    }

    /* ---- Main layout ---- */
    .main {
      padding: 24px;
      display: grid;
      gap: 20px;
    }

    /* ---- Section cards ---- */
    .section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .section-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      background: rgba(255,255,255,0.02);
    }
    .section-header .icon { font-size: 16px; }
    .section-header h2 {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-hi);
      flex: 1;
    }
    .section-header .count {
      background: var(--border);
      color: var(--muted);
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 20px;
    }

    /* ---- Pill / chip lists ---- */
    .chip-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 14px 16px;
    }
    .chip {
      background: rgba(88, 166, 255, 0.1);
      border: 1px solid rgba(88, 166, 255, 0.25);
      color: var(--accent);
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 20px;
      line-height: 1.4;
    }

    /* ---- AST vulnerability list ---- */
    .vuln-list { padding: 8px 16px 14px; }
    .vuln-item {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 8px 0;
      border-bottom: 1px solid var(--border);
      font-size: 12.5px;
      line-height: 1.5;
    }
    .vuln-item:last-child { border-bottom: none; }
    .vuln-item .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--warn);
      margin-top: 5px;
      flex-shrink: 0;
    }
    .vuln-item span { color: var(--text); }

    /* ---- Edge case cards ---- */
    .edge-case-list { padding: 12px 16px; display: grid; gap: 12px; }
    .edge-card {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
    }
    .edge-card-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: rgba(255,255,255,0.03);
      border-bottom: 1px solid var(--border);
    }
    .edge-num {
      background: var(--accent);
      color: var(--bg);
      font-size: 10px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 20px;
    }
    .edge-body { padding: 12px; display: grid; gap: 10px; }
    .field { display: grid; gap: 3px; }
    .field-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
    }
    .field-value {
      font-family: var(--font-mono);
      font-size: 12px;
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 6px 10px;
      color: var(--text-hi);
      word-break: break-all;
    }
    .field-value.output { color: var(--accent2); }
    .field-value.reasoning {
      font-family: var(--font-sans);
      font-size: 12.5px;
      color: var(--text);
      line-height: 1.55;
    }

    /* ---- Empty state ---- */
    .empty {
      padding: 20px 16px;
      color: var(--muted);
      font-size: 13px;
      font-style: italic;
    }

    /* ---- Loading ---- */
    .loading-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 60vh;
      gap: 20px;
    }
    .spinner {
      width: 44px; height: 44px;
      border: 3px solid var(--border);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.9s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text { color: var(--muted); font-size: 14px; }

    /* ---- Error ---- */
    .error-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 60vh;
      gap: 16px;
      padding: 24px;
      text-align: center;
    }
    .error-icon { font-size: 40px; }
    .error-title { font-size: 18px; font-weight: 600; color: var(--danger); }
    .error-detail {
      font-size: 13px;
      color: var(--muted);
      max-width: 480px;
      line-height: 1.6;
      font-family: var(--font-mono);
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 12px 16px;
      border-radius: var(--radius);
      text-align: left;
      word-break: break-word;
    }
  </style>
</head>
<body>
  ${bodyContent}
</body>
</html>`;
}

function buildLoadingHtml(): string {
  return buildHtmlShell(/* html */ `
    <div class="header">
      <span class="header-icon">🔬</span>
      <h1>LeetCode Edge Case Predictor</h1>
      <span class="badge">ANALYZING</span>
    </div>
    <div class="main">
      <div class="loading-wrap">
        <div class="spinner"></div>
        <p class="loading-text">Running AST analysis and querying Gemini AI…<br>This may take a few seconds.</p>
      </div>
    </div>
  `);
}

function buildErrorHtml(errorMessage: string): string {
  const escaped = escapeHtml(errorMessage);
  return buildHtmlShell(/* html */ `
    <div class="header">
      <span class="header-icon">🔬</span>
      <h1>LeetCode Edge Case Predictor</h1>
      <span class="badge" style="background: var(--danger);">ERROR</span>
    </div>
    <div class="main">
      <div class="error-wrap">
        <div class="error-icon">⚠️</div>
        <div class="error-title">Analysis Failed</div>
        <pre class="error-detail">${escaped}</pre>
      </div>
    </div>
  `);
}

function buildResultsHtml(result: AnalysisResult): string {
  const constraintsHtml = buildConstraintsSection(result.extracted_constraints);
  const vulnsHtml = buildVulnerabilitiesSection(result.ast_vulnerabilities);
  const edgeCasesHtml = buildEdgeCasesSection(result.predicted_edge_cases);

  return buildHtmlShell(/* html */ `
    <div class="header">
      <span class="header-icon">🔬</span>
      <h1>LeetCode Edge Case Predictor</h1>
      <span class="badge">${result.predicted_edge_cases.length} EDGE CASES</span>
    </div>
    <div class="main">
      ${constraintsHtml}
      ${vulnsHtml}
      ${edgeCasesHtml}
    </div>
  `);
}

function buildConstraintsSection(constraints: string[]): string {
  const inner =
    constraints.length === 0
      ? `<p class="empty">No constraints extracted.</p>`
      : `<div class="chip-list">${constraints
          .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
          .join("")}</div>`;

  return /* html */ `
    <section class="section">
      <div class="section-header">
        <span class="icon">📋</span>
        <h2>Extracted Constraints</h2>
        <span class="count">${constraints.length}</span>
      </div>
      ${inner}
    </section>`;
}

function buildVulnerabilitiesSection(vulns: string[]): string {
  const inner =
    vulns.length === 0
      ? `<p class="empty">No static vulnerabilities detected. ✅</p>`
      : `<div class="vuln-list">${vulns
          .map(
            (v) => `<div class="vuln-item">
              <div class="dot"></div>
              <span>${escapeHtml(v)}</span>
            </div>`
          )
          .join("")}</div>`;

  return /* html */ `
    <section class="section">
      <div class="section-header">
        <span class="icon">🔍</span>
        <h2>AST Static Vulnerabilities</h2>
        <span class="count">${vulns.length}</span>
      </div>
      ${inner}
    </section>`;
}

function buildEdgeCasesSection(edgeCases: EdgeCase[]): string {
  const inner =
    edgeCases.length === 0
      ? `<p class="empty">No edge cases predicted.</p>`
      : `<div class="edge-case-list">${edgeCases
          .map(
            (ec, i) => /* html */ `
            <div class="edge-card">
              <div class="edge-card-header">
                <span class="edge-num">#${i + 1}</span>
              </div>
              <div class="edge-body">
                <div class="field">
                  <span class="field-label">Input</span>
                  <div class="field-value">${escapeHtml(ec.input_data)}</div>
                </div>
                <div class="field">
                  <span class="field-label">Expected Output</span>
                  <div class="field-value output">${escapeHtml(ec.expected_output)}</div>
                </div>
                <div class="field">
                  <span class="field-label">Why it's tricky</span>
                  <div class="field-value reasoning">${escapeHtml(ec.reasoning)}</div>
                </div>
              </div>
            </div>`
          )
          .join("")}</div>`;

  return /* html */ `
    <section class="section">
      <div class="section-header">
        <span class="icon">⚡</span>
        <h2>Predicted Edge Cases</h2>
        <span class="count">${edgeCases.length}</span>
      </div>
      ${inner}
    </section>`;
}

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}