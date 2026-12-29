import { Route, Switch, useLocation, Router as WouterRouter } from "wouter";
import { queryClient } from "./lib/queryClient";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { queryPersister, QUERY_CACHE_BUSTER } from "./lib/queryPersister";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { NotificationProvider } from "@/components/NotificationProvider";
import { lazy, Suspense } from "react";
import { previewAs } from "@/lib/previewMode";
const PreviewPopup = lazy(() => import("@/components/dev/PreviewPopup"));
import { useAuth } from "@/hooks/useAuth";
import Home from "@/pages/home";
import Settings from "@/pages/SettingsLanding";
import PersonalInfo from "@/pages/settings/PersonalInfo";
import SiriShortcuts from "@/pages/settings/SiriShortcuts";
import Notifications from "@/pages/settings/Notifications";
import Billing from "@/pages/settings/Billing";
import Display from "@/pages/settings/Display";
import LanguageSettings from "@/pages/settings/Language";
import { useLanguageSync } from "@/hooks/useLanguageSync";
import { useLanguageKey } from "@/i18n";
import HelpPage from "@/pages/settings/Help";
import ReminderHistory from "@/pages/settings/ReminderHistory";
import Subscribe from "@/pages/subscribe";
import LoginPage from "@/pages/login";
import NotFound from "@/pages/not-found";
import DeleteAccount from "@/pages/DeleteAccount";
import DeleteAccountComplete from "@/pages/DeleteAccountComplete";
import ForgotPassword from "@/pages/forgot-password";
import ResetPassword from "@/pages/reset-password";
import { useEffect, useMemo, useCallback, useSyncExternalStore } from "react";
import { revenueCatService } from "@/services/revenueCatService";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { initAuthToken } from "@/lib/queryClient";
import SplashScreen from "@/components/SplashScreen";
import OfflineScreen from "@/components/OfflineScreen";
import { useBackdropTheme } from "@/hooks/useBackdropTheme";

const useNormalizedLocation = (): [string, (to: string) => void] => {
  const navigate = useCallback((to: string) => {
    const normalized = (to === "/index.html" || to === "") ? "/" : to;
    window.history.pushState(null, "", normalized);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, []);

  const subscribe = useCallback((callback: () => void) => {
    window.addEventListener("popstate", callback);
    return () => window.removeEventListener("popstate", callback);
  }, []);

  const getSnapshot = useCallback(() => {
    let path = window.location.pathname;
    if (path === "/index.html" || path === "") {
      path = "/";
    }
    return path;
  }, []);

  const location = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return [location, navigate];
};

function HomeRouter() {
  const { user, isLoading, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      setLocation('/login');
    }
  }, [isLoading, isAuthenticated, setLocation]);

  if (isLoading || !isAuthenticated) {
    return <SplashScreen />;
  }

  const isPremium = user?.subscriptionPlan === 'premium';
  return <Home isPremium={isPremium} />;
}

function RedirectToLogin() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation('/login');
  }, [setLocation]);
  return null;
}

function AppRouter() {
  const { isAuthenticated, isLoading, isError, error, refetch } = useAuth();
  useLanguageSync();

  if (isLoading) {
    return <SplashScreen />;
  }

  // If the auth check failed because of a network issue (and we have no
  // cached user to fall back on), show an offline screen with a Retry
  // button instead of looping on the splash forever.
  if (isError && !isAuthenticated) {
    const msg = (error as Error | undefined)?.message?.toLowerCase() ?? "";
    const isNetwork =
      !navigator.onLine ||
      msg.includes("failed to fetch") ||
      msg.includes("networkerror") ||
      msg.includes("network request failed") ||
      msg.includes("load failed");
    if (isNetwork) {
      return <OfflineScreen onRetry={refetch} />;
    }
  }

  return (
    <Switch>
      <Route path="/index.html" component={HomeRouter} />
      <Route path="/" component={HomeRouter} />
      {previewAs() && (
        <Route path="/__preview/:id">{(p: any) => <Suspense fallback={null}><PreviewPopup id={p.id} /></Suspense>}</Route>
      )}
      <Route path="/login" component={LoginPage} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/subscribe" component={Subscribe} />
      <Route path="/delete-account" component={DeleteAccount} />
      <Route path="/delete-account/complete" component={DeleteAccountComplete} />

      {isAuthenticated ? (
        <>
          <Route path="/settings/billing" component={Billing} />
          <Route path="/settings/display" component={Display} />
          <Route path="/settings/language" component={LanguageSettings} />
          <Route path="/settings/help" component={HelpPage} />
          <Route path="/settings/personal" component={PersonalInfo} />
          <Route path="/settings/siri" component={SiriShortcuts} />
          <Route path="/settings/notifications" component={Notifications} />
          <Route path="/settings/history" component={ReminderHistory} />
          <Route path="/settings" component={Settings} />
        </>
      ) : (
        <>
          <Route path="/settings/:rest*" component={RedirectToLogin} />
          <Route path="/admin/:rest*" component={RedirectToLogin} />
          <Route path="/admin" component={RedirectToLogin} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

import { SettingsTourHost } from "@/components/SettingsTour";

function App() {
  useBackdropTheme();
  const languageKey = useLanguageKey();

  useEffect(() => {
    // Initialize auth token from persistent storage (important for iOS)
    initAuthToken().then(() => {
      console.log('🔐 Auth token initialization complete');
    }).catch(console.error);

    // Initialize RevenueCat (has DISABLE flag in service for debugging)
    if (Capacitor.isNativePlatform()) {
      revenueCatService.initialize().catch(console.error);
    }

    // Request notification permissions on mobile app launch
    const requestNotificationPermissions = async () => {
      if (Capacitor.isNativePlatform()) {
        try {
          console.log('📱 Mobile app detected - requesting notification permissions...');
          const permission = await LocalNotifications.requestPermissions();
          if (permission.display === 'granted') {
            console.log('✅ Notification permissions granted!');
          } else {
            console.warn('⚠️ Notification permissions denied:', permission.display);
          }
        } catch (error) {
          console.error('❌ Error requesting notification permissions:', error);
        }
      }
    };

    requestNotificationPermissions();
  }, []);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        buster: QUERY_CACHE_BUSTER,
        maxAge: 1000 * 60 * 60 * 24 * 7, // keep persisted cache for up to a week
      }}
    >
      <WouterRouter hook={useNormalizedLocation}>
        <TooltipProvider>
          <NotificationProvider>
            <Toaster />
            {/* Re-render every screen when the language changes */}
            <AppRouter key={languageKey} />
            {/* Reem's Settings tour lives above the pages: it walks into Personal information and Options */}
            <SettingsTourHost />
          </NotificationProvider>
        </TooltipProvider>
      </WouterRouter>
    </PersistQueryClientProvider>
  );
}

export default App;