from quest.factory import Doc, split_batch

CHUNKS = [("godziny", 0.31), ("zwrot 14 dni", 0.94), ("kariera", 0.12), ("reklamacje", 0.81),
          ("o firmie", 0.22), ("formularz", 0.88), ("parking", 0.05)]
TOP = sorted((score for _, score in CHUNKS), reverse=True)[:3]
DOCS = [Doc({"text": text, "score": score}, f"{text} {score}", "chunk", "llm" if score in TOP else "rest")
        for text, score in CHUNKS]


def run(machine):
    return split_batch(machine["retrieve"]([d.value for d in DOCS]), DOCS, "llm", "rest")
