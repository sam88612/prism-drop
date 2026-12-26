#!/usr/bin/env python3
"""Generate crisp PNG icons and store cover art for Prism Drop using pure Python (zero dependencies)."""

import math
import os
import struct
import zlib


def write_png(path, width, height, pixels_rgba):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        start = y * stride
        raw.extend(pixels_rgba[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def clamp(v):
    return max(0, min(255, int(v)))


def draw_orb_icon(size):
    buf = bytearray(size * size * 4)
    cx = cy = size / 2.0
    orbs = [
        (0.50, 0.52, 0.34, (192, 132, 252), (91, 33, 182)),
        (0.28, 0.72, 0.19, (56, 189, 248), (2, 132, 199)),
        (0.75, 0.70, 0.17, (250, 204, 21), (202, 138, 4)),
        (0.70, 0.27, 0.13, (52, 211, 153), (5, 150, 105)),
    ]

    for y in range(size):
        ny = y / size
        for x in range(size):
            nx = x / size
            # Deep obsidian-violet radial background
            dx0 = (x - cx) / size
            dy0 = (y - cy) / size
            d0 = math.hypot(dx0, dy0)
            r = clamp(12 + max(0.0, 0.65 - d0) * 34)
            g = clamp(16 + max(0.0, 0.65 - d0) * 28)
            b = clamp(36 + max(0.0, 0.65 - d0) * 65)

            for ox, oy, rad, col_a, col_b in orbs:
                dx = nx - ox
                dy = ny - oy
                dist = math.hypot(dx, dy)
                if dist < rad * 1.45:
                    # Soft glow halo
                    glow = max(0.0, 1.0 - dist / (rad * 1.45)) ** 2 * 0.38
                    r = clamp(r + col_a[0] * glow)
                    g = clamp(g + col_a[1] * glow)
                    b = clamp(b + col_a[2] * glow)

                if dist <= rad:
                    # Specular radial shading
                    hx = (dx + rad * 0.32) / rad
                    hy = (dy + rad * 0.32) / rad
                    hd = min(1.0, math.hypot(hx, hy))
                    t = hd
                    or_ = col_a[0] * (1 - t) + col_b[0] * t
                    og_ = col_a[1] * (1 - t) + col_b[1] * t
                    ob_ = col_a[2] * (1 - t) + col_b[2] * t
                    spec = max(0.0, 1.0 - hd * 2.1) ** 2 * 220
                    aa = min(1.0, (rad - dist) * size * 0.8)
                    r = clamp(r * (1 - aa) + min(255, or_ + spec) * aa)
                    g = clamp(g * (1 - aa) + min(255, og_ + spec) * aa)
                    b = clamp(b * (1 - aa) + min(255, ob_ + spec) * aa)

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = 255

    return buf


def draw_cover(width, height):
    buf = bytearray(width * height * 4)
    orbs = [
        (0.50, 0.50, 0.28, (192, 132, 252), (109, 40, 217)),
        (0.24, 0.62, 0.19, (56, 189, 248), (3, 105, 161)),
        (0.76, 0.60, 0.21, (251, 146, 60), (194, 65, 12)),
        (0.35, 0.30, 0.13, (52, 211, 153), (5, 150, 105)),
        (0.68, 0.26, 0.14, (244, 114, 182), (190, 24, 93)),
        (0.14, 0.28, 0.09, (250, 204, 21), (161, 98, 7)),
        (0.88, 0.30, 0.10, (129, 140, 248), (55, 48, 163)),
    ]
    aspect = width / height
    for y in range(height):
        ny = y / height
        for x in range(width):
            nx = x / width
            r = clamp(9 + (1 - ny) * 14)
            g = clamp(13 + (1 - ny) * 16)
            b = clamp(32 + (1 - ny) * 38)

            for ox, oy, rad, col_a, col_b in orbs:
                dx = (nx - ox) * aspect
                dy = ny - oy
                dist = math.hypot(dx, dy)
                if dist < rad * 1.55:
                    glow = max(0.0, 1.0 - dist / (rad * 1.55)) ** 2 * 0.32
                    r = clamp(r + col_a[0] * glow)
                    g = clamp(g + col_a[1] * glow)
                    b = clamp(b + col_a[2] * glow)
                if dist <= rad:
                    hx = (dx + rad * 0.32) / rad
                    hy = (dy + rad * 0.32) / rad
                    hd = min(1.0, math.hypot(hx, hy))
                    or_ = col_a[0] * (1 - hd) + col_b[0] * hd
                    og_ = col_a[1] * (1 - hd) + col_b[1] * hd
                    ob_ = col_a[2] * (1 - hd) + col_b[2] * hd
                    spec = max(0.0, 1.0 - hd * 2.1) ** 2 * 225
                    aa = min(1.0, (rad - dist) * height * 0.9)
                    r = clamp(r * (1 - aa) + min(255, or_ + spec) * aa)
                    g = clamp(g * (1 - aa) + min(255, og_ + spec) * aa)
                    b = clamp(b * (1 - aa) + min(255, ob_ + spec) * aa)

            idx = (y * width + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = 255
    return buf


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    assets = os.path.join(root, "assets")
    write_png(os.path.join(assets, "icon-192.png"), 192, 192, draw_orb_icon(192))
    write_png(os.path.join(assets, "icon-512.png"), 512, 512, draw_orb_icon(512))
    write_png(os.path.join(assets, "cover-1280x720.png"), 640, 360, draw_cover(640, 360))
    print("Generated Prism Drop assets successfully.")
