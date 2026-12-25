import { COPY, type AnalyzeResponse, type DetectResponse } from '@acnevision/shared';
import { isIosPlatform } from '../../../shared/lib/platform';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const BOX_COLOR = '#2563EB';

/** Neutral box plus a numbered chip per lesion, the same look as on screen. No class names or colors. */
function drawNumberedBoxes(g: CanvasRenderingContext2D, lesions: AnalyzeResponse['lesions'], W: number, H: number, font: number) {
  g.font = `600 ${font}px Inter, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const r = font * 0.85;
  for (const l of lesions) {
    const x = l.bbox.x1 * W, y = l.bbox.y1 * H;
    g.strokeStyle = BOX_COLOR; g.lineWidth = 2;
    g.strokeRect(x, y, (l.bbox.x2 - l.bbox.x1) * W, (l.bbox.y2 - l.bbox.y1) * H);
    const cx = Math.min(W - r, Math.max(r, x + r)), cy = Math.max(r, y - r - 2);
    g.fillStyle = BOX_COLOR;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.fillText(String(l.idx + 1), cx, cy + 1);
  }
}

function triggerBrowserDownload(url: string, filename: string, openInNewTab = false) {
  const a = document.createElement('a');
  a.href = url;
  if (openInNewTab) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  } else {
    a.download = filename;
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat file gambar.'));
    }, mimeType);
  });
}

/**
 * Deliver a generated Blob cleanly across Android/desktop browsers and iOS Safari/WKWebView.
 * Uses Web Share API (files) on iOS when supported so users can save directly to Files/Photos.
 */
export async function deliverExportBlob(blob: Blob, filename: string, shareTitle: string): Promise<void> {
  const ios = isIosPlatform();
  if (ios && typeof File !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  triggerBrowserDownload(url, filename, ios);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Guest detection image: neutral boxes numbered 1..n plus a footer strip with the count. No classification. */
export async function downloadDetectionPng(src: string, detection: DetectResponse) {
  const img = await loadImage(src);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const W = Math.round(img.width * scale), H = Math.round(img.height * scale);
  const font = Math.max(12, W / 55);
  const footer = Math.round(font * 2.6);
  const c = document.createElement('canvas');
  c.width = W; c.height = H + footer;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, W, H);
  drawNumberedBoxes(g, detection.lesions, W, H, font);
  g.fillStyle = '#EFF6FF'; g.fillRect(0, H, W, footer);
  g.fillStyle = '#1E40AF'; g.textAlign = 'left';
  g.fillText(`${detection.summary.total_lesions} ${COPY.detectResult.countUnit} · ${COPY.appName}`, font, H + footer / 2);
  const blob = await canvasToBlob(c, 'image/png');
  await deliverExportBlob(blob, 'acnevision-deteksi.png', 'Hasil Deteksi AcneVision AI');
}
