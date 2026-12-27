"""Build the browser recommendation catalog from Scryfall Oracle Cards JSONL gzip."""
import gzip
import json
import sys
from pathlib import Path

output = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[1]
output.mkdir(parents=True, exist_ok=True)
cards = []
with gzip.open(sys.argv[1], "rt", encoding="utf-8") as source:
    for line in source:
        if not line.strip():
            continue
        card = json.loads(line)
        if card.get("legalities", {}).get("commander") != "legal" or "paper" not in card.get("games", []):
            continue
        fields = ("name", "oracle_id", "type_line", "oracle_text", "cmc", "mana_cost",
                  "color_identity", "layout", "edhrec_rank", "keywords", "power", "toughness")
        row = {key: card[key] for key in fields if key in card}
        row["legal_commander"] = "legal"
        if card.get("game_changer"):
            row["game_changer"] = True
        for finish in ("usd", "usd_foil", "usd_etched"):
            value = card.get("prices", {}).get(finish)
            if value:
                row["price"] = float(value)
                break
        if card.get("card_faces"):
            row["faces"] = [{key: face[key] for key in ("name", "type_line", "oracle_text", "mana_cost", "power", "toughness")
                             if key in face} for face in card["card_faces"]]
        cards.append(row)
if len(cards) < 20000:
    raise ValueError("The Oracle snapshot is unexpectedly incomplete")
cards.sort(key=lambda card: card["name"])
for shard in range(6):
    payload = json.dumps(cards[shard::6], ensure_ascii=False, separators=(",", ":")).encode()
    (output / f"upgrade-catalog-{shard}.bin").write_bytes(gzip.compress(payload, mtime=0))
print(f"{len(cards)} Commander-legal paper Oracle records")
