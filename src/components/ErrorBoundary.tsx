import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Radii, Spacing } from '@/theme';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level React ErrorBoundary preventing unhandled JS render exceptions
 * from crashing MastiRoom to a blank white screen.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: unknown): void {
    console.error('[MastiRoom] Uncaught render error:', error);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <LinearGradient colors={['#1E54BF', '#113A92', '#0B245E']} style={styles.root}>
        <View style={styles.card}>
          <Ionicons name="alert-circle" size={44} color="#FDE047" />
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.body} numberOfLines={4}>
            {this.state.message || 'MastiRoom ran into a temporary glitch.'}
          </Text>
          <Pressable
            onPress={this.handleReset}
            accessibilityRole="button"
            style={styles.btn}
          >
            <Text style={styles.btnText}>Reload Screen</Text>
          </Pressable>
        </View>
      </LinearGradient>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(253,224,71,0.45)',
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  body: { color: '#E0F2FE', fontSize: 13.5, fontWeight: '600', textAlign: 'center' },
  btn: {
    minHeight: 46,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.pill,
    backgroundColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#451A03', fontSize: 15, fontWeight: '900' },
});
