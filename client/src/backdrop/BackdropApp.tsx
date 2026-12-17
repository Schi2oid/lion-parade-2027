import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_DEMO_USERS,
  SAMPLE_TEMPLATE_JSON,
  matchLocalAvatarFiles,
  parseCsvImport,
  parseJsonImport,
  parseMultipleSubmissionFiles,
} from './dataImport';
import {
  FestiveCanvasState,
  createFestiveCanvasState,
  drawBackgroundFrame,
  drawForegroundFrame,
  triggerSpecialFirework,
} from './festiveCanvas';
import {
  DeterministicExportProgress,
  exportDeterministicVideo,
} from './frameExporter';
import { ParadeStage3D, ParadeStageHandle } from './ParadeStage3D';
import {
  BackdropSettings,
  BackdropStats,
  BackdropTheme,
  BackdropUserItem,
  DEFAULT_BACKDROP_SETTINGS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from './types';

function readInitialQuerySettings(): {
  settings: BackdropSettings;
  hideHud: boolean;
  renderMode: boolean;
} {
  if (typeof window === 'undefined') {
    return { settings: DEFAULT_BACKDROP_SETTINGS, hideHud: false, renderMode: false };
  }
  const params = new URLSearchParams(window.location.search);
  const next = { ...DEFAULT_BACKDROP_SETTINGS };
  const theme = params.get('theme');
  if (
    theme === 'custom_image' ||
    theme === 'festive_red' ||
    theme === 'imperial_night' ||
    theme === 'chroma_green'
  ) {
    next.theme = theme;
  }
  const lanes = Number(params.get('lanes'));
  if (lanes === 2 || lanes === 3 || lanes === 4) {
    next.laneCount = lanes;
  }
  if (params.get('safeBottom') === '1') next.stageSafeBottom = true;
  if (params.get('title')) {
    next.showHeaderTitle = true;
    next.headerTitle = params.get('title') ?? next.headerTitle;
  }
  if (params.get('native') === '1') next.viewMode = 'native';
  const hideHud = params.get('controls') === '0';
  const renderMode = params.get('render') === '1';
  return { settings: next, hideHud, renderMode };
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface BackdropAppProps {
  initialUsers?: BackdropUserItem[];
  initialStatusMessage?: string;
  onSyncServerUsers?: () => Promise<BackdropUserItem[]>;
  onLogout?: () => Promise<void>;
}

export function BackdropApp({
  initialUsers,
  initialStatusMessage,
  onSyncServerUsers,
  onLogout,
}: BackdropAppProps = {}) {
  const initial = useMemo(() => readInitialQuerySettings(), []);
  const [settings, setSettings] = useState<BackdropSettings>(initial.settings);
  const [hideHud] = useState(initial.hideHud);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [allUsers, setAllUsers] = useState<BackdropUserItem[]>(
    initialUsers && initialUsers.length > 0 ? initialUsers : DEFAULT_DEMO_USERS,
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    initialStatusMessage ??
      '已载入内置 16 位攻城狮贺岁演示数据，按 M 键或点击右上角可导入名单与录制视频。',
  );
  const [syncingServer, setSyncingServer] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [resetSignal, setResetSignal] = useState(0);
  const [clearOnReset, setClearOnReset] = useState(false);

  const [fitScale, setFitScale] = useState(0.3);
  const [viewportSize, setViewportSize] = useState({ w: 1920, h: 1080 });
  const [stats, setStats] = useState<BackdropStats>({
    sculptLoaded: false,
    activeCount: 0,
    totalUsers: DEFAULT_DEMO_USERS.length,
    filteredUsers: DEFAULT_DEMO_USERS.length,
    fps: 60,
    units: [],
  });

  // 逐帧高清视频导出配置与状态
  const [renderMode] = useState(initial.renderMode);
  const [exportResolution, setExportResolution] = useState<'5144x1344' | '2572x672'>(
    '5144x1344',
  );
  const [exportFps, setExportFps] = useState<60 | 30>(60);
  const [exportDurationSec, setExportDurationSec] = useState(30);
  const [exportFromRight, setExportFromRight] = useState(false);
  const [exportSyncRemote, setExportSyncRemote] = useState(true);
  const [exportConfig, setExportConfig] = useState<{
    width: number;
    height: number;
    fps: number;
    totalFrames: number;
  } | null>(null);
  const [exportProgress, setExportProgress] =
    useState<DeterministicExportProgress | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage3DRef = useRef<ParadeStageHandle | null>(null);
  const festiveStateRef = useRef<FestiveCanvasState>(createFestiveCanvasState());
  const settingsRef = useRef<BackdropSettings>(settings);
  settingsRef.current = settings;
  const customBgUrlRef = useRef<string | null>(customBgUrl);
  customBgUrlRef.current = customBgUrl;
  const exportAbortRef = useRef<AbortController | null>(null);

  const objectUrlsRef = useRef<string[]>([]);

  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const revokeOwnedObjectUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      revokeOwnedObjectUrls();
    };
  }, [revokeOwnedObjectUrls]);

  // 过滤用户列表（支持仅展示 approved）
  const activeUsers = useMemo(() => {
    if (!settings.approvedOnly) return allUsers;
    const approved = allUsers.filter((u) => u.reviewStatus === 'approved');
    return approved.length > 0 ? approved : allUsers;
  }, [allUsers, settings.approvedOnly]);

  // 适配任意屏幕比例的等比缩放计算
  useEffect(() => {
    const updateScale = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewportSize({ w: vw, h: vh });
      setFitScale(Math.min(vw / STAGE_WIDTH, vh / STAGE_HEIGHT));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const isDeterministic = renderMode || exportConfig !== null;
  const isNativeCanvas =
    settings.viewMode === 'native' ||
    viewportSize.w >= 3800 ||
    (exportConfig !== null && exportConfig.width >= STAGE_WIDTH);

  const canvas2DW = exportConfig
    ? exportConfig.width
    : isNativeCanvas
      ? STAGE_WIDTH
      : 2572;
  const canvas2DH = exportConfig
    ? exportConfig.height
    : isNativeCanvas
      ? STAGE_HEIGHT
      : 672;

  // WebGL 像素比与展示尺寸：在逐帧导出或原生模式下严格 1:1 对齐目标像素，避免 CSS 缩放错位
  const displayWidth = exportConfig
    ? exportConfig.width
    : settings.viewMode === 'native'
      ? STAGE_WIDTH
      : Math.max(320, Math.round(STAGE_WIDTH * fitScale));
  const displayHeight = exportConfig
    ? exportConfig.height
    : settings.viewMode === 'native'
      ? STAGE_HEIGHT
      : Math.max(84, Math.round(STAGE_HEIGHT * fitScale));

  const webglDpr = useMemo(() => {
    if (exportConfig || isNativeCanvas) return 1;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxScale = STAGE_WIDTH / Math.max(1, displayWidth);
    return Math.min(maxScale, Math.max(1, dpr));
  }, [exportConfig, isNativeCanvas, displayWidth]);

  // 2D 背景与前景动画主循环（在确定性逐帧模式下暂停，由步进时钟精确驱动）
  useEffect(() => {
    if (isDeterministic) return undefined;

    let rafId = 0;
    let lastTs = performance.now();
    let simTime = 0;

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const curSettings = settingsRef.current;
      const dt = curSettings.playing ? rawDt : 0;
      simTime += dt;

      const bgCanvas = bgCanvasRef.current;
      const fgCanvas = fgCanvasRef.current;
      if (bgCanvas) {
        const bgCtx = bgCanvas.getContext('2d');
        if (bgCtx) {
          drawBackgroundFrame(
            bgCtx,
            bgCanvas.width,
            bgCanvas.height,
            simTime,
            dt,
            festiveStateRef.current,
            curSettings,
            customBgUrlRef.current,
          );
        }
      }
      if (fgCanvas) {
        const fgCtx = fgCanvas.getContext('2d');
        if (fgCtx) {
          drawForegroundFrame(
            fgCtx,
            fgCanvas.width,
            fgCanvas.height,
            simTime,
            festiveStateRef.current,
            curSettings,
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isDeterministic]);

  // 快捷键控制
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setDrawerOpen((v) => !v);
      } else if (e.key === ' ') {
        e.preventDefault();
        setSettings((prev) => ({ ...prev, playing: !prev.playing }));
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setClearOnReset(true);
        setResetSignal((n) => n + 1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          void document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // 处理导入文件（支持 JSON 多选、CSV 与图片头像目录）
  const applyImportedUsers = useCallback(
    (incoming: BackdropUserItem[], sourceLabel: string) => {
      if (incoming.length === 0) {
        setStatusMessage(`未在 ${sourceLabel} 中解析到有效用户记录，请检查字段格式。`);
        return;
      }
      revokeOwnedObjectUrls();
      setClearOnReset(false);
      setAllUsers(incoming);
      setResetSignal((n) => n + 1);
      setStatusMessage(`已从 ${sourceLabel} 成功导入 ${incoming.length} 位攻城狮！`);
    },
    [revokeOwnedObjectUrls],
  );

  const handleFilesDropOrSelect = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const jsonFiles = files.filter((f) => f.name.toLowerCase().endsWith('.json'));
      const csvFiles = files.filter((f) => f.name.toLowerCase().endsWith('.csv'));
      const imageFiles = files.filter((f) =>
        /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name),
      );

      let workingUsers = allUsers;
      let importedLabel = '';

      try {
        if (jsonFiles.length > 0) {
          const parsed = await parseMultipleSubmissionFiles(jsonFiles);
          if (parsed.length > 0) {
            workingUsers = parsed;
            importedLabel =
              jsonFiles.length === 1
                ? jsonFiles[0].name
                : `${jsonFiles.length} 个 JSON 文件`;
          }
        } else if (csvFiles.length > 0) {
          const csvText = await csvFiles[0].text();
          const parsed = parseCsvImport(csvText);
          if (parsed.length > 0) {
            workingUsers = parsed;
            importedLabel = csvFiles[0].name;
          }
        }

        if (imageFiles.length > 0) {
          const matched = matchLocalAvatarFiles(workingUsers, imageFiles);
          if (importedLabel) {
            revokeOwnedObjectUrls();
            objectUrlsRef.current = matched.objectUrls;
            setClearOnReset(false);
            setAllUsers(matched.users);
            setResetSignal((n) => n + 1);
            setStatusMessage(
              `已导入 ${importedLabel}（${matched.users.length} 条），并自动匹配 ${matched.matchedCount} 张头像图片！`,
            );
          } else {
            objectUrlsRef.current.push(...matched.objectUrls);
            setAllUsers(matched.users);
            setResetSignal((n) => n + 1);
            setStatusMessage(
              `已为当前列表匹配 ${matched.matchedCount} 张本地头像图片！`,
            );
          }
          return;
        }

        if (importedLabel) {
          applyImportedUsers(workingUsers, importedLabel);
        } else {
          setStatusMessage('未识别到支持的 JSON / CSV / 图片文件。');
        }
      } catch (err) {
        setStatusMessage(
          `导入失败：${err instanceof Error ? err.message : '文件解析异常'}`,
        );
      }
    },
    [allUsers, applyImportedUsers, revokeOwnedObjectUrls],
  );

  const handleJsonInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void handleFilesDropOrSelect(e.target.files);
      e.target.value = '';
    }
  };

  const handleFolderInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void handleFilesDropOrSelect(e.target.files);
      e.target.value = '';
    }
  };

  const handleApplyPastedJson = () => {
    try {
      const trimmed = pasteText.trim();
      if (!trimmed) return;
      const items =
        trimmed.startsWith('[') || trimmed.startsWith('{')
          ? parseJsonImport(trimmed)
          : parseCsvImport(trimmed);
      applyImportedUsers(items, '在线粘贴内容');
      setPasteOpen(false);
    } catch (err) {
      setStatusMessage(
        `粘贴内容解析失败：${err instanceof Error ? err.message : '格式错误'}`,
      );
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_TEMPLATE_JSON], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lion-backdrop-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const sleepTick = () => new Promise<void>((r) => setTimeout(r, 0));
  const waitRaf = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

  const resetFestiveStatePreservingBg = useCallback(() => {
    const prev = festiveStateRef.current;
    const fresh = createFestiveCanvasState();
    fresh.bgImage = prev.bgImage;
    fresh.bgImageSrc = prev.bgImageSrc;
    fresh.bgLoaded = prev.bgLoaded;
    festiveStateRef.current = fresh;
  }, []);

  const stepFrameCore = useCallback(async (simTimeSec: number, dtSec: number) => {
    const bgCanvas = bgCanvasRef.current;
    const fgCanvas = fgCanvasRef.current;
    const curSettings = settingsRef.current;

    if (bgCanvas) {
      const bgCtx = bgCanvas.getContext('2d');
      if (bgCtx) {
        drawBackgroundFrame(
          bgCtx,
          bgCanvas.width,
          bgCanvas.height,
          simTimeSec,
          dtSec,
          festiveStateRef.current,
          curSettings,
          customBgUrlRef.current,
        );
      }
    }

    stage3DRef.current?.advanceFrame(simTimeSec);
    // 让 React 完成本帧可能新挂载的 3D 攻城狮单位并补绘一帧（不额外推进时间）
    await sleepTick();
    stage3DRef.current?.renderOnce();

    if (fgCanvas) {
      const fgCtx = fgCanvas.getContext('2d');
      if (fgCtx) {
        drawForegroundFrame(
          fgCtx,
          fgCanvas.width,
          fgCanvas.height,
          simTimeSec,
          festiveStateRef.current,
          curSettings,
        );
      }
    }
  }, []);

  const cancelDeterministicExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const startDeterministicExport = useCallback(
    async (overrideOpts?: {
      width?: number;
      height?: number;
      fps?: number;
      durationSec?: number;
      skipFilePicker?: boolean;
    }): Promise<{
      blob: Blob | null;
      codec: string;
      framesEncoded: number;
    } | null> => {
      if (exportConfig !== null) return null;

      const outW =
        overrideOpts?.width ?? (exportResolution === '5144x1344' ? STAGE_WIDTH : 2572);
      const outH =
        overrideOpts?.height ?? (exportResolution === '5144x1344' ? STAGE_HEIGHT : 672);
      const fps = overrideOpts?.fps ?? exportFps;
      const durationSec = Math.max(1, Math.min(600, overrideOpts?.durationSec ?? exportDurationSec));
      const totalFrames = Math.max(1, Math.round(durationSec * fps));
      const filename = `lion-backdrop-${outW}x${outH}-${fps}fps-${Date.now()}.webm`;

      // 若支持 File System Access API，优先让用户选定磁盘保存位置实现流式写盘
      let writableStream: FileSystemWritableFileStream | null = null;
      const pickerWin = window as unknown as {
        showSaveFilePicker?: (opts: unknown) => Promise<{
          createWritable: () => Promise<FileSystemWritableFileStream>;
        }>;
      };
      if (!overrideOpts?.skipFilePicker && typeof pickerWin.showSaveFilePicker === 'function') {
        try {
          const handle = await pickerWin.showSaveFilePicker({
            suggestedName: filename,
            types: [
              {
                description: 'WebM 高清视频',
                accept: { 'video/webm': ['.webm'] },
              },
            ],
          });
          writableStream = await handle.createWritable();
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            setStatusMessage('已取消导出。');
            return null;
          }
          writableStream = null;
        }
      }

      // 如勾选“导出前同步远端最新数据”，在锁定画面前先同步一次
      if (exportSyncRemote && onSyncServerUsers) {
        setStatusMessage('正在同步远端最新后台数据...');
        try {
          const latest = await onSyncServerUsers();
          if (latest.length > 0) {
            revokeOwnedObjectUrls();
            setAllUsers(latest);
          }
        } catch {
          // 同步失败沿用当前列表继续
        }
      }

      const controller = new AbortController();
      exportAbortRef.current = controller;

      setDrawerOpen(false);
      setSettings((p) => ({ ...p, playing: true }));
      setClearOnReset(exportFromRight);
      setResetSignal((n) => n + 1);
      setExportConfig({ width: outW, height: outH, fps, totalFrames });
      setExportProgress({
        frame: 0,
        totalFrames,
        percent: 0,
        elapsedSec: 0,
        etaSec: 0,
        codecLabel: '准备编码器...',
      });

      // 等待 React 切换至精确像素画布、ResizeObserver 完成 WebGL 尺寸同步并预热头像图片
      await waitRaf();
      await waitRaf();
      for (let w = 0; w < 25; w += 1) {
        const glCanvas = stage3DRef.current?.getCanvas();
        if (glCanvas && glCanvas.width === outW && glCanvas.height === outH) {
          break;
        }
        await new Promise((r) => setTimeout(r, 40));
      }
      await new Promise((r) => setTimeout(r, 180));

      resetFestiveStatePreservingBg();
      stage3DRef.current?.resetClock(0);

      const compositeCanvas = document.createElement('canvas');
      compositeCanvas.width = outW;
      compositeCanvas.height = outH;
      const compCtx = compositeCanvas.getContext('2d');
      if (!compCtx) {
        setExportConfig(null);
        setExportProgress(null);
        return null;
      }

      try {
        const result = await exportDeterministicVideo({
          width: outW,
          height: outH,
          fps,
          totalFrames,
          writableStream,
          signal: controller.signal,
          renderFrame: async (frameIdx, simTimeSec, dtSec) => {
            await stepFrameCore(simTimeSec, dtSec);
            const bgCanvas = bgCanvasRef.current;
            const fgCanvas = fgCanvasRef.current;
            const webglCanvas = stage3DRef.current?.getCanvas();

            compCtx.clearRect(0, 0, outW, outH);
            if (bgCanvas) compCtx.drawImage(bgCanvas, 0, 0, outW, outH);
            if (webglCanvas) compCtx.drawImage(webglCanvas, 0, 0, outW, outH);
            if (fgCanvas) compCtx.drawImage(fgCanvas, 0, 0, outW, outH);

            if (frameIdx % 4 === 0 && exportPreviewCanvasRef.current) {
              const pCtx = exportPreviewCanvasRef.current.getContext('2d');
              if (pCtx) {
                pCtx.clearRect(
                  0,
                  0,
                  exportPreviewCanvasRef.current.width,
                  exportPreviewCanvasRef.current.height,
                );
                pCtx.drawImage(
                  compositeCanvas,
                  0,
                  0,
                  exportPreviewCanvasRef.current.width,
                  exportPreviewCanvasRef.current.height,
                );
              }
            }

            return compositeCanvas;
          },
          onProgress: (p) => {
            setExportProgress(p);
          },
        });

        if (result.blob && !overrideOpts?.skipFilePicker) {
          const url = URL.createObjectURL(result.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        }

        setStatusMessage(
          `逐帧导出完成！${outW}×${outH} @ ${fps}fps，共 ${result.framesEncoded} 帧（${result.codec}）。`,
        );
        return {
          blob: result.blob,
          codec: result.codec,
          framesEncoded: result.framesEncoded,
        };
      } catch (err) {
        if (err instanceof Error && err.message === 'EXPORT_ABORTED') {
          setStatusMessage('已中止逐帧导出。');
        } else {
          setStatusMessage(
            `导出失败：${err instanceof Error ? err.message : '未知编码错误'}`,
          );
        }
        return null;
      } finally {
        exportAbortRef.current = null;
        setExportConfig(null);
        setExportProgress(null);
        setDrawerOpen(true);
      }
    },
    [
      exportConfig,
      exportDurationSec,
      exportFps,
      exportFromRight,
      exportResolution,
      exportSyncRemote,
      onSyncServerUsers,
      resetFestiveStatePreservingBg,
      revokeOwnedObjectUrls,
      stepFrameCore,
    ],
  );

  // 暴露全局调试与自动化导出接口（支持 CLI FFmpeg 管道逐帧驱动）
  useEffect(() => {
    const api = {
      importUsers: (rawList: unknown) => {
        const normalized = Array.isArray(rawList)
          ? parseJsonImport(JSON.stringify(rawList))
          : parseJsonImport(String(rawList));
        applyImportedUsers(normalized, '外部脚本');
        return normalized.length;
      },
      setSettings: (partial: Partial<BackdropSettings>) => {
        setSettings((prev) => ({ ...prev, ...partial }));
      },
      resetFromRight: () => {
        setClearOnReset(true);
        setResetSignal((n) => n + 1);
      },
      launchFirework: (kind: 'lion_mascot' | 'text_2027', xRatio?: number) => {
        triggerSpecialFirework(festiveStateRef.current, kind, xRatio);
      },
      prepareExport: async (opts?: { resetFromRight?: boolean }) => {
        setSettings((p) => ({ ...p, playing: true }));
        if (opts?.resetFromRight) {
          setClearOnReset(true);
          setResetSignal((n) => n + 1);
        }
        await waitRaf();
        await waitRaf();
        resetFestiveStatePreservingBg();
        stage3DRef.current?.resetClock(0);
        await stepFrameCore(0, 0);
        return stage3DRef.current?.getLiveStats() ?? stats;
      },
      stepFrame: async (simTimeSec: number, dtSec: number) => {
        await stepFrameCore(simTimeSec, dtSec);
        return stage3DRef.current?.getLiveStats() ?? stats;
      },
      runDeterministicExportTest: async (opts?: {
        width?: number;
        height?: number;
        fps?: number;
        durationSec?: number;
      }) => {
        const res = await startDeterministicExport({
          width: opts?.width ?? 5144,
          height: opts?.height ?? 1344,
          fps: opts?.fps ?? 60,
          durationSec: opts?.durationSec ?? 1,
          skipFilePicker: true,
        });
        if (!res || !res.blob) {
          return { ok: false, error: 'no blob' };
        }
        const buf = new Uint8Array(await res.blob.arrayBuffer());
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < buf.length; i += chunkSize) {
          binary += String.fromCharCode(...buf.subarray(i, i + chunkSize));
        }
        return {
          ok: true,
          bytes: buf.length,
          codec: res.codec,
          framesEncoded: res.framesEncoded,
          base64: btoa(binary),
        };
      },
      getStats: () => {
        const live = stage3DRef.current?.getLiveStats() ?? stats;
        return {
          ...live,
          totalUsers: allUsers.length,
          filteredUsers: activeUsers.length,
        };
      },
    };
    (window as unknown as { __BACKDROP_STAGE__: typeof api }).__BACKDROP_STAGE__ =
      api;
  }, [
    activeUsers.length,
    allUsers.length,
    applyImportedUsers,
    resetFestiveStatePreservingBg,
    startDeterministicExport,
    stats,
    stepFrameCore,
  ]);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesDropOrSelect(e.dataTransfer.files);
    }
  };

  const matchedAvatarCount = useMemo(
    () => allUsers.filter((u) => Boolean(u.avatarUrl)).length,
    [allUsers],
  );

  return (
    <div
      className={`backdrop-viewport ${
        settings.viewMode === 'native' ? 'native-mode' : ''
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 5144×1344 精确比例舞台容器（直接以精确比例宽高渲染，确保 WebGL 无 CSS transform 错位） */}
      <div
        className="stage-scaler"
        style={{
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
        }}
      >
        <canvas
          ref={bgCanvasRef}
          width={canvas2DW}
          height={canvas2DH}
          className="stage-layer-canvas"
          style={{ zIndex: 1 }}
        />

        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            pointerEvents: 'none',
          }}
        >
          <ParadeStage3D
            ref={stage3DRef}
            users={activeUsers}
            settings={settings}
            resetSignal={resetSignal}
            clearOnReset={clearOnReset}
            pixelRatio={webglDpr}
            deterministic={isDeterministic}
            onStatsUpdate={setStats}
          />
        </div>

        <canvas
          ref={fgCanvasRef}
          width={canvas2DW}
          height={canvas2DH}
          className="stage-layer-canvas"
          style={{ zIndex: 3 }}
        />
      </div>

      {/* 拖拽导入覆盖提示 */}
      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <h2>松开即可导入用户数据或头像图片</h2>
            <p>
              支持 JSON（单文件/多选 submissions）、CSV 表格、以及本地头像照片批量匹配
            </p>
          </div>
        </div>
      )}

      {/* 右上角极隐蔽触发按钮 */}
      {!hideHud && !drawerOpen && exportConfig === null && (
        <button
          type="button"
          className="hud-trigger"
          onClick={() => setDrawerOpen(true)}
          title="打开导播控制台（快捷键 M）"
        >
          <span>导播台 (M)</span>
        </button>
      )}

      {/* 逐帧导出进度弹窗 */}
      {exportProgress && (
        <div className="export-modal-overlay" role="dialog" aria-modal="true">
          <div className="export-modal-card">
            <div className="export-modal-head">
              <div>
                <h3>正在逐帧渲染 60fps 高清视频（无卡顿、像素级锐利）</h3>
                <div className="export-modal-sub">
                  输出规格：{exportConfig?.width}×{exportConfig?.height} @{' '}
                  {exportConfig?.fps}fps · 编码器：{exportProgress.codecLabel}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={cancelDeterministicExport}
              >
                取消导出
              </button>
            </div>

            <canvas
              ref={exportPreviewCanvasRef}
              width={643}
              height={168}
              className="export-preview-canvas"
            />

            <div className="export-progress-track">
              <div
                className="export-progress-fill"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>

            <div className="export-meta-row">
              <span>
                第 {exportProgress.frame} / {exportProgress.totalFrames} 帧（
                {exportProgress.percent}%）
              </span>
              <span>
                已用 {formatDuration(exportProgress.elapsedSec)} · 预计剩余{' '}
                {formatDuration(exportProgress.etaSec)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 隐藏式导播控制面板 */}
      {!hideHud && drawerOpen && (
        <aside className="director-drawer" aria-label="彩幕导播控制台">
          <div className="drawer-header">
            <div className="drawer-title">
              <strong>5144×1344 攻城狮舞狮彩幕导播台</strong>
              <span>快捷键：M 面板 · Space 暂停 · R 从右入场 · F 全屏</span>
            </div>
            <div className="btn-row">
              {onLogout && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void onLogout()}
                >
                  退出登录
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDrawerOpen(false)}
              >
                收起
              </button>
            </div>
          </div>

          <div className="drawer-body">
            {/* 运行状态 */}
            <div className="stat-grid">
              <div className="stat-pill">
                <span className="val">{stats.activeCount}</span>
                <span className="lbl">同屏狮数</span>
              </div>
              <div className="stat-pill">
                <span className="val">{activeUsers.length}</span>
                <span className="lbl">数据总数</span>
              </div>
              <div className="stat-pill">
                <span className="val">{matchedAvatarCount}</span>
                <span className="lbl">含头像</span>
              </div>
              <div className="stat-pill">
                <span className="val">{stats.fps}</span>
                <span className="lbl">FPS</span>
              </div>
            </div>

            {statusMessage && <div className="status-banner">{statusMessage}</div>}

            {/* 1. 用户数据导入 */}
            <div className="panel-card">
              <div className="panel-card-title">
                <span>1. 用户数据与头像导入</span>
                <span>{stats.sculptLoaded ? '3D雕刻体已就绪' : '素体加载中'}</span>
              </div>

              <div className="btn-row">
                {onSyncServerUsers && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={syncingServer}
                    onClick={async () => {
                      setSyncingServer(true);
                      try {
                        const list = await onSyncServerUsers();
                        if (list.length > 0) {
                          applyImportedUsers(list, '后台实时投稿库');
                        } else {
                          setStatusMessage('后台暂无投稿记录，继续使用当前列表。');
                        }
                      } catch (err) {
                        setStatusMessage(
                          `同步失败：${err instanceof Error ? err.message : '请求异常'}`,
                        );
                      } finally {
                        setSyncingServer(false);
                      }
                    }}
                  >
                    {syncingServer ? '同步中...' : '同步后台投稿'}
                  </button>
                )}
                <button
                  type="button"
                  className={onSyncServerUsers ? 'btn' : 'btn btn-primary'}
                  onClick={() => jsonFileInputRef.current?.click()}
                >
                  导入 JSON / CSV
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => folderInputRef.current?.click()}
                >
                  匹配本地头像文件夹
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPasteOpen((v) => !v)}
                >
                  {pasteOpen ? '收起粘贴框' : '粘贴 JSON'}
                </button>
              </div>

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleDownloadTemplate}
                >
                  下载 JSON 模板
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applyImportedUsers(DEFAULT_DEMO_USERS, '内置演示数据')}
                >
                  恢复 16 条演示数据
                </button>
              </div>

              <label className="toggle-item">
                <input
                  type="checkbox"
                  checked={settings.approvedOnly}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, approvedOnly: e.target.checked }))
                  }
                />
                <span>仅展示审核通过记录（reviewStatus = approved）</span>
              </label>

              {pasteOpen && (
                <>
                  <textarea
                    className="json-textarea"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="粘贴 JSON 数组（[{nickname, blessing, avatarUrl, config}]) 或 CSV 文本..."
                  />
                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleApplyPastedJson}
                    >
                      立即应用粘贴数据
                    </button>
                  </div>
                </>
              )}

              <div className="user-preview-list">
                {activeUsers.slice(0, 8).map((u) => (
                  <div key={u.id} className="user-preview-item">
                    <span className="user-preview-nick">{u.nickname}</span>
                    <span className="user-preview-msg">{u.blessing}</span>
                  </div>
                ))}
              </div>
              <span className="hint-text">
                提示：也可直接把 JSON、CSV 或多张图片文件拖进窗口任意位置；支持多选
                server/data/submissions/lion-*.json。
              </span>
            </div>

            {/* 2. 舞台视觉与舞狮背景适配 */}
            <div className="panel-card">
              <div className="panel-card-title">
                <span>2. 舞台风格与运动编排</span>
              </div>

              <div className="btn-row">
                <button
                  type="button"
                  className={`btn ${settings.playing ? 'btn-primary' : ''}`}
                  onClick={() =>
                    setSettings((p) => ({ ...p, playing: !p.playing }))
                  }
                >
                  {settings.playing ? '暂停巡游' : '继续巡游'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setClearOnReset(true);
                    setResetSignal((n) => n + 1);
                  }}
                >
                  从右侧重新入场
                </button>
              </div>

              <div className="btn-row">
                {(
                  [
                    ['custom_image', '晚会红金图底'],
                    ['festive_red', '醒狮闹春正红'],
                    ['imperial_night', '锦绣华灯夜宴'],
                    ['chroma_green', '绿幕抠像'],
                  ] as Array<[BackdropTheme, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`btn btn-sm ${
                      settings.theme === id ? 'btn-active' : 'btn-ghost'
                    }`}
                    onClick={() => setSettings((p) => ({ ...p, theme: id }))}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => bgFileInputRef.current?.click()}
                >
                  替换背景图
                </button>
              </div>

              <div className="btn-row">
                <span style={{ fontSize: 12, color: '#fde68a' }}>跑道数：</span>
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`btn btn-sm ${
                      settings.laneCount === cnt ? 'btn-active' : 'btn-ghost'
                    }`}
                    onClick={() => setSettings((p) => ({ ...p, laneCount: cnt }))}
                  >
                    {cnt} 排
                  </button>
                ))}
              </div>

              <label className="field-row">
                <span>行进速度</span>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={settings.speed}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, speed: Number(e.target.value) }))
                  }
                />
                <span className="field-val">{settings.speed.toFixed(2)}x</span>
              </label>

              <label className="field-row">
                <span>整体缩放</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.05}
                  value={settings.unitScale}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      unitScale: Number(e.target.value),
                    }))
                  }
                />
                <span className="field-val">
                  {settings.unitScale.toFixed(2)}x
                </span>
              </label>

              <label className="field-row">
                <span>前后间距</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.spacing}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      spacing: Number(e.target.value),
                    }))
                  }
                />
                <span className="field-val">{settings.spacing.toFixed(1)}</span>
              </label>

              <label className="field-row">
                <span>烟花绚丽强度</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={settings.fireworkIntensity}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      fireworkIntensity: Number(e.target.value),
                    }))
                  }
                />
                <span className="field-val">
                  {settings.fireworkIntensity.toFixed(2)}x
                </span>
              </label>

              <label className="field-row">
                <span>烟花发射频率</span>
                <input
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.1}
                  value={settings.fireworkFrequency}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      fireworkFrequency: Number(e.target.value),
                    }))
                  }
                />
                <span className="field-val">
                  {settings.fireworkFrequency.toFixed(1)}x
                </span>
              </label>

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSettings((p) => ({ ...p, showFireworks: true }));
                    triggerSpecialFirework(festiveStateRef.current, 'lion_mascot');
                  }}
                >
                  发射攻城狮烟花
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSettings((p) => ({ ...p, showFireworks: true }));
                    triggerSpecialFirework(festiveStateRef.current, 'text_2027');
                  }}
                >
                  发射 2027 烟花
                </button>
              </div>

              <div className="toggle-grid">
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.showFireworks}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        showFireworks: e.target.checked,
                      }))
                    }
                  />
                  <span>礼花烟火</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.showLanterns}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        showLanterns: e.target.checked,
                      }))
                    }
                  />
                  <span>顶部琉璃宫灯</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.showConfetti}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        showConfetti: e.target.checked,
                      }))
                    }
                  />
                  <span>飘落金箔纸屑</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.drumPulse}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        drumPulse: e.target.checked,
                      }))
                    }
                  />
                  <span>锣鼓律动光晕</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.lengthSpeedBoost}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        lengthSpeedBoost: e.target.checked,
                      }))
                    }
                  />
                  <span>字越长速度越快</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.stageSafeBottom}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        stageSafeBottom: e.target.checked,
                      }))
                    }
                  />
                  <span>底部舞狮安全区</span>
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={settings.showHeaderTitle}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        showHeaderTitle: e.target.checked,
                      }))
                    }
                  />
                  <span>顶部晚会匾额</span>
                </label>
              </div>

              {settings.showHeaderTitle && (
                <input
                  type="text"
                  className="text-input"
                  value={settings.headerTitle}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, headerTitle: e.target.value }))
                  }
                  placeholder="输入顶部匾额文字"
                />
              )}
            </div>

            {/* 3. 逐帧高清视频导出（60fps 无卡顿） */}
            <div className="panel-card">
              <div className="panel-card-title">
                <span>3. 逐帧高清视频导出（无卡顿）</span>
              </div>

              <div className="btn-row">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    settings.viewMode === 'fit' ? 'btn-active' : 'btn-ghost'
                  }`}
                  onClick={() =>
                    setSettings((p) => ({ ...p, viewMode: 'fit' }))
                  }
                >
                  自适应缩放预览
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    settings.viewMode === 'native' ? 'btn-active' : 'btn-ghost'
                  }`}
                  onClick={() =>
                    setSettings((p) => ({ ...p, viewMode: 'native' }))
                  }
                >
                  1:1 原生 5144×1344
                </button>
              </div>

              <div className="btn-row">
                <span style={{ fontSize: 12, color: '#fde68a' }}>分辨率：</span>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    exportResolution === '5144x1344' ? 'btn-active' : 'btn-ghost'
                  }`}
                  onClick={() => setExportResolution('5144x1344')}
                >
                  5144×1344 超清
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    exportResolution === '2572x672' ? 'btn-active' : 'btn-ghost'
                  }`}
                  onClick={() => setExportResolution('2572x672')}
                >
                  2572×672 极速
                </button>
              </div>

              <div className="btn-row">
                <span style={{ fontSize: 12, color: '#fde68a' }}>帧率：</span>
                {([60, 30] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn btn-sm ${
                      exportFps === f ? 'btn-active' : 'btn-ghost'
                    }`}
                    onClick={() => setExportFps(f)}
                  >
                    {f} FPS
                  </button>
                ))}
              </div>

              <div className="field-row">
                <span>导出时长(秒)</span>
                <input
                  type="number"
                  min={3}
                  max={600}
                  className="text-input"
                  style={{ width: 84, textAlign: 'center' }}
                  value={exportDurationSec}
                  onChange={(e) =>
                    setExportDurationSec(
                      Math.max(3, Math.min(600, Number(e.target.value) || 30)),
                    )
                  }
                />
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setExportDurationSec(30)}
                  >
                    30s
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setExportDurationSec(60)}
                  >
                    60s
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setExportDurationSec(600)}
                  >
                    10m
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setExportDurationSec(
                        Math.max(20, Math.min(600, Math.round(activeUsers.length * 2.8 + 8))),
                      )
                    }
                  >
                    自动一轮
                  </button>
                </div>
              </div>

              <label className="toggle-item">
                <input
                  type="checkbox"
                  checked={exportFromRight}
                  onChange={(e) => setExportFromRight(e.target.checked)}
                />
                <span>从空屏右侧鱼贯入场（适合节目片头）</span>
              </label>

              {onSyncServerUsers && (
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={exportSyncRemote}
                    onChange={(e) => setExportSyncRemote(e.target.checked)}
                  />
                  <span>导出前自动同步远端最新后台数据</span>
                </label>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={exportConfig !== null}
                  onClick={() => void startDeterministicExport()}
                >
                  一键逐帧导出 {exportFps}fps 高清视频
                </button>
              </div>

              <span className="hint-text">
                浏览器内采用 WebCodecs 离线逐帧编码（WebM），绝不掉帧；Chrome / Edge 导出超长视频（最高 10 分钟 / 600 秒）会自动弹窗选择磁盘位置流式写盘，避免内存溢出。如需 H.264 MP4 可在本地运行{' '}
                <code>npm run export:video</code> 直连远端生成。
              </span>
            </div>
          </div>
        </aside>
      )}

      {/* 隐藏文件选择器 */}
      <input
        ref={jsonFileInputRef}
        type="file"
        multiple
        accept=".json,.csv,application/json,text/csv"
        className="hidden-input"
        onChange={handleJsonInputChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden-input"
        onChange={handleFolderInputChange}
        {...({ webkitdirectory: '' } as Record<string, string>)}
      />
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="hidden-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (customBgUrl) URL.revokeObjectURL(customBgUrl);
          const nextUrl = URL.createObjectURL(file);
          setCustomBgUrl(nextUrl);
          setSettings((p) => ({ ...p, theme: 'custom_image' }));
          setStatusMessage(`已切换背景图：${file.name}`);
          e.target.value = '';
        }}
      />
    </div>
  );
}
