#!/usr/bin/env python3
"""Generate the original four-direction, three-frame player sprite sheet."""

from pathlib import Path

from PIL import Image


PALETTE = {
    ".": (0, 0, 0, 0),
    "o": (37, 31, 30, 255),
    "h": (112, 70, 47, 255),
    "s": (229, 184, 143, 255),
    "t": (91, 112, 130, 255),
    "e": (128, 151, 165, 255),
    "l": (48, 48, 53, 255),
}

# Each frame is a hand-drawn 16x16 grid, every row exactly 16 characters.
# "left" faces screen-left; "right" is its mirror. Heads and bodies are
# shared parts so the three frames of a direction only differ in the legs.
HEAD_FRONT = [
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...ohhsssshho...",
    "...ohsossosho...",
    "...osssssssso...",
    "....oossssoo....",
]
HEAD_BACK = [
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...ohhhhhhhho...",
    "...ohhhhhhhho...",
    "...ohhhhhhhho...",
    "....oohhhhoo....",
]
HEAD_LEFT = [
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...osshhhhhho...",
    "...osossshhho...",
    "..osssssssho....",
    "....oossssoo....",
]
BODY_FRONT = [
    ".....otttto.....",
    "....otttttto....",
    "...otettttteo...",
    "...ottttttttо...".replace("о", "o"),
    "...stttttttts...",
    "....otttttto....",
]
BODY_SIDE = [
    ".....otttto.....",
    "....otttttto....",
    "....otetttto....",
    "....otettttо....".replace("о", "o"),
    "....otsttttо....".replace("о", "o"),
    "....otttttto....",
]
LEGS_IDLE = ["....ollllllo....", "....oll..llo....", "....ooo..ooo...."]
LEGS_A = ["....ollllllo....", "....oll..ooo....", "....ooo........."]
LEGS_B = ["....ollllllo....", "....ooo..llo....", ".........ooo...."]
LEGS_SIDE_A = ["....ollllllo....", "...oll...llo....", "...ooo...ooo...."]
LEGS_SIDE_B = ["....ollllllo....", ".....olllo......", ".....ooooo......"]


def frames_for(head, body, legs):
    return [head + body + leg for leg in legs]


FRAMES = {
    "down": frames_for(HEAD_FRONT, BODY_FRONT, [LEGS_IDLE, LEGS_A, LEGS_B]),
    "up": frames_for(HEAD_BACK, BODY_FRONT, [LEGS_IDLE, LEGS_A, LEGS_B]),
    "left": frames_for(HEAD_LEFT, BODY_SIDE, [LEGS_SIDE_B, LEGS_SIDE_A, LEGS_SIDE_B]),
}


def mirror(grid):
    return [row[::-1] for row in grid]


def render_frame(image, grid, x, y):
    if len(grid) != 16:
        raise ValueError(f"Every sprite frame must have 16 rows: {grid!r}")
    for py, row in enumerate(grid):
        if len(row) != 16:
            raise ValueError(f"Sprite row {py} is {len(row)} wide, not 16: {row!r}")
        for px, symbol in enumerate(row):
            try:
                image.putpixel((x + px, y + py), PALETTE[symbol])
            except KeyError as error:
                raise ValueError(f"Unknown palette key {symbol!r}") from error


def main():
    image = Image.new("RGBA", (48, 64), PALETTE["."])
    direction_rows = [FRAMES["down"], FRAMES["up"], FRAMES["left"]]
    direction_rows.append([mirror(frame) for frame in FRAMES["left"]])
    for row, frames in enumerate(direction_rows):
        for column, grid in enumerate(frames):
            render_frame(image, grid, column * 16, row * 16)

    output = Path(__file__).resolve().parents[1] / "public" / "sprites" / "player.png"
    output.parent.mkdir(parents=True, exist_ok=True)
    image.save(output, optimize=True)
    print(f"Wrote {output} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
