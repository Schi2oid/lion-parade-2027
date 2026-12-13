# -*- coding: utf-8 -*-
"""
从晚会音乐素材包生成《线上猜歌》所需的网页音频。

用法：
    python scripts/buildGuessAudio.py "D:\\path\\to\\解压后的素材目录"

    # 只重建部分音频（例如只替换「AI 变音」这一轮的片段，不必解压环节三两个包）
    python scripts/buildGuessAudio.py "<素材目录>" voice-01 voice-02 voice-03 voice-04 voice-05

素材目录需包含（与晚会对接包一致）：
    环节一/<歌名>/1_前奏.flac | 2_副歌.flac | <歌名>_ai.mp3
    环节三/2026新年晚会猜歌 - 15秒伴奏与原曲.zip
    环节三/2026新年晚会猜歌 - 15秒倒放（14首）.zip

其中 AI 变音素材有新旧两种命名：早期包为 3_副歌_AI变音.wav，
新版包改为 <歌名/拼音>_ai.mp3（320kbps mp3，时长与旧版一致）。

（环节二「词曲错位」与环节三 Part 1「逐字抢答」保留在线下舞台，线上题库不使用。）

脚本会：
  1. 解压倒放、伴奏两个压缩包到 .build-tmp/guess-audio/（GBK 文件名兼容）；
  2. 按下方 BANK 映射，统一转成 44.1kHz / 96kbps 立体声 mp3；
  3. 用 volumedetect 做一次简单响度对齐；
  4. 输出到 client/public/audio/guess/，并打印映射表。

依赖：Python 3.9+ 与 ffmpeg / ffprobe（需在 PATH，或设置 FFMPEG_DIR）。
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "client" / "public" / "audio" / "guess"

FFMPEG_DIR = Path(os.environ.get("FFMPEG_DIR", "")) if os.environ.get("FFMPEG_DIR") else None


def ffmpeg_bin(name: str) -> str:
    if FFMPEG_DIR:
        return str(FFMPEG_DIR / (name + ".exe"))
    found = shutil.which(name)
    if not found:
        sys.exit(f"找不到 {name}，请安装 ffmpeg 或设置 FFMPEG_DIR 环境变量")
    return found


FFMPEG = ffmpeg_bin("ffmpeg")
FFPROBE = ffmpeg_bin("ffprobe")

# ---------------------------------------------------------------- 题库 → 音频映射
# (输出文件名, 素材相对路径, 类型)
#   music: 96kbps 立体声 + 响度对齐（当前题库全部为该类型）
BANK: list[tuple[str, str, str]] = [
    # 01 听音识曲
    ("hear-01", "环节一/蔡依林 - 说爱你/1_前奏.flac", "music"),
    ("hear-02", "环节一/南拳妈妈 - 下雨天/1_前奏.flac", "music"),
    ("hear-03", "环节一/林宥嘉 - 浪费/1_前奏.flac", "music"),
    ("hear-04", "环节一/Camila Cabello _ Young Thug - Havana/1_前奏.flac", "music"),
    ("hear-05", "环节一/杜宣达 - 指纹/1_前奏.flac", "music"),
    ("hear-06", "环节一/苏运莹 - 野子 (Live)/2_副歌.flac", "music"),
    # 02 百变歌声
    ("voice-01", "环节一/单依纯 - 想你时风起/3_副歌_AI变音.wav", "music"),
    ("voice-02", "环节一/袁娅维TIA RAY - 旅行中忘记/旅途中忘记_ai.mp3", "music"),
    ("voice-03", "环节一/福禄寿FloruitShow - 我用什么把你留住 (Live)/福禄寿_ai.mp3", "music"),
    ("voice-04", "环节一/Justin Bieber _ Nicki Minaj - Beauty And A Beat/Beautyandabeat_ai.mp3", "music"),
    ("voice-05", "环节一/If I Ain't Got You/ifIain'tgotyou_ai.mp3", "music"),
    # 05 逆向旋律
    ("reverse-01", "2026新年晚会猜歌 - 15秒倒放（14首）/05 - 童话 - 光良 - 倒放.mp3", "music"),
    ("reverse-02", "2026新年晚会猜歌 - 15秒倒放（14首）/06 - 突然好想你 - 五月天 - 倒放.mp3", "music"),
    ("reverse-03", "2026新年晚会猜歌 - 15秒倒放（14首）/04 - 天外来物 - 薛之谦 - 倒放.mp3", "music"),
    ("reverse-04", "2026新年晚会猜歌 - 15秒倒放（14首）/10 - 雪落下的声音 - 陆虎 - 倒放.mp3", "music"),
    ("reverse-05", "2026新年晚会猜歌 - 15秒倒放（14首）/12 - Poker Face - Lady Gaga - 倒放.mp3", "music"),
    ("reverse-06", "2026新年晚会猜歌 - 15秒倒放（14首）/13 - 你是我的风景 - 何洁 - 倒放.mp3", "music"),
    # 06 循迹寻歌（伴奏 + 原曲）
    ("clue-01-acc", "伴奏片段/02 - 爱笑的眼睛 - 林俊杰版 - 伴奏.wav", "music"),
    ("clue-02-acc", "伴奏片段/09 - 想你的365天 - CoCo李玟 - 伴奏.wav", "music"),
    ("clue-03-acc", "伴奏片段/14 - Hello - Adele - 伴奏.wav", "music"),
    ("clue-04-acc", "伴奏片段/03 - 巴拉莱卡（The Rod） - 门尼 - 伴奏.wav", "music"),
]

# 只解压倒放与伴奏两组（「逐字抢答」保留在线下环节，不进入线上题库）
ZIP_NAMES = [
    ("伴奏", "2026新年晚会猜歌 - 15秒伴奏与原曲.zip"),
    ("倒放", "2026新年晚会猜歌 - 15秒倒放（14首）.zip"),
]


def decode_zip_name(info: zipfile.ZipInfo) -> str:
    if info.flag_bits & 0x800:
        return info.filename
    raw = info.filename.encode("cp437", errors="replace")
    for enc in ("utf-8", "gbk"):
        try:
            return raw.decode(enc)
        except Exception:
            continue
    return info.filename


def extract_environment(source: Path, work: Path) -> None:
    """把环节三的三个压缩包解到 work/ 下，保持与素材包一致的目录名。"""
    ol3 = source / "环节三"
    for tag, name in ZIP_NAMES:
        zpath = ol3 / name
        if not zpath.exists():
            sys.exit(f"缺少素材：{zpath}")
        with zipfile.ZipFile(zpath) as zf:
            for info in zf.infolist():
                name_in_zip = decode_zip_name(info)
                if name_in_zip.startswith("__MACOSX") or "/._" in name_in_zip:
                    continue
                if name_in_zip.endswith("/"):
                    continue
                target = work / name_in_zip
                target.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info) as src, open(target, "wb") as dst:
                    shutil.copyfileobj(src, dst)


def probe(path: Path) -> dict:
    out = subprocess.run(
        [FFPROBE, "-v", "quiet", "-print_format", "json",
         "-show_streams", "-show_format", str(path)],
        capture_output=True, check=True,
    ).stdout
    data = json.loads(out.decode("utf-8", errors="replace"))
    stream = next((s for s in data["streams"] if s["codec_type"] == "audio"), {})
    return {
        "duration": float(data["format"].get("duration", 0)),
        "sample_rate": stream.get("sample_rate"),
        "channels": stream.get("channels"),
    }


def loudness(path: Path) -> tuple[float, float]:
    """返回 (mean_volume, max_volume)，单位 dB。"""
    proc = subprocess.run(
        [FFMPEG, "-hide_banner", "-nostats", "-i", str(path),
         "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
    )
    text = proc.stderr.decode("utf-8", errors="replace")
    mean = re.search(r"mean_volume:\s*(-?[\d.]+) dB", text)
    peak = re.search(r"max_volume:\s*(-?[\d.]+) dB", text)
    if not mean or not peak:
        return (0.0, 0.0)
    return (float(mean.group(1)), float(peak.group(1)))


def encode(src: Path, dst: Path) -> dict:
    info = probe(src)
    dur = info["duration"]
    fade_start = max(0.0, dur - 0.35)

    mean, peak = loudness(src)
    # 目标平均响度 -16dBFS；增益同时保证峰值不超过 -1dBFS，最多提升 12dB
    gain = min(-16.0 - mean, -1.0 - peak, 12.0)

    cmd = [FFMPEG, "-y", "-v", "error", "-i", str(src),
           "-map", "0:a:0", "-vn",
           "-af", f"volume={gain:.2f}dB,afade=t=out:st={fade_start:.2f}:d=0.35",
           "-ac", "2", "-ar", "44100",
           "-c:a", "libmp3lame", "-b:a", "96k",
           str(dst)]
    subprocess.run(cmd, check=True)
    return {"duration": round(dur, 2), "bytes": dst.stat().st_size}


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    if len(sys.argv) < 2:
        sys.exit("用法: python scripts/buildGuessAudio.py <素材目录> [输出名 ...]")
    source = Path(sys.argv[1]).resolve()
    if not source.exists():
        sys.exit(f"素材目录不存在: {source}")

    # 可选的输出名列表：只重建这几项，其余保持不动
    wanted = sys.argv[2:]
    unknown = set(wanted) - {name for name, _rel, _kind in BANK}
    if unknown:
        sys.exit(f"未知的输出名: {', '.join(sorted(unknown))}")
    selected = [row for row in BANK if not wanted or row[0] in wanted]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows: list[str] = []

    work = ROOT / ".build-tmp" / "guess-audio"
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True, exist_ok=True)
    # 只有选中项需要环节三素材时才解压，方便单独替换环节一的片段
    if any(not rel.startswith("环节一/") for _name, rel, _kind in selected):
        extract_environment(source, work)

    for name, rel, _kind in selected:
        src = source / rel
        if not src.exists():
            # 环节三解压后的文件放在临时目录
            src = work / rel
        if not src.exists():
            sys.exit(f"缺少素材: {rel}")
        dst = OUT_DIR / f"{name}.mp3"
        meta = encode(src, dst)
        rows.append(f"{name}\t{meta['duration']}s\t{meta['bytes']}B\t{rel}")

    report = "\n".join(rows)
    if not wanted:
        # 映射表含答案与素材出处，不放进 public 目录（避免剧透）
        manifest = ROOT / ".build-tmp" / "guess-audio-manifest.txt"
        manifest.write_text(report + "\n", encoding="utf-8")

    total = sum(p.stat().st_size for p in OUT_DIR.glob("*.mp3"))
    print(report)
    print(f"\n共 {len(list(OUT_DIR.glob('*.mp3')))} 个文件，合计 {total / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()

