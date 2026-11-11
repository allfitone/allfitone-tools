"""Transcribes a take with Whisper and writes one entry per spoken word.

The word times are the clock the rest of the video is cut and captioned on, so this asks
for word-level timestamps and keeps every word, with the model's confidence beside it.

Half precision is off on purpose: the GTX 16xx cards return NaN with it. If the wanted model
does not fit in the card's memory, the next smaller one is tried and the output says which
one ran.
"""

import argparse
import json
import sys

FALLBACKS = ["turbo", "medium", "small", "base"]


def transcribe(audio, language, prompt, wanted, model_dir):
    import torch
    import whisper

    device = "cuda" if torch.cuda.is_available() else "cpu"
    order = [wanted] + [name for name in FALLBACKS if name != wanted]
    order = order[order.index(wanted):] if wanted in FALLBACKS else order
    last_error = None
    for name in order:
        try:
            model = whisper.load_model(name, device=device, download_root=model_dir)
            result = model.transcribe(
                audio,
                language=language,
                initial_prompt=prompt or None,
                word_timestamps=True,
                condition_on_previous_text=False,
                temperature=0,
                fp16=False,
            )
            return name, device, result
        except torch.cuda.OutOfMemoryError as error:
            last_error = error
            del error
            torch.cuda.empty_cache()
            print(f"{name} does not fit in the card's memory; trying a smaller model", file=sys.stderr)
    raise SystemExit(f"No Whisper model fits on this machine: {last_error}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("audio")
    parser.add_argument("out")
    parser.add_argument("--language", default="es")
    parser.add_argument("--model", default="turbo")
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--prompt", default="")
    args = parser.parse_args()

    name, device, result = transcribe(args.audio, args.language, args.prompt, args.model, args.model_dir)
    words = []
    for segment in result["segments"]:
        for word in segment.get("words", []):
            text = word["word"].strip()
            if text:
                words.append({"text": text, "start": round(float(word["start"]), 3), "end": round(float(word["end"]), 3), "probability": round(float(word.get("probability", 0)), 3)})

    with open(args.out, "w", encoding="utf-8") as handle:
        json.dump({"model": name, "device": device, "language": args.language, "text": result["text"].strip(), "words": words}, handle, ensure_ascii=False, indent=1)
    print(f"{len(words)} words with {name} on {device}")


if __name__ == "__main__":
    main()
