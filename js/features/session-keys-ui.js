import { clearSessionCredentials, hasSessionCredentials } from "../core/session-credentials.js?v=20261208-keys-history";

const TEXT = {
  en: {
    clear: "Clear keys", import: "Import keys", cleared: "API keys cleared from this tab.",
    imported: "API keys imported.", failed: "Could not update this tab’s API keys.",
    helpLabel: "API keys help",
    help: "Clear keys removes API keys from this tab and its workspaces. Use Import keys to restore them. Notes and History stay here.",
    confirm: "Clear API keys from this tab and all its workspaces? You can import them again.",
    busy: "Finish or abort the active recording, transcription, or note generation first.",
  },
  no: {
    clear: "Fjern API-nøkler", import: "Importer nøkler", cleared: "API-nøklene er fjernet fra denne fanen.",
    imported: "API-nøklene er importert.", failed: "Kunne ikke oppdatere API-nøklene for denne fanen.",
    helpLabel: "Hjelp med API-nøkler",
    help: "Du kan fjerne API-nøklene fra denne fanen og arbeidsområdene i den. Velg Importer nøkler for å legge dem inn igjen. Notater og historikk beholdes.",
    confirm: "Fjerne API-nøklene fra denne fanen og alle arbeidsområdene i den? Du kan importere dem igjen.",
    busy: "Fullfør eller avbryt aktivt opptak, transkripsjon eller notatgenerering først.",
  },
};

export function initSessionKeysUi({ isBusy, setLocked, refreshWorkspaces, language }) {
  const control = document.getElementById("sessionKeysControl");
  const button = document.getElementById("sessionKeysButton");
  const help = document.getElementById("sessionKeysHelp");
  const tooltip = document.getElementById("sessionKeysTooltip");
  const status = document.getElementById("sessionKeysStatus");
  const dialog = document.getElementById("sessionKeysImport");
  if (!control || !button || !status || !dialog) return;

  let importer = null;
  let updating = false;
  const labels = () => TEXT[language()] || TEXT.en;

  function render() {
    const copy = labels();
    button.textContent = hasSessionCredentials() ? copy.clear : copy.import;
    button.disabled = updating;
    help?.setAttribute("aria-label", copy.helpLabel);
    if (tooltip) tooltip.textContent = copy.help;
  }

  async function updateCredentials(clear) {
    updating = true;
    status.textContent = "";
    setLocked(true);
    render();
    try {
      if (clear) clearSessionCredentials();
      await refreshWorkspaces({ cleared: clear });
      status.textContent = clear ? labels().cleared : labels().imported;
    } catch {
      status.textContent = labels().failed;
    } finally {
      updating = false;
      setLocked(false);
      render();
    }
  }

  button.addEventListener("click", () => {
    if (updating || importer) return;
    if (isBusy()) {
      status.textContent = labels().busy;
      return;
    }
    if (hasSessionCredentials()) {
      if (window.confirm(labels().confirm)) void updateCredentials(true);
      return;
    }

    status.textContent = "";
    setLocked(true);
    importer = document.createElement("iframe");
    importer.title = labels().import;
    const url = new URL("./index.html", window.location.href);
    url.searchParams.set("workspaceKeyImport", "20261208");
    importer.src = url.href;
    dialog.setAttribute("aria-label", labels().import);
    dialog.appendChild(importer);
    dialog.showModal();
  });

  dialog.addEventListener("close", () => {
    // A queued close from a completed import must not unlock its refresh.
    if (dialog.open || !importer) return;
    importer.remove();
    importer = null;
    if (hasSessionCredentials()) void updateCredentials(false);
    else setLocked(false);
    button.focus();
  });

  window.addEventListener("message", event => {
    if (!importer || !dialog.open || event.origin !== window.location.origin ||
        event.source !== importer.contentWindow) return;
    const type = event.data?.type;
    if (type !== "workspace-key-imported" && type !== "workspace-key-import-canceled") return;
    importer.remove();
    importer = null;
    dialog.close();
    button.focus();
    if (type === "workspace-key-imported" && hasSessionCredentials()) void updateCredentials(false);
    else setLocked(false);
  });

  window.addEventListener("transcribe-language-updated", render);
  render();
  control.hidden = false;
}
