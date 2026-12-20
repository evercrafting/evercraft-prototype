"""Record the successful Wizards check and flag unreviewed rules editions."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import re
import sys

snapshot_path, output, resolver_path = map(Path, sys.argv[1:])
artifact = snapshot_path.read_bytes()
snapshot = json.loads(artifact)
reviewed_hash = re.search(r'const verifiedRules = "([a-f0-9]{64})";',
                          resolver_path.read_text(encoding="utf-8"))
if not reviewed_hash:
    raise ValueError("Missing reviewed rules hash")
needs_review = snapshot["sha256"] != reviewed_hash[1]
status = {"sha256": snapshot["sha256"], "artifactSha256": hashlib.sha256(artifact).hexdigest(),
          "effective": snapshot["effective"],
          "checkedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
          "interactionReviewNeeded": needs_review}
output.write_text(json.dumps(status, separators=(",", ":")), encoding="utf-8")
if needs_review:
    print("::warning::New Wizards rules are available. Guided interaction checks require review.")
