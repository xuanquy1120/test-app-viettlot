import asyncio
import json
import math
import os
import subprocess
import wave
import numpy as np
import edge_tts
from gtts import gTTS
import imageio_ffmpeg

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SCRIPT_PATH = os.path.join(BASE_DIR, "script.json")
OUT_DIR = os.path.join(BASE_DIR, "build")
os.makedirs(OUT_DIR, exist_ok=True)


def get_audio_duration(ffmpeg_exe, path):
    proc = subprocess.run(
        [ffmpeg_exe, "-i", path],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="ignore",
    )
    for line in proc.stderr.splitlines():
        if "Duration:" in line:
            part = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = part.split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    return 0.0


def expand_to_words(text, start_s, end_s):
    tokens = text.split()
    if not tokens:
        return []
    weights = []
    for tok in tokens:
        w = max(2.0, float(len(tok.strip(".,!?;:\"'"))))
        if tok.endswith((",", ";", ":")):
            w += 2.2
        elif tok.endswith((".", "!", "?")):
            w += 3.5
        weights.append(w)
    total_w = sum(weights)
    dur = max(0.05, end_s - start_s)
    cur = start_s
    out = []
    for tok, w in zip(tokens, weights):
        wd = dur * (w / total_w)
        out.append({"text": tok, "start": round(cur, 3), "end": round(cur + wd, 3)})
        cur += wd
    return out


async def try_edge_tts_single(full_text, voice, rate, mp3_path):
    try:
        communicate = edge_tts.Communicate(full_text, voice=voice, rate=rate)
        boundaries = []
        with open(mp3_path, "wb") as f:
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    f.write(chunk["data"])
                elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                    start_s = chunk["offset"] / 10_000_000.0
                    dur_s = chunk["duration"] / 10_000_000.0
                    boundaries.append({
                        "type": chunk["type"],
                        "text": chunk["text"].strip(),
                        "start": start_s,
                        "end": start_s + dur_s,
                    })
        if os.path.exists(mp3_path) and os.path.getsize(mp3_path) > 4000:
            return True, boundaries
    except Exception as e:
        print(f"Edge TTS unavailable ({type(e).__name__}), switching cleanly to gTTS Vietnamese.")
    return False, []


def synthesize_bgm_wav(total_duration, scene_starts, out_wav):
    """Generate a clean, modern chill-tech lo-fi beat + soft transition whooshes."""
    sr = 44100
    n_samples = int(sr * total_duration)
    mix = np.zeros(n_samples, dtype=np.float32)

    bpm = 104.0
    beat_dur = 60.0 / bpm
    chords = [
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [174.61, 220.00, 261.63, 329.63],  # Fmaj7
        [261.63, 329.63, 392.00, 493.88],  # Cmaj7
        [196.00, 246.94, 293.66, 392.00],  # G6
    ]
    bar_dur = beat_dur * 4.0
    total_bars = int(math.ceil(total_duration / bar_dur)) + 1

    # 1. Warm Rhodes-like synth pad + gentle arpeggio pluck
    for bar in range(total_bars):
        chord = chords[bar % len(chords)]
        start_s = bar * bar_dur
        end_s = min((bar + 1) * bar_dur, total_duration)
        if start_s >= total_duration:
            break
        i0 = int(start_s * sr)
        i1 = int(end_s * sr)
        local_t = np.arange(i1 - i0, dtype=np.float32) / sr
        env = np.minimum(local_t / 0.12, 1.0) * np.exp(-local_t * 0.45)
        pad = np.zeros(i1 - i0, dtype=np.float32)
        for freq in chord:
            pad += 0.18 * np.sin(2 * np.pi * freq * local_t)
            pad += 0.05 * np.sin(2 * np.pi * (freq * 2.0) * local_t) * np.exp(-local_t * 1.4)
        root = chord[0] / 2.0
        pad += 0.22 * np.sin(2 * np.pi * root * local_t) * np.exp(-local_t * 0.6)
        mix[i0:i1] += pad * env * 0.45

        for step in range(8):
            st = start_s + step * (beat_dur / 2.0)
            if st >= total_duration:
                break
            p_len = min(int(0.32 * sr), n_samples - int(st * sr))
            if p_len <= 0:
                continue
            pt = np.arange(p_len, dtype=np.float32) / sr
            note = chord[step % len(chord)] * 2.0
            pluck = (
                0.085
                * np.sin(2 * np.pi * note * pt)
                * np.exp(-pt * 11.0)
                * np.minimum(pt / 0.006, 1.0)
            )
            idx = int(st * sr)
            mix[idx : idx + p_len] += pluck

    # 2. Soft lo-fi drum groove
    rng = np.random.default_rng(42)
    total_beats = int(math.ceil(total_duration / beat_dur))
    for b in range(total_beats):
        bt = b * beat_dur
        idx = int(bt * sr)
        if b % 4 in (0, 2):
            k_len = min(int(0.16 * sr), n_samples - idx)
            if k_len > 0:
                kt = np.arange(k_len, dtype=np.float32) / sr
                freq_sweep = 115.0 * np.exp(-kt * 26.0) + 46.0
                phase = 2 * np.pi * np.cumsum(freq_sweep) / sr
                kick = 0.42 * np.sin(phase) * np.exp(-kt * 16.0)
                mix[idx : idx + k_len] += kick
        if b % 4 in (1, 3):
            c_len = min(int(0.09 * sr), n_samples - idx)
            if c_len > 0:
                ct = np.arange(c_len, dtype=np.float32) / sr
                noise = rng.standard_normal(c_len).astype(np.float32)
                hp = np.diff(noise, prepend=0.0)
                clap = 0.14 * hp * np.exp(-ct * 35.0)
                mix[idx : idx + c_len] += clap
        for sub in (0.0, 0.5):
            ht = bt + sub * beat_dur
            h_idx = int(ht * sr)
            h_len = min(int(0.035 * sr), n_samples - h_idx)
            if h_len > 0:
                htt = np.arange(h_len, dtype=np.float32) / sr
                noise = rng.standard_normal(h_len).astype(np.float32)
                hp = np.diff(np.diff(noise, prepend=0.0), prepend=0.0)
                vel = 0.045 if sub == 0.0 else 0.03
                mix[h_idx : h_idx + h_len] += vel * hp * np.exp(-htt * 90.0)

    # 3. Clean pop/whoosh SFX at scene transitions
    for st in scene_starts[1:]:
        w_start = max(0.0, st - 0.14)
        w_idx = int(w_start * sr)
        w_len = min(int(0.28 * sr), n_samples - w_idx)
        if w_len > 0:
            wt = np.arange(w_len, dtype=np.float32) / sr
            bell_env = np.sin(np.pi * wt / 0.28) ** 2
            noise = rng.standard_normal(w_len).astype(np.float32)
            kernel = np.ones(12, dtype=np.float32) / 12.0
            smooth = np.convolve(noise, kernel, mode="same")
            pop_tone = 0.12 * np.sin(2 * np.pi * (320.0 + 420.0 * wt) * wt) * bell_env
            mix[w_idx : w_idx + w_len] += 0.18 * smooth * bell_env + pop_tone

    fade_in = min(int(0.4 * sr), n_samples)
    fade_out = min(int(1.2 * sr), n_samples)
    mix[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)
    mix[-fade_out:] *= np.linspace(1.0, 0.0, fade_out, dtype=np.float32)
    mix = np.tanh(mix * 0.9) * 0.78

    pcm = (mix * 32767.0).astype(np.int16)
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def format_srt_time(seconds):
    ms = int(round(seconds * 1000))
    h = ms // 3600000
    ms %= 3600000
    m = ms // 60000
    ms %= 60000
    s = ms // 1000
    ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


async def main():
    with open(SCRIPT_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    voice = cfg["voice"]
    rate = cfg.get("rate", "+8%")
    voice_wav = os.path.join(OUT_DIR, "voiceover.wav")

    # Try Edge TTS once with clean single-line text first
    joined_text = " ".join(s["text"].strip() for s in cfg["scenes"])
    edge_mp3 = os.path.join(OUT_DIR, "voiceover_edge.mp3")
    ok_edge, boundaries = await try_edge_tts_single(joined_text, voice, rate, edge_mp3)

    all_words = []
    scene_timings = []
    engine_used = "edge-tts"

    if ok_edge:
        raw_dur = get_audio_duration(ffmpeg_exe, edge_mp3)
        lead_in = 0.2
        total_duration = round(lead_in + raw_dur + 0.85, 3)
        subprocess.run(
            [
                ffmpeg_exe, "-y", "-i", edge_mp3,
                "-af", f"adelay={int(lead_in * 1000)}|{int(lead_in * 1000)},apad,atrim=0:{total_duration}",
                "-ar", "44100", "-ac", "1", voice_wav,
            ],
            check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        if boundaries:
            for b in boundaries:
                if b["type"] == "WordBoundary":
                    all_words.append({
                        "text": b["text"],
                        "start": round(lead_in + b["start"], 3),
                        "end": round(lead_in + b["end"], 3),
                    })
                else:
                    all_words.extend(expand_to_words(b["text"], lead_in + b["start"], lead_in + b["end"]))
        else:
            all_words = expand_to_words(joined_text, lead_in, lead_in + raw_dur)

        word_idx = 0
        for si, scene in enumerate(cfg["scenes"]):
            cnt = len(scene["text"].split())
            end_i = min(len(all_words), word_idx + cnt) if si < len(cfg["scenes"]) - 1 else len(all_words)
            sc_words = all_words[word_idx:end_i]
            for w in sc_words:
                w["sceneId"] = scene["id"]
            word_idx = end_i
            sc_start = sc_words[0]["start"] if sc_words else (scene_timings[-1]["end"] if scene_timings else 0.0)
            sc_end = sc_words[-1]["end"] if sc_words else total_duration
            scene_timings.append({
                "id": scene["id"],
                "badge": scene["badge"],
                "headline": scene["headline"],
                "text": scene["text"],
                "start": round(0.0 if si == 0 else sc_start - 0.1, 3),
                "end": round(sc_end + 0.1, 3),
            })
        for i in range(len(scene_timings) - 1):
            mid = round((scene_timings[i]["end"] + scene_timings[i + 1]["start"]) / 2.0, 3)
            scene_timings[i]["end"] = mid
            scene_timings[i + 1]["start"] = mid
        scene_timings[0]["start"] = 0.0
        scene_timings[-1]["end"] = total_duration
    else:
        # Clean per-scene gTTS Vietnamese with crisp 1.15x TikTok tempo
        engine_used = "gTTS-vi"
        cursor = 0.2
        gap_sec = 0.22
        scene_wavs = []

        for idx, scene in enumerate(cfg["scenes"]):
            raw_mp3 = os.path.join(OUT_DIR, f"gtts_{idx}_{scene['id']}.mp3")
            fast_wav = os.path.join(OUT_DIR, f"gtts_{idx}_{scene['id']}.wav")
            tts = gTTS(text=scene["text"], lang="vi", slow=False)
            tts.save(raw_mp3)
            # Speed up 1.15x cleanly and trim trailing silence for snappy TikTok rhythm
            subprocess.run(
                [
                    ffmpeg_exe, "-y", "-i", raw_mp3,
                    "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,atempo=1.15",
                    "-ar", "44100", "-ac", "1", fast_wav,
                ],
                check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            dur = get_audio_duration(ffmpeg_exe, fast_wav)
            start_t = cursor
            end_t = start_t + dur
            sc_words = expand_to_words(scene["text"], start_t, end_t)
            for w in sc_words:
                w["sceneId"] = scene["id"]
            all_words.extend(sc_words)
            scene_timings.append({
                "id": scene["id"],
                "badge": scene["badge"],
                "headline": scene["headline"],
                "text": scene["text"],
                "start": round(0.0 if idx == 0 else start_t - gap_sec / 2.0, 3),
                "end": round(end_t + gap_sec / 2.0, 3),
            })
            scene_wavs.append((fast_wav, start_t))
            cursor = end_t + gap_sec

        total_duration = round(cursor + 0.65, 3)
        scene_timings[-1]["end"] = total_duration

        cmd = [ffmpeg_exe, "-y"]
        for wav_p, _ in scene_wavs:
            cmd += ["-i", wav_p]
        f_parts = []
        mix_ins = []
        for idx, (_, st) in enumerate(scene_wavs):
            dms = int(round(st * 1000))
            f_parts.append(f"[{idx}:a]adelay={dms}|{dms},apad[a{idx}]")
            mix_ins.append(f"[a{idx}]")
        f_parts.append(
            f"{''.join(mix_ins)}amix=inputs={len(scene_wavs)}:duration=longest:normalize=0,atrim=0:{total_duration}[out]"
        )
        cmd += ["-filter_complex", ";".join(f_parts), "-map", "[out]", "-ar", "44100", "-ac", "1", voice_wav]
        subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    # Group words into punchy 4-5 word TikTok caption chunks
    chunks = []
    cur_chunk = []
    for w in all_words:
        if cur_chunk and (
            len(cur_chunk) >= 5
            or cur_chunk[-1].get("sceneId") != w.get("sceneId")
            or cur_chunk[-1]["text"].endswith((".", ",", "?", "!"))
        ):
            chunks.append({
                "start": cur_chunk[0]["start"],
                "end": cur_chunk[-1]["end"],
                "words": cur_chunk,
            })
            cur_chunk = []
        cur_chunk.append(w)
    if cur_chunk:
        chunks.append({
            "start": cur_chunk[0]["start"],
            "end": cur_chunk[-1]["end"],
            "words": cur_chunk,
        })

    srt_path = os.path.join(OUT_DIR, "captions.srt")
    with open(srt_path, "w", encoding="utf-8") as sf:
        for ci, ch in enumerate(chunks, 1):
            line_txt = " ".join(w["text"] for w in ch["words"])
            sf.write(f"{ci}\n{format_srt_time(ch['start'])} --> {format_srt_time(ch['end'])}\n{line_txt}\n\n")

    bgm_wav = os.path.join(OUT_DIR, "bgm.wav")
    synthesize_bgm_wav(total_duration, [s["start"] for s in scene_timings], bgm_wav)

    timeline = {
        "title": cfg["title"],
        "engine": engine_used,
        "fps": cfg["fps"],
        "width": cfg["width"],
        "height": cfg["height"],
        "totalDuration": total_duration,
        "scenes": scene_timings,
        "chunks": chunks,
    }
    timeline_path = os.path.join(OUT_DIR, "timeline.json")
    with open(timeline_path, "w", encoding="utf-8") as tf:
        json.dump(timeline, tf, ensure_ascii=False, indent=2)

    print(
        f"AUDIO_READY engine={engine_used} duration={total_duration}s "
        f"scenes={[(s['id'], s['start'], s['end']) for s in scene_timings]} chunks={len(chunks)}"
    )


if __name__ == "__main__":
    asyncio.run(main())
