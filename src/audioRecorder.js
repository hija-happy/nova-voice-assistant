const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

/**
 * Return true when a Web Speech API error indicates the browser cannot reach
 * or use its built-in cloud speech service (e.g., Brave or blocked networks).
 */
export function shouldFallbackFromSpeechError(errorCode) {
  return errorCode === "network" || errorCode === "service-not-allowed";
}

/**
 * Pick the best supported MediaRecorder MIME type for the current browser.
 */
export function getSupportedAudioMimeType(mediaRecorderClass = globalThis.MediaRecorder) {
  if (!mediaRecorderClass || typeof mediaRecorderClass.isTypeSupported !== "function") {
    return "";
  }
  return (
    PREFERRED_MIME_TYPES.find((type) => mediaRecorderClass.isTypeSupported(type)) || ""
  );
}

/**
 * Map a getUserMedia / MediaRecorder error to a user-facing error message.
 */
export function getMicrophoneAccessErrorMessage(error, errorMessages) {
  const name = error?.name;
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return errorMessages.not_allowed;
  }
  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "NotReadableError"
  ) {
    return errorMessages.no_microphone;
  }
  return errorMessages.recording_failed;
}

/**
 * Convert an audio Blob to a base64 string without a data URL prefix.
 */
export async function blobToBase64(blob) {
  if (typeof blob?.arrayBuffer === "function") {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error("read_failed"));
    reader.readAsDataURL(blob);
  });
}
