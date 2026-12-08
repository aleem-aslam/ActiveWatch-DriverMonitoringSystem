import React, { useContext, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { showAlert } from '../../components/alert/alertStore';
import { AuthContext } from '../../context/AuthContext';
import AuthLayout, { FeatureRow } from '../../components/auth/AuthLayout';
import AuthField from '../../components/auth/AuthField';
import PrimaryButton from '../../components/auth/PrimaryButton';
import { signInGoogle } from '../../firebase/google';
import { loginUser } from '../../firebase/auth';
import { useTheme } from '../../theme/ThemeContext';
import { getAuthErrorMessage } from '../../utils/firebaseErrors';

const GOOGLE_LOGO = require('../../assets/logos/google.png');

export default function LoginScreen({ navigation }: any) {
  const { setGuest } = useContext(AuthContext);
  const { colors } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const busy = loading || googleLoading;

  async function login() {
    if (!email.trim() || !password) {
      showAlert({ type: 'warning', title: 'Missing information', message: 'Please enter your email and password.' });
      return;
    }
    setLoading(true);
    try {
      await loginUser(email.trim(), password);
      // AuthContext's auth-state listener switches to the main app.
    } catch (error: any) {
      console.warn('[login] failed', error?.code, error?.message);
      showAlert({ type: 'error', title: 'Login failed', message: getAuthErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setGoogleLoading(true);
    try {
      const result = await signInGoogle();
      if (result === null) return; // cancelled
    } catch (error: any) {
      showAlert({
        type: 'error',
        title: 'Google sign-in failed',
        message: error?.message ? String(error.message) : 'Something went wrong. Please try again.',
      });
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <AuthLayout title="Sign in to ActiveWatch" subtitle="Keep your trips, incident photos and settings on your account">

      <AuthField icon="mail-outline" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" editable={!busy} returnKeyType="next" />
      <AuthField icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secure editable={!busy} returnKeyType="go" onSubmitEditing={login} />

      <TouchableOpacity style={styles.forgot} onPress={() => navigation.navigate('ForgotPassword')} disabled={busy}>
        <Text style={{ color: colors.text2, fontSize: 13, fontWeight: '500' }}>Forgot password?</Text>
      </TouchableOpacity>

      <PrimaryButton title="Sign in" onPress={login} loading={loading} disabled={busy} />

      <View style={styles.orRow}>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
        <Text style={{ color: colors.muted, marginHorizontal: 12, fontSize: 13 }}>or</Text>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
      </View>

      <PrimaryButton title="Continue with Google" image={GOOGLE_LOGO} outline onPress={handleGoogleSignIn} loading={googleLoading} disabled={busy} />

      <TouchableOpacity onPress={() => navigation.navigate('Register')} disabled={busy} style={{ marginTop: 24 }}>
        <Text style={[styles.center, { color: colors.muted }]}>
          No account yet? <Text style={{ color: colors.text, fontWeight: '500' }}>Create one</Text>
        </Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => setGuest(true)} disabled={busy} style={{ marginTop: 16 }}>
        <Text style={[styles.center, { color: colors.text, fontWeight: '500' }]}>Continue as guest</Text>
      </TouchableOpacity>

      <FeatureRow colors={colors} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end', marginBottom: 16, marginTop: 4 },
  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 16 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  center: { textAlign: 'center', fontSize: 14 },
});