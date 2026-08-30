import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Result = { data: Row[] | Row | null; error: null };

class FakeQuery implements PromiseLike<Result> {
  private operation: "select" | "upsert" | "delete" = "select";
  private values: Row[] = [];
  private conflict = "id";
  private filters: Array<(row: Row) => boolean> = [];

  constructor(
    private readonly rows: Row[],
    private readonly ownerId: string
  ) {}

  select(...args: unknown[]) {
    void args;
    this.operation = "select";
    return this;
  }

  upsert(values: Row | Row[], options?: { onConflict?: string }) {
    this.operation = "upsert";
    this.values = Array.isArray(values) ? values : [values];
    this.conflict = options?.onConflict ?? "id";
    return this;
  }

  delete() {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  order(...args: unknown[]) {
    void args;
    return this;
  }

  async maybeSingle(): Promise<Result> {
    const result = await this.execute();
    const rows = Array.isArray(result.data) ? result.data : [];
    return { data: rows[0] ?? null, error: null };
  }

  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private matches(row: Row) {
    return this.filters.every((filter) => filter(row));
  }

  private async execute(): Promise<Result> {
    if (this.operation === "upsert") {
      const keys = this.conflict.split(",");
      this.values.forEach((input) => {
        const value = { owner_id: this.ownerId, ...input };
        const index = this.rows.findIndex((row) => keys.every((key) => row[key] === value[key]));
        if (index >= 0) this.rows[index] = { ...this.rows[index], ...value };
        else this.rows.push(value);
      });
      return { data: this.values, error: null };
    }
    if (this.operation === "delete") {
      for (let index = this.rows.length - 1; index >= 0; index -= 1) {
        if (this.matches(this.rows[index])) this.rows.splice(index, 1);
      }
      return { data: [], error: null };
    }
    return { data: this.rows.filter((row) => this.matches(row)), error: null };
  }
}

export class FakeSupabase {
  readonly tables = new Map<string, Row[]>();
  readonly auth;

  constructor(readonly userId = "11111111-1111-4111-8111-111111111111") {
    this.auth = {
      getSession: async () => ({
        data: { session: { user: { id: this.userId } } },
        error: null,
      }),
      signInAnonymously: async () => ({ data: { session: { user: { id: this.userId } } }, error: null }),
    };
  }

  from(table: string) {
    const rows = this.tables.get(table) ?? [];
    this.tables.set(table, rows);
    return new FakeQuery(rows, this.userId);
  }

  async rpc(functionName: string) {
    if (functionName !== "touch_user_activity") return { data: null, error: null };
    const rows = this.tables.get("user_activity") ?? [];
    this.tables.set("user_activity", rows);
    const touchedAt = new Date().toISOString();
    const existing = rows.find((row) => row.owner_id === this.userId);
    if (existing) existing.last_active_at = touchedAt;
    else rows.push({ owner_id: this.userId, last_active_at: touchedAt });
    return { data: touchedAt, error: null };
  }

  asClient(): SupabaseClient {
    return this as unknown as SupabaseClient;
  }
}
