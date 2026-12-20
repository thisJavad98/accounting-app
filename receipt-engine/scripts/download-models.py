#!/usr/bin/env python3
"""Download PP-OCRv5 ONNX models and write character dictionaries."""

from __future__ import annotations

import hashlib
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"

FILES = {
    "det.onnx": "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/main/inference.onnx",
    "fa_rec.onnx": "https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.onnx",
    "latin_rec.onnx": "https://huggingface.co/PaddlePaddle/latin_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.onnx",
    "fa.yml": "https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.yml",
    "latin.yml": "https://huggingface.co/PaddlePaddle/latin_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.yml",
}

CHECKSUMS = {
    "det.onnx": "a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d",
    "fa_rec.onnx": "799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110",
    "latin_rec.onnx": "7888113072263cb471b93f66dd5e2ad70548dc526fa1ace760d0d973dd121498",
    "fa.yml": "21368419e6c016c31db55d316d59e11c128e1913e6e6fe10287084710043d3a6",
    "latin.yml": "0bbe984570f597af3638e50bdf2e8276f3ab26a61966096538b3b0d1849f5c84",
}


def download(url: str, dest: pathlib.Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"downloading {dest.name}")
    try:
        urllib.request.urlretrieve(url, dest)
    except Exception:
        import subprocess
        subprocess.check_call(["curl", "-fL", "--retry", "3", "-o", str(dest), url])


def sha256(path: pathlib.Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def extract_dict(yml_path: pathlib.Path, dest: pathlib.Path) -> None:
    chars: list[str] = []
    in_dict = False
    for raw in yml_path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        if line.startswith("  character_dict:"):
            in_dict = True
            continue
        if in_dict:
            if line.startswith("  ") and not line.startswith("  -"):
                break
            if line.startswith("  - "):
                value = line[4:]
                if value.startswith("'") and value.endswith("'"):
                    value = value[1:-1].replace("''", "'")
                elif value.startswith('"') and value.endswith('"'):
                    value = value[1:-1]
                chars.append(value)
    dest.write_text("\n".join(chars) + "\n", encoding="utf-8")
    print(f"wrote {dest.name} ({len(chars)} chars)")


def main() -> int:
    MODELS.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        dest = MODELS / name
        expected = CHECKSUMS[name]
        if dest.is_file() and sha256(dest) == expected:
            print(f"{name} already present")
            continue
        download(url, dest)
        digest = sha256(dest)
        print(f"{name} sha256={digest}")
        if digest != expected:
            print(f"checksum mismatch for {name}: expected {expected}", file=sys.stderr)
            return 1
    extract_dict(MODELS / "fa.yml", MODELS / "fa_dict.txt")
    extract_dict(MODELS / "latin.yml", MODELS / "latin_dict.txt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
