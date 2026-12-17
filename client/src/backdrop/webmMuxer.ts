/**
 * 轻量流式 WebM (EBML) 封装器
 * 支持直接写入 FileSystemWritableFileStream（边编码边写盘，大分辨率零内存暴涨）或内存 Blob 输出。
 */

const textEncoder = new TextEncoder();

function uintBytes(value: number): Uint8Array {
  if (value === 0) return new Uint8Array([0]);
  const bytes: number[] = [];
  let v = value;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v = Math.floor(v / 256);
  }
  return new Uint8Array(bytes);
}

function encodeVintLength(len: number): Uint8Array {
  if (len < 0x7f) {
    return new Uint8Array([0x80 | len]);
  }
  if (len < 0x3fff) {
    return new Uint8Array([0x40 | ((len >> 8) & 0x3f), len & 0xff]);
  }
  if (len < 0x1fffff) {
    return new Uint8Array([
      0x20 | ((len >> 16) & 0x1f),
      (len >> 8) & 0xff,
      len & 0xff,
    ]);
  }
  return new Uint8Array([
    0x10 | ((len >>> 24) & 0x0f),
    (len >>> 16) & 0xff,
    (len >>> 8) & 0xff,
    len & 0xff,
  ]);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function ebmlElement(idBytes: number[], data: Uint8Array): Uint8Array {
  const id = new Uint8Array(idBytes);
  const len = encodeVintLength(data.length);
  return concatBytes([id, len, data]);
}

function ebmlUint(idBytes: number[], value: number): Uint8Array {
  return ebmlElement(idBytes, uintBytes(value));
}

function ebmlString(idBytes: number[], text: string): Uint8Array {
  return ebmlElement(idBytes, textEncoder.encode(text));
}

export interface WebmMuxerOptions {
  width: number;
  height: number;
  fps: number;
  codec: 'V_VP9' | 'V_VP8';
  writableStream?: FileSystemWritableFileStream | null;
}

export class WebmMuxer {
  private readonly writable: FileSystemWritableFileStream | null;
  private readonly memoryChunks: Uint8Array[] = [];
  private writeChain: Promise<void> = Promise.resolve();

  private clusterStartTimeMs = -1;
  private clusterBlocks: Uint8Array[] = [];

  constructor(options: WebmMuxerOptions) {
    this.writable = options.writableStream ?? null;
    this.writeHeader(options);
  }

  private enqueueWrite(bytes: Uint8Array): void {
    if (this.writable) {
      const target = this.writable;
      const copy = bytes;
      this.writeChain = this.writeChain.then(() =>
        target.write(copy as unknown as BufferSource),
      );
    } else {
      this.memoryChunks.push(bytes);
    }
  }

  private writeHeader(options: WebmMuxerOptions): void {
    const ebmlHeader = ebmlElement(
      [0x1a, 0x45, 0xdf, 0xa3],
      concatBytes([
        ebmlUint([0x42, 0x86], 1), // EBMLVersion
        ebmlUint([0x42, 0xf7], 1), // EBMLReadVersion
        ebmlUint([0x42, 0xf2], 4), // EBMLMaxIDLength
        ebmlUint([0x42, 0xf3], 8), // EBMLMaxSizeLength
        ebmlString([0x42, 0x82], 'webm'), // DocType
        ebmlUint([0x42, 0x87], 4), // DocTypeVersion
        ebmlUint([0x42, 0x85], 2), // DocTypeReadVersion
      ]),
    );

    const segmentHead = new Uint8Array([
      0x18, 0x53, 0x80, 0x67,
      0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    ]);

    const info = ebmlElement(
      [0x15, 0x49, 0xa9, 0x66],
      concatBytes([
        ebmlUint([0x2a, 0xd7, 0xb1], 1_000_000), // TimecodeScale = 1ms
        ebmlString([0x4d, 0x80], 'LionParadeWebCodecs'),
        ebmlString([0x57, 0x41], 'LionParadeWebCodecs'),
      ]),
    );

    const defaultDurationNs = Math.round(1_000_000_000 / Math.max(1, options.fps));
    const videoEl = ebmlElement(
      [0xe0],
      concatBytes([
        ebmlUint([0xb0], options.width),
        ebmlUint([0xba], options.height),
      ]),
    );

    const trackEntry = ebmlElement(
      [0xae],
      concatBytes([
        ebmlUint([0xd7], 1), // TrackNumber
        ebmlUint([0x73, 0xc5], 1), // TrackUID
        ebmlUint([0x83], 1), // TrackType: video
        ebmlUint([0x23, 0xe3, 0x83], defaultDurationNs),
        ebmlString([0x86], options.codec),
        videoEl,
      ]),
    );

    const tracks = ebmlElement([0x16, 0x54, 0xae, 0x6b], trackEntry);
    this.enqueueWrite(concatBytes([ebmlHeader, segmentHead, info, tracks]));
  }

  private flushCluster(): void {
    if (this.clusterBlocks.length === 0 || this.clusterStartTimeMs < 0) return;
    const timestampEl = ebmlUint([0xe7], this.clusterStartTimeMs);
    const body = concatBytes([timestampEl, ...this.clusterBlocks]);
    const cluster = ebmlElement([0x1f, 0x43, 0xb6, 0x75], body);
    this.enqueueWrite(cluster);
    this.clusterBlocks = [];
    this.clusterStartTimeMs = -1;
  }

  addVideoFrame(
    data: Uint8Array,
    timestampUs: number,
    isKeyFrame: boolean,
  ): void {
    const timeMs = Math.max(0, Math.round(timestampUs / 1000));
    const relTimeMs =
      this.clusterStartTimeMs >= 0 ? timeMs - this.clusterStartTimeMs : 0;

    if (
      this.clusterStartTimeMs < 0 ||
      relTimeMs > 25000 ||
      (isKeyFrame && this.clusterBlocks.length > 0 && relTimeMs >= 1000)
    ) {
      this.flushCluster();
      this.clusterStartTimeMs = timeMs;
    }

    const rel = Math.max(-32768, Math.min(32767, timeMs - this.clusterStartTimeMs));
    const header = new Uint8Array(4);
    header[0] = 0x81; // Track 1 VINT
    header[1] = (rel >> 8) & 0xff;
    header[2] = rel & 0xff;
    header[3] = isKeyFrame ? 0x80 : 0x00;

    const simpleBlock = ebmlElement([0xa3], concatBytes([header, data]));
    this.clusterBlocks.push(simpleBlock);
  }

  async finalize(): Promise<Blob | null> {
    this.flushCluster();
    await this.writeChain;
    if (this.writable) {
      await this.writable.close();
      return null;
    }
    return new Blob(
      this.memoryChunks.map((c) => new Uint8Array(c)),
      { type: 'video/webm' },
    );
  }
}
