import { isValidElement, useEffect, useRef, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { ArrowUp, ExternalLink, Volume2, VolumeX } from "lucide-react";
import { ChatCodeBlock } from "./ChatCodeBlock";
import type { ChatMessage } from "../types";

interface ChatPanelProps {
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: (text?: string) => void;
  isLoading: boolean;
  isSpeaking: boolean;
  onSpeakMessage: (text: string, lang?: "en" | "hi" | "ne") => void;
  onStopSpeaking: () => void;
  interimTranscript: string;
}

const STARTER_PROMPTS = [
  "Who created you?",
  "तुम्हें किसने बनाया?",
  "Solve 2x² - 5x - 3 = 0 step by step",
  "नेपालको इतिहासको छोटो परिचय दिनुहोस्",
];

function extractCodeText(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractCodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractCodeText(node.props.children);
  }
  return "";
}

export function ChatPanel({
  messages,
  inputValue,
  onInputChange,
  onSend,
  isLoading,
  isSpeaking,
  onSpeakMessage,
  onStopSpeaking,
  interimTranscript,
}: ChatPanelProps) {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const initialMountIdsRef = useRef<Set<string> | null>(null);
  if (initialMountIdsRef.current === null) {
    initialMountIdsRef.current = new Set(messages.map((m) => m.id));
  }

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;
    onSend(inputValue);
  };

  return (
    <section
      aria-label="Conversation history and input"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 shadow-[0_0_24px_rgba(34,211,238,0.08)]"
    >
      {/* Scrollable Chat Thread */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3.5 sm:px-4">
        {messages.map((msg, index) => {
          const isUser = msg.role === "user";
          const isInitial = initialMountIdsRef.current?.has(msg.id) ?? false;
          const tailOffset = Math.max(0, messages.length - 6);
          const staggerMs =
            isInitial && index >= tailOffset ? (index - tailOffset) * 45 : 0;
          const isFreshAssistant = !isUser && !msg.isError && !isInitial;
          const staggerClass =
            staggerMs === 45
              ? "[animation-delay:45ms]"
              : staggerMs === 90
                ? "[animation-delay:90ms]"
                : staggerMs === 135
                  ? "[animation-delay:135ms]"
                  : staggerMs === 180
                    ? "[animation-delay:180ms]"
                    : staggerMs >= 225
                      ? "[animation-delay:225ms]"
                      : "";

          return (
            <article
              key={msg.id}
              className={`flex flex-col will-change-transform ${staggerClass} ${
                isUser
                  ? "animate-msg-enter-user items-end"
                  : "animate-msg-enter-assistant items-start"
              }`}
            >
              {/* Clean unboxed metadata header */}
              <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-400">
                <span className="font-medium text-cyan-300/95">
                  {isUser ? "Boss" : "JASSI AI"}
                </span>
                <span aria-hidden="true">·</span>
                <time className="tabular-nums">{msg.timestamp}</time>
                {!isUser && !msg.isError && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        isSpeaking
                          ? onStopSpeaking()
                          : onSpeakMessage(msg.text, msg.language)
                      }
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 text-xs text-cyan-400 transition-colors hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
                      aria-label={
                        isSpeaking
                          ? "Stop voice playback"
                          : "Read this response aloud"
                      }
                    >
                      {isSpeaking ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed transition-colors sm:max-w-[85%] ${
                  isUser
                    ? "border border-cyan-400/35 bg-cyan-500/14 text-slate-50"
                    : msg.isError
                      ? "border border-rose-500/35 bg-rose-950/30 text-rose-200"
                      : `border border-cyan-500/15 bg-[#080d18] text-slate-100 ${
                          isFreshAssistant ? "animate-msg-glow-settle" : ""
                        }`
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <div className="max-w-none space-y-2.5 text-[14.5px] leading-relaxed text-slate-100">
                    <ReactMarkdown
                      components={{
                        p({ children }) {
                          return <p className="leading-relaxed">{children}</p>;
                        },
                        h1({ children }) {
                          return (
                            <h1 className="font-display pt-1 text-lg font-semibold text-cyan-200">
                              {children}
                            </h1>
                          );
                        },
                        h2({ children }) {
                          return (
                            <h2 className="font-display pt-1 text-base font-semibold text-cyan-200">
                              {children}
                            </h2>
                          );
                        },
                        h3({ children }) {
                          return (
                            <h3 className="font-display pt-0.5 text-sm font-semibold text-cyan-300">
                              {children}
                            </h3>
                          );
                        },
                        ul({ children }) {
                          return (
                            <ul className="list-disc space-y-1 pl-5 marker:text-cyan-400">
                              {children}
                            </ul>
                          );
                        },
                        ol({ children }) {
                          return (
                            <ol className="list-decimal space-y-1 pl-5 marker:text-cyan-400">
                              {children}
                            </ol>
                          );
                        },
                        li({ children }) {
                          return <li className="leading-relaxed">{children}</li>;
                        },
                        strong({ children }) {
                          return (
                            <strong className="font-semibold text-cyan-100">
                              {children}
                            </strong>
                          );
                        },
                        a({ href, children }) {
                          return (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-cyan-300 underline decoration-cyan-400/50 underline-offset-2 transition-colors hover:text-cyan-200"
                            >
                              {children}
                            </a>
                          );
                        },
                        blockquote({ children }) {
                          return (
                            <blockquote className="border-l-2 border-cyan-400/50 bg-cyan-950/20 py-1.5 pl-3.5 pr-2 text-slate-200 italic">
                              {children}
                            </blockquote>
                          );
                        },
                        hr() {
                          return <hr className="my-2 border-cyan-500/20" />;
                        },
                        pre({ children }) {
                          if (
                            isValidElement<{
                              className?: string;
                              children?: ReactNode;
                            }>(children)
                          ) {
                            const match = /language-([^\s]+)/.exec(
                              children.props.className || ""
                            );
                            const codeText = extractCodeText(
                              children.props.children
                            );
                            return (
                              <ChatCodeBlock
                                code={codeText}
                                language={match?.[1]}
                              />
                            );
                          }
                          return (
                            <ChatCodeBlock code={extractCodeText(children)} />
                          );
                        },
                        code({ className, children, ...props }) {
                          const match = /language-([^\s]+)/.exec(
                            className || ""
                          );
                          const text = extractCodeText(children);
                          if (match || text.includes("\n")) {
                            return (
                              <code className={className} {...props}>
                                {children}
                              </code>
                            );
                          }
                          return (
                            <code
                              className="rounded-md border border-cyan-500/25 bg-cyan-950/45 px-1.5 py-0.5 font-mono text-[13px] text-cyan-200"
                              {...props}
                            >
                              {children}
                            </code>
                          );
                        },
                      }}
                    >
                      {msg.text}
                    </ReactMarkdown>
                  </div>
                )}

                {/* Grounding Citations */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 border-t border-cyan-500/15 pt-2.5">
                    <p className="mb-1.5 text-xs font-medium text-slate-400">
                      Sources
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {msg.sources.slice(0, 4).map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-xs items-center gap-1 truncate text-xs text-cyan-300 underline-offset-2 hover:text-cyan-200 hover:underline"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {src.title || new URL(src.url).hostname}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}

        {/* Live Voice Transcription Preview */}
        {interimTranscript && (
          <div className="animate-msg-enter flex flex-col items-end">
            <span className="mb-1 text-xs text-cyan-300">
              Hearing voice input…
            </span>
            <div className="max-w-[85%] rounded-2xl border border-dashed border-cyan-400/45 bg-cyan-950/25 px-4 py-2.5 text-sm text-cyan-100">
              {interimTranscript}
            </div>
          </div>
        )}

        {/* Thinking State */}
        {isLoading && (
          <div className="animate-msg-enter-assistant flex flex-col items-start">
            <span className="mb-1.5 text-xs font-medium text-cyan-300">
              JASSI AI
            </span>
            <div className="inline-flex items-center gap-2.5 rounded-2xl border border-cyan-400/25 bg-[#080d18] px-4 py-3 text-sm text-cyan-200">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="animate-thinking-dot h-1.5 w-1.5 rounded-full bg-cyan-300 [animation-delay:0ms]" />
                <span className="animate-thinking-dot h-1.5 w-1.5 rounded-full bg-cyan-300 [animation-delay:160ms]" />
                <span className="animate-thinking-dot h-1.5 w-1.5 rounded-full bg-cyan-300 [animation-delay:320ms]" />
              </span>
              <span>Thinking…</span>
            </div>
          </div>
        )}

        {/* Starter Questions when fresh */}
        {messages.length <= 1 && !isLoading && (
          <div className="animate-msg-enter pt-2">
            <p className="mb-2.5 text-xs font-medium text-slate-400">
              Try asking in English, हिन्दी, or नेपाली
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {STARTER_PROMPTS.map((prompt, index) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSend(prompt)}
                  className={`animate-msg-enter min-h-[44px] cursor-pointer rounded-xl border border-cyan-500/20 bg-[#080d18] px-3.5 py-2.5 text-left text-sm text-slate-200 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/55 hover:bg-cyan-500/10 hover:text-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    index === 1
                      ? "[animation-delay:60ms]"
                      : index === 2
                        ? "[animation-delay:120ms]"
                        : index === 3
                          ? "[animation-delay:180ms]"
                          : ""
                  }`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Message Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-cyan-400/25 bg-black p-2.5 sm:px-3.5 sm:py-3"
      >
        <div className="flex items-center gap-2.5">
          <label htmlFor="jassi-message-input" className="sr-only">
            Ask JASSI AI anything
          </label>
          <input
            id="jassi-message-input"
            type="text"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder="Type or speak in English, हिन्दी, or नेपाली…"
            disabled={isLoading}
            className="min-h-[46px] flex-1 rounded-xl border border-cyan-500/20 bg-[#080d18] px-4 py-2.5 text-sm text-slate-100 placeholder-slate-400 transition-colors focus:border-cyan-400 focus:outline-none disabled:opacity-60 sm:text-[15px]"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isLoading}
            aria-label="Send message"
            className="flex min-h-[46px] min-w-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <ArrowUp className="h-4 w-4" />
            <span className="hidden whitespace-nowrap sm:inline">Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
