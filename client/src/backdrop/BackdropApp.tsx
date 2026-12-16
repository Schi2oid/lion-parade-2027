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
} {
  if (typeof window === 'undefined') {
    return { settings: DEFAULT_BACKDROP_SETTINGS, hideHud: false };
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
  return { settings: next, hideHud };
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

  // 视频录制状态
  const [recording, setRecording] = useState(false);
  const [recordFullRes, setRecordFullRes] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage3DRef = useRef<ParadeStageHandle | null>(null);
  const festiveStateRef = useRef<FestiveCanvasState>(createFestiveCanvasState());
  const settingsRef = useRef<BackdropSettings>(settings);
  settingsRef.current = settings;
  const customBgUrlRef = useRef<string | null>(customBgUrl);
  customBgUrlRef.current = customBgUrl;

  const objectUrlsRef = useRef<string[]>([]);
  const recorderRef = useRef<{
    mediaRecorder: MediaRecorder;
    stopLoop: () => void;
    timerId: number;
  } | null>(null);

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

  // 2D 画布分辨率：日常预览 2572x672 兼顾性能，原生/录制模式切为 5144x1344
  const isNativeCanvas =
    settings.viewMode === 'native' ||
    viewportSize.w >= 3800 ||
    (recording && recordFullRes);

  const canvas2DW = isNativeCanvas ? STAGE_WIDTH : 2572;
  const canvas2DH = isNativeCanvas ? STAGE_HEIGHT : 672;

  // WebGL 像素比：使用实际 CSS 容器尺寸与 DPR 计算，避免超出原生 5144×1344 渲染开销
  const displayWidth =
    settings.viewMode === 'native'
      ? STAGE_WIDTH
      : Math.max(320, Math.round(STAGE_WIDTH * fitScale));
  const displayHeight =
    settings.viewMode === 'native'
      ? STAGE_HEIGHT
      : Math.max(84, Math.round(STAGE_HEIGHT * fitScale));

  const webglDpr = useMemo(() => {
    if (isNativeCanvas) return 1;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxScale = STAGE_WIDTH / Math.max(1, displayWidth);
    return Math.min(maxScale, Math.max(1, dpr));
  }, [isNativeCanvas, displayWidth]);

  // 2D 背景与前景动画主循环
  useEffect(() => {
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
  }, []);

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

  // 内置 WebM 合成视频录制
  const stopRecording = useCallback(() => {
    const active = recorderRef.current;
    if (!active) return;
    active.stopLoop();
    window.clearInterval(active.timerId);
    if (active.mediaRecorder.state !== 'inactive') {
      active.mediaRecorder.stop();
    }
    recorderRef.current = null;
    setRecording(false);
  }, []);

  const startRecording = useCallback(() => {
    if (recording) return;
    const bgCanvas = bgCanvasRef.current;
    const fgCanvas = fgCanvasRef.current;
    const webglCanvas = stage3DRef.current?.getCanvas();
    if (!bgCanvas || !fgCanvas || !webglCanvas) {
      setStatusMessage('画布尚未就绪，请稍后再试。');
      return;
    }

    const outW = recordFullRes ? STAGE_WIDTH : 2572;
    const outH = recordFullRes ? STAGE_HEIGHT : 672;
    const compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = outW;
    compositeCanvas.height = outH;
    const compCtx = compositeCanvas.getContext('2d');
    if (!compCtx) return;

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    const stream = compositeCanvas.captureStream(30);
    const chunks: BlobPart[] = [];

    let mediaRecorder: MediaRecorder;
    try {
      mediaRecorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: recordFullRes ? 28_000_000 : 12_000_000,
      });
    } catch (err) {
      setStatusMessage(
        `浏览器不支持此分辨率录制（建议改用半幅录制或用 OBS 捕获原生窗口）：${
          err instanceof Error ? err.message : ''
        }`,
      );
      return;
    }

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lion-backdrop-${outW}x${outH}-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMessage(`已导出视频文件（${outW}×${outH} WebM）。`);
    };

    let running = true;
    let raf = 0;
    const composeTick = () => {
      if (!running) return;
      compCtx.clearRect(0, 0, outW, outH);
      compCtx.drawImage(bgCanvas, 0, 0, outW, outH);
      compCtx.drawImage(webglCanvas, 0, 0, outW, outH);
      compCtx.drawImage(fgCanvas, 0, 0, outW, outH);
      raf = requestAnimationFrame(composeTick);
    };

    setRecording(true);
    setRecordSeconds(0);
    const timerId = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);

    recorderRef.current = {
      mediaRecorder,
      timerId,
      stopLoop: () => {
        running = false;
        cancelAnimationFrame(raf);
      },
    };

    mediaRecorder.start(500);
    raf = requestAnimationFrame(composeTick);
    setStatusMessage(`正在录制 ${outW}×${outH} 视频彩幕...`);
  }, [recordFullRes, recording]);

  useEffect(() => {
    return () => {
      if (recorderRef.current) {
        recorderRef.current.stopLoop();
        window.clearInterval(recorderRef.current.timerId);
        if (recorderRef.current.mediaRecorder.state !== 'inactive') {
          recorderRef.current.mediaRecorder.stop();
        }
      }
    };
  }, []);

  // 暴露全局调试与自动化导出接口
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
      getStats: () => ({
        ...stats,
        totalUsers: allUsers.length,
        filteredUsers: activeUsers.length,
      }),
    };
    (window as unknown as { __BACKDROP_STAGE__: typeof api }).__BACKDROP_STAGE__ =
      api;
  }, [activeUsers.length, allUsers.length, applyImportedUsers, stats]);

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
      {!hideHud && !drawerOpen && (
        <button
          type="button"
          className={`hud-trigger ${recording ? 'is-recording' : ''}`}
          onClick={() => setDrawerOpen(true)}
          title="打开导播控制台（快捷键 M）"
        >
          {recording ? (
            <>
              <span className="rec-dot" />
              <span>REC {formatDuration(recordSeconds)}</span>
            </>
          ) : (
            <span>导播台 (M)</span>
          )}
        </button>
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

            {/* 3. 5144×1344 视频录制与原生预览 */}
            <div className="panel-card">
              <div className="panel-card-title">
                <span>3. 视频导出与 5144×1344 原生预览</span>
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

              <label className="toggle-item">
                <input
                  type="checkbox"
                  checked={recordFullRes}
                  onChange={(e) => setRecordFullRes(e.target.checked)}
                />
                <span>以原生 5144×1344 分辨率录制 WebM（默认 2572×672）</span>
              </label>

              <div className="btn-row">
                {!recording ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={startRecording}
                  >
                    开始录制合成视频
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={stopRecording}
                  >
                    停止并下载 ({formatDuration(recordSeconds)})
                  </button>
                )}
              </div>

              <span className="hint-text">
                如需后期直接用 MP4 播放，可在 OBS 中将浏览器分辨率设为
                5144×1344 录制，或将下载的 .webm 用 ffmpeg 转为 H.264/H.265 MP4。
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
