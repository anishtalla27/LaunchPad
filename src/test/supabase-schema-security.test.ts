import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/202607150001_launchpad_persistence.sql"),
  "utf8"
);

const ownedTables = [
  "products", "product_drafts", "fixed_costs", "variable_costs", "pricing_data",
  "pricing_experiments", "ai_results", "tracker_products", "inventory_materials",
  "production_records", "production_material_usage", "sales", "expenses", "goals",
  "events", "feedback", "user_data_migrations",
];

describe("Supabase schema security", () => {
  it("enables RLS and creates owner-scoped CRUD policies for every exposed table", () => {
    ownedTables.forEach((table) => {
      expect(migration).toContain(`'${table}'`);
    });
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("for select to authenticated using ((select auth.uid()) = owner_id)");
    expect(migration).toContain("for insert to authenticated with check ((select auth.uid()) = owner_id)");
    expect(migration).toContain("for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)");
    expect(migration).toContain("for delete to authenticated using ((select auth.uid()) = owner_id)");
    expect(migration).not.toMatch(/(?:using|with check)\s*\(\s*true\s*\)/i);
    expect(migration).toContain("revoke all on public.%I from anon, public");
    expect(migration).toContain("table_name || '_owner_id_idx'");
    expect(migration).toContain("foreign key (product_id, owner_id)");
    expect(migration).toContain("references public.products(id, owner_id)");
  });
});
