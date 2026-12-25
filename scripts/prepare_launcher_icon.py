from pathlib import Path
from collections import deque
from PIL import Image, ImageFilter

ROOT = Path("android/app/src/main/res")
SOURCE = ROOT / "mipmap-xxxhdpi" / "ic_launcher.png"
if not SOURCE.exists():
    raise SystemExit(f"Original launcher icon not found: {SOURCE}")

image = Image.open(SOURCE).convert("RGB")
width, height = image.size
pixels = image.load()
visited = bytearray(width * height)
queue = deque()

def is_background(x, y):
    r, g, b = pixels[x, y]
    return min(r, g, b) > 198 and max(r, g, b) - min(r, g, b) < 24 and (r + g + b) / 3 > 207

for x in range(width):
    for y in (0, height - 1):
        if is_background(x, y):
            visited[y * width + x] = 1
            queue.append((x, y))
for y in range(height):
    for x in (0, width - 1):
        index = y * width + x
        if not visited[index] and is_background(x, y):
            visited[index] = 1
            queue.append((x, y))

while queue:
    x, y = queue.popleft()
    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
        if 0 <= nx < width and 0 <= ny < height:
            index = ny * width + nx
            if not visited[index] and is_background(nx, ny):
                visited[index] = 1
                queue.append((nx, ny))

alpha = Image.new("L", (width, height), 255)
mask_pixels = alpha.load()
for y in range(height):
    for x in range(width):
        if visited[y * width + x]:
            mask_pixels[x, y] = 0
alpha = alpha.filter(ImageFilter.GaussianBlur(0.55))
rgba = image.convert("RGBA")
rgba.putalpha(alpha)
bounds = alpha.point(lambda value: 255 if value > 12 else 0).getbbox()
if not bounds:
    raise SystemExit("Icon artwork became empty after background removal")
artwork = rgba.crop(bounds)

# Keep the original smiling alarm-clock artwork and red five, enlarge it,
# and place it on a genuinely transparent square canvas.
max_dimension = 184
scale = min(max_dimension / artwork.width, max_dimension / artwork.height)
new_size = (round(artwork.width * scale), round(artwork.height * scale))
artwork = artwork.resize(new_size, Image.Resampling.LANCZOS)
canvas = Image.new("RGBA", (192, 192), (0, 0, 0, 0))
canvas.alpha_composite(artwork, ((192 - new_size[0]) // 2, (192 - new_size[1]) // 2))

for density, size in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    for filename in ("ic_launcher.png", "ic_launcher_round.png"):
        target = ROOT / f"mipmap-{density}" / filename
        target.parent.mkdir(parents=True, exist_ok=True)
        canvas.resize((size, size), Image.Resampling.LANCZOS).save(target, optimize=True)
        check = Image.open(target)
        if check.mode != "RGBA" or check.getpixel((0, 0))[3] != 0:
            raise SystemExit(f"Transparency verification failed: {target}")
print("Launcher icon rebuilt: original artwork enlarged, background transparent; all 10 density assets verified.")
