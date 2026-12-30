import JSZip from "jszip";
import type { CodingLanguage, StudioFile } from "../types";

export const DEFAULT_STUDIO_PROJECT_NAME = "jassi-neon-studio";

export const STARTER_STUDIO_FILES: StudioFile[] = [
  {
    path: "index.html",
    language: "html",
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JASSI AI Interactive Card</title>
  <link rel="stylesheet" href="css/style.css" />
</head>
<body>
  <main class="hud-card">
    <p class="eyebrow">JASSI AI STUDIO</p>
    <h1>Hello Boss</h1>
    <p class="subtitle">Edit HTML, CSS, and JavaScript to see live sandbox updates.</p>
    <button id="pulseBtn" type="button">Activate Pulse</button>
    <p id="statusText" class="status">Standby</p>
  </main>
  <script src="js/app.js"></script>
</body>
</html>`,
  },
  {
    path: "css/style.css",
    language: "css",
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #000000;
  color: #e2e8f0;
  font-family: system-ui, -apple-system, sans-serif;
  padding: 16px;
}

.hud-card {
  width: 100%;
  max-width: 360px;
  border: 1px solid rgba(34, 211, 238, 0.45);
  border-radius: 14px;
  padding: 24px;
  background: radial-gradient(circle at top, rgba(34, 211, 238, 0.14), #030712);
  box-shadow: 0 0 32px rgba(34, 211, 238, 0.18);
  text-align: center;
}

.eyebrow {
  font-size: 11px;
  letter-spacing: 0.2em;
  color: #67e8f9;
  margin-bottom: 8px;
}

h1 {
  font-size: 26px;
  color: #ffffff;
  margin-bottom: 8px;
}

.subtitle {
  font-size: 13px;
  color: #94a3b8;
  line-height: 1.5;
  margin-bottom: 18px;
}

button {
  cursor: pointer;
  border: 1px solid #22d3ee;
  background: #22d3ee;
  color: #020617;
  font-weight: 600;
  padding: 10px 18px;
  border-radius: 8px;
  transition: transform 150ms ease, background 150ms ease;
}

button:hover {
  background: #67e8f9;
  transform: translateY(-1px);
}

.status {
  margin-top: 14px;
  font-size: 12px;
  color: #67e8f9;
}`,
  },
  {
    path: "js/app.js",
    language: "javascript",
    content: `const btn = document.getElementById("pulseBtn");
const statusText = document.getElementById("statusText");
let count = 0;

if (btn && statusText) {
  btn.addEventListener("click", () => {
    count += 1;
    statusText.textContent = "Pulse Count: " + count;
    console.log("JASSI HUD Pulse activated:", count);
  });
}`,
  },
  {
    path: "examples/assistant.py",
    language: "python",
    content: `def greet_boss(name: str, language: str = "en") -> str:
    greetings = {
        "en": f"Hello {name}! JASSI AI Python module is ready.",
        "hi": f"नमस्ते {name}! JASSI AI Python मॉड्यूल तैयार है।",
        "ne": f"नमस्ते {name}! JASSI AI Python मोड्युल तयार छ।",
    }
    return greetings.get(language, greetings["en"])


if __name__ == "__main__":
    print(greet_boss("Boss", "hi"))`,
  },
  {
    path: "examples/schema.sql",
    language: "sql",
    content: `CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'Bibek Mahato'
);

SELECT id, name, language FROM projects ORDER BY id DESC;`,
  },
];

export function detectLanguageFromPath(filePath: string): CodingLanguage {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "html":
    case "htm":
      return "html";
    case "css":
      return "css";
    case "js":
    case "mjs":
      return "javascript";
    case "jsx":
    case "tsx":
      return "react";
    case "py":
      return "python";
    case "java":
      return "java";
    case "c":
    case "h":
      return "c";
    case "cpp":
    case "hpp":
    case "cc":
    case "ino":
      return "cpp";
    case "kt":
    case "kts":
      return "kotlin";
    case "sql":
      return "sql";
    default:
      return "javascript";
  }
}

export function buildSandboxDocument(
  files: StudioFile[],
  previewToken: string
): { srcDoc: string; hasWebFiles: boolean } {
  const htmlFiles = files.filter(
    (f) => f.language === "html" && !f.path.toLowerCase().endsWith(".svg")
  );
  const cssFiles = files.filter((f) => f.language === "css");
  const jsFiles = files.filter((f) => f.language === "javascript");

  const hasWebFiles =
    htmlFiles.length > 0 || cssFiles.length > 0 || jsFiles.length > 0;

  if (!hasWebFiles) {
    return { srcDoc: "", hasWebFiles: false };
  }

  const entryHtml =
    htmlFiles.find((f) => f.path.toLowerCase().endsWith("index.html")) ??
    htmlFiles[0];

  const fileMap = new Map<string, StudioFile>();
  for (const f of files) {
    fileMap.set(f.path.replace(/^\.?\//, "").toLowerCase(), f);
  }

  const usedCss = new Set<string>();
  const usedJs = new Set<string>();

  let htmlContent =
    entryHtml?.content ??
    `<!DOCTYPE html><html><head><meta charset="UTF-8" /></head><body><div id="app"></div></body></html>`;

  // Inline local <img src="assets/..."> SVG files
  htmlContent = htmlContent.replace(
    /<img\b([^>]*?)src=["']([^"']+)["']([^>]*)>/gi,
    (fullMatch, before: string, src: string, after: string) => {
      const normalized = src.replace(/^\.?\//, "").toLowerCase();
      const matched = fileMap.get(normalized);
      if (matched && normalized.endsWith(".svg")) {
        const encoded = encodeURIComponent(matched.content);
        return `<img${before}src="data:image/svg+xml;charset=utf-8,${encoded}"${after}>`;
      }
      return fullMatch;
    }
  );

  // Inline local <link rel="stylesheet" href="..."> tags
  htmlContent = htmlContent.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
    (fullMatch, href: string) => {
      const normalized = href.replace(/^\.?\//, "").toLowerCase();
      const matched = fileMap.get(normalized);
      if (matched && matched.language === "css") {
        usedCss.add(matched.path);
        return `<style data-file="${matched.path}">\n${matched.content}\n</style>`;
      }
      return fullMatch;
    }
  );

  // Inline local <script src="..."></script> tags
  htmlContent = htmlContent.replace(
    /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (fullMatch, src: string) => {
      const normalized = src.replace(/^\.?\//, "").toLowerCase();
      const matched = fileMap.get(normalized);
      if (matched && matched.language === "javascript") {
        usedJs.add(matched.path);
        return `<script data-file="${matched.path}">\n${matched.content}\n</script>`;
      }
      return fullMatch;
    }
  );

  const remainingCss = cssFiles
    .filter((f) => !usedCss.has(f.path))
    .map((f) => `<style data-file="${f.path}">\n${f.content}\n</style>`)
    .join("\n");

  const remainingJs = jsFiles
    .filter((f) => !usedJs.has(f.path))
    .map((f) => `<script data-file="${f.path}">\n${f.content}\n</script>`)
    .join("\n");

  const safeToken = JSON.stringify(previewToken);
  const consoleBridge = `<script>
(function() {
  var token = ${safeToken};
  function send(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function(item) {
        if (typeof item === "string") return item;
        try { return JSON.stringify(item); } catch (e) { return String(item); }
      }).join(" ");
      window.parent.postMessage({ source: "jassi-sandbox", token: token, level: level, message: text }, "*");
    } catch (e) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function() { send("log", arguments); origLog.apply(console, arguments); };
  console.warn = function() { send("warn", arguments); origWarn.apply(console, arguments); };
  console.error = function() { send("error", arguments); origErr.apply(console, arguments); };
  window.addEventListener("error", function(ev) {
    send("error", [ev.message + (ev.lineno ? " (line " + ev.lineno + ")" : "")]);
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(htmlContent)) {
    htmlContent = htmlContent.replace(
      /<head[^>]*>/i,
      (m) => `${m}\n${consoleBridge}\n${remainingCss}`
    );
  } else {
    htmlContent = `${consoleBridge}\n${remainingCss}\n${htmlContent}`;
  }

  if (/<\/body>/i.test(htmlContent)) {
    htmlContent = htmlContent.replace(/<\/body>/i, `${remainingJs}\n</body>`);
  } else {
    htmlContent = `${htmlContent}\n${remainingJs}`;
  }

  return { srcDoc: htmlContent, hasWebFiles: true };
}

export async function exportProjectAsZip(
  projectName: string,
  files: StudioFile[]
): Promise<void> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${projectName || "jassi-project"}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
