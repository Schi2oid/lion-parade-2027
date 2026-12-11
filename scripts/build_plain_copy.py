# -*- coding: utf-8 -*-
"""从文案清单数据中抽取四类纯文字，生成极简版 txt（无表格、无位置、无说明）。"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_copy_inventory as inv  # noqa: E402

MOD = {m["code"]: m for m in inv.MODULES}


def sec_items(code, index):
    return list(MOD[code]["sections"][index]["items"])


def lines():
    out = []
    add = out.append

    add("2027 攻城狮游园会｜文字内容（精简版）")
    add("")

    # ---------------------------------------------------------- 一、服饰
    add("一、搭配服饰名称")
    add("=" * 20)
    opt_sections = MOD["OPT"]["sections"]
    for section in opt_sections[:6]:
        title = re.sub(r"（.*?）", "", section["title"]).strip()
        add(f"【{title}】")
        for item in section["items"]:
            if item[1] == "乖巧呼吸站":
                continue
            add(item[1])
        add("")

    # ---------------------------------------------------------- 二、祝福
    add("二、祝福语")
    add("=" * 20)
    add("【选词组句 · 时间】")
    for item in sec_items("BLESS", 0):
        add(item[1])
    add("")
    add("【选词组句 · 人物】")
    for item in sec_items("BLESS", 1):
        add(item[1])
    add("")

    for section, code_index in [
        ("好运", 3),
        ("学业", 4),
        ("健康作息", 5),
        ("爱情友情", 6),
        ("吃喝玩乐", 7),
        ("未来可期", 8),
    ]:
        add(f"【选词组句 · {section}】")
        for item in sec_items("BLESS", code_index):
            add(item[1])
        add("")

    add("【完整祝福语】")
    for item in sec_items("DATA", 0):
        add(item[1])
    # 首页大屏示例祝福
    home = MOD["HOME"]["sections"][1]["items"]
    for item in home:
        if item[1].startswith("愿 2027"):
            add(item[1])
    add("")

    # ---------------------------------------------------------- 三、题目
    add("三、题目")
    add("=" * 20)
    add("【盲盒问答】")
    for qno, section in enumerate(MOD["QUIZ"]["sections"][2:5], 1):
        items = section["items"]
        add(f"第 {qno} 题　{items[1][1]}")
        for choice in items[2:]:
            desc = ""
            m = re.search(r"描述：(.*?)；性格关键词", choice[2])
            if m:
                desc = m.group(1)
            add(f"　　· {choice[1]}" + (f"——{desc}" if desc else ""))
        add("")

    add("【新年猜歌】")
    song_items = sec_items("SONG", 2)
    pair_idx = 0
    for i in range(0, len(song_items), 2):
        tag = song_items[i][1]
        rule = song_items[i + 1][1] if i + 1 < len(song_items) else ""
        pair_idx += 1
        add(f"{pair_idx}. {tag}：{rule}")
    add("")

    # ---------------------------------------------------------- 四、昵称
    add("四、随机昵称文字")
    add("=" * 20)
    nick_sections = MOD["NICK"]["sections"][0]["items"]
    labels = ["场景词", "风格词", "身份词", "连接符"]
    for label, item in zip(labels, nick_sections):
        add(f"【{label}】")
        add(item[1])
        add("")

    return out


def main():
    text = "\n".join(lines()).rstrip() + "\n"
    path = HERE.parent / "网站文案精简版.txt"
    path.write_text(text, encoding="utf-8")
    print(f"written: {path}")
    print(f"chars: {len(text)} lines: {text.count(chr(10))}")


if __name__ == "__main__":
    main()
