import { useCallback, useEffect, useRef, useState } from "react";
import { captureLiveFrames } from "../../lib/camera";
import Button from "../ui/Button";
import Alert from "../ui/Alert";

export interface LiveCaptureResult {
  /** Primary frame sent as image_data */
  imageData: string;
  /** All frames for multi-frame liveness on the server */
  frames: string[];
}

interface LiveCameraCaptureProps {
  onCapture: (result: LiveCaptureResult) => void;
  disabled?: boolean;
  frameCount?: number;
}

type CameraStatus = "idle" | "starting" | "live" | "error";

export default function LiveCameraCapture({
  onCapture,
  disabled = false,
  frameCount = 3,
}: LiveCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [lastPreview, setLastPreview] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function startCamera() {
    setError(null);
    setStatus("starting");
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Video element unavailable.");
      video.srcObject = stream;
      await video.play();
      setStatus("live");
    } catch (err) {
      stopCamera();
      setStatus("error");
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access for live biometric verification."
          : err instanceof Error
            ? err.message
            : "Could not access camera.";
      setError(msg);
    }
  }

  async function handleCapture() {
    const video = videoRef.current;
    if (!video || status !== "live") return;
    setCapturing(true);
    setError(null);
    try {
      const frames = await captureLiveFrames(video, frameCount);
      const imageData = frames[frames.length - 1]!;
      setLastPreview(imageData);
      onCapture({ imageData, frames });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Capture failed.");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="camera-capture">
      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <div className={`camera-capture__viewport ${status === "live" ? "camera-capture__viewport--live" : ""}`}>
        {lastPreview && status !== "live" ? (
          <img src={lastPreview} alt="Last captured frame" className="camera-capture__preview-img" />
        ) : (
          <video
            ref={videoRef}
            className="camera-capture__video"
            playsInline
            muted
            autoPlay
            aria-label="Live camera preview for face verification"
          />
        )}
        {status === "idle" && !lastPreview && (
          <div className="camera-capture__placeholder">
            <span className="camera-capture__placeholder-icon" aria-hidden>
              ◉
            </span>
            <p>Live camera required</p>
            <p className="camera-capture__hint">Multi-frame liveness — no file uploads</p>
          </div>
        )}
        {status === "starting" && (
          <div className="camera-capture__overlay">Starting camera…</div>
        )}
        {status === "live" && (
          <div className="camera-capture__live-badge">LIVE</div>
        )}
      </div>

      <div className="camera-capture__actions">
        {status !== "live" ? (
          <Button
            type="button"
            onClick={startCamera}
            disabled={disabled || status === "starting"}
            loading={status === "starting"}
          >
            {lastPreview ? "Restart camera" : "Start live camera"}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                stopCamera();
                setStatus("idle");
              }}
              disabled={disabled || capturing}
            >
              Stop camera
            </Button>
            <Button
              type="button"
              onClick={handleCapture}
              loading={capturing}
              disabled={disabled}
            >
              Capture {frameCount} frames & verify
            </Button>
          </>
        )}
      </div>

      <p className="camera-capture__footnote">
        Position your face in frame. The system captures {frameCount} sequential frames to
        detect liveness (static photos and file uploads are rejected).
      </p>
    </div>
  );
}
