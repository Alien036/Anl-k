import { isDemoMode } from "@/lib/firebase";
import {
  getCloudinaryVideoPosterUrl,
  isCloudinaryConfigured,
  uploadToCloudinary,
  uploadVideoToCloudinary,
  validateImageFile,
  validateVideoFile,
} from "@/lib/cloudinary";
import {
  compressImageFile,
  type CompressedImageResult,
} from "@/lib/imageCompress";
import {
  compressVideoFile,
  VIDEO_COMPRESS_THRESHOLD_BYTES,
} from "@/lib/videoCompress";
import type { MediaAttachment } from "@/types/chat";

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
  onStatus?: (status: {
    stage: "compressing" | "uploading";
    progress: number;
  }) => void;
}): Promise<MediaAttachment> {
  const { chatId, file, caption, onStatus } = params;
  validateVideoFile(file);

  const willCompress = file.size > VIDEO_COMPRESS_THRESHOLD_BYTES;
  if (willCompress) {
    onStatus?.({ stage: "compressing", progress: 2 });
  }

  const processed = await compressVideoFile(file, {
    thresholdBytes: VIDEO_COMPRESS_THRESHOLD_BYTES,
    maxHeight: 720,
    videoBitsPerSecond: 1_500_000,
    onProgress: (pct) => {
      onStatus?.({ stage: "compressing", progress: pct });
    },
  });

  const cleanCaption = caption?.trim();
  const mediaId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  onStatus?.({ stage: "uploading", progress: 2 });

  if (!isCloudinaryConfigured) {
    if (isDemoMode) {
      onStatus?.({ stage: "uploading", progress: 100 });
      const localUrl = URL.createObjectURL(processed.blob);
      return {
        id: mediaId,
        type: "video",
        url: localUrl,
        ...(processed.posterDataUrl
          ? {
              thumbnailUrl: processed.posterDataUrl,
              thumbDataUrl: processed.posterDataUrl,
            }
          : {}),
        width: processed.width,
        height: processed.height,
        mimeType: processed.mimeType,
        size: processed.blob.size,
        sizeBytes: processed.blob.size,
        durationSec: processed.durationSec,
        ...(cleanCaption ? { caption: cleanCaption } : {}),
      };
    }
    throw new Error(
      "Cloudinary yapılandırması bulunamadı (.env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET tanımlı olmalıdır)."
    );
  }

  const ext = processed.mimeType.includes("webm")
    ? "webm"
    : processed.mimeType.includes("quicktime")
      ? "mov"
      : "mp4";

  const result = await uploadVideoToCloudinary({
    blob: processed.blob,
    fileName: `${mediaId}.${ext}`,
    folder: `anlik/chats/${chatId}`,
    onProgress: (pct) => {
      onStatus?.({ stage: "uploading", progress: pct });
    },
  });

  const posterUrl =
    getCloudinaryVideoPosterUrl(result.secureUrl) ||
    processed.posterDataUrl ||
    undefined;

  return {
    id: mediaId,
    type: "video",
    url: result.secureUrl,
    ...(posterUrl ? { thumbnailUrl: posterUrl } : {}),
    ...(processed.posterDataUrl ? { thumbDataUrl: processed.posterDataUrl } : {}),
    width: result.width || processed.width,
    height: result.height || processed.height,
    mimeType: processed.mimeType,
    size: result.bytes || processed.blob.size,
    sizeBytes: result.bytes || processed.blob.size,
    durationSec:
      typeof result.duration === "number" && result.duration > 0
        ? Math.round(result.duration)
        : processed.durationSec,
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
    onProgress: (xhrPct) => {
      const scaled = Math.min(99, Math.round(25 + xhrPct * 0.75));
      onProgress?.(scaled);
    },
  });
  onProgress?.(100);

  return result.secureUrl;
}
