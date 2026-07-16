#!/usr/bin/env python3
"""Build a store-upload zip for AMO / Chrome Web Store. Pure standard library:

    python3 scripts/package-for-store.py [--include-readme] [--firefox]

Copies only manifest.json, icons/ and src/ into dist/aqd-store-upload-<ts>/
and zips it with the manifest at the ZIP ROOT and FORWARD-SLASH entry paths
(Python's zipfile guarantees this on every OS — Mozilla's linter rejects
archives whose entries use Windows backslashes).

--firefox strips the Chrome-only background.service_worker key from the
packaged manifest (Firefox uses background.scripts). Only needed if a store
scan complains about the dual-key background; both stores normally accept
the shared zip.
"""
import argparse
import datetime
import json
import os
import shutil
import zipfile

INCLUDE = ["manifest.json", "icons", "src"]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--include-readme", action="store_true", help="also pack README.md")
    ap.add_argument(
        "--firefox",
        action="store_true",
        help="strip background.service_worker from the packaged manifest",
    )
    args = ap.parse_args()

    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ts = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    suffix = "-firefox" if args.firefox else ""
    stage = os.path.join(root, "dist", f"aqd-store-upload-{ts}{suffix}")
    os.makedirs(stage)

    items = INCLUDE + (["README.md"] if args.include_readme else [])
    for item in items:
        src = os.path.join(root, item)
        if os.path.isdir(src):
            shutil.copytree(src, os.path.join(stage, item))
        else:
            shutil.copy2(src, os.path.join(stage, item))

    if args.firefox:
        manifest_path = os.path.join(stage, "manifest.json")
        with open(manifest_path) as fh:
            manifest = json.load(fh)
        manifest.get("background", {}).pop("service_worker", None)
        with open(manifest_path, "w") as fh:
            json.dump(manifest, fh, indent=2)
            fh.write("\n")

    zip_path = stage + ".zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for dirpath, _dirnames, filenames in os.walk(stage):
            for name in sorted(filenames):
                full = os.path.join(dirpath, name)
                # arcname relative to the staging dir => manifest.json at zip root
                zf.write(full, os.path.relpath(full, stage))

    print(f"staged:  {stage}")
    print(f"upload:  {zip_path}")


if __name__ == "__main__":
    main()
