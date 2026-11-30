"""Optional reference: the same create + upload flow through the official Python SDK.

The desktop app itself calls the ModelScope REST endpoints directly from Rust
(the SDK's wire protocol). This script is provided for parity and testing:

    pip install modelscope
    python scripts/modelscope_sdk_example.py --token ms-xxx --name my-dataset \
        --endpoint https://www.modelscope.ai --files ./data/train.jsonl ./data/labels.csv
"""

import argparse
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


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a public ModelScope dataset and upload files")
    parser.add_argument("--token", required=True, help="ModelScope SDK token")
    parser.add_argument("--endpoint", default="https://www.modelscope.ai")
    parser.add_argument("--name", required=True, help="Dataset repository name")
    parser.add_argument("--license", default="Apache License 2.0", choices=LICENSE_CHOICES)
    parser.add_argument("--files", nargs="+", required=True)
    args = parser.parse_args()

    api = HubApi(endpoint=args.endpoint, token=args.token)
    user = api.get_user_info()  # validates the token
    print(f"Authenticated as {user}")

    api.create_dataset(
        dataset_name=args.name,
        namespace=user,
        visibility=5,  # 5 = public, 1 = private
        license=LICENSE_CHOICES[args.license],
    )

    for raw_path in args.files:
        path = Path(raw_path)
        api.upload_file(
            path_or_fileobj=str(path),
            path_in_repo=path.name,
            repo_id=f"{user}/{args.name}",
            repo_type="dataset",
            commit_message=f"Upload {path.name} with Dataset Uploader",
        )
        print(f"Uploaded {path.name}")

    print(f"https://www.modelscope.ai/datasets/{user}/{args.name}")


if __name__ == "__main__":
    main()
