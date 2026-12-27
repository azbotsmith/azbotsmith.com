#!/usr/bin/env python3
"""Build a self-contained AZ Botsmith home-screen app demo from one JSON config.

Usage:
  python3 tools/build_pwa_demo.py demos/_configs/sunburst.json
  python3 tools/build_pwa_demo.py demos/_configs/champion-air.json --out demos/_generated/champion-air

Standard library only. Pillow is optional and used only to make home-screen
icons when a config points at a logo image.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "demos" / "_template" / "pwa"
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
REQUIRED = [
    "slug", "business_name", "city", "phone", "email", "booking_url",
    "primary_color", "accent_color", "logo", "services", "hours", "indexable",
]


def die(msg: str) -> None:
    raise SystemExit("build_pwa_demo: " + msg)


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    return "#{:02x}{:02x}{:02x}".format(*rgb)


def mix(value: str, other: str, amount: float) -> str:
    a = hex_to_rgb(value)
    b = hex_to_rgb(other)
    return rgb_to_hex(tuple(round(x + (y - x) * amount) for x, y in zip(a, b)))


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def phone_tel(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        digits = "1" + digits
    if len(digits) != 11 or not digits.startswith("1"):
        die("phone must be a US number, got %r" % phone)
    return "+" + digits


def load_config(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        die("%s is not valid JSON: %s" % (path, exc))
    if not isinstance(data, dict):
        die("config must be a JSON object")
    missing = [k for k in REQUIRED if k not in data]
    if missing:
        die("missing fields: " + ", ".join(missing))
    if not SLUG_RE.match(str(data["slug"])):
        die("slug must be lowercase letters, numbers, and hyphens")
    for key in ("primary_color", "accent_color"):
        if not HEX_RE.match(str(data[key])):
            die("%s must be a 6-digit hex color" % key)
    if not isinstance(data["services"], list) or not data["services"]:
        die("services must be a non-empty list")
    if not isinstance(data["hours"], list):
        die("hours must be a list")
    if not isinstance(data["indexable"], bool):
        die("indexable must be true or false")
    return data


def service_choices(services: list) -> str:
    lines = []
    for item in services:
        label = item if isinstance(item, str) else str(item.get("name", "")).strip()
        if not label:
            die("each service needs a name")
        safe = esc(label)
        lines.append(
            '                    <label class="choice"><input type="radio" name="issue" value="%s"> %s</label>'
            % (safe, safe)
        )
    return "\n".join(lines)


def hours_html(hours: list) -> str:
    if not hours:
        return ""
    rows = []
    for item in hours:
        if isinstance(item, str):
            rows.append("                  <li><span>%s</span></li>" % esc(item))
            continue
        day = esc(str(item.get("day", "")).strip())
        span = esc(str(item.get("hours", "")).strip())
        rows.append("                  <li><span>%s</span><strong>%s</strong></li>" % (day, span))
    return (
        '\n              <article class="card hours-card" aria-labelledby="hours-title">\n'
        '                <p class="eyebrow">Hours</p>\n'
        '                <h2 id="hours-title">Office hours</h2>\n'
        "                <ul>\n"
        + "\n".join(rows)
        + "\n                </ul>\n"
        "              </article>"
    )


def booking_html(url: str) -> str:
    url = (url or "").strip()
    if not url:
        return ""
    if not re.match(r"^https://", url):
        die("booking_url must be empty or an https URL")
    safe = esc(url)
    return (
        '\n              <div class="btn-row">\n'
        '                <a class="btn btn-navy" href="%s" rel="noopener">Book online</a>\n'
        "              </div>" % safe
    )


def email_html(email: str) -> str:
    email = (email or "").strip()
    if not email:
        return ""
    if "@" not in email or " " in email:
        die("email looks invalid: %r" % email)
    safe = esc(email)
    return '\n              <p class="note">Office email: <a href="mailto:%s">%s</a></p>' % (safe, safe)


def logo_markup(cfg: dict, template_html: str, out_dir: Path, config_dir: Path) -> str:
    logo = cfg["logo"]
    start = template_html.find("<!--LOGO_START-->")
    end = template_html.find("<!--LOGO_END-->")
    if start < 0 or end < 0:
        die("template logo markers missing")
    svg = template_html[start + len("<!--LOGO_START-->") : end]
    if logo in ("sunburst-svg", "", None):
        return svg
    if not isinstance(logo, str):
        die('logo must be "sunburst-svg" or a path to an image')
    src = Path(logo)
    if not src.is_absolute():
        candidates = [config_dir / src, ROOT / src]
        src = next((c for c in candidates if c.is_file()), src)
    if not src.is_file():
        die("logo file not found: %s" % logo)
    dest_name = "logo" + src.suffix.lower()
    shutil.copy2(src, out_dir / dest_name)
    alt = esc(str(cfg.get("logo_alt") or ("%s logo" % cfg["business_name"])))
    return '<img class="brand-logo" src="%s" alt="%s" width="118" height="62">' % (dest_name, alt)


def write_icons(cfg: dict, out_dir: Path) -> None:
    logo = cfg["logo"]
    if logo in ("sunburst-svg", "", None):
        return
    try:
        from PIL import Image
    except ImportError:
        print("note: Pillow not installed; kept the template icons", file=sys.stderr)
        return
    logo_path = out_dir / ("logo" + Path(str(logo)).suffix.lower())
    if not logo_path.is_file():
        return
    primary = hex_to_rgb(cfg["primary_color"])
    mark = Image.open(logo_path).convert("RGBA")
    for size, name in ((192, "icon-192.png"), (512, "icon-512.png"), (180, "apple-touch-icon.png")):
        canvas = Image.new("RGBA", (size, size), primary + (255,))
        fitted = mark.copy()
        fitted.thumbnail((int(size * 0.78), int(size * 0.78)), Image.Resampling.LANCZOS)
        x = (size - fitted.width) // 2
        y = (size - fitted.height) // 2
        canvas.alpha_composite(fitted, (x, y))
        canvas.convert("RGB").save(out_dir / name, "PNG")


def fill(text: str, mapping: dict) -> str:
    def repl(match: re.Match) -> str:
        key = match.group(1)
        if key not in mapping:
            die("no value for token " + key)
        return mapping[key]
    return re.sub(r"\{\{([A-Z0-9_]+)\}\}", repl, text)


def build(config_path: Path, out_dir: Path | None) -> Path:
    cfg = load_config(config_path)
    slug = cfg["slug"]
    dest = (out_dir or (ROOT / "demos" / slug)).resolve()
    if dest == TEMPLATE.resolve():
        die("refusing to write over the template")
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(TEMPLATE, dest)

    primary = cfg["primary_color"].lower()
    accent = cfg["accent_color"].lower()
    paper = str(cfg.get("background_color") or "#fbf6ee").lower()
    if not HEX_RE.match(paper):
        die("background_color must be a 6-digit hex color")

    business = str(cfg["business_name"])
    short_brand = str(cfg.get("short_brand") or business.split()[0])
    short_name = str(cfg.get("short_name") or (short_brand + " Sample"))
    state = str(cfg.get("state") or "AZ")
    city = str(cfg["city"])
    indexable = bool(cfg["indexable"])

    html_path = dest / "index.html"
    template_html = html_path.read_text(encoding="utf-8")
    # The built-in SVG logo lives between the markers and carries its own tokens.
    # Grab it before the markers are removed, then drop that whole source line so
    # the generated page does not keep a blank line where the source SVG was.
    logo = logo_markup(cfg, template_html, dest, config_path.parent)
    template_html, removed = re.subn(
        r"[ \t]*<!--LOGO_START-->.*?<!--LOGO_END-->[ \t]*\n",
        "",
        template_html,
        count=1,
        flags=re.S,
    )
    if removed != 1:
        die("template logo markers missing")

    mapping = {
        "SLUG": slug,
        "BUSINESS_NAME": business,
        "BUSINESS_HTML": esc(business),
        "BUSINESS_ARIA": business.replace("&", "and"),
        "SHORT_BRAND": esc(short_brand),
        "SHORT_NAME": esc(short_name),
        "CITY": esc(city),
        "STATE": esc(state),
        "PHONE_DISPLAY": esc(str(cfg["phone"])),
        "PHONE_TEL": phone_tel(str(cfg["phone"])),
        "PRIMARY": primary,
        "PRIMARY_DARK": str(cfg.get("primary_dark") or mix(primary, "#000000", 0.32)).lower(),
        "PRIMARY_MID": str(cfg.get("primary_mid") or mix(primary, "#ffffff", 0.18)).lower(),
        "ACCENT": accent,
        "ACCENT_DARK": str(cfg.get("accent_dark") or mix(accent, "#000000", 0.18)).lower(),
        "ACCENT_LIGHT": str(cfg.get("accent_light") or mix(accent, "#ffffff", 0.38)).lower(),
        "ACCENT_TEXT": str(cfg.get("accent_text") or mix(accent, "#000000", 0.42)).lower(),
        "PAPER": paper,
        "ROBOTS": "index, follow" if indexable else "noindex, nofollow",
        "LOGO_HTML": "",
        "LOGO_LINE1": esc(str(cfg.get("logo_line1") or short_brand)),
        "LOGO_LINE2": esc(str(cfg.get("logo_line2") or "")),
        "SERVICE_CHOICES": service_choices(cfg["services"]),
        "HOURS_HTML": hours_html(cfg["hours"]),
        "BOOKING_HTML": booking_html(str(cfg.get("booking_url") or "")),
        "EMAIL_HTML": email_html(str(cfg.get("email") or "")) if cfg.get("show_email") else "",
        "MANIFEST_NAME": business + " Sample App by AZ Botsmith",
    }

    # Fill the logo first so tokens inside the built-in SVG are replaced before
    # the logo is inserted into the page. A single later pass would leave them.
    mapping["LOGO_HTML"] = fill(logo, mapping)

    # Optional hours / booking / email blocks sit on one template line. When all
    # three are empty, drop that line so the page does not gain a blank line.
    if not (mapping["HOURS_HTML"] or mapping["BOOKING_HTML"] or mapping["EMAIL_HTML"]):
        template_html = template_html.replace("{{HOURS_HTML}}{{BOOKING_HTML}}{{EMAIL_HTML}}\n", "", 1)
    html_path.write_text(template_html, encoding="utf-8")

    text_suffixes = {".html", ".css", ".js", ".webmanifest", ".svg", ".txt", ".json"}
    for path in dest.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in text_suffixes:
            continue
        path.write_text(fill(path.read_text(encoding="utf-8"), mapping), encoding="utf-8")

    # Crawling rules stay in the site-root robots.txt. Do not drop a robots.txt
    # into each demo folder. indexable still sets the page's robots meta tag.
    sw_path = dest / "sw.js"
    sw = sw_path.read_text(encoding="utf-8")
    if (dest / "logo.png").exists() and '"./logo.png"' not in sw:
        sw = sw.replace('"./icon-192.png",', '"./logo.png",\n  "./icon-192.png",', 1)
        sw_path.write_text(sw, encoding="utf-8")

    write_icons(cfg, dest)

    leftovers = []
    for path in dest.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in text_suffixes:
            continue
        text = path.read_text(encoding="utf-8")
        if "{{" in text or "}}" in text:
            leftovers.append(str(path.relative_to(dest)))
    if leftovers:
        die("unfilled tokens in " + ", ".join(leftovers))
    return dest


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a PWA demo from one JSON config.")
    parser.add_argument("config", type=Path)
    parser.add_argument("--out", type=Path, default=None, help="Output directory. Default: demos/<slug>/")
    args = parser.parse_args()
    config = args.config if args.config.is_absolute() else (Path.cwd() / args.config)
    if not config.is_file():
        die("config not found: %s" % args.config)
    dest = build(config.resolve(), args.out)
    print("built %s" % dest)


if __name__ == "__main__":
    main()
