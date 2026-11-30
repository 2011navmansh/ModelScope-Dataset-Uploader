"""Generate the app icons (blue dataset tile with an upload badge)."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src-tauri" / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def render(size: int) -> Image.Image:
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    pad = int(size * 0.06 * scale)
    box = (pad, pad, size * scale - pad, size * scale - pad)
    draw.rounded_rectangle(box, radius=int(size * 0.22 * scale), fill=(59, 130, 246, 255))

    cx, cy = size * scale / 2, size * scale / 2
    width = size * 0.40 * scale
    height = size * 0.09 * scale
    gap = size * 0.13 * scale
    for index, y in enumerate([cy - gap, cy, cy + gap]):
        draw.ellipse(
            (cx - width / 2, y - height / 2, cx + width / 2, y + height / 2),
            outline=(255, 255, 255, 255),
            width=max(2, int(size * 0.035 * scale)),
        )
    draw.line(
        (cx - width / 2, cy - gap, cx - width / 2, cy + gap),
        fill=(255, 255, 255, 255),
        width=max(2, int(size * 0.035 * scale)),
    )
    draw.line(
        (cx + width / 2, cy - gap, cx + width / 2, cy + gap),
        fill=(255, 255, 255, 255),
        width=max(2, int(size * 0.035 * scale)),
    )

    badge_r = size * 0.145 * scale
    bx, by = size * scale - pad - badge_r * 0.45, size * scale - pad - badge_r * 0.45
    draw.ellipse(
        (bx - badge_r, by - badge_r, bx + badge_r, by + badge_r),
        fill=(255, 255, 255, 255),
    )
    draw.line(
        (bx, by + badge_r * 0.45, bx, by - badge_r * 0.45),
        fill=(59, 130, 246, 255),
        width=max(2, int(size * 0.045 * scale)),
    )
    draw.line(
        (bx - badge_r * 0.4, by - badge_r * 0.05, bx, by - badge_r * 0.48),
        fill=(59, 130, 246, 255),
        width=max(2, int(size * 0.045 * scale)),
    )
    draw.line(
        (bx + badge_r * 0.4, by - badge_r * 0.05, bx, by - badge_r * 0.48),
        fill=(59, 130, 246, 255),
        width=max(2, int(size * 0.045 * scale)),
    )

    return canvas.resize((size, size), Image.Resampling.LANCZOS)


for dimension in (32, 128, 256):
    image = render(dimension)
    name = "128x128@2x.png" if dimension == 256 else f"{dimension}x{dimension}.png"
    image.save(OUT / name)

icon = render(256)
icon.save(OUT / "icon.png")
icon.save(OUT / "icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(f"Wrote icons to {OUT}")
