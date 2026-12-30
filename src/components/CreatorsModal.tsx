import { ShieldCheck, Sparkles, X } from "lucide-react";
import { CREATOR_CREDIT, CREATOR_NAME } from "../types";

interface CreatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: "about" | "safety";
}

export function CreatorsModal({
  isOpen,
  onClose,
  initialSection = "about",
}: CreatorsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="jassi-info-dialog-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-cyan-400/25 bg-[#050810] p-6 shadow-[0_0_50px_rgba(0,229,255,0.12)] sm:rounded-2xl">
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-cyan-500/15 pb-4">
          <h2
            id="jassi-info-dialog-title"
            className="font-display text-xl font-semibold text-white"
          >
            {initialSection === "safety"
              ? "Voice & AI Safety"
              : "About JASSI AI"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-cyan-500/25 text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6">
          {/* About & Creator Credit */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
              <Sparkles className="h-4 w-4" />
              <span>{CREATOR_CREDIT}</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-300">
              JASSI AI is a continuous hands-free voice and chat assistant
              created by{" "}
              <span className="font-semibold text-cyan-200">{CREATOR_NAME}</span>
              , built for natural conversation in Hindi, Nepali, and English
              with female voice playback.
            </p>
          </div>

          {/* Safety Commitments */}
          <div className="border-t border-cyan-500/15 pt-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-cyan-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Voice & AI Privacy Guarantees</span>
            </div>
            <ul className="space-y-2.5 text-sm leading-relaxed text-slate-300">
              <li>
                <strong className="text-slate-100">
                  Zero Secret Recording:
                </strong>{" "}
                Your microphone remains off until you start Voice Chat or
                enable &ldquo;Hey Jassi&rdquo; wake standby.
              </li>
              <li>
                <strong className="text-slate-100">
                  Instant Stop Control:
                </strong>{" "}
                Tapping Stop Voice Chat immediately ends speech recognition and
                releases microphone access.
              </li>
              <li>
                <strong className="text-slate-100">
                  Protected Credentials:
                </strong>{" "}
                Gemini AI requests run securely through the backend service so
                credentials never reach the browser.
              </li>
              <li>
                <strong className="text-slate-100">
                  Grounded Knowledge:
                </strong>{" "}
                JASSI AI uses live web grounding when needed and acknowledges
                uncertainty rather than inventing facts.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
