import { askEarthCopilot } from "../services/ai/earthCopilot.service.js";
import { buildStudyEvidence } from "../services/ai/studyContext.service.js";
import { sendOk, HttpError } from "../utils/response.js";

// Body: { context: { regionId|null, selectedYear, chartMode, compare }, message, history }
// (a bare top-level regionId is still accepted for older clients).
// Only selectors are accepted — numbers are always resolved on the server.
function readContext(body, query) {
  const source = body?.context ?? (query ? query : null) ?? {};
  return {
    regionId: source.regionId ?? body?.regionId ?? null,
    selectedYear: source.selectedYear,
    chartMode: source.chartMode,
    compare: source.compare === true || source.compare === "true",
  };
}

export async function chat(req, res, next) {
  try {
    const { message, history = [] } = req.body ?? {};
    const context = readContext(req.body);

    if (typeof message !== "string" || !message.trim()) {
      throw new HttpError(400, "INVALID_MESSAGE", "Please enter a question.");
    }

    if (message.length > 2000) {
      throw new HttpError(400, "MESSAGE_TOO_LONG", "Question must be under 2000 characters.");
    }

    if (!Array.isArray(history) || history.length > 8) {
      throw new HttpError(400, "INVALID_HISTORY", "Conversation history is invalid.");
    }

    const safeHistory = history.map((item) => {
      if (
        !item ||
        !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" ||
        item.content.length > 4000
      ) {
        throw new HttpError(400, "INVALID_HISTORY", "A conversation message is invalid.");
      }

      return {
        role: item.role,
        content: item.content,
      };
    });

    const result = await askEarthCopilot({
      context,
      message: message.trim(),
      history: safeHistory,
    });

    sendOk(res, result);
  } catch (error) {
    if (error.status && error.code && !(error instanceof HttpError)) {
      return next(new HttpError(error.status, error.code, error.message));
    }

    next(error);
  }
}

// GET /api/ai/context?regionId=&selectedYear=&chartMode=&compare=&full=true
// Shows what the Copilot would be given for the current view. Works without
// an API key, so the pipeline can be inspected and tested on its own.
export async function context(req, res, next) {
  try {
    const { digest, evidence } = await buildStudyEvidence(readContext(null, req.query));
    sendOk(res, req.query.full === "true" ? { digest, evidence } : { digest });
  } catch (error) {
    next(error);
  }
}
