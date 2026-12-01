import { REQUESTY_ROUTE_IDS } from "../core/provider-registry.js";

const labels = {
  en: ["Model route information", "Runs on", "Via", "Route ID", "Copy", "Copied", "Copy the selected text", "Sweden Central"],
  no: ["Informasjon om modellrute", "Kjøres hos", "Via", "Rute-ID", "Kopier", "Kopiert", "Kopier den markerte teksten", "Sverige (sentral)"],
  de: ["Informationen zur Modellroute", "Gehostet bei", "Über", "Routen-ID", "Kopieren", "Kopiert", "Markierten Text kopieren", "Schweden, Mitte"],
  fr: ["Informations sur le routage du modèle", "Hébergé par", "Via", "ID de routage", "Copier", "Copié", "Copiez le texte sélectionné", "Suède Centre"],
  it: ["Informazioni sul routing del modello", "Ospitato da", "Tramite", "ID del percorso", "Copia", "Copiato", "Copia il testo selezionato", "Svezia centrale"],
  sv: ["Information om modellens rutt", "Körs hos", "Via", "Rutt-ID", "Kopiera", "Kopierat", "Kopiera den markerade texten", "Sverige (centralt)"]
};

const providerNames = {
  azure: "Microsoft Azure AI", bedrock: "AWS Bedrock", vertex: "Google Vertex AI",
  tensorx: "TensorX", sference: "Sference", melious: "Melious", nebius: "Nebius AI", mistral: "Mistral AI"
};

// These pinned endpoints have EU inference even though their IDs have no region suffix.
const euWithoutSuffix = new Set([
  "tensorx/deepseek-v4-pro-0813", "sference/deepseek-v4.1-flash", "melious/glm-5.3-flash",
  "nebius/kimi-k3", "mistral/mistral-large-4"
]);

function uiLabels() {
  const lang = document.documentElement.lang.toLowerCase().split("-")[0];
  const key = lang === "nb" || lang === "nn" ? "no" : lang;
  return Object.hasOwn(labels, key) ? labels[key] : labels.en;
}

function providerDescription(route, sweden) {
  const providerId = route.split("/")[0];
  const provider = Object.hasOwn(providerNames, providerId) ? providerNames[providerId] : providerId;
  if (route.endsWith("@swedencentral")) return provider + " · " + sweden + " (EU)";
  if (/@eu(?:$|-)/.test(route) || euWithoutSuffix.has(route)) return provider + " · EU";
  return provider;
}

function addField(panel, valueTag = "span") {
  const row = document.createElement("div");
  row.className = "requesty-route-field";
  const key = document.createElement("strong");
  const value = document.createElement(valueTag);
  row.append(key, value);
  panel.append(row);
  return { key, value, row };
}

let dismissActive;
function installRouteInfo(select) {
  if (!select || document.getElementById(select.id + "RouteInfo")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.id = select.id + "RouteInfo";
  button.className = "help-tip requesty-route-trigger";
  button.textContent = "?";
  button.setAttribute("aria-expanded", "false");

  const panel = document.createElement("div");
  panel.id = select.id + "RouteDetails";
  panel.className = "requesty-route-details";
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-labelledby", button.id);
  button.setAttribute("aria-controls", panel.id);
  const nativePopover = typeof panel.showPopover === "function";
  if (nativePopover) panel.setAttribute("popover", "manual");
  else panel.hidden = true;

  const provider = addField(panel);
  const gateway = addField(panel);
  gateway.value.textContent = "Requesty EU";
  const route = addField(panel, "code");
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "requesty-route-copy";
  route.row.append(copy);
  const feedback = document.createElement("div");
  feedback.className = "requesty-route-feedback";
  feedback.setAttribute("role", "status");
  panel.append(feedback);
  select.after(button, panel);

  let visible = false;
  let pinned = false;
  let closeTimer;
  function update() {
    const [title, runsOn, via, routeId, copyLabel, , , sweden] = uiLabels();
    button.setAttribute("aria-label", title);
    provider.key.textContent = runsOn;
    gateway.key.textContent = via;
    route.key.textContent = routeId;
    copy.textContent = copyLabel;
    const id = Object.hasOwn(REQUESTY_ROUTE_IDS, select.value) ? REQUESTY_ROUTE_IDS[select.value] : "";
    route.value.textContent = id;
    provider.value.textContent = id ? providerDescription(id, sweden) : "";
    feedback.textContent = "";
    return id;
  }
  function position() {
    if (!visible) return;
    const rect = button.getBoundingClientRect();
    if (!rect.width || !rect.height) { close(); return; }
    const gap = 6;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8));
    const below = rect.bottom + gap;
    const top = below + panel.offsetHeight <= window.innerHeight - 8
      ? below : Math.max(8, rect.top - panel.offsetHeight - gap);
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }
  function close() {
    clearTimeout(closeTimer);
    if (!visible) return;
    visible = false;
    pinned = false;
    if (dismissActive === close) dismissActive = undefined;
    if (nativePopover) panel.hidePopover();
    else panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    window.removeEventListener("resize", position);
    window.removeEventListener("scroll", position, true);
  }
  function open() {
    clearTimeout(closeTimer);
    if (!update()) { close(); return; }
    if (!visible) {
      dismissActive?.();
      if (nativePopover) panel.showPopover();
      else panel.hidden = false;
      visible = true;
      dismissActive = close;
      button.setAttribute("aria-expanded", "true");
      window.addEventListener("resize", position);
      window.addEventListener("scroll", position, true);
    }
    position();
  }
  function hoverExit() {
    clearTimeout(closeTimer);
    if (!pinned) closeTimer = setTimeout(close, 180);
  }
  function contains(node) {
    return node === button || panel.contains(node);
  }

  button.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse" && !visible) open();
    else clearTimeout(closeTimer);
  });
  button.addEventListener("pointerleave", hoverExit);
  panel.addEventListener("pointerenter", () => clearTimeout(closeTimer));
  panel.addEventListener("pointerleave", hoverExit);
  button.addEventListener("click", () => {
    if (pinned) close();
    else {
      open();
      pinned = visible;
    }
  });
  for (const node of [button, panel]) {
    node.addEventListener("focusout", event => {
      if (visible && !contains(event.relatedTarget)) close();
    });
  }
  document.addEventListener("pointerdown", event => {
    if (visible && !contains(event.target)) close();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !visible) return;
    const focusWasInside = panel.contains(document.activeElement);
    close();
    if (focusWasInside) button.focus();
    event.preventDefault();
  });
  select.addEventListener("change", () => { if (visible) open(); });
  const providerSelectId = select.id === "requestyModel" ? "noteProvider" : "secondaryProvider";
  document.getElementById(providerSelectId)?.addEventListener("change", close);
  window.addEventListener("transcribe-language-updated", () => { if (visible) open(); else update(); });
  copy.addEventListener("click", async () => {
    const id = route.value.textContent;
    if (!id) return;
    const [, , , , , copied, manualCopy] = uiLabels();
    try {
      await navigator.clipboard.writeText(id);
      if (visible && route.value.textContent === id) feedback.textContent = copied;
    } catch {
      if (!visible || route.value.textContent !== id) return;
      const range = document.createRange();
      range.selectNodeContents(route.value);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      feedback.textContent = manualCopy;
    }
    if (visible) position();
  });
  update();
}

function init() {
  installRouteInfo(document.getElementById("requestyModel"));
  installRouteInfo(document.getElementById("secondaryRequestyModel"));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();
