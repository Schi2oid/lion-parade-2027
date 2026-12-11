const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 4.6 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('图片解析失败，请换一张截图重试'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('图片处理失败，请换一张截图重试'));
      },
      'image/jpeg',
      quality,
    );
  });
}

function drawScaled(
  img: HTMLImageElement,
  maxSide: number,
): HTMLCanvasElement {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error('图片尺寸异常，请换一张截图重试');
  }
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法处理图片');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * 把转发集赞截图压缩成服务端可接收的 JPG，保留原始长宽比。
 */
export async function compressShareImage(file: File): Promise<File> {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new Error('仅支持 JPG / PNG / WebP 格式的截图');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('截图文件过大，请压缩后再上传（20MB 内）');
  }

  const img = await loadImage(file);
  let lastBlob: Blob | null = null;

  for (const maxSide of [1800, 1400, 1100]) {
    const canvas = drawScaled(img, maxSide);
    let quality = 0.88;
    while (quality >= 0.6) {
      const blob = await canvasToBlob(canvas, quality);
      lastBlob = blob;
      if (blob.size <= MAX_OUTPUT_BYTES) {
        return new File([blob], 'share-photo.jpg', {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
      }
      quality -= 0.1;
    }
  }

  if (lastBlob && lastBlob.size <= 5 * 1024 * 1024) {
    return new File([lastBlob], 'share-photo.jpg', {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  }

  throw new Error('截图压缩后仍超过 5MB，请裁剪或换一张截图');
}
