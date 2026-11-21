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

function initPortfolio() {
  const grid = $("[data-portfolio-grid]");
  PORTFOLIO.forEach((item, i) => {
    const media = el("div", { class: `ph tone-${(i % 4) + 1}` });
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

      picture.append(sourceAvif, sourceWebp, img);
      media.append(picture);
    } else {
      media.innerHTML = PHOTO_ICON;
    }
    grid.append(el("li", { class: "portfolio-item", "data-category": item.category }, [
      media,
      el("p", { class: "portfolio-caption" }, [
        el("span", { text: item.src ? item.title : `[${item.title}]` }),
        el("span", { text: CATEGORY_LABEL[item.category] }),
      ]),
    ]));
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
        el("li", {}, [el("span", { text: s.name }), el("span", { text: s.price_label })])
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

  $$("[data-brand-name]").forEach((el) => { el.textContent = brandName; });
  $$("[data-brand-full-name]").forEach((el) => { el.textContent = studio.name; });
  $$("[data-brand-tag]").forEach((el) => { el.textContent = studio.tagline; });
  $$("[data-specialist-name]").forEach((el) => { el.textContent = specialist.name; });
  $$("[data-specialist-first]").forEach((el) => { el.textContent = firstName; });
  $$("[data-specialist-bio]").forEach((el) => { el.textContent = specialist.bio; });
  if (specialist.quote) {
    $$("[data-specialist-quote]").forEach((el) => { el.textContent = `“${specialist.quote}”`; });
  }
  $$("[data-studio-neighborhood]").forEach((el) => { el.textContent = studio.neighborhood; });
  $$("[data-studio-city]").forEach((el) => { el.textContent = studio.city; });
  $$("[data-phone-display]").forEach((el) => { el.textContent = studio.phone_display; });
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

/*  mapa diferido */
function initLazyMap() {
  const iframe = document.querySelector(".map-container iframe[data-src]");
  if (!iframe) return;

  const loadIframe = () => {
    if (iframe.dataset.src) {
      iframe.src = iframe.dataset.src;
      iframe.removeAttribute("data-src");
    }
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          loadIframe();
          observer.disconnect();
        }
      });
    }, { rootMargin: "400px 0px" });
    observer.observe(iframe);
  } else {
    loadIframe();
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
  initLazyMap();
  $$("[data-year]").forEach((n) => { n.textContent = new Date().getFullYear(); });
});
