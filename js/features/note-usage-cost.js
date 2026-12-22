
import {
  DEFAULTS,
  getDefaultModelIdForEffectiveNoteProvider,
  isBedrockEffectiveNoteProvider,
  isMistralEffectiveNoteProvider,
  isOpenAiEffectiveNoteProvider,
  isRequestyEffectiveNoteProvider,
  normalizeNoteEffectiveProvider,
  normalizeOpenAiModel,
  resolveEffectiveNoteProvider,
  resolveRequestyEffectiveProvider,
} from '../core/provider-registry.js';

// Extracted from transcribe.html inline script.
// Owns note usage normalization, pricing estimation, and cost display wiring.

(function initNoteUsageCostFeature() {
  let lastPrimaryNoteUsageCost = null;

  function getApp() {
    return (window.__app = window.__app || {});
  }

  function readSession(key, fallback = "") {
    try {
      const value = sessionStorage.getItem(key);
      return value == null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function getControllerNoteSnapshot() {
    try {
      const app = getApp();
      if (typeof app.getNoteProviderSnapshot === "function") {
        return app.getNoteProviderSnapshot() || {};
      }
    } catch (_) {}
    return {};
  }

  function getSelectedBedrockModelKey() {
    const app = getApp();
    if (typeof app.getSelectedBedrockModel === "function") {
      const value = app.getSelectedBedrockModel();
      return value ? String(value).trim() : null;
    }

    const sel = document.getElementById("bedrockModel");
    const value = (sel && sel.value) || readSession("bedrock_model", "") || "";
    return value ? String(value).trim() : null;
  }

  function getEffectiveProviderKey() {
    const snapshot = getControllerNoteSnapshot();
    if (snapshot.noteProviderEffective) {
      return normalizeNoteEffectiveProvider(snapshot.noteProviderEffective);
    }
    return normalizeNoteEffectiveProvider(readSession("note_provider", "") || DEFAULTS.noteProvider);
  }

  function resolveUsageProviderKey(providerKey, modelId = null) {
    const rawProvider = String(providerKey || "").trim().toLowerCase();
    if (!rawProvider) {
      return getEffectiveProviderKey();
    }

    // Direct OpenAI reports the UI provider plus the actual API model.
    // Resolve that pair to the registry's effective provider key.
    if (rawProvider === "openai") {
      const rawModel = String(modelId || "").trim().toLowerCase();
      const snapshot = getControllerNoteSnapshot();
      const openAiModel = normalizeOpenAiModel(
        rawModel || snapshot.openaiModel ||
        readSession("openai_model", "") || DEFAULTS.openaiModel
      );
      return resolveEffectiveNoteProvider({
        provider: "openai",
        openaiModel: openAiModel,
      });
    }

    // The Requesty note module reports the UI provider ("requesty");
    // resolve it to the effective provider key using the model id so it
    // does not fall back to DEFAULTS.noteProvider.
    if (rawProvider === "requesty") {
      const rawModel = String(modelId || "").trim().toLowerCase();
      // Prefer the model id reported in the usage payload; fall back to the
      // live snapshot / session value. resolveRequestyEffectiveProvider maps
      // the model to its effective provider (requesty-claude / requesty-sonnet
      // / requesty-gpt55) directly from the registry, so new models resolve
      // without touching this branch.
      const snapshot = getControllerNoteSnapshot();
      const requestyModel =
        rawModel ||
        String(
          snapshot.requestyModel || readSession("requesty_model", "") || DEFAULTS.requestyModel
        ).trim().toLowerCase();
      return resolveRequestyEffectiveProvider(requestyModel);
    }

    return normalizeNoteEffectiveProvider(rawProvider);
  }

  function getDefaultModelIdForProvider(providerKey) {
    const snapshot = getControllerNoteSnapshot();
    return getDefaultModelIdForEffectiveNoteProvider({
      effectiveProvider: providerKey,
      openaiModel: snapshot.openaiModel || readSession("openai_model", "") || DEFAULTS.openaiModel,
      bedrockModel:
        snapshot.bedrockModel ||
        getSelectedBedrockModelKey() ||
        DEFAULTS.bedrockModel,
    });
  }

  function getDebugNoteCostEnabled() {
    return readSession("debug_note_cost", "") === "1";
  }

  const costEl = () => document.getElementById("noteUsageCost");
  const nfInt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

  // Prices are USD per 1M tokens (Standard pricing).
  // GPT-6 uses OpenAI's higher long-context rate when input exceeds 272K tokens.
  const OPENAI_USD_PER_MTOK = {
    "gpt-6.1-sol": {
      short: { input: 2.0, output: 10.0 },
      long: { input: 4.0, output: 15.0 },
      longContextThreshold: 272_000,
    },
    "gpt-6-luna": {
      short: { input: 0.1, output: 0.5 },
      long: { input: 0.2, output: 0.75 },
      longContextThreshold: 272_000,
    },
    "gpt-5.6-sol": { input: 4.0, output: 20.0 },
    "gpt-5.6-terra": { input: 2.0, output: 12.0 },
    "gpt-5.6-luna": { input: 0.2, output: 1.2 },
    "gpt-5-nano": { input: 0.05, output: 0.4 },
  };

  // AWS Bedrock (Claude) — USD per 1M tokens
  // NOTE: 4.6 rates are set equal to 4.5 here for now; update if/when AWS pricing differs.
  const BEDROCK_CLAUDE_USD_PER_MTOK = {
    "haiku-4-5": { input: 1.0, output: 5.0 },
    "sonnet-4-5": { input: 3.0, output: 15.0 },
    "sonnet-4-6": { input: 3.0, output: 15.0 },
    "opus-4-5": { input: 5.0, output: 25.0 },
    "opus-4-6": { input: 5.0, output: 25.0 },
    "opus-4-7": { input: 5.0, output: 25.0 },
  };

  // Mistral API (USD per 1M tokens)
  const MISTRAL_USD_PER_MTOK = {
    "mistral-large-latest": { input: 0.5, output: 1.5 },
  };

  // Requesty (EU router) — published endpoint rates, USD per 1M tokens.
  // claude-opus-5-5: bedrock/claude-opus-5-5@eu-north-1 rates
  // claude-sonnet-5-6: vertex/claude-sonnet-5-6@eu rates (EU regional pricing)
  // claude-haiku-5-5: bedrock/claude-haiku-5-5@eu-north-1 rates
  // gpt-6-luna / gpt-6.1-terra / gpt-6.2-sol: Azure Sweden Central rates from Requesty's model cards
  // gpt-5.5:         azure/gpt-5.5@swedencentral rates
  // gpt-5-nano:      azure/gpt-5-nano@swedencentral rates
  // gpt-5.6-*:       Azure Sweden Central rates from Requesty's model cards
  // gemini-4-argon / gemini-4-carbon / gemini-3.8-flash: discounted Vertex EU endpoint rates
  // gemini-4-hydrogen / gemini-4-neon: Requesty's Vertex EU endpoint rates
  // deepseek-v4-pro-0813: tensorx/deepseek-v4-pro-0813 rates
  // deepseek-v4.1-flash: sference/deepseek-v4.1-flash rates
  // glm-5.3-flash: melious/glm-5.3-flash rates
  // deepseek-v4.1-flash-1214: melious/deepseek-v4.1-flash-1214 rates
  // mistral-large-4:  mistral/mistral-large-4 discounted EU endpoint rates
  const REQUESTY_USD_PER_MTOK = {
    "claude-opus-5-5": { input: 4.4, output: 22.0 },
    "claude-sonnet-5-5": { input: 2.2, output: 11.0 }, // Historical Requesty usage only.
    "claude-sonnet-5-6": { input: 2.2, output: 11.0, cachedInput: 0.11, cacheWrite: 2.75, cacheWrite1h: 4.40 },
    "claude-haiku-5-5": { input: 0.11, output: 0.55 },
    "gpt-6.1-sol": { input: 2.4, output: 12.0 }, // Historical Requesty usage only.
    "gpt-6.2-sol": { input: 2.4, output: 12.0 },
    "gpt-6.1-terra": { input: 1.2, output: 6.0 },
    "gpt-6-luna": { input: 0.12, output: 0.6 },
    "gpt-5.5": { input: 5.5, output: 33.0 },
    "gpt-5-nano": { input: 0.055, output: 0.44 },
    "gpt-5.6-luna": { input: 0.22, output: 1.32 },
    "gpt-5.6-terra": { input: 2.2, output: 13.2 },
    "gpt-5.6-sol": { input: 4.4, output: 22.0 },
    "gemini-4-neon": { input: 3.3, output: 16.5 },
    "gemini-4-argon": { input: 2.2, output: 11.0 },
    "gemini-4-carbon": { input: 2.2, output: 11.0 },
    "gemini-4-hydrogen": { input: 1.65, output: 8.25 },
    "gemini-3.8-flash": { input: 0.825, output: 4.125 },
    "deepseek-v4-pro-0813": { input: 1.75, output: 3.5 },
    "deepseek-v4.1-flash": { input: 0.5, output: 1.5 },
    "glm-5.3-flash": { input: 0.12, output: 0.46 },
    "deepseek-v4.1-flash-1214": { input: 0.23, output: 1.14, cachedInput: 0.02 },
    "mistral-large-4": { input: 0.68, output: 2.09 },
  };

  // Static labels show Requesty's published provider/endpoint rates. Requesty
  // currently adds 5% for pay-as-you-go accounts, while BYOK has no markup.
  // Completed Requesty calls prefer usage.cost, so the displayed final cost
  // reflects the actual charge, caching, and any current account markup.

  function getModelPricing({
    provider,
    openaiModel,
    bedrockModel,
    requestyModel,
  } = {}) {
    const providerKey = String(provider || "").trim().toLowerCase();

    if (providerKey === "openai") {
      const modelId = normalizeOpenAiModel(openaiModel);
      const pricing = OPENAI_USD_PER_MTOK[modelId];
      if (!pricing) return null;
      return pricing.short && pricing.long ? pricing : { rates: pricing };
    }

    if (providerKey === "mistral") {
      return { rates: MISTRAL_USD_PER_MTOK["mistral-large-latest"] };
    }

    if (providerKey === "aws-bedrock") {
      const modelId = String(bedrockModel || DEFAULTS.bedrockModel).trim().toLowerCase();
      const rates = BEDROCK_CLAUDE_USD_PER_MTOK[modelId];
      return rates ? { rates } : null;
    }

    if (providerKey === "requesty") {
      const modelId = String(requestyModel || DEFAULTS.requestyModel).trim().toLowerCase();
      const pricing = REQUESTY_USD_PER_MTOK[modelId];
      if (!pricing) return null;
      return pricing.short && pricing.long ? pricing : { rates: pricing };
    }

    return null;
  }

  function fmtRate(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    // Preserve third-decimal endpoint rates such as Gemini 3.8 Flash's
    // $0.825/$4.125 instead of rounding them before the user sees them.
    const roundedToCents = Math.round(amount * 100) / 100;
    return `$${amount.toFixed(Math.abs(amount - roundedToCents) > 1e-9 ? 3 : 2)}`;
  }

  function fmtRateRange(first, second) {
    const firstAmount = Number(first);
    const secondAmount = Number(second);
    if (!Number.isFinite(firstAmount) || !Number.isFinite(secondAmount)) return "—";
    if (firstAmount === secondAmount) return fmtRate(firstAmount);
    return `${fmtRate(firstAmount)}–${fmtRate(secondAmount)}`;
  }

  function formatModelPricing(pricing) {
    if (!pricing || typeof pricing !== "object") return "";

    if (pricing.rates) {
      const cached = pricing.rates.cachedInput == null ? "" : ` · Cached input: ${fmtRate(pricing.rates.cachedInput)}/1M`;
      return `Input: ${fmtRate(pricing.rates.input)}/1M · Output: ${fmtRate(pricing.rates.output)}/1M${cached}`;
    }

    if (pricing.short && pricing.long) {
      return (
        `Input: ${fmtRateRange(pricing.short.input, pricing.long.input)}/1M · ` +
        `Output: ${fmtRateRange(pricing.short.output, pricing.long.output)}/1M`
      );
    }

    return "";
  }

  function readSelectValue(id, fallback = "") {
    const value = document.getElementById(id)?.value;
    return String(value || fallback || "").trim();
  }

  function setModelPriceLabel(id, text, { hidden = false } = {}) {
    const label = document.getElementById(id);
    if (!label) return;
    label.textContent = String(text || "");
    label.hidden = hidden || !text;
  }

  function renderNoteModelPrices() {
    const mainProvider = readSelectValue(
      "noteProvider",
      readSession("note_provider", DEFAULTS.noteProvider)
    ).toLowerCase();
    const mainSelections = {
      openaiModel: readSelectValue("openaiModel", DEFAULTS.openaiModel),
      bedrockModel: readSelectValue("bedrockModel", DEFAULTS.bedrockModel),
      requestyModel: readSelectValue("requestyModel", DEFAULTS.requestyModel),
    };

    setModelPriceLabel(
      "openaiModelPrice",
      formatModelPricing(getModelPricing({ provider: "openai", ...mainSelections }))
    );
    setModelPriceLabel(
      "bedrockModelPrice",
      formatModelPricing(getModelPricing({ provider: "aws-bedrock", ...mainSelections }))
    );
    setModelPriceLabel(
      "requestyModelPrice",
      formatModelPricing(getModelPricing({ provider: "requesty", ...mainSelections }))
    );

    const mainFixedPrice =
      mainProvider === "mistral"
        ? formatModelPricing(getModelPricing({ provider: mainProvider }))
        : "";
    setModelPriceLabel("fixedNoteModelPrice", mainFixedPrice, {
      hidden: !mainFixedPrice,
    });

    const secondaryProvider = readSelectValue(
      "secondaryProvider",
      readSession("secondary_note_provider", DEFAULTS.noteProvider)
    ).toLowerCase();
    const secondarySelections = {
      openaiModel: readSelectValue("secondaryOpenaiModel", DEFAULTS.openaiModel),
      bedrockModel: readSelectValue("secondaryBedrockModel", DEFAULTS.bedrockModel),
      requestyModel: readSelectValue("secondaryRequestyModel", DEFAULTS.requestyModel),
    };

    setModelPriceLabel(
      "secondaryOpenaiModelPrice",
      formatModelPricing(getModelPricing({ provider: "openai", ...secondarySelections }))
    );
    setModelPriceLabel(
      "secondaryBedrockModelPrice",
      formatModelPricing(getModelPricing({ provider: "aws-bedrock", ...secondarySelections }))
    );
    setModelPriceLabel(
      "secondaryRequestyModelPrice",
      formatModelPricing(getModelPricing({ provider: "requesty", ...secondarySelections }))
    );

    const secondaryFixedPrice =
      secondaryProvider === "mistral"
        ? formatModelPricing(getModelPricing({ provider: secondaryProvider }))
        : "";
    setModelPriceLabel("secondaryFixedModelPrice", secondaryFixedPrice, {
      hidden: !secondaryFixedPrice,
    });
  }

  function estimateUsdFromRates({ rates, inputTokens, outputTokens, cachedInputTokens, cacheWriteTokens, cacheWrite1hTokens }) {
    const inTok = Number(inputTokens);
    const outTok = Number(outputTokens);
    if (!Number.isFinite(inTok) || !Number.isFinite(outTok)) return null;

    const cached = rates.cachedInput == null ? 0 : Math.min(inTok, Math.max(0, cachedInputTokens ?? 0));
    const written = rates.cacheWrite == null ? 0 : Math.min(inTok - cached, Math.max(0, cacheWriteTokens ?? 0));
    const writtenForHour = rates.cacheWrite1h == null ? 0 : Math.min(written, Math.max(0, cacheWrite1hTokens ?? 0));
    const inputUsd = (
      (inTok - cached - written) * rates.input + cached * (rates.cachedInput ?? 0) +
      (written - writtenForHour) * (rates.cacheWrite ?? 0) + writtenForHour * (rates.cacheWrite1h ?? 0)
    ) / 1_000_000;
    const outputUsd = (outTok / 1_000_000) * rates.output;
    return inputUsd + outputUsd;
  }

  function resolveTokenRates(pricing, inputTokens) {
    if (!pricing || typeof pricing !== "object") return null;
    if (!pricing.short || !pricing.long) return pricing;

    const inTok = Number(inputTokens);
    const threshold = Number(pricing.longContextThreshold);
    return Number.isFinite(inTok) && Number.isFinite(threshold) && inTok > threshold
      ? pricing.long
      : pricing.short;
  }

  function estimateUsd(payload) {
    if (!payload || typeof payload !== "object") return null;
    const pk = resolveUsageProviderKey(payload.providerKey, payload.modelId);

    // Requesty returns the exact USD charge for each completion. Prefer that
    // value over a local estimate so caching, regional rates, long-context
    // multipliers, and future price changes are reflected automatically.
    if (isRequestyEffectiveNoteProvider(pk)) {
      const rawReportedCost = payload.meta?.requestyReportedCost;
      if (rawReportedCost !== null && rawReportedCost !== undefined && rawReportedCost !== "") {
        const reportedCost = Number(rawReportedCost);
        if (Number.isFinite(reportedCost) && reportedCost >= 0) return reportedCost;
      }
    }

    if (payload.estimatedUsd != null) return payload.estimatedUsd;
    if (payload.inputTokens == null || payload.outputTokens == null) return null;

    if (isOpenAiEffectiveNoteProvider(pk)) {
      const modelId = payload.modelId;
      const pricing = modelId ? OPENAI_USD_PER_MTOK[modelId] : null;
      const rates = resolveTokenRates(pricing, payload.inputTokens);
      if (!rates) return null;
      return estimateUsdFromRates({
        rates,
        inputTokens: payload.inputTokens,
        outputTokens: payload.outputTokens,
      });
    }

    if (isRequestyEffectiveNoteProvider(pk)) {
      const modelId = String(payload.modelId || "").trim().toLowerCase();
      const rates = resolveTokenRates(REQUESTY_USD_PER_MTOK[modelId], payload.inputTokens);
      if (!rates) return null;

      const baseUsd = estimateUsdFromRates({
        rates,
        inputTokens: payload.inputTokens,
        outputTokens: payload.outputTokens,
        cachedInputTokens: payload.meta?.cachedInputTokens,
        cacheWriteTokens: payload.meta?.cacheWriteTokens,
        cacheWrite1hTokens: payload.meta?.cacheWrite1hTokens,
      });
      if (baseUsd == null) return null;

      // usage.cost is preferred above whenever Requesty returns it. If it is
      // unavailable, fall back to the published endpoint rate; account-level
      // PAYG markup is intentionally excluded because it does not apply to
      // BYOK accounts.
      return baseUsd;
    }

    if (isMistralEffectiveNoteProvider(pk)) {
      const modelId = String(payload.modelId || "mistral-large-latest").trim();
      const rates =
        MISTRAL_USD_PER_MTOK[modelId] ||
        (modelId.startsWith("mistral-large")
          ? MISTRAL_USD_PER_MTOK["mistral-large-latest"]
          : null);
      if (!rates) return null;
      return estimateUsdFromRates({
        rates,
        inputTokens: payload.inputTokens,
        outputTokens: payload.outputTokens,
      });
    }

    if (isBedrockEffectiveNoteProvider(pk)) {
      const modelKeyRaw = payload.modelId || getSelectedBedrockModelKey();
      const modelKey = modelKeyRaw ? String(modelKeyRaw).trim() : null;
      const rates = modelKey ? BEDROCK_CLAUDE_USD_PER_MTOK[modelKey] : null;
      if (!rates) return null;
      return estimateUsdFromRates({
        rates,
        inputTokens: payload.inputTokens,
        outputTokens: payload.outputTokens,
      });
    }

    return null;
  }

  function toFiniteInt(value) {
    if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return Math.trunc(parsed);
    }
    return null;
  }

  function fmtTokens(value) {
    return typeof value === "number" && Number.isFinite(value) ? nfInt.format(value) : "—";
  }

  function fmtUsd(value) {
    if (!(typeof value === "number" && Number.isFinite(value))) return "—";
    const abs = Math.abs(value);
    const digits = abs > 1 ? 2 : abs > 0.1 ? 3 : 6;
    return `$${value.toFixed(digits)}`;
  }

  function logUnifiedNoteUsageAndCost({
    payload,
    billableInputTokens,
    billableOutputTokens,
    notes = [],
  } = {}) {
    if (!payload || typeof payload !== "object") return;

    const providerKey = resolveUsageProviderKey(payload.providerKey, payload.modelId);
    const modelId = payload.modelId || getDefaultModelIdForProvider(providerKey);
    const billableTotalTokens =
      Number.isFinite(Number(billableInputTokens)) && Number.isFinite(Number(billableOutputTokens))
        ? Number(billableInputTokens) + Number(billableOutputTokens)
        : null;

    const summaryParts = [
      `[note usage/cost] provider=${providerKey || "unknown"}`,
      `model=${modelId || "unknown"}`,
      `input=${fmtTokens(payload.inputTokens)}`,
      `output=${fmtTokens(payload.outputTokens)}`,
      `total=${fmtTokens(payload.totalTokens)}`,
      `billableInput=${fmtTokens(billableInputTokens)}`,
      `billableOutput=${fmtTokens(billableOutputTokens)}`,
      `billableTotal=${fmtTokens(billableTotalTokens)}`,
      `estimated=${payload.estimatedUsd == null ? "—" : fmtUsd(payload.estimatedUsd)}`,
    ];

    if (notes.length) {
      summaryParts.push(`extras=${notes.join(", ")}`);
    }

    console.log(summaryParts.join(" | "));

    if (getDebugNoteCostEnabled()) {
      console.log("[note cost estimate]", {
        providerKey: payload.providerKey,
        modelId: payload.modelId,
        inputTokens: payload.inputTokens,
        outputTokens: payload.outputTokens,
        totalTokens: payload.totalTokens,
        billableInputTokens,
        billableOutputTokens,
        estimatedUsd: payload.estimatedUsd,
        notes,
        meta: payload.meta || null,
      });
    }
  }

  const app = getApp();

  app.formatNoteModelPrice = function formatNoteModelPrice(selection) {
    return formatModelPricing(getModelPricing(selection));
  };

  app.renderNoteModelPrices = renderNoteModelPrices;

  app.normalizeNoteUsage = function normalizeNoteUsage({
    providerKey = null,
    modelId = null,
    usage = null,
    meta = null,
  } = {}) {
    let inputTokens = null;
    let outputTokens = null;
    let totalTokens = null;
    const outMeta = meta && typeof meta === "object" ? { ...meta } : {};

    if (usage && typeof usage === "object") {
      if ("input_tokens" in usage || "output_tokens" in usage) {
        inputTokens = toFiniteInt(usage.input_tokens);
        outputTokens = toFiniteInt(usage.output_tokens);
        totalTokens = toFiniteInt(usage.total_tokens);

        const reasoningTokens = toFiniteInt(
          usage.output_tokens_details && usage.output_tokens_details.reasoning_tokens
        );
        if (reasoningTokens != null) outMeta.reasoningTokens = reasoningTokens;
      }

      if (inputTokens == null && ("prompt_tokens" in usage || "completion_tokens" in usage)) {
        inputTokens = toFiniteInt(usage.prompt_tokens);
        outputTokens = toFiniteInt(usage.completion_tokens);
        totalTokens = toFiniteInt(usage.total_tokens);
      }

      if (inputTokens == null && ("inputTokens" in usage || "outputTokens" in usage)) {
        inputTokens = toFiniteInt(usage.inputTokens);
        outputTokens = toFiniteInt(usage.outputTokens);
      }
    }

    const effectiveProviderKey = providerKey
      ? resolveUsageProviderKey(providerKey, modelId)
      : getEffectiveProviderKey();

    // Requesty includes the exact per-request USD charge in usage.cost. Copy
    // it into normalized metadata here so this works for both the primary and
    // secondary note generators, even when a caller does not pass it itself.
    if (isRequestyEffectiveNoteProvider(effectiveProviderKey)) {
      const cacheRead = toFiniteInt(usage?.cache_read_input_tokens);
      const cacheWrite = toFiniteInt(usage?.cache_creation_input_tokens);
      // Messages reports uncached input separately from cache reads and writes.
      if (inputTokens != null && usage?.input_tokens != null && (cacheRead != null || cacheWrite != null)) {
        inputTokens += (cacheRead ?? 0) + (cacheWrite ?? 0);
      }
      const cached = cacheRead ?? toFiniteInt(usage?.prompt_tokens_details?.cached_tokens);
      if (cached != null) outMeta.cachedInputTokens = cached;
      if (cacheWrite != null) outMeta.cacheWriteTokens = cacheWrite;
      const cacheWrite1h = toFiniteInt(usage?.cache_creation?.ephemeral_1h_input_tokens);
      if (cacheWrite1h != null) outMeta.cacheWrite1hTokens = cacheWrite1h;
      const rawReportedCost = usage?.cost ?? outMeta.requestyReportedCost;
      if (rawReportedCost !== null && rawReportedCost !== undefined && rawReportedCost !== "") {
        const reportedCost = Number(rawReportedCost);
        if (Number.isFinite(reportedCost) && reportedCost >= 0) {
          outMeta.requestyReportedCost = reportedCost;
        }
      }
    }

    if (totalTokens == null && inputTokens != null && outputTokens != null) {
      totalTokens = inputTokens + outputTokens;
    }

    const effectiveModelId = modelId
      ? String(modelId)
      : getDefaultModelIdForProvider(effectiveProviderKey);

    return {
      providerKey: effectiveProviderKey,
      modelId: effectiveModelId,
      inputTokens,
      outputTokens,
      totalTokens,
      estimatedUsd: null,
      meta: outMeta,
    };
  };

  app.clearNoteUsageAndCost = function clearNoteUsageAndCost() {
    lastPrimaryNoteUsageCost = null;
    const el = costEl();
    if (el) el.textContent = "";
  };

  app.getLastNoteUsageCostSnapshot = function getLastNoteUsageCostSnapshot() {
    return lastPrimaryNoteUsageCost ? { ...lastPrimaryNoteUsageCost } : null;
  };

  function prepareUsagePayload(payloadOrArgs) {
    let payload = payloadOrArgs;

    if (payload && typeof payload === "object" && "usage" in payload && !("inputTokens" in payload)) {
      payload = app.normalizeNoteUsage(payload);
    }

    return payload && typeof payload === "object" ? payload : null;
  }

  // Computes the "Billable input … · Billable output … · Est cost …" line for
  // a usage payload WITHOUT touching the primary #noteUsageCost element.
  // Shared by setNoteUsageAndCost (primary generator) and the secondary note
  // generator, so both use identical normalization, pricing, and formatting.
  app.formatNoteUsageAndCost = function formatNoteUsageAndCost(payloadOrArgs) {
    const payload = prepareUsagePayload(payloadOrArgs);
    if (!payload) return "";

    try {
      const usd = estimateUsd(payload);
      if (usd != null) payload.estimatedUsd = usd;
    } catch (_) {}

    let billableInputTokens = payload.inputTokens;
    let billableOutputTokens = payload.outputTokens;
    const notes = [];

    try {
      const pk = resolveUsageProviderKey(payload.providerKey, payload.modelId);

      const reasoningTokens =
        payload.meta && typeof payload.meta.reasoningTokens === "number"
          ? payload.meta.reasoningTokens
          : null;
      if (reasoningTokens && Number.isFinite(reasoningTokens) && reasoningTokens > 0) {
        notes.push(`${fmtTokens(reasoningTokens)} reasoning`);
      }

    } catch (_) {}

    try {
      logUnifiedNoteUsageAndCost({
        payload,
        billableInputTokens,
        billableOutputTokens,
        notes,
      });
    } catch (_) {}

    const noteSuffix = notes.length ? ` (${notes.join(", ")})` : "";
    const parts = [
      `Billable input: ${fmtTokens(billableInputTokens)}`,
      `Billable output: ${fmtTokens(billableOutputTokens)}${noteSuffix}`,
      `Est cost: ${payload.estimatedUsd == null ? "—" : fmtUsd(payload.estimatedUsd)}`,
    ];
    return parts.join("  ·  ");
  };

  app.setNoteUsageAndCost = function setNoteUsageAndCost(payloadOrArgs) {
    const payload = prepareUsagePayload(payloadOrArgs);
    if (!payload) return;

    const text = app.formatNoteUsageAndCost(payload);
    if (!text) return;

    lastPrimaryNoteUsageCost = {
      providerKey: String(payload.providerKey || ""),
      modelId: String(payload.modelId || ""),
      inputTokens: toFiniteInt(payload.inputTokens),
      outputTokens: toFiniteInt(payload.outputTokens),
      totalTokens: toFiniteInt(payload.totalTokens),
      estimatedUsd:
        (typeof payload.estimatedUsd === "number" || typeof payload.estimatedUsd === "string") &&
        String(payload.estimatedUsd).trim() !== "" &&
        Number.isFinite(Number(payload.estimatedUsd)) && Number(payload.estimatedUsd) >= 0
          ? Number(payload.estimatedUsd)
          : null,
    };
    const el = costEl();
    if (el) el.textContent = text;
  };

  function wireAutoClear() {
    const clear = () => {
      try {
        app.clearNoteUsageAndCost?.();
      } catch (_) {}
    };

    const genBtn = document.getElementById("generateNoteButton");
    if (genBtn) {
      genBtn.addEventListener("pointerdown", clear, true);
      genBtn.addEventListener("click", clear, true);
    }

    [
      "noteProvider",
      "openaiModel",
      "noteProviderMode",
      "bedrockModel",
      "requestyModel",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", clear, true);
    });

    [
      "noteProvider",
      "openaiModel",
      "bedrockModel",
      "requestyModel",
      "secondaryProvider",
      "secondaryOpenaiModel",
      "secondaryBedrockModel",
      "secondaryRequestyModel",
    ].forEach((id) => {
      const select = document.getElementById(id);
      if (select) select.addEventListener("change", renderNoteModelPrices);
    });

    renderNoteModelPrices();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireAutoClear, { once: true });
  } else {
    wireAutoClear();
  }
})();
