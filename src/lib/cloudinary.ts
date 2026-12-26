export const MAX_IMAGE_SIZE_MB = 10;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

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
}

export function validateImageFile(file: File): void {
  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen yalnızca geçerli bir görsel dosyası seçin.");
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      `Görsel boyutu ${MAX_IMAGE_SIZE_MB} MB sınırını aşıyor. Lütfen daha küçük bir dosya seçin.`
    );
  }
}

export function uploadToCloudinary(params: {
  blob: Blob;
  fileName: string;
  folder: string;
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  const { blob, fileName, folder, onProgress } = params;

  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    return Promise.reject(
      new Error(
        "Cloudinary ayarları eksik. Lütfen .env.local dosyasında NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ve NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET değerlerini tanımlayın."
      )
    );
  }

  if (blob.size > MAX_IMAGE_SIZE_BYTES) {
    return Promise.reject(
      new Error(
        `Sıkıştırılmış görsel boyutu ${MAX_IMAGE_SIZE_MB} MB sınırını aşıyor.`
      )
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`;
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
            format: data.format ?? "webp",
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
        reject(
          new Error(
            rawMsg
              ? `Görsel yüklenemedi: ${rawMsg}`
              : "Görsel Cloudinary sunucusuna yüklenemedi."
          )
        );
      } catch {
        reject(new Error("Cloudinary yanıtı okunamadı. Lütfen tekrar deneyin."));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Ağ bağlantısı hatası nedeniyle görsel yüklenemedi. İnternet bağlantınızı kontrol edin."
        )
      );
    };

    xhr.onabort = () => {
      reject(new Error("Görsel yükleme işlemi iptal edildi."));
    };

    xhr.send(formData);
  });
}

/**
 * Inserts Cloudinary automatic format & quality (`f_auto,q_auto`) and optional
 * resize directives into Cloudinary delivery URLs without touching non-Cloudinary URLs.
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

  // Avoid double-injecting if transformations already include f_auto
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
