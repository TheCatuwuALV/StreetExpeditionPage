const menuToggle = document.querySelector(".menu-toggle");
const menu = document.querySelector(".menu");
const compactHeader = matchMedia("(max-width: 700px)");

function setMenuOpen(open) {
  menuToggle.setAttribute("aria-expanded", String(open));
  menu.hidden = compactHeader.matches && !open;
}

menuToggle.hidden = false;
setMenuOpen(false);
menuToggle.addEventListener("click", () => {
  setMenuOpen(menuToggle.getAttribute("aria-expanded") !== "true");
});
menu.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenuOpen(false);
});
document.querySelector(".site-header").addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
compactHeader.addEventListener("change", () => setMenuOpen(false));

const tabs = [...document.querySelectorAll(".district-tabs [role='tab']")];

function selectDistrict(index, moveFocus = false) {
  tabs.forEach((tab, position) => {
    const selected = index === position;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
  });
  if (moveFocus) tabs[index].focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectDistrict(index));
  tab.addEventListener("keydown", (event) => {
    const positions = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    selectDistrict(positions[event.key], true);
  });
});

const release = window.streetExpeditionRelease;

function configuredURL(value) {
  if (!value) return null;
  try {
    const url = new URL(value, location.href);
    return ["https:", "http:", "file:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

document.querySelectorAll("[data-screenshot]").forEach((image) => {
  const url = configuredURL(release?.screenshots?.[image.dataset.screenshot]);
  if (!url) return;

  image.addEventListener("load", () => {
    image.hidden = false;
    image.parentElement.classList.add("has-shot");
  }, { once: true });
  image.src = url.href;
});

function enableDownload(key, description) {
  const url = configuredURL(release?.[key]);
  if (!url) return;

  const card = document.querySelector(`[data-release="${key}"]`);
  const link = card.querySelector("[data-release-link]");
  card.querySelector("[data-release-note]").textContent = description;
  link.href = url.href;
  if (url.origin === location.origin || url.protocol === "file:") {
    link.download = "";
  } else {
    link.target = "_blank";
    link.rel = "noopener";
  }
  link.hidden = false;
}

enableDownload("windows", "Autoextraíble para Windows de 64 bits. Si solo se extraen los archivos, abre proyectoStretXpedition.exe en la carpeta extraída.");
enableDownload("gdd", "Consulta las reglas, las mecánicas y el diseño del mundo.");

const webURL = configuredURL(release?.web);
if (webURL) {
  const webNote = document.querySelector('[data-release="web"] [data-release-note]');
  const start = document.querySelector("[data-start-game]");
  const player = document.querySelector("[data-game-player]");
  const frame = document.querySelector("[data-game-frame]");
  const fullscreen = document.querySelector("[data-fullscreen]");
  const status = document.querySelector("[data-game-status]");

  webNote.textContent = "Juega en un navegador de escritorio con teclado.";
  start.hidden = false;
  start.addEventListener("click", () => {
    player.hidden = false;
    if (!frame.hasAttribute("src")) frame.src = webURL.href;
    player.scrollIntoView({ block: "start" });
    frame.focus({ preventScroll: true });
  });

  if (document.fullscreenEnabled) {
    fullscreen.hidden = false;
    fullscreen.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await player.requestFullscreen();
        status.textContent = "";
      } catch {
        status.textContent = "El navegador no pudo abrir la pantalla completa.";
      }
    });
    document.addEventListener("fullscreenchange", () => {
      fullscreen.textContent = document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa";
    });
  }
}

const trailerURL = configuredURL(release?.trailer);
if (trailerURL) {
  const trailer = document.querySelector("[data-trailer-player]");
  const note = document.querySelector('[data-release="trailer"] [data-release-note]');
  const isVideo = /\.(mp4|webm|ogv)$/i.test(trailerURL.pathname);
  const media = document.createElement(isVideo ? "video" : "iframe");

  if (isVideo) {
    media.controls = true;
    media.playsInline = true;
    media.preload = "metadata";
  } else {
    media.loading = "lazy";
    media.title = "Tráiler de StreetExpedition";
    media.allow = "fullscreen; picture-in-picture; encrypted-media";
    media.allowFullscreen = true;
  }

  media.src = trailerURL.href;
  note.hidden = true;
  trailer.append(media);
  trailer.hidden = false;
  document.querySelector("[data-trailer-cta]").textContent = "Ver tráiler";
}
