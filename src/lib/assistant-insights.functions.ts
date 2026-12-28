import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assistantInsightSnapshot } from "@/lib/nexora-ai/insights";

export const getAssistantInsights = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error) throw new Error("Could not verify administrator access");
    if (!isAdmin) return { isAdmin: false as const };
    return { isAdmin: true as const, insights: assistantInsightSnapshot() };
  });
