"""Cuts the person out of the plate: writes a matte, white where the person is.

Runs RobustVideoMatting (a recurrent model, so frames go through in order and its memory is
carried from one to the next) on the GPU, one frame at a time. Frames are read from ffmpeg
and the matte is written back to it as greyscale video, so nothing but the model lives in
this process.

The model is the project's published TorchScript file, loaded as data. It is GPL-3.0
licensed, is downloaded by the tool into the studio folder and is never part of this
repository.
"""

import argparse
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("plate")
    parser.add_argument("out")
    parser.add_argument("--model", required=True)
    parser.add_argument("--width", type=int, required=True)
    parser.add_argument("--height", type=int, required=True)
    parser.add_argument("--fps", type=int, required=True)
    # 0.4 suits a person filling a 1080-wide frame; lower it only for far wider shots.
    parser.add_argument("--downsample", type=float, default=0.4)
    args = parser.parse_args()

    import numpy as np
    import torch

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = torch.jit.load(args.model, map_location=device).eval()

    size = args.width * args.height * 3
    reader = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", args.plate, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    writer = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{args.width}x{args.height}", "-r", str(args.fps), "-i", "-",
         "-c:v", "libx264", "-preset", "medium", "-crf", "10", "-pix_fmt", "yuv420p", "-color_range", "pc", "-an", args.out],
        stdin=subprocess.PIPE,
    )

    frames = 0
    memory = [None] * 4
    with torch.no_grad():
        while True:
            raw = reader.stdout.read(size)
            if len(raw) < size:
                break
            frame = np.frombuffer(raw, dtype=np.uint8).reshape(args.height, args.width, 3)
            source = torch.from_numpy(frame.copy()).to(device).permute(2, 0, 1).unsqueeze(0).float().div(255)
            _, alpha, *memory = model(source, *memory, args.downsample)
            writer.stdin.write(alpha[0, 0].clamp(0, 1).mul(255).round().byte().cpu().numpy().tobytes())
            frames += 1
            if frames % 60 == 0:
                print(f"{frames} frames", file=sys.stderr, flush=True)

    writer.stdin.close()
    if writer.wait() != 0 or reader.wait() != 0:
        raise SystemExit("ffmpeg failed while reading the plate or writing the matte")
    if frames == 0:
        raise SystemExit("the plate has no frames")
    print(f"{frames} frames on {device}")


if __name__ == "__main__":
    main()
