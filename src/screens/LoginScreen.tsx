import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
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

  const handlePhoneSubmit = () => {
    setLocalError(null);
    onClearError();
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
      colors={[Colors.roomGradientTop, Colors.roomGradientMid, Colors.roomGradientBottom]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradient}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Header */}
            <View style={styles.brand}>
              <View style={styles.logoBadge}>
                <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" />
              </View>
              <Text style={[Typography.heroTitle, styles.brandTitle]}>MastiRoom</Text>
              <Text style={[Typography.bodyBold, styles.brandSub]}>
                Dimag Lagao, Games Khelo!
              </Text>
            </View>

            {/* Auth Card */}
            <View style={[styles.card, Shadows.hero]}>
              <Text style={[Typography.screenTitle, styles.cardTitle]}>Sign in to Play</Text>
              <Text style={[Typography.caption, styles.cardDesc]}>
                {ENV_CONFIG.useMockServices
                  ? 'Offline demo mode is active so every option works locally.'
                  : 'Sign in with Guest or Google to join live voice rooms.'}
              </Text>

              {activeError ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color={Colors.dangerDark} />
                  <Text style={[Typography.caption, styles.errorText]}>{activeError}</Text>
                </View>
              ) : null}

              {/* Guest Quick Login */}
              <View style={styles.guestBlock}>
                <Text style={[Typography.micro, styles.label]}>QUICK GUEST NAME</Text>
                <TextInput
                  value={guestName}
                  onChangeText={(t) => {
                    setGuestName(t.slice(0, 16));
                    setLocalError(null);
                    onClearError();
                  }}
                  placeholder="Type your username here"
                  placeholderTextColor="#94A3B8"
                  style={styles.input}
                  maxLength={16}
                />
                <AppButton
                  label="Quick Play as Guest"
                  variant="gold"
                  fullWidth
                  loading={isLoading}
                  onPress={() => {
                    setLocalError(null);
                    onClearError();
                    const trimmed = guestName.trim();
                    onGuestLogin(trimmed || `Guest${Math.floor(100 + Math.random() * 900)}`);
                  }}
                  icon={<Ionicons name="flash" size={18} color="#3A2300" />}
                />
              </View>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={[Typography.micro, styles.dividerText]}>OR CONTINUE WITH</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* Google Sign-In */}
              <AppButton
                label={ENV_CONFIG.useMockServices ? 'Continue with Google (Demo)' : 'Continue with Google'}
                variant="secondary"
                fullWidth
                disabled={isLoading}
                onPress={() => {
                  setLocalError(null);
                  onClearError();
                  onGoogleLogin();
                }}
                icon={<Ionicons name="logo-google" size={17} color={Colors.primaryDark} />}
              />

              {/* Phone / OTP Toggle & Form (Demo/Mock mode only when enabled) */}
              {ENV_CONFIG.useMockServices ? (
                <Pressable
                  onPress={() => {
                    setShowPhoneForm((v) => !v);
                    setLocalError(null);
                    onClearError();
                  }}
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
                    placeholderTextColor={Colors.textMuted}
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
                    placeholderTextColor={Colors.textMuted}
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
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
    gap: Spacing.xl,
  },
  brand: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  logoBadge: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#C4B5FD',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
    ...Shadows.floating,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    color: Colors.textInverse,
    fontSize: 30,
    lineHeight: 36,
  },
  brandSub: {
    color: '#FEF08A',
    fontSize: 15,
    letterSpacing: 0.2,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  cardTitle: {
    color: Colors.textPrimary,
  },
  cardDesc: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  errorText: {
    flex: 1,
    color: Colors.dangerDark,
  },
  guestBlock: {
    gap: Spacing.sm,
  },
  label: {
    color: Colors.textMuted,
  },
  input: {
    minHeight: TouchTarget.control,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.borderSubtle,
  },
  dividerText: {
    color: Colors.textMuted,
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
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
});
