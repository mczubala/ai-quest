from quest.factory import Doc, split_batch

CHUNKS = [("menu stołówki", 0.31), ("awaria 14.03", 0.94), ("urlopy", 0.12), ("dym w hali", 0.81),
          ("regulamin", 0.22), ("notatka K.", 0.88), ("parking", 0.05)]
TOP = sorted((score for _, score in CHUNKS), reverse=True)[:3]
DOCS = [Doc({"text": text, "score": score}, f"{text} {score}", "chunk", "llm" if score in TOP else "rest")
        for text, score in CHUNKS]


def run(machine):
    return split_batch(machine["retrieve"]([d.value for d in DOCS]), DOCS, "llm", "rest")
