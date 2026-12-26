// Turns the user-facing settings into the numbers the state machine uses.

export type DetectionConfig = {
  closeThreshold: number; //earbelow closed
  openThreshold: number; // ear above open
  drowsyMs: number; // 
  warningMs: number; //
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Sensitivity 0..100 maps to the "closed" EAR threshold 0.12..0.22. default 80 valuse .20 */
export function configFromSettings(s: {
  drowsinessSensitivity: number;
  drowsinessTimeSeconds: number;
}): DetectionConfig {
  const sensitivity = clamp(s.drowsinessSensitivity, 0, 100);
  const closeThreshold = 0.12 + (sensitivity / 100) * 0.1;
  const openThreshold = closeThreshold + 0.03;
  const drowsyMs = Math.round(clamp(s.drowsinessTimeSeconds, 0.3, 10) * 1000);
  const warningMs = Math.round(drowsyMs * 0.53); // 1500 ms -> ~800 ms, as before
  return { closeThreshold, openThreshold, drowsyMs, warningMs };
}