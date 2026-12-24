import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';

interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  loading: boolean;
  error: string;
  notice: string;
}

export function LoginScreen({
  onSignIn,
  onResetPassword,
  loading,
  error,
  notice,
}: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBlock}>
          <Text style={styles.brand}>Kuvend</Text>
          <Text style={styles.subtitle}>
            Aplikacioni mobil për bizneset · Facebook, Instagram dhe WhatsApp në një vend
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Hyrje në llogarinë e biznesit</Text>
          <Text style={styles.helper}>
            Qasja është e mbyllur pa regjistrim publik. Përdorni email-in e autorizuar nga Super Admin.
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {notice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="pronari@biznesi.com"
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Fjalëkalimi</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={COLORS.placeholder}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                style={[styles.input, styles.passwordInput]}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                style={styles.eyeBtn}
                accessibilityLabel={showPassword ? 'Fshih fjalëkalimin' : 'Shfaq fjalëkalimin'}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={COLORS.textMuted}
                />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={() => void onSignIn(email.trim(), password)}
            disabled={loading || !email.trim() || !password}
            style={({ pressed }) => [
              styles.primaryBtn,
              (loading || !email.trim() || !password) && styles.disabledBtn,
              pressed && { backgroundColor: COLORS.accentDark },
            ]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>Hyr në Kuvend</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => void onResetPassword(email.trim())}
            disabled={loading || !email.trim()}
            style={styles.forgotBtn}
          >
            <Text style={styles.forgotText}>Keni harruar fjalëkalimin?</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  brandBlock: { marginBottom: 24 },
  brand: { fontSize: 32, fontWeight: '700', color: COLORS.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginTop: 6, lineHeight: 19 },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 20,
  },
  title: { fontSize: 18, fontWeight: '600', color: COLORS.text },
  helper: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 16, lineHeight: 18 },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '500', color: COLORS.textSecondary, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  passwordWrap: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 44 },
  eyeBtn: { position: 'absolute', right: 12, padding: 4 },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  disabledBtn: { opacity: 0.5 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  forgotBtn: { marginTop: 14, alignItems: 'center' },
  forgotText: { color: COLORS.accent, fontSize: 13, fontWeight: '500' },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 12, lineHeight: 17 },
  noticeBox: {
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  noticeText: { color: COLORS.accent, fontSize: 12, lineHeight: 17 },
});
