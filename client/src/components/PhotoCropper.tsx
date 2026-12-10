import { ChangeEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, ZoomIn } from 'lucide-react';

export type CropRatio = '1:1' | '4:3';

export interface CroppedPhotoData {
  objectUrl: string;
  blob: Blob;
  ratio: CropRatio;
  fileName: string;
}

interface PhotoCropperProps {
  value: CroppedPhotoData | null;
  onChange: (next: CroppedPhotoData | null) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png']);

export function PhotoCropper({ value, onChange }: PhotoCropperProps) {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('photo.png');
  const [ratio, setRatio] = useState<CropRatio>('1:1');
  const [zoom, setZoom] = useState<number>(1.05);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 清理旧的 ObjectURL 避免内存泄漏
  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const renderCroppedOutput = (
    img: HTMLImageElement,
    nextRatio: CropRatio,
    nextZoom: number,
    nextOffset: { x: number; y: number },
    name: string,
  ) => {
    const outW = 600;
    const outH = nextRatio === '1:1' ? 600 : 450;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, outW, outH);

    const coverScale = Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
    const drawScale = coverScale * nextZoom;
    const drawW = img.naturalWidth * drawScale;
    const drawH = img.naturalHeight * drawScale;

    const maxPanX = Math.max(0, (drawW - outW) / 2);
    const maxPanY = Math.max(0, (drawH - outH) / 2);
    const clampedX = Math.max(-maxPanX, Math.min(maxPanX, nextOffset.x));
    const clampedY = Math.max(-maxPanY, Math.min(maxPanY, nextOffset.y));

    const dx = (outW - drawW) / 2 + clampedX;
    const dy = (outH - drawH) / 2 + clampedY;

    ctx.drawImage(img, dx, dy, drawW, drawH);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const objectUrl = URL.createObjectURL(blob);
        onChange({
          objectUrl,
          blob,
          ratio: nextRatio,
          fileName: name,
        });
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setError('仅支持 JPG / PNG 格式的图片');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('图片大小不能超过 5MB');
      return;
    }

    const nextSource = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl(nextSource);
      setFileName(file.name);
      setZoom(1.05);
      setOffset({ x: 0, y: 0 });
      renderCroppedOutput(img, ratio, 1.05, { x: 0, y: 0 }, file.name);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextSource);
      setError('图片解析失败，请换一张重试');
    };
    img.src = nextSource;
  };

  const handleRatioChange = (nextRatio: CropRatio) => {
    setRatio(nextRatio);
    if (imgRef.current) {
      renderCroppedOutput(imgRef.current, nextRatio, zoom, offset, fileName);
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    if (imgRef.current) {
      renderCroppedOutput(imgRef.current, ratio, nextZoom, offset, fileName);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!sourceUrl) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = (e.clientX - dragRef.current.startX) * 2;
    const dy = (e.clientY - dragRef.current.startY) * 2;
    const nextOffset = {
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    };
    setOffset(nextOffset);
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    if (imgRef.current) {
      renderCroppedOutput(imgRef.current, ratio, zoom, offset, fileName);
    }
  };

  const handleClear = () => {
    if (value?.objectUrl) URL.revokeObjectURL(value.objectUrl);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(null);
    imgRef.current = null;
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onChange(null);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-amber-200">
          头像（选填）
        </label>
        <span className="text-[11px] text-amber-100/50">JPG / PNG · 5MB 内</span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileChange}
        className="hidden"
      />

      {!sourceUrl ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-amber-300/35 bg-[#19040a]/80 px-4 py-3 text-center transition hover:border-amber-300/70 hover:bg-rose-950/60"
        >
          <ImagePlus className="h-5 w-5 shrink-0 text-amber-300" />
          <span className="text-xs font-medium text-amber-100/90">
            上传头像（有机会同登晚会现场）
          </span>
        </button>
      ) : (
        <div className="space-y-3 rounded-xl border border-amber-300/25 bg-[#19040a]/90 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRatioChange('1:1')}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  ratio === '1:1'
                    ? 'bg-amber-400 text-rose-950'
                    : 'bg-rose-950/80 text-amber-100/80 hover:bg-rose-900'
                }`}
              >
                1:1 正方
              </button>
              <button
                type="button"
                onClick={() => handleRatioChange('4:3')}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  ratio === '4:3'
                    ? 'bg-amber-400 text-rose-950'
                    : 'bg-rose-950/80 text-amber-100/80 hover:bg-rose-900'
                }`}
              >
                4:3 横图
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setZoom(1.05);
                  setOffset({ x: 0, y: 0 });
                  if (imgRef.current) {
                    renderCroppedOutput(
                      imgRef.current,
                      ratio,
                      1.05,
                      { x: 0, y: 0 },
                      fileName,
                    );
                  }
                }}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-rose-950/80 px-2 py-1 text-xs text-amber-100/80 hover:bg-rose-900"
                title="重置裁剪位置"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-rose-900/70 px-2 py-1 text-xs text-rose-200 hover:bg-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                移除
              </button>
            </div>
          </div>

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="mx-auto flex max-w-full cursor-grab items-center justify-center overflow-hidden rounded-lg border border-amber-300/40 bg-black active:cursor-grabbing"
            style={{
              width: ratio === '1:1' ? '200px' : '228px',
              height: ratio === '1:1' ? '200px' : '171px',
              touchAction: 'none',
            }}
          >
            {value?.objectUrl ? (
              <img
                src={value.objectUrl}
                alt="裁剪预览"
                draggable={false}
                className="h-full w-full select-none object-cover"
              />
            ) : null}
          </div>

          <div className="flex items-center gap-2 px-1">
            <ZoomIn className="h-4 w-4 shrink-0 text-amber-300" />
            <input
              type="range"
              min={1}
              max={2.4}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-amber-400"
            />
            <span className="w-10 text-right text-xs text-amber-100/60">
              {zoom.toFixed(1)}x
            </span>
          </div>
          <p className="text-center text-[11px] text-amber-100/55">
            拖拽调整构图
          </p>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-amber-100/60">
        提交的昵称与头像可能和你的小狮子一起出现在信息科学技术学院新年晚会现场，将你的祝福弹幕广播给大家！
      </p>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}
    </div>
  );
}
