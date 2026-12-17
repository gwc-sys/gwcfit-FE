import type * as React from "react";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { useForm, type Path, type UseFormSetError } from "react-hook-form";
import { useWindowDimensions } from "react-native";

import { useMyGym, useUpdateMyGym } from "../../hooks/useOperations";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import type { GymUpdatePayload } from "../../types/saas";
import { gymUpdateSchema } from "../../validation/operations";
import { MyGymPanelView, GymFieldView } from "./GymPanels.presentation";
import { createStyles } from "./GymPanels.styles";

export type GymUpdateFormValues = {
  name: string;
  email: string;
  phone: string;
  address: string;
  timezone: string;
  settings: string;
  business_email: string;
  business_phone: string;
  city: string;
  state: string;
  pincode: string;
  latitude: string;
  longitude: string;
  description: string;
  facilities: string;
};

export function useMyGymPanelPresentation() {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors, width), [colors, width]);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canConfigureGym = hasPermission("configure_gym");
  const myGymQuery = useMyGym(canConfigureGym);
  const updateMyGymMutation = useUpdateMyGym();
  const [notice, setNotice] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<GymUpdateFormValues>({
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      address: "",
      timezone: "",
      settings: "{}",
      business_email: "",
      business_phone: "",
      city: "",
      state: "",
      pincode: "",
      latitude: "",
      longitude: "",
      description: "",
      facilities: "",
    },
    values: myGymQuery.data
      ? {
          name: myGymQuery.data.name,
          email: myGymQuery.data.email ?? "",
          phone: myGymQuery.data.phone ?? "",
          address: myGymQuery.data.address ?? "",
          timezone: myGymQuery.data.timezone,
          settings: JSON.stringify(myGymQuery.data.settings ?? {}, null, 2),
          business_email: String(myGymQuery.data.settings?.business_email ?? myGymQuery.data.email ?? ""),
          business_phone: String(myGymQuery.data.settings?.business_phone ?? myGymQuery.data.phone ?? ""),
          city: String(myGymQuery.data.settings?.city ?? ""),
          state: String(myGymQuery.data.settings?.state ?? ""),
          pincode: String(myGymQuery.data.settings?.pincode ?? ""),
          latitude: myGymQuery.data.settings?.latitude == null ? "" : String(myGymQuery.data.settings.latitude),
          longitude: myGymQuery.data.settings?.longitude == null ? "" : String(myGymQuery.data.settings.longitude),
          description: String(myGymQuery.data.settings?.description ?? ""),
          facilities: Array.isArray(myGymQuery.data.settings?.facilities) ? myGymQuery.data.settings.facilities.join(", ") : "",
        }
      : undefined,
  });

  if (!canConfigureGym) {
    return null;
  }

  const submit = handleSubmit((values) => {
    setNotice(null);
    const latitude = values.latitude.trim() ? Number(values.latitude) : null;
    const longitude = values.longitude.trim() ? Number(values.longitude) : null;
    if (latitude != null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      setError("latitude", { message: "Latitude must be between -90 and 90" });
      return;
    }
    if (longitude != null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      setError("longitude", { message: "Longitude must be between -180 and 180" });
      return;
    }
    const existingSettings = myGymQuery.data?.settings ?? {};
    const parsed = gymUpdateSchema.safeParse({
      name: values.name,
      email: values.email || null,
      phone: values.phone || null,
      address: values.address || null,
      timezone: values.timezone || null,
      settings: JSON.stringify({
        ...existingSettings,
        business_email: values.business_email.trim() || null,
        business_phone: values.business_phone.trim() || null,
        city: values.city.trim() || null,
        state: values.state.trim() || null,
        pincode: values.pincode.trim() || null,
        latitude,
        longitude,
        description: values.description.trim() || null,
        facilities: values.facilities.split(",").map((item) => item.trim()).filter(Boolean),
      }),
    });

    if (!parsed.success) {
      applyErrors(parsed.error.issues, setError);
      return;
    }

    updateMyGymMutation.mutate(parsed.data as GymUpdatePayload, {
      onSuccess: (gym) => {
        setNotice(`${gym.name} was updated.`);
        reset({
          name: gym.name,
          email: gym.email ?? "",
          phone: gym.phone ?? "",
          address: gym.address ?? "",
          timezone: gym.timezone,
          settings: JSON.stringify(gym.settings ?? {}, null, 2),
          business_email: String(gym.settings?.business_email ?? gym.email ?? ""),
          business_phone: String(gym.settings?.business_phone ?? gym.phone ?? ""),
          city: String(gym.settings?.city ?? ""),
          state: String(gym.settings?.state ?? ""),
          pincode: String(gym.settings?.pincode ?? ""),
          latitude: gym.settings?.latitude == null ? "" : String(gym.settings.latitude),
          longitude: gym.settings?.longitude == null ? "" : String(gym.settings.longitude),
          description: String(gym.settings?.description ?? ""),
          facilities: Array.isArray(gym.settings?.facilities) ? gym.settings.facilities.join(", ") : "",
        });
      },
    });
  });

  return { kind: "view1" as const, props: { myGymQuery, styles, GymField, control, errors, colors, setValue, setNotice, updateMyGymMutation, notice, submit } };
}

export function MyGymPanel(...args: Parameters<typeof useMyGymPanelPresentation>): React.JSX.Element {
  return <MyGymPanelView model={useMyGymPanelPresentation(...args)} />;
}

type GymFieldProps<T extends GymUpdateFormValues> = {
  control: ReturnType<typeof useForm<T>>["control"];
  name: Path<T>;
  label: string;
  error?: string;
  keyboardType?: "default" | "email-address" | "phone-pad";
  multiline?: boolean;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  required?: boolean;
};

export function useGymFieldPresentation<T extends GymUpdateFormValues>({
  control,
  name,
  label,
  error,
  keyboardType,
  multiline,
  leftIcon,
  autoCapitalize,
  required,
}: GymFieldProps<T>) {
  return { kind: "view1" as const, props: { control, name, autoCapitalize, error, keyboardType, label, leftIcon, multiline, required } };
}

function GymField<T extends GymUpdateFormValues>(...args: Parameters<typeof useGymFieldPresentation<T>>): React.JSX.Element {
  return <GymFieldView<T> model={useGymFieldPresentation<T>(...args)} />;
}

function applyErrors(
  issues: Array<{ path: PropertyKey[]; message: string }>,
  setError: UseFormSetError<GymUpdateFormValues>,
) {
  for (const issue of issues) {
    const name = String(issue.path[0] ?? "");
    if (name) {
      setError(name as Path<GymUpdateFormValues>, {
        message: issue.message,
      });
    }
  }
}
