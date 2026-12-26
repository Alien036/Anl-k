import { MAX_IMAGE_SIZE_BYTES, MAX_IMAGE_SIZE_MB } from "@/lib/cloudinary";

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  thumbDataUrl: string;
  width: number;
  height: number;
  mimeType: string;
  size: number;
}

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Görsel okunamadı."));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Görsel sıkıştırılamadı."));
      },
      mimeType,
      quality
    );
  });
}

function supportsWebP(): boolean {
  if (typeof document === "undefined") return false;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  return canvas.toDataURL("image/webp").startsWith("data:image/webp");
}

function createBlurThumb(img: HTMLImageElement): string {
  const thumbMax = 28;
  const ratio = Math.min(thumbMax / img.width, thumbMax / img.height, 1);
  const w = Math.max(12, Math.round(img.width * ratio));
  const h = Math.max(12, Math.round(img.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.45);
}

export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen yalnızca geçerli bir görsel dosyası seçin.");
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      `Görsel boyutu ${MAX_IMAGE_SIZE_MB} MB sınırını aşıyor. Lütfen daha küçük bir dosya seçin.`
    );
  }

  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.82;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(
      maxDimension / img.width,
      maxDimension / img.height,
      1
    );
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Görsel işleme alanı oluşturulamadı.");

    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = supportsWebP() ? "image/webp" : "image/jpeg";
    const blob = await canvasToBlob(canvas, mimeType, quality);
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const thumbDataUrl = createBlurThumb(img);

    return {
      blob,
      dataUrl,
      thumbDataUrl,
      width,
      height,
      mimeType,
      size: blob.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function getCroppedImage(
  imageSrc: string,
  pixelCrop: CropArea,
  outputSize = 400
): Promise<CompressedImageResult> {
  const safeSize = Math.min(outputSize, 400);
  const img = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = safeSize;
  canvas.height = safeSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Görsel işleme alanı oluşturulamadı.");

  ctx.drawImage(
    img,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    safeSize,
    safeSize
  );

  const mimeType = supportsWebP() ? "image/webp" : "image/jpeg";
  const blob = await canvasToBlob(canvas, mimeType, 0.84);
  const dataUrl = canvas.toDataURL(mimeType, 0.84);
  const thumbDataUrl = createBlurThumb(img);

  return {
    blob,
    dataUrl,
    thumbDataUrl,
    width: safeSize,
    height: safeSize,
    mimeType,
    size: blob.size,
  };
}
