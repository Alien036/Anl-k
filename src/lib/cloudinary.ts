export const MAX_IMAGE_SIZE_MB = 10;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export const CHAT_MEDIA_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";

const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim() ?? "";
const UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim() ?? "";

export const isCloudinaryConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET);

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
  duration?: number;
}

function inferMediaKindByExtension(fileName: string): "image" | "video" | null {
  const lower = fileName.toLowerCase();
  if (/\.(jpe?g|png|webp|gif)$/.test(lower)) return "image";
  if (/\.(mp4|webm|mov)$/.test(lower)) return "video";
  return null;
}

export function validateImageFile(file: File): void {
  const isAllowedType =
    ALLOWED_IMAGE_MIME_TYPES.has(file.type) ||
    (!file.type && inferMediaKindByExtension(file.name) === "image");

  if (!isAllowedType) {
    throw new Error(
      "Desteklenmeyen fotoğraf türü. Yalnızca JPG, PNG, WebP veya GIF seçebilirsiniz."
    );
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`Fotoğraf boyutu en fazla ${MAX_IMAGE_SIZE_MB} MB olabilir.`);
  }
}

export function validateVideoFile(file: File): void {
  const isAllowedType =
    ALLOWED_VIDEO_MIME_TYPES.has(file.type) ||
    (!file.type && inferMediaKindByExtension(file.name) === "video");

  if (!isAllowedType) {
    throw new Error(
      "Desteklenmeyen video türü. Yalnızca MP4, WebM veya MOV seçebilirsiniz."
    );
  }
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    throw new Error("Video boyutu en fazla 100 MB olabilir.");
  }
}

export function validateChatMediaFile(file: File): "image" | "video" {
  const isVideo =
    file.type.startsWith("video/") ||
    (!file.type && inferMediaKindByExtension(file.name) === "video");
  if (isVideo) {
    validateVideoFile(file);
    return "video";
  }

  const isImage =
    file.type.startsWith("image/") ||
    (!file.type && inferMediaKindByExtension(file.name) === "image");
  if (isImage) {
    validateImageFile(file);
    return "image";
  }

  throw new Error(
    "Desteklenmeyen dosya türü. Fotoğraf (JPG, PNG, WebP, GIF) veya video (MP4, WebM, MOV) seçin."
  );
}

function uploadResourceToCloudinary(params: {
  resourceType: "image" | "video";
  blob: Blob;
  fileName: string;
  folder: string;
  maxBytes: number;
  maxMbLabel: number;
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  const {
    resourceType,
    blob,
    fileName,
    folder,
    maxBytes,
    maxMbLabel,
    onProgress,
  } = params;

  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    return Promise.reject(
      new Error(
        "Cloudinary ayarları eksik. Lütfen .env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET değerlerini tanımlayın."
      )
    );
  }

  if (blob.size > maxBytes) {
    return Promise.reject(
      new Error(
        resourceType === "video"
          ? `Video boyutu en fazla ${maxMbLabel} MB olabilir.`
          : `Fotoğraf boyutu en fazla ${maxMbLabel} MB olabilir.`
      )
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/${resourceType}/upload`;
  const formData = new FormData();
  formData.append("file", blob, fileName);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", folder);

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          public_id?: string;
          width?: number;
          height?: number;
          bytes?: number;
          format?: string;
          duration?: number;
          error?: { message?: string };
        };

        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          onProgress?.(100);
          resolve({
            secureUrl: data.secure_url,
            publicId: data.public_id ?? "",
            width: data.width ?? 0,
            height: data.height ?? 0,
            bytes: data.bytes ?? blob.size,
            format: data.format ?? (resourceType === "video" ? "mp4" : "webp"),
            duration:
              typeof data.duration === "number" ? data.duration : undefined,
          });
          return;
        }

        const rawMsg = data.error?.message ?? "";
        if (rawMsg.toLowerCase().includes("preset")) {
          reject(
            new Error(
              "Cloudinary yükleme ön ayarı (upload_preset) geçersiz veya unsigned değil."
            )
          );
          return;
        }
        if (rawMsg.toLowerCase().includes("file size too large")) {
          reject(
            new Error(
              resourceType === "video"
                ? "Video boyutu Cloudinary limitini aşıyor. Daha kısa veya küçük bir video seçin."
                : "Fotoğraf boyutu çok büyük."
            )
          );
          return;
        }
        reject(
          new Error(
            rawMsg
              ? `Medya yüklenemedi: ${rawMsg}`
              : "Medya Cloudinary sunucusuna yüklenemedi."
          )
        );
      } catch {
        reject(new Error("Cloudinary yanıtı okunamadı. Lütfen tekrar deneyin."));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Ağ bağlantısı hatası nedeniyle medya yüklenemedi. İnternet bağlantınızı kontrol edin."
        )
      );
    };

    xhr.onabort = () => {
      reject(new Error("Medya yükleme işlemi iptal edildi."));
    };

    xhr.send(formData);
  });
}

export function uploadToCloudinary(params: {
  blob: Blob;
  fileName: string;
  folder: string;
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  return uploadResourceToCloudinary({
    resourceType: "image",
    ...params,
    maxBytes: MAX_IMAGE_SIZE_BYTES,
    maxMbLabel: MAX_IMAGE_SIZE_MB,
  });
}

export function uploadVideoToCloudinary(params: {
  blob: Blob;
  fileName: string;
  folder: string;
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  return uploadResourceToCloudinary({
    resourceType: "video",
    ...params,
    maxBytes: MAX_VIDEO_SIZE_BYTES,
    maxMbLabel: MAX_VIDEO_SIZE_MB,
  });
}

/**
 * Inserts Cloudinary automatic format & quality (`f_auto,q_auto`) and optional
 * resize directives into Cloudinary image delivery URLs.
 */
export function optimizeCloudinaryUrl(
  url?: string,
  options?: { width?: number; crop?: "fill" | "limit" }
): string {
  if (!url) return "";
  const marker = "/image/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) {
    return url;
  }

  const [prefix, rest] = url.split(marker);
  if (!rest) return url;
  if (rest.startsWith("f_auto")) return url;

  const transforms = ["f_auto", "q_auto"];
  if (options?.width) {
    transforms.push(`w_${options.width}`);
    transforms.push(`c_${options.crop ?? "limit"}`);
  }

  return `${prefix}${marker}${transforms.join(",")}/${rest}`;
}

/**
 * Inserts `f_auto,q_auto` into Cloudinary video delivery URLs.
 */
export function optimizeCloudinaryVideoUrl(url?: string): string {
  if (!url) return "";
  const marker = "/video/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) {
    return url;
  }

  const [prefix, rest] = url.split(marker);
  if (!rest) return url;
  if (rest.startsWith("f_auto")) return url;

  return `${prefix}${marker}f_auto,q_auto/${rest}`;
}

/**
 * Derives a Cloudinary `.jpg` poster thumbnail URL from a Cloudinary video URL.
 */
export function getCloudinaryVideoPosterUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const marker = "/video/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) {
    return undefined;
  }

  const [prefix, rest] = url.split(marker);
  if (!rest) return undefined;

  const withoutQuery = rest.split("?")[0];
  const jpgPath = /\.[a-z0-9]+$/i.test(withoutQuery)
    ? withoutQuery.replace(/\.[a-z0-9]+$/i, ".jpg")
    : `${withoutQuery}.jpg`;

  return `${prefix}${marker}so_auto,f_jpg,q_auto,w_720/${jpgPath}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
