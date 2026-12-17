import type * as React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Controller } from "react-hook-form";
import { Text, View } from "react-native";

import { FormTextField } from "../../../../components/FormTextField";
import { PrimaryButton } from "../../../../components/PrimaryButton";
import { StatusBadge } from "../../../../components/StatusBadge";
import { SurfacePanel } from "../../../../components/SurfacePanel";
import { getApiErrorMessage } from "../../../../services/api/client";
import { showAlert } from "../../../../utils/appAlert";
import type {
  GymUpdateFormValues,
  useGymFieldPresentation,
  useMyGymPanelPresentation,
} from "../../../../features/operations/GymPanels";

export function MyGymPanelView({ model }: { model: ReturnType<typeof useMyGymPanelPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { myGymQuery, styles, GymField, control, errors, colors, setValue, setNotice, updateMyGymMutation, notice, submit } = model.props;
      return (
        <SurfacePanel kicker="Gym Owner" title="My Gym" icon="settings-outline">
          {myGymQuery.data ? (
            <View style={styles.summaryRow}>
              <StatusBadge label={myGymQuery.data.code} tone="info" />
              <StatusBadge
                label={myGymQuery.data.status}
                tone={myGymQuery.data.status === "active" ? "success" : "warning"}
              />
            </View>
          ) : null}
          {myGymQuery.isLoading ? <Text style={styles.empty}>Loading gym...</Text> : null}
          {myGymQuery.error ? <Text style={styles.error}>{getApiErrorMessage(myGymQuery.error)}</Text> : null}
          <View style={styles.formBlock}>
            <GymField control={control} error={errors.name?.message} label="Name" leftIcon="business-outline" name="name" />
            <GymField autoCapitalize="none" control={control} error={errors.email?.message} keyboardType="email-address" label="Email" leftIcon="mail-outline" name="email" />
            <GymField control={control} error={errors.phone?.message} keyboardType="phone-pad" label="Phone" leftIcon="call-outline" name="phone" />
            <GymField control={control} error={errors.address?.message} label="Address" leftIcon="location-outline" name="address" />
            <GymField control={control} error={errors.timezone?.message} label="Timezone" leftIcon="time-outline" name="timezone" />
            <View style={styles.discoveryHeading}>
              <View style={styles.discoveryIcon}><Ionicons name="navigate-outline" size={22} color={colors.primary} /></View>
              <View style={styles.discoveryCopy}>
                <Text style={styles.discoveryTitle}>Gym discovery profile</Text>
                <Text style={styles.discoveryText}>This business information and location help nearby members find your gym. Your private owner details are not published.</Text>
              </View>
            </View>
            <View style={styles.fieldGrid}>
              <GymField autoCapitalize="none" control={control} error={errors.business_email?.message} keyboardType="email-address" label="Public business email" leftIcon="mail-outline" name="business_email" />
              <GymField control={control} error={errors.business_phone?.message} keyboardType="phone-pad" label="Public business phone" leftIcon="call-outline" name="business_phone" />
            </View>
            <View style={styles.fieldGrid}>
              <GymField control={control} error={errors.city?.message} label="City" leftIcon="business-outline" name="city" />
              <GymField control={control} error={errors.state?.message} label="State" leftIcon="map-outline" name="state" />
              <GymField control={control} error={errors.pincode?.message} keyboardType="phone-pad" label="Pincode" leftIcon="pin-outline" name="pincode" />
            </View>
            <View style={styles.fieldGrid}>
              <GymField autoCapitalize="none" control={control} error={errors.latitude?.message} label="Latitude" leftIcon="locate-outline" name="latitude" />
              <GymField autoCapitalize="none" control={control} error={errors.longitude?.message} label="Longitude" leftIcon="locate-outline" name="longitude" />
            </View>
            <PrimaryButton
              variant="secondary"
              icon="navigate-outline"
              title="Use current location"
              onPress={() => {
                const geolocation = globalThis.navigator?.geolocation;
                if (!geolocation) {
                  showAlert("Location unavailable", "Location access is not supported on this device.");
                  return;
                }
                geolocation.getCurrentPosition(
                  ({ coords }) => {
                    setValue("latitude", coords.latitude.toFixed(6), { shouldDirty: true });
                    setValue("longitude", coords.longitude.toFixed(6), { shouldDirty: true });
                    setNotice("Current coordinates added. Review the address, then save your gym.");
                  },
                  () => showAlert("Location not available", "Allow location access and try again."),
                  { enableHighAccuracy: true, timeout: 10000 },
                );
              }}
            />
            <GymField control={control} error={errors.description?.message} label="Public gym description" leftIcon="document-text-outline" multiline name="description" />
            <GymField control={control} error={errors.facilities?.message} label="Facilities (comma separated)" leftIcon="barbell-outline" name="facilities" />
            {updateMyGymMutation.error ? <Text style={styles.error}>{getApiErrorMessage(updateMyGymMutation.error)}</Text> : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <PrimaryButton loading={updateMyGymMutation.isPending} onPress={submit} title="Save Gym" />
          </View>
        </SurfacePanel>
      );
    }
  }
}

export function GymFieldView<T extends GymUpdateFormValues>({ model }: { model: ReturnType<typeof useGymFieldPresentation<T>> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { control, name, autoCapitalize, error, keyboardType, label, leftIcon, multiline, required } = model.props;
      return (
        <Controller
          control={control}
          name={name}
          render={({ field: { onBlur, onChange, value } }) => (
            <FormTextField
              autoCapitalize={autoCapitalize}
              error={error}
              keyboardType={keyboardType}
              label={label}
              leftIcon={leftIcon}
              multiline={multiline}
              onBlur={onBlur}
              onChangeText={onChange}
              placeholder={label}
              required={required}
              value={String(value ?? "")}
            />
          )}
        />
      );
    }
  }
}
