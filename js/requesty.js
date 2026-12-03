// requesty.js
//
// Note generation via Requesty (https://docs.requesty.ai) — a unified,
// OpenAI-compatible LLM router. This module always talks to Requesty's
// EU endpoint (Frankfurt, AWS eu-central-1) and only requests EU-region
// models, so both Requesty's processing AND the model inference stay in
// the EU (GDPR compliant):
//
//   - Claude Haiku 5.5 -> bedrock/claude-haiku-5-5@eu-north-1 (AWS Bedrock, EU)
//   - Claude Opus 5.5  -> bedrock/claude-opus-5-5@eu-north-1 (AWS Bedrock, Stockholm)
//   - GPT-6 Luna       -> azure/gpt-6-luna@swedencentral     (Azure, Sweden Central)
//   - GPT-6.2 Sol      -> azure/gpt-6.2-sol@swedencentral    (Azure, Sweden Central)
//   - GPT-6.1 Terra    -> azure/gpt-6.1-terra@swedencentral  (Azure, Sweden Central)
//   - GPT-5.5          -> azure/gpt-5.5@swedencentral        (Azure, Sweden Central)
//   - GPT-5.6 Luna     -> azure/gpt-5.6-luna@swedencentral   (Azure, Sweden Central)
//   - GPT-5.6 Terra    -> azure/gpt-5.6-terra@swedencentral  (Azure, Sweden Central)
//   - GPT-5.6 Sol      -> azure/gpt-5.6-sol@swedencentral    (Azure, Sweden Central)
//   - Gemini 4 Neon    -> vertex/gemini-4-neon@eu             (Google Vertex AI, EU)
//   - Gemini 4 Argon   -> vertex/gemini-4-argon@eu            (Google Vertex AI, EU)
//   - Gemini 4 Carbon  -> vertex/gemini-4-carbon@eu           (Google Vertex AI, EU)
//   - Gemini 4 Hydrogen -> vertex/gemini-4-hydrogen@eu        (Google Vertex AI, EU)
//   - Gemini 3.8 Flash -> vertex/gemini-3.8-flash@eu          (Google Vertex AI, EU)
//   - DeepSeek V4 Pro  -> tensorx/deepseek-v4-pro-0813         (TensorX, EU)
//   - DeepSeek V4.1    -> sference/deepseek-v4.1-flash        (Sference, EU)
//   - GLM-5.3 Flash   -> melious/glm-5.3-flash               (Melious, EU)
//   - Kimi K3          -> nebius/kimi-k3                      (Nebius, EU)
//   - Mistral Large 4  -> mistral/mistral-large-4             (Mistral AI, EU)
//
// sessionStorage keys used:
//   requesty_api_key   (set on the start page, index.html)
//   requesty_model     (one of the Requesty model values registered below)
//
// API notes (see https://docs.requesty.ai/quickstart and
// https://docs.requesty.ai/features/eu-routing):
//   - Endpoint:   POST https://router.eu.requesty.ai/v1/chat/completions
//   - Auth:       Authorization: Bearer <requesty_api_key>
//   - Format:     OpenAI Chat Completions (messages / stream / usage)
//   - Streaming:  SSE; usage arrives in a final chunk when
//                 stream_options.include_usage is set
//   - Haiku 5.5:  Native Claude /v1/messages on the same EU router, with
//                 x-api-key auth, adaptive thinking and output_config.effort.
//                 Off explicitly sets thinking.type to disabled.
//   - Reasoning:  For the other variants, `reasoning_effort` works for both OpenAI models and
//                 Anthropic models. Requesty forwards the standard OpenAI
//                 efforts, including model-supported "xhigh", and converts
//                 Anthropic efforts to a thinking-token budget.
//                 "none" is normally omitted for variants that use adaptive
//                 defaults; GPT-6 and DeepSeek variants explicitly send
//                 "none" when the user selects it.

import {
  beginNoteRun,
  bindGenerateNoteButton,
  buildStandardNotePrompt,
  finishNoteAbort,
  getSelectValue,
  pushNormalizedNoteUsage,
  requireSessionKey,
  resolveCommonNoteInputs,
  startNoteTimer,
  streamChatCompletionsSse
} from "./core/note-runner.js";
import {
  REQUESTY_ROUTE_IDS,
  getDefaultRequestyReasoning,
  normalizeRequestyModel,
  normalizeRequestyNanoReasoning,
  normalizeSharedRequestyReasoning
} from "./core/provider-registry.js";
import { generateRequestyClaudeMessage } from "./core/requesty-claude.js";

// EU router: Requesty processing/storage stays in Frankfurt. Combined with
// the EU-region model ids below, no request data leaves the EU.
const REQUESTY_EU_CHAT_COMPLETIONS_URL =
  "https://router.eu.requesty.ai/v1/chat/completions";

// -----------------------------------------------------------------------------
// Variant configuration table
// -----------------------------------------------------------------------------
//
// Keyed by the #requestyModel select value / requesty_model session value.
//
//   requestyModelId : full `provider/model@region` id sent to Requesty
//   pricingModelId  : short key used by note-usage-cost.js pricing tables
//                     and pushed as `modelId` in usage payloads

const VARIANTS = Object.freeze({
  "claude-opus-5-5": {
    // AWS Bedrock, EU (Stockholm region). Opus 5.5 always reasons; the app
    // intentionally exposes only low | medium | high and defaults to low.
    requestyModelId: REQUESTY_ROUTE_IDS["claude-opus-5-5"],
    pricingModelId: "claude-opus-5-5",
    reasoningSelector: "dedicated"
  },
  "claude-sonnet-5-5": {
    // Google Vertex AI, EU-resident deployment (GDPR). Confirmed model id
    // on Requesty: vertex/claude-sonnet-5-5@eu.
    requestyModelId: REQUESTY_ROUTE_IDS["claude-sonnet-5-5"],
    pricingModelId: "claude-sonnet-5-5"
  },
  "claude-haiku-5-5": {
    // Stockholm Bedrock entry point; EU inference may use other EU regions.
    requestyModelId: REQUESTY_ROUTE_IDS["claude-haiku-5-5"],
    pricingModelId: "claude-haiku-5-5",
    reasoningSelector: "dedicated",
    messagesApi: true
  },
  "gpt-6-luna": {
    // Azure OpenAI, Sweden Central (EU). The app intentionally exposes only
    // none | low | medium | high and defaults to low when no choice is stored.
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-6-luna"],
    pricingModelId: "gpt-6-luna",
    reasoningSelector: "dedicated",
    sendNoneReasoning: true
  },
  "gpt-6.2-sol": {
    // Azure OpenAI, Sweden Central (EU). Reasoning cannot be set to none.
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-6.2-sol"],
    pricingModelId: "gpt-6.2-sol",
    reasoningSelector: "dedicated"
  },
  "gpt-6.1-terra": {
    // Azure OpenAI, Sweden Central (EU). The app intentionally exposes only
    // none | low | medium | high and defaults to low when no choice is stored.
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-6.1-terra"],
    pricingModelId: "gpt-6.1-terra",
    reasoningSelector: "dedicated",
    sendNoneReasoning: true
  },
  "gpt-5.5": {
    // Azure OpenAI, Sweden Central (EU).
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-5.5"],
    pricingModelId: "gpt-5.5"
  },
  "gpt-5-nano": {
    // Azure OpenAI, Sweden Central (EU). GPT-5 Nano is a reasoning model whose
    // reasoning_effort values are minimal | low | medium | high (default
    // medium) — read from the dedicated #requestyNanoReasoning selector.
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-5-nano"],
    pricingModelId: "gpt-5-nano",
    reasoningSelector: "dedicated"
  },
  "gpt-5.6-luna": {
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-5.6-luna"],
    pricingModelId: "gpt-5.6-luna",
    reasoningSelector: "dedicated"
  },
  "gpt-5.6-terra": {
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-5.6-terra"],
    pricingModelId: "gpt-5.6-terra",
    reasoningSelector: "dedicated"
  },
  "gpt-5.6-sol": {
    requestyModelId: REQUESTY_ROUTE_IDS["gpt-5.6-sol"],
    pricingModelId: "gpt-5.6-sol",
    reasoningSelector: "dedicated"
  },
  "gemini-4-neon": {
    requestyModelId: REQUESTY_ROUTE_IDS["gemini-4-neon"],
    pricingModelId: "gemini-4-neon",
    reasoningSelector: "dedicated"
  },
  "gemini-4-argon": {
    // Google Vertex AI EU deployment. Requesty currently applies a 50%
    // endpoint discount. Low | medium | high are supported; the app defaults
    // to low through provider-registry.js.
    requestyModelId: REQUESTY_ROUTE_IDS["gemini-4-argon"],
    pricingModelId: "gemini-4-argon",
    reasoningSelector: "dedicated"
  },
  "gemini-4-carbon": {
    requestyModelId: REQUESTY_ROUTE_IDS["gemini-4-carbon"],
    pricingModelId: "gemini-4-carbon",
    reasoningSelector: "dedicated"
  },
  "gemini-4-hydrogen": {
    requestyModelId: REQUESTY_ROUTE_IDS["gemini-4-hydrogen"],
    pricingModelId: "gemini-4-hydrogen",
    reasoningSelector: "dedicated"
  },
  "gemini-3.8-flash": {
    // Google Vertex AI EU deployment. The supported reasoning levels are
    // low | medium | high. The app intentionally defaults to low.
    requestyModelId: REQUESTY_ROUTE_IDS["gemini-3.8-flash"],
    pricingModelId: "gemini-3.8-flash",
    reasoningSelector: "dedicated"
  },
  "deepseek-v4-pro-0813": {
    // Pinned TensorX EU deployment. The friendly UI name intentionally omits
    // the provider's 0813 snapshot suffix.
    requestyModelId: REQUESTY_ROUTE_IDS["deepseek-v4-pro-0813"],
    pricingModelId: "deepseek-v4-pro-0813",
    reasoningSelector: "dedicated",
    sendNoneReasoning: true
  },
  "deepseek-v4.1-flash": {
    // Pinned Sference EU deployment.
    requestyModelId: REQUESTY_ROUTE_IDS["deepseek-v4.1-flash"],
    pricingModelId: "deepseek-v4.1-flash",
    reasoningSelector: "dedicated",
    sendNoneReasoning: true
  },
  "glm-5.3-flash": {
    requestyModelId: REQUESTY_ROUTE_IDS["glm-5.3-flash"],
    pricingModelId: "glm-5.3-flash",
    reasoningSelector: "provider-default"
  },
  "kimi-k3": {
    // Nebius's EU-hosted endpoint. Kimi K3 always reasons and supports
    // reasoning_effort low | high | max. The app defaults to low.
    requestyModelId: REQUESTY_ROUTE_IDS["kimi-k3"],
    pricingModelId: "kimi-k3",
    reasoningSelector: "dedicated"
  },
  "mistral-large-4": {
    // Pinned Mistral AI EU endpoint. Requesty currently applies a 50%
    // endpoint discount. Reasoning is none | high and defaults to none.
    requestyModelId: REQUESTY_ROUTE_IDS["mistral-large-4"],
    pricingModelId: "mistral-large-4",
    reasoningSelector: "dedicated",
    sendNoneReasoning: true
  }
});

const DEFAULT_VARIANT_KEY = "claude-opus-5-5";

// -----------------------------------------------------------------------------
// Shared helpers
// -----------------------------------------------------------------------------

function getSelectedVariantKey() {
  const raw = String(
    document.getElementById("requestyModel")?.value ||
      sessionStorage.getItem("requesty_model") ||
      DEFAULT_VARIANT_KEY
  ).trim().toLowerCase();

  const normalized = normalizeRequestyModel(raw);
  return VARIANTS[normalized] ? normalized : DEFAULT_VARIANT_KEY;
}

function resolveEffectiveMode() {
  // All Requesty models are mode-driven: they read the shared
  // #noteProviderMode dropdown (streaming | non-streaming) at run time.
  return getSelectValue("noteProviderMode", "streaming").toLowerCase();
}

function resolveReasoningLevel(variantKey, variantConfig) {
  // Claude Opus / Haiku 5.5, GPT-5 Nano, GPT-5.6, GPT-6 Luna / GPT-6.1 Terra / GPT-6.2 Sol,
  // Gemini 4 Carbon / Neon / Argon / Hydrogen, Gemini 3.8 Flash, DeepSeek, Kimi K3,
  // and Mistral Large 4 use the dedicated selector.
  // Its options are hydrated for the selected model by provider-persistence.js.
  if (variantConfig?.reasoningSelector === "provider-default") return null;
  if (variantConfig && variantConfig.reasoningSelector === "dedicated") {
    return normalizeRequestyNanoReasoning(
      getSelectValue("requestyNanoReasoning", getDefaultRequestyReasoning(variantKey)),
      variantKey
    );
  }
  // All other Requesty models reuse the shared #gpt5Reasoning selector
  // (none | low | medium | high). For Claude Sonnet 5.5, Requesty accepts
  // reasoning_effort on its OpenAI-compatible endpoint and maps it to a
  // thinking budget; "none" is handled in buildRequestBody by omitting the
  // parameter. For GPT-5.5 it is the native OpenAI effort string.
  return normalizeSharedRequestyReasoning(
    getSelectValue("gpt5Reasoning", "low")
  );
}

function buildRequestBody({
  requestyModelId,
  finalPromptText,
  supplementaryWrapped,
  transcriptionText,
  streaming,
  reasoningLevel,
  sendNoneReasoning = false
}) {
  const requestBody = {
    model: requestyModelId,
    messages: [
      { role: "system", content: finalPromptText },
      { role: "user", content: `${supplementaryWrapped}${transcriptionText}` }
    ]
  };

  if (streaming) {
    requestBody.stream = true;
    // Opt in to the final usage chunk so token counts / cost can be shown.
    requestBody.stream_options = { include_usage: true };
  }

  if (reasoningLevel && (reasoningLevel !== "none" || sendNoneReasoning)) {
    requestBody.reasoning_effort = reasoningLevel;
  }

  return requestBody;
}

function pushRequestyUsage(variantConfig, usage) {
  if (!usage) return;

  pushNormalizedNoteUsage({
    providerKey: "requesty",
    modelId: variantConfig.pricingModelId,
    usage,
    meta: {
      reasoningTokens: usage?.completion_tokens_details?.reasoning_tokens ?? 0,
      // Requesty reports its exact USD cost per request. The cost display
      // prefers this value and falls back to the static model price table.
      requestyReportedCost: typeof usage?.cost === "number" ? usage.cost : null
    }
  });

  if (typeof usage?.cost === "number") {
    console.log(`[Requesty] reported request cost: $${usage.cost}`);
  }
}

// -----------------------------------------------------------------------------
// Core engine
// -----------------------------------------------------------------------------

async function generateNote(revision) {
  const variantKey = getSelectedVariantKey();
  const variantConfig = VARIANTS[variantKey];

  const effectiveMode = resolveEffectiveMode();
  const streaming = effectiveMode !== "non-streaming";
  const runMeta = {
    provider: "requesty",
    model: variantConfig.pricingModelId,
    mode: effectiveMode
  };

  const { app, controller } = beginNoteRun(runMeta, revision);
  if (!controller) {
    return;
  }

  const common = resolveCommonNoteInputs(app, revision);
  if (!common) {
    return;
  }

  const {
    transcriptionText,
    promptText,
    supplementaryWrapped,
    generatedNoteField,
    noteTimerElement
  } = common;

  generatedNoteField.value = "";
  const noteTimer = startNoteTimer(noteTimerElement);

  const apiKey = requireSessionKey("requesty_api_key", {
    alertText:
      "No Requesty API key available.\n\n" +
      "Please paste your Requesty API key on the start page before using the Requesty provider.",
    onMissing: () => {
      noteTimer.stop("");
      app.finishNoteGeneration?.();
    }
  });

  if (!apiKey) {
    return;
  }

  const finalPromptText = (revision ? promptText : buildStandardNotePrompt(promptText));
  const reasoningLevel = resolveReasoningLevel(variantKey, variantConfig);
  const requestBody = buildRequestBody({
    requestyModelId: variantConfig.requestyModelId,
    finalPromptText,
    supplementaryWrapped,
    transcriptionText,
    streaming,
    reasoningLevel,
    sendNoneReasoning: variantConfig.sendNoneReasoning === true
  });

  try {
    if (variantConfig.messagesApi) {
      const result = await generateRequestyClaudeMessage({
        apiKey, model: variantConfig.requestyModelId,
        system: finalPromptText,
        userText: `${supplementaryWrapped}${transcriptionText}`,
        reasoningLevel, streaming, signal: controller.signal,
        requireCompletion: Boolean(revision),
        onDelta: (textChunk) => { generatedNoteField.value += textChunk; }
      });
      if (!streaming) generatedNoteField.value = result.text;
      pushRequestyUsage(variantConfig, result.usage);
    } else {
      const resp = await fetch(REQUESTY_EU_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });

      if (!streaming) {
        if (!resp.ok) {
          const errText = await resp.text().catch(() => "");
          throw new Error(`Requesty error ${resp.status}: ${errText}`);
        }

        const json = await resp.json();
        const finishReason = json?.choices?.[0]?.finish_reason;
        if (revision && finishReason && finishReason !== "stop") {
          throw new Error("The note revision did not finish normally.");
        }
        pushRequestyUsage(variantConfig, json?.usage ?? null);
        generatedNoteField.value = json?.choices?.[0]?.message?.content || "";
      } else {
        await streamChatCompletionsSse(resp, {
          signal: controller.signal,
          errorLabel: "Requesty",
          captureUsage: true,
          requireCompletion: Boolean(revision),
          onDelta: (textChunk) => {
            generatedNoteField.value += textChunk;
          },
          onDone: (finalEvent) => {
            pushRequestyUsage(variantConfig, finalEvent?.usage ?? null);
          },
          onError: (error) => {
            throw error;
          }
        });
      }
    }

    noteTimer.stop("Text generation completed!");
    app.emitNoteFinished?.(runMeta);
  } catch (error) {
    if (error?.name === "AbortError") {
      finishNoteAbort({
        app,
        generatedNoteField,
        noteTimer,
        runMeta
      });
      return;
    }

    noteTimer.stop("");
    generatedNoteField.value = "Error generating note via Requesty: " + error;
    app.finishNoteGeneration?.();
  }
}

// -----------------------------------------------------------------------------
// Public init functions
// -----------------------------------------------------------------------------
//
// All effective providers (requesty-claude / requesty-sonnet / requesty-haiku /
// requesty-gpt6-* / requesty-gpt55 / requesty-nano / requesty-gpt56-* /
// requesty-gemini4-* / requesty-gemini38-flash / requesty-deepseek-* / requesty-kimi-k3 /
// requesty-mistral-large-4)
// bind the same generate function; the active model is read from the
// #requestyModel select / requesty_model session key at click time. Separate
// exports are kept so the provider-registry entries stay explicit and
// symmetrical with the OpenAI module.

function initRequestyClaudeOpus55() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyClaudeSonnet55() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyClaudeHaiku55() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt6Luna() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt62Sol() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt61Terra() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt55() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt5Nano() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt56Luna() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt56Terra() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGpt56Sol() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGemini4Neon() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGemini4Argon() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGemini4Carbon() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGemini4Hydrogen() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGemini38Flash() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyDeepSeekV4Pro() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyDeepSeekV41Flash() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyGlm53Flash() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyKimiK3() {
  bindGenerateNoteButton(generateNote);
}

function initRequestyMistralLarge4() {
  bindGenerateNoteButton(generateNote);
}

export {
  initRequestyClaudeOpus55,
  initRequestyClaudeSonnet55,
  initRequestyClaudeHaiku55,
  initRequestyGpt6Luna,
  initRequestyGpt62Sol,
  initRequestyGpt61Terra,
  initRequestyGpt55,
  initRequestyGpt5Nano,
  initRequestyGpt56Luna,
  initRequestyGpt56Terra,
  initRequestyGpt56Sol,
  initRequestyGemini4Neon,
  initRequestyGemini4Argon,
  initRequestyGemini4Carbon,
  initRequestyGemini4Hydrogen,
  initRequestyGemini38Flash,
  initRequestyDeepSeekV4Pro,
  initRequestyDeepSeekV41Flash,
  initRequestyGlm53Flash,
  initRequestyKimiK3,
  initRequestyMistralLarge4
};
