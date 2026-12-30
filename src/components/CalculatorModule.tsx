import { useState } from "react";
import { Delete, Sparkles } from "lucide-react";

interface CalculatorModuleProps {
  onExplainInChat: (prompt: string) => void;
}

function safeEvaluateMath(expr: string): string {
  const sanitized = expr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/π/g, `(${Math.PI})`)
    .replace(/√\(/g, "Math.sqrt(")
    .replace(/sin\(/g, "Math.sin((Math.PI/180)*")
    .replace(/cos\(/g, "Math.cos((Math.PI/180)*")
    .replace(/tan\(/g, "Math.tan((Math.PI/180)*")
    .replace(/log\(/g, "Math.log10(");

  // Strict allowlist check before evaluation
  if (!/^[0-9+\-*/().,%\sMathsqrtincoslogPI]+$/.test(sanitized)) {
    throw new Error("Invalid expression");
  }

  // Balance any unclosed parentheses cleanly
  const openCount = (sanitized.match(/\(/g) || []).length;
  const closeCount = (sanitized.match(/\)/g) || []).length;
  const balanced =
    openCount > closeCount
      ? sanitized + ")".repeat(openCount - closeCount)
      : sanitized;

  const fn = new Function(`"use strict"; return (${balanced});`);
  const value = fn();
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("Undefined");
  }
  return Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(8)));
}

const KEYS = [
  ["C", "(", ")", "÷"],
  ["sin(", "cos(", "tan(", "×"],
  ["7", "8", "9", "−"],
  ["4", "5", "6", "+"],
  ["1", "2", "3", "√("],
  ["0", ".", "π", "="],
];

export function CalculatorModule({ onExplainInChat }: CalculatorModuleProps) {
  const [expression, setExpression] = useState<string>("");
  const [result, setResult] = useState<string>("0");
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>(
    []
  );

  const handleKey = (key: string) => {
    if (key === "C") {
      setExpression("");
      setResult("0");
      return;
    }
    if (key === "=") {
      if (!expression.trim()) return;
      try {
        const computed = safeEvaluateMath(expression);
        setResult(computed);
        setHistory((prev) =>
          [{ expr: expression, res: computed }, ...prev].slice(0, 8)
        );
      } catch {
        setResult("Error");
      }
      return;
    }
    setExpression((prev) => prev + key);
  };

  const handleBackspace = () => {
    setExpression((prev) => prev.slice(0, -1));
  };

  return (
    <section
      aria-label="Scientific Calculator"
      className="flex min-h-0 flex-1 flex-col rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Scientific Calculator
          </h2>
          <p className="text-xs text-slate-400">
            Compute instantly or ask JASSI AI for step-by-step explanations
          </p>
        </div>
        <button
          type="button"
          disabled={!expression && result === "0"}
          onClick={() =>
            onExplainInChat(
              `Explain step by step how to calculate: ${expression || result} = ${result}`
            )
          }
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Explain with AI</span>
        </button>
      </div>

      {/* Display */}
      <div className="mb-4 rounded-xl border border-cyan-500/20 bg-[#020408] p-4 text-right">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-200"
          >
            <Delete className="h-4 w-4" />
          </button>
          <p className="min-h-[24px] flex-1 truncate font-mono text-sm text-slate-400">
            {expression || "0"}
          </p>
        </div>
        <p className="mt-2 truncate font-mono text-3xl font-semibold tabular-nums text-cyan-200">
          {result}
        </p>
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-2">
        {KEYS.flat().map((key) => {
          const isEquals = key === "=";
          const isOperator = ["÷", "×", "−", "+", "C"].includes(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleKey(key)}
              className={`min-h-[48px] cursor-pointer rounded-xl border font-mono text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                isEquals
                  ? "border-cyan-300 bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  : isOperator
                    ? "border-cyan-500/30 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                    : "border-cyan-500/15 bg-[#080d18] text-slate-100 hover:border-cyan-400/45"
              }`}
            >
              {key}
            </button>
          );
        })}
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="mt-4 flex-1 overflow-y-auto border-t border-cyan-500/15 pt-3">
          <p className="mb-2 text-xs font-medium text-slate-400">
            Recent Calculations
          </p>
          <div className="space-y-1.5">
            {history.map((item, idx) => (
              <button
                key={`${item.expr}-${idx}`}
                type="button"
                onClick={() => {
                  setExpression(item.expr);
                  setResult(item.res);
                }}
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-lg border border-cyan-500/15 bg-[#080d18] px-3 py-1.5 font-mono text-xs text-slate-300 hover:border-cyan-400/45"
              >
                <span className="truncate">{item.expr}</span>
                <span className="ml-3 shrink-0 font-semibold tabular-nums text-cyan-300">
                  = {item.res}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
