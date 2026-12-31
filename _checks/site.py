"""Run `python _checks/site.py _site` after a production Jekyll build. No network access."""

from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
import sys
from urllib.parse import unquote, urljoin, urlsplit


ORIGIN = "https://syaefulaxl.github.io"
PAGES = {
    "/", "/blog/", "/about/", "/album/",
    "/blog/2026/12/14/hello-open-source-world/",
    "/blog/2026/12/14/from-german-pdf-to-interactive-catalog/",
}
BOOKMARKS = {
    "index.html": "projects",
    "blog/index.html": "featured-posts",
    "album/index.html": "album",
}
PROJECTS = {
    "alice": "https://alice.texcoms.my.id/",
    "kelheim": "https://texcoms.my.id/kelheim/",
    "stng": "https://stng.texcoms.com/#/",
    "texiq": "https://texiq.texcomsworldwide.com/",
}

# Older email templates use both paths. Keep them available independently.
SIGNATURES = (
    "Adit Adit2 Bangladesh DTG Datalog Egypt ITMAMilan2023 ITME1 ITME2 ITME3 ITME4 "
    "India Indonesia Mexico NewV1 Old SaigonMail SaigonTex2023 Singapore Texstyleexpo "
    "Thailand Vietnam test"
).split()
TTS = (
    "AKRajaguru GNagarajan JitendraYadav KHPrabhu KSSuresh MSakthiBalachandran "
    "MdZiaulHossain MukulKapoor PPadmanaban PRajesh RJanarthanan RaghuG TGSarathy "
    "TSRRajaguruRaja Version1 Version3"
).split()
ARCHIVE = {prefix + name + ".html" for prefix in ("", "signatures/") for name in SIGNATURES}
ARCHIVE.update("TTS/" + name + ".html" for name in TTS)
ARCHIVE.update({"TTS/Jotform Ideas/index.html", "TTS/Survey Laptops Forms/index.html"})


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = defaultdict(list)
        self.ids = []
        self.links = []
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags[tag].append(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        for key in ("href", "src", "data-module"):
            if attrs.get(key):
                self.links.append(attrs[key])
        if attrs.get("srcset"):
            for source in attrs["srcset"].split(","):
                self.links.append(source.strip().split()[0])
        if attrs.get("property") == "og:image":
            self.links.append(attrs["content"])


def check(root):
    # The host is case-sensitive even when the checkout is on Windows.
    files = {f.relative_to(root).as_posix(): f for f in root.rglob("*") if f.is_file()}
    docs = {key: Document(path) for key, path in files.items() if key.endswith(".html")}
    problems = []
    checked = 0
    descriptions = set()
    for key, doc in docs.items():
        url = "/" + key
        if url.endswith("/index.html"):
            url = url.removesuffix("index.html")
        if not any(tag.get("name") == "viewport" for tag in doc.tags["meta"]):
            problems.append(f"{url}: missing viewport")
        if key in BOOKMARKS and BOOKMARKS[key] not in doc.ids:
            problems.append(f"{url}: missing bookmark #{BOOKMARKS[key]}")
        if url in PAGES:
            metas = {m.get("name") or m.get("property"): m.get("content") for m in doc.tags["meta"]}
            canonicals = [link.get("href") for link in doc.tags["link"] if link.get("rel") == "canonical"]
            if canonicals != [ORIGIN + url] or metas.get("og:url") != ORIGIN + url:
                problems.append(f"{url}: canonical or shared URL disagrees with page URL")
            if not metas.get("description") or metas["description"] in descriptions:
                problems.append(f"{url}: missing or duplicate description")
            descriptions.add(metas.get("description"))
            if len(doc.tags["h1"]) != 1 or len(doc.tags["main"]) != 1 or len(set(doc.ids)) != len(doc.ids):
                problems.append(f"{url}: check headings, landmarks and duplicate IDs")
            if not any(b.get("aria-controls") == "mega" and b.get("aria-expanded") == "false"
                       for b in doc.tags["button"]) or "mega" not in doc.ids:
                problems.append(f"{url}: missing navigation disclosure")
            if not any(a.get("aria-current") for a in doc.tags["a"]):
                problems.append(f"{url}: missing current navigation item")
            for tag in doc.tags["button"] + doc.tags["select"]:
                if "aria-controls" in tag and tag["aria-controls"] not in doc.ids:
                    problems.append(f"{url}: missing target for {tag['aria-controls']}")
            required = {"top", "main", "moreBtn", "moreFallback", "themeToggle", "search", "site-links", "contact"}
            if url == "/about/":
                required.update({"experience", "operations"})
            if url in {"/", "/about/"}:
                years = [s for s in doc.tags["svg"] if s.get("class") == "year"]
                if len(years) != 3 or any(s.get("aria-hidden") != "true" for s in years):
                    problems.append(f"{url}: expected three decorative SVG years")
            if url in {"/", "/album/"}:
                required.add("viewer")
                expected = 4 if url == "/" else 6
                previews = {a.get("href"): a["data-title"] for a in doc.tags["a"] if "data-title" in a}
                if len(previews) != expected:
                    problems.append(f"{url}: expected {expected} image previews")
                activity = [s.get("class") for s in doc.tags["svg"] if s.get("class", "").startswith("activity ")
                            and s.get("aria-hidden") == "true"]
                if activity != ["activity " + name for name in PROJECTS]:
                    problems.append(f"{url}: check the four project animations")
                for name, dest in PROJECTS.items():
                    label = "Public data" if name == "texiq" else "Demo data"
                    if not previews.get(f"/assets/{name}-shot.webp", "").endswith(label):
                        problems.append(f"{url}: check the {name} screenshot and source label")
                    if url == "/" and dest not in doc.links:
                        problems.append(f"{url}: missing project link {dest}")
            if url == "/":
                order = ["bandung", "landscape", "projects", "services", "workflow", "feedback", "posts-title", "career"]
                required.update(PROJECTS)
                required.update(order + ["landscape-slot", "landscape-view", "viewpoint", "motion",
                                         "explore", "next-demo", "demo-description", "demo-announcement",
                                         "flow-board", "ai-automation-flow-svg", "flow-motion", "next-flow",
                                         "retry-delivery", "delivery-count"])
                if not any(b.get("id") == "next-demo" and "hidden" in b
                           and b.get("aria-describedby") == "demo-description"
                           for b in doc.tags["button"]):
                    problems.append("/: demo control needs a description and must wait for JavaScript")
                examples = [(d["data-intent"], d.get("data-result"), "hidden" in d)
                            for d in doc.tags["div"] if "data-intent" in d]
                if examples != [("VPN issue", "IT ticket opened", False), ("Quote request", "Sales task created", True),
                                ("Weekly report", "Report queued", True)]:
                    problems.append("/: check message order and results against the three 3D scenes")
                if not any(o.get("id") == "delivery-count" and o.get("for") == "retry-delivery"
                           for o in doc.tags["output"]):
                    problems.append("/: retry demo needs a delivery counter linked to its button")
                if [tag.get("data-flow") for tag in doc.tags["details"]] != ["automate", "build", "operate"]:
                    problems.append("/: missing workflow examples")
                if [item for item in doc.ids if item in order] != order:
                    problems.append("/: portfolio sections missing or out of order")
                if not any(tag.get("id") == "bandung" and "hero" in tag.get("class", "").split()
                           for tag in doc.tags["header"]):
                    problems.append("/: missing hero or legacy bookmark")
                if not any(link.get("href") == "#projects" for link in doc.tags["a"]):
                    problems.append("/: missing shortcut to #projects")
                if not any(tag.get("id") == "landscape" and tag.get("data-module") for tag in doc.tags["div"]):
                    problems.append("/: missing inline animation module")
                if not any("automation-" in img.get("src", "") and img.get("fetchpriority") == "high"
                           for img in doc.tags["img"]):
                    problems.append("/: missing AI simulation fallback")
            if required.difference(doc.ids):
                problems.append(f"{url}: missing {sorted(required.difference(doc.ids))}")
            if any("three-r" in s.get("src", "") or "landscape.js" in s.get("src", "") for s in doc.tags["script"]):
                problems.append(f"{url}: defer 3D scripts until the scene is visible")
        for img in doc.tags["img"]:
            if "alt" not in img or (url in PAGES and not (img.get("width") and img.get("height"))):
                problems.append(f"{url}: check image alt text and dimensions")
        for link in doc.links:
            dest = urlsplit(urljoin(ORIGIN + url, link))
            if dest.scheme not in {"https", "http", "mailto", "tel", "data"}:
                problems.append(f"{url}: unexpected URL scheme {dest.scheme!r}")
                continue
            if dest.netloc != urlsplit(ORIGIN).netloc:
                continue
            path = unquote(dest.path).lstrip("/")
            if not path or path.endswith("/"):
                path += "index.html"
            checked += 1
            if path not in files:
                problems.append(f"{url}: missing local target {link}")
            elif dest.fragment and path in docs and unquote(dest.fragment) not in docs[path].ids:
                problems.append(f"{url}: missing fragment {link}")
    for url in PAGES:
        if url.lstrip("/") + "index.html" not in docs:
            problems.append(f"{url}: missing portfolio page")
    for key in ARCHIVE.difference(docs):
        problems.append(f"/{key}: missing archive page")
    if problems:
        raise SystemExit("\n".join(sorted(set(problems))))
    print(f"Checked {len(docs)} HTML pages and {checked} local references.")


if __name__ == "__main__":
    check(Path(sys.argv[1] if len(sys.argv) > 1 else "_site"))
