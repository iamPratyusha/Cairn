const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Free OpenRouter models, ordered fastest-first. Measured 2026-12-15 on a real scope-analysis
 * prompt with JSON output (single run, so treat as a guide, not a guarantee):
 *   nvidia/nemotron-3.5-super-vl:free  ~1.6s, valid JSON, supports response_format
 *   openrouter/free                    ~1.8s, valid JSON (OpenRouter picks a free model)
 *   nvidia/nemotron-3.5-lightning:free ~2.4s, valid JSON
 *   google/gemma-4-*                   fast but frequently 429 on the free tier
 *   z-ai/glm-5.3:free, meta/muse-*     reasoning is mandatory -> slow, last resort only
 * Free model lists change often; any 404/429/5xx simply moves on to the next one.
 */
const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const FAST_FREE_FALLBACK_MODELS = [
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "z-ai/glm-5.3:free",
] as const;

const REQUEST_TIMEOUT_MS = 12_000;
/** Total wall-clock budget across all models so the route never hangs. */
const TOTAL_BUDGET_MS = 40_000;

type OpenRouterCompletionArgs = {
  systemPrompt: string;
  userMessage: string;
  model?: string;
  /** Throw to reject a completion (e.g. invalid JSON) and try the next model. */
  validate?: (text: string) => void;
};

type OpenRouterResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
};

export class OpenRouterAuthError extends Error {}

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

function extractMessageText(
  content: string | Array<{ type?: string; text?: string }> | undefined,
): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("");
}

function buildModelCandidates(configuredModel: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const candidate of [configuredModel, ...FAST_FREE_FALLBACK_MODELS]) {
    const trimmed = candidate.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      ordered.push(trimmed);
    }
  }
  return ordered;
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userMessage: string,
  options: { useJsonResponseFormat: boolean; disableReasoning: boolean; timeoutMs: number },
): Promise<{ ok: boolean; status: number; data: OpenRouterResponse; rawText: string }> {
  const body: Record<string, unknown> = {
    model,
    temperature: 0.2,
    max_tokens: options.disableReasoning ? 1200 : 2800,
    provider: {
      sort: "throughput",
      allow_fallbacks: true,
    },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
  };

  if (options.disableReasoning) {
    body.reasoning = { enabled: false };
  }

  if (options.useJsonResponseFormat) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      "X-Title": "Nova AI",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(options.timeoutMs),
  });

  const rawText = await response.text();
  let data: OpenRouterResponse = {};
  try {
    data = rawText ? (JSON.parse(rawText) as OpenRouterResponse) : {};
  } catch {
    data = {};
  }

  return { ok: response.ok, status: response.status, data, rawText };
}

/**
 * Generates a scope-analysis completion via OpenRouter's Chat Completions API.
 *
 * Tries the fastest free models first and fails over to the next one on anything that is
 * specific to a single model or provider: rate limits, outages, 404/403/402, mandatory
 * reasoning, unsupported parameters, timeouts, empty output, or output that fails `validate`.
 * Only a bad API key (401) aborts immediately, since every model would fail the same way.
 */
export async function generateOpenRouterAnalysis({
  systemPrompt,
  userMessage,
  model,
  validate,
}: OpenRouterCompletionArgs): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  const envModel = process.env.OPENROUTER_MODEL_ID?.trim();
  const explicit = model?.trim() || envModel || "";
  const resolvedModel = !explicit ? DEFAULT_OPENROUTER_MODEL : explicit;
  const candidates = buildModelCandidates(resolvedModel);

  const startedAt = Date.now();
  const failures: string[] = [];

  for (const candidate of candidates) {
    let useJsonResponseFormat = true;
    let disableReasoning = true;

    for (let attempt = 0; attempt < 3; attempt++) {
      const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
      if (remaining < 2_000) {
        throw new Error(
          `OpenRouter error: no free model answered in time (${failures.slice(-3).join("; ") || "timeout"}).`,
        );
      }

      try {
        const result = await callOpenRouter(apiKey, candidate, systemPrompt, userMessage, {
          useJsonResponseFormat,
          disableReasoning,
          timeoutMs: Math.min(REQUEST_TIMEOUT_MS, remaining),
        });

        if (result.ok) {
          const text = extractMessageText(result.data.choices?.[0]?.message?.content).trim();
          if (!text) {
            failures.push(`${candidate}: empty response`);
            break;
          }
          if (validate) {
            try {
              validate(text);
            } catch (validationError) {
              const reason = validationError instanceof Error ? validationError.message : "invalid output";
              failures.push(`${candidate}: ${reason}`);
              break;
            }
          }
          return text;
        }

        const msg = result.data.error?.message || result.rawText.slice(0, 200) || `HTTP ${result.status}`;

        if (result.status === 401) {
          throw new OpenRouterAuthError(
            "OpenRouter rejected the API key (401). Check OPENROUTER_API_KEY in .env.local.",
          );
        }

        // Adapt parameters for this model, then retry the same model.
        if (result.status === 400 && /reasoning/i.test(msg)) {
          if (disableReasoning) {
            disableReasoning = false; // "reasoning is mandatory" -> leave it on
            continue;
          }
        }
        if (
          result.status === 400 &&
          useJsonResponseFormat &&
          /response_format|json_object|structured/i.test(msg)
        ) {
          useJsonResponseFormat = false;
          continue;
        }

        // Anything else (429, 5xx, 404, 403, 402, other 400s) is model/provider specific.
        failures.push(`${candidate}: HTTP ${result.status} ${msg.slice(0, 80)}`);
        break;
      } catch (err) {
        if (err instanceof OpenRouterAuthError) throw err;
        failures.push(
          `${candidate}: ${err instanceof Error ? err.message : "request failed"}`.slice(0, 120),
        );
        break;
      }
    }
  }

  throw new Error(`OpenRouter error: all free models failed (${failures.slice(-3).join("; ")}).`);
}
