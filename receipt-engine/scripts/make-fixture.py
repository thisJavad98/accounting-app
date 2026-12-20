#!/usr/bin/env python3
"""Render a high-contrast synthetic bank receipt for local OCR checks."""

from __future__ import annotations

import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
TEXT = ROOT / "fixtures" / "bank-success-image.txt"
OUT = ROOT / "fixtures" / "bank-success.png"
SWIFT = ROOT / "scripts" / "render-fixture.swift"


def render_with_core_text() -> bool:
    swift = shutil.which("swift")
    if not swift or not SWIFT.is_file():
        return False
    subprocess.check_call([swift, str(SWIFT), str(TEXT), str(OUT)])
    return True


def render_with_pillow() -> None:
    from PIL import Image, ImageDraw, ImageFont

    def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        for path in (
            "/System/Library/Fonts/GeezaPro.ttc",
            "/System/Library/Fonts/SFArabic.ttf",
            "/System/Library/Fonts/Supplemental/Tahoma.ttf",
            "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
        ):
            if pathlib.Path(path).is_file():
                return ImageFont.truetype(path, size)
        return ImageFont.load_default()

    image = Image.new("RGB", (900, 1200), (236, 232, 220))
    draw = ImageDraw.Draw(image)
    title = font(42)
    body = font(34)
    y = 80
    for index, line in enumerate(TEXT.read_text(encoding="utf-8").splitlines()):
        draw.text((70, y), line, fill=(18, 18, 18), font=title if index == 0 else body)
        y += 90
    image.save(OUT)
    print(OUT)


def main() -> None:
    if render_with_core_text():
        return
    print("Core Text renderer unavailable; falling back to Pillow", file=sys.stderr)
    render_with_pillow()


if __name__ == "__main__":
    main()
