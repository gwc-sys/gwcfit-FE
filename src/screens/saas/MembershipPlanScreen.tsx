import type * as React from "react";
import { MembershipPlanScreenView, PlanCardView, PlanActionModalView, PlanEditModalView } from "./MembershipPlanScreen.presentation";
import { createStyles } from "./MembershipPlanScreen.styles";
import { showAlert } from "../../utils/appAlert";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PulseDashboardLayout } from "../../components/dashboard/PulseDashboardLayout";
import { ResourceCrudPanel } from "../../features/operations/ResourceCrudPanel";
import { membershipPlanConfig } from "../../features/operations/resourceConfigs";
import { membershipPlansApi } from "../../services/api/operations";
import { getApiErrorMessage } from "../../services/api/client";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, spacing, typography } from "../../theme/theme";
import { formatCurrency } from "../../utils/formatters";
import { AccessDeniedScreen } from "./AccessDeniedScreen";

type DisplayPlan = {
  id: string;
  slug?: string;
  member_limit?: string;
  billing_period?: string | null;
  cta_label?: string;
  trial_days?: number;
  is_popular?: boolean;
  is_active?: boolean;
  gym_id?: string;
  gym_name?: string | null;
  name: string;
  description: string | null;
  daily_visit_limit?: number;
  duration_days: number;
  price_cents: number;
  currency: string;
  features: string[];
};
const starterPlans: DisplayPlan[] = [
  {
    id: "elite-template",
    name: "Elite Plan",
    description: "The ultimate fitness experience",
    duration_days: 365,
    price_cents: 1300000,
    currency: "INR",
    features: [
      "All Premium Equipment",
      "Unlimited Group Classes",
      "Diet Plan (Elite)",
      "4 Personal Training Sessions",
    ],
  },
  {
    id: "premium-template",
    name: "Premium Plan",
    description: "For serious fitness lovers",
    duration_days: 180,
    price_cents: 700000,
    currency: "INR",
    is_popular: true,
    features: [
      "Gym Access (24/7)",
      "Unlimited Group Classes",
      "Diet Plan (Premium)",
      "2 Personal Training Sessions",
    ],
  },
  {
    id: "standard-template",
    name: "Standard Plan",
    description: "Most popular choice",
    duration_days: 90,
    price_cents: 400000,
    currency: "INR",
    features: [
      "Gym Access",
      "All Gym Equipment",
      "3 Group Classes / Week",
      "Progress Tracking",
    ],
  },
  {
    id: "basic-template",
    name: "Basic Plan",
    description: "Perfect for getting started",
    duration_days: 30,
    price_cents: 99900,
    currency: "INR",
    features: [
      "Gym Access",
      "Gym Equipment",
      "Locker Room Access",
      "Diet Plan (Basic)",
    ],
  },
];

export function useMembershipPlanScreenPresentation() {
  const user = useAuthStore((state) => state.user);
  const isReceptionist = user?.role === "receptionist";
  const allowed = useAuthStore((state) =>
    state.hasPermission("manage_membership_plans"),
  );
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const [detailsPlan, setDetailsPlan] = useState<DisplayPlan | null>(null);
  const [editingPlan, setEditingPlan] = useState<DisplayPlan | null>(null);
  const styles = useMemo(() => createStyles(colors, width), [colors, width]);
  const query = useQuery({
    queryKey: ["operations", "membership-plans", "showcase", "gym"],
    queryFn: () => membershipPlansApi.list({ limit: 200 }),
    enabled: allowed,
    retry: false,
  });
  const installStarters = useMutation({
    mutationFn: async () => {
      const existingNames = new Set(
        (query.data ?? []).map((plan) => plan.name.trim().toLowerCase()),
      );
      const missing = starterPlans.filter(
        (plan) => !existingNames.has(plan.name.toLowerCase()),
      );
      await Promise.all(
        missing.map(({ id: _id, ...payload }) =>
          membershipPlansApi.create(payload),
        ),
      );
      return missing.length;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["operations", "membership-plans"],
      }),
  });
  if (!allowed) return { kind: "view1" as const, props: { isReceptionist } };
  const plans: DisplayPlan[] = [
    ...(query.data ?? []),
    ...starterPlans.filter(template => !(query.data ?? []).some(saved =>
      saved.name.trim().toLowerCase() === template.name.trim().toLowerCase()
    )),
  ];
  return { kind: "view2" as const, props: { isReceptionist, styles, query, installStarters, colors, plans, PlanCard, setEditingPlan, setDetailsPlan, PlanActionModal, detailsPlan, PlanEditModal, editingPlan, queryClient } };
}

export function MembershipPlanScreen(...args: Parameters<typeof useMembershipPlanScreenPresentation>): React.JSX.Element {
  return <MembershipPlanScreenView model={useMembershipPlanScreenPresentation(...args)} />;
}

export function usePlanCardPresentation({
  plan,
  index,
  styles,
  onEdit,
  onView,
}: {
  plan: DisplayPlan;
  index: number;
  styles: ReturnType<typeof createStyles>;
  onEdit?: (plan: DisplayPlan) => void;
  onView: (plan: DisplayPlan) => void;
}) {
  const { colors } = useAppTheme();
  const accent = [colors.primary, colors.link, colors.success, colors.primary][index % 4];
  const icon = (
    [
      "shapes-outline",
      "flash",
      "shield-outline",
      "rocket-outline",
    ] as const
  )[index % 4];
  return { kind: "view1" as const, props: { styles, index, accent, icon, plan, onEdit, onView } };
}

function PlanCard(...args: Parameters<typeof usePlanCardPresentation>): React.JSX.Element {
  return <PlanCardView model={usePlanCardPresentation(...args)} />;
}

export function usePlanActionModalPresentation({
  plan,
  onClose,
  styles,
}: {
  plan: DisplayPlan | null;
  onClose: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  if (!plan) return null;
  return { kind: "view1" as const, props: { onClose, styles, plan } };
}

function PlanActionModal(...args: Parameters<typeof usePlanActionModalPresentation>): React.JSX.Element {
  return <PlanActionModalView model={usePlanActionModalPresentation(...args)} />;
}

export function usePlanEditModalPresentation({
  plan,
  onClose,
  onSaved,
  styles,
}: {
  plan: DisplayPlan | null;
  onClose: () => void;
  onSaved: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("");
  const [visitLimit, setVisitLimit] = useState("4");
  const [price, setPrice] = useState("");
  const [features, setFeatures] = useState("");
  useEffect(() => {
    if (plan) {
      setName(plan.name);
      setDescription(plan.description ?? "");
      setDuration(String(plan.duration_days));
      setVisitLimit(String(plan.daily_visit_limit ?? 4));
      setPrice(String(plan.price_cents / 100));
      setFeatures(plan.features.join(", "));
    }
  }, [plan]);
  const mutation = useMutation({
    mutationFn: async () => {
      if (!plan) throw new Error("No plan selected.");
      const days = Number(duration);
      const amount = Number(price);
      if (!Number.isInteger(Number(visitLimit)) || Number(visitLimit) < 1 || Number(visitLimit) > 24) throw new Error("Daily visit limit must be between 1 and 24.");
      if (
        !name.trim() ||
        !Number.isFinite(days) ||
        days <= 0 ||
        !Number.isFinite(amount) ||
        amount <= 0
      )
        throw new Error("Enter a valid name, price, and duration.");
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        duration_days: Math.round(days),
        daily_visit_limit: Number(visitLimit),
        price_cents: Math.round(amount * 100),
        currency: plan.currency,
        features: features
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      };
      return plan.id.endsWith("-template")
        ? membershipPlansApi.create(payload)
        : membershipPlansApi.update(plan.id, payload);
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  if (!plan) return null;
  const fields: Array<[string, string, (value: string) => void]> = [
    ["Plan name", name, setName],
    ["Description", description, setDescription],
    ["Price", price, setPrice],
    ["Duration (days)", duration, setDuration],
    ["Daily visit limit (1 to 24)", visitLimit, setVisitLimit],
    ["Features (comma separated)", features, setFeatures],
  ];
  return { kind: "view1" as const, props: { onClose, styles, plan, fields, mutation } };
}

function PlanEditModal(...args: Parameters<typeof usePlanEditModalPresentation>): React.JSX.Element {
  return <PlanEditModalView model={usePlanEditModalPresentation(...args)} />;
}


