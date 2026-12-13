import { useState } from 'react';
import { ChevronRight, Headphones, KeyRound, Lightbulb } from 'lucide-react';
import {
  ClueQuestion,
  SingleClipQuestion,
  SongQuestion,
} from '../../config/guessSongData';
import { AudioClipPlayer } from './AudioClipPlayer';

function SingleClipStage({
  question,
  accent,
}: {
  question: SingleClipQuestion;
  accent: string;
}) {
  return (
    <div>
      <AudioClipPlayer
        src={question.audioUrl}
        label={question.clipLabel}
        accent={accent}
      />
      <p className="mt-2 flex items-center gap-1.5 text-[11px] leading-relaxed text-amber-100/55">
        <Headphones className="h-3.5 w-3.5 shrink-0" />
        可以反复播放，不限制次数；想清楚再提交答案。
      </p>
    </div>
  );
}

function ClueStage({
  question,
  accent,
  solved,
}: {
  question: ClueQuestion;
  accent: string;
  solved: boolean;
}) {
  const [keywordCount, setKeywordCount] = useState(1);
  const [showOriginal, setShowOriginal] = useState(false);

  const total = question.keywords.length;
  const visibleCount = solved ? total : keywordCount;

  return (
    <div className="space-y-2.5">
      <div>
        <AudioClipPlayer
          src={question.accompanimentUrl}
          label="第一阶段 · 15 秒伴奏"
          accent={accent}
        />
      </div>

      <div className="rounded-2xl border border-orange-300/25 bg-orange-950/25 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-orange-200/85">
            <KeyRound className="h-3.5 w-3.5" />
            关键词
          </div>
          <span className="text-[11px] font-semibold text-orange-200/60">
            {visibleCount} / {total}
          </span>
        </div>

        <ul className="mt-2 space-y-1.5">
          {question.keywords.map((keyword, index) => {
            const unlocked = index < visibleCount;
            return (
              <li
                key={keyword}
                className={`flex items-start gap-2 rounded-xl border px-2.5 py-1.5 text-xs leading-relaxed ${
                  unlocked
                    ? 'border-orange-300/30 bg-orange-400/10 text-amber-50'
                    : 'border-white/10 bg-black/25 text-amber-100/30'
                }`}
              >
                <span className="font-mono text-[10px] font-bold opacity-70">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span>{unlocked ? keyword : '待解锁 · 继续争取线索'}</span>
              </li>
            );
          })}
        </ul>

        {!solved && keywordCount < total && (
          <button
            type="button"
            onClick={() => setKeywordCount((count) => Math.min(count + 1, total))}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-orange-300/45 bg-orange-400/15 px-3 py-1.5 text-[11px] font-bold text-orange-50 transition hover:border-orange-200 hover:bg-orange-400/25"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            再给一个关键词
          </button>
        )}
      </div>

      {showOriginal ? (
        <AudioClipPlayer
          src={question.originalUrl}
          label="第二阶段 · 原曲片段"
          accent={accent}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowOriginal(true)}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-amber-300/35 bg-black/25 px-3.5 py-3 text-left transition hover:border-amber-300/70 hover:bg-black/35"
        >
          <span className="min-w-0">
            <span className="block text-xs font-bold text-amber-100">
              进入第二阶段：听原曲片段
            </span>
            <span className="mt-0.5 block text-[10px] leading-relaxed text-amber-100/55">
              猜不出来也没关系，原曲片段会更容易辨认；答对同样计入战绩。
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
        </button>
      )}
    </div>
  );
}

export function QuestionStage({
  question,
  accent,
  solved,
}: {
  question: SongQuestion;
  accent: string;
  solved: boolean;
}) {
  if (question.mode === 'clue') {
    return <ClueStage question={question} accent={accent} solved={solved} />;
  }

  return <SingleClipStage question={question} accent={accent} />;
}
