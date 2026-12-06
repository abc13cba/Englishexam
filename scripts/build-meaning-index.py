"""Rank in-house Korean glosses using offline MiniLM context embeddings.

Pass a directory containing tokenizer.json and the quantized ONNX checkpoint
from Xenova/all-MiniLM-L6-v2 (revision 751bff37182d3f1213fa05d7196b954e230abad9).
Python dependencies: numpy, onnxruntime, tokenizers. No inference API is used.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parents[1]
WORD = re.compile(r"[a-z]+(?:'[a-z]+)?")
MIN_CONTEXT_SIMILARITY = 0.43
SECOND_CHOICE_MARGIN = 0.08
REVIEWED = {
    ("mock-2026-09-23", 6, "movement"): ["악장"],
    ("mock-2026-09-24", 1, "means"): ["의미하다, 뜻하다"],
    ("mock-2026-09-29", 5, "grow"): ["자라다"],
    ("mock-2026-09-33", 6, "repairing"): ["복구하다"],
    ("tb-neungyul-2-l2", 16, "design"): ["설계, 디자인"],
    ("tb-neungyul-2-l4", 3, "repairs"): ["수리"],
    ("tb-neungyul-2-l4", 20, "repairs"): ["수리"],
    ("tb-neungyul-2-l4", 24, "repairs"): ["수리"],
    ("tb-neungyul-2-l4", 26, "repairs"): ["수리"],
    ("tb-neungyul-2-l4", 50, "repair"): ["수리"],
    ("tb-neungyul-2-l4", 56, "repair"): ["수리"],
}


def read_passages():
    program = """
      import { mock2026SepG2Passages } from './src/content/mock2026SepG2.ts';
      import { textbookNeungyul2Passages } from './src/content/textbookNeungyul2.ts';
      console.log(JSON.stringify([...mock2026SepG2Passages, ...textbookNeungyul2Passages]));
    """
    return json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", program],
        cwd=ROOT, encoding="utf-8",
    ))


def embed_sentences(sentences, model_dir):
    tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=128)
    tokenizer.enable_padding()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    model = ort.InferenceSession(str(model_dir / "model.onnx"), sess_options=options,
                                 providers=["CPUExecutionProvider"])
    vectors = []
    for start in range(0, len(sentences), 16):
        batch = tokenizer.encode_batch(sentences[start:start + 16])
        mask = np.asarray([item.attention_mask for item in batch], dtype=np.int64)
        inputs = {
            "input_ids": np.asarray([item.ids for item in batch], dtype=np.int64),
            "attention_mask": mask,
            "token_type_ids": np.asarray([item.type_ids for item in batch], dtype=np.int64),
        }
        hidden = model.run(["last_hidden_state"], {i.name: inputs[i.name] for i in model.get_inputs()})[0]
        pooled = (hidden * mask[:, :, None]).sum(1) / mask.sum(1)[:, None]
        vectors.extend(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
    return np.asarray(vectors)


def build_index(passages, model_dir):
    rows = [
        (passage["id"], index, sentence)
        for passage in passages if passage["published"]
        for index, sentence in enumerate(passage["sentences"])
    ]
    examples = defaultdict(list)
    contexts = [sentence["en"] for _, _, sentence in rows]
    seeds = json.loads((ROOT / "scripts/meaning-seed.json").read_text(encoding="utf-8"))
    for forms, senses in seeds.items():
        for meaning, context in senses:
            for word in forms.split():
                examples[word].append((len(contexts), meaning))
            contexts.append(context)
    vectors = embed_sentences(contexts, model_dir)
    for row_index, (_, _, sentence) in enumerate(rows):
        for item in sentence["focus"]:
            word = item["phrase"].strip().lower()
            meaning = item["meaning"].strip()
            if WORD.fullmatch(word) and meaning:
                examples[word].append((row_index, meaning))

    index = {}
    for row_index, (passage, sentence_index, sentence) in enumerate(rows):
        authored = {item["phrase"].strip().lower() for item in sentence["focus"] if item["meaning"].strip()}
        for word in sorted(set(WORD.findall(sentence["en"].lower())) - authored):
            scores = {}
            for example_index, meaning in examples[word]:
                score = float(vectors[row_index] @ vectors[example_index])
                scores[meaning] = max(scores.get(meaning, 0), score)
            ranked = sorted(scores, key=scores.get, reverse=True)
            if not ranked or scores[ranked[0]] < MIN_CONTEXT_SIMILARITY:
                continue
            top_score = scores[ranked[0]]
            candidates = [meaning for meaning in ranked[:2]
                          if scores[meaning] >= MIN_CONTEXT_SIMILARITY
                          and top_score - scores[meaning] <= SECOND_CHOICE_MARGIN]
            index.setdefault(passage, {}).setdefault(str(sentence_index), {})[word] = candidates
    for (passage, sentence_index, word), meanings in REVIEWED.items():
        index.setdefault(passage, {}).setdefault(str(sentence_index), {})[word] = meanings
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model_dir", type=Path)
    args = parser.parse_args()
    index = build_index(read_passages(), args.model_dir)
    output = ROOT / 'src/content/generated/meaningSuggestions.json'
    output.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(sum(len(words) for passage in index.values() for words in passage.values()), "contextual word suggestions")


if __name__ == "__main__":
    main()
