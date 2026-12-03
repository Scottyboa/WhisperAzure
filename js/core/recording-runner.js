// js/core/recording-runner.js
// Shared helpers for recording/transcription modules.
// This keeps DOM/control wiring and common VAD flush logic in one place,
// while provider modules keep their transport-specific behavior.

function createRecordingUiBindingScope(globalKey = "__recordingUIAbort_default") {
  try {
    window[globalKey]?.abort?.("re-init");
  } catch (_) {}
  const controller = new AbortController();
  window[globalKey] = controller;
  return controller.signal;
}

function createRecordingUiHelpers({
  logInfo = () => {},
  getMediaStream,
  setMediaStream,
  getAudioReader,
  setAudioReader,
} = {}) {
  function updateStatusMessage(message, color = "#333") {
    const statusElem = document.getElementById("statusMessage");
    if (!statusElem) return;
    statusElem.innerText = message;
    statusElem.style.color = color;
  }

  function setAbortButtonDisabled(disabled) {
    const abortButton = document.getElementById("abortButton");
    if (abortButton) abortButton.disabled = disabled;
  }

  function setStopPauseDisabled(disabled) {
    const stopButton = document.getElementById("stopButton");
    const pauseResumeButton = document.getElementById("pauseResumeButton");
    if (stopButton) stopButton.disabled = disabled;
    if (pauseResumeButton) pauseResumeButton.disabled = disabled;
  }

  function setRecordingControlsIdle() {
    const startButton = document.getElementById("startButton");
    const stopButton = document.getElementById("stopButton");
    const pauseResumeButton = document.getElementById("pauseResumeButton");
    setAbortButtonDisabled(true);
    if (startButton) startButton.disabled = false;
    if (stopButton) stopButton.disabled = true;
    if (pauseResumeButton) pauseResumeButton.disabled = true;
  }

  function stopMicrophone() {
    const mediaStream = typeof getMediaStream === "function" ? getMediaStream() : null;
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      if (typeof setMediaStream === "function") setMediaStream(null);
      logInfo("Microphone stopped.");
    }

    const audioReader = typeof getAudioReader === "function" ? getAudioReader() : null;
    if (audioReader) {
      try {
        audioReader.cancel();
      } catch (_) {}
      if (typeof setAudioReader === "function") setAudioReader(null);
    }
  }

  return {
    updateStatusMessage,
    setAbortButtonDisabled,
    setStopPauseDisabled,
    setRecordingControlsIdle,
    stopMicrophone,
  };
}

const VAD_RATE = 16000;
const WAV_HEADER_BYTES = 44;
const wavDetails = new WeakMap();

function pcm16Wav(parts, sampleRate) {
  const bytes = parts.reduce((sum, part) => sum + part.byteLength, 0);
  if (bytes > 0xffffffff - 36) throw new Error("The recording is too large for a WAV file.");
  const header = new DataView(new ArrayBuffer(WAV_HEADER_BYTES));
  const text = (offset, value) => [...value].forEach((c, i) => header.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  header.setUint32(4, bytes + 36, true);
  text(8, "WAVE");
  text(12, "fmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  text(36, "data");
  header.setUint32(40, bytes, true);
  // WAV PCM is little-endian, including on big-endian hosts.
  const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  const pcm = littleEndian ? parts : parts.map(part => {
    const output = new DataView(new ArrayBuffer(part.byteLength));
    part.forEach((value, i) => output.setInt16(i * 2, value, true));
    return output.buffer;
  });
  return new Blob([header.buffer, ...pcm], {type:"audio/wav"});
}

function vadSampleCount(segments) {
  return segments.reduce((sum, segment) => sum + segment.audio.length, 0);
}

function buildVadWav(segments, floatTo16BitPCM, maxUploadBytes = Infinity) {
  const sampleRate = segments[0]?.native?.sampleRate;
  const native = sampleRate && segments.every(segment => segment.native?.sampleRate === sampleRate);
  const vadAudio = segments.map(segment => segment.audio);
  const fallback = () => pcm16Wav(vadAudio.map(floatTo16BitPCM), VAD_RATE);
  if (native) {
    const parts = segments.flatMap(segment => segment.native.parts);
    const bytes = parts.reduce((sum, part) => sum + part.byteLength, 0);
    if (bytes <= Math.min(0xffffffff - 36, maxUploadBytes - WAV_HEADER_BYTES)) {
      const blob = pcm16Wav(parts, sampleRate);
      // Keep one retry at the legacy rate available for providers that report
      // their file size limit only in the upload response.
      wavDetails.set(blob, {sampleRate, fallback:sampleRate === VAD_RATE ? null : fallback});
      return blob;
    }
  }
  return fallback();
}

function getVadWavSeconds(wav) {
  return Math.max(0, wav.size - WAV_HEADER_BYTES) / ((wavDetails.get(wav)?.sampleRate ?? VAD_RATE) * 2);
}

function getVadWavFallback(wav) {
  const details = wavDetails.get(wav);
  if (!details?.fallback) return null;
  return details.fallback();
}

function flushPendingVadSegments({segments, floatTo16BitPCM, enqueueTranscription, chunkNumber, maxUploadBytes}) {
  if (!vadSampleCount(segments)) return chunkNumber;
  // Snapshot the list before clearing it, because a provider may need the
  // fallback after this recording has already moved on to the next chunk.
  const snapshot = segments.slice();
  const wavBlob = buildVadWav(snapshot, floatTo16BitPCM, maxUploadBytes);
  enqueueTranscription(wavBlob, chunkNumber);
  segments.length = 0;
  return chunkNumber + 1;
}

function installSafeRecordingLoadStop({
  stopMicrophone,
  getSileroVAD,
  shouldSkipLoadStop,
} = {}) {
  window.addEventListener("load", () => {
    try {
      // A dynamically created Workspace becomes interactive at DOMContentLoaded,
      // before every image/ad resource has necessarily finished loading. Never
      // let this late safety callback tear down a session the user already
      // started or intentionally left paused.
      if (shouldSkipLoadStop?.()) return;
    } catch (_) {}

    try {
      stopMicrophone?.();
    } catch (_) {}

    try {
      const sileroVAD = getSileroVAD?.();
      if (sileroVAD && typeof sileroVAD.pause === "function") {
        sileroVAD.pause().catch(() => {});
      }
    } catch (_) {}
  });
}

export {
  createRecordingUiBindingScope,
  createRecordingUiHelpers,
  flushPendingVadSegments,
  vadSampleCount,
  buildVadWav,
  getVadWavSeconds,
  getVadWavFallback,
  installSafeRecordingLoadStop,
};
