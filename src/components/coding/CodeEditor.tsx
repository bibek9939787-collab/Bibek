import { useMemo, useRef, useState, type ReactNode } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-markup";
import "prismjs/components/prism-css";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-python";
import "prismjs/components/prism-java";
import "prismjs/components/prism-c";
import "prismjs/components/prism-cpp";
import "prismjs/components/prism-kotlin";
import "prismjs/components/prism-sql";
import { Check, Copy, Download } from "lucide-react";
import { CODING_LANGUAGES, type CodingLanguage, type StudioFile } from "../../types";

interface CodeEditorProps {
  file: StudioFile | null;
  onChangeContent: (content: string) => void;
  onChangeLanguage: (lang: CodingLanguage) => void;
}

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
  inserted: "text-emerald-300",
  deleted: "text-rose-400",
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
};

function getPrismGrammar(lang: CodingLanguage): Prism.Grammar {
  switch (lang) {
    case "html":
      return Prism.languages.markup;
    case "css":
      return Prism.languages.css;
    case "javascript":
      return Prism.languages.javascript;
    case "react":
      return Prism.languages.jsx || Prism.languages.javascript;
    case "python":
      return Prism.languages.python;
    case "java":
      return Prism.languages.java;
    case "c":
      return Prism.languages.c;
    case "cpp":
      return Prism.languages.cpp;
    case "kotlin":
      return Prism.languages.kotlin;
    case "sql":
      return Prism.languages.sql;
    default:
      return Prism.languages.javascript;
  }
}

function renderPrismNodes(
  nodes: Array<string | Prism.Token>,
  keyPrefix = "t"
): ReactNode[] {
  return nodes.map((node, index) => {
    if (typeof node === "string") {
      return node;
    }
    const cls = TOKEN_CLASSES[node.type] ?? "text-slate-100";
    const content = Array.isArray(node.content)
      ? renderPrismNodes(node.content, `${keyPrefix}-${index}`)
      : typeof node.content === "string"
        ? node.content
        : renderPrismNodes([node.content], `${keyPrefix}-${index}`);
    return (
      <span key={`${keyPrefix}-${index}`} className={cls}>
        {content}
      </span>
    );
  });
}

export function CodeEditor({
  file,
  onChangeContent,
  onChangeLanguage,
}: CodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lineCount = useMemo(() => {
    if (!file) return 1;
    return Math.max(1, file.content.split("\n").length);
  }, [file]);

  const highlightedNodes = useMemo(() => {
    if (!file) return [];
    const grammar = getPrismGrammar(file.language);
    if (!grammar) return [file.content];
    const tokens = Prism.tokenize(file.content, grammar);
    return renderPrismNodes(tokens);
  }, [file]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && file) {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const updated =
        file.content.slice(0, start) + "  " + file.content.slice(end);
      onChangeContent(updated);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const handleCopy = async () => {
    if (!file) return;
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadFile = () => {
    if (!file) return;
    const blob = new Blob([file.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.path.split("/").pop() || "code.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!file) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-xl border border-cyan-400/25 bg-black p-6 text-xs text-slate-400">
        Select or create a file in the File Explorer to begin coding.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black">
      {/* Editor Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/25 bg-black px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-xs font-medium text-cyan-200">
            {file.path}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            ({lineCount} lines)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="studio-lang-select" className="sr-only">
            Syntax Language
          </label>
          <select
            id="studio-lang-select"
            value={file.language}
            onChange={(e) => onChangeLanguage(e.target.value as CodingLanguage)}
            className="min-h-[32px] cursor-pointer rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 focus:border-cyan-300 focus:outline-none"
          >
            {CODING_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id} className="bg-black">
                {lang.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadFile}
            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {/* Synchronized Line Numbers + Prism Highlight + Editable Textarea */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#02050b]">
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 overflow-hidden border-r border-cyan-400/20 bg-black py-3 pr-2 text-right font-mono text-[13px] leading-[1.6] tabular-nums text-slate-500 select-none"
        >
          {Array.from({ length: lineCount }).map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        {/* Layered Syntax Pre + Transparent Editable Textarea */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-0 overflow-auto p-3 font-mono text-[13px] leading-[1.6] whitespace-pre text-slate-100"
          >
            <code>{highlightedNodes}</code>
            {"\n"}
          </pre>

          <textarea
            ref={textareaRef}
            value={file.content}
            onChange={(e) => onChangeContent(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label={`Code editor for ${file.path}`}
            className="relative z-10 h-full w-full resize-none overflow-auto bg-transparent p-3 font-mono text-[13px] leading-[1.6] whitespace-pre text-transparent caret-cyan-300 selection:bg-cyan-400/25 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
