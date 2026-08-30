import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/202607150001_launchpad_persistence.sql"),
  "utf8"
);
const activityMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260810164904_anonymous_activity_retention.sql"),
  "utf8"
);
const relationshipMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260812153957_tracker_relationship_integrity.sql"),
  "utf8"
);
const accountDeletionMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260812162655_self_service_account_deletion.sql"),
  "utf8"
);
const ownerScopedKeysMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260812165000_owner_scoped_primary_keys.sql"),
  "utf8"
);
const supportSubmissionsMigration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260817004710_support_submissions.sql"),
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

  it("owner-scopes activity and schedules anonymous retention at 90 days", () => {
    expect(activityMigration).toContain("create table public.user_activity");
    expect(activityMigration).toContain("owner_id uuid primary key default auth.uid()");
    expect(activityMigration).toContain("alter table public.user_activity enable row level security");
    expect(activityMigration).toContain("revoke all on public.user_activity from anon, authenticated, public");
    expect(activityMigration).toContain("create or replace function public.touch_user_activity()");
    expect(activityMigration).toContain("current_user_id uuid := (select auth.uid())");
    expect(activityMigration).toContain("grant execute on function public.touch_user_activity() to authenticated");
    expect(activityMigration).not.toContain("grant select, insert, update, delete on public.user_activity");
    expect(activityMigration).toContain("users.is_anonymous is true");
    expect(activityMigration).toContain("interval '90 days'");
    expect(activityMigration).toContain("security definer");
    expect(activityMigration).toContain("revoke all on function public.delete_inactive_anonymous_users() from public, anon, authenticated");
    expect(activityMigration).toContain("'15 3 * * *'");
    expect(activityMigration).not.toMatch(/where\s+users\.is_anonymous\s+is\s+not\s+true/i);
  });

  it("enforces every owner-scoped tracker relationship", () => {
    expect(relationshipMigration).toContain("foreign key (used_for_product_id, owner_id)");
    expect(relationshipMigration).toContain("references public.tracker_products (id, owner_id)");
    expect(relationshipMigration).toContain("foreign key (material_id, owner_id)");
    expect(relationshipMigration).toContain("references public.inventory_materials (id, owner_id)");
    expect(relationshipMigration).toContain("on delete set null (used_for_product_id)");
    expect(relationshipMigration).toContain("on delete cascade");
    expect(relationshipMigration).toContain("foreign key (saved_product_id, owner_id)");
    expect(relationshipMigration).toContain("tracker_products_saved_product_owner_fkey");
    expect(relationshipMigration).toContain("production_records_saved_product_owner_fkey");
    expect(relationshipMigration).toContain("sales_saved_product_owner_fkey");
    expect(relationshipMigration).toContain("references public.products (id, owner_id)");
    expect(relationshipMigration).toContain("on delete set null (saved_product_id)");
  });

  it("allows self-service deletion without accepting a caller-selected user id", () => {
    expect(accountDeletionMigration).toContain("create or replace function public.delete_current_user_account()");
    expect(accountDeletionMigration).toContain("current_user_id uuid := (select auth.uid())");
    expect(accountDeletionMigration).toContain("delete from auth.users");
    expect(accountDeletionMigration).toContain("where id = current_user_id");
    expect(accountDeletionMigration).toContain("revoke all on function public.delete_current_user_account() from public, anon");
    expect(accountDeletionMigration).toContain("grant execute on function public.delete_current_user_account() to authenticated");
    expect(accountDeletionMigration).not.toMatch(/delete_current_user_account\s*\([^)]*uuid/i);
  });

  it("uses owner-scoped primary keys so equal client ids can coexist across accounts", () => {
    const entityTables = ownedTables.filter((table) => table !== "user_data_migrations");
    entityTables.forEach((table) => {
      expect(ownerScopedKeysMigration).toContain(`alter table public.${table}`);
      expect(ownerScopedKeysMigration).toMatch(new RegExp(`add constraint ${table}_pkey primary key \\([^;]*owner_id\\)`));
    });
    expect(ownerScopedKeysMigration).not.toContain("drop table");
  });

  it("allows support submissions without exposing them to public reads", () => {
    expect(supportSubmissionsMigration).toContain("create table public.support_submissions");
    expect(supportSubmissionsMigration).toContain("alter table public.support_submissions enable row level security");
    expect(supportSubmissionsMigration).toContain("revoke all on table public.support_submissions from anon, authenticated");
    expect(supportSubmissionsMigration).toContain("grant insert on table public.support_submissions to anon, authenticated");
    expect(supportSubmissionsMigration).toContain("for insert\nto anon, authenticated");
    expect(supportSubmissionsMigration).not.toMatch(/grant\s+select/i);
    expect(supportSubmissionsMigration).not.toMatch(/for\s+select/i);
  });
});
