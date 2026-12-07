
"""Align English passages to their existing Korean translations using multilingual BERT.

Use the Xenova/bert-base-multilingual-cased tokenizer.json and quantized ONNX model
(revision 17016e7), plus Python packages onnx, onnxruntime, numpy and tokenizers.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import onnx
from onnx import TensorProto, helper
import onnxruntime as ort
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parents[1]
WORD = re.compile(r"[\w]+(?:[’'-][\w]+)*")
LAYER = "/bert/encoder/layer.7/output/LayerNorm/Add_1_output_0"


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


def make_encoder(model_dir):
    output = model_dir / "alignment-encoder.onnx"
    if not output.exists():
        model = onnx.load(model_dir / "model.onnx")
        del model.graph.output[:]
        model.graph.output.append(helper.make_tensor_value_info(
            LAYER, TensorProto.FLOAT, ["batch", "tokens", 768],
        ))
        onnx.save(onnx.utils.Extractor(model).extract_model(
            [item.name for item in model.graph.input], [LAYER],
        ), output)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    return ort.InferenceSession(str(output), sess_options=options, providers=["CPUExecutionProvider"])


def encode_pairs(sentences, model_dir):
    tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
    tokenizer.enable_padding()
    encoder = make_encoder(model_dir)
    for start in range(0, len(sentences), 16):
        batch = sentences[start:start + 16]
        encodings = tokenizer.encode_batch(batch)
        inputs = {
            "input_ids": np.asarray([row.ids for row in encodings], dtype=np.int64),
            "attention_mask": np.asarray([row.attention_mask for row in encodings], dtype=np.int64),
            "token_type_ids": np.asarray([row.type_ids for row in encodings], dtype=np.int64),
        }
        hidden = encoder.run([LAYER], {field.name: inputs[field.name] for field in encoder.get_inputs()})[0]
        for sentence, encoding, vectors in zip(batch, encodings, hidden):
            words = list(WORD.finditer(sentence))
            pooled = []
            spans = []
            for word in words:
                parts = [i for i, (first, last) in enumerate(encoding.offsets)
                         if first < word.end() and last > word.start()]
                if not parts:
                    continue
                pooled.append(vectors[parts].mean(axis=0))
                spans.append(word.span())
            yield spans, np.asarray(pooled, dtype=np.float32)


def align_passages(passages, model_dir):
    rows = [(passage["id"], index, sentence) for passage in passages if passage["published"]
            for index, sentence in enumerate(passage["sentences"])]
    texts = [sentence[lang] for _, _, sentence in rows for lang in ("en", "ko")]
    encoded = iter(encode_pairs(texts, model_dir))
    table = {}
    for passage_id, sentence_index, _ in rows:
        en_spans, en = next(encoded)
        ko_spans, ko = next(encoded)
        if not len(en) or not len(ko):
            continue
        en /= np.maximum(np.linalg.norm(en, axis=1, keepdims=True), 1e-6)
        ko /= np.maximum(np.linalg.norm(ko, axis=1, keepdims=True), 1e-6)
        cosine = en @ ko.T
        # Penalize hubs that look similar to many tokens in the opposite sentence.
        scores = 2 * cosine - cosine.mean(axis=0) - cosine.mean(axis=1, keepdims=True)
        nearest = scores.argmax(axis=1)
        reverse = scores.argmax(axis=0)
        links = []
        for position, (start, end) in enumerate(en_spans):
            target = int(nearest[position])
            confidence = scores[position, target]
            credible = confidence >= 0.19 and (reverse[target] == position or confidence >= 0.32)
            if credible:
                links.append([start, end, *ko_spans[target]])
        if links:
            table.setdefault(passage_id, {})[sentence_index] = links
    return table


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model_dir", type=Path)
    args = parser.parse_args()
    table = align_passages(read_passages(), args.model_dir)
    dest = ROOT / "src/content/generated/contextAlignments.json"
    dest.write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(sum(len(links) for passage in table.values() for links in passage.values()), "word alignments")


if __name__ == "__main__":
    main()
