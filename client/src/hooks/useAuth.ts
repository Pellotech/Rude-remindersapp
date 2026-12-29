import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { getFullApiUrl, getAuthToken, apiRequest, queryClient } from "@/lib/queryClient";
import { revenueCatService } from "@/services/revenueCatService";
import { previewAs } from "@/lib/previewMode";
import { isAdminEmail } from "@/lib/admin";

// Module-level guard so multiple components mounting useAuth don't all
// fire logIn + sync-subscription concurrently for the same user.
const syncedUserIds = new Set<string>();
const inFlightSync = new Map<string, Promise<void>>();

export function useAuth() {
  const { data: user, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: async () => {
      const token = getAuthToken();
      const headers: Record<string, string> = {};

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(getFullApiUrl("/api/auth/user"), {
        credentials: "include",
        headers,
      });

      if (res.status === 401) {
        return null;
      }

      if (!res.ok) {
        throw new Error("Failed to fetch user");
      }

      return await res.json();
    },
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    // The global default (queryClient.ts) sets staleTime: Infinity, which is
    // right for most queries but wrong for this one now that the cache is
    // persisted across app launches: with Infinity, a cold launch would show
    // last session's cached user forever and never quietly re-check with the
    // server. 5 minutes means a returning user still sees their cached data
    // instantly (isLoading is false as soon as cached data exists — see
    // App.tsx's PersistQueryClientProvider), while a background refetch
    // confirms/updates it whenever that cache is more than 5 minutes old.
    staleTime: 5 * 60 * 1000,
  });

  // Identify the user with RevenueCat on native so purchases are attributed
  // to the actual app user instead of the anonymous $RCAnonymousID.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const userId = (user as any)?.id;
    if (!userId) return;

    const subscriptionStatus = (user as any)?.subscriptionStatus;
    if (subscriptionStatus === 'active') return;
    if (syncedUserIds.has(userId)) return;
    if (inFlightSync.has(userId)) return;

    const run = (async () => {
      try {
        await revenueCatService.logIn(userId);
        // After identifying the user with RevenueCat, check for an active
        // entitlement and tell the server to flip the DB to premium. This
        // covers users who purchased before this build (anonymous purchase
        // gets aliased on logIn) as well as fresh launches after upgrades.
        const customerInfo = await revenueCatService.getCustomerInfo();
        const hasActive =
          customerInfo &&
          customerInfo.entitlements &&
          customerInfo.entitlements.active &&
          Object.keys(customerInfo.entitlements.active).length > 0;
        if (hasActive) {
          try {
            await apiRequest('/api/sync-subscription', { method: 'POST' });
            syncedUserIds.add(userId);
            await queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
            await queryClient.invalidateQueries({ queryKey: ['/api/user/premium-status'] });
          } catch (e) {
            console.error('sync-subscription after logIn failed:', e);
          }
        }
      } catch (e) {
        console.error('RevenueCat identify failed:', e);
      } finally {
        inFlightSync.delete(userId);
      }
    })();
    inFlightSync.set(userId, run);
  }, [(user as any)?.id, (user as any)?.subscriptionStatus]);

  // Console device preview: an admin can view the app as Free / Premium / Logged out (display only)
  const pv = previewAs();
  const shown = useMemo(() => {
    if (!pv || !user || !isAdminEmail((user as any)?.email)) return user;
    if (pv === "loggedOut") return null;
    const premium = pv === "premium";
    return { ...(user as any), subscriptionPlan: premium ? "premium" : "free", subscriptionStatus: premium ? "active" : "free" };
  }, [pv, user]);

  return {
    user: shown,
    isLoading,
    isError,
    error,
    isAuthenticated: !!shown,
    refetch,
  };
}
