export const VIDEO_COMPRESS_THRESHOLD_BYTES = 8 * 1024 * 1024; // 8 MB

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  posterDataUrl?: string;
}

export interface CompressedVideoResult {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  posterDataUrl?: string;
  wasCompressed: boolean;
}

const PREFERRED_MIME_TYPES = [
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9,opus",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
  "video/webm",
];

function pickSupportedRecorderMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return null;
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return null;
  }
  for (const mime of PREFERRED_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // ignore unsupported query
    }
  }
  return null;
}

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxShortEdge = 720,
  maxLongEdge = 1280
): { width: number; height: number } {
  const w = Math.max(2, srcWidth || 1280);
  const h = Math.max(2, srcHeight || 720);
  const isLandscape = w >= h;
  const maxW = isLandscape ? maxLongEdge : maxShortEdge;
  const maxH = isLandscape ? maxShortEdge : maxLongEdge;

  const scale = Math.min(1, maxW / w, maxH / h);
  // Keep dimensions even for VP8/H.264 encoders
  const targetW = Math.max(2, Math.floor((w * scale) / 2) * 2);
  const targetH = Math.max(2, Math.floor((h * scale) / 2) * 2);
  return { width: targetW, height: targetH };
}

function capturePosterFromVideo(video: HTMLVideoElement): string | undefined {
  try {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return undefined;
    const scale = Math.min(1, 480 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return undefined;
  }
}

export async function extractVideoMetadata(file: File): Promise<VideoMetadata> {
  if (typeof window === "undefined") {
    return { durationSec: 0, width: 0, height: 0 };
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => resolve(), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("Video meta verileri okunamadı."));
      };
      video.src = objectUrl;
    });

    const durationSec =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.round(video.duration)
        : 0;
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;

    // Seek slightly forward to capture a non-black poster frame
    let posterDataUrl: string | undefined;
    try {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => resolve(), 2500);
        const onFrameReady = () => {
          window.clearTimeout(timer);
          posterDataUrl = capturePosterFromVideo(video);
          resolve();
        };
        if (video.readyState >= 2) {
          onFrameReady();
          return;
        }
        video.onloadeddata = onFrameReady;
        video.onseeked = onFrameReady;
        try {
          video.currentTime = Math.min(0.2, Math.max(0, (video.duration || 0) * 0.1));
        } catch {
          // ignore seek errors
        }
      });
    } catch {
      // poster is optional
    }

    return { durationSec, width, height, posterDataUrl };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressVideoFile(
  file: File,
  options?: {
    maxHeight?: number;
    videoBitsPerSecond?: number;
    audioBitsPerSecond?: number;
    onProgress?: (percent: number) => void;
  }
): Promise<CompressedVideoResult> {
  const maxShortEdge = options?.maxHeight ?? 720;
  const videoBitsPerSecond = options?.videoBitsPerSecond ?? 1_500_000;
  const audioBitsPerSecond = options?.audioBitsPerSecond ?? 128_000;
  const onProgress = options?.onProgress;

  const meta = await extractVideoMetadata(file).catch(() => ({
    durationSec: 0,
    width: 0,
    height: 0,
    posterDataUrl: undefined,
  }));

  const fallback = (): CompressedVideoResult => ({
    blob: file,
    mimeType: file.type || "video/mp4",
    sizeBytes: file.size,
    durationSec: meta.durationSec,
    width: meta.width,
    height: meta.height,
    posterDataUrl: meta.posterDataUrl,
    wasCompressed: false,
  });

  if (file.size <= VIDEO_COMPRESS_THRESHOLD_BYTES) {
    return fallback();
  }

  const chosenMime = pickSupportedRecorderMime();
  if (
    !chosenMime ||
    typeof HTMLCanvasElement === "undefined" ||
    typeof HTMLCanvasElement.prototype.captureStream !== "function"
  ) {
    return fallback();
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = objectUrl;
  video.playsInline = true;
  video.preload = "auto";
  video.muted = false;
  video.volume = 1;

  let audioCtx: AudioContext | null = null;
  let rafId: number | null = null;
  let combinedStream: MediaStream | null = null;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error("Video yükleme zaman aşımına uğradı.")),
        12_000
      );
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("Video çözümlenemedi."));
      };
    });

    const duration =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : meta.durationSec || 0;
    const { width, height } = computeTargetDimensions(
      video.videoWidth || meta.width || 1280,
      video.videoHeight || meta.height || 720,
      maxShortEdge,
      Math.round((maxShortEdge * 16) / 9)
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return fallback();
    }

    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Route audio through Web Audio API destination without connecting to speakers
    // so audio is preserved in the recording while remaining silent during compression.
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtxCtor) {
        audioCtx = new AudioCtxCtor();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        for (const audioTrack of dest.stream.getAudioTracks()) {
          tracks.push(audioTrack);
        }
      }
    } catch {
      // If Web Audio fails, try video.captureStream() audio tracks if available
      try {
        const videoWithCapture = video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
        };
        const vStream = videoWithCapture.captureStream?.();
        if (vStream) {
          for (const audioTrack of vStream.getAudioTracks()) {
            tracks.push(audioTrack);
          }
        }
      } catch {
        // Proceed with video-only track if audio capture is unavailable
      }
    }

    combinedStream = new MediaStream(tracks);
    const chunks: BlobPart[] = [];

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosenMime,
      videoBitsPerSecond,
      audioBitsPerSecond,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const baseType = chosenMime.split(";")[0] || "video/webm";
        resolve(new Blob(chunks, { type: baseType }));
      };
      recorder.onerror = () => {
        reject(new Error("Video sıkıştırma sırasında hata oluştu."));
      };
    });

    onProgress?.(1);
    recorder.start(500);

    let lastReportedPct = 1;
    const drawLoop = () => {
      if (video.ended || video.paused) return;
      ctx.drawImage(video, 0, 0, width, height);
      if (duration > 0) {
        const pct = Math.min(
          99,
          Math.max(1, Math.round((video.currentTime / duration) * 100))
        );
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          onProgress?.(pct);
        }
      }
      rafId = window.requestAnimationFrame(drawLoop);
    };

    const playFinished = new Promise<void>((resolve, reject) => {
      video.onended = () => resolve();
      video.onerror = () => reject(new Error("Video oynatma hatası."));
    });

    await video.play();
    rafId = window.requestAnimationFrame(drawLoop);
    await playFinished;

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    // Draw final frame
    ctx.drawImage(video, 0, 0, width, height);

    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    const compressedBlob = await stoppedPromise;
    onProgress?.(100);

    // Only keep compressed output if it is valid and actually smaller than the original
    if (compressedBlob.size > 0 && compressedBlob.size < file.size) {
      return {
        blob: compressedBlob,
        mimeType: compressedBlob.type || "video/webm",
        sizeBytes: compressedBlob.size,
        durationSec: duration > 0 ? Math.round(duration) : meta.durationSec,
        width,
        height,
        posterDataUrl: meta.posterDataUrl,
        wasCompressed: true,
      };
    }

    return fallback();
  } catch {
    return fallback();
  } finally {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (combinedStream) {
      for (const track of combinedStream.getTracks()) {
        track.stop();
      }
    }
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
    URL.revokeObjectURL(objectUrl);
  }
}
