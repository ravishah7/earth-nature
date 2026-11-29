import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Bot, LoaderCircle, RotateCcw, Send, User } from "lucide-react";
import ReactMarkdown from "react-markdown";

import { sendCopilotMessage } from "../../services/aiApi";
import CopilotContext from "./CopilotContext";

// Chat panel that lives inside the workspace panel (no floating window, so it
// can never cover the globe or the graph). It reads the same selection as the
// rest of the app: `context` = { regionId, regionName, selectedYear,
// chartMode, compare, playing }.
function EarthCopilot({ context, ready }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const abortRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const name = context.regionName || "Global";

  // A different region is a different conversation. (Changing the year, which
  // happens constantly while the timeline plays, does NOT reset the chat.)
  useEffect(() => {
    setMessages([]);
    setInput("");
    setError("");
    setLoading(false);
    abortRef.current?.abort();
    return () => abortRef.current?.abort();
  }, [context.regionId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  // Questions built from what is on screen right now.
  const suggestions = useMemo(() => {
    const global = !context.regionId;
    return [
      `What does the data show for ${name} in ${context.selectedYear}?`,
      `Is ${context.selectedYear} unusual compared with other years for ${name}?`,
      `Explain the long-term trend for ${name}.`,
      global
        ? "Which year was warmest globally, and by how much?"
        : context.parentName
          ? `How does ${name} compare with ${context.parentName} and the world?`
          : `How does ${name} compare with the global average?`,
      "What are the limitations of this data?",
    ];
  }, [context.regionId, context.selectedYear, context.parentName, name]);

  async function handleSubmit(event) {
    event.preventDefault();
    const message = input.trim();
    if (!message || loading || !ready) return;

    const history = messages.slice(-8).map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setError("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await sendCopilotMessage({ context, message, history, signal: controller.signal });
      setMessages((m) => [...m, { role: "assistant", content: result.answer, basedOn: result.basedOn }]);
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message || "Unable to get an AI response.");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <section className="copilot" aria-label="Earth Intelligence Copilot">
      <div className="copilot-top">
        <div className="copilot-title">
          <h2>Earth Intelligence Copilot</h2>
          {messages.length > 0 && (
            <button type="button" className="copilot-new" onClick={() => { setMessages([]); setError(""); }} title="Start a new conversation">
              <RotateCcw size={14} /> New chat
            </button>
          )}
        </div>
        <CopilotContext context={context} />
      </div>

      <div className="copilot-messages">
        {!ready && <p className="copilot-notice">Temperature data isn’t loaded, so the Copilot has nothing to analyse yet.</p>}

        {messages.length === 0 && (
          <div className="copilot-welcome">
            <div className="copilot-welcome-icon"><Bot size={24} /></div>
            <h3>Ask about what you’re looking at</h3>
            <p>
              The Copilot reads the same data as the globe and graph — {name}, {context.selectedYear} —
              and only explains what that data supports.
            </p>
            <div className="copilot-suggestions">
              {suggestions.map((q) => (
                <button key={q} type="button" disabled={!ready || loading}
                  onClick={() => { setInput(q); inputRef.current?.focus(); }}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={`${i}-${m.role}`} className={`copilot-message ${m.role === "user" ? "copilot-user-message" : "copilot-ai-message"}`}>
            <div className="copilot-avatar">{m.role === "user" ? <User size={15} /> : <Bot size={15} />}</div>
            <div className="copilot-message-content">
              <span>{m.role === "user" ? "YOU" : "EARTH COPILOT"}</span>
              {m.role === "assistant" ? (
                <div className="copilot-markdown"><ReactMarkdown>{m.content}</ReactMarkdown></div>
              ) : (
                <p>{m.content}</p>
              )}
              {m.basedOn && (
                <small className="copilot-basis">
                  Based on: {m.basedOn.region.name} · {m.basedOn.view.selectedYear} ·{" "}
                  {m.basedOn.view.yearRange[0]}–{m.basedOn.view.yearRange[1]} ·{" "}
                  {m.basedOn.series.validYears}/{m.basedOn.series.totalYears} valid years · baseline {m.basedOn.baseline}
                </small>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="copilot-loading">
            <LoaderCircle size={16} className="copilot-spinner" /> Analysing {name}…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="copilot-error" role="alert"><AlertCircle size={15} /> {error}</div>
      )}

      <form className="copilot-input-area" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask about ${name}…`}
          maxLength={2000}
          disabled={!ready || loading}
          aria-label="Ask the Copilot"
        />
        <button type="submit" disabled={!ready || loading || !input.trim()} aria-label="Send message">
          {loading ? <LoaderCircle size={18} className="copilot-spinner" /> : <Send size={18} />}
        </button>
      </form>
      <p className="copilot-disclaimer">AI explanations are grounded in the EarthExplorer dataset and can still contain mistakes.</p>
    </section>
  );
}

export default EarthCopilot;
