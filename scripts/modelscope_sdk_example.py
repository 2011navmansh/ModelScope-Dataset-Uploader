"""Reference implementation of the adaptive batch-commit upload flow.

The desktop app runs the same logic in Rust against the REST endpoints. This
script mirrors it with the official Python SDK, where each batch is committed
once with ``HubApi.upload_folder`` instead of one ``upload_file`` call per file:

    pip install modelscope
    python scripts/modelscope_sdk_example.py --token ms-xxx --name my-dataset \
        --endpoint https://www.modelscope.ai --files ./data/train.jsonl ./data/labels.csv

It scans first, sizes batches by the same rules, waits between commits, backs
off for 60 seconds on HTTP 429 / E1021, and records committed batches in a
local checkpoint file so an interrupted run can resume.
"""

import argparse
import json
import math
import time
from pathlib import Path

from modelscope.hub.api import HubApi
from modelscope.hub.constants import Licenses

LICENSE_CHOICES = {
    "Apache License 2.0": Licenses.APACHE_2_0,
    "MIT License": Licenses.MIT,
    "GPL-2.0": Licenses.GPL_2_0,
    "GPL-3.0": Licenses.GPL_3_0,
    "LGPL-2.1": Licenses.LGPL_2_1,
    "LGPL-3.0": Licenses.LGPL_3_0,
}

MAX_BATCH_BYTES = 3 * 1024**3  # 3 GB per commit
RATE_LIMIT_COOLDOWN = 60  # seconds, mandated after E1021


def batch_size_for_count(total_files: int) -> int:
    if total_files <= 0:
        return 0
    if total_files == 1:
        return 1
    if total_files <= 15:
        return 2
    if total_files <= 100:
        return max(5, math.ceil(total_files / 5))
    if total_files <= 500:
        return math.ceil(total_files / 5)
    return min(400, max(200, math.ceil(total_files / 5)))


def scan_and_plan(files: list[Path]) -> tuple[int, int, int, list[list[Path]]]:
    """Pre-upload scan: total files, total bytes, batch size and batches."""
    sizes = [path.stat().st_size for path in files]
    total_files = len(files)
    total_size = sum(sizes)
    batch_size = batch_size_for_count(total_files)

    batches: list[list[Path]] = []
    current: list[Path] = []
    current_bytes = 0
    for path, size in zip(files, sizes):
        if current and (len(current) >= batch_size or current_bytes + size > MAX_BATCH_BYTES):
            batches.append(current)
            current, current_bytes = [], 0
        current.append(path)
        current_bytes += size
    if current:
        batches.append(current)
    return total_files, total_size, batch_size, batches


def is_rate_limit(error: Exception) -> bool:
    text = f"{type(error).__name__} {error}".lower()
    return "e1021" in text or "commit frequency" in text or "429" in text or "too many requests" in text


def upload_batch(api: HubApi, repo_id: str, batch: list[Path], index: int) -> None:
    """Stage symlinks and commit the whole batch in a single upload_folder call."""
    import os
    import tempfile

    with tempfile.TemporaryDirectory(prefix="msdu-batch-") as staging:
        patterns = []
        for source in batch:
            link = Path(staging) / source.name
            os.symlink(str(source.resolve()), str(link))
            patterns.append(source.name)

        commit_message = f"Upload {len(batch)} file(s) with Dataset Uploader (batch {index + 1})"
        delays = [RATE_LIMIT_COOLDOWN, RATE_LIMIT_COOLDOWN, 120, 180, 300]
        for attempt, delay in enumerate(delays):
            try:
                api.upload_folder(
                    repo_id=repo_id,
                    path_or_fileobj=staging,
                    path_in_repo="",
                    repo_type="dataset",
                    commit_message=commit_message,
                    allow_patterns=patterns,
                )
                return
            except Exception as error:  # noqa: BLE001 - SDK raises several error types
                if not is_rate_limit(error) or attempt == len(delays) - 1:
                    raise
                print(f"  Commit rate limit (E1021/429). Waiting {delay}s before retry {attempt + 2}…")
                time.sleep(delay)


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a dataset and upload it in adaptive batches")
    parser.add_argument("--token", required=True, help="ModelScope SDK token")
    parser.add_argument("--endpoint", default="https://www.modelscope.ai")
    parser.add_argument("--name", required=True, help="Dataset repository name")
    parser.add_argument("--license", default="Apache License 2.0", choices=LICENSE_CHOICES)
    parser.add_argument("--files", nargs="+", required=True)
    parser.add_argument("--cooldown", type=int, default=6, help="Seconds between batch commits")
    parser.add_argument("--checkpoint", default="msdu-checkpoint.json")
    args = parser.parse_args()

    files = [path for raw in args.files for path in (Path(raw).rglob("*") if Path(raw).is_dir() else [Path(raw)])]
    files = [path for path in files if path.is_file()]
    if not files:
        raise SystemExit("No files found in the supplied paths.")

    total_files, total_size, batch_size, batches = scan_and_plan(files)
    print(
        f"Scan complete: {total_files} files, {total_size / 1024**2:.1f} MB, "
        f"{batch_size} files/commit, {len(batches)} commit(s) planned."
    )

    checkpoint_path = Path(args.checkpoint)
    state = json.loads(checkpoint_path.read_text()) if checkpoint_path.exists() else {}
    committed = set(state.get(args.name, []))

    api = HubApi(endpoint=args.endpoint, token=args.token)
    user = api.get_user_info()
    repo_id = f"{user}/{args.name}"

    if not committed:
        api.create_dataset(
            dataset_name=args.name,
            namespace=user,
            visibility=5,  # 5 = public, 1 = private
            license=LICENSE_CHOICES[args.license],
        )

    for index, batch in enumerate(batches):
        if index in committed:
            print(f"Batch {index + 1}/{len(batches)} already committed — skipping.")
            continue
        if index > 0:
            time.sleep(args.cooldown)
        print(f"Committing batch {index + 1}/{len(batches)} ({len(batch)} file(s))…")
        upload_batch(api, repo_id, batch, index)
        committed.add(index)
        state[args.name] = sorted(committed)
        checkpoint_path.write_text(json.dumps(state, indent=2))
        print(f"  Checkpoint saved ({len(committed)}/{len(batches)} batches committed).")

    print(f"Done: {args.endpoint}/datasets/{repo_id}/files")


if __name__ == "__main__":
    main()
