"""Cuts the people out of a photograph: writes a PNG whose alpha is the matte.

The output is white everywhere and opaque only where a person is, so the page can use it
as a mask as it is. The model is RobustVideoMatting, which is made for video and keeps a
memory from frame to frame; a photograph is shown to it a few times so that memory settles.

ffmpeg reads the photograph and writes the PNG, so nothing but the model lives here. The
model is GPL-3.0, lives in the studio folder and is never part of this repository.
"""

import argparse
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("photo")
    parser.add_argument("out")
    parser.add_argument("--model", required=True)
    args = parser.parse_args()

    import numpy as np
    import torch

    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", args.photo],
        capture_output=True, text=True, check=True,
    )
    width, height = (int(value) for value in probe.stdout.strip().split(",")[:2])
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", args.photo, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    ).stdout
    frame = np.frombuffer(raw, dtype=np.uint8).reshape(height, width, 3)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = torch.jit.load(args.model, map_location=device).eval()
    source = torch.from_numpy(frame.copy()).to(device).permute(2, 0, 1).unsqueeze(0).float().div(255)
    # The model looks for the person in a copy about 680 pixels on its short side, whatever the photograph's size.
    downsample = min(1.0, max(0.25, 680 / min(width, height)))

    memory = [None] * 4
    with torch.no_grad():
        for _ in range(4):
            _, alpha, *memory = model(source, *memory, downsample)

    matte = alpha[0, 0].clamp(0, 1).mul(255).round().byte().cpu().numpy()
    pixels = np.stack([np.full_like(matte, 255), matte], axis=-1)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "ya8", "-s", f"{width}x{height}", "-i", "-", "-frames:v", "1", "-update", "1", args.out],
        input=pixels.tobytes(), check=True,
    )
    print(f"{width}x{height} on {device}, {matte.mean() / 255:.0%} of the photograph is a person")


if __name__ == "__main__":
    main()
