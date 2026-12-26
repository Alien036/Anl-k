import { isDemoMode } from "@/lib/firebase";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_IMAGE_SIZE_MB,
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_SIZE_MB,
  getCloudinaryVideoPosterUrl,
  isCloudinaryConfigured,
  resolveMimeType,
  uploadToCloudinary,
  validateImageFile,
  validateVideoFile,
} from "@/lib/cloudinary";
import {
  compressImageFile,
  type CompressedImageResult,
} from "@/lib/imageCompress";
import {
  VIDEO_COMPRESS_THRESHOLD_BYTES,
  compressVideoFile,
  extractVideoMetadata,
} from "@/lib/videoCompress";
import type { MediaAttachment } from "@/types/chat";

export {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_IMAGE_SIZE_MB,
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_SIZE_MB,
  validateImageFile,
  validateVideoFile,
};

/**
 * Validates any selected chat media file (photo or video) before preview or upload.
 * Returns `"image"` or `"video"`, or throws a clear Turkish error message.
 */
export function validateMediaFile(file: File): "image" | "video" {
  const mime = resolveMimeType(file);
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
    validateImageFile(file);
    return "image";
  }
  if ((ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mime)) {
    validateVideoFile(file);
    return "video";
  }
  if (mime.startsWith("video/")) {
    throw new Error(
      "Desteklenmeyen video türü. Yalnızca MP4, WebM veya MOV (QuickTime) video yükleyebilirsiniz."
    );
  }
  if (mime.startsWith("image/")) {
    throw new Error(
      "Desteklenmeyen fotoğraf türü. Yalnızca JPEG, PNG, WebP veya GIF yükleyebilirsiniz."
    );
  }
  throw new Error(
    "Desteklenmeyen dosya türü. Yalnızca JPEG, PNG, WebP, GIF fotoğraf veya MP4, WebM, MOV video yükleyebilirsiniz."
  );
}

export async function uploadChatPhoto(params: {
  chatId: string;
  file: File;
  caption?: string;
  onProgress?: (percent: number) => void;
}): Promise<MediaAttachment> {
  const { chatId, file, caption, onProgress } = params;
  validateImageFile(file);
  onProgress?.(8);

  const compressed: CompressedImageResult = await compressImageFile(file, {
    maxDimension: 1600,
    quality: 0.82,
  });
  onProgress?.(25);

  const cleanCaption = caption?.trim();
  const mediaId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (!isCloudinaryConfigured) {
    if (isDemoMode) {
      onProgress?.(75);
      await new Promise((r) => setTimeout(r, 100));
      onProgress?.(100);
      return {
        id: mediaId,
        type: "image",
        url: compressed.dataUrl,
        thumbDataUrl: compressed.thumbDataUrl,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        size: compressed.size,
        sizeBytes: compressed.size,
        ...(cleanCaption ? { caption: cleanCaption } : {}),
      };
    }
    throw new Error(
      "Cloudinary yapılandırması bulunamadı (.env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET tanımlı olmalıdır)."
    );
  }

  const ext = compressed.mimeType === "image/webp" ? "webp" : "jpg";
  const result = await uploadToCloudinary({
    blob: compressed.blob,
    fileName: `${mediaId}.${ext}`,
    folder: `anlik/chats/${chatId}`,
    resourceType: "image",
    onProgress: (xhrPct) => {
      const scaled = Math.min(99, Math.round(25 + xhrPct * 0.75));
      onProgress?.(scaled);
    },
  });
  onProgress?.(100);

  return {
    id: mediaId,
    type: "image",
    url: result.secureUrl,
    thumbDataUrl: compressed.thumbDataUrl,
    width: result.width || compressed.width,
    height: result.height || compressed.height,
    mimeType: compressed.mimeType,
    size: result.bytes || compressed.size,
    sizeBytes: result.bytes || compressed.size,
    ...(cleanCaption ? { caption: cleanCaption } : {}),
  };
}

export async function uploadChatVideo(params: {
  chatId: string;
  file: File;
  caption?: string;
  onStage?: (stage: "compressing" | "uploading", percent: number) => void;
  onProgress?: (percent: number) => void;
}): Promise<MediaAttachment> {
  const { chatId, file, caption, onStage, onProgress } = params;
  validateVideoFile(file);

  let uploadBlob: Blob = file;
  let uploadMime = resolveMimeType(file) || "video/mp4";
  let durationSec = 0;
  let width = 0;
  let height = 0;
  let posterDataUrl: string | undefined;

  if (file.size > VIDEO_COMPRESS_THRESHOLD_BYTES) {
    onStage?.("compressing", 0);
    const compressed = await compressVideoFile(file, {
      maxHeight: 720,
      videoBitsPerSecond: 1_500_000,
      onProgress: (pct) => {
        onStage?.("compressing", pct);
        onProgress?.(Math.round(pct * 0.4));
      },
    });
    uploadBlob = compressed.blob;
    uploadMime = compressed.mimeType;
    durationSec = compressed.durationSec;
    width = compressed.width;
    height = compressed.height;
    posterDataUrl = compressed.posterDataUrl;
  } else {
    const meta = await extractVideoMetadata(file).catch(() => ({
      durationSec: 0,
      width: 0,
      height: 0,
      posterDataUrl: undefined,
    }));
    durationSec = meta.durationSec;
    width = meta.width;
    height = meta.height;
    posterDataUrl = meta.posterDataUrl;
  }

  // Final safety check against 100 MB limit
  if (uploadBlob.size > MAX_VIDEO_SIZE_BYTES) {
    throw new Error(`Video boyutu en fazla ${MAX_VIDEO_SIZE_MB} MB olabilir.`);
  }

  const cleanCaption = caption?.trim();
  const mediaId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (!isCloudinaryConfigured) {
    if (isDemoMode) {
      onStage?.("uploading", 60);
      const localUrl = URL.createObjectURL(uploadBlob);
      await new Promise((r) => setTimeout(r, 120));
      onStage?.("uploading", 100);
      onProgress?.(100);
      return {
        id: mediaId,
        type: "video",
        url: localUrl,
        thumbnailUrl: posterDataUrl,
        thumbDataUrl: posterDataUrl,
        width: width || undefined,
        height: height || undefined,
        mimeType: uploadMime,
        size: uploadBlob.size,
        sizeBytes: uploadBlob.size,
        durationSec: durationSec || undefined,
        ...(cleanCaption ? { caption: cleanCaption } : {}),
      };
    }
    throw new Error(
      "Cloudinary yapılandırması bulunamadı (.env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET tanımlı olmalıdır)."
    );
  }

  const ext = uploadMime.includes("webm")
    ? "webm"
    : uploadMime.includes("quicktime")
      ? "mov"
      : "mp4";

  onStage?.("uploading", 0);
  const result = await uploadToCloudinary({
    blob: uploadBlob,
    fileName: `${mediaId}.${ext}`,
    folder: `anlik/chats/${chatId}`,
    resourceType: "video",
    onProgress: (xhrPct) => {
      onStage?.("uploading", xhrPct);
      onProgress?.(xhrPct);
    },
  });
  onStage?.("uploading", 100);
  onProgress?.(100);

  const thumbnailUrl =
    getCloudinaryVideoPosterUrl(result.secureUrl) ?? posterDataUrl;
  const finalDuration =
    typeof result.duration === "number" && result.duration > 0
      ? Math.round(result.duration)
      : durationSec || undefined;

  return {
    id: mediaId,
    type: "video",
    url: result.secureUrl,
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    width: result.width || width || undefined,
    height: result.height || height || undefined,
    mimeType: uploadMime,
    size: result.bytes || uploadBlob.size,
    sizeBytes: result.bytes || uploadBlob.size,
    ...(finalDuration ? { durationSec: finalDuration } : {}),
    ...(cleanCaption ? { caption: cleanCaption } : {}),
  };
}

export async function uploadAvatarBlob(params: {
  pathPrefix: string; // e.g. "avatars/uid" or "groups/chatId"
  compressed?: CompressedImageResult;
  file?: File;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  const { pathPrefix, file, onProgress } = params;
  let compressed = params.compressed;

  if (!compressed) {
    if (!file) {
      throw new Error("Yüklenecek görsel bulunamadı.");
    }
    validateImageFile(file);
    onProgress?.(10);
    compressed = await compressImageFile(file, {
      maxDimension: 400,
      quality: 0.84,
    });
  }

  onProgress?.(25);

  if (!isCloudinaryConfigured) {
    if (isDemoMode) {
      onProgress?.(100);
      return compressed.dataUrl;
    }
    throw new Error(
      "Cloudinary yapılandırması bulunamadı (.env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET tanımlı olmalıdır)."
    );
  }

  const isGroup = pathPrefix.startsWith("groups");
  const folder = isGroup ? "anlik/groups" : "anlik/avatars";
  const ext = compressed.mimeType === "image/webp" ? "webp" : "jpg";
  const safeName = `${isGroup ? "group" : "avatar"}_${Date.now()}.${ext}`;

  const result = await uploadToCloudinary({
    blob: compressed.blob,
    fileName: safeName,
    folder,
    resourceType: "image",
    onProgress: (xhrPct) => {
      const scaled = Math.min(99, Math.round(25 + xhrPct * 0.75));
      onProgress?.(scaled);
    },
  });
  onProgress?.(100);

  return result.secureUrl;
}
