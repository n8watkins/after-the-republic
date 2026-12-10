/**
 * Chromium flags for every automated browser here (e2e, demo recording, perf).
 * Muted, and on the software renderer (SwiftShader), as on CI: the same pixels
 * and timing on every machine. A machine's own GPU driver can add console
 * warnings of its own ("GPU stall due to ReadPixels" as soon as any WebGL
 * context exists), which the check for a quiet console would trip over.
 */
export const CHROMIUM_ARGS = ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
