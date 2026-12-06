"""Generate browser-ready English audio and sentence cue points for the passage bank.

Install piper-tts==1.9.0 and imageio-ffmpeg==0.8.2 in a build environment.
Run: python scripts/generate-passage-audio.py /path/to/en_US-ljspeech-medium.onnx
Voice: https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_US/ljspeech/medium
"""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio_ffmpeg
from piper_tts import PiperVoice


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public' / 'audio' / 'passages'
MANIFEST = ROOT / 'src' / 'content' / 'passageAudio.json'
GAP_SECONDS = 0.16


def load_passages():
    result = subprocess.run(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', '''
            import { mock2026SepG2Passages } from './src/content/mock2026SepG2.ts';
            import { textbookNeungyul2Passages } from './src/content/textbookNeungyul2.ts';
            process.stdout.write(JSON.stringify([...mock2026SepG2Passages, ...textbookNeungyul2Passages]
              .map(passage => [passage.id, passage.sentences.map(sentence => sentence.en)])));
        '''], cwd=ROOT, check=True, capture_output=True,
    )
    return json.loads(result.stdout)


def encode_passage(voice, sentences):
    rate = voice.config.sample_rate
    silence = bytes(round(rate * GAP_SECONDS) * 2)
    pcm = bytearray()
    cues = []
    for sentence in sentences:
        cues.append(round(len(pcm) / (2 * rate), 4))
        chunks = list(voice.synthesize(sentence))
        if not chunks:
            raise ValueError(f'No audio was generated for {sentence!r}')
        for chunk in chunks:
            pcm.extend(chunk.audio_int16_bytes)
        pcm.extend(silence)
    cues.append(round(len(pcm) / (2 * rate), 4))
    with TemporaryDirectory() as temp:
        destination = Path(temp) / 'passage.mp3'
        subprocess.run(
            [imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-loglevel', 'error',
             '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', 'pipe:0',
             '-c:a', 'libmp3lame', '-b:a', '32k', str(destination)],
            input=pcm, check=True,
        )
        return destination.read_bytes(), cues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    args = parser.parse_args()
    voice = PiperVoice.load(args.model)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for passage_id, sentences in load_passages():
        audio, cues = encode_passage(voice, sentences)
        file = f'{passage_id}-{hashlib.sha256(audio).hexdigest()[:12]}.mp3'
        (OUTPUT / file).write_bytes(audio)
        manifest[passage_id] = {
            'file': file,
            'cues': cues,
            'textHash': hashlib.sha256('\n'.join(sentences).encode('utf-8')).hexdigest(),
        }
        print(f'{passage_id}: {len(sentences)} sentences, {cues[-1]:.1f} seconds', flush=True)
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
