"use node";

import { isDebugEnabled } from "../lib/config";

type Endpoint = "responses" | "images/generations" | "images/edits";

interface Usage {
  input_tokens?: number;
  input_tokens_details?: { image_tokens?: number; text_tokens?: number; cached_tokens?: number };
  output_tokens?: number;
  output_tokens_details?: { reasoning_tokens?: number };
}

// Only numeric counters and the configured model/endpoint belong in diagnostics.
// Reasoning tokens are already part of output_tokens.
function logUsage(endpoint: Endpoint, model: unknown, usage?: Usage) {
  if (!usage || typeof model !== "string") return;
  const counts = {
    input: usage.input_tokens,
    inputText: usage.input_tokens_details?.text_tokens,
    inputImages: usage.input_tokens_details?.image_tokens,
    cachedInput: usage.input_tokens_details?.cached_tokens,
    output: usage.output_tokens,
    reasoning: usage.output_tokens_details?.reasoning_tokens,
  };
  const tokens = Object.fromEntries(
    Object.entries(counts).filter(([, count]) => Number.isFinite(count)),
  );
  if (Object.keys(tokens).length) console.info("OpenAI token usage", { model, endpoint, tokens });
}

// Keep provider error bodies out of logs and client errors. They may contain
// personal details from the book or a fragment of the project key.
export async function requestOpenAI<T>(
  endpoint: Endpoint,
  payload: FormData | Record<string, unknown>,
  caller?: AbortSignal,
): Promise<T> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_API_KEY is missing from the Convex deployment.");
  const headers = new Headers({ Authorization: `Bearer ${key}` });
  if (!(payload instanceof FormData)) headers.set("Content-Type", "application/json");
  const body = payload instanceof FormData ? payload : JSON.stringify(payload);
  // Never automatically repeat a potentially billable image operation.
  const text = endpoint === "responses";
  for (let attempt = 0; ; attempt++) {
    const deadline = AbortSignal.timeout(text ? 120_000 : 250_000);
    const signal = caller ? AbortSignal.any([deadline, caller]) : deadline;
    signal.throwIfAborted();
    const response = await fetch(`https://api.openai.com/v1/${endpoint}`, {
      method: "POST",
      headers,
      body,
      signal,
    }).catch(() => null);
    signal.throwIfAborted();

    if (response?.ok) {
      try {
        const result = (await response.json()) as T & { usage?: Usage };
        if (isDebugEnabled()) {
          logUsage(
            endpoint,
            payload instanceof FormData ? payload.get("model") : payload.model,
            result?.usage,
          );
        }
        return result;
      } catch {
        signal.throwIfAborted();
        throw new Error("OpenAI returned an unreadable response.");
      }
    }
    const status = response?.status;
    // An interactive story request waits for an explicit retry from the reader.
    if (!caller && text && attempt === 0 && (!status || status === 429 || status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      continue;
    }
    throw new Error(
      status ? `OpenAI ${endpoint} failed (HTTP ${status}).` : "Could not reach OpenAI.",
    );
  }
}
