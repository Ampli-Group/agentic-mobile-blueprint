import { task, logger } from "@trigger.dev/sdk/v3";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL || "http://127.0.0.1:54321",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

export const processDataTask = task({
  id: "process-data",
  run: async (payload: { itemId: string }) => {
    logger.info("Processing item", { itemId: payload.itemId });

    // Example: fetch from Supabase
    const { data, error } = await supabase
      .from("items")
      .select("*")
      .eq("id", payload.itemId)
      .single();

    if (error) {
      logger.error("Failed to fetch item", { error });
      throw error;
    }

    logger.info("Item fetched", { data });

    // Process the item...
    return { processed: true, item: data };
  },
});
