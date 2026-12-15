import mammoth from "mammoth";
import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import { generateOpenRouterAnalysis, isOpenRouterConfigured } from "@/lib/ai";

export const runtime = "nodejs";
// OpenRouter failover can take up to ~40s across models; don't let Vercel cut it off at the 10s default.
export const maxDuration = 60;

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_CONTRACT_CHARS = 120_000;
const MAX_REQUEST_CHARS = 8_000;

// Empty = let lib/ai.ts use its fastest-first free model list.
const OPENROUTER_MODEL_ID = process.env.OPENROUTER_MODEL_ID || "";

type AnalysisResult = {
  isScopeCreep: boolean;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  violatedClause: string;
  analysis: string;
  estimatedExtraHours: number;
  suggestedEmailResponse: string;
};

type ReplyTone = "firm" | "friendly" | "formal";

const TONE_INSTRUCTIONS: Record<ReplyTone, string> = {
  firm: "Write suggestedEmailResponse in a firm, direct tone. Be clear about boundaries and additional costs without sounding hostile.",
  friendly: "Write suggestedEmailResponse in a warm but straightforward tone. Be courteous, then clearly state what is extra work.",
  formal: "Write suggestedEmailResponse in a clear, businesslike tone. Reference the agreement terms precisely without legalistic or inflated language.",
};

function parseTone(value: unknown): ReplyTone {
  if (value === "firm" || value === "friendly" || value === "formal") return value;
  return "formal";
}

function normalizeResult(value: unknown): AnalysisResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("AI provider returned an invalid result.");
  }

  const candidate = value as Record<string, unknown>;
  const rawRisk = typeof candidate.riskLevel === "string" ? candidate.riskLevel.trim().toUpperCase() : "";
  const isScopeCreep = candidate.isScopeCreep;
  if (typeof isScopeCreep !== "boolean") throw new Error("AI provider returned an invalid scope assessment.");
  if (rawRisk !== "LOW" && rawRisk !== "MEDIUM" && rawRisk !== "HIGH") {
    throw new Error("AI provider returned an invalid risk level.");
  }

  let violatedClause = typeof candidate.violatedClause === "string" ? candidate.violatedClause.trim() : "";
  if (isScopeCreep && !violatedClause) throw new Error("AI provider returned an invalid clause.");
  if (!violatedClause) violatedClause = "N/A — request is within agreed scope.";
  if (typeof candidate.analysis !== "string" || !candidate.analysis.trim()) throw new Error("AI provider returned invalid analysis.");
  if (typeof candidate.suggestedEmailResponse !== "string" || !candidate.suggestedEmailResponse.trim()) {
    throw new Error("AI provider returned an invalid response draft.");
  }

  const rawHours = candidate.estimatedExtraHours;
  const hours = typeof rawHours === "number" ? rawHours : typeof rawHours === "string" ? Number(rawHours) : NaN;
  if (!Number.isFinite(hours) || hours < 0) {
    throw new Error("AI provider returned an invalid estimate.");
  }

  return {
    isScopeCreep,
    riskLevel: rawRisk,
    violatedClause,
    analysis: candidate.analysis.trim(),
    estimatedExtraHours: Math.round(hours * 10) / 10,
    suggestedEmailResponse: candidate.suggestedEmailResponse.trim(),
  };
}

function parseJsonResponse(text: string): unknown {
  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const cleaned = (fencedMatch?.[1] ?? text).trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const objectMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objectMatch?.[0]) return JSON.parse(objectMatch[0]);
    throw new Error("AI returned malformed JSON.");
  }
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("contractFile");
    const rawContractValue = formData.get("contractText");
    const clientRequestValue = formData.get("clientRequest");
    const rawContractText = typeof rawContractValue === "string" ? rawContractValue.trim() : "";
    const clientRequest = typeof clientRequestValue === "string" ? clientRequestValue.trim() : "";
    const tone = parseTone(formData.get("tone"));

    if (!clientRequest) return jsonError("Client request is required.", 400);
    if (clientRequest.length > MAX_REQUEST_CHARS) return jsonError("Client request is too long.", 400);

    let extractedContractText = rawContractText;

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) return jsonError("That file is too big — try under 10 MB.", 400);
      const lowerName = file.name.toLowerCase();
      const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
      const isDocx =
        file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        lowerName.endsWith(".docx");
      if (!isPdf && !isDocx) {
        return jsonError("Only PDF or DOCX contracts are supported.", 400);
      }

      const buffer = Buffer.from(await file.arrayBuffer());

      let extractedFileText = "";
      try {
        if (isDocx) {
          const { value } = await mammoth.extractRawText({ buffer });
          extractedFileText = (value || "").trim();
        } else {
          const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
          extractedFileText = (Array.isArray(text) ? text.join("\n") : text || "").trim();
        }
      } catch (extractError) {
        console.warn("Contract extraction failed, falling back to pasted contract text when available.", extractError);
        extractedFileText = "";
      }

      extractedContractText = extractedFileText;
      if (!extractedContractText && rawContractText) {
        extractedContractText = rawContractText;
      }

      if (!extractedContractText) {
        return jsonError("Unable to extract contract text from the uploaded file. Paste the text or upload a readable PDF or DOCX.", 400);
      }
    }

    if (!extractedContractText) return jsonError("No contract text or PDF provided.", 400);
    if (extractedContractText.length > MAX_CONTRACT_CHARS) {
      return jsonError("Contract text is too long.", 400);
    }

    const systemPrompt = `You are Nova AI, a contract compliance analyst. Compare a Statement of Work against an incoming client request. Return only valid JSON, with no markdown, no thinking trace, using exactly this schema: {"isScopeCreep": boolean, "riskLevel": "LOW" | "MEDIUM" | "HIGH", "violatedClause": string, "analysis": string, "estimatedExtraHours": number, "suggestedEmailResponse": string}.

  Use plain language that a freelancer can understand quickly. Be specific and concise:
  - violatedClause: quote or closely paraphrase only the relevant agreement language, in 1-3 sentences.
  - analysis: explain the decision in 2-4 short sentences. Name each requested change that affects scope, but do not restate the whole request.
  - estimatedExtraHours: give a rough, honest estimate. Do not imply false precision.
  - suggestedEmailResponse: write a ready-to-send reply in 3-5 short sentences. State what is outside the current agreement and suggest the next step. You may mention meetings, timelines, budgets, or project history when they are stated in the agreement or incoming request, but do not invent or assume them. Avoid exclamation marks, sales language, corporate jargon, and phrases such as "meaningful architectural extensions", "whatever best supports", or "get something on the books".

  Be conservative: missing detail is not proof of scope creep. Cite the relevant SOW language in violatedClause when scope has changed. ${TONE_INSTRUCTIONS[tone]}`;
    const userMessage = `STATEMENT OF WORK:\n${extractedContractText}\n\nINCOMING CLIENT REQUEST:\n${clientRequest}`;

    if (!isOpenRouterConfigured()) {
      return jsonError("No AI provider configured. Set OPENROUTER_API_KEY in your environment (Vercel: Project Settings > Environment Variables).", 500);
    }

    // OpenRouter: fastest free model first; each answer is validated before it is accepted.
    const text = await generateOpenRouterAnalysis({
      model: OPENROUTER_MODEL_ID,
      systemPrompt,
      userMessage,
      validate: (t) => {
        normalizeResult(parseJsonResponse(t));
      },
    });
    const result = normalizeResult(parseJsonResponse(text));

    return NextResponse.json(result);
  } catch (error) {
    console.error("Analysis error", error);
    const message = error instanceof Error ? error.message : "Unknown server error";
    // Only parse problems get the generic retry text; real causes (bad key, all models busy) stay visible.
    if (/^AI (provider returned|returned malformed)/i.test(message)) {
      return NextResponse.json(
        { error: "The AI response could not be parsed cleanly. Please retry." },
        { status: 502 },
      );
    }
    if (/OpenRouter rejected the API key/i.test(message)) {
      return NextResponse.json({ error: message }, { status: 500 });
    }
    if (/^OpenRouter error:/i.test(message)) {
      return NextResponse.json(
        { error: "The free AI models are busy right now. Please retry in a few seconds." },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
