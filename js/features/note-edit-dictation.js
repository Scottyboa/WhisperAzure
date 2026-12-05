import { getRecordingLifecycle, resetRecordingLifecycle } from '../core/recording-lifecycle.js';
import { initRecordingCost } from '../core/recording-cost.js';
import { resolveTranscribeModulePath } from '../core/provider-registry.js';
import { disposeWorkspaceResources } from '../core/workspace-disposal.js';

const byId = (id) => document.getElementById(id);
const start = byId('startButton');
const pause = byId('pauseResumeButton');
const stop = byId('stopButton');
const abort = byId('abortButton');
const status = byId('statusMessage');
const transcript = byId('transcription');
const nativeGetItem = Storage.prototype.getItem;

let configuration;
let engine;
let disposed = false;
let completed = false;
let lastBusy = false;
let enabledFinishAbort = false;
let actions = new AbortController();

// These reads belong to the dictation document. Provider modules can use the
// usual keys without writing credentials or overriding the parent selection.
Storage.prototype.getItem = function getDictationSetting(key) {
  if (this === sessionStorage && configuration) {
    if (key === 'user_api_key') return configuration.apiKey || null;
    if (key === 'transcribe_provider') return configuration.provider;
    if (key === 'soniox_region') return configuration.region;
    if (key === 'soniox_speaker_labels') return 'off';
  }
  return nativeGetItem.call(this, key);
};

function syncControls() {
  if (disposed || !configuration) return;
  const { phase, pending } = getRecordingLifecycle();
  const finishing = phase === 'stopped' && !completed &&
    (start.disabled || /finishing|transcribing|retrying|processing|uploading/i.test(status.textContent));
  if (finishing && abort.disabled) {
    abort.disabled = false;
    enabledFinishAbort = true;
  } else if (!finishing && enabledFinishAbort) {
    enabledFinishAbort = false;
    if (phase === 'stopped') abort.disabled = true;
  }
  const busy = pending || !stop.disabled || !abort.disabled || finishing;
  start.setAttribute('aria-disabled', String(finishing));
  const caption = phase === 'paused' ? (configuration.language === 'no' ? 'Fortsett' : 'Resume') : 'Pause';
  if (pause.textContent !== caption) pause.textContent = caption;
  if (lastBusy !== busy) {
    lastBusy = busy;
    configuration.onBusy(busy);
  }
}

async function releaseEngine() {
  actions.abort();
  actions = new AbortController();
  const previous = engine;
  engine = null;
  resetRecordingLifecycle();
  await previous?.disposeRecording?.({ reason: 'note-edit-dictation' });
  start.disabled = pause.disabled = stop.disabled = abort.disabled = true;
}

window.__configureNoteEditDictation = async (next) => {
  await releaseEngine();
  if (disposed) return;
  configuration = next;
  completed = false;
  lastBusy = false;
  document.documentElement.lang = next.language;
  const norwegian = next.language === 'no';
  start.textContent = 'Start';
  pause.textContent = 'Pause';
  stop.textContent = norwegian ? 'Stopp' : 'Stop';
  abort.textContent = norwegian ? 'Avbryt' : 'Abort';
  status.textContent = '';
  transcript.value = '';
  const path = resolveTranscribeModulePath(next.provider, { sonioxSpeakerLabels: 'off' });
  const module = await import(new URL(path, new URL('../', import.meta.url)));
  if (disposed) return;
  engine = module;

  // Register ahead of the provider so an empty or aborted take cannot be
  // mistaken for a completed take that arrived before its Stop handler returned.
  start.addEventListener('click', (event) => {
    if (start.getAttribute('aria-disabled') === 'true') {
      event.stopImmediatePropagation();
      return;
    }
    completed = false;
  }, { signal: actions.signal });
  // Start must reach the cost listener before the engine reads its session ID.
  initRecordingCost();
  start.disabled = false;
  engine.initRecording();
  syncControls();
};

window.__app = {
  emitTranscriptionFinished(detail = {}) {
    if (disposed || completed) return;
    completed = true;
    const text = detail.aborted ? '' : transcript.value.trim();
    configuration?.onTranscript(text);
    window.dispatchEvent(new CustomEvent('transcription:finished', { detail }));
    syncControls();
  },
};

window.addEventListener('recording:lifecycle', (event) => {
  if (event.detail.phase === 'aborted') completed = true;
  syncControls();
});
const controlsObserver = new MutationObserver(syncControls);
controlsObserver.observe(byId('controls'), { subtree: true, attributes: true, attributeFilter: ['disabled'] });
controlsObserver.observe(status, { childList: true, subtree: true, characterData: true });

new ResizeObserver(() => {
  if (!disposed && window.frameElement) {
    window.frameElement.style.height = `${Math.max(36, document.body.scrollHeight + 3)}px`;
  }
}).observe(document.body);

window.__disposeNoteEditDictation = async () => {
  if (disposed) return;
  disposed = true;
  configuration = undefined;
  controlsObserver.disconnect();
  await releaseEngine();
  await disposeWorkspaceResources({ reason: 'note-edit-close', final: true });
};

window.addEventListener('pagehide', () => { void window.__disposeNoteEditDictation(); });
