// js/core/provider-registry.js
//
// Canonical provider metadata + path resolution for both recording (STT)
// and note-generation providers.
//
// Purpose:
// - keep module-path decisions in one place
// - keep effective-provider <-> UI-provider mapping in one place
// - keep default values together so controller/UI modules stop drifting

export const DEFAULTS = {
  transcribeProvider: 'soniox',
  sonioxRegion: 'eu',
  sonioxSpeakerLabels: 'off',
  noteProvider: 'aws-bedrock',
  openaiModel: 'gpt-5.6-sol',
  openaiEffectiveProvider: 'openai-gpt56-sol',
  openaiReasoning: 'medium',
  noteMode: 'streaming',
  bedrockModel: 'opus-4-5',
  requestyModel: 'claude-opus-5-5',
  requestyNanoReasoning: 'medium',
};

const TRANSCRIBE_PROVIDER_REGISTRY = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    modulePath: './recording.js',
    activeApiKeyStorageKey: 'openai_api_key',
  },
  soniox: {
    id: 'soniox',
    label: 'Soniox',
    shortLabel: 'Soniox',
    // Both async-plain and async-diarized live in the merged module; it
    // detects the speaker-labels setting at initRecording() time.
    modulePath: './soniox.js',
    activeApiKeyStorageKey: 'soniox_api_key',
  },
  soniox_rt: {
    id: 'soniox_rt',
    // Tagline displayed in dropdowns. The "(real-time)" suffix is intentional:
    // it's how the user can distinguish this entry from the plain "Soniox"
    // (async/batch) entry — same family, different transport.
    label: 'Soniox (real-time)',
    shortLabel: 'Soniox RT',
    // Same merged module — the realtime branch is selected when the
    // transcribe_provider session key is 'soniox_rt'.
    modulePath: './soniox.js',
    // Reuse the same API key as plain Soniox so the user only enters it once.
    activeApiKeyStorageKey: 'soniox_api_key',
  },
  voxtral: {
    id: 'voxtral',
    label: 'Mistral (Voxtral Mini Transcribe)',
    shortLabel: 'Mistral',
    modulePath: './VoxtralminiSTT.js',
    activeApiKeyStorageKey: 'mistral_api_key',
  },
};

const NOTE_PROVIDER_REGISTRY = {
  'openai-gpt61-sol': {
    id: 'openai-gpt61-sol',
    label: 'GPT-6.1 Sol',
    uiProvider: 'openai',
    openaiModel: 'gpt-6.1-sol',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  'openai-gpt6-luna': {
    id: 'openai-gpt6-luna',
    label: 'GPT-6 Luna',
    uiProvider: 'openai',
    openaiModel: 'gpt-6-luna',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  'openai-gpt56-sol': {
    id: 'openai-gpt56-sol',
    label: 'GPT-5.6 Sol',
    uiProvider: 'openai',
    openaiModel: 'gpt-5.6-sol',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  'openai-gpt56-terra': {
    id: 'openai-gpt56-terra',
    label: 'GPT-5.6 Terra',
    uiProvider: 'openai',
    openaiModel: 'gpt-5.6-terra',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  'openai-gpt56-luna': {
    id: 'openai-gpt56-luna',
    label: 'GPT-5.6 Luna',
    uiProvider: 'openai',
    openaiModel: 'gpt-5.6-luna',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  'openai-gpt5-nano': {
    id: 'openai-gpt5-nano',
    label: 'GPT-5 Nano',
    uiProvider: 'openai',
    openaiModel: 'gpt-5-nano',
    mode: DEFAULTS.noteMode,
    modulePath: './noteGeneration_openai.js',
    initExportName: 'initOpenAiNoteGeneration',
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral',
    uiProvider: 'mistral',
    modulePath: './MistralTXT.js',
  },
  'aws-bedrock': {
    id: 'aws-bedrock',
    label: 'AWS Bedrock',
    uiProvider: 'aws-bedrock',
    modulePath: './AWSBedrock.js',
  },
  // Requesty (GDPR-compliant router; EU endpoint + EU-region models).
  // Requesty variants are mode-driven: the module reads
  // #noteProviderMode at run time, so one effective provider per model.
  'requesty-claude': {
    id: 'requesty-claude',
    label: 'Requesty Claude Opus 5.5',
    uiProvider: 'requesty',
    requestyModel: 'claude-opus-5-5',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyClaudeOpus55',
  },
  'requesty-sonnet': {
    id: 'requesty-sonnet',
    label: 'Requesty Claude Sonnet 5.5',
    uiProvider: 'requesty',
    requestyModel: 'claude-sonnet-5-5',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyClaudeSonnet55',
  },
  'requesty-haiku': {
    id: 'requesty-haiku',
    label: 'Requesty Claude Haiku 5.5',
    uiProvider: 'requesty',
    requestyModel: 'claude-haiku-5-5',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyClaudeHaiku55',
  },
  'requesty-gpt6-luna': {
    id: 'requesty-gpt6-luna',
    label: 'Requesty GPT-6 Luna',
    uiProvider: 'requesty',
    requestyModel: 'gpt-6-luna',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt6Luna',
  },
  'requesty-gpt62-sol': {
    id: 'requesty-gpt62-sol',
    label: 'Requesty GPT-6.2 Sol',
    uiProvider: 'requesty',
    requestyModel: 'gpt-6.2-sol',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt62Sol',
  },
  'requesty-gpt61-terra': {
    id: 'requesty-gpt61-terra',
    label: 'Requesty GPT-6.1 Terra',
    uiProvider: 'requesty',
    requestyModel: 'gpt-6.1-terra',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt61Terra',
  },
  'requesty-gpt55': {
    id: 'requesty-gpt55',
    label: 'Requesty GPT-5.5',
    uiProvider: 'requesty',
    requestyModel: 'gpt-5.5',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt55',
  },
  'requesty-nano': {
    id: 'requesty-nano',
    label: 'Requesty GPT-5 Nano',
    uiProvider: 'requesty',
    requestyModel: 'gpt-5-nano',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt5Nano',
  },
  'requesty-gemini4-neon': {
    id: 'requesty-gemini4-neon',
    label: 'Requesty Gemini 4 Neon',
    uiProvider: 'requesty',
    requestyModel: 'gemini-4-neon',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGemini4Neon',
  },
  'requesty-gemini4-argon': {
    id: 'requesty-gemini4-argon',
    label: 'Requesty Gemini 4 Argon',
    uiProvider: 'requesty',
    requestyModel: 'gemini-4-argon',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGemini4Argon',
  },
  'requesty-gemini4-carbon': {
    id: 'requesty-gemini4-carbon',
    label: 'Requesty Gemini 4 Carbon (EU)',
    uiProvider: 'requesty',
    requestyModel: 'gemini-4-carbon',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGemini4Carbon',
  },
  'requesty-gemini-helium': {
    id: 'requesty-gemini-helium',
    label: 'Requesty Gemini Helium (EU)',
    uiProvider: 'requesty',
    requestyModel: 'gemini-helium',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGeminiHelium',
  },
  'requesty-gpt56-luna': {
    id: 'requesty-gpt56-luna',
    label: 'Requesty GPT-5.6 Luna',
    uiProvider: 'requesty',
    requestyModel: 'gpt-5.6-luna',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt56Luna',
  },
  'requesty-gpt56-terra': {
    id: 'requesty-gpt56-terra',
    label: 'Requesty GPT-5.6 Terra',
    uiProvider: 'requesty',
    requestyModel: 'gpt-5.6-terra',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt56Terra',
  },
  'requesty-gpt56-sol': {
    id: 'requesty-gpt56-sol',
    label: 'Requesty GPT-5.6 Sol',
    uiProvider: 'requesty',
    requestyModel: 'gpt-5.6-sol',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGpt56Sol',
  },
  'requesty-gemini38-flash': {
    id: 'requesty-gemini38-flash',
    label: 'Requesty Gemini 3.8 Flash',
    uiProvider: 'requesty',
    requestyModel: 'gemini-3.8-flash',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGemini38Flash',
  },
  'requesty-deepseek-v4-pro': {
    id: 'requesty-deepseek-v4-pro',
    label: 'Requesty DeepSeek V4 Pro',
    uiProvider: 'requesty',
    requestyModel: 'deepseek-v4-pro-0813',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyDeepSeekV4Pro',
  },
  'requesty-deepseek-v41-flash': {
    id: 'requesty-deepseek-v41-flash',
    label: 'Requesty DeepSeek V4.1 Flash',
    uiProvider: 'requesty',
    requestyModel: 'deepseek-v4.1-flash',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyDeepSeekV41Flash',
  },
  'requesty-glm-5-3-flash': {
    id: 'requesty-glm-5-3-flash',
    label: 'Requesty GLM-5.3 Flash',
    uiProvider: 'requesty',
    requestyModel: 'glm-5.3-flash',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyGlm53Flash',
  },
  'requesty-deepseek-v4-1-flash-1214': {
    id: 'requesty-deepseek-v4-1-flash-1214',
    label: 'Requesty DeepSeek V4.1 Flash 1214',
    uiProvider: 'requesty',
    requestyModel: 'deepseek-v4.1-flash-1214',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyDeepSeekV41Flash1214',
  },
  'requesty-mistral-large-4': {
    id: 'requesty-mistral-large-4',
    label: 'Requesty Mistral Large 4',
    uiProvider: 'requesty',
    requestyModel: 'mistral-large-4',
    mode: DEFAULTS.noteMode,
    modulePath: './requesty.js',
    initExportName: 'initRequestyMistralLarge4',
  },
};

const NOTE_UI_PROVIDER_OPTIONS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'mistral', label: 'Mistral' },
  { value: 'aws-bedrock', label: 'AWS Bedrock' },
  { value: 'requesty', label: 'Requesty' },
];

// Exact Requesty model IDs shared by both generators, model info and Prices.
export const REQUESTY_ROUTE_IDS = Object.freeze({
  'claude-opus-5-5': 'bedrock/claude-opus-5-5@eu-north-1',
  'claude-sonnet-5-5': 'vertex/claude-sonnet-5-5@eu',
  'claude-haiku-5-5': 'bedrock/claude-haiku-5-5@eu-north-1',
  'gpt-6-luna': 'azure/gpt-6-luna@swedencentral',
  'gpt-6.2-sol': 'azure/gpt-6.2-sol@swedencentral',
  'gpt-6.1-terra': 'azure/gpt-6.1-terra@swedencentral',
  'gpt-5.5': 'azure/gpt-5.5@swedencentral',
  'gpt-5-nano': 'azure/gpt-5-nano@swedencentral',
  'gpt-5.6-luna': 'azure/gpt-5.6-luna@swedencentral',
  'gpt-5.6-terra': 'azure/gpt-5.6-terra@swedencentral',
  'gpt-5.6-sol': 'azure/gpt-5.6-sol@swedencentral',
  'gemini-4-neon': 'vertex/gemini-4-neon@eu',
  'gemini-4-argon': 'vertex/gemini-4-argon@eu',
  'gemini-4-carbon': 'vertex/gemini-4-carbon@eu',
  'gemini-helium': 'vertex/gemini-helium@eu',
  'gemini-3.8-flash': 'vertex/gemini-3.8-flash@eu',
  'deepseek-v4-pro-0813': 'tensorx/deepseek-v4-pro-0813',
  'deepseek-v4.1-flash': 'sference/deepseek-v4.1-flash',
  'glm-5.3-flash': 'melious/glm-5.3-flash',
  'deepseek-v4.1-flash-1214': 'melious/deepseek-v4.1-flash-1214',
  'mistral-large-4': 'mistral/mistral-large-4',
});

const REQUESTY_MODEL_OPTIONS = [
  { value: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
  { value: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  { value: 'gpt-6.1-terra', label: 'GPT-6.1 Terra' },
  { value: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { value: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
  { value: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
  { value: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
  { value: 'gpt-5.5', label: 'GPT-5.5' },
  { value: 'gpt-5-nano', label: 'GPT-5 Nano' },
  { value: 'gemini-4-neon', label: 'Gemini 4 Neon' },
  { value: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
  { value: 'gemini-4-argon', label: 'Gemini 4 Argon' },
  { value: 'gemini-helium', label: 'Gemini Helium (EU)' },
  { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { value: 'deepseek-v4-pro-0813', label: 'DeepSeek V4 Pro' },
  { value: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash' },
  { value: 'glm-5.3-flash', label: 'GLM-5.3 Flash' },
  { value: 'deepseek-v4.1-flash-1214', label: 'DeepSeek V4.1 Flash 1214' },
  { value: 'mistral-large-4', label: 'Mistral Large 4' },
];

// Models with model-specific Requesty reasoning controls use the existing
// dedicated selector. GPT-5 Nano accepts minimal | low | medium | high.
// Requesty's Chat Completions gateway preserves four distinct GPT-5.6 effort
// levels: low | medium | high | xhigh. Requesty currently normalizes `none`
// to `low` and `max` to `high`, so those aliases are intentionally omitted.
// Mistral Large 4 uses its own none | high option set below.
const REQUESTY_NANO_REASONING_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

// Claude Opus 5.5 always uses adaptive reasoning. The upstream model
// supports additional effort levels, but the app intentionally exposes only
// low | medium | high and defaults to low.
const REQUESTY_OPUS55_REASONING_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

// Haiku uses Requesty's native Claude Messages endpoint. Off explicitly
// disables thinking; the remaining choices use adaptive thinking + effort.
const REQUESTY_HAIKU55_REASONING_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

// The app exposes none | low | medium | high for GPT-6 Luna and GPT-6.1
// Terra. GPT-6.2 Sol requires reasoning, so only low | medium | high apply.
const REQUESTY_GPT6_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const REQUESTY_GPT56_REASONING_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'X-high' },
];

const REQUESTY_GEMINI_MODELS = new Set(['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-argon', 'gemini-helium', 'gemini-3.8-flash']);

// The app exposes low | medium | high for these Gemini models, defaulting to low.
const REQUESTY_GEMINI_REASONING_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

// Melious lists all three effort values on its Requesty endpoint.
const REQUESTY_DEEPSEEK_1214_REASONING_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

// Mistral Large 4 exposes reasoning disabled or at high effort on the
// configured Requesty route. Keep reasoning disabled unless the user opts in.
const REQUESTY_MISTRAL_LARGE4_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'high', label: 'High' },
];

// DeepSeek V4 Pro and V4.1 Flash support thinking off plus three distinct
// effort levels. DeepSeek maps medium/xhigh to high, so those aliases are not
// shown. DeepSeek defaults to high upstream, but the app intentionally uses
// low to reduce latency and reasoning-token cost for routine note generation.
const REQUESTY_DEEPSEEK_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
  { value: 'max', label: 'Max' },
];

const REQUESTY_DEEPSEEK_MODELS = new Set([
  'deepseek-v4-pro-0813',
  'deepseek-v4.1-flash',
  'deepseek-v4.1-flash-1214',
]);

const REQUESTY_GPT6_MODELS = new Set([
  'gpt-6-luna',
  'gpt-6.2-sol',
  'gpt-6.1-terra',
]);

const REQUESTY_GPT56_MODELS = new Set([
  'gpt-5.6-luna',
  'gpt-5.6-terra',
  'gpt-5.6-sol',
]);

const OPENAI_NOTE_MODEL_OPTIONS = [
  { value: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
  { value: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { value: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
  { value: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
  { value: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
  { value: 'gpt-5-nano', label: 'GPT-5 Nano' },
];

const NOTE_MODE_OPTIONS = [
  { value: 'streaming', label: 'streaming' },
  { value: 'non-streaming', label: 'non-streaming' },
];

const OPENAI_GPT6_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const OPENAI_GPT56_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'X-high' },
  { value: 'max', label: 'Max' },
];

const OPENAI_GPT5_NANO_REASONING_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const SHARED_REQUESTY_REASONING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const OPENAI_GPT6_MODELS = new Set([
  'gpt-6.1-sol',
  'gpt-6-luna',
]);

const OPENAI_GPT56_MODELS = new Set([
  'gpt-5.6-sol',
  'gpt-5.6-terra',
  'gpt-5.6-luna',
]);

const BEDROCK_MODEL_OPTIONS = [
  { value: 'haiku-4-5', label: 'Claude Haiku 4.5' },
  { value: 'sonnet-4-5', label: 'Claude Sonnet 4.5' },
  { value: 'sonnet-4-6', label: 'Claude Sonnet 4.6' },
  { value: 'opus-4-5', label: 'Claude Opus 4.5' },
  { value: 'opus-4-6', label: 'Claude Opus 4.6' },
  { value: 'opus-4-7', label: 'Claude Opus 4.7' },
];

const SONIOX_REGION_OPTIONS = [
  { value: 'us', label: 'US' },
  { value: 'eu', label: 'EU (GDPR Compliant)' },
];

const SONIOX_SPEAKER_LABEL_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
];

export function listTranscribeProviders() {
  return Object.keys(TRANSCRIBE_PROVIDER_REGISTRY);
}

export function listNoteEffectiveProviders() {
  return Object.keys(NOTE_PROVIDER_REGISTRY);
}

export function listTranscribeProviderOptions() {
  return listTranscribeProviders().map((providerId) => ({
    value: providerId,
    label: getTranscribeProviderLabel(providerId),
  }));
}

export function listNoteUiProviderOptions() {
  return NOTE_UI_PROVIDER_OPTIONS.map((item) => ({ ...item }));
}

export function listOpenAiModelOptions() {
  return OPENAI_NOTE_MODEL_OPTIONS.map((item) => ({ ...item }));
}

export function normalizeOpenAiModel(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === 'gpt-6-sol') return 'gpt-6.1-sol';
  if (OPENAI_NOTE_MODEL_OPTIONS.some((item) => item.value === raw)) return raw;

  // Backward compatibility: retired direct OpenAI selections migrate to Sol.
  if (
    raw === 'gpt4' || raw === 'gpt5' || raw === 'gpt52' ||
    raw === 'gpt54' || raw === 'gpt55' || raw === 'gpt-5.1' ||
    raw === 'gpt-5.2' || raw === 'gpt-5.4' || raw === 'gpt-5.5'
  ) {
    return DEFAULTS.openaiModel;
  }

  return DEFAULTS.openaiModel;
}

export function listNoteModeOptions() {
  return NOTE_MODE_OPTIONS.map((item) => ({ ...item }));
}

export function listOpenAiReasoningOptions(modelId = DEFAULTS.openaiModel) {
  const model = normalizeOpenAiModel(modelId);
  const options = OPENAI_GPT6_MODELS.has(model)
    ? OPENAI_GPT6_REASONING_OPTIONS
    : OPENAI_GPT56_MODELS.has(model)
      ? OPENAI_GPT56_REASONING_OPTIONS
      : OPENAI_GPT5_NANO_REASONING_OPTIONS;
  // GPT-6.1 Sol cannot disable reasoning. Keep the app's three supported
  // effort levels; Luna retains its existing None option.
  return options.filter((item) => model !== 'gpt-6.1-sol' || item.value !== 'none')
    .map((item) => ({ ...item }));
}

export function getDefaultOpenAiReasoning() {
  return DEFAULTS.openaiReasoning;
}

export function listSharedRequestyReasoningOptions() {
  return SHARED_REQUESTY_REASONING_OPTIONS.map((item) => ({ ...item }));
}

export function normalizeSharedRequestyReasoning(value) {
  const raw = String(value || '').trim().toLowerCase();
  return SHARED_REQUESTY_REASONING_OPTIONS.some((item) => item.value === raw)
    ? raw
    : 'low';
}

export function listBedrockModelOptions() {
  return BEDROCK_MODEL_OPTIONS.map((item) => ({ ...item }));
}

export function listRequestyModelOptions() {
  return REQUESTY_MODEL_OPTIONS.map((item) => ({ ...item }));
}

export function normalizeRequestyModel(value) {
  const raw = String(value || '').trim().toLowerCase();
  // Backward compatibility: migrate retired model selections.
  if (raw === 'claude-opus-5') return 'claude-opus-5-5';
  if (raw === 'claude-sonnet-5') return 'claude-sonnet-5-5';
  if (raw === 'gpt-6-sol' || raw === 'gpt-6.1-sol') return 'gpt-6.2-sol';
  if (raw === 'gemini-3.7-flash') return 'gemini-3.8-flash';
  if (raw === 'gemini-4-hydrogen') return 'gemini-helium';
  if (raw === 'kimi-k3') return 'deepseek-v4.1-flash-1214';
  return REQUESTY_MODEL_OPTIONS.some((item) => item.value === raw)
    ? raw
    : DEFAULTS.requestyModel;
}

export function listRequestyNanoReasoningOptions(
  modelId = 'gpt-5-nano'
) {
  const normalizedModel = normalizeRequestyModel(modelId);
  const options =
    normalizedModel === 'claude-opus-5-5'
      ? REQUESTY_OPUS55_REASONING_OPTIONS
      : normalizedModel === 'claude-haiku-5-5'
        ? REQUESTY_HAIKU55_REASONING_OPTIONS
        : normalizedModel === 'mistral-large-4'
          ? REQUESTY_MISTRAL_LARGE4_REASONING_OPTIONS
          : normalizedModel === 'deepseek-v4.1-flash-1214'
            ? REQUESTY_DEEPSEEK_1214_REASONING_OPTIONS
            : REQUESTY_DEEPSEEK_MODELS.has(normalizedModel)
              ? REQUESTY_DEEPSEEK_REASONING_OPTIONS
              : REQUESTY_GEMINI_MODELS.has(normalizedModel)
                ? REQUESTY_GEMINI_REASONING_OPTIONS
                : REQUESTY_GPT6_MODELS.has(normalizedModel)
                  ? REQUESTY_GPT6_REASONING_OPTIONS
                  : REQUESTY_GPT56_MODELS.has(normalizedModel)
                    ? REQUESTY_GPT56_REASONING_OPTIONS
                    : REQUESTY_NANO_REASONING_OPTIONS;
  return options.filter((item) => normalizedModel !== 'gpt-6.2-sol' || item.value !== 'none')
    .map((item) => ({ ...item }));
}

export function getDefaultRequestyReasoning(modelId = 'gpt-5-nano') {
  const normalizedModel = normalizeRequestyModel(modelId);
  if (normalizedModel === 'mistral-large-4') return 'none';
  if (normalizedModel === 'claude-haiku-5-5') return 'medium';
  if (
    normalizedModel === 'claude-opus-5-5' ||
    REQUESTY_DEEPSEEK_MODELS.has(normalizedModel)
  ) return 'low';
  return REQUESTY_GPT6_MODELS.has(normalizedModel) ||
    REQUESTY_GEMINI_MODELS.has(normalizedModel)
    ? 'low'
    : DEFAULTS.requestyNanoReasoning;
}

export function normalizeRequestyNanoReasoning(
  value,
  modelId = 'gpt-5-nano'
) {
  const raw = String(value || '').trim().toLowerCase();
  const normalizedModel = normalizeRequestyModel(modelId);
  const options = listRequestyNanoReasoningOptions(modelId);
  return options.some((item) => item.value === raw)
    ? raw
    : getDefaultRequestyReasoning(normalizedModel);
}

// Maps a Requesty UI model value to its effective note provider by scanning
// the registry (derived, not hard-coded), so adding a new Requesty model only
// requires a registry entry + option — routing follows automatically.
export function resolveRequestyEffectiveProvider(requestyModel) {
  const normalizedModel = normalizeRequestyModel(requestyModel);
  const match = Object.values(NOTE_PROVIDER_REGISTRY).find(
    (config) => config.uiProvider === 'requesty' && config.requestyModel === normalizedModel
  );
  return match ? match.id : 'requesty-claude';
}

export function listSonioxRegionOptions() {
  return SONIOX_REGION_OPTIONS.map((item) => ({ ...item }));
}

export function listSonioxSpeakerLabelOptions() {
  return SONIOX_SPEAKER_LABEL_OPTIONS.map((item) => ({ ...item }));
}

export function normalizeTranscribeProvider(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === 'soniox_dia') return 'soniox';
  return TRANSCRIBE_PROVIDER_REGISTRY[raw] ? raw : DEFAULTS.transcribeProvider;
}

export function getTranscribeProviderConfig(provider, options = {}) {
  const normalized = normalizeTranscribeProvider(provider);
  const config = TRANSCRIBE_PROVIDER_REGISTRY[normalized] || TRANSCRIBE_PROVIDER_REGISTRY[DEFAULTS.transcribeProvider];

  // The plain "soniox" provider serves both the async-plain and
  // async-diarized modes from the same module file. We still surface the
  // resolved speakerLabels in the returned config so callers (e.g. the
  // mini panel label "Soniox" vs "Soniox (dia)") can distinguish them
  // without doing their own session lookup.
  if (normalized === 'soniox') {
    const speakerLabels = String(options.sonioxSpeakerLabels || DEFAULTS.sonioxSpeakerLabels).toLowerCase();
    return {
      ...config,
      sonioxSpeakerLabels: speakerLabels,
    };
  }

  return { ...config };
}

export function resolveTranscribeModulePath(provider, options = {}) {
  return getTranscribeProviderConfig(provider, options).modulePath;
}

export function getTranscribeActiveApiKeyStorageKey(provider) {
  return getTranscribeProviderConfig(provider).activeApiKeyStorageKey;
}

export function getTranscribeProviderLabel(provider) {
  const config = getTranscribeProviderConfig(provider);
  return String(config.label || config.id || '').trim();
}

export function getTranscribeProviderShortLabel(provider) {
  const config = getTranscribeProviderConfig(provider);
  return String(config.shortLabel || config.label || config.id || '').trim();
}

export function normalizeNoteEffectiveProvider(value) {
  const raw = String(value || '').trim().toLowerCase();
  // Preserve direct OpenAI routing for older sessions and Workspace sets.
  if (raw === 'openai-gpt6-sol' || raw === 'gpt-6-sol') return 'openai-gpt61-sol';
  // Migrate effective-provider ids saved before Gemini 3.8 replaced 3.7.
  if (raw === 'requesty-gemini37-flash') return 'requesty-gemini38-flash';
  if (raw === 'requesty-gemini4-hydrogen') return 'requesty-gemini-helium';
  if (raw === 'requesty-kimi-k3') return 'requesty-deepseek-v4-1-flash-1214';
  // Existing workspaces keep Requesty selected when Sol is upgraded.
  if (raw === 'requesty-gpt6-sol' || raw === 'requesty-gpt61-sol') return 'requesty-gpt62-sol';
  // Retired direct OpenAI providers remain OpenAI and migrate to GPT-5.6 Sol.
  if (
    raw === 'openai' || raw === 'gpt4' || raw === 'gpt5' ||
    raw === 'gpt5-ns' || raw === 'gpt52' || raw === 'gpt52-ns' ||
    raw === 'gpt54' || raw === 'gpt55' || raw === 'gpt55-ns'
  ) {
    return DEFAULTS.openaiEffectiveProvider;
  }

  const directModel = OPENAI_NOTE_MODEL_OPTIONS.find((item) => item.value === raw);
  if (directModel) {
    const match = Object.values(NOTE_PROVIDER_REGISTRY).find(
      (config) => config.uiProvider === 'openai' && config.openaiModel === directModel.value
    );
    if (match) return match.id;
  }
  return NOTE_PROVIDER_REGISTRY[raw] ? raw : DEFAULTS.noteProvider;
}

export function normalizeNoteUiProvider(value) {
  const raw = String(value || '').trim().toLowerCase();
  return NOTE_UI_PROVIDER_OPTIONS.some((item) => item.value === raw)
    ? raw
    : inferNoteProviderUi(DEFAULTS.noteProvider);
}

export function resolveEffectiveNoteProvider({ provider, openaiModel, noteMode, requestyModel } = {}) {
  const uiProvider = String(provider || DEFAULTS.noteProvider).trim().toLowerCase();

  if (uiProvider === 'requesty') {
    return resolveRequestyEffectiveProvider(requestyModel);
  }

  if (uiProvider !== 'openai') {
    return normalizeNoteEffectiveProvider(uiProvider);
  }

  const model = normalizeOpenAiModel(openaiModel);
  const match = Object.values(NOTE_PROVIDER_REGISTRY).find(
    (config) => config.uiProvider === 'openai' && config.openaiModel === model
  );
  return match ? match.id : DEFAULTS.openaiEffectiveProvider;
}

export function deriveNoteUiStateFromEffectiveProvider(effectiveProvider, storedMode = DEFAULTS.noteMode) {
  const normalized = normalizeNoteEffectiveProvider(effectiveProvider);
  const config = NOTE_PROVIDER_REGISTRY[normalized] || NOTE_PROVIDER_REGISTRY[DEFAULTS.noteProvider];

  if (config.uiProvider === 'requesty') {
    // Requesty variants are mode-driven: respect the stored
    // note mode instead of forcing the default.
    return {
      provider: 'requesty',
      openaiModel: DEFAULTS.openaiModel,
      requestyModel: config.requestyModel || DEFAULTS.requestyModel,
      mode: normalizeNoteMode(storedMode),
      effectiveProvider: normalized,
    };
  }

  if (config.uiProvider !== 'openai') {
    return {
      provider: config.uiProvider,
      openaiModel: DEFAULTS.openaiModel,
      requestyModel: DEFAULTS.requestyModel,
      mode: DEFAULTS.noteMode,
      effectiveProvider: normalized,
    };
  }

  return {
    provider: 'openai',
    openaiModel: config.openaiModel || DEFAULTS.openaiModel,
    requestyModel: DEFAULTS.requestyModel,
    mode: normalizeNoteMode(storedMode),
    effectiveProvider: normalized,
  };
}

export function inferNoteProviderUi(effectiveProvider) {
  return deriveNoteUiStateFromEffectiveProvider(effectiveProvider).provider;
}

export function normalizeNoteMode(mode) {
  return String(mode || '').trim().toLowerCase() === 'non-streaming'
    ? 'non-streaming'
    : DEFAULTS.noteMode;
}

export function normalizeOpenAiReasoning(value, modelId = DEFAULTS.openaiModel) {
  const raw = String(value || '').trim().toLowerCase();
  return listOpenAiReasoningOptions(modelId).some((item) => item.value === raw)
    ? raw
    : getDefaultOpenAiReasoning();
}

export function getNoteProviderConfig(effectiveProvider) {
  const normalized = normalizeNoteEffectiveProvider(effectiveProvider);
  return {
    ...(NOTE_PROVIDER_REGISTRY[normalized] || NOTE_PROVIDER_REGISTRY[DEFAULTS.noteProvider]),
    id: normalized,
  };
}

export function resolveNoteModulePath(effectiveProvider) {
  return getNoteProviderConfig(effectiveProvider).modulePath;
}

// Returns the name of the named export to call on the loaded module
// (e.g. 'initOpenAiNoteGeneration'). Falls back to 'initNoteGeneration' for
// providers that don't specify an explicit export, so non-OpenAI
// modules (Mistral and AWS Bedrock) keep their existing
// loader behaviour.
export function resolveNoteInitExportName(effectiveProvider) {
  const config = getNoteProviderConfig(effectiveProvider);
  return String(config.initExportName || 'initNoteGeneration');
}

export function getNoteProviderLogLabel({
  effectiveProvider,
  openaiModel,
  bedrockModel,
} = {}) {
  const normalized = normalizeNoteEffectiveProvider(effectiveProvider);
  if (isRequestyEffectiveNoteProvider(normalized)) {
    const config = getNoteProviderConfig(normalized);
    return `requesty:${config.requestyModel || DEFAULTS.requestyModel}`;
  }
  if (normalized === 'aws-bedrock' && bedrockModel) return String(bedrockModel).toLowerCase();
  const config = getNoteProviderConfig(normalized);
  if (config.uiProvider === 'openai') {
    const derived = deriveNoteUiStateFromEffectiveProvider(normalized);
    return String(openaiModel || derived.openaiModel || DEFAULTS.openaiModel).toLowerCase();
  }

  return normalized;
}

export function isOpenAiEffectiveNoteProvider(effectiveProvider) {
  return getNoteProviderConfig(effectiveProvider).uiProvider === 'openai';
}

export function isMistralEffectiveNoteProvider(effectiveProvider) {
  return normalizeNoteEffectiveProvider(effectiveProvider) === 'mistral';
}

export function isBedrockEffectiveNoteProvider(effectiveProvider) {
  return normalizeNoteEffectiveProvider(effectiveProvider) === 'aws-bedrock';
}

export function isRequestyEffectiveNoteProvider(effectiveProvider) {
  return getNoteProviderConfig(effectiveProvider).uiProvider === 'requesty';
}

export function getDefaultModelIdForEffectiveNoteProvider({
  effectiveProvider,
  openaiModel,
  bedrockModel,
} = {}) {
  const normalized = normalizeNoteEffectiveProvider(effectiveProvider);

  if (isRequestyEffectiveNoteProvider(normalized)) {
    const config = getNoteProviderConfig(normalized);
    return String(config.requestyModel || DEFAULTS.requestyModel || '').trim() || null;
  }

  if (isBedrockEffectiveNoteProvider(normalized)) {
    return String(bedrockModel || DEFAULTS.bedrockModel || '').trim() || null;
  }

  if (isMistralEffectiveNoteProvider(normalized)) {
    return 'mistral-large-latest';
  }

  if (isOpenAiEffectiveNoteProvider(normalized)) {
    const config = getNoteProviderConfig(normalized);
    return String(config.openaiModel || normalizeOpenAiModel(openaiModel)).trim() || null;
  }

  return String(openaiModel || '').trim() || null;
}

export function getNoteUiVisibility({ provider, openaiModel, requestyModel } = {}) {
  const uiProvider = String(provider || DEFAULTS.noteProvider).trim().toLowerCase();
  const reqModel = normalizeRequestyModel(requestyModel);

  const isOpenAi = uiProvider === 'openai';
  const isRequesty = uiProvider === 'requesty';
  const usesDedicatedRequestyReasoning =
    isRequesty &&
    (reqModel === 'claude-opus-5-5' ||
      reqModel === 'claude-haiku-5-5' ||
      reqModel === 'gpt-5-nano' ||
      REQUESTY_GEMINI_MODELS.has(reqModel) ||
      REQUESTY_DEEPSEEK_MODELS.has(reqModel) ||
      reqModel === 'mistral-large-4' ||
      REQUESTY_GPT6_MODELS.has(reqModel) ||
      REQUESTY_GPT56_MODELS.has(reqModel));

  // Streaming/non-streaming (#noteProviderMode) is available for all Requesty
  // models. For reasoning, most Requesty models share the OpenAI selector
  // (#gpt5Reasoning, None/Low/Medium/High). Claude Sonnet 5.5 maps
  // reasoning_effort to a thinking budget ("None" omits it), while GPT-5.5
  // uses the native OpenAI effort string. Claude Opus / Haiku 5.5, GPT-5 Nano,
  // GPT-5.6, GPT-6 Luna / GPT-6.1 Terra / GPT-6.2 Sol, Gemini 4 Carbon / Neon / Argon, Gemini Helium and Gemini 3.8 Flash,
  // DeepSeek V4 Pro/V4.1 Flash and Mistral Large 4 use the dedicated
  // Requesty selector because their valid
  // option sets differ from the shared selector.

  return {
    showOpenAi: isOpenAi,
    showOpenAiMode: isOpenAi || isRequesty,
    // GLM-5.3 Flash uses the pinned provider's default reasoning behavior.
    showOpenAiReasoning: isOpenAi || (isRequesty && !usesDedicatedRequestyReasoning && reqModel !== 'glm-5.3-flash'),
    showRequestyNanoReasoning: usesDedicatedRequestyReasoning,
    showBedrock: uiProvider === 'aws-bedrock',
    showRequesty: isRequesty,
  };
}
