import { useMemo, useState } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-clike";
import "prismjs/components/prism-markup";
import "prismjs/components/prism-css";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-python";
import "prismjs/components/prism-java";
import "prismjs/components/prism-c";
import "prismjs/components/prism-cpp";
import "prismjs/components/prism-kotlin";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-json";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-diff";
import "prismjs/components/prism-rust";
import "prismjs/components/prism-go";
import "prismjs/components/prism-csharp";
import { Check, ChevronDown, ChevronUp, Copy, WrapText } from "lucide-react";

const COLLAPSE_LINE_THRESHOLD = 26;

const TOKEN_CLASSES: Record<string, string> = {
  comment: "text-slate-500 italic",
  prolog: "text-slate-500",
  doctype: "text-slate-500",
  cdata: "text-slate-500",
  punctuation: "text-slate-400",
  tag: "text-cyan-300",
  "attr-name": "text-sky-300",
  "attr-value": "text-emerald-300",
  namespace: "text-cyan-200",
  property: "text-cyan-300",
  boolean: "text-amber-300",
  number: "text-amber-300",
  constant: "text-amber-300",
  symbol: "text-amber-300",
  selector: "text-cyan-300",
  string: "text-emerald-300",
  char: "text-emerald-300",
  builtin: "text-sky-300",
  inserted: "text-emerald-300 bg-emerald-500/10",
  deleted: "text-rose-300 bg-rose-500/10",
  operator: "text-cyan-200",
  entity: "text-amber-200",
  url: "text-cyan-300 underline",
  variable: "text-slate-100",
  keyword: "text-fuchsia-300 font-medium",
  atrule: "text-fuchsia-300",
  "class-name": "text-sky-200 font-medium",
  function: "text-cyan-200",
  regex: "text-amber-300",
  important: "text-rose-300 font-semibold",
  title: "text-cyan-200 font-semibold",
  bold: "text-slate-50 font-semibold",
  italic: "italic text-slate-200",
  coord: "text-sky-300",
};

const LANGUAGE_ALIASES: Record<string, { grammarKey: string; label: string }> = {
  html: { grammarKey: "markup", label: "HTML" },
  htm: { grammarKey: "markup", label: "HTML" },
  xml: { grammarKey: "markup", label: "XML" },
  svg: { grammarKey: "markup", label: "SVG" },
  markup: { grammarKey: "markup", label: "HTML" },
  css: { grammarKey: "css", label: "CSS" },
  js: { grammarKey: "javascript", label: "JavaScript" },
  javascript: { grammarKey: "javascript", label: "JavaScript" },
  mjs: { grammarKey: "javascript", label: "JavaScript" },
  cjs: { grammarKey: "javascript", label: "JavaScript" },
  node: { grammarKey: "javascript", label: "JavaScript" },
  ts: { grammarKey: "typescript", label: "TypeScript" },
  typescript: { grammarKey: "typescript", label: "TypeScript" },
  jsx: { grammarKey: "jsx", label: "JSX" },
  react: { grammarKey: "jsx", label: "React" },
  tsx: { grammarKey: "tsx", label: "TSX" },
  py: { grammarKey: "python", label: "Python" },
  py3: { grammarKey: "python", label: "Python" },
  python: { grammarKey: "python", label: "Python" },
  python3: { grammarKey: "python", label: "Python" },
  java: { grammarKey: "java", label: "Java" },
  c: { grammarKey: "c", label: "C" },
  h: { grammarKey: "c", label: "C" },
  cpp: { grammarKey: "cpp", label: "C++" },
  "c++": { grammarKey: "cpp", label: "C++" },
  cc: { grammarKey: "cpp", label: "C++" },
  hpp: { grammarKey: "cpp", label: "C++" },
  cs: { grammarKey: "csharp", label: "C#" },
  csharp: { grammarKey: "csharp", label: "C#" },
  kt: { grammarKey: "kotlin", label: "Kotlin" },
  kotlin: { grammarKey: "kotlin", label: "Kotlin" },
  rs: { grammarKey: "rust", label: "Rust" },
  rust: { grammarKey: "rust", label: "Rust" },
  go: { grammarKey: "go", label: "Go" },
  golang: { grammarKey: "go", label: "Go" },
  sql: { grammarKey: "sql", label: "SQL" },
  json: { grammarKey: "json", label: "JSON" },
  yaml: { grammarKey: "yaml", label: "YAML" },
  yml: { grammarKey: "yaml", label: "YAML" },
  md: { grammarKey: "markdown", label: "Markdown" },
  markdown: { grammarKey: "markdown", label: "Markdown" },
  diff: { grammarKey: "diff", label: "Diff" },
  patch: { grammarKey: "diff", label: "Diff" },
  bash: { grammarKey: "bash", label: "Bash" },
  sh: { grammarKey: "bash", label: "Shell" },
  shell: { grammarKey: "bash", label: "Shell" },
  zsh: { grammarKey: "bash", label: "Shell" },
  txt: { grammarKey: "", label: "Text" },
  text: { grammarKey: "", label: "Text" },
  plaintext: { grammarKey: "", label: "Text" },
};

interface CodeSegment {
  text: string;
  className?: string;
}

function appendNodesToLines(
  nodes: Array<string | Prism.Token>,
  lines: CodeSegment[][],
  inheritedClass?: string
) {
  for (const node of nodes) {
    if (typeof node === "string") {
      const parts = node.split("\n");
      parts.forEach((part, idx) => {
        if (idx > 0) {
          lines.push([]);
        }
        if (part.length > 0) {
          lines[lines.length - 1].push({
            text: part,
            className: inheritedClass,
          });
        }
      });
      continue;
    }

    const tokenClass = TOKEN_CLASSES[node.type] ?? inheritedClass;
    const childNodes = Array.isArray(node.content)
      ? node.content
      : [node.content];
    appendNodesToLines(childNodes, lines, tokenClass);
  }
}

export function tokenizeCodeLines(
  cleanCode: string,
  grammarKey: string
): CodeSegment[][] {
  const grammar = grammarKey ? Prism.languages[grammarKey] : undefined;
  const lines: CodeSegment[][] = [[]];
  if (!grammar) {
    appendNodesToLines([cleanCode], lines);
    return lines;
  }
  try {
    const tokens = Prism.tokenize(cleanCode, grammar);
    appendNodesToLines(tokens, lines);
    return lines;
  } catch {
    const fallback: CodeSegment[][] = [[]];
    appendNodesToLines([cleanCode], fallback);
    return fallback;
  }
}

function fallbackCopyText(text: string): boolean {
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface ChatCodeBlockProps {
  code: string;
  language?: string;
}

export function ChatCodeBlock({ code, language }: ChatCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const cleanCode = useMemo(() => code.replace(/\n$/, ""), [code]);
  const normalizedLang = (language || "").toLowerCase().trim();
  const resolved = LANGUAGE_ALIASES[normalizedLang];
  const grammarKey = resolved?.grammarKey ?? "";
  const displayLabel =
    resolved?.label || (normalizedLang ? normalizedLang.toUpperCase() : "CODE");

  const lines = useMemo(
    () => tokenizeCodeLines(cleanCode, grammarKey),
    [cleanCode, grammarKey]
  );

  const totalLines = lines.length;
  const isCollapsible = totalLines > COLLAPSE_LINE_THRESHOLD;
  const visibleLines =
    isCollapsible && !expanded ? lines.slice(0, COLLAPSE_LINE_THRESHOLD) : lines;

  const handleCopy = async () => {
    let success = false;
    try {
      await navigator.clipboard.writeText(cleanCode);
      success = true;
    } catch {
      success = fallbackCopyText(cleanCode);
    }
    if (success) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="animate-code-block-enter my-3 overflow-hidden rounded-xl border border-cyan-500/25 bg-[#02050b] shadow-[0_0_20px_rgba(34,211,238,0.07)]">
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-cyan-500/20 bg-[#050d1a] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
            {displayLabel}
          </span>
          <span aria-hidden="true" className="text-[10px] text-slate-600">
            ·
          </span>
          <span className="font-mono text-[10px] tabular-nums text-slate-400">
            {totalLines} {totalLines === 1 ? "line" : "lines"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            aria-pressed={wrapLines}
            aria-label={wrapLines ? "Disable word wrap" : "Enable word wrap"}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              wrapLines
                ? "bg-cyan-500/20 text-cyan-200"
                : "text-slate-400 hover:bg-cyan-500/10 hover:text-cyan-200"
            }`}
          >
            <WrapText className="h-3 w-3" />
            <span className="hidden sm:inline">Wrap</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={copied ? "Copied code" : "Copy code to clipboard"}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-cyan-500/15 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-300" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3 text-cyan-300" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Line-Numbered Syntax-Highlighted Body */}
      <div className="relative">
        <pre className="m-0 overflow-x-auto bg-transparent py-2.5 font-mono text-[12.5px] leading-[1.6] text-slate-100">
          <code className="block min-w-full bg-transparent p-0 font-mono text-inherit">
            {visibleLines.map((segments, lineIdx) => (
              <div
                key={lineIdx}
                className="flex items-start px-3 transition-colors hover:bg-cyan-500/[0.04]"
              >
                <span
                  aria-hidden="true"
                  className="mr-3.5 inline-block w-6 shrink-0 select-none text-right font-mono text-[11px] leading-[1.7] tabular-nums text-slate-600"
                >
                  {lineIdx + 1}
                </span>
                <span
                  className={`min-w-0 flex-1 ${
                    wrapLines
                      ? "whitespace-pre-wrap break-words"
                      : "whitespace-pre"
                  }`}
                >
                  {segments.length === 0
                    ? "\u200B"
                    : segments.map((seg, segIdx) =>
                        seg.className ? (
                          <span key={segIdx} className={seg.className}>
                            {seg.text}
                          </span>
                        ) : (
                          seg.text
                        )
                      )}
                </span>
              </div>
            ))}
          </code>
        </pre>

        {isCollapsible && !expanded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#02050b] to-transparent"
          />
        )}
      </div>

      {/* Collapse / Expand Footer for Long Snippets */}
      {isCollapsible && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-cyan-500/15 bg-[#040a14] py-1.5 text-[11px] font-medium text-cyan-300 transition-colors hover:bg-cyan-500/10 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Show less</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Show all {totalLines} lines</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
