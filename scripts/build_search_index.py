#!/usr/bin/env python3
"""Build search/index.json for AZ Botsmith from the public HTML pages.

Adds stable ids to service cards, project cards and FAQ questions that do not
already have one, so results can deep-link. Existing ids are left alone.

    python3 scripts/build_search_index.py
    python3 scripts/build_search_index.py --check
"""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "search" / "index.json"

PAGES = [
    "index.html",
    "services.html",
    "about.html",
    "faq.html",
    "accessibility.html",
    "contact.html",
]

CATS = {
    "pages": "Pages",
    "services": "Services",
    "guides": "Guides",
    "reports": "Reports",
    "zombielaws": "ZombieLaws",
}

SKIP_HEADINGS = {
    "Your readout",
    "Send My Results / Request a Call",
    "Request sent",
    "Questions and answers",
}


def slug(text: str) -> str:
    s = text.lower().replace("'", "").replace("’", "")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:48].strip("-") or "item"


SKIP_TAGS = {"svg", "script", "style", "noscript", "template"}


def _skipped(node: Tag) -> bool:
    """Decorative drawings, scripts and honeypot fields are not page text."""
    if node.name in SKIP_TAGS:
        return True
    classes = node.get("class") or []
    return "check-hp" in classes


def text_of(node: Tag) -> str:
    parts = []

    def walk(n):
        for child in n.children:
            if isinstance(child, NavigableString):
                parts.append(str(child))
                parts.append(" ")
            elif isinstance(child, Tag) and not _skipped(child):
                walk(child)

    walk(node)
    return " ".join("".join(parts).split())


class OpenTags(HTMLParser):
    def __init__(self, src: str):
        super().__init__(convert_charrefs=False)
        self.starts = []
        pos = 0
        for line in src.splitlines(keepends=True):
            self.starts.append(pos)
            pos += len(line)
        self.tags = []

    def handle_starttag(self, tag, attrs):
        line, col = self.getpos()
        self.tags.append((self.starts[line - 1] + col, tag, dict(attrs)))


def insert_ids(src: str, wanted: list[tuple[int, str]]) -> str:
    inserts = []
    for off, new_id in wanted:
        gt = src.find(">", off)
        if gt < 0:
            raise SystemExit("unterminated tag")
        if re.search(r"\sid=", src[off:gt]):
            continue
        inserts.append((gt, f' id="{new_id}"'))
    for at, text in sorted(inserts, reverse=True):
        src = src[:at] + text + src[at:]
    return src


def card_prefix(page: str) -> str:
    return {
        "index.html": "home",
        "services.html": "service",
    }.get(page, Path(page).stem)


def ensure_ids(page: str, src: str) -> str:
    soup = BeautifulSoup(src, "html.parser")
    parser = OpenTags(src)
    parser.feed(src)
    jobs = []

    for card in soup.select("main .card"):
        h = card.find(["h2", "h3"])
        if not h:
            continue
        jobs.append((card, "div", f"{card_prefix(page)}-{slug(text_of(h))}"))

    if page == "faq.html":
        for dt in soup.select("dl.faq > dt"):
            jobs.append((dt, "dt", "faq-" + slug(text_of(dt))))

    if page == "about.html":
        port = soup.find(id="portfolio")
        if port:
            section = port.find_parent("section") or port.parent
            for p in section.find_all("p"):
                a = p.find("a")
                if not a:
                    continue
                jobs.append((p, "p", "about-" + slug(text_of(a))))

    by_tag = {}
    for off, tag, attrs in parser.tags:
        by_tag.setdefault(tag, []).append(off)
    soup_order = {}
    for tag in {j[1] for j in jobs}:
        soup_order[tag] = soup.find_all(tag)

    used = {n.get("id") for n in soup.find_all(attrs={"id": True})}
    wanted = []
    for node, tag, new_id in jobs:
        if node.get("id"):
            continue
        idx = soup_order[tag].index(node)
        off = by_tag[tag][idx]
        base = new_id
        n = 2
        while new_id in used:
            new_id = f"{base}-{n}"
            n += 1
        used.add(new_id)
        wanted.append((off, new_id))
    return insert_ids(src, wanted)


def rec(d, title, url, body, link_label):
    body = " ".join(body.split())
    return {
        "d": d,
        "dl": CATS[d],
        "t": title,
        "u": url,
        "ul": link_label,
        "sn": body,
        "k": " ".join([title, body]),
    }


def page_category(page: str) -> str:
    if page == "services.html":
        return "services"
    if page in ("faq.html", "accessibility.html"):
        return "guides"
    return "pages"


def section_body(heading: Tag) -> str:
    bits = []
    for sib in heading.next_siblings:
        if isinstance(sib, Tag) and sib.name in ("h1", "h2"):
            break
        if isinstance(sib, Tag):
            bits.append(text_of(sib))
        elif isinstance(sib, NavigableString):
            bits.append(str(sib))
    text = " ".join(bits)
    if text.strip():
        return text
    parent = heading.parent
    return text_of(parent) if parent else text_of(heading)


def build_page(page: str, src: str) -> list[dict]:
    soup = BeautifulSoup(src, "html.parser")
    main = soup.find("main")
    records = []
    h1 = main.find("h1")
    title = text_of(h1) if h1 else page
    records.append(rec(page_category(page), title, page, text_of(main), "Open this page"))

    for h in main.find_all(["h2"]):
        ht = text_of(h)
        if ht in SKIP_HEADINGS:
            continue
        hid = h.get("id")
        if not hid:
            continue
        cat = page_category(page)
        if page == "index.html" and hid in ("busy", "hvac-home-title"):
            cat = "services"
        if page == "index.html" and hid in ("how", "control"):
            cat = "guides"
        if page == "services.html":
            cat = "services"
        if page == "about.html" and hid == "portfolio":
            cat = "pages"
        records.append(rec(cat, ht, f"{page}#{hid}", section_body(h), "Open this section"))

    for card in main.select(".card"):
        h = card.find(["h2", "h3"])
        if not h or not card.get("id"):
            continue
        ht = text_of(h)
        if ht in SKIP_HEADINGS:
            continue
        cat = "services"
        low = ht.lower()
        if "zombielaws" in low:
            cat = "zombielaws"
        elif "buried risk" in low or "dangerous munitions" in low:
            cat = "reports"
        elif page == "index.html" and card.find_parent("section") and card.find_parent("section").get("aria-labelledby") in ("recent", "tools"):
            cat = "pages"
        elif page == "index.html" and ht.startswith(("Before:", "After:")):
            cat = "services"
        records.append(rec(cat, ht, f"{page}#{card['id']}", text_of(card), "Open this card"))

    if page == "faq.html":
        for dt in soup.select("dl.faq > dt"):
            dd = dt.find_next_sibling("dd")
            body = text_of(dd) if dd else ""
            records.append(rec("guides", text_of(dt), f"faq.html#{dt['id']}", body, "Open this answer"))

    if page == "about.html":
        port = soup.find(id="portfolio")
        section = port.find_parent("section") if port else None
        if section:
            for p in section.find_all("p"):
                if not p.get("id"):
                    continue
                a = p.find("a")
                name = text_of(a) if a else text_of(p)
                low = name.lower()
                if "zombielaws" in low:
                    cat = "zombielaws"
                elif "buried risk" in low or "dangerous munitions" in low:
                    cat = "reports"
                else:
                    cat = "pages"
                records.append(rec(cat, name, f"about.html#{p['id']}", text_of(p), "Open this item"))
    return records


def main() -> int:
    changed = []
    sources = {}
    for page in PAGES:
        path = ROOT / page
        src = path.read_text()
        updated = ensure_ids(page, src)
        if updated != src:
            changed.append(page)
            if "--check" not in sys.argv:
                path.write_text(updated)
            src = updated
        sources[page] = src

    if changed and "--check" in sys.argv:
        print("missing search anchors:", ", ".join(changed))
        return 1
    if changed:
        print("updated anchors in", ", ".join(changed))

    records = []
    for page in PAGES:
        records.extend(build_page(page, sources[page]))

    counts = {k: 0 for k in CATS}
    for r in records:
        counts[r["d"]] += 1
    counts["all"] = len(records)
    index = {"generated_from": PAGES, "counts": counts, "records": records}
    text = json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("search/index.json is out of date")
            return 1
        print("search/index.json is up to date")
        return 0
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT), json.dumps(counts), OUT.stat().st_size, "bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
