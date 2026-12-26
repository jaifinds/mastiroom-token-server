import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { ENV_CONFIG } from '@/config';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import APP_LOGO from '../../assets/images/app_logo.png';

interface LoginScreenProps {
  isLoading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onGuestLogin: (preferredName?: string) => void;
  onGoogleLogin: () => void;
  onPhoneOtpLogin: (phone: string, otp: string) => void;
}

/**
 * Polished MastiRoom Login Screen:
 * - Mascot logo + bold "MastiRoom" + golden tagline "Dimag Lagao, Games Khelo!"
 * - Primary elevated Google Sign-In CTA right at the top.
 * - Clean optional Guest Quick Play (empty input, grey "Type your username here" placeholder).
 * - Clear loading locks & dismissible inline error banner (no stacked welcome popups).
 */
export function LoginScreen({
  isLoading,
  errorMessage,
  onClearError,
  onGuestLogin,
  onGoogleLogin,
  onPhoneOtpLogin,
}: LoginScreenProps) {
  const [guestName, setGuestName] = useState('');
  const [showPhoneForm, setShowPhoneForm] = useState(false);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? errorMessage;

  const dismissError = () => {
    setLocalError(null);
    onClearError();
  };

  const handlePhoneSubmit = () => {
    dismissError();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setLocalError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setLocalError('Enter a 6-digit OTP (demo code: 123456).');
      return;
    }
    onPhoneOtpLogin(phone, otp);
  };

  return (
    <LinearGradient
      colors={['#2563EB', '#1844B0', '#0D276E']}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.gradient}
    >
      {/* Subtle decorative orbs */}
      <View style={styles.orbTop} pointerEvents="none" />
      <View style={styles.orbBottom} pointerEvents="none" />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Hero */}
            <View style={styles.brand}>
              <View style={styles.logoBadge}>
                <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" />
              </View>
              <Text style={styles.brandTitle}>MastiRoom</Text>
              <View style={styles.taglinePill}>
                <Text style={styles.taglineText}>Dimag Lagao, Games Khelo!</Text>
              </View>
            </View>

            {/* Sign-in Card */}
            <View style={[styles.card, Shadows.hero]}>
              <View style={styles.cardHeader}>
                <Text style={[Typography.screenTitle, styles.cardTitle]}>Welcome!</Text>
                <Text style={[Typography.caption, styles.cardDesc]}>
                  {ENV_CONFIG.useMockServices
                    ? 'Development demo mode active.'
                    : 'Sign in once — stay logged in on this device.'}
                </Text>
              </View>

              {activeError ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={18} color={Colors.dangerDark} />
                  <Text style={[Typography.caption, styles.errorText]}>{activeError}</Text>
                  <Pressable
                    onPress={dismissError}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss error"
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={18} color={Colors.dangerDark} />
                  </Pressable>
                </View>
              ) : null}

              {/* Primary CTA: Google Sign-In */}
              <Pressable
                onPress={() => {
                  dismissError();
                  onGoogleLogin();
                }}
                disabled={isLoading}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={({ pressed }) => [
                  styles.googleBtn,
                  Shadows.button,
                  { opacity: isLoading ? 0.65 : pressed ? 0.92 : 1 },
                ]}
              >
                <View style={styles.googleIconWrap}>
                  <Ionicons name="logo-google" size={19} color="#1D4ED8" />
                </View>
                <Text style={styles.googleBtnText}>
                  {isLoading
                    ? 'Signing in...'
                    : ENV_CONFIG.useMockServices
                      ? 'Continue with Google (Demo)'
                      : 'Continue with Google'}
                </Text>
              </Pressable>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={[Typography.micro, styles.dividerText]}>OR QUICK GUEST PLAY</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Guest Quick Play */}
              <View style={styles.guestBlock}>
                <TextInput
                  value={guestName}
                  onChangeText={(t) => {
                    setGuestName(t.slice(0, 16));
                    dismissError();
                  }}
                  placeholder="Type your username here"
                  placeholderTextColor="#94A3B8"
                  editable={!isLoading}
                  style={styles.input}
                  maxLength={16}
                  returnKeyType="go"
                  onSubmitEditing={() => {
                    if (isLoading) return;
                    dismissError();
                    const trimmed = guestName.trim();
                    onGuestLogin(trimmed || `Guest${Math.floor(100 + Math.random() * 900)}`);
                  }}
                />
                <AppButton
                  label={isLoading ? 'Please wait...' : 'Quick Play as Guest'}
                  variant="gold"
                  fullWidth
                  loading={isLoading}
                  disabled={isLoading}
                  onPress={() => {
                    dismissError();
                    const trimmed = guestName.trim();
                    onGuestLogin(trimmed || `Guest${Math.floor(100 + Math.random() * 900)}`);
                  }}
                  icon={<Ionicons name="flash" size={18} color="#3A2300" />}
                />
              </View>

              {/* Phone / OTP only when mock/dev mode is explicitly enabled */}
              {ENV_CONFIG.useMockServices ? (
                <Pressable
                  onPress={() => {
                    setShowPhoneForm((v) => !v);
                    dismissError();
                  }}
                  disabled={isLoading}
                  accessibilityRole="button"
                  style={styles.phoneToggle}
                >
                  <Ionicons name="call-outline" size={16} color={Colors.primaryDark} />
                  <Text style={[Typography.caption, styles.phoneToggleText]}>
                    {showPhoneForm ? 'Hide Phone / OTP Login' : 'Sign in with Phone / OTP (Demo)'}
                  </Text>
                </Pressable>
              ) : null}

              {ENV_CONFIG.useMockServices && showPhoneForm ? (
                <View style={styles.phoneBox}>
                  <TextInput
                    value={phone}
                    onChangeText={(t) => {
                      setPhone(t.replace(/[^\d+\s]/g, '').slice(0, 14));
                      setLocalError(null);
                    }}
                    placeholder="Mobile number (e.g. 9876543210)"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={otp}
                    onChangeText={(t) => {
                      setOtp(t.replace(/\D/g, '').slice(0, 6));
                      setLocalError(null);
                    }}
                    placeholder="6-digit OTP (demo: 123456)"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    maxLength={6}
                    style={styles.input}
                  />
                  <AppButton
                    label="Verify OTP & Enter"
                    variant="primary"
                    fullWidth
                    loading={isLoading}
                    onPress={handlePhoneSubmit}
                  />
                </View>
              ) : null}

              {/* Play Store Required Legal Links */}
              <Text style={[Typography.micro, styles.legalText]}>
                By continuing, you agree to MastiRoom&apos;s{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => {
                    void Linking.openURL('https://hackathon-2026-dec.web.app/terms.html').catch(
                      () => undefined,
                    );
                  }}
                >
                  Terms of Service
                </Text>{' '}
                &amp;{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => {
                    void Linking.openURL('https://hackathon-2026-dec.web.app/privacy.html').catch(
                      () => undefined,
                    );
                  }}
                >
                  Privacy Policy
                </Text>
                .
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  orbTop: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(196,181,253,0.18)',
  },
  orbBottom: {
    position: 'absolute',
    bottom: -70,
    left: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(56,189,248,0.14)',
  },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
    gap: Spacing.lg,
  },
  brand: {
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 108,
    height: 108,
    borderRadius: 32,
    backgroundColor: '#1141A5',
    borderWidth: 3.5,
    borderColor: 'rgba(255,255,255,0.95)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.floating,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(6,24,72,0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  taglinePill: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(254,240,138,0.5)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
  },
  taglineText: {
    color: '#FEF08A',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
    borderWidth: 1.5,
    borderColor: '#E0F2FE',
  },
  cardHeader: {
    gap: 2,
    alignItems: 'center',
  },
  cardTitle: {
    color: '#0F172A',
    fontSize: 22,
  },
  cardDesc: {
    color: '#64748B',
    fontWeight: '600',
    textAlign: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  errorText: {
    flex: 1,
    color: Colors.dangerDark,
    fontWeight: '700',
  },
  googleBtn: {
    minHeight: 54,
    borderRadius: Radii.pill,
    backgroundColor: '#1D4ED8',
    borderBottomWidth: 4,
    borderBottomColor: '#1E3A8A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: Spacing.md,
  },
  googleIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '900',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    color: '#94A3B8',
    fontWeight: '800',
  },
  guestBlock: {
    gap: Spacing.sm,
  },
  input: {
    minHeight: TouchTarget.control,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '600',
  },
  phoneToggle: {
    minHeight: TouchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  phoneToggleText: {
    color: Colors.primaryDark,
  },
  phoneBox: {
    gap: Spacing.sm,
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  legalText: {
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 2,
  },
  legalLink: {
    color: '#1D4ED8',
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
