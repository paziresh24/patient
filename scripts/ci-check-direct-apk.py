#!/usr/bin/env python3
"""Guard the direct-download APK shipped at public/apps/paziresh24.apk (stdlib only).

History: the file used to be copied onto the server by hand; a deploy wiped it and the /app
download button pointed at a 404 for weeks (2026-08). It now ships in this repo, and this check
blocks a merge that would remove it or replace it with the wrong thing:

  * it exists, is a zip, and is our package (not an HTML page or another app);
  * it is the direct-download flavour, so its users are counted as download_source=direct;
  * it carries an APK Signature Scheme v2 block whose certificate is our upload key — an APK
    signed with any other key cannot update the app people already have installed;
  * the /app page still links it.

Usage: python3 scripts/ci-check-direct-apk.py [path]   (exit 1 on any failure)
"""
from __future__ import annotations

import hashlib
import json
import re
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APK = ROOT / "public" / "apps" / "paziresh24.apk"
STORES = ROOT / "src" / "modules" / "appDownload" / "constants" / "stores.ts"
PACKAGE_ID = "com.paziresh24.paziresh24"
# SHA-256 of the upload certificate (CN=nabz 24) that signs every published build.
UPLOAD_CERT_SHA256 = "a3b98ddc9d9be4ce09e38f83d43067050a94c590e91f2305c7eccc809c748ecf"
V2_BLOCK_ID = 0x7109871A


def v2_certificates(data: bytes) -> list[bytes]:
    """DER certificates from every v2 signer (APK Signature Scheme v2 layout)."""
    eocd = data.rfind(b"PK\x05\x06")
    cd_offset = struct.unpack_from("<I", data, eocd + 16)[0]
    if data[cd_offset - 16:cd_offset] != b"APK Sig Block 42":
        raise ValueError("no APK Signing Block before the central directory")
    size = struct.unpack_from("<Q", data, cd_offset - 24)[0]
    pos, end = cd_offset - size, cd_offset - 24  # pairs sit between the two size fields
    certs: list[bytes] = []
    while pos < end:
        pair_len = struct.unpack_from("<Q", data, pos)[0]
        pair_id = struct.unpack_from("<I", data, pos + 8)[0]
        value = data[pos + 12:pos + 8 + pair_len]
        if pair_id == V2_BLOCK_ID:
            signers_len = struct.unpack_from("<I", value, 0)[0]
            p = 4
            while p < 4 + signers_len:
                signer_len = struct.unpack_from("<I", value, p)[0]
                signer = value[p + 4:p + 4 + signer_len]
                signed_data = signer[4:4 + struct.unpack_from("<I", signer, 0)[0]]
                digests_len = struct.unpack_from("<I", signed_data, 0)[0]
                q = 4 + digests_len
                certs_len = struct.unpack_from("<I", signed_data, q)[0]
                q += 4
                certs_end = q + certs_len
                while q < certs_end:
                    cert_len = struct.unpack_from("<I", signed_data, q)[0]
                    certs.append(signed_data[q + 4:q + 4 + cert_len])
                    q += 4 + cert_len
                p += 4 + signer_len
        pos += 8 + pair_len
    return certs


def check(path: Path) -> list[str]:
    if not path.is_file():
        return [f"{path} is missing — the /app direct-download button would 404"]
    data = path.read_bytes()
    errors: list[str] = []
    if not 500_000 < len(data) < 20_000_000:
        errors.append(f"implausible size {len(data)} bytes")
    try:
        zf = zipfile.ZipFile(path)
    except zipfile.BadZipFile:
        return errors + ["not a zip file (an error page saved under the APK name?)"]
    names = set(zf.namelist())
    for required in ("AndroidManifest.xml", "classes.dex", "res/raw/web_app_manifest.json"):
        if required not in names:
            errors.append(f"missing {required}")
    if "AndroidManifest.xml" in names and PACKAGE_ID.encode("utf-16-le") not in zf.read("AndroidManifest.xml"):
        errors.append(f"AndroidManifest.xml is not for {PACKAGE_ID}")
    if "res/raw/web_app_manifest.json" in names:
        start_url = json.loads(zf.read("res/raw/web_app_manifest.json")).get("start_url", "")
        if not re.search(r"[?&]download_source=direct(&|$)", start_url):
            errors.append(f"not the direct-download build: start_url={start_url!r}")
        if not re.search(r"[?&]version_name=\d+\.\d+\.\d+-sd(&|$)", start_url):
            errors.append(f"version_name is not an -sd build: start_url={start_url!r}")
    try:
        fingerprints = {hashlib.sha256(c).hexdigest() for c in v2_certificates(data)}
    except (ValueError, struct.error) as exc:
        fingerprints = set()
        errors.append(f"cannot read the v2 signature: {exc}")
    if UPLOAD_CERT_SHA256 not in fingerprints:
        errors.append(f"not signed with the upload key (found {sorted(fingerprints) or 'no certificate'})")
    if "/apps/paziresh24.apk" not in STORES.read_text(encoding="utf-8"):
        errors.append("the /app page no longer links /apps/paziresh24.apk")
    return errors


def main() -> int:
    path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else APK
    errors = check(path)
    for e in errors:
        print(f"FAIL: {e}")
    if not errors:
        print(f"OK: {path.name} is our signed direct-download build")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
