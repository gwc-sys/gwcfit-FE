import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { DataState } from "../../components/DataState";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SurfacePanel } from "../../components/SurfacePanel";
import { getApiErrorMessage } from "../../../../services/api/client";
import type * as React from "react";
import type { useNotificationsScreenPresentation } from "../../../../screens/saas/NotificationsScreen";

export function NotificationsScreenView({
  model,
}: {
  model: ReturnType<typeof useNotificationsScreenPresentation>;
}): React.ReactNode {
  const [filter, setFilter] = useState<"All" | "Unread" | "Important">("All");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        styles,
        query,
        colors,
        markRead,
        markAllRead,
        dismissNotification,
        deleteSelected,
        clearAll,
        enableDelivery,
        resolveTarget,
        openRelated,
        userRole,
      } = model.props;
      const notifications =
        query.error || (userRole === "trainer" && query.isFetching)
          ? []
          : query.data?.filter(
              (n) =>
                filter === "All" ||
                (filter === "Important" ? n.important : n.status === "unread"),
            ) ?? [];

      const visibleIds = notifications.map((n) => n.id);
      const allSelected =
        visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

      const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      };

      const toggleSelectAll = () => {
        if (allSelected) setSelectedIds(new Set());
        else setSelectedIds(new Set(visibleIds));
      };

      const handleDeleteSelected = () => {
        const ids = [...selectedIds];
        if (ids.length === 0) return;
        if (deleteSelected?.mutate) {
          deleteSelected.mutate(ids, {
            onSuccess: () => {
              setSelectedIds(new Set());
              setSelectionMode(false);
            },
          });
        } else {
          ids.forEach((id) => dismissNotification.mutate(id));
          setSelectedIds(new Set());
          setSelectionMode(false);
        }
      };

      return (
        <Screen scroll contentContainerStyle={styles.screen}>
          <ScreenHeader
            title="Notifications"
            subtitle="Platform activity, enquiries, subscriptions, and security"
            icon="notifications-outline"
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {(["All", "Unread", "Important"] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="tab"
                accessibilityState={{ selected: filter === option }}
                onPress={() => setFilter(option)}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 18,
                  justifyContent: "center",
                  borderRadius: 12,
                  backgroundColor: filter === option ? colors.primarySoft : colors.surface,
                }}
              >
                <Text style={{ color: filter === option ? colors.primary : colors.ink }}>
                  {option}
                </Text>
              </Pressable>
            ))}
            <PrimaryButton
              title={selectionMode ? "Cancel select" : "Select"}
              icon={selectionMode ? "close-outline" : "checkbox-outline"}
              variant="secondary"
              disabled={!notifications.length}
              onPress={() => {
                setSelectionMode((prev) => {
                  if (prev) setSelectedIds(new Set());
                  return !prev;
                });
              }}
            />
            <PrimaryButton
              title="Refresh"
              variant="secondary"
              loading={query.isFetching}
              onPress={() => void query.refetch()}
            />
            <PrimaryButton
              title="Mark all as read"
              icon="checkmark-done-outline"
              variant="secondary"
              loading={markAllRead.isPending}
              disabled={!notifications.some((n) => n.status === "unread")}
              onPress={() => markAllRead.mutate()}
            />
            <PrimaryButton
              title="Clear all"
              icon="trash-outline"
              variant="danger"
              loading={clearAll.isPending}
              disabled={!notifications.length}
              onPress={() => {
                setSelectionMode(false);
                setSelectedIds(new Set());
                clearAll.mutate();
              }}
            />
          </View>

          {selectionMode ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.link,
                backgroundColor: colors.surface,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={allSelected ? "Deselect all" : "Select all"}
                  onPress={toggleSelectAll}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Ionicons
                    name={allSelected ? "checkbox" : "square-outline"}
                    size={18}
                    color={colors.link}
                  />
                  <Text style={{ color: colors.link, fontWeight: "700", fontSize: 13 }}>
                    {allSelected ? "Deselect all" : "Select all"}
                  </Text>
                </Pressable>
                <Text style={{ color: colors.ink, fontWeight: "600", fontSize: 13 }}>
                  {`${selectedIds.size} selected`}
                </Text>
              </View>
              <PrimaryButton
                title={`Delete Selected (${selectedIds.size})`}
                icon="trash-outline"
                variant="danger"
                loading={deleteSelected?.isPending}
                disabled={selectedIds.size === 0}
                onPress={handleDeleteSelected}
              />
            </View>
          ) : null}

          <NoticeBanner
            tone="error"
            message={markRead.error ? getApiErrorMessage(markRead.error) : null}
          />
          <NoticeBanner
            tone={enableDelivery.error ? "error" : "success"}
            message={
              enableDelivery.error
                ? getApiErrorMessage(enableDelivery.error)
                : enableDelivery.data ?? null
            }
          />
          <DataState
            loading={query.isLoading || (userRole === "trainer" && query.isFetching)}
            error={query.error ? getApiErrorMessage(query.error) : null}
          />
          {query.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
          {!query.isFetching && !query.error && !notifications.length ? (
            <SurfacePanel
              title="All caught up"
              kicker="Notifications"
              icon="checkmark-circle-outline"
            >
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {filter === "Unread"
                  ? "No unread notifications."
                  : filter === "Important"
                    ? "No important notifications."
                    : "Your platform notifications will appear here."}
              </Text>
            </SurfacePanel>
          ) : null}

          {notifications.map((notification) => {
            const isSelected = selectedIds.has(notification.id);
            const target = resolveTarget ? resolveTarget(notification) : null;
            return (
              <View key={notification.id}>
                <SurfacePanel
                  title={notification.title}
                  kicker={notification.status === "unread" ? "Unread" : "Read"}
                  icon={
                    notification.status === "unread"
                      ? "notifications-outline"
                      : "checkmark-circle-outline"
                  }
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      selectionMode
                        ? `${isSelected ? "Deselect" : "Select"} ${notification.title}`
                        : `Open ${notification.title}`
                    }
                    onPress={() => {
                      if (selectionMode) {
                        toggleSelect(notification.id);
                        return;
                      }
                      if (notification.status === "unread") {
                        markRead.mutate(notification.id);
                      }
                      openRelated(notification);
                    }}
                    style={({ pressed }) => [
                      {
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: 10,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    {selectionMode ? (
                      <View
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          borderWidth: 1.8,
                          borderColor: isSelected ? colors.primary : colors.muted,
                          backgroundColor: isSelected ? colors.primary : "transparent",
                          alignItems: "center",
                          justifyContent: "center",
                          marginTop: 2,
                        }}
                      >
                        {isSelected ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                      </View>
                    ) : null}
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text style={[styles.body, { color: colors.textSecondary }]}>
                        {notification.body}
                      </Text>
                      <View style={styles.meta}>
                        <Text style={[styles.date, { color: colors.textMuted }]}>
                          {new Date(notification.created_at).toLocaleString("en-IN")}
                        </Text>
                        {notification.gym_name ? (
                          <Text style={[styles.gym, { color: colors.primary }]}>
                            {notification.gym_name}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                  {!selectionMode ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {notification.status === "unread" ? (
                        <PrimaryButton
                          title="Mark as read"
                          variant="secondary"
                          disabled={markRead.isPending}
                          onPress={() => markRead.mutate(notification.id)}
                        />
                      ) : null}
                      {target ? (
                        <PrimaryButton
                          title={`Open ${target.label}`}
                          icon="open-outline"
                          variant="secondary"
                          onPress={() => {
                            if (notification.status === "unread") markRead.mutate(notification.id);
                            openRelated(notification);
                          }}
                        />
                      ) : null}
                      <PrimaryButton
                        title="Delete"
                        icon="trash-outline"
                        variant="danger"
                        disabled={dismissNotification.isPending}
                        onPress={() => dismissNotification.mutate(notification.id)}
                      />
                    </View>
                  ) : null}
                </SurfacePanel>
              </View>
            );
          })}
        </Screen>
      );
    }
  }
}
