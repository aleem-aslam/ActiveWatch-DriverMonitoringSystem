import React, { useContext, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../../theme/ThemeContext";
import { AuthContext } from "../../context/AuthContext";
import { logoutUser } from "../../firebase/auth";
import { updateUserDocument } from "../../firebase/userService";
import Ionicons from "@react-native-vector-icons/ionicons";
import { type } from "../../theme/type";
import { Backdrop, Button, FadeIn, Instrument, primaryFill, Section } from "../../components/ui";
import { useTabBarSpace } from "../../navigation/GlassTabBar";

interface EditForm {
  fullName: string;
  phone: string;
  age: string;
  gender: string;
  experienceYears: string;
  licenseNumber: string;
  licenseExpiry: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: string;
  vehicleRegistration: string;
}

export default function ProfileScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();

  const { user, profile: userDoc, loading, guest, setGuest, refreshProfile } =
    useContext(AuthContext);

  const loggedIn = Boolean(user);
  const driverProfile = userDoc?.driverProfile;
  const vehicle = userDoc?.vehicle;

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EditForm>({
    fullName: "",
    phone: "",
    age: "",
    gender: "",
    experienceYears: "0",
    licenseNumber: "",
    licenseExpiry: "",
    vehicleBrand: "",
    vehicleModel: "",
    vehicleYear: "",
    vehicleRegistration: "",
  });

  if (loading) {
    return (
      <Backdrop style={styles.loadingContainer}>
        <ActivityIndicator color={colors.text2} />
      </Backdrop>
    );
  }

  const startEditing = () => {
    setForm({
      fullName: userDoc?.fullName || "",
      phone: userDoc?.phone || "",
      age: driverProfile?.age || "",
      gender: driverProfile?.gender || "",
      experienceYears: String(driverProfile?.experienceYears ?? 0),
      licenseNumber: driverProfile?.licenseNumber || "",
      licenseExpiry: driverProfile?.licenseExpiry || "",
      vehicleBrand: vehicle?.brand || "",
      vehicleModel: vehicle?.model || "",
      vehicleYear: vehicle?.year || "",
      vehicleRegistration: vehicle?.registrationNumber || "",
    });
    setIsEditing(true);
  };

  const cancelEditing = () => setIsEditing(false);

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    try {
      // Dot-notation keys so Firestore merges these leaf fields instead of
      // overwriting the whole driverProfile/vehicle maps.
      await updateUserDocument(user.uid, {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        "driverProfile.age": form.age.trim(),
        "driverProfile.gender": form.gender.trim(),
        "driverProfile.experienceYears": Number(form.experienceYears) || 0,
        "driverProfile.licenseNumber": form.licenseNumber.trim(),
        "driverProfile.licenseExpiry": form.licenseExpiry.trim(),
        "vehicle.brand": form.vehicleBrand.trim(),
        "vehicle.model": form.vehicleModel.trim(),
        "vehicle.year": form.vehicleYear.trim(),
        "vehicle.registrationNumber": form.vehicleRegistration.trim(),
      });
      await refreshProfile();
      setIsEditing(false);
    } catch (error) {
      // TODO: surface this to the user (toast/alert) instead of just logging
      console.warn("Failed to update profile:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch (error) {
      console.warn("Logout failed:", error);
    }
  };

  const inputStyle = [
    styles.input,
    { color: colors.text, borderColor: colors.border, backgroundColor: colors.raised },
  ];

  const renderField = (label: string, value: string, onChange: (v: string) => void, opts: { keyboardType?: any; autoCapitalize?: any } = {}) => (
    <>
      <Text style={[type.caption, styles.label, { color: colors.text2 }]}>{label}</Text>
      <TextInput
        style={inputStyle}
        value={value}
        onChangeText={onChange}
        placeholderTextColor={colors.muted}
        keyboardType={opts.keyboardType}
        autoCapitalize={opts.autoCapitalize}
      />
    </>
  );

  // One "label .... value" line; empty values read as a quiet dash.
  const item = (label: string, value?: string | number | null, mono = false) => (
    <View key={label} style={[styles.item, { borderTopColor: colors.hairline }]}>
      <Text style={[type.body, { color: colors.text2 }]}>{label}</Text>
      <Text style={[mono ? type.meta : type.body, { color: value ? colors.text : colors.muted, fontSize: 15, flexShrink: 1, textAlign: "right", marginLeft: 16 }]}>
        {value || "Not added"}
      </Text>
    </View>
  );

  const displayName = loggedIn ? userDoc?.fullName || user?.email || "" : "Guest";
  const initials = loggedIn
    ? displayName.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]!.toUpperCase()).join("")
    : "";

  return (
    <Backdrop>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: tabSpace }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[type.display, { color: colors.text }]}>Profile</Text>

        <FadeIn index={0}>
          <Instrument style={styles.identity}>
            <View style={[styles.avatar, primaryFill(colors)]}>
              {initials ? (
                <Text style={[type.title, { color: colors.onPrimary }]}>{initials}</Text>
              ) : (
                <Ionicons name="person-outline" size={30} color={colors.onPrimary} />
              )}
            </View>
            <Text style={[type.title, { color: colors.instrumentText, marginTop: 16, textAlign: "center" }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[type.caption, { color: colors.instrumentText2, marginTop: 4, textAlign: "center" }]} numberOfLines={1}>
              {loggedIn ? user?.email : "Using ActiveWatch without an account"}
            </Text>
          </Instrument>
        </FadeIn>

        {loggedIn ? (
          <>
            <FadeIn index={1}>
            <Section title="Account">
              {isEditing ? (
                <>
                  {renderField("Full name", form.fullName, (v) => setForm((f) => ({ ...f, fullName: v })))}
                  {renderField("Phone", form.phone, (v) => setForm((f) => ({ ...f, phone: v })), { keyboardType: "phone-pad" })}
                </>
              ) : (
                item("Phone", userDoc?.phone, true)
              )}
              {item("Sign-in method", userDoc?.provider || "password")}
            </Section>
            </FadeIn>

            <FadeIn index={2}>
            <Section title="Driver">
              {isEditing ? (
                <>
                  {renderField("Age", form.age, (v) => setForm((f) => ({ ...f, age: v })), { keyboardType: "numeric" })}
                  {renderField("Gender", form.gender, (v) => setForm((f) => ({ ...f, gender: v })))}
                  {renderField("Experience (years)", form.experienceYears, (v) => setForm((f) => ({ ...f, experienceYears: v.replace(/[^0-9]/g, "") })), { keyboardType: "numeric" })}
                  {renderField("License number", form.licenseNumber, (v) => setForm((f) => ({ ...f, licenseNumber: v })), { autoCapitalize: "characters" })}
                  {renderField("License expiry", form.licenseExpiry, (v) => setForm((f) => ({ ...f, licenseExpiry: v })))}
                </>
              ) : (
                <>
                  {item("Age", driverProfile?.age, true)}
                  {item("Gender", driverProfile?.gender)}
                  {item("Experience", `${driverProfile?.experienceYears || 0} years`, true)}
                  {item("License", driverProfile?.licenseNumber, true)}
                  {item("License expiry", driverProfile?.licenseExpiry, true)}
                </>
              )}
            </Section>
            </FadeIn>

            <FadeIn index={3}>
            <Section title="Vehicle">
              {isEditing ? (
                <>
                  {renderField("Brand", form.vehicleBrand, (v) => setForm((f) => ({ ...f, vehicleBrand: v })))}
                  {renderField("Model", form.vehicleModel, (v) => setForm((f) => ({ ...f, vehicleModel: v })))}
                  {renderField("Year", form.vehicleYear, (v) => setForm((f) => ({ ...f, vehicleYear: v })), { keyboardType: "numeric" })}
                  {renderField("Registration number", form.vehicleRegistration, (v) => setForm((f) => ({ ...f, vehicleRegistration: v })), { autoCapitalize: "characters" })}
                </>
              ) : (
                <>
                  {item("Car", `${vehicle?.brand || ""} ${vehicle?.model || ""}`.trim())}
                  {item("Year", vehicle?.year, true)}
                  {item("Registration", vehicle?.registrationNumber, true)}
                </>
              )}
            </Section>
            </FadeIn>

            {isEditing ? (
              <View style={styles.editActionsRow}>
                <Button title="Cancel" variant="secondary" onPress={cancelEditing} disabled={saving} style={{ flex: 1 }} />
                <Button title="Save changes" onPress={handleSaveProfile} loading={saving} style={{ flex: 1 }} />
              </View>
            ) : (
              <Button title="Edit profile" onPress={startEditing} style={{ marginTop: 32 }} />
            )}

            <Button title="Log out" variant="danger" onPress={handleLogout} style={{ marginTop: 12 }} />
          </>
        ) : (
          <>
            <FadeIn index={4}>
            <Section title="Guest mode">
              <Text style={[type.caption, { color: colors.text2 }]}>Sign in or create an account to keep:</Text>
              {[
                { icon: "time-outline", label: "Trip history" },
                { icon: "camera-outline", label: "Incident records and photos" },
                { icon: "options-outline", label: "Your settings" },
              ].map((r) => (
                <View key={r.label} style={styles.perk}>
                  <Ionicons name={r.icon as any} size={18} color={colors.text2} />
                  <Text style={[type.body, { color: colors.text, marginLeft: 12 }]}>{r.label}</Text>
                </View>
              ))}
            </Section>
            </FadeIn>

            <Button title="Sign in" onPress={() => setGuest(false)} style={{ marginTop: 32 }} />
            <Button title="Create account" variant="secondary" onPress={() => setGuest(false)} style={{ marginTop: 12 }} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  identity: { alignItems: "center", marginTop: 24, paddingVertical: 28, paddingHorizontal: 20 },
  avatar: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  item: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth },
  label: { marginTop: 12 },
  input: { marginTop: 4, height: 48, borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, fontSize: 15 },
  editActionsRow: { flexDirection: "row", gap: 12, marginTop: 32 },
  perk: { flexDirection: "row", alignItems: "center", height: 40, marginTop: 4 },
});
