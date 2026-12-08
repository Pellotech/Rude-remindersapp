import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import "../index.css";
import { initAuthToken, queryClient } from "@/lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import AdminApp from "./AdminApp";

async function bootstrap() {
  await initAuthToken();
  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={queryClient}>
      <AdminApp />
      <Toaster />
    </QueryClientProvider>,
  );
}
bootstrap();
