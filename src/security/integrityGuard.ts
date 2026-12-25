/**
 * Device Integrity & Anti-Cheat Guard for SpyVoice.
 *
 * Provides clean production hook points for native Android integrity signals:
 * - Rooted device / Magisk / SU binary checks (e.g., jail-monkey / Play Integrity API)
 * - Android Developer Options / USB Debugging / ADB status
 * - Emulator detection (ro.kernel.qemu, goldfish/ranchu hardware)
 * - Memory hooking & tamper frameworks (Frida, Xposed/LSPosed, GameGuardian indicators)
 *
 * In Expo Go / local Jest / mock mode, safely returns a passing report with
 * `source: 'expo_mock_fallback'` so legitimate testing is never blocked.
 */

export type IntegrityThreatFlag =
  | 'ROOT_OR_MAGISK'
  | 'USB_DEBUGGING_OR_DEV_OPTIONS'
  | 'EMULATOR_DETECTED'
  | 'FRIDA_OR_XPOSED_HOOK'
  | 'MEMORY_TAMPER_TOOL';

export interface NativeIntegritySignals {
  isRootedOrMagisk?: boolean;
  isDeveloperOptionsOrAdbEnabled?: boolean;
  isEmulator?: boolean;
  hasFridaOrXposed?: boolean;
  hasMemoryTamperTool?: boolean;
}

export interface IntegrityCheckReport {
  allowed: boolean;
  flags: IntegrityThreatFlag[];
  source: 'native_hook' | 'expo_mock_fallback';
  checkedAt: number;
  message: string;
}

export type IntegrityProbe = () => Promise<NativeIntegritySignals>;

export const SUSPICIOUS_PROCESS_SIGNATURES = [
  'frida-server',
  'gum-js-loop',
  'magisk',
  'xposed',
  'lsposed',
  'gameguardian',
  'su',
] as const;

let registeredNativeProbe: IntegrityProbe | null = null;

/**
 * Register a native Android probe (e.g., Play Integrity + custom Kotlin NativeModule)
 * during production app bootstrap when running an EAS Development/Production build.
 */
export function registerNativeIntegrityProbe(probe: IntegrityProbe | null): void {
  registeredNativeProbe = probe;
}

export function evaluateIntegritySignals(
  signals: NativeIntegritySignals,
  source: IntegrityCheckReport['source'],
  enforceStrictInProduction = true,
): IntegrityCheckReport {
  const flags: IntegrityThreatFlag[] = [];
  if (signals.isRootedOrMagisk) flags.push('ROOT_OR_MAGISK');
  if (signals.isDeveloperOptionsOrAdbEnabled) flags.push('USB_DEBUGGING_OR_DEV_OPTIONS');
  if (signals.isEmulator) flags.push('EMULATOR_DETECTED');
  if (signals.hasFridaOrXposed) flags.push('FRIDA_OR_XPOSED_HOOK');
  if (signals.hasMemoryTamperTool) flags.push('MEMORY_TAMPER_TOOL');

  const highRisk =
    flags.includes('ROOT_OR_MAGISK') ||
    flags.includes('FRIDA_OR_XPOSED_HOOK') ||
    flags.includes('MEMORY_TAMPER_TOOL');

  const blocked = enforceStrictInProduction && highRisk;

  return {
    allowed: !blocked,
    flags,
    source,
    checkedAt: Date.now(),
    message: blocked
      ? 'Ranked play blocked: untrusted device environment detected.'
      : flags.length > 0
        ? `Integrity warnings detected: ${flags.join(', ')}`
        : 'Device integrity check passed.',
  };
}

export async function runDeviceIntegrityCheck(options?: {
  strict?: boolean;
}): Promise<IntegrityCheckReport> {
  if (!registeredNativeProbe) {
    return {
      allowed: true,
      flags: [],
      source: 'expo_mock_fallback',
      checkedAt: Date.now(),
      message: 'Expo Go / mock mode: native integrity checks ready for EAS build.',
    };
  }

  try {
    const signals = await registeredNativeProbe();
    return evaluateIntegritySignals(signals, 'native_hook', options?.strict ?? true);
  } catch {
    return {
      allowed: true,
      flags: [],
      source: 'expo_mock_fallback',
      checkedAt: Date.now(),
      message: 'Native integrity probe unavailable; falling back safely.',
    };
  }
}
