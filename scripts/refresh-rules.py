"""Build EverCraft's searchable index from Wizards' current English rules."""
import argparse
import hashlib
from datetime import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import quote, unquote, urlsplit
from urllib.request import urlopen

RULES_PAGE = "https://magic.wizards.com/en/rules"
SOURCE_PATH = re.compile(r"/\d{4}/downloads/MagicCompRules\s*(\d{8})\.txt", re.I)
RULE = re.compile(r"^(\d{3}(?:\.\d+[a-z]{0,2})?)\.?[ \t]+(.+)$")


class RulesLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = set()

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        href = dict(attrs).get("href") or ""
        url = urlsplit(href)
        if (url.scheme == "https" and url.netloc == "media.wizards.com"
                and SOURCE_PATH.fullmatch(unquote(url.path))):
            self.sources.add(quote(unquote(href), safe=":/"))


def download(url):
    with urlopen(url, timeout=30) as response:
        if urlsplit(response.geturl()).netloc != urlsplit(url).netloc:
            raise ValueError("Rules request redirected away from its official source")
        data = response.read(8_000_001)
    if len(data) > 8_000_000:
        raise ValueError("Unexpectedly large rules download")
    return data


def parse_rules(data, source):
    text = data.decode("utf-8-sig").replace("\r\n", "\n")
    effective = re.search(r"^These rules are effective as of (.+?)\.$", text, re.M)
    date = datetime.strptime(effective[1], "%B %d, %Y") if effective else None
    match = SOURCE_PATH.fullmatch(unquote(urlsplit(source).path))
    if not date or not match or date.strftime("%Y%m%d") != match[1]:
        raise ValueError("Rules document and official filename dates differ")

    # The contents repeat the numbered headings. Start at the heading after Credits.
    body = re.split(r"^Credits\s*\n", text, maxsplit=1, flags=re.M)[1]
    numbered, glossary = re.split(r"^Glossary\s*\n", body, maxsplit=1, flags=re.M)
    glossary = re.split(r"^Credits\s*\n", glossary, maxsplit=1, flags=re.M)[0]
    rules = {}
    for line in numbered.splitlines():
        line = line.strip()
        record = RULE.fullmatch(line)
        if record:
            number, value = record.groups()
            if number in rules:
                raise ValueError(f"Duplicate rule {number}")
            rules[number] = value
        elif line and rules and not re.fullmatch(r"\d+\. .+", line):
            number = next(reversed(rules))
            rules[number] += ("\n" if line.startswith("Example:") else " ") + line
    terms = []
    for paragraph in re.split(r"\n\s*\n", glossary.strip()):
        name, separator, definition = paragraph.partition("\n")
        if separator:
            terms.append([name.strip(), " ".join(definition.split())])
    sections = {number: value for number, value in rules.items() if "." not in number}
    keywords = {value.strip().lower(): number for number, value in rules.items()
                if re.fullmatch(r"70[12]\.\d+", number)
                and not number.endswith(".1")}
    if not (len(rules) >= 3000 and len(terms) >= 600 and len(keywords) >= 200
            and {"100.1", "101.1", "117.5", "603.3b", "704.5f", "903.3"} <= rules.keys()):
        raise ValueError("Rules document is missing expected sections, rules or glossary terms")
    return {"effective": effective[1], "date": date.date().isoformat(), "source": source,
            "sha256": hashlib.sha256(data).hexdigest(), "sections": sections,
            "rules": list(rules.items()), "glossary": terms, "kw": keywords}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()
    links = RulesLinks()
    links.feed(download(RULES_PAGE).decode("utf-8"))
    if len(links.sources) != 1:
        raise ValueError(f"Expected one official English TXT link, found {len(links.sources)}")
    source = links.sources.pop()
    snapshot = parse_rules(download(source), source)
    if args.previous and args.previous.exists():
        previous = json.loads(args.previous.read_text())
        if snapshot["date"] < previous["date"]:
            raise ValueError("Refusing to publish an older rules document")
    args.output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Validated {len(snapshot['rules'])} rules effective {snapshot['effective']}")


if __name__ == "__main__":
    main()
