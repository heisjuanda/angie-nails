import asyncio
from datetime import timedelta
import re
import time
import urllib.parse

import pytest

import auth
import availability
import config
import messages
import mfa
from helpers import booking_payload

_CODE_RE = rf"{re.escape(config.CODE_PREFIX)}[A-Z0-9]{{{config.CODE_SUFFIX_LEN}}}"

pytestmark = pytest.mark.e2e

sync_api = pytest.importorskip("playwright.sync_api")
MOBILE = {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True, "device_scale_factor": 2}
DESKTOP = {"viewport": {"width": 1366, "height": 900}}


@pytest.fixture(scope="session")
def browser():
    with sync_api.sync_playwright() as p:
        try:
            b = p.chromium.launch(channel="msedge")
        except Exception:
            try:
                b = p.chromium.launch()
            except Exception as e:  # pragma: no cover
                pytest.skip(f"Navegador Chromium/Edge no disponible: {e}")
        yield b
        b.close()


class Page:
    def __init__(self, browser, base_url, **ctx):
        self.context = browser.new_context(base_url=base_url, **ctx)
        self.page = self.context.new_page()
        # Se cortan aquí para que los tests no dependan de la red externa.
        self.page.route("https://fonts.googleapis.com/**", lambda route: route.abort())
        self.page.route("https://fonts.gstatic.com/**", lambda route: route.abort())
        self.errors: list[str] = []
        self.http_errors: list[str] = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", self._on_console)
        self.page.on("response", lambda r: r.status >= 400 and self.http_errors.append(f"{r.status} {r.url}"))

    def _on_console(self, msg):
        if msg.type == "error" and not msg.text.startswith("Failed to load resource"):
            self.errors.append(msg.text)

    def close(self):
        self.context.close()


@pytest.fixture
def mobile(browser, server):
    p = Page(browser, server.base_url, **MOBILE)
    yield p
    p.close()


@pytest.fixture
def desktop(browser, server):
    p = Page(browser, server.base_url, **DESKTOP)
    yield p
    p.close()


def open_booking(page):
    page.goto("/", wait_until="load")
    page.locator("#agendar").scroll_into_view_if_needed()
    page.wait_for_selector(".service-option")


def pick(page, day, time, service_name):
    opt = page.locator("label.service-option", has_text=service_name)
    if not opt.is_visible():
        for tab in page.locator(".service-cat-btn").all():
            tab.click()
            if opt.is_visible():
                break
    opt.click()
    page.wait_for_selector(".time-btn")
    label = messages.format_date_es(day)
    for _ in range(6):
        btn = page.locator(f".date-btn[aria-label^='{label}']")
        if btn.count():
            btn.click()
            break
        page.click("[data-date-next]")
    else:
        pytest.fail(f"No se encontró el día {label} en el calendario")
    page.locator(f".time-btn[aria-label='{messages.format_time_es(time)}']").click()


def fill_customer(page, name="Clienta Navegador", phone="311 222 3344"):
    page.fill("input[name=name]", name)
    page.fill("input[name=phone]", phone)


def wait_js(page, expression: str, timeout: float = 20):
    """Como wait_for_function, pero sin eval: la CSP del sitio lo bloquea (a propósito)."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        if page.evaluate(expression):
            return
        page.wait_for_timeout(200)
    pytest.fail(f"Timeout esperando: {expression}")


def wait_turnstile(page):
    wait_js(page, "document.querySelector('[name=cf-turnstile-response]')?.value?.length > 0")


def admin_login(page, password, totp_secret=None):
    page.goto("/admin/", wait_until="load")
    page.fill("input[name=password]", password)
    page.click("[data-login-form] button[type=submit]")
    if totp_secret:
        page.wait_for_selector("[data-mfa-field]:not([hidden])")
        page.fill("input[name=code]", mfa.current_code(totp_secret))
        page.click("[data-login-form] button[type=submit]")
    page.wait_for_selector("[data-view=app]:not([hidden])")


# Un número por clienta, para que el enlace de WhatsApp del panel sea comprobable.
PHONES = {"Paola Ríos": "300 111 0001", "Camila Díaz": "300 111 0002"}


#  clienta

def test_customer_books_from_phone(mobile, server, free_day):
    page = mobile.page
    open_booking(page)
    pick(page, free_day, "08:00", "Semipermanente")
    fill_customer(page)
    assert page.text_content("[data-sum=service]") == "Semipermanente"
    assert page.text_content("[data-sum=time]") == "8:00 a. m."
    wait_turnstile(page)
    page.click("[data-submit]")
    page.wait_for_selector("[data-success]:not([hidden])")

    code = page.text_content("[data-success-code]")
    assert re.fullmatch(_CODE_RE, code)
    href = page.get_attribute("[data-success-link]", "href")
    assert href.startswith("https://wa.me/") and code in href

    # Enlace a Google Calendar con el origen actual para /cuidados/
    assert page.locator("[data-success-gcal]").is_visible()
    gcal_href = page.get_attribute("[data-success-gcal]", "href")
    assert gcal_href.startswith("https://calendar.google.com/calendar/render?")
    gcal_qs = urllib.parse.parse_qs(urllib.parse.urlparse(gcal_href).query)
    gcal_details = gcal_qs["details"][0]
    assert code in gcal_details
    assert "Semipermanente" in gcal_details
    assert f"{server.base_url}/cuidados/" in gcal_details
    assert "angienails.com" not in gcal_details

    # Tarjeta de ubicación y enlaces de navegación
    assert page.locator("[data-success-location]").is_visible()
    assert page.text_content("[data-success-address]") == config.ESTUDIO_DIRECCION
    assert config.ESTUDIO_BARRIO in page.text_content("[data-success-ref]")
    assert page.get_attribute("[data-success-maps]", "href") == config.ESTUDIO_MAPS_URL
    assert page.get_attribute("[data-success-waze]", "href") == config.ESTUDIO_WAZE_URL

    # Botón de copiar código de cita
    page.click("[data-copy-code]")
    assert page.text_content("[data-copy-status]") == "¡Copiado!"
    assert "is-copied" in (page.get_attribute("[data-copy-code]", "class") or "")

    row = server.sql(f"SELECT customer_name, phone, status FROM bookings WHERE code = '{code}'")[0]
    assert row == {"customer_name": "Clienta Navegador", "phone": "573112223344", "status": "pending"}
    assert mobile.errors == [] and mobile.http_errors == []
    # Con la verificación funcionando no debe aparecer ningún aviso.
    assert page.locator("[data-ts-notice]").is_hidden()


def test_booking_says_so_when_turnstile_script_is_blocked(mobile, server, free_day):
    """Un adblocker que corta el script de Cloudflare no puede dejar el botón muerto."""
    page = mobile.page
    page.route("https://challenges.cloudflare.com/**", lambda route: route.abort())
    open_booking(page)
    pick(page, free_day, "08:00", "Semipermanente")
    fill_customer(page)

    # 1. El fallo se anuncia en vez de dejar el formulario en silencio.
    notice = page.locator("[data-ts-notice]")
    notice.wait_for(state="visible", timeout=25_000)
    assert "bloqueó" in page.text_content("[data-ts-notice-text]")
    assert page.locator("[data-ts-retry]").is_visible()

    # 2. Hay salida: WhatsApp con el resumen ya escrito y los datos que la clienta llenó.
    href = page.get_attribute("[data-ts-whatsapp]", "href")
    assert href.startswith("https://wa.me/")
    resumen = urllib.parse.unquote(urllib.parse.parse_qs(urllib.parse.urlparse(href).query)["text"][0])
    assert "Semipermanente" in resumen

    # 3. El submit explica, y no se crea ninguna cita: el servidor sigue exigiendo Turnstile.
    before = server.sql("SELECT COUNT(*) AS n FROM bookings")[0]["n"]
    page.click("[data-submit]")
    msg = page.locator("[data-form-message]")
    msg.wait_for(state="visible")
    assert "bloqueó" in msg.text_content()
    assert server.sql("SELECT COUNT(*) AS n FROM bookings")[0]["n"] == before

    # 4. Reintentar vuelve a intentarlo de verdad (y avisa de nuevo si sigue sin funcionar).
    page.click("[data-ts-retry]")
    notice.wait_for(state="visible", timeout=25_000)
    assert page.locator("[data-ts-whatsapp]").is_visible()


def test_booking_again_rotates_the_key(mobile, server, free_day):
    page = mobile.page
    open_booking(page)
    # Consulta Polygel primero para poblar su caché de disponibilidad con las 08:00 libres.
    pick(page, free_day, "08:00", "Polygel")
    page.click("[data-edit-step='1']")
    pick(page, free_day, "08:00", "Semipermanente")
    fill_customer(page)
    wait_turnstile(page)
    page.click("[data-submit]")
    page.wait_for_selector("[data-success]:not([hidden])")
    first = page.text_content("[data-success-code]")

    page.click("[data-new-booking]")
    page.wait_for_selector("[data-success]", state="hidden")
    pick(page, free_day, "11:00", "Polygel")
    # El cupo de las 08:00 ocupado por Semipermanente no debe seguir libre en la caché de Polygel.
    assert page.locator(".time-btn[aria-label='8:00 a. m., no disponible']").count() == 1
    fill_customer(page, phone="322 555 6677")
    wait_turnstile(page)
    page.click("[data-submit]")
    page.wait_for_selector("[data-success]:not([hidden])")
    second = page.text_content("[data-success-code]")

    assert re.fullmatch(_CODE_RE, first)
    assert re.fullmatch(_CODE_RE, second)
    assert first != second
    rows = server.sql(f"SELECT COUNT(*) AS n FROM bookings WHERE date = '{free_day.isoformat()}'")
    assert rows[0]["n"] == 2
    assert page.locator("[data-ts-notice]").is_hidden()


def test_form_errors_are_shown_without_calling_api(mobile):
    page = mobile.page
    open_booking(page)
    requests = []
    page.on("request", lambda r: "/api/bookings" in r.url and requests.append(r))
    page.click("[data-submit]")
    visible = page.locator(".field-error:not([hidden])")
    assert visible.count() >= 4
    page.fill("input[name=phone]", "123")
    page.click("[data-submit]")
    assert "celular válido" in page.text_content("[data-error=phone]")
    assert requests == []


def test_slot_taken_meanwhile_shows_message_and_refreshes(desktop, server, free_day):
    page = desktop.page
    open_booking(page)
    pick(page, free_day, "10:00", "Polygel")
    fill_customer(page)
    wait_turnstile(page)

    import httpx
    # Timeout explícito: el default de httpx (5 s) es corto bajo
    # carga (navegador + wrangler dev + D1) y el POST se va a
    # ReadTimeout de vez en cuando.
    r = httpx.post(
        f"{server.base_url}/api/bookings",
        json=booking_payload(free_day, "10:00", service="polygel"),
        timeout=30,
    )
    assert r.status_code == 201

    page.click("[data-submit]")
    msg = page.locator("[data-form-message]")
    msg.wait_for(state="visible")
    assert "ya no está disponible" in msg.text_content()
    page.wait_for_selector(".time-btn[aria-label='10:00 a. m., no disponible']")
    assert page.text_content("[data-sum=time]") == "—"
    assert desktop.errors == []
    assert [e.split()[0] for e in desktop.http_errors] == ["409"]


def test_combo_books_end_to_end_without_frontend_changes(desktop, mobile, server, free_day):
    page = desktop.page
    page.goto("/", wait_until="load")

    card = page.locator(".service-card", has_text="Combos")
    card.wait_for()
    assert card.locator(".service-list li").count() == len(config.BUNDLES)
    assert card.locator(".service-card-sub").is_visible()
    # Los combos se ofrecen primero: es lo que más se vende.
    assert "Combos" in page.locator(".service-card").first.text_content()

    # En desktop: elegir un combo, marcar un sub-servicio y cambiar a otro combo no debe filtrar claves viejas
    page.locator("#agendar").scroll_into_view_if_needed()
    page.locator("label.service-option", has_text="Combo Uñas + Pestañas").click()
    builder = page.locator("[data-combo-builder]")
    builder.wait_for(state="visible")
    builder.locator(".combo-chip[data-combo-sub='lifting']").click()

    page.locator("label.service-option", has_text="Combo Uñas + Cejas").click()
    assert "0 de 2 elegidos" in builder.text_content()

    builder.locator(".combo-chip[data-combo-sub='acrilicas']").click()
    assert "1 de 2 elegidos" in builder.text_content()
    builder.locator(".combo-chip[data-combo-sub='laminado-cejas']").click()
    assert "Combinación lista" in builder.text_content()
    assert page.text_content("[data-sum=service]") == "Combo Uñas + Cejas"
    assert page.text_content("[data-sum=service-detail]") == "Uñas acrílicas + Laminado de cejas"

    label = messages.format_date_es(free_day)
    for _ in range(6):
        btn = page.locator(f".date-btn[aria-label^='{label}']")
        if btn.count():
            btn.click()
            break
        page.click("[data-date-next]")
    page.locator(f".time-btn[aria-label='{messages.format_time_es('08:00')}']").click()
    fill_customer(page)

    wait_turnstile(page)
    page.click("[data-submit]")
    page.wait_for_selector("[data-success]:not([hidden])")

    expected_combo = config.resolve_service("combo-unas-cejas:acrilicas+laminado-cejas")
    code = page.text_content("[data-success-code]")
    row = server.sql(f"SELECT service_id, service_name, duration_min FROM bookings WHERE code = '{code}'")[0]
    assert row == {
        "service_id": expected_combo["id"],
        "service_name": expected_combo["name"],
        "duration_min": expected_combo["duration"],
    }
    assert desktop.errors == [] and desktop.http_errors == []

    # En mobile (<=1000px): el Paso 1 se mantiene abierto hasta completar los sub-servicios del combo
    mp = mobile.page
    open_booking(mp)
    mp.locator("label.service-option", has_text="Combo Uñas + Pestañas").click()
    mp.locator("[data-combo-builder]").wait_for(state="visible")
    assert mp.locator("[data-step='1'].is-active").count() == 1
    mp.locator(".combo-chip[data-combo-sub='semipermanente']").click()
    assert mp.locator("[data-step='1'].is-active").count() == 1
    mp.locator(".combo-chip[data-combo-sub='lifting']").click()
    mp.wait_for_selector("[data-step='2'].is-active")
    assert mp.locator("[data-step='1'].is-completed").count() == 1
    assert "Semipermanente + Lifting de pestañas" in mp.text_content("[data-step-meta='1']")
    assert mp.evaluate("document.documentElement.scrollWidth") <= 390
    assert mobile.errors == [] and mobile.http_errors == []


def test_book_category_button_preselects_service(desktop):
    page = desktop.page
    page.goto("/", wait_until="load")
    page.click("[data-book-category=pestanas]")
    wait_js(page, "document.querySelector('[data-sum=service]').textContent !== '—'")
    first_pestanas = next(s["name"] for s in config.SERVICES if s["category"] == "pestanas")
    assert page.text_content("[data-sum=service]") == first_pestanas


@pytest.mark.parametrize("path", ["/", "/cuidados/", "/preguntas-frecuentes/", "/admin/"])
def test_no_horizontal_overflow_on_phone(mobile, path):
    mobile.page.goto(path, wait_until="load")
    mobile.page.wait_for_timeout(500)
    assert mobile.page.evaluate("document.documentElement.scrollWidth") <= 390
    assert mobile.errors == [] and mobile.http_errors == []


def test_cuidados_and_faq_pages_interaction_and_csp(mobile):
    page = mobile.page

    # /cuidados/: cambio de pestañas (cuidados.js + scroll-affordance.js)
    page.goto("/cuidados/#mirada", wait_until="load")
    assert page.locator("#tab-btn-mirada").get_attribute("aria-selected") == "true"
    assert page.locator("#panel-mirada").is_visible()
    assert page.locator("#panel-unas").is_hidden()

    page.click("#tab-btn-retoque")
    assert page.locator("#tab-btn-retoque").get_attribute("aria-selected") == "true"
    assert page.locator("#panel-retoque").is_visible()
    assert page.locator("#panel-mirada").is_hidden()

    # /preguntas-frecuentes/: apertura automática por hash y estilos externos (faq.js + scroll-affordance.js)
    page.goto("/preguntas-frecuentes/#como-agendar", wait_until="load")
    item = page.locator("#como-agendar")
    assert item.get_attribute("open") is not None
    assert mobile.errors == [] and mobile.http_errors == []

    # Si alguien inyecta un <style> inline, la CSP del navegador lo bloquea y el colector lo detecta.
    page.evaluate(
        "() => { const s = document.createElement('style'); s.textContent = '.faq-item { color: red }'; document.head.appendChild(s); }"
    )
    assert any("Content Security Policy" in e for e in mobile.errors)
    mobile.errors.clear()


def test_portfolio_filter(desktop):
    page = desktop.page
    page.goto("/", wait_until="load")
    items = page.locator(".portfolio-item")
    assert items.count() == 8
    assert all(it.get_attribute("role") is None for it in items.all())
    assert page.locator(".portfolio-item > button.portfolio-trigger[type=button]").count() == 8
    page.click("[data-filter=cejas]")
    visible = page.locator(".portfolio-item:visible")
    assert visible.count() == 2
    assert all(v.get_attribute("data-category") == "cejas" for v in visible.all())
    page.click("[data-filter=todo]")
    assert page.locator(".portfolio-item:visible").count() == 8


#  Angélica

def test_admin_wrong_password(desktop):
    page = desktop.page
    page.goto("/admin/", wait_until="load")
    page.fill("input[name=password]", "equivocada")
    page.click("[data-login-form] button[type=submit]")
    err = page.locator("[data-login-error]")
    err.wait_for(state="visible")
    assert "incorrecta" in err.text_content()
    assert page.locator("[data-view=app]").is_hidden()


def test_admin_wrong_mfa_code(desktop, server):
    page = desktop.page
    page.goto("/admin/", wait_until="load")
    page.fill("input[name=password]", server.admin_password)
    page.click("[data-login-form] button[type=submit]")
    page.wait_for_selector("[data-mfa-field]:not([hidden])")
    page.fill("input[name=code]", "000000")
    page.click("[data-login-form] button[type=submit]")
    err = page.locator("[data-login-error]")
    err.wait_for(state="visible")
    assert "incorrecto" in err.text_content()
    assert page.locator("[data-view=app]").is_hidden()
    assert page.locator("[data-mfa-field]:not([hidden])").count() == 1


def test_admin_confirms_and_cancels_bookings(desktop, server, free_day):
    import httpx
    codes = []
    for t, name in (("08:00", "Paola Ríos"), ("11:00", "Camila Díaz")):
        r = httpx.post(f"{server.base_url}/api/bookings",
                       json=booking_payload(free_day, t, name=name, phone=PHONES[name]),
                       timeout=30)
        codes.append(r.json()["code"])

    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    card = page.locator(f".booking-card[data-code='{codes[0]}']")
    card.wait_for()
    assert "Paola Ríos" in card.text_content() and "Pendiente" in card.text_content()

    card.locator("[data-action=confirmed]").click()
    toast = page.locator("[data-toast]")
    toast.wait_for(state="visible")
    assert "confirmada" in toast.text_content()
    assert toast.locator("a").get_attribute("href").startswith("https://wa.me/573001110001")
    page.wait_for_selector(f".booking-card[data-code='{codes[0]}'] .badge-confirmed")

    cancel = page.locator(f".booking-card[data-code='{codes[1]}'] [data-action=cancelled]")
    cancel.click()
    assert "Seguro" in cancel.text_content()
    assert server.sql(f"SELECT status FROM bookings WHERE code = '{codes[1]}'")[0]["status"] == "pending"
    cancel.click()
    page.wait_for_selector(f".booking-card[data-code='{codes[1]}'] .badge-cancelled")
    assert server.sql(f"SELECT status FROM bookings WHERE code = '{codes[1]}'")[0]["status"] == "cancelled"

    page.click("[data-status=confirmed]")
    page.wait_for_selector(f".booking-card[data-code='{codes[0]}'] .badge-confirmed")
    assert page.locator(f".booking-card[data-code='{codes[1]}']").count() == 0
    assert desktop.errors == []


#  Angélica edita citas: horario y servicio

def test_admin_edits_time_and_service(desktop, server, free_day):
    import httpx
    r = httpx.post(
        f"{server.base_url}/api/bookings",
        json=booking_payload(free_day, "08:00", name="Paola Ríos",
                             phone=PHONES["Paola Ríos"]),
        timeout=30)
    assert r.status_code == 201, r.text
    code = r.json()["code"]

    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    card = page.locator(f".booking-card[data-code='{code}']")
    card.wait_for()
    card.locator("[data-action=edit]").click()

    modal = page.locator("[data-edit-modal]")
    modal.wait_for(state="visible")
    # El nombre y el teléfono se muestran, pero no hay campos para cambiarlos.
    assert "Paola Ríos" in modal.text_content()
    assert "300 111 0001" in modal.text_content()
    assert modal.locator("input[name=name], input[name=phone]").count() == 0

    page.select_option("[data-edit-form] select[name=service_id]", "volumen")
    page.select_option("[data-edit-form] select[name=time]", "11:00")
    page.click("[data-edit-form] button[type=submit]")
    modal.wait_for(state="hidden")

    vol_dur = config.SERVICES_BY_ID["volumen"]["duration"]
    row = server.sql(
        f"SELECT service_id, service_name, start_min, end_min, busy_until_min, "
        f"customer_name, phone FROM bookings WHERE code = '{code}'"
    )[0]
    assert row == {
        "service_id": "volumen", "service_name": "Volumen",
        "start_min": 660, "end_min": 660 + vol_dur, "busy_until_min": 660 + vol_dur,
        "customer_name": "Paola Ríos", "phone": "573001110001",
    }

    # La tarjeta ya muestra el nuevo horario y servicio.
    assert "11:00 a. m." in card.text_content()
    assert "Volumen" in card.text_content()

    # El hueco viejo quedó libre y el nuevo ocupado.
    def slot(time):
        res = httpx.get(f"{server.base_url}/api/availability",
                        params={"service": "semipermanente",
                                "from": free_day.isoformat(), "days": 1},
                        timeout=30)
        assert res.status_code == 200
        return {s["time"]: s["available"] for s in res.json()["days"][0]["slots"]}[time]

    assert slot("08:00") is True
    assert slot("11:00") is False
    assert desktop.errors == [] and desktop.http_errors == []


def test_admin_edits_date_and_time(desktop, server, free_day, _day_pool):
    import httpx
    other_day = next(_day_pool)
    r = httpx.post(
        f"{server.base_url}/api/bookings",
        json=booking_payload(free_day, "08:00", name="Paola Ríos",
                             phone=PHONES["Paola Ríos"]),
        timeout=30)
    assert r.status_code == 201, r.text
    code = r.json()["code"]

    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    card = page.locator(f".booking-card[data-code='{code}']")
    card.wait_for()
    card.locator("[data-action=edit]").click()

    modal = page.locator("[data-edit-modal]")
    modal.wait_for(state="visible")

    page.fill("[data-edit-form] input[name=date]", other_day.isoformat())
    page.wait_for_timeout(200)
    page.select_option("[data-edit-form] select[name=time]", "10:00")
    page.click("[data-edit-form] button[type=submit]")
    modal.wait_for(state="hidden")

    row = server.sql(
        f"SELECT date, start_min FROM bookings WHERE code = '{code}'"
    )[0]
    assert row["date"] == other_day.isoformat()
    assert row["start_min"] == 600
    assert desktop.errors == [] and desktop.http_errors == []


def test_admin_edit_of_a_taken_slot_shows_the_error(desktop, server, free_day):
    import httpx
    codes = []
    for name in ("Paola Ríos", "Camila Díaz"):
        r = httpx.post(f"{server.base_url}/api/bookings",
                       json=booking_payload(free_day, "08:00" if not codes else "11:00",
                                            name=name, phone=PHONES[name]),
                       timeout=30)
        assert r.status_code == 201, r.text
        codes.append(r.json()["code"])

    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    card = page.locator(f".booking-card[data-code='{codes[0]}']")
    card.wait_for()
    card.locator("[data-action=edit]").click()

    modal = page.locator("[data-edit-modal]")
    modal.wait_for(state="visible")
    page.select_option("[data-edit-form] select[name=time]", "11:00")
    page.click("[data-edit-form] button[type=submit]")
    msg = page.locator("[data-edit-message]")
    msg.wait_for(state="visible")
    assert "ya lo ocupa" in msg.text_content()
    # El modal sigue abierto y la cita no cambió.
    assert modal.is_visible()
    row = server.sql(f"SELECT start_min FROM bookings WHERE code = '{codes[0]}'")[0]
    assert row["start_min"] == 480
    assert desktop.errors == []


def test_admin_blocks_day_and_customer_sees_it_closed(browser, server, free_day):
    admin = Page(browser, server.base_url, **MOBILE)
    customer = Page(browser, server.base_url, **DESKTOP)
    try:
        page = admin.page
        admin_login(page, server.admin_password, server.totp_secret)
        page.click("[data-tab=bloqueos]")
        date_input = page.locator("[data-block-form] input[name=date]")
        assert date_input.get_attribute("min") == date_input.input_value()
        page.fill("[data-block-form] input[name=date]", free_day.isoformat())
        page.fill("[data-block-form] input[name=reason]", "Vacaciones")
        page.click("[data-block-form] button[type=submit]")
        page.wait_for_selector("[data-block-message]:has-text('bloqueado')")
        item = page.locator(".block-item", has_text="Vacaciones")
        item.wait_for()

        c = customer.page
        open_booking(c)
        c.locator(".service-cat-btn[data-cat='cejas']").click()
        c.locator("label.service-option", has_text="Henna").click()
        label = messages.format_date_es(free_day)
        for _ in range(6):
            btn = c.locator(f".date-btn[aria-label^='{label}']")
            if btn.count():
                break
            c.click("[data-date-next]")
        c.wait_for_selector(f".date-btn[aria-label='{label}, sin horarios']")
        assert c.locator(f".date-btn[aria-label^='{label}']").is_disabled()

        item.locator("button").click()
        item.wait_for(state="detached")
        assert server.sql(f"SELECT COUNT(*) AS n FROM blocked_slots WHERE date = '{free_day.isoformat()}'")[0]["n"] == 0
        assert admin.errors == [] and customer.errors == []
    finally:
        admin.close()
        customer.close()


def test_admin_session_survives_reload_and_logout(desktop, server):
    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    page.reload(wait_until="load")
    page.wait_for_selector("[data-view=app]:not([hidden])")
    page.click("[data-logout]")
    page.wait_for_selector("[data-view=login]:not([hidden])")
    page.reload(wait_until="load")
    page.wait_for_selector("[data-view=login]:not([hidden])")
    for name in (auth.COOKIE_NAME, auth.MFA_COOKIE_NAME):
        cookies = [c for c in desktop.context.cookies() if c["name"] == name]
        assert cookies == [] or cookies[0]["value"] == ""


def test_service_categories_filter_services_responsively(mobile, desktop, server):
    for view in (mobile, desktop):
        page = view.page
        open_booking(page)
        # Por defecto la pestaña activa es Combos
        assert page.locator(".service-cat-btn[data-cat='combos']").is_visible()
        assert page.locator("label.service-option[data-category='combos']").first.is_visible()
        assert not page.locator("label.service-option[data-category='unas']").first.is_visible()

        # Cambiar a Uñas
        page.locator(".service-cat-btn[data-cat='unas']").click()
        assert page.locator(".service-cat-btn[data-cat='unas'].is-active").is_visible()
        assert page.locator("label.service-option[data-category='unas']").first.is_visible()
        assert not page.locator("label.service-option[data-category='combos']").first.is_visible()

        # Cambiar a Cejas
        page.locator(".service-cat-btn[data-cat='cejas']").click()
        assert page.locator("label.service-option[data-category='cejas']").first.is_visible()
        assert not page.locator("label.service-option[data-category='unas']").first.is_visible()


def test_booking_hybrid_month_calendar_jumps_to_future_month(mobile):
    page = mobile.page
    open_booking(page)
    page.locator(".service-cat-btn[data-cat='unas']").click()
    page.locator("label.service-option", has_text="Semipermanente").click()
    page.wait_for_selector(".time-btn")

    target = availability.now_local().date() + timedelta(days=45)
    while target.weekday() == 6:
        target += timedelta(days=1)

    toggle = page.locator("[data-cal-toggle]")
    assert toggle.get_attribute("aria-expanded") == "false"
    toggle.click()
    assert toggle.get_attribute("aria-expanded") == "true"
    page.wait_for_selector("[data-date-calendar]:not([hidden])")
    assert page.evaluate("document.documentElement.scrollWidth") <= 390

    cell = page.locator(f".cal-day[data-cal-date='{target.isoformat()}']")
    for _ in range(4):
        if cell.count():
            break
        page.click("[data-cal-next]")
    assert cell.count() == 1
    cell.click()

    assert page.locator("[data-date-calendar]").is_hidden()
    assert toggle.get_attribute("aria-expanded") == "false"
    assert page.evaluate("document.activeElement?.hasAttribute('data-cal-toggle')") is True
    label = messages.format_date_es(target)
    assert page.locator(f".date-btn[aria-label^='{label}'][aria-pressed='true']").count() == 1
    assert page.text_content("[data-sum=date]") == label
    assert mobile.errors == [] and mobile.http_errors == []


def test_admin_revenue_periods_and_combo_edit_total(desktop, server, free_day):
    import httpx
    from helpers import TEST_WINDOW_DAYS

    def parse_cop(text: str) -> int:
        return int(re.sub(r"\D", "", text or "0") or 0)

    r1 = httpx.post(
        f"{server.base_url}/api/bookings",
        json=booking_payload(free_day, "08:00", service="semipermanente", name="Camila Gómez"),
        timeout=30,
    )
    r2 = httpx.post(
        f"{server.base_url}/api/bookings",
        json=booking_payload(free_day, "11:00", service="lifting", name="Sofía Díaz"),
        timeout=30,
    )
    assert r1.status_code == 201 and r2.status_code == 201
    code_rev, code_edit = r1.json()["code"], r2.json()["code"]

    page = desktop.page
    admin_login(page, server.admin_password, server.totp_secret)
    rev = page.locator("[data-revenue]")
    rev.wait_for(state="visible")
    # /api/config terminó antes del primer render: el encabezado refleja la ventana real del Worker.
    assert f"Próximos {TEST_WINDOW_DAYS} días" in rev.text_content()

    semi_price = config.SERVICES_BY_ID["semipermanente"]["price"]
    before_confirmed = parse_cop(page.text_content("[data-revenue-confirmed]"))
    before_completed = parse_cop(page.text_content("[data-revenue-completed]"))

    card = page.locator(f".booking-card[data-code='{code_rev}']")
    card.wait_for()
    card.locator("[data-action=confirmed]").click()
    page.wait_for_selector(f".booking-card[data-code='{code_rev}'] .badge-confirmed")
    assert parse_cop(page.text_content("[data-revenue-confirmed]")) == before_confirmed + semi_price

    card.locator("[data-action=completed]").click()
    page.wait_for_selector(f".booking-card[data-code='{code_rev}'] .badge-completed")
    assert parse_cop(page.text_content("[data-revenue-completed]")) == before_completed + semi_price
    assert parse_cop(page.text_content("[data-revenue-confirmed]")) == before_confirmed

    # Cambiar de periodo actualiza el encabezado sin errores.
    page.select_option("[data-range]", "this_month")
    wait_js(page, "document.querySelector('[data-revenue]').textContent.includes('Este mes')")
    page.select_option("[data-range]", "last_month")
    wait_js(page, "document.querySelector('[data-revenue]').textContent.includes('Mes pasado')")
    page.select_option("[data-range]", "upcoming")
    wait_js(page, f"document.querySelector('[data-revenue]').textContent.includes('Próximos {TEST_WINDOW_DAYS} días')")

    # Editar una cita a combo muestra el total en vivo y se recalcula al cambiar sub-servicios.
    edit_card = page.locator(f".booking-card[data-code='{code_edit}']")
    edit_card.wait_for()
    edit_card.locator("[data-action=edit]").click()
    modal = page.locator("[data-edit-modal]")
    modal.wait_for(state="visible")
    page.select_option("[data-edit-form] select[name=service_id]", "combo-unas-cejas")
    page.select_option("[data-edit-combo-cat='unas']", "acrilicas")
    page.select_option("[data-edit-combo-cat='cejas']", "laminado-cejas")
    expected_combo = config.resolve_service("combo-unas-cejas:acrilicas+laminado-cejas")
    total_text = page.text_content("[data-edit-combo-total]")
    assert messages.format_price(expected_combo["price"]) in total_text
    page.click("[data-edit-cancel]")
    modal.wait_for(state="hidden")
    assert desktop.errors == [] and desktop.http_errors == []

