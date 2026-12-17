import { Pressable } from "../../components/NativePressable";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { PulseChips, pulseStyles } from "../../components/PulseReference";
import { pulseAccents } from "../../theme/referenceTokens";
import { relativeTime } from "../../data/referenceMetrics";
import { DataState } from "../../components/DataState";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { InteractionDialog } from "../../components/InteractionDialog";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import { getApiErrorMessage } from "../../../../services/api/client";
import type { AppNotification } from "../../../../types/saas";
import type * as React from "react";
import type { useNotificationsScreenPresentation } from "../../../../screens/saas/NotificationsScreen";

function category(notification: AppNotification) {
  const title = `${notification.category || ""} ${notification.title || ""}`.toLowerCase();
  if (/payment|invoice|receipt/.test(title)) {
    return {
      icon: "wallet-outline" as const,
      color: pulseAccents.green,
      bg: "rgba(52, 199, 89, 0.14)",
      border: "rgba(52, 199, 89, 0.28)",
    };
  }
  if (/expir|renew/.test(title)) {
    return {
      icon: "calendar-outline" as const,
      color: "#FF3B30",
      bg: "rgba(255, 59, 48, 0.14)",
      border: "rgba(255, 59, 48, 0.28)",
    };
  }
  if (/workout|diet|meal|nutrition/.test(title)) {
    return {
      icon: "barbell-outline" as const,
      color: pulseAccents.pink,
      bg: "rgba(233, 30, 99, 0.14)",
      border: "rgba(233, 30, 99, 0.28)",
    };
  }
  if (/announcement|class|schedule/.test(title)) {
    return {
      icon: "megaphone-outline" as const,
      color: pulseAccents.pink,
      bg: "rgba(233, 30, 99, 0.14)",
      border: "rgba(233, 30, 99, 0.28)",
    };
  }
  return {
    icon: "notifications-outline" as const,
    color: pulseAccents.blue,
    bg: "rgba(0, 122, 255, 0.14)",
    border: "rgba(0, 122, 255, 0.28)",
  };
}

export function NotificationsScreenView({
  model,
}: {
  model: ReturnType<typeof useNotificationsScreenPresentation>;
}): React.ReactNode {
  const [filter, setFilter] = useState<"All" | "Unread" | "Important">("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSelectedId(null);
  }, [model?.props?.query?.isFetching, model?.props?.query?.error, model?.props?.userRole]);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  const {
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
  const s = pulseStyles(colors);
  const visibleData =
    query.error || (userRole === "trainer" && query.isFetching) ? [] : query.data ?? [];
  const selected = visibleData.find((notification) => notification.id === selectedId) ?? null;
  const notifications = visibleData.filter(
    (notification) =>
      filter === "All" ||
      (filter === "Important" ? notification.important : notification.status === "unread"),
  );
  const visibleIds = notifications.map((n) => n.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const unreadCount = notifications.filter((n) => n.status === "unread").length;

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
    <Screen
      reference
      scroll
      contentContainerStyle={[s.screen, { paddingBottom: 110, gap: 12 }]}
      refreshControl={
        <RefreshControl
          refreshing={query.isFetching}
          onRefresh={() => {
            void query.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ScreenHeader title="Notifications" />

      {/* Clean Filter & Compact Action Pills */}
      <View style={{ gap: 10 }}>
        <PulseChips options={["All", "Unread", "Important"]} value={filter} onChange={setFilter} />
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={selectionMode ? "Cancel selection" : "Select notifications"}
            disabled={!notifications.length}
            onPress={() => {
              setSelectionMode((prev) => {
                if (prev) setSelectedIds(new Set());
                return !prev;
              });
            }}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: selectionMode ? "rgba(0, 122, 255, 0.14)" : colors.surface,
                borderWidth: 1,
                borderColor: selectionMode ? "#007AFF" : colors.border,
                borderRadius: 999,
                paddingHorizontal: 13,
                paddingVertical: 7,
                opacity: !notifications.length ? 0.4 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons
              name={selectionMode ? "close-outline" : "checkbox-outline"}
              size={14}
              color={selectionMode ? "#007AFF" : colors.ink}
            />
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: selectionMode ? "#007AFF" : colors.ink }}>
              {selectionMode ? "Cancel" : "Select"}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mark all as read"
            disabled={markAllRead.isPending || unreadCount === 0}
            onPress={() => markAllRead.mutate()}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 999,
                paddingHorizontal: 13,
                paddingVertical: 7,
                opacity: markAllRead.isPending || unreadCount === 0 ? 0.4 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="checkmark-done-outline" size={14} color="#34C759" />
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#34C759" }}>
              Mark all read
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all"
            disabled={clearAll.isPending || !notifications.length}
            onPress={() => {
              setSelectionMode(false);
              setSelectedIds(new Set());
              clearAll.mutate();
            }}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 999,
                paddingHorizontal: 13,
                paddingVertical: 7,
                opacity: clearAll.isPending || !notifications.length ? 0.4 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="trash-outline" size={14} color="#FF3B30" />
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FF3B30" }}>
              Clear all
            </Text>
          </Pressable>
        </View>
      </View>

      {selectionMode ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 16,
            borderWidth: 1.5,
            borderColor: "#007AFF",
            backgroundColor: colors.surface,
            gap: 8,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={allSelected ? "Deselect all" : "Select all"}
            onPress={toggleSelectAll}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <Ionicons
              name={allSelected ? "checkbox" : "square-outline"}
              size={18}
              color="#007AFF"
            />
            <Text style={{ color: "#007AFF", fontWeight: "700", fontSize: 13 }}>
              {`${allSelected ? "Deselect all" : "Select all"} (${selectedIds.size})`}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete (${selectedIds.size})`}
            disabled={selectedIds.size === 0 || deleteSelected?.isPending}
            onPress={handleDeleteSelected}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: "#FF3B30",
                borderRadius: 999,
                paddingHorizontal: 14,
                paddingVertical: 7,
                opacity: selectedIds.size === 0 || deleteSelected?.isPending ? 0.4 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
            <Text style={{ fontSize: 12.5, fontWeight: "800", color: "#FFFFFF" }}>
              {`Delete (${selectedIds.size})`}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <PrimaryButton
        title="Enable system notifications"
        icon="notifications-outline"
        variant="secondary"
        loading={enableDelivery.isPending}
        onPress={() => enableDelivery.mutate()}
      />
      <NoticeBanner
        message={
          enableDelivery.error ? (enableDelivery.error as Error).message : enableDelivery.data ?? null
        }
        tone={enableDelivery.error ? "error" : "info"}
      />
      <DataState
        loading={query.isLoading || (userRole === "trainer" && query.isFetching)}
        error={query.error ? getApiErrorMessage(query.error) : null}
        empty={!query.isFetching && !query.error && !notifications.length}
        emptyTitle="All caught up"
        emptyMessage={
          filter === "Unread" ? "No unread notifications." : "Your updates will appear here."
        }
      />
      <NoticeBanner
        tone="error"
        message={markRead.error ? getApiErrorMessage(markRead.error) : null}
      />

      {/* Clean Card List */}
      <View style={{ gap: 10 }}>
        {notifications.map((notification) => {
          const item = category(notification);
          const isUnread = notification.status === "unread";
          const isSelected = selectedIds.has(notification.id);
          const target = resolveTarget ? resolveTarget(notification) : null;
          return (
            <View
              key={notification.id}
              style={{
                backgroundColor: colors.surface,
                borderRadius: 18,
                borderWidth: isSelected ? 1.5 : 1,
                borderColor: isSelected
                  ? "#007AFF"
                  : isUnread
                    ? "rgba(233, 30, 99, 0.35)"
                    : colors.border,
                padding: 14,
                gap: 10,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  selectionMode
                    ? `${isSelected ? "Deselect" : "Select"} ${notification.title}`
                    : `${notification.title}, ${notification.status}. Open notification`
                }
                onPress={() => {
                  if (selectionMode) {
                    toggleSelect(notification.id);
                    return;
                  }
                  if (isUnread && !markRead.isPending) {
                    markRead.mutate(notification.id);
                  }
                  const navigated = openRelated(notification);
                  if (!navigated) {
                    setSelectedId(notification.id);
                  }
                }}
                style={({ pressed }) => [
                  { flexDirection: "row", alignItems: "flex-start", gap: 12 },
                  pressed && { opacity: 0.78 },
                ]}
              >
                {selectionMode ? (
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: isSelected ? "#007AFF" : colors.border,
                      backgroundColor: isSelected ? "#007AFF" : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                      marginTop: 8,
                    }}
                  >
                    {isSelected ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                  </View>
                ) : null}
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    backgroundColor: item.bg,
                    borderWidth: 1,
                    borderColor: item.border,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Ionicons name={item.icon} size={19} color={item.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {isUnread ? (
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: "#E91E63",
                            flexShrink: 0,
                          }}
                        />
                      ) : null}
                      <Text style={[s.name, { flex: 1 }]} numberOfLines={2}>
                        {notification.title}
                      </Text>
                    </View>
                    <Text style={[s.meta, { fontSize: 11.5, flexShrink: 0 }]}>
                      {relativeTime(notification.created_at)}
                    </Text>
                  </View>
                  <Text style={s.meta} numberOfLines={3}>
                    {notification.body}
                  </Text>
                  {notification.gym_name ? (
                    <Text style={{ fontSize: 11.5, fontWeight: "600", color: colors.primary }}>
                      {notification.gym_name}
                    </Text>
                  ) : null}
                </View>
              </Pressable>

              {!selectionMode ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 10,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.borderMuted,
                    gap: 8,
                  }}
                >
                  {target ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${target.label}`}
                      onPress={() => {
                        if (isUnread && !markRead.isPending) markRead.mutate(notification.id);
                        openRelated(notification);
                      }}
                      style={({ pressed }) => [
                        {
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          backgroundColor: "rgba(0, 122, 255, 0.12)",
                          borderRadius: 999,
                          paddingHorizontal: 11,
                          paddingVertical: 6,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#007AFF" }}>
                        {`Open ${target.label}`}
                      </Text>
                      <Ionicons name="chevron-forward" size={13} color="#007AFF" />
                    </Pressable>
                  ) : (
                    <View />
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${notification.title}`}
                    disabled={dismissNotification.isPending}
                    onPress={() => dismissNotification.mutate(notification.id)}
                    style={({ pressed }) => [
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        backgroundColor: "rgba(255, 59, 48, 0.1)",
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        opacity: dismissNotification.isPending ? 0.45 : pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="trash-outline" size={13} color="#FF3B30" />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FF3B30" }}>
                      Delete
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <InteractionDialog
        visible={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        accessibilityLabel="Notification details"
      >
        <Text accessibilityRole="header" style={[s.name, { fontSize: 20 }]}>
          {selected?.title}
        </Text>
        <Text style={[s.meta, { fontSize: 16, lineHeight: 24 }]}>{selected?.body}</Text>
        <Text style={s.meta}>{selected ? relativeTime(selected.created_at) : ""}</Text>
        {selected && resolveTarget?.(selected) ? (
          <PrimaryButton
            title={`Open ${resolveTarget(selected)?.label}`}
            onPress={() => {
              if (selected) openRelated(selected);
              setSelectedId(null);
            }}
          />
        ) : null}
        {selected ? (
          <PrimaryButton
            title="Delete"
            variant="danger"
            onPress={() => {
              dismissNotification.mutate(selected.id);
              setSelectedId(null);
            }}
          />
        ) : null}
        <PrimaryButton title="Done" onPress={() => setSelectedId(null)} />
      </InteractionDialog>
    </Screen>
  );
}
