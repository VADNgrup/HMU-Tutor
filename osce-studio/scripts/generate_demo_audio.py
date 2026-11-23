"""Generate a short synthetic heartbeat counting clip for the local prototype."""

import math
import random
import struct
import wave
from pathlib import Path


SAMPLE_RATE = 22050
DURATION = 15
BPM = 72
OUTPUT = Path(__file__).resolve().parents[1] / "stations" / "cardio-heart-rate-audio" / "assets" / "demo-heartbeat.wav"


def make_clip() -> bytes:
    random.seed(12)
    samples = [0.0] * int(SAMPLE_RATE * DURATION)
    cycle = 60.0 / BPM

    def add_heart_sound(start: float, length: float, frequencies: tuple[int, ...], strength: float) -> None:
        start_index = int(start * SAMPLE_RATE)
        count = int(length * SAMPLE_RATE)
        phase = [random.random() * 2 * math.pi for _ in frequencies]
        for offset in range(count):
            index = start_index + offset
            if index >= len(samples):
                break
            time = offset / SAMPLE_RATE
            attack = min(1.0, time / 0.012)
            decay = math.exp(-time * 23)
            tone = sum(math.sin(2 * math.pi * frequency * time + phase[n]) for n, frequency in enumerate(frequencies)) / len(frequencies)
            samples[index] += strength * attack * decay * tone

    for beat in range(int(DURATION / cycle)):
        onset = beat * cycle
        add_heart_sound(onset, 0.16, (82, 118, 165, 218), 0.72)
        add_heart_sound(onset + 0.25, 0.10, (105, 154, 232), 0.50)

    peak = max(abs(sample) for sample in samples) or 1.0
    gain = 0.88 / peak

    pcm = bytearray()
    for value in samples:
        clipped = max(-0.98, min(0.98, value * gain))
        pcm.extend(struct.pack("<h", int(clipped * 32767)))
    return bytes(pcm)


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUTPUT), "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(SAMPLE_RATE)
        audio.writeframes(make_clip())
    print(f"Created {OUTPUT}")


if __name__ == "__main__":
    main()
