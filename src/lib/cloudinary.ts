export const MAX_IMAGE_SIZE_MB = 10;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

export const MAX_VIDEO_SIZE_MB = 100;
export const MAX_VIDEO_SIZE_BYTES = MAX_VIDEO_SIZE_MB * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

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

export function resolveMimeType(file: File): string {
  const raw = file.type.toLowerCase().trim();
  if (raw === "image/jpg") return "image/jpeg";
  if (raw) return raw;

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "mp4":
    case "m4v":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "mov":
      return "video/quicktime";
    default:
      return "";
  }
}

export function validateImageFile(file: File): void {
  const mime = resolveMimeType(file);
  if (
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)
  ) {
    throw new Error(
      "Desteklenmeyen fotoğraf türü. Yalnızca JPEG, PNG, WebP veya GIF yükleyebilirsiniz."
    );
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      `Fotoğraf boyutu en fazla ${MAX_IMAGE_SIZE_MB} MB olabilir.`
    );
  }
}

export function validateVideoFile(file: File): void {
  const mime = resolveMimeType(file);
  if (
    !(ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mime)
  ) {
    throw new Error(
      "Desteklenmeyen video türü. Yalnızca MP4, WebM veya MOV (QuickTime) video yükleyebilirsiniz."
    );
  }
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    throw new Error(
      `Video boyutu en fazla ${MAX_VIDEO_SIZE_MB} MB olabilir.`
    );
  }
}

export function uploadToCloudinary(params: {
  blob: Blob;
  fileName: string;
  folder: string;
  resourceType?: "image" | "video";
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  const {
    blob,
    fileName,
    folder,
    resourceType = "image",
    onProgress,
  } = params;

  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    return Promise.reject(
      new Error(
        "Cloudinary ayarları eksik. Lütfen .env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET değerlerini tanımlayın."
      )
    );
  }

  const maxBytes =
    resourceType === "video" ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
  if (blob.size > maxBytes) {
    return Promise.reject(
      new Error(
        resourceType === "video"
          ? `Video boyutu en fazla ${MAX_VIDEO_SIZE_MB} MB olabilir.`
          : `Fotoğraf boyutu en fazla ${MAX_IMAGE_SIZE_MB} MB olabilir.`
      )
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    CLOUD_NAME
  )}/${resourceType}/upload`;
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
        const label = resourceType === "video" ? "Video" : "Görsel";
        reject(
          new Error(
            rawMsg
              ? `${label} yüklenemedi: ${rawMsg}`
              : `${label} Cloudinary sunucusuna yüklenemedi.`
          )
        );
      } catch {
        reject(new Error("Cloudinary yanıtı okunamadı. Lütfen tekrar deneyin."));
      }
    };

    xhr.onerror = () => {
      const label = resourceType === "video" ? "video" : "görsel";
      reject(
        new Error(
          `Ağ bağlantısı hatası nedeniyle ${label} yüklenemedi. İnternet bağlantınızı kontrol edin.`
        )
      );
    };

    xhr.onabort = () => {
      const label = resourceType === "video" ? "Video" : "Görsel";
      reject(new Error(`${label} yükleme işlemi iptal edildi.`));
    };

    xhr.send(formData);
  });
}

/**
 * Inserts Cloudinary automatic format & quality (`f_auto,q_auto`) and optional
 * resize directives into Cloudinary image delivery URLs without touching non-Cloudinary URLs.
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

  if (rest.startsWith("f_auto")) {
    return url;
  }

  const transforms = ["f_auto", "q_auto"];
  if (options?.width) {
    transforms.push(`w_${options.width}`);
    transforms.push(`c_${options.crop ?? "limit"}`);
  }

  return `${prefix}${marker}${transforms.join(",")}/${rest}`;
}

/**
 * Inserts `f_auto,q_auto` into Cloudinary video delivery URLs for optimized playback.
 */
export function optimizeCloudinaryVideoUrl(url?: string): string {
  if (!url) return "";
  const marker = "/video/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) {
    return url;
  }

  const [prefix, rest] = url.split(marker);
  if (!rest) return url;

  if (rest.startsWith("f_auto")) {
    return url;
  }

  return `${prefix}${marker}f_auto,q_auto/${rest}`;
}

/**
 * Builds a Cloudinary `.jpg` poster frame URL from a Cloudinary video `secure_url`.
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
  const jpgPath = withoutQuery.replace(/\.[a-z0-9]+$/i, ".jpg");
  return `${prefix}${marker}so_0,f_jpg,q_auto,w_720/${jpgPath}`;
}
