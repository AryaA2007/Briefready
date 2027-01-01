"""
Runs backend/tests/samples/requests.json through the BriefReady backend pipeline within
free-tier rate limits (delay between calls) and reports unsupported confirmations.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from briefready.evidence import verify_and_label_items
from briefready.gemini_client import extract_with_gemini


def main() -> None:
    samples_path = Path(__file__).parent / "samples" / "requests.json"
    samples = json.loads(samples_path.read_text(encoding="utf-8"))

    total_items = 0
    total_blocked = 0
    ai_ok = 0

    for idx, sample in enumerate(samples):
        print(f"[{idx + 1}/{len(samples)}] {sample['name']}")
        res, cached, err = extract_with_gemini(sample["text"])
        if res is None:
            print(f"  -> AI unavailable: {err}")
        else:
            ai_ok += 1
            items, blocked = verify_and_label_items(sample["text"], res.items, source_kind="original")
            total_items += len(items)
            total_blocked += blocked
            confirmed = sum(1 for i in items if i.label == "Confirmed" and not i.excluded)
            print(f"  -> cached={cached} | verified={len(items)} | confirmed={confirmed} | blocked_no_quote={blocked}")

        if idx < len(samples) - 1:
            time.sleep(4.5)  # stay comfortably under 15 req/min

    print("\n--- SUMMARY ---")
    print(f"Samples with AI response: {ai_ok}/{len(samples)}")
    print(f"Total verified items: {total_items}")
    print(f"Total blocked (unsupported) items: {total_blocked}")


if __name__ == "__main__":
    main()
