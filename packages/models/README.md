# Models

The Python environment the tools run their models in, and the matting model they share.

Python is in this repository for one reason: to run models that have no equal in Node.
Each tool keeps its own scripts in its `python/` folder. They all run in the environment
of this package, so PyTorch is installed once.

| Model | Used by | For |
| --- | --- | --- |
| Whisper (`openai-whisper`) | `tools/video` | The word-level transcript a take is cut and captioned on |
| RobustVideoMatting | `tools/video`, `tools/images` | Cutting a person out, so type can be set behind them |
| Mask R-CNN (`torchvision`) | `tools/images` | Finding each person in a photograph |
| Segment Anything (`segment-anything`) | `tools/images` | Drawing a person's edge, apart from what they hold |

## Setup

With Python 3.12, from this folder:

```bash
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install --no-cache-dir -r requirements.txt
```

`.venv` is never committed. `npm run video doctor` says whether the environment is there
and whether PyTorch sees the GPU.

## What is here

| File | What it holds |
| --- | --- |
| `requirements.txt` | The pinned Python packages |
| `src/python.ts` | Where the environment's interpreter is, and how a script is started |
| `src/matting.ts` | The matting model: its name, and the download into a studio folder |

## The matting model's licence

RobustVideoMatting is GPL-3.0. Its weights are downloaded into a studio folder the first
time a tool needs them, with a note beside the file. It runs as a separate program on the
team's own machine. Never copy it, or code from its repository, into this one.
