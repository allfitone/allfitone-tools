"""Keeps only the people of a photograph's matte: writes a PNG whose alpha is them and nothing they hold.

The matting model cuts out whatever stands in front, so a barbell or a bench comes with the
person. Something set between a person and their weights needs the person alone. Three
models take a part each, because none does it by itself:

- a detector (Mask R-CNN, from torchvision) says where each person is, roughly;
- an outliner (Segment Anything) draws each one's edge inside that box;
- the matte that already exists gives the fine edge, hair and all, where the two agree.

The edge those leave is soft and a few pixels off, which shows as a dirty rim against a flat
colour. So the last step lays the matte back on the photograph itself: a guided filter moves
each edge onto the nearest change of light in the picture, and the result is drawn tight.

A photograph against the light hides its people in shadow, so the detector also looks at a
copy with the shadows lifted and the surer of the two views is the one that is outlined.

ffmpeg reads and writes the pictures. The weights live in the studio folder, never here.
"""

import argparse
import subprocess
import sys

# How sure the detector must be that something is a person.
SURE = 0.7
# The shadows are lifted by this gamma for the second look.
LIFT = 2.6
# The edge is laid on the photograph within this share of its short side, and trusts the picture this much.
EDGE_REACH = 0.006
EDGE_TRUST = 2e-4
# Where the laid edge goes from out to in. Starting late draws it a hair inside the person, so no rim of ground comes along.
EDGE_FROM, EDGE_TO = 0.4, 0.75


def read(args, shape):
    import numpy as np

    raw = subprocess.run(["ffmpeg", "-v", "error", *args, "-frames:v", "1", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.uint8).reshape(shape)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("photo")
    parser.add_argument("matte")
    parser.add_argument("out")
    parser.add_argument("--outliner", required=True)
    args = parser.parse_args()

    import numpy as np
    import torch
    import torch.nn.functional as F
    from segment_anything import SamPredictor, sam_model_registry
    from torchvision.models.detection import MaskRCNN_ResNet50_FPN_V2_Weights, maskrcnn_resnet50_fpn_v2

    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", args.photo],
        capture_output=True, text=True, check=True,
    )
    width, height = (int(value) for value in probe.stdout.strip().split(",")[:2])
    frame = read(["-i", args.photo, "-pix_fmt", "rgb24"], (height, width, 3))
    # Scaled, in case the matte was made from another export of the photograph.
    fine = read(["-i", args.matte, "-vf", f"alphaextract,scale={width}:{height}", "-pix_fmt", "gray"], (height, width))

    device = "cuda" if torch.cuda.is_available() else "cpu"
    fine = torch.from_numpy(fine.copy()).to(device).float().div(255)
    source = torch.from_numpy(frame.copy()).to(device).permute(2, 0, 1).float().div(255)

    weights = MaskRCNN_ResNet50_FPN_V2_Weights.COCO_V1
    detector = maskrcnn_resnet50_fpn_v2(weights=weights).eval().to(device)
    person = weights.meta["categories"].index("person")
    views = []
    with torch.no_grad():
        for view in (source, source.pow(1 / LIFT)):
            found = detector([view])[0]
            keep = (found["labels"] == person) & (found["scores"] >= SURE)
            views.append((float(found["scores"][keep].sum()), view, found["boxes"][keep], found["masks"][keep][:, 0]))
    _, view, boxes, roughs = max(views, key=lambda entry: entry[0])
    del detector
    if device == "cuda":
        torch.cuda.empty_cache()
    if len(boxes) == 0:
        sys.exit("no person was found in the photograph")

    def grow(mask, radius):
        return F.max_pool2d(mask[None, None], 2 * radius + 1, 1, radius)[0, 0] if radius > 0 else mask

    def shrink(mask, radius):
        return 1 - grow(1 - mask, radius)

    def soften(mask, radius):
        return F.avg_pool2d(mask[None, None], 2 * radius + 1, 1, radius)[0, 0] if radius > 0 else mask

    # Every distance below is a share of the photograph's short side, so it holds at any size.
    unit = min(width, height)
    outliner = SamPredictor(sam_model_registry["vit_b"](checkpoint=args.outliner).to(device).eval())
    pixels = view.permute(1, 2, 0).mul(255).round().byte().cpu().numpy()
    people = torch.zeros((height, width), device=device)
    for box, rough in zip(boxes.round().int().tolist(), roughs):
        left, top, right, bottom = box
        # Each person is outlined in a crop of their own, so the outliner spends its resolution on them.
        pad = round(max(right - left, bottom - top) * 0.12)
        x0, y0, x1, y1 = max(0, left - pad), max(0, top - pad), min(width, right + pad), min(height, bottom + pad)
        outliner.set_image(np.ascontiguousarray(pixels[y0:y1, x0:x1]))
        # Points the detector is sure of, on a grid, so a limb in shadow is not left out.
        step = max(1, (right - left) // 9)
        sure = soften(rough, step // 4)
        points = [[x - x0, y - y0] for y in range(top + step // 2, bottom, step) for x in range(left + step // 2, right, step) if sure[y, x] > 0.9]
        prompt = {"box": np.array([left - x0, top - y0, right - x0, bottom - y0])}
        if points:
            prompt.update(point_coords=np.array(points), point_labels=np.ones(len(points)))
        _, scores, logits = outliner.predict(**prompt, multimask_output=True)
        masks, _, _ = outliner.predict(**prompt, mask_input=logits[int(np.argmax(scores))][None], multimask_output=False)
        outline = torch.from_numpy(masks[0]).to(device).float()
        # Opened, to drop the specks an outline leaves in the dark.
        speck = round(unit * 0.003)
        outline = grow(shrink(outline, speck), speck)
        # What the outliner could not tell from the dark behind it, the detector's rough shape fills from well inside.
        core = shrink((rough[y0:y1, x0:x1] > 0.5).float(), round(unit * 0.008))
        people[y0:y1, x0:x1] = torch.maximum(people[y0:y1, x0:x1], torch.maximum(outline, core))

    # The fine matte is trusted a little outside the outline; inside it the outline is enough.
    reach = soften(grow(people, round(unit * 0.004)), round(unit * 0.002))
    inside = soften(shrink(people, round(unit * 0.002)), round(unit * 0.0015))
    alpha = torch.maximum(torch.minimum(fine, reach), inside).clamp(0, 1)

    # The guide is the photograph's light with its shadows lifted, so a dark skin against a dark wall still has an edge.
    light = (source * torch.tensor([0.2126, 0.7152, 0.0722], device=device)[:, None, None]).sum(0).pow(1 / LIFT)
    radius = max(1, round(unit * EDGE_REACH))

    def mean(values):
        return F.avg_pool2d(values[None, None], 2 * radius + 1, 1, radius, count_include_pad=False)[0, 0]

    light_mean, alpha_mean = mean(light), mean(alpha)
    slope = (mean(light * alpha) - light_mean * alpha_mean) / (mean(light * light) - light_mean * light_mean + EDGE_TRUST)
    laid = mean(slope) * light + mean(alpha_mean - slope * light_mean)
    alpha = ((laid - EDGE_FROM) / (EDGE_TO - EDGE_FROM)).clamp(0, 1)
    alpha = alpha * alpha * (3 - 2 * alpha)

    matte = alpha.mul(255).round().byte().cpu().numpy()
    out = np.stack([np.full_like(matte, 255), matte], axis=-1)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "ya8", "-s", f"{width}x{height}", "-i", "-", "-frames:v", "1", "-update", "1", args.out],
        input=out.tobytes(), check=True,
    )
    print(f"{len(boxes)} found on {device}, {alpha.mean().item():.0%} of the photograph is people ({fine.mean().item():.0%} in the matte)")


if __name__ == "__main__":
    main()
