import { jsPDF } from 'jspdf';
import { COPY, SEVERITY_META, SEVERITY_ORDER, type AnalyzeResponse, type DetectResponse } from '@acnevision/shared';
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

/** Draw the photo with numbered neutral boxes onto a canvas (max side 1280px). */
export async function renderAnnotatedCanvas(src: string, analysis: AnalyzeResponse): Promise<HTMLCanvasElement> {
  const img = await loadImage(src);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, c.width, c.height);
  drawNumberedBoxes(g, analysis.lesions, c.width, c.height, Math.max(12, c.width / 55));
  return c;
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

export async function downloadPdf(src: string, analysis: AnalyzeResponse) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const c = await renderAnnotatedCanvas(src, analysis);
  let y = 18;
  doc.setFontSize(18); doc.text('AcneVision AI - Ringkasan Analisis', 15, y); y += 8;
  doc.setFontSize(10); doc.setTextColor(100); doc.text(new Date().toLocaleString('id-ID'), 15, y); y += 8;

  const maxW = 90, ratio = c.height / c.width, imgH = Math.min(120, maxW * ratio), imgW = imgH / ratio;
  doc.addImage(c.toDataURL('image/jpeg', 0.85), 'JPEG', 15, y, imgW, imgH);

  const cls = analysis.classification;
  let ty = y + 4;
  doc.setTextColor(0); doc.setFontSize(11);
  const rows: string[] = [
    `Total jerawat (hasil deteksi): ${analysis.summary.total_lesions}`,
    // No lesions means no severity: say so plainly instead of printing a level.
    ...(cls
      ? [
        `Tingkat keparahan (analisis AI): ${SEVERITY_META[cls.severity].label}`,
        `Keyakinan tingkat keparahan: ${Math.round(cls.confidence * 100)}%`,
      ]
      : [COPY.result.emptyTitle]),
    `Waktu analisis: ${analysis.timing_ms.total} ms`,
    ...(cls
      ? ['', 'Probabilitas tingkat keparahan:', ...SEVERITY_ORDER.map((k) => `${SEVERITY_META[k].label}: ${Math.round((cls.probabilities[k] ?? 0) * 100)}%`)]
      : []),
  ];
  for (const r of rows) { doc.text(r, 15 + imgW + 8, ty); ty += 6; }

  y += imgH + 10;
  doc.setFontSize(9); doc.setTextColor(185, 28, 28);
  doc.text(doc.splitTextToSize(COPY.disclaimer, 180), 15, y);
  const pdfBlob = doc.output('blob');
  await deliverExportBlob(pdfBlob, 'acnevision-ringkasan.pdf', 'Ringkasan Analisis AcneVision AI');
}
