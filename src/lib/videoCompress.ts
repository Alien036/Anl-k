export const VIDEO_COMPRESS_THRESHOLD_BYTES = 8 * 1024 * 1024; // 8 MB

export interface VideoMetadataResult {
  durationSec: number;
  width: number;
  height: number;
  posterDataUrl: string;
}

export interface CompressedVideoResult {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  durationSec: number;
  posterDataUrl: string;
  wasCompressed: boolean;
}

function capturePosterFromVideo(video: HTMLVideoElement): string {
  try {
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 360;
    const scale = Math.min(480 / w, 480 / h, 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(16, Math.round(w * scale));
    canvas.height = Math.max(16, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return "";
  }
}

export function readVideoMetadata(file: File): Promise<VideoMetadataResult> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve({ durationSec: 0, width: 0, height: 0, posterDataUrl: "" });
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    let finished = false;
    const done = (result: VideoMetadataResult) => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      done({
        durationSec: Number.isFinite(video.duration)
          ? Math.round(video.duration)
          : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        posterDataUrl: "",
      });
    }, 6000);

    video.onloadedmetadata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0.4 ? 0.25 : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timer);
        done({
          durationSec: Number.isFinite(video.duration)
            ? Math.round(video.duration)
            : 0,
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          posterDataUrl: "",
        });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const posterDataUrl = capturePosterFromVideo(video);
      done({
        durationSec: Number.isFinite(video.duration)
          ? Math.round(video.duration)
          : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        posterDataUrl,
      });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      done({ durationSec: 0, width: 0, height: 0, posterDataUrl: "" });
    };

    video.src = url;
  });
}

function pickSupportedRecorderMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return null;
  }
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

/**
 * Compresses videos larger than 8 MB on the client using <video> + <canvas> +
 * MediaRecorder (target <= 720p, ~1.5 Mbps) while preserving audio.
 * Safely falls back to the original file if unsupported or if output is not smaller.
 */
export async function compressVideoFile(
  file: File,
  options: {
    thresholdBytes?: number;
    maxHeight?: number;
    videoBitsPerSecond?: number;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<CompressedVideoResult> {
  const thresholdBytes =
    options.thresholdBytes ?? VIDEO_COMPRESS_THRESHOLD_BYTES;
  const maxHeight = options.maxHeight ?? 720;
  const videoBitsPerSecond = options.videoBitsPerSecond ?? 1_500_000;

  const meta = await readVideoMetadata(file);

  // Skip compression for <= 8 MB files
  if (file.size <= thresholdBytes) {
    return {
      blob: file,
      mimeType: file.type || "video/mp4",
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      posterDataUrl: meta.posterDataUrl,
      wasCompressed: false,
    };
  }

  const recorderMime = pickSupportedRecorderMime();
  if (
    !recorderMime ||
    typeof document === "undefined" ||
    typeof HTMLCanvasElement.prototype.captureStream !== "function"
  ) {
    return {
      blob: file,
      mimeType: file.type || "video/mp4",
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      posterDataUrl: meta.posterDataUrl,
      wasCompressed: false,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = objectUrl;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";

  let audioCtx: AudioContext | null = null;
  let rafId = 0;
  let canvasStream: MediaStream | null = null;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (canvasStream) {
      for (const t of canvasStream.getTracks()) t.stop();
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Video yüklenemedi"));
    });

    const srcW = video.videoWidth || meta.width || 1280;
    const srcH = video.videoHeight || meta.height || 720;
    const duration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : meta.durationSec || 1;

    // Limit max resolution to 720p (keep even dimensions for video encoders)
    const scale = Math.min(maxHeight / Math.min(srcW, srcH), 1280 / Math.max(srcW, srcH), 1);
    const targetW = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context unavailable");
    }

    canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Preserve audio via Web Audio MediaStreamDestination without playing aloud
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (AudioCtx) {
      try {
        audioCtx = new AudioCtx();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        for (const audioTrack of dest.stream.getAudioTracks()) {
          tracks.push(audioTrack);
        }
      } catch {
        // Fallback to video-only track if audio node cannot attach
        video.muted = true;
      }
    } else {
      video.muted = true;
    }

    const combinedStream = new MediaStream(tracks);
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: recorderMime,
      videoBitsPerSecond,
      audioBitsPerSecond: 96_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const cleanType = recorderMime.split(";")[0];
        resolve(new Blob(chunks, { type: cleanType }));
      };
      recorder.onerror = () => reject(new Error("Video sıkıştırma başarısız"));

      const drawFrame = () => {
        if (video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const pct = Math.min(99, Math.round((video.currentTime / duration) * 100));
        options.onProgress?.(pct);
        rafId = requestAnimationFrame(drawFrame);
      };

      video.onended = () => {
        options.onProgress?.(100);
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      };

      recorder.start(250);
      void video
        .play()
        .then(() => {
          drawFrame();
        })
        .catch((err) => {
          if (recorder.state !== "inactive") recorder.stop();
          reject(err);
        });
    });

    cleanup();

    // Only keep compressed output if it is genuinely valid and smaller than the original
    if (recordedBlob.size > 0 && recordedBlob.size < file.size) {
      return {
        blob: recordedBlob,
        mimeType: recordedBlob.type || "video/webm",
        width: targetW,
        height: targetH,
        durationSec: Math.round(duration),
        posterDataUrl: meta.posterDataUrl,
        wasCompressed: true,
      };
    }

    return {
      blob: file,
      mimeType: file.type || "video/mp4",
      width: meta.width,
      height: meta.height,
      durationSec: Math.round(duration),
      posterDataUrl: meta.posterDataUrl,
      wasCompressed: false,
    };
  } catch {
    cleanup();
    // Safe fallback to original file (< 100 MB already validated)
    return {
      blob: file,
      mimeType: file.type || "video/mp4",
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      posterDataUrl: meta.posterDataUrl,
      wasCompressed: false,
    };
  }
}
