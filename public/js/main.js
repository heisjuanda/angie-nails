/* AC Luxury Aesthetics — menú, portafolio y servicios. */

/**
 * Portafolio. Para agregar una foto: guárdala en /img/portafolio/ y pon su ruta
 * en `src`. Mientras `src` sea null se muestra un recuadro de reemplazo.
 * category: "unas" | "cejas" | "pestanas"
 */
const PORTFOLIO = [
  { src: "/img/portafolio/marmol-dorado", title: "Set acrílico", category: "unas" },
  { src: "/img/portafolio/francesa-conchas", title: "Semipermanente", category: "unas" },
  { src: "/img/portafolio/flores-3d", title: "Nail art", category: "unas" },
  { src: "/img/portafolio/minimal-lineas", title: "Polygel", category: "unas" },
  { src: "/img/portafolio/ceja-design", title: "Diseño de cejas", category: "cejas" },
  { src: "/img/portafolio/henna-cejas", title: "Laminado", category: "cejas" },
  { src: "/img/portafolio/pestanas-pelo-a-pelo", title: "Volumen", category: "pestanas" },
  { src: "/img/portafolio/pestanas", title: "Lifting", category: "pestanas" },
];

const CATEGORY_LABEL = { unas: "Uñas", cejas: "Cejas", pestanas: "Pestañas" };

// Configuración compartida con booking.js (servicios, precios, WhatsApp…).
window.acConfig = fetch("/api/config").then((r) => {
  if (!r.ok) throw new Error(`config ${r.status}`);
  return r.json();
});

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) node.append(child);
  return node;
}

/* ----------------------------------------------------------------- menú */
function initNav() {
  const toggle = $("[data-nav-toggle]");
  const nav = $("[data-nav]");
  const setOpen = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    $(".sr-only", toggle).textContent = open ? "Cerrar menú" : "Abrir menú";
  };
  toggle.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
}

/* ----------------------------------------------------------- portafolio */
const PHOTO_ICON = '<svg class="icon ph-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8.5"/></svg>';
const ZOOM_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M11 8v6M8 11h6"/></svg>';
const CLOSE_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
const PREV_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const NEXT_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';

function createPortfolioLightbox() {
  const dialog = el("dialog", {
    class: "portfolio-lightbox",
    "aria-label": "Visor de portafolio",
    "aria-modal": "true",
  });

  const counter = el("span", { class: "lightbox-counter", text: "1 / 8" });
  const closeBtn = el("button", {
    class: "lightbox-btn-close",
    type: "button",
    "aria-label": "Cerrar visor",
  });
  closeBtn.innerHTML = CLOSE_ICON;

  const header = el("div", { class: "lightbox-header" }, [counter, closeBtn]);

  const prevBtn = el("button", {
    class: "lightbox-nav lightbox-nav-prev",
    type: "button",
    "aria-label": "Foto anterior",
  });
  prevBtn.innerHTML = PREV_ICON;

  const nextBtn = el("button", {
    class: "lightbox-nav lightbox-nav-next",
    type: "button",
    "aria-label": "Foto siguiente",
  });
  nextBtn.innerHTML = NEXT_ICON;

  const picture = el("picture", { class: "lightbox-picture" });
  const sourceAvif = el("source", { type: "image/avif" });
  const sourceWebp = el("source", { type: "image/webp" });
  const img = el("img", {
    class: "lightbox-img",
    alt: "",
    decoding: "async",
    width: "1000",
    height: "1241",
  });
  picture.append(sourceAvif, sourceWebp, img);

  const track = el("div", { class: "lightbox-track" }, [picture]);
  const stage = el("div", { class: "lightbox-stage" }, [prevBtn, track, nextBtn]);

  const titleEl = el("h3", { class: "lightbox-title" });
  const categoryEl = el("span", { class: "lightbox-category" });
  const info = el("div", { class: "lightbox-info" }, [titleEl, categoryEl]);

  const ctaBtn = el("a", {
    class: "lightbox-cta",
    href: "#agendar",
    text: "Agendar este diseño",
  });

  const footer = el("div", { class: "lightbox-footer" }, [info, ctaBtn]);
  const hint = el("span", { class: "lightbox-hint", text: "Doble toque o pellizca para zoom" });

  dialog.append(header, stage, footer, hint);
  document.body.append(dialog);

  let currentIdx = 0;
  let scale = 1;
  let posX = 0;
  let posY = 0;
  const minScale = 1;
  const maxScale = 3.5;

  let isPointerDown = false;
  let pointerStart = { x: 0, y: 0 };
  let startPos = { x: 0, y: 0 };
  let initialPinchDistance = 0;
  let initialScale = 1;
  let lastTapTime = 0;
  let lastTapPos = { x: 0, y: 0 };
  let hasMoved = false;

  function updateTransform(animate = false) {
    track.style.transition = animate ? "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)" : "none";
    track.style.transform = `translate3d(${posX}px, ${posY}px, 0) scale(${scale})`;
    stage.classList.toggle("is-zoomed", scale > 1.05);
  }

  function clampPosition() {
    const stageRect = stage.getBoundingClientRect();
    const maxDragX = Math.max(0, (stageRect.width * scale - stageRect.width) / 2);
    const maxDragY = Math.max(0, (stageRect.height * scale - stageRect.height) / 2);

    if (scale <= 1) {
      posX = 0;
      posY = 0;
    } else {
      posX = Math.min(maxDragX, Math.max(-maxDragX, posX));
      posY = Math.min(maxDragY, Math.max(-maxDragY, posY));
    }
  }

  function setZoom(newScale, targetX, targetY, animate = true) {
    const prevScale = scale;
    scale = Math.min(maxScale, Math.max(minScale, newScale));

    if (scale > 1 && prevScale !== scale && targetX !== undefined && targetY !== undefined) {
      const stageRect = stage.getBoundingClientRect();
      const centerX = stageRect.width / 2;
      const centerY = stageRect.height / 2;
      const dx = targetX - stageRect.left - centerX;
      const dy = targetY - stageRect.top - centerY;
      const factor = scale / prevScale;
      posX = posX - dx * (factor - 1);
      posY = posY - dy * (factor - 1);
    }

    clampPosition();
    updateTransform(animate);
  }

  function resetZoom(animate = true) {
    scale = 1;
    posX = 0;
    posY = 0;
    updateTransform(animate);
  }

  function renderItem(idx) {
    currentIdx = (idx + PORTFOLIO.length) % PORTFOLIO.length;
    const item = PORTFOLIO[currentIdx];
    if (!item || !item.src) return;

    resetZoom(false);

    counter.textContent = `${currentIdx + 1} / ${PORTFOLIO.length}`;
    titleEl.textContent = item.title;
    categoryEl.textContent = CATEGORY_LABEL[item.category] || "";
    ctaBtn.setAttribute("data-book-category", item.category);

    const basePath = item.src.replace(/\.(avif|webp|jpg|jpeg|png)$/i, "");
    sourceAvif.srcset = `${basePath}-800.avif 800w, ${basePath}.avif 1000w`;
    sourceWebp.srcset = `${basePath}-800.webp 800w, ${basePath}.webp 1000w`;
    img.src = `${basePath}.avif`;
    img.alt = `${item.title} · ${CATEGORY_LABEL[item.category]}`;
  }

  function open(idx) {
    renderItem(idx);
    dialog.showModal();
    dialog.classList.add("is-open");
    document.body.style.overflow = "hidden";

    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    hint.textContent = isTouch ? "Doble toque o pellizca para zoom" : "Clic o rueda del mouse para zoom";

    hint.classList.add("is-visible");
    setTimeout(() => hint.classList.remove("is-visible"), 2500);

    closeBtn.focus();
  }

  function close() {
    dialog.classList.remove("is-open");
    resetZoom(false);
    setTimeout(() => {
      dialog.close();
      document.body.style.overflow = "";
    }, 200);
  }

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => renderItem(currentIdx - 1));
  nextBtn.addEventListener("click", () => renderItem(currentIdx + 1));

  ctaBtn.addEventListener("click", () => {
    close();
  });

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });

  document.addEventListener("keydown", (e) => {
    if (!dialog.open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowLeft") {
      renderItem(currentIdx - 1);
    } else if (e.key === "ArrowRight") {
      renderItem(currentIdx + 1);
    }
  });

  let lastTouchEndTime = 0;

  stage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) {
      isPointerDown = false;
      lastTapTime = 0;
      initialPinchDistance = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      initialScale = scale;
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = Date.now();
      const distFromLastTap = Math.hypot(touch.clientX - lastTapPos.x, touch.clientY - lastTapPos.y);

      if (now - lastTapTime < 320 && distFromLastTap < 40) {
        lastTapTime = 0;
        isPointerDown = false;
        if (scale > 1.1) {
          resetZoom(true);
        } else {
          setZoom(2.5, touch.clientX, touch.clientY, true);
        }
        return;
      }

      lastTapTime = now;
      lastTapPos = { x: touch.clientX, y: touch.clientY };

      isPointerDown = true;
      hasMoved = false;
      pointerStart = { x: touch.clientX, y: touch.clientY };
      startPos = { x: posX, y: posY };
      track.style.transition = "none";
    }
  }, { passive: true });

  stage.addEventListener("touchmove", (e) => {
    if (e.touches.length === 2 && initialPinchDistance > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / initialPinchDistance;
      scale = Math.min(maxScale, Math.max(0.9, initialScale * ratio));
      clampPosition();
      updateTransform(false);
    } else if (e.touches.length === 1 && isPointerDown) {
      const touch = e.touches[0];
      const dx = touch.clientX - pointerStart.x;
      const dy = touch.clientY - pointerStart.y;
      if (Math.hypot(dx, dy) > 8) hasMoved = true;

      if (scale > 1.05) {
        posX = startPos.x + dx;
        posY = startPos.y + dy;
        clampPosition();
        updateTransform(false);
      }
    }
  }, { passive: true });

  stage.addEventListener("touchend", (e) => {
    lastTouchEndTime = Date.now();
    if (e.touches.length === 0) {
      if (initialPinchDistance > 0) {
        initialPinchDistance = 0;
        if (scale < 1.1) resetZoom(true);
        else {
          clampPosition();
          updateTransform(true);
        }
      } else if (isPointerDown) {
        isPointerDown = false;
        if (scale <= 1.05 && hasMoved) {
          const dx = (e.changedTouches[0]?.clientX || 0) - pointerStart.x;
          const dy = (e.changedTouches[0]?.clientY || 0) - pointerStart.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0) renderItem(currentIdx + 1);
            else renderItem(currentIdx - 1);
          } else if (dy > 80 && Math.abs(dy) > Math.abs(dx)) {
            close();
          }
        } else if (scale > 1.05) {
          clampPosition();
          updateTransform(true);
        }
      }
    }
  }, { passive: true });

  stage.addEventListener("touchcancel", () => {
    lastTouchEndTime = Date.now();
    isPointerDown = false;
    initialPinchDistance = 0;
  }, { passive: true });

  let isMouseDown = false;
  let mouseStart = { x: 0, y: 0 };
  let mouseStartPos = { x: 0, y: 0 };

  stage.addEventListener("mousedown", (e) => {
    if (Date.now() - lastTouchEndTime < 750) return;
    if (e.button !== 0) return;
    if (e.target.closest(".lightbox-nav")) return;
    isMouseDown = true;
    hasMoved = false;
    mouseStart = { x: e.clientX, y: e.clientY };
    mouseStartPos = { x: posX, y: posY };
    if (scale > 1.05) stage.classList.add("is-dragging");
  });

  window.addEventListener("mousemove", (e) => {
    if (!isMouseDown) return;
    if (Date.now() - lastTouchEndTime < 750) return;
    const dx = e.clientX - mouseStart.x;
    const dy = e.clientY - mouseStart.y;
    if (Math.hypot(dx, dy) > 5) hasMoved = true;

    if (scale > 1.05) {
      posX = mouseStartPos.x + dx;
      posY = mouseStartPos.y + dy;
      clampPosition();
      updateTransform(false);
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (!isMouseDown) return;
    if (Date.now() - lastTouchEndTime < 750) return;
    isMouseDown = false;
    stage.classList.remove("is-dragging");

    if (!hasMoved) {
      if (scale > 1.2) resetZoom(true);
      else setZoom(2.5, e.clientX, e.clientY, true);
    } else if (scale > 1.05) {
      clampPosition();
      updateTransform(true);
    }
  });

  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const zoomDelta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoom(scale + zoomDelta, e.clientX, e.clientY, true);
  }, { passive: false });

  return { open, close };
}

let portfolioLightbox = null;

function initPortfolio() {
  const grid = $("[data-portfolio-grid]");
  PORTFOLIO.forEach((item, i) => {
    const media = el("span", { class: `ph tone-${(i % 4) + 1}` });
    if (item.src) {
      const basePath = item.src.replace(/\.(avif|webp|jpg|jpeg|png)$/i, "");
      const altText = `${item.title} · ${CATEGORY_LABEL[item.category]}`;

      const picture = el("picture");
      const sourceAvif = el("source", {
        type: "image/avif",
        srcset: `${basePath}-400.avif 400w, ${basePath}-800.avif 800w, ${basePath}.avif 1000w`,
        sizes: "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px",
      });
      const sourceWebp = el("source", {
        type: "image/webp",
        srcset: `${basePath}-400.webp 400w, ${basePath}-800.webp 800w, ${basePath}.webp 1000w`,
        sizes: "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px",
      });
      const img = el("img", {
        src: `${basePath}-800.webp`,
        alt: altText,
        loading: "lazy",
        decoding: "async",
        width: "1000",
        height: "1241",
      });
      img.addEventListener("error", () => {
        media.innerHTML = PHOTO_ICON;
      });

      const badge = el("span", { class: "ph-zoom-badge", "aria-hidden": "true" });
      badge.innerHTML = ZOOM_ICON;

      picture.append(sourceAvif, sourceWebp, img);
      media.append(picture, badge);
    } else {
      media.innerHTML = PHOTO_ICON;
    }

    const caption = el("span", { class: "portfolio-caption" }, [
      el("span", { text: item.src ? item.title : `[${item.title}]` }),
      el("span", { text: CATEGORY_LABEL[item.category] }),
    ]);

    let content = [media, caption];
    if (item.src) {
      const trigger = el("button", {
        class: "portfolio-trigger",
        type: "button",
        "aria-label": `Ver ampliación de ${item.title} (${CATEGORY_LABEL[item.category]})`,
      }, [media, caption]);
      trigger.addEventListener("click", () => {
        if (!portfolioLightbox) portfolioLightbox = createPortfolioLightbox();
        portfolioLightbox.open(i);
      });
      content = [trigger];
    }

    const card = el("li", {
      class: "portfolio-item",
      "data-category": item.category,
    }, content);

    grid.append(card);
  });

  const buttons = $$("[data-portfolio-filters] [data-filter]");
  buttons.forEach((btn) => btn.addEventListener("click", () => {
    const filter = btn.dataset.filter;
    buttons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    $$(".portfolio-item", grid).forEach((it) => {
      it.hidden = filter !== "todo" && it.dataset.category !== filter;
    });
  }));
}

/* ------------------------------------------------------------ servicios */
async function initServices() {
  const grid = $("[data-services-grid]");
  let config;
  try {
    config = await window.acConfig;
  } catch {
    grid.innerHTML = '<p class="services-loading">No pudimos cargar los servicios. Recarga la página.</p>';
    return;
  }

  grid.replaceChildren(...config.categories.map((cat, i) => {
    const items = config.services.filter((s) => s.category === cat.id);
    const button = el("a", { class: "btn btn-outline btn-block", href: "#agendar", "data-book-category": cat.id, text: `Agendar ${cat.name}` });
    const cardChildren = [
      el("header", { class: "service-card-head" }, [
        el("h3", { class: "service-card-title", text: cat.name }),
        el("span", { class: "service-card-num", text: String(i + 1).padStart(2, "0") }),
      ]),
    ];
    if (cat.id === "combos") {
      cardChildren.push(
        el("p", {
          class: "service-card-sub",
          text: "Elige qué servicio de uñas, cejas o pestañas incluir en tu combinación al agendar.",
        })
      );
    }
    cardChildren.push(
      el("ul", { class: "service-list" }, items.map((s) =>
        el("li", {}, [el("span", { text: s.name }), el("span", { text: s.price_label || s.discount_label || "" })])
      )),
      button,
    );
    return el("article", { class: "service-card" }, cardChildren);
  }));

  // WhatsApp del pie de página
  $$("[data-whatsapp-link]").forEach((a) => { a.href = `https://wa.me/${config.whatsapp}`; });

  initBrand(config);
}

/* ------------------------------------------------------------- marca */
function initBrand(config) {
  if (!config || !config.studio) return;
  const studio = config.studio;
  const specialist = studio.specialist || {};
  const firstName = (specialist.name || "").split(" ")[0] || "";
  const brandName = studio.short_name || studio.name;

  if (brandName) $$("[data-brand-name]").forEach((el) => { el.textContent = brandName; });
  if (studio.name) $$("[data-brand-full-name]").forEach((el) => { el.textContent = studio.name; });
  if (studio.tagline) $$("[data-brand-tag]").forEach((el) => { el.textContent = studio.tagline; });
  if (specialist.name) $$("[data-specialist-name]").forEach((el) => { el.textContent = specialist.name; });
  if (firstName) $$("[data-specialist-first]").forEach((el) => { el.textContent = firstName; });
  if (specialist.bio) $$("[data-specialist-bio]").forEach((el) => { el.textContent = specialist.bio; });
  if (specialist.quote) {
    $$("[data-specialist-quote]").forEach((el) => { el.textContent = `“${specialist.quote}”`; });
  }
  if (studio.neighborhood) $$("[data-studio-neighborhood]").forEach((el) => { el.textContent = studio.neighborhood; });
  if (studio.city) $$("[data-studio-city]").forEach((el) => { el.textContent = studio.city; });
  if (studio.phone_display) $$("[data-phone-display]").forEach((el) => { el.textContent = studio.phone_display; });
  if (studio.social?.instagram_url) {
    $$("[data-social-instagram]").forEach((el) => { el.href = studio.social.instagram_url; });
  }
  if (studio.social?.tiktok_url) {
    $$("[data-social-tiktok]").forEach((el) => { el.href = studio.social.tiktok_url; });
  }
  if (studio.maps_url) {
    $$("[data-maps-link]").forEach((el) => { el.href = studio.maps_url; });
  }
  if (studio.waze_url) {
    $$("[data-waze-link]").forEach((el) => { el.href = studio.waze_url; });
  }
}

/*  barra flotante móvil */
function initStickyBookingBar() {
  const bar = $("[data-mobile-sticky-bar]");
  const bookingSection = document.getElementById("agendar");
  const heroSection = document.getElementById("inicio");
  if (!bar || !bookingSection) return;

  let isBookingVisible = false;
  let isHeroVisible = true;

  const update = () => {
    const shouldHide = isBookingVisible || isHeroVisible;
    bar.classList.toggle("is-hidden", shouldHide);
  };

  if ("IntersectionObserver" in window) {
    const bookingObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          isBookingVisible = e.isIntersecting;
          update();
        });
      },
      { threshold: 0.08 }
    );

    const heroObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          isHeroVisible = e.isIntersecting;
          update();
        });
      },
      { threshold: 0.3 }
    );

    bookingObserver.observe(bookingSection);
    if (heroSection) heroObserver.observe(heroSection);
  } else {
    let ticking = false;
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const rect = bookingSection.getBoundingClientRect();
        const inBooking = rect.top < window.innerHeight && rect.bottom > 0;
        bar.classList.toggle("is-hidden", inBooking || window.scrollY < 120);
      });
    }, { passive: true });
  }
}

/*  mapa interactivo (tiles OSM con pin fijo a la coordenada) */
function latLonToWorld(lat, lon, zoom) {
  const scale = 256 * (2 ** zoom);
  const x = ((lon + 180) / 360) * scale;
  const rad = (lat * Math.PI) / 180;
  const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + rad / 2)) / (2 * Math.PI)) * scale;
  return { x, y };
}

function initInteractiveMap() {
  const container = $("[data-map]");
  if (!container) return;

  const stage = $("[data-map-stage]", container);
  const tilesLayer = $("[data-map-tiles]", container);
  const pin = $("[data-map-pin]", container);
  const zoomInBtn = $('[data-map-zoom="in"]', container);
  const zoomOutBtn = $('[data-map-zoom="out"]', container);
  const centerBtn = $("[data-map-center]", container);

  const pinLat = Number(container.dataset.lat);
  const pinLon = Number(container.dataset.lon);
  const defaultZoom = Number(container.dataset.zoom) || 17;
  const MIN_ZOOM = 14;
  const MAX_ZOOM = 19;
  const TILE_SIZE = 256;

  if (!Number.isFinite(pinLat) || !Number.isFinite(pinLon)) return;

  let zoom = defaultZoom;
  let center = latLonToWorld(pinLat, pinLon, zoom);
  let loaded = false;
  const tileCache = new Map();

  function render() {
    if (!loaded) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;

    const worldSize = TILE_SIZE * (2 ** zoom);
    center.y = Math.max(0, Math.min(worldSize, center.y));

    const vx = center.x - width / 2;
    const vy = center.y - height / 2;
    const numTiles = 2 ** zoom;

    const txMin = Math.floor(vx / TILE_SIZE) - 1;
    const txMax = Math.floor((vx + width) / TILE_SIZE) + 1;
    const tyMin = Math.max(0, Math.floor(vy / TILE_SIZE) - 1);
    const tyMax = Math.min(numTiles - 1, Math.floor((vy + height) / TILE_SIZE) + 1);

    const visibleKeys = new Set();

    for (let ty = tyMin; ty <= tyMax; ty++) {
      for (let tx = txMin; tx <= txMax; tx++) {
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        const key = `${zoom}/${tx}/${ty}`;
        visibleKeys.add(key);

        let img = tileCache.get(key);
        if (!img) {
          img = document.createElement("img");
          img.className = "map-tile";
          img.alt = "";
          img.width = TILE_SIZE;
          img.height = TILE_SIZE;
          img.draggable = false;
          img.decoding = "async";
          img.referrerPolicy = "strict-origin-when-cross-origin";
          img.src = `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`;
          tileCache.set(key, img);
          tilesLayer.append(img);
        }
        img.style.transform = `translate3d(${Math.round(tx * TILE_SIZE - vx)}px, ${Math.round(ty * TILE_SIZE - vy)}px, 0)`;
      }
    }

    for (const [key, img] of tileCache) {
      if (!visibleKeys.has(key)) {
        img.remove();
        tileCache.delete(key);
      }
    }

    const pinWorld = latLonToWorld(pinLat, pinLon, zoom);
    pin.style.transform = `translate3d(${pinWorld.x - vx}px, ${pinWorld.y - vy}px, 0)`;

    if (zoomInBtn) zoomInBtn.disabled = zoom >= MAX_ZOOM;
    if (zoomOutBtn) zoomOutBtn.disabled = zoom <= MIN_ZOOM;
  }

  function setZoom(nextZoom, anchorX, anchorY) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    if (clamped === zoom) return;
    const factor = 2 ** (clamped - zoom);
    if (anchorX !== undefined && anchorY !== undefined) {
      const dx = anchorX - stage.clientWidth / 2;
      const dy = anchorY - stage.clientHeight / 2;
      center.x = (center.x + dx) * factor - dx;
      center.y = (center.y + dy) * factor - dy;
    } else {
      center.x *= factor;
      center.y *= factor;
    }
    zoom = clamped;
    render();
  }

  if (zoomInBtn) zoomInBtn.addEventListener("click", () => setZoom(zoom + 1));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => setZoom(zoom - 1));
  if (centerBtn) {
    centerBtn.addEventListener("click", () => {
      zoom = defaultZoom;
      center = latLonToWorld(pinLat, pinLon, zoom);
      render();
    });
  }

  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let startCenterX = 0;
  let startCenterY = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.target.closest("a, button")) return;
    dragging = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    startCenterX = center.x;
    startCenterY = center.y;
    stage.setPointerCapture(pointerId);
    stage.classList.add("is-dragging");
  });

  stage.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    center.x = startCenterX - (e.clientX - startX);
    center.y = startCenterY - (e.clientY - startY);
    render();
  });

  const endDrag = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    stage.classList.remove("is-dragging");
    if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
  };

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  stage.addEventListener("dblclick", (e) => {
    if (e.target.closest("a, button")) return;
    const rect = stage.getBoundingClientRect();
    setZoom(zoom + 1, e.clientX - rect.left, e.clientY - rect.top);
  });

  const start = () => {
    if (loaded) return;
    loaded = true;
    render();
  };

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => render()).observe(stage);
  } else {
    window.addEventListener("resize", render, { passive: true });
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        start();
        observer.disconnect();
      }
    }, { rootMargin: "400px 0px" });
    observer.observe(container);
  } else {
    start();
  }
}

/*  fuentes / css diferido */
function initAsyncStylesheets() {
  const switchMedia = (link) => {
    if (link && link.media !== "all") link.media = "all";
  };
  document.querySelectorAll("link[data-async-css]").forEach((link) => {
    link.addEventListener("load", () => switchMedia(link));
    if (link.sheet) switchMedia(link);
    setTimeout(() => switchMedia(link), 1500);
  });
}

initAsyncStylesheets();

document.addEventListener("DOMContentLoaded", () => {
  initNav();
  initPortfolio();
  initServices();
  initStickyBookingBar();
  initInteractiveMap();
  $$("[data-year]").forEach((n) => { n.textContent = new Date().getFullYear(); });
});
