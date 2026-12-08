import { runNoteRevision, startNoteTimer } from '../core/note-runner.js';
import { registerWorkspaceDisposer } from '../core/workspace-disposal.js';
import {
  DEFAULTS,
  getTranscribeActiveApiKeyStorageKey,
  listSonioxRegionOptions,
  listTranscribeProviderOptions,
  normalizeTranscribeProvider,
} from '../core/provider-registry.js';

export const NOTE_EDIT_INSTRUCTION = 'The current note is an existing draft. If a note-generation prompt is provided, use it as a guide for structure, style, and language while applying the clinician’s requested edit.\n\nRevise the current note according to the clinician’s edit instruction. Preserve earlier corrections, the section structure, and wording outside the requested change. Use the transcript and supplementary information for factual context. Use the original note as a reference. Do not invent clinical details. Return the complete revised output.';

const STRINGS = {
  en: {
    edit: 'Edit', title: 'Edit note', close: 'Close edit panel',
    provider: 'Transcription provider',
    region: 'Region', instruction: 'Edit instruction', apply: 'Apply edit',
    undo: 'Undo last edit', versions: 'Versions', original: 'Original',
    version: 'Version', applied: 'Edit applied.', undone: 'Last edit undone.',
    working: 'Applying edit…', failed: 'The edit could not be applied. Your note is intact.',
    canceled: 'The edit was canceled.', changed: 'The note or consultation changed during the edit. Review it and try again.',
    recorderError: 'The dictation recorder could not load. You can still type an instruction.',
    noNote: 'Generate a note for this consultation before editing.',
    busy: 'Finish the active recording or note generation first.',
    finishDictation: 'Stop or abort edit dictation before starting a consultation recording.',
    help: 'Choose a transcription provider or follow the Recording Area. Start, pause or stop dictation, or type an instruction. Abort discards the dictation. With Auto-apply on, stopping dictation applies the edit once the transcript is ready. Turn it off to review the text before clicking Apply edit. The revision uses the consultation, current note, and active prompt. Use Versions to review earlier drafts, Undo to reverse the last edit, or × to close.',
  },
  no: {
    edit: 'Rediger', title: 'Rediger notat', close: 'Lukk redigering',
    provider: 'Transkripsjonsleverandør',
    region: 'Region', instruction: 'Redigeringsinstruks', apply: 'Bruk endring',
    undo: 'Angre siste endring', versions: 'Versjoner', original: 'Original',
    version: 'Versjon', applied: 'Endringen er brukt.', undone: 'Siste endring er angret.',
    working: 'Redigerer notatet…', failed: 'Endringen kunne ikke brukes. Notatet er bevart.',
    canceled: 'Redigeringen ble avbrutt.', changed: 'Notatet eller konsultasjonen ble endret under redigering. Kontroller innholdet og prøv igjen.',
    recorderError: 'Kunne ikke laste diktering. Du kan fortsatt skrive en instruks.',
    noNote: 'Generer et notat for denne konsultasjonen før du redigerer.',
    busy: 'Fullfør aktivt opptak eller notatgenerering først.',
    finishDictation: 'Stopp eller avbryt redigeringsdikteringen før du starter et konsultasjonsopptak.',
    help: 'Velg transkripsjonsleverandør eller bruk den i opptaksområdet. Start, sett på pause eller stopp diktering, eller skriv en instruks. Avbryt forkaster dikteringen. Med Bruk automatisk på brukes endringen så snart teksten er klar etter at du stopper dikteringen. Slå av for å se over teksten før du trykker Bruk endring. Redigeringen bruker konsultasjonen, gjeldende notat og aktiv prompt. Bruk Versjoner for å se tidligere utkast, Angre for å gå tilbake, eller × for å lukke.',
  },
};

const el = (id) => document.getElementById(id);
const notify = (name) => window.dispatchEvent(new Event(`note-edit:${name}`));

export function makeRevisionContext({ transcript, supplementary, original, current, prompt, instructions, instruction }) {
  return JSON.stringify({
    consultationTranscript: transcript,
    supplementaryInformation: supplementary,
    originalNote: original,
    currentNote: current,
    ...(prompt.trim() ? { noteGenerationPrompt: prompt } : {}),
    previousAppliedEditInstructions: instructions,
    clinicianEditInstruction: instruction,
  });
}

function newConsultation() {
  return { awaitingNote: false, original: '', versions: [], applied: [] };
}

function initNoteEdit() {
  const openButton = el('openNoteEditButton');
  if (!openButton) return;

  const panel = el('noteEditPanel');
  const promptColumn = el('noteEditPromptColumn');
  const instruction = el('noteEditInstruction');
  const providerSelect = el('noteEditTranscribeProvider');
  const regionSelect = el('noteEditSonioxRegion');
  const versionPicker = el('noteEditVersionSelect');
  const noteField = el('generatedNote');
  const applyButton = el('applyNoteEditButton');
  const undoButton = el('undoNoteEditButton');
  const recorderHost = el('noteEditRecorderHost');
  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };

  let consultation = newConsultation();
  let language = el('lang-select-transcribe')?.value || 'en';
  let stateMessage = '';
  let frame = null;
  let loading = false;
  let recorderBusy = false;
  let closingRecorder = false;
  let recorderConfiguredFor = '';
  let autoApplyDictation = true;
  let revision = null;

  const app = () => window.__app;
  const strings = () => STRINGS[language] || STRINGS.en;
  const blocked = () => Boolean(app()?.isTranscribeBusy?.() || app()?.isNoteGenerationBusy?.());
  const dictationBusy = () => recorderBusy || closingRecorder;
  const canEdit = () => !consultation.awaitingNote && Boolean(noteField.value.trim());

  for (const { value, label } of listTranscribeProviderOptions()) providerSelect.add(new Option(label, value));
  for (const { value, label } of listSonioxRegionOptions()) regionSelect.add(new Option(label, value));

  function configuration() {
    const provider = normalizeTranscribeProvider(providerSelect.value === 'inherit'
      ? app()?.getSelectedTranscribeProvider?.() || el('transcribeProvider')?.value
      : providerSelect.value);
    const region = regionSelect.value === 'inherit'
      ? app()?.getSelectedSonioxRegion?.() || DEFAULTS.sonioxRegion
      : regionSelect.value;
    return { provider, region, language };
  }

  function renderVersions() {
    const versions = consultation.versions;
    const oldSelection = versionPicker.value;
    el('noteEditVersions').hidden = versions.length < 2;
    const labels = strings();
    versionPicker.replaceChildren(...versions.map((version, index) => new Option(
      index === 0 ? labels.original : `${labels.version} ${index + 1}`, String(index),
    )));
    if (versions.length) versionPicker.value = oldSelection && versions[Number(oldSelection)]
      ? oldSelection : String(versions.length - 1);
    el('noteEditVersionText').value = versions[Number(versionPicker.value)]?.text || '';
  }

  function renderInheritedOption(select, inheritedValue) {
    const options = Array.from(select.options);
    const inherited = options[0];
    const matching = options.find((option) => option.value === inheritedValue);
    if (!matching) return;

    inherited.textContent = matching.textContent;
    // Show the current choice once, while retaining the distinction between
    // following the Recording Area and keeping a workspace override.
    for (const option of options) {
      if (option === inherited) option.hidden = select.value === inheritedValue;
      else option.hidden = option === matching && select.value !== inheritedValue;
    }
  }

  function render() {
    const labels = strings();
    const busy = blocked();
    openButton.disabled = !canEdit() || busy || Boolean(revision);
    openButton.title = !canEdit() ? labels.noNote : (busy ? labels.busy : '');
    const { provider } = configuration();
    renderInheritedOption(providerSelect, normalizeTranscribeProvider(
      app()?.getSelectedTranscribeProvider?.() || el('transcribeProvider')?.value,
    ));
    el('noteEditRegionRow').hidden = !provider.startsWith('soniox');
    renderInheritedOption(regionSelect, app()?.getSelectedSonioxRegion?.() || DEFAULTS.sonioxRegion);
    providerSelect.disabled = regionSelect.disabled = loading || dictationBusy() || busy || Boolean(revision);
    applyButton.disabled = busy || dictationBusy() || Boolean(revision) || !canEdit() || !instruction.value.trim();
    const lastEdit = consultation.versions[consultation.applied.at(-1)];
    undoButton.disabled = busy || dictationBusy() || Boolean(revision) || !canEdit() || lastEdit?.text !== noteField.value;
    instruction.readOnly = Boolean(revision);
    if (frame) frame.inert = (busy && !recorderBusy) || Boolean(revision);
    el('noteEditStatus').textContent = stateMessage ? labels[stateMessage] : '';
  }

  function updateLanguage(next) {
    language = next || el('lang-select-transcribe')?.value || 'en';
    const labels = strings();
    for (const [id, key] of Object.entries({
      openNoteEditButton: 'edit', noteEditTitle: 'title', noteEditProviderLabel: 'provider',
      noteEditRegionLabel: 'region', noteEditInstructionLabel: 'instruction',
      applyNoteEditButton: 'apply', undoNoteEditButton: 'undo', noteEditVersionsLabel: 'versions',
      noteEditTooltip: 'help',
    })) el(id).textContent = labels[key];
    el('closeNoteEditButton').setAttribute('aria-label', labels.close);
    versionPicker.setAttribute('aria-label', labels.versions);
    renderVersions();
    render();
    void configureRecorder();
  }

  function updateBusy(next) {
    if (recorderBusy === next) return;
    recorderBusy = next;
    render();
    notify('recording-changed');
  }

  async function configureRecorder() {
    if (!frame || loading || panel.hidden || dictationBusy() || blocked() || revision) return;
    const currentFrame = frame;
    const configure = currentFrame.contentWindow?.__configureNoteEditDictation;
    if (!configure) return;
    const config = configuration();
    const signature = JSON.stringify(config);
    if (signature === recorderConfiguredFor) return;

    loading = true;
    render();
    try {
      await configure({
        ...config,
        apiKey: sessionStorage.getItem(getTranscribeActiveApiKeyStorageKey(config.provider)),
        autoApply: autoApplyDictation,
        onAutoApplyChange(enabled) {
          if (frame === currentFrame) autoApplyDictation = enabled;
        },
        onAutoApply() {
          if (frame === currentFrame && !panel.hidden) void applyEdit();
        },
        onBusy(next) {
          if (frame === currentFrame) updateBusy(next);
        },
        onTranscript(text) {
          if (!text || frame !== currentFrame) return;
          instruction.value = [instruction.value.trim(), text].filter(Boolean).join('\n');
          render();
        },
      });
      if (frame === currentFrame) recorderConfiguredFor = signature;
    } catch {
      if (frame === currentFrame) stateMessage = 'recorderError';
    } finally {
      if (frame === currentFrame) {
        loading = false;
        render();
      }
    }
  }

  function openPanel() {
    if (!canEdit() || blocked() || closingRecorder || !panel.hidden) return;
    panel.hidden = false;
    promptColumn.hidden = true;
    panel.closest('.bottom-half').classList.add('note-edit-open');
    openButton.setAttribute('aria-expanded', 'true');
    stateMessage = '';
    if (!consultation.original) rememberOriginal();
    const recorder = document.createElement('iframe');
    recorder.title = strings().instruction;
    recorder.allow = 'microphone';
    const recorderUrl = new URL('../../note-edit-dictation.html', import.meta.url);
    const version = new URL(import.meta.url).searchParams.get('v');
    if (version) recorderUrl.searchParams.set('v', version);
    recorder.src = recorderUrl.href;
    recorder.addEventListener('load', () => {
      if (frame !== recorder) return;
      loading = false;
      if (typeof recorder.contentWindow?.__configureNoteEditDictation !== 'function') {
        stateMessage = 'recorderError';
        render();
        return;
      }
      void configureRecorder();
    });
    frame = recorder;
    loading = true;
    recorderHost.append(recorder);
    renderVersions();
    render();
    instruction.focus();
  }

  function closePanel({ focus = false, clear = false } = {}) {
    panel.hidden = true;
    promptColumn.hidden = false;
    panel.closest('.bottom-half').classList.remove('note-edit-open');
    openButton.setAttribute('aria-expanded', 'false');
    if (clear) instruction.value = '';
    if (revision) {
      revision.canceled = true;
      revision.controller?.abort();
    }
    const closing = frame;
    frame = null;
    recorderConfiguredFor = '';
    loading = false;
    let cleanup;
    if (closing) {
      closing.style.display = 'none';
      closingRecorder = recorderBusy;
      updateBusy(false);
      let timeout;
      cleanup = Promise.race([
        Promise.resolve(closing.contentWindow?.__disposeNoteEditDictation?.()).catch(() => {}),
        new Promise((resolve) => { timeout = setTimeout(resolve, 2000); }),
      ]).finally(() => {
        clearTimeout(timeout);
        closing.remove();
        closingRecorder = false;
        render();
        notify('recording-changed');
      });
    }
    render();
    if (focus && !openButton.disabled) openButton.focus();
    return cleanup;
  }

  function rememberOriginal() {
    consultation.awaitingNote = false;
    consultation.original = noteField.value;
    consultation.versions = [{ text: noteField.value }];
    consultation.applied = [];
  }

  function readSources() {
    return {
      transcript: el('transcription').value,
      supplementary: el('supplementaryInfo').value,
      current: noteField.value,
    };
  }

  function setNote(text) {
    noteField.value = text;
    noteField.dispatchEvent(new Event('input', { bubbles: true }));
    renderVersions();
    render();
    notify('draft-changed');
  }

  function publishEditStatus() {
    window.dispatchEvent(new CustomEvent('note-edit:status', {
      detail: { state: stateMessage, message: strings()[stateMessage] },
    }));
  }

  async function applyEdit() {
    if (applyButton.disabled || revision) return;
    const matchingConsultation = consultation;
    const sources = readSources();
    const requested = instruction.value.trim();
    const currentRevision = {
      instruction: NOTE_EDIT_INSTRUCTION,
      output: { value: '' },
      context: makeRevisionContext({
        ...sources,
        original: consultation.original,
        prompt: el('includePromptToggle')?.checked ? el('customPrompt').value : '',
        instructions: consultation.applied.map((index) => consultation.versions[index].instruction),
        instruction: requested,
      }),
    };
    revision = currentRevision;
    stateMessage = 'working';
    const timer = startNoteTimer(el('noteTimer'));
    render();
    publishEditStatus();
    try {
      const edited = await runNoteRevision(currentRevision);
      if (currentRevision.canceled || currentRevision.controller?.signal.aborted) {
        stateMessage = 'canceled';
        return;
      }
      if (!edited) {
        stateMessage = 'failed';
        return;
      }
      const liveSources = readSources();
      if (matchingConsultation !== consultation || Object.keys(sources).some((key) => sources[key] !== liveSources[key])) {
        stateMessage = 'changed';
        return;
      }
      consultation.applied.push(consultation.versions.length);
      consultation.versions.push({ text: edited, before: sources.current, instruction: requested });
      stateMessage = 'applied';
      instruction.value = '';
      setNote(edited);
    } catch {
      stateMessage = 'failed';
    } finally {
      const applied = stateMessage === 'applied';
      timer.stop(applied ? 'Text generation completed!' : '');
      revision = null;
      render();
      if (applied) {
        // Signal the Auto-copy extension once the revised text is in the output field.
        window.dispatchEvent(new CustomEvent('note:finished', {
          detail: { status: 'success', revision: true, text: noteField.value },
        }));
      }
      publishEditStatus();
    }
  }

  function undoLastEdit() {
    if (undoButton.disabled) return;
    const lastEdit = consultation.versions[consultation.applied.pop()];
    consultation.versions.push({ text: lastEdit.before });
    stateMessage = 'undone';
    setNote(lastEdit.before);
  }

  window.__noteEdit = Object.freeze({
    isRecordingBusy: dictationBusy,
    releaseDictationRecorder: () => closePanel(),
    finishDictationMessage: () => strings().finishDictation,
    captureDraft: () => consultation,
    restoreDraft(draft) {
      closePanel({ clear: true });
      consultation = draft && Array.isArray(draft.versions) && Array.isArray(draft.applied)
        ? draft : newConsultation();
      render();
    },
  });

  openButton.addEventListener('click', () => {
    if (panel.hidden) openPanel();
    else closePanel({ focus: true });
  }, options);
  el('closeNoteEditButton').addEventListener('click', () => closePanel({ focus: true }), options);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closePanel({ focus: true });
    }
  }, options);
  for (const select of [providerSelect, regionSelect, el('transcribeProvider'), el('sonioxRegion')]) {
    select?.addEventListener('change', () => {
      render();
      void configureRecorder();
    }, options);
  }
  versionPicker.addEventListener('change', () => {
    el('noteEditVersionText').value = consultation.versions[Number(versionPicker.value)]?.text || '';
  }, options);
  applyButton.addEventListener('click', applyEdit, options);
  undoButton.addEventListener('click', undoLastEdit, options);
  instruction.addEventListener('input', render, options);
  noteField.addEventListener('input', render, options);
  window.addEventListener('app:state-changed', () => {
    render();
    void configureRecorder();
  }, options);
  window.addEventListener('transcribe-language-updated', (event) => updateLanguage(event.detail?.lang), options);
  window.addEventListener('note:finished', (event) => {
    if (event.detail?.revision || event.detail?.aborted || event.detail?.failed || !noteField.value.trim()) return;
    if (!consultation.original || consultation.awaitingNote) rememberOriginal();
    else if (noteField.value !== consultation.versions.at(-1)?.text) {
      consultation.applied = [];
      consultation.versions.push({ text: noteField.value });
    }
    renderVersions();
    render();
    notify('draft-changed');
  }, options);
  window.addEventListener('recording:lifecycle', (event) => {
    if (event.detail?.phase !== 'recording' || event.detail.action !== 'start') return;
    closePanel({ clear: true });
    consultation = { ...newConsultation(), awaitingNote: true };
    render();
    notify('draft-changed');
  }, options);
  registerWorkspaceDisposer(() => {
    closePanel({ clear: true });
    lifecycle.abort();
  }, { scope: 'window' });

  updateLanguage(language);
}

if (typeof document !== 'undefined') initNoteEdit();
