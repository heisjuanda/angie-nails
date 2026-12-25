import json
from datetime import timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus

# Carga de configuración centralizada de la marca / estudio
_CONFIG_PATH = Path(__file__).resolve().parent.parent / "site_config.json"
if not _CONFIG_PATH.exists():
    _CONFIG_PATH = Path("site_config.json")

try:
    with open(_CONFIG_PATH, "r", encoding="utf-8") as _f:
        _SITE_DATA = json.load(_f)
except Exception:
    _SITE_DATA = {}

_DEFAULT_STUDIO = {
    "name": "AC Luxury Aesthetics",
    "short_name": "Luxury Aesthetics",
    "manifest_short_name": "Luxury AC",
    "tagline": "Uñas · Cejas · Pestañas",
    "brand_description": "Estudio privado de belleza en La Flora, Norte de Cali. Especialistas en uñas semipermanentes, acrílicas, polygel, lifting de pestañas y diseño de cejas con cita previa.",
    "phone_display": "+57 324 596 7079",
    "whatsapp": "573245967079",
    "city": "Cali",
    "neighborhood": "La Flora",
    "address": "Av 3bn #56-00, Urb. La Flora, Cali, Valle del Cauca",
    "reference": "Av 3bn #56-00, Urb. La Flora, Cali, Valle del Cauca",
    "maps_url": "https://maps.google.com/?q=3.486833,-76.513833",
    "waze_url": "https://waze.com/ul?ll=3.486833,-76.513833&navigate=yes",
    "social": {
        "instagram_handle": "@lashes_nails_a.c",
        "instagram_url": "https://www.instagram.com/lashes_nails_a.c/",
        "tiktok_handle": "@angelica.castrillon_",
        "tiktok_url": "https://www.tiktok.com/@angelica.castrillon_",
    },
    "specialist": {
        "name": "Angélica Castrillón",
        "title": "Master Nail Artist & Beauty Specialist",
        "bio": "Especialista certificada en estética de uñas y mirada con más de 5 años de experiencia, brindando atención personalizada y acabados de salón de alta duración.",
        "quote": "Manos y mirada que enamoran.",
    },
    "booking": {
        "code_prefix": "AC-",
        "currency": "COP",
        "admin_mfa_issuer": "AC Luxury Aesthetics",
        "admin_mfa_account": "angie",
    },
}

def _merge_studio(override: dict) -> dict:
    merged = {**_DEFAULT_STUDIO, **(override or {})}
    for key in ("social", "specialist", "booking"):
        if isinstance((override or {}).get(key), dict):
            merged[key] = {**_DEFAULT_STUDIO[key], **override[key]}
    return merged


STUDIO = _merge_studio(_SITE_DATA.get("studio", {}))

# Horario laboral (hora de Colombia, formato 24 h).
HORA_INICIO_X = "08:00"
HORA_FIN_X = "18:00"

WHATSAPP = STUDIO.get("whatsapp", "573245967079")

# Ubicación del estudio (Semi-privado: la dirección exacta se inyecta desde ESTUDIO_DIRECCION
# en el entorno y se revela sólo tras reservar; por defecto usa la referencia pública del sector).
ESTUDIO_BARRIO = f"{STUDIO.get('neighborhood', 'La Flora')}, {STUDIO.get('city', 'Cali')}"
ESTUDIO_REFERENCIA = STUDIO.get("reference", "Av 3bn #56-00, Urb. La Flora, Cali, Valle del Cauca")
ESTUDIO_DIRECCION = STUDIO.get("address", "Av 3bn #56-00, Urb. La Flora, Cali, Valle del Cauca")
ESTUDIO_MAPS_URL = STUDIO.get("maps_url", "https://maps.google.com/?q=3.486833,-76.513833")
ESTUDIO_WAZE_URL = STUDIO.get("waze_url", "https://waze.com/ul?ll=3.486833,-76.513833&navigate=yes")
CODE_PREFIX = STUDIO.get("booking", {}).get("code_prefix", "AC-")
CODE_SUFFIX_LEN = 5
DAY_MINUTES = 24 * 60
MIN_COMBO_DURATION_MIN = 30


def maps_url_for(address: str, neighborhood: str | None = None) -> str:
    clean = address.strip()
    if clean in (STUDIO.get("address"), STUDIO.get("reference")):
        configured_maps = STUDIO.get("maps_url")
        if configured_maps:
            return configured_maps
    barrio = (ESTUDIO_BARRIO if neighborhood is None else neighborhood).strip()
    query = quote_plus(f"{clean} {barrio}".strip())
    return f"https://maps.google.com/?q={query}"


def set_studio_address(address: str) -> None:
    global ESTUDIO_DIRECCION, ESTUDIO_MAPS_URL
    clean = " ".join(str(address or "").split())
    if not clean:
        return
    ESTUDIO_DIRECCION = clean
    ESTUDIO_MAPS_URL = maps_url_for(clean)

# Servicios

CATEGORIES = [
    {"id": "combos", "name": "Combos"},
    {"id": "unas", "name": "Uñas"},
    {"id": "cejas", "name": "Cejas"},
    {"id": "pestanas", "name": "Pestañas"},
]

SERVICES = [
    {"id": "semipermanente", "category": "unas", "name": "Semipermanente", "price": 70000, "duration": 60},
    {"id": "acrilicas", "category": "unas", "name": "Uñas acrílicas", "price": 150000, "duration": 150},
    {"id": "polygel", "category": "unas", "name": "Polygel", "price": 170000, "duration": 150},
    {"id": "nail-art", "category": "unas", "name": "Nail art / diseño", "price": 65000, "duration": 60},
    {"id": "diseno-cejas", "category": "cejas", "name": "Diseño de cejas", "price": 30000, "duration": 30},
    {"id": "henna", "category": "cejas", "name": "Henna", "price": 40000, "duration": 40},
    {"id": "laminado-cejas", "category": "cejas", "name": "Laminado de cejas", "price": 75000, "duration": 60},
    {"id": "lifting", "category": "pestanas", "name": "Lifting de pestañas", "price": 90000, "duration": 60},
    {"id": "pelo-a-pelo", "category": "pestanas", "name": "Extensiones pelo a pelo", "price": 120000, "duration": 120},
    {"id": "volumen", "category": "pestanas", "name": "Volumen", "price": 160000, "duration": 160},
]

_SERVICES_BY_CATEGORY: dict[str, list[dict]] = {}
for _s in SERVICES:
    _SERVICES_BY_CATEGORY.setdefault(_s["category"], []).append(_s)


def compute_combo_metrics(bundle: dict, sub_services: list[dict]) -> tuple[int | None, int]:
    """Suma precios y duraciones de los sub-servicios elegidos y resta discount_cop y duration_saved_min."""
    saved_min = int(bundle.get("duration_saved_min") or 0)
    total_duration = sum(int(s["duration"]) for s in sub_services) - saved_min
    duration = max(MIN_COMBO_DURATION_MIN, total_duration)

    if not sub_services or any(s.get("price") is None for s in sub_services):
        price = None
    else:
        discount = int(bundle.get("discount_cop") or 0)
        price = max(0, sum(int(s["price"]) for s in sub_services) - discount)

    return price, duration


def _build_bundle(b: dict) -> dict:
    default_subs = []
    for cat in b["components"]:
        cat_items = _SERVICES_BY_CATEGORY.get(cat, [])
        if cat_items:
            default_subs.append(cat_items[0])
    _, duration = compute_combo_metrics(b, default_subs)
    return {**b, "price": None, "duration": duration}


BUNDLES = [
    _build_bundle({
        "id": "combo-unas-cejas",
        "category": "combos",
        "name": "Combo Uñas + Cejas",
        "components": ["unas", "cejas"],
        "discount_cop": 10000,
        "duration_saved_min": 15,
    }),
    _build_bundle({
        "id": "combo-unas-pestanas",
        "category": "combos",
        "name": "Combo Uñas + Pestañas",
        "components": ["unas", "pestanas"],
        "discount_cop": 20000,
        "duration_saved_min": 30,
    }),
    _build_bundle({
        "id": "combo-cejas-pestanas",
        "category": "combos",
        "name": "Combo Cejas + Pestañas",
        "components": ["cejas", "pestanas"],
        "discount_cop": 15000,
        "duration_saved_min": 25,
    }),
    _build_bundle({
        "id": "combo-triple",
        "category": "combos",
        "name": "Combo Triple",
        "components": ["unas", "cejas", "pestanas"],
        "discount_cop": 30000,
        "duration_saved_min": 45,
    }),
]

ALL_SERVICES = BUNDLES + SERVICES
SERVICES_BY_ID = {s["id"]: s for s in ALL_SERVICES}


def resolve_service(raw_service_id: str, combo_selections=None, *, allow_bare_combo: bool = False) -> dict | None:
    """Resuelve un servicio individual o un combo con sus sub-servicios seleccionados."""
    if not isinstance(raw_service_id, str) or not raw_service_id.strip():
        return None
    base_id, sep, suffix = raw_service_id.strip().partition(":")
    base = SERVICES_BY_ID.get(base_id)
    if not base:
        return None

    components = base.get("components")
    if not components:
        if sep or combo_selections is not None:
            return None
        return {**base, "base_id": base["id"], "sub_services": []}

    suffix_parts: list[str] | None = None
    if sep:
        suffix_parts = [p.strip() for p in suffix.split("+")]

    selection_parts: list[str] | None = None
    if combo_selections is not None:
        if isinstance(combo_selections, dict):
            if any(k not in components for k in combo_selections):
                return None
            selection_parts = [str(combo_selections.get(cat) or "").strip() for cat in components]
        elif isinstance(combo_selections, (list, tuple)):
            selection_parts = [str(x or "").strip() for x in combo_selections]
        else:
            return None

    if suffix_parts is not None and selection_parts is not None:
        if suffix_parts != selection_parts:
            return None
        parts = suffix_parts
    elif suffix_parts is not None:
        parts = suffix_parts
    else:
        parts = selection_parts

    if parts is None:
        if allow_bare_combo:
            return {**base, "base_id": base["id"], "sub_services": []}
        return None

    if len(parts) != len(components) or any(not p for p in parts):
        return None

    chosen: list[dict] = []
    for cat, sub_id in zip(components, parts):
        sub = SERVICES_BY_ID.get(sub_id)
        if not sub or sub.get("category") != cat or sub.get("components"):
            return None
        chosen.append(sub)

    price, duration = compute_combo_metrics(base, chosen)
    sub_ids = [s["id"] for s in chosen]
    sub_names = " + ".join(s["name"] for s in chosen)
    return {
        **base,
        "id": f"{base['id']}:{'+'.join(sub_ids)}",
        "base_id": base["id"],
        "name": f"{base['name']} ({sub_names})",
        "price": price,
        "duration": duration,
        "sub_services": sub_ids,
    }

TZ_OFFSET_HOURS = -5
TZ = timezone(timedelta(hours=TZ_OFFSET_HOURS), "America/Bogota")

# Franjas de trabajo por día de la semana (0 = lunes ... 6 = domingo).
BUSINESS_HOURS: dict[int, list[tuple[str, str]]] = {
    0: [(HORA_INICIO_X, HORA_FIN_X)],
    1: [(HORA_INICIO_X, HORA_FIN_X)],
    2: [(HORA_INICIO_X, HORA_FIN_X)],
    3: [(HORA_INICIO_X, HORA_FIN_X)],
    4: [(HORA_INICIO_X, HORA_FIN_X)],
    5: [(HORA_INICIO_X, HORA_FIN_X)],
    6: [],  # domingo: sin agenda
}

# Cada cuántos minutos se ofrece un horario de inicio.
SLOT_STEP_MIN = 30

# Anticipación mínima para reservar, en horas.
MIN_NOTICE_HOURS = 1

# Hasta cuántos días hacia adelante se puede reservar.
BOOKING_WINDOW_DAYS = 60

# Una cita "pendiente" que Angélica no confirma se libera después de estas horas
# (o apenas llegue la hora de inicio de la cita, lo que ocurra primero).
PENDING_TTL_HOURS = 24

# Citas y bloqueos con fecha de la cita más vieja que estos días se borran de
# forma permanente al crear una reserva (privacidad: ya no sirven en el panel,
# que consulta hasta 120 días). Borrado duro e irreversible.
RETENTION_DAYS = 120

# Horizonte máximo para consultas, ediciones y bloqueos en el panel admin.
ADMIN_MAX_RANGE_DAYS = 120
BLOCK_REASON_MAX_LEN = 120

# Una cita activa por teléfono y fecha. Un día tiene 4 huecos, así que con este tope
# llenarlo exige cuatro teléfonos distintos. También evita el absurdo de cuatro citas el
# mismo día; los combos son la salida para quien quiere varios servicios en una visita.
MAX_ACTIVE_PER_PHONE_DAY = 1

# Reservas creadas por teléfono en 24 h, con ventana móvil. Cubre el crear-y-cancelar
# rápido, que no activa ninguna de las reglas de estado.
MAX_PER_PHONE_DAY = 8

# Reservas creadas por IP en 1 h. Va holgado a propósito: en Colombia hay CGNAT y un hogar
# comparte IP. Frena al script, no a la familia.
MAX_PER_IP_HOUR = 20
