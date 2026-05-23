/** Capture a JPEG data URL from a live video element. */
export function captureFrameFromVideo(
  video: HTMLVideoElement,
  quality = 0.92
): string {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) {
    throw new Error("Camera not ready — wait for the preview to load.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize capture canvas.");
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Capture multiple frames from a live stream for liveness evaluation. */
export async function captureLiveFrames(
  video: HTMLVideoElement,
  count = 3,
  intervalMs = 350
): Promise<string[]> {
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    frames.push(captureFrameFromVideo(video));
    if (i < count - 1) await delay(intervalMs);
  }
  return frames;
}
