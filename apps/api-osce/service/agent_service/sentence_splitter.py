from typing import List

_TERMINATORS = (".", "?", "!", "\n")
_DEFAULT_MAX_LENGTH = 90


class SentenceSplitter:
    def __init__(self, max_length: int = _DEFAULT_MAX_LENGTH):
        self._buffer = ""
        self._max_length = max_length

    def append(self, chunk: str) -> List[str]:
        self._buffer += chunk
        sentences = []

        while True:
            cut = self._find_cut()
            if cut == -1:
                break
            sentence = self._buffer[:cut].strip()
            self._buffer = self._buffer[cut:]
            if sentence:
                sentences.append(sentence)

        return sentences

    def _find_cut(self) -> int:
        valid_positions = []
        for i, ch in enumerate(self._buffer):
            if ch in ("?", "!", "\n"):
                valid_positions.append(i + 1)
                break
            if ch == ".":
                if i > 0 and self._buffer[i - 1].isdigit():
                    if i + 1 < len(self._buffer):
                        if self._buffer[i + 1].isdigit():
                            continue
                    else:
                        break
                valid_positions.append(i + 1)
                break

        if valid_positions:
            return min(valid_positions)

        if len(self._buffer) < self._max_length:
            return -1

        space = self._buffer.rfind(" ", 0, self._max_length + 1)
        return space + 1 if space != -1 else self._max_length

    def flush(self) -> str:
        remaining = self._buffer.strip()
        self._buffer = ""
        return remaining
