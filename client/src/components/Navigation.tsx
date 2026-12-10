import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Settings, Home, LogOut } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Link, useLocation } from "wouter";
import type { User } from "@shared/schema";
import bannerWide from "@assets/rr-banner-wide.png";
import bannerBlonde from "@assets/rr-icon-blonde.png";
import { clearAuthToken, apiRequest, queryClient } from "@/lib/queryClient";

import { tr } from "@/i18n";
export default function Navigation() {
  const { user } = useAuth() as { user: User | undefined };
  const [location, navigate] = useLocation();
  
  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore errors - we're logging out anyway
    }
    try {
      const { revenueCatService } = await import('@/services/revenueCatService');
      await revenueCatService.logOut();
    } catch {
      // Ignore - logout shouldn't be blocked by RC errors
    }
    await clearAuthToken();
    await queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
    await queryClient.invalidateQueries({ queryKey: ['/api/user/premium-status'] });
    navigate('/login');
  };

  return (
    <>
      <header className="bg-reem-gold dark:bg-reem-concrete-widget relative z-50 safe-area-header">
        <div className="relative max-w-7xl mx-auto px-4 pt-4 pb-4">
          {/* Centered logo — no bottom margin so header ends at logo bottom */}
          <div className="flex justify-center">
            <Link href="/">
              <img
                src={bannerWide}
                alt={tr("nav.reemsRudeReminders")}
                className="h-[120px] sm:h-[140px] w-auto object-contain cursor-pointer dark:hidden"
                data-testid="nav-logo"
              />
              <img
                src={bannerBlonde}
                alt={tr("nav.reemsRudeReminders")}
                className="hidden dark:block h-[120px] sm:h-[140px] w-auto object-contain cursor-pointer"
                data-testid="nav-logo-dark"
              />
            </Link>
          </div>

          {/* Action buttons — pinned to bottom-right, aligned with body padding on tablet/iPad */}
          <div className="absolute bottom-1 right-4 md:right-[20%] flex items-center gap-2">
            {/* Show Home button when not on home page */}
            {location !== "/" && (
              <Link href="/">
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-white border border-gray-200 shadow-sm text-reem-red hover:bg-reem-red hover:text-white hover:border-reem-red active:bg-reem-red active:text-white h-9 w-9 p-0"
                  data-testid="button-nav-home"
                >
                  <Home className="h-4 w-4" />
                </Button>
              </Link>
            )}

            <div className="flex items-center gap-2">
              {user?.profileImageUrl && (
                <img
                  src={user.profileImageUrl}
                  alt={tr("nav.profile")}
                  className="w-8 h-8 rounded-full object-cover border-2 border-white shadow-sm"
                />
              )}
              <Link href="/settings">
                <Button
                  variant="outline"
                  size="sm"
                  className={`bg-white border border-gray-200 shadow-sm text-reem-red hover:bg-reem-red hover:text-white hover:border-reem-red active:bg-reem-red active:text-white h-9 w-9 p-0 ${location === "/settings" ? "bg-reem-red text-white border-reem-red" : ""}`}
                  data-testid="button-nav-settings"
                >
                  <Settings className="h-4 w-4" />
                </Button>
              </Link>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="bg-white border border-gray-200 shadow-sm text-reem-red hover:bg-reem-red hover:text-white hover:border-reem-red active:bg-reem-red active:text-white h-9 w-9 p-0"
                    data-testid="button-nav-logout"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="bg-reem-cream">
                  <AlertDialogHeader>
                    <AlertDialogTitle>{tr("nav.areYouSureYouWant")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {tr("nav.youLlNeedToSign")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel data-testid="button-logout-cancel">{tr("nav.cancel")}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleLogout}
                      className="bg-reem-red text-white hover:bg-[#a82f2f]"
                      data-testid="button-logout-confirm"
                    >
                      {tr("nav.logOut")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
        
        {/* Subtle bottom separator */}
        <div className="h-[1px] bg-gradient-to-r from-transparent via-reem-ink/10 to-transparent" />
      </header>
    </>
  );
}
