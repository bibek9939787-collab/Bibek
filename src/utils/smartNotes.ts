import type { CodingLanguage, NoteCategory, NoteItem } from "../types";

export function autoCategorizeNote(
  title: string,
  content: string
): NoteCategory {
  const combined = `${title} ${content}`.toLowerCase();

  if (
    /(html|css|javascript|python|kotlin|react|sql|bug|code|function|api|script|class|git|android studio)/.test(
      combined
    )
  ) {
    return "Coding";
  }
  if (
    /(exam|study|chapter|math|science|physics|chemistry|biology|homework|formula|class|notes|school|syllabus)/.test(
      combined
    )
  ) {
    return "Study";
  }
  if (
    /(buy|groceries|milk|market|shop|order|price|bill|shopping|vegetables)/.test(
      combined
    )
  ) {
    return "Shopping";
  }
  if (
    /(meeting|client|deadline|project|office|report|presentation|schedule|email)/.test(
      combined
    )
  ) {
    return "Work";
  }
  if (
    /(idea|dream|plan|startup|concept|brainstorm|design|feature|future)/.test(
      combined
    )
  ) {
    return "Ideas";
  }
  if (
    /(family|home|health|doctor|gym|birthday|friend|travel|personal)/.test(
      combined
    )
  ) {
    return "Personal";
  }
  return "General";
}

export function sortSmartNotes(notes: NoteItem[]): NoteItem[] {
  return [...notes].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const ta = a.updatedAtIso ? Date.parse(a.updatedAtIso) : 0;
    const tb = b.updatedAtIso ? Date.parse(b.updatedAtIso) : 0;
    return tb - ta;
  });
}

export interface StaticCodeDiagnostic {
  line?: number;
  severity: "warning" | "error";
  message: string;
}

export function detectBasicSyntaxIssues(
  code: string,
  language: CodingLanguage
): StaticCodeDiagnostic[] {
  const issues: StaticCodeDiagnostic[] = [];
  if (!code.trim()) {
    issues.push({ severity: "warning", message: "Editor file is empty." });
    return issues;
  }

  // Check balanced braces/parentheses/brackets for C-like and web languages
  const pairs: Array<[string, string, string]> = [
    ["{", "}", "curly braces { }"],
    ["(", ")", "parentheses ( )"],
    ["[", "]", "square brackets [ ]"],
  ];

  if (language !== "html" && language !== "sql") {
    for (const [open, close, label] of pairs) {
      let balance = 0;
      for (const ch of code) {
        if (ch === open) balance++;
        if (ch === close) balance--;
      }
      if (balance !== 0) {
        issues.push({
          severity: "error",
          message: `Unbalanced ${label} detected (offset ${balance > 0 ? `+${balance}` : balance}).`,
        });
      }
    }
  }

  const lines = code.split("\n");
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (
      language === "python" &&
      /^(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(
        trimmed
      ) &&
      !trimmed.endsWith(":") &&
      !trimmed.includes("#")
    ) {
      issues.push({
        line: idx + 1,
        severity: "error",
        message: `Python block header may be missing a trailing ':' on line ${idx + 1}.`,
      });
    }

    if (
      (language === "javascript" || language === "react") &&
      /\beval\s*\(/.test(trimmed)
    ) {
      issues.push({
        line: idx + 1,
        severity: "warning",
        message: `Unsafe eval() detected on line ${idx + 1}; avoid dynamic code execution.`,
      });
    }
  });

  if (language === "html" && !/<\/?[a-z][\s\S]*>/i.test(code)) {
    issues.push({
      severity: "warning",
      message: "No valid HTML tags found in this HTML file.",
    });
  }

  return issues;
}
