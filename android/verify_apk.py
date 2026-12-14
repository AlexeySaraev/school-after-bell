#!/usr/bin/env python3
"""Verify Android package identity and byte-for-byte browser asset parity."""
import argparse
import hashlib
import os
from pathlib import Path
import subprocess
from zipfile import ZipFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("browser_html", type=Path)
    parser.add_argument("--build-tools", type=Path)
    args = parser.parse_args()
    build_tools = args.build_tools
    if build_tools is None:
        sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
        if not sdk:
            parser.error("Set ANDROID_HOME or pass --build-tools.")
        choices = sorted((Path(sdk) / "build-tools").glob("*/aapt2*"), reverse=True)
        if not choices:
            parser.error("Android Build Tools containing aapt2 not found.")
        build_tools = choices[0].parent
    aapt = build_tools / ("aapt2.exe" if os.name == "nt" else "aapt2")
    apksigner = build_tools / ("apksigner.bat" if os.name == "nt" else "apksigner")
    expected = args.browser_html.read_bytes()
    with ZipFile(args.apk) as archive:
        assets = [name for name in archive.namelist() if name.startswith("assets/") and not name.endswith("/")]
        if assets != ["assets/index.html"]:
            raise SystemExit("Unexpected Android asset entries: " + repr(assets))
        actual = archive.read("assets/index.html")
    if actual != expected:
        raise SystemExit("Android's packaged game is not equal to the browser HTML.")
    badging = subprocess.check_output([str(aapt), "dump", "badging", str(args.apk)], text=True, encoding="utf-8")
    if "package: name='ru.schoolafterbell.game'" not in badging:
        raise SystemExit("Unexpected Android package name.")
    if not any(key in badging for key in ("minSdkVersion:'26'", "sdkVersion:'26'")) or "targetSdkVersion:'36'" not in badging:
        raise SystemExit("Unexpected minimum or target Android SDK.")
    permissions = subprocess.check_output([str(aapt), "dump", "permissions", str(args.apk)], text=True)
    if "uses-permission:" in permissions or "uses-permission-sdk" in permissions:
        raise SystemExit("Offline app must not request Android permissions:\n" + permissions)
    subprocess.check_call([str(apksigner), "verify", "--verbose", "--print-certs", str(args.apk)])
    print("Asset SHA-256:", hashlib.sha256(actual).hexdigest())
    print("APK SHA-256:", hashlib.sha256(args.apk.read_bytes()).hexdigest())
    print("Verified: signed APK; package ru.schoolafterbell.game; no permissions; exact browser asset.")


if __name__ == "__main__":
    main()

