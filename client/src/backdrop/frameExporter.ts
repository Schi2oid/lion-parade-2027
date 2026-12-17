import { WebmMuxer } from './webmMuxer';

export interface DeterministicExportProgress {
  frame: number;
  totalFrames: number;
  percent: number;
  elapsedSec: number;
  etaSec: number;
  codecLabel: string;
}

export interface DeterministicExportOptions {
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  writableStream?: FileSystemWritableFileStream | null;
  signal?: AbortSignal;
  renderFrame: (
    frameIndex: number,
    simTimeSec: number,
    dtSec: number,
  ) => Promise<HTMLCanvasElement> | HTMLCanvasElement;
  onProgress?: (progress: DeterministicExportProgress) => void;
}

export interface DeterministicExportResult {
  blob: Blob | null;
  codec: string;
  muxerCodec: 'V_VP9' | 'V_VP8';
  framesEncoded: number;
}

interface SelectedEncoderConfig {
  config: VideoEncoderConfig;
  muxerCodec: 'V_VP9' | 'V_VP8';
  label: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function selectSupportedEncoderConfig(
  width: number,
  height: number,
  fps: number,
): Promise<SelectedEncoderConfig> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error(
      '当前浏览器不支持 WebCodecs VideoEncoder，请使用最新版 Chrome / Edge 或使用本地 CLI 脚本导出。',
    );
  }

  const bitrate = width >= 4000 ? 36_000_000 : 16_000_000;
  const candidates: Array<{
    codec: string;
    muxerCodec: 'V_VP9' | 'V_VP8';
    label: string;
  }> = [
    { codec: 'vp09.00.60.08', muxerCodec: 'V_VP9', label: 'VP9 Level 6.0' },
    { codec: 'vp09.00.51.08', muxerCodec: 'V_VP9', label: 'VP9 Level 5.1' },
    { codec: 'vp09.00.41.08', muxerCodec: 'V_VP9', label: 'VP9 Level 4.1' },
    { codec: 'vp8', muxerCodec: 'V_VP8', label: 'VP8' },
  ];

  const hwModes: HardwareAcceleration[] =
    width > 4096
      ? ['prefer-software', 'no-preference']
      : ['no-preference', 'prefer-software'];
  const latencyModes: Array<LatencyMode | undefined> = ['realtime', undefined];

  for (const latencyMode of latencyModes) {
    for (const hw of hwModes) {
      for (const c of candidates) {
        const cfg: VideoEncoderConfig = {
          codec: c.codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration: hw,
          ...(latencyMode ? { latencyMode } : {}),
        };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res.supported) {
            return {
              config: res.config ?? cfg,
              muxerCodec: c.muxerCodec,
              label: `${c.label} (${hw === 'prefer-software' ? 'SW' : 'Auto'})`,
            };
          }
        } catch {
          // try next
        }
      }
    }
  }

  throw new Error(
    `当前浏览器不支持 ${width}×${height} @ ${fps}fps 视频编码，建议改用半幅分辨率或本地 npm run export:video 导出。`,
  );
}

export async function exportDeterministicVideo(
  options: DeterministicExportOptions,
): Promise<DeterministicExportResult> {
  const { width, height, fps, totalFrames, writableStream, signal, renderFrame, onProgress } =
    options;

  const selected = await selectSupportedEncoderConfig(width, height, fps);
  const muxer = new WebmMuxer({
    width,
    height,
    fps,
    codec: selected.muxerCodec,
    writableStream,
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      muxer.addVideoFrame(bytes, chunk.timestamp, chunk.type === 'key');
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(selected.config);

  const dtSec = 1 / fps;
  const frameDurationUs = Math.round(1_000_000 / fps);
  const startedAt = performance.now();

  try {
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal?.aborted) {
        throw new Error('EXPORT_ABORTED');
      }
      if (encoderError) {
        throw encoderError;
      }

      while (encoder.encodeQueueSize > 24) {
        if (signal?.aborted) throw new Error('EXPORT_ABORTED');
        if (encoderError) throw encoderError;
        await sleep(8);
      }

      const simTimeSec = i * dtSec;
      const canvas = await renderFrame(i, simTimeSec, dtSec);
      const timestampUs = Math.round((i * 1_000_000) / fps);

      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }

      if (onProgress && (i === 0 || i === totalFrames - 1 || i % 4 === 0)) {
        const elapsedSec = (performance.now() - startedAt) / 1000;
        const done = i + 1;
        const rate = done / Math.max(0.05, elapsedSec);
        const etaSec = Math.max(0, (totalFrames - done) / rate);
        onProgress({
          frame: done,
          totalFrames,
          percent: Math.round((done / totalFrames) * 100),
          elapsedSec,
          etaSec,
          codecLabel: selected.label,
        });
      }

      // 定期让出主线程，保证进度条刷新和取消按钮响应
      if (i % 3 === 0) {
        await sleep(0);
      }
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
  } catch (err) {
    try {
      encoder.close();
    } catch {
      // ignore
    }
    if (writableStream) {
      try {
        await writableStream.abort();
      } catch {
        // ignore
      }
    }
    throw err;
  }

  encoder.close();
  const blob = await muxer.finalize();

  return {
    blob,
    codec: selected.label,
    muxerCodec: selected.muxerCodec,
    framesEncoded: totalFrames,
  };
}
