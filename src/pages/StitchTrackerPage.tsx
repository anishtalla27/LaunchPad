import { Children, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Download,
  Edit3,
  Eye,
  Flag,
  Goal,
  History,
  MessageCircle,
  Package,
  PackagePlus,
  Plus,
  Receipt,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import { Bar, BarChart as RechartsBarChart, XAxis } from "recharts";
import { useAuth } from "@/context/AuthContext";
import { useAppState } from "@/context/AppStateContext";
import {
  useTracker,
  type ExpenseCategory,
  type GoalRecord,
  type GoalType,
  type InventoryItem,
  type MaterialInventoryItem,
  type SupplyUsage,
  type TrackerData,
} from "@/context/TrackerContext";
import { localDateString, localToday } from "@/lib/date-utils";
import { goalProgressSummary } from "@/lib/tracker-goals";
import { ChartContainer } from "@/components/ui/chart";
import {
  isValidCountableQuantity,
  isValidExpenseAmount,
  isValidNonNegativeInteger,
  isValidOptionalNonNegativeAmount,
} from "@/lib/tracker-validation";
import {
  deleteSavedProduct,
  duplicateSavedProduct,
  getSavedProductStatus,
  hasMeaningfulProductData,
  readSavedProducts,
  saveCurrentProduct,
  type SavedProduct,
} from "@/lib/saved-products";
import { subscribeToSavedProductCache } from "@/lib/supabase/product-repository";
import { downloadInventoryCsv, downloadTrackerBackup } from "@/lib/tracker-export";
import { SaveStatus } from "@/components/ui/save-status";
import { TrackerAssistant } from "@/components/ui/tracker-assistant";
import { quantityWithItemName } from "@/lib/tracker-copy";
import { ADD_COSTS_LABEL } from "@/lib/results-presentation";

type TabKey = "overview" | "products" | "inventory" | "sales" | "expenses" | "goals";

const TABS = [
  { key: "overview" as const, label: "Overview", icon: BarChart3 },
  { key: "products" as const, label: "Products", icon: Package },
  { key: "inventory" as const, label: "Inventory", icon: Boxes },
  { key: "sales" as const, label: "Sales", icon: CircleDollarSign },
  { key: "expenses" as const, label: "Expenses", icon: Receipt },
  { key: "goals" as const, label: "Goals", icon: Goal },
];

const fieldClass = "min-h-10 w-full rounded-lg border border-[#cdeef4] bg-white px-3 text-sm text-[#2b2b2b] outline-none transition placeholder:text-[#7c8593] focus:border-sky-deep focus:ring-2 focus:ring-sky/20";

function today(): string {
  return localToday();
}

function money(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function shortDate(value: string): string {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function Button({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  ariaLabel,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  ariaLabel?: string;
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-[#c6440f] text-white hover:bg-[#9c3208] shadow-[0_4px_12px_rgba(47,48,69,0.10)]",
    secondary: "border border-[#2f3045] bg-white text-[#2f3045] hover:bg-[#f2fafb]",
    ghost: "border border-[#e3ebec] bg-white text-[#3a3b45] hover:bg-[#f2fafb]",
    danger: "border border-[#f0b8b4] bg-[#fbebe9] text-[#ba1a1a] hover:bg-[#ffdad6]",
  };
  const iconOnly = Boolean(ariaLabel) && Children.count(children) === 1;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-2 rounded-lg text-xs font-bold transition duration-200 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${iconOnly ? "min-h-11 min-w-11 px-0" : "min-h-9 px-3.5"} ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-bold text-[#3a3b45]">
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

function MoneyInput({ value, onChange, placeholder = "0.00" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#5b6472]">$</span>
      <input type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={`${fieldClass} pl-7`} />
    </div>
  );
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-[#e3ebec] bg-white ${className}`}>{children}</section>;
}

function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="font-display text-[2rem] font-bold leading-tight tracking-[-0.02em] text-[#2b2b2b]">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5b6472]">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}

function StatCard({ label, value, tone = "plain", icon }: { label: string; value?: string; tone?: "plain" | "coral" | "sky" | "navy"; icon?: React.ReactNode }) {
  const tones = {
    plain: "bg-white text-[#2b2b2b]",
    coral: "bg-[#fff3ed] text-[#c6440f]",
    sky: "bg-[#e4f5f6] text-[#0f5566]",
    navy: "bg-[#2f3045] text-white",
  };
  return (
    <div className={`min-h-24 rounded-xl border border-[#e3ebec] p-4 ${tones[tone]}`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-[11px] font-bold ${tone === "navy" ? "text-white/70" : "text-[#5b6472]"}`}>{label}</p>
        {icon}
      </div>
      <p className="mt-3 min-h-7 font-display text-2xl font-bold tabular-nums tracking-[-0.02em]">{value ?? "Not yet"}</p>
    </div>
  );
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[#cdeef4] bg-[#f2fafb] px-6 py-10 text-center">
      <p className="font-display text-lg font-bold text-[#2b2b2b]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[#5b6472]">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

function DeleteConfirm({ onDelete, onCancel }: { onDelete: () => void; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <Button variant="danger" onClick={onDelete}>Delete?</Button>
      <Button variant="ghost" onClick={onCancel}>No</Button>
    </div>
  );
}

function goalProgress(goal: GoalRecord, data: TrackerData): number {
  return goalProgressSummary(goal, data).progress;
}

const salesChartConfig = {
  revenue: { label: "Revenue", color: "#f46c3e" },
};

function OverviewTab({ onNewSale }: { onNewSale: () => void }) {
  const { data } = useTracker();
  const month = today().slice(0, 7);
  const monthSales = data.sales.filter((sale) => sale.date.startsWith(month));
  const monthExpenses = data.expenses.filter((expense) => expense.date.startsWith(month));
  const revenue = monthSales.reduce((sum, sale) => sum + sale.quantity * sale.pricePerUnit, 0);
  const expenses = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const unitsSold = monthSales.reduce((sum, sale) => sum + sale.quantity, 0);
  const inventoryRemaining = data.inventory.reduce((sum, item) => sum + Math.max(0, item.quantityMade - item.quantitySold), 0);
  const currentGoal = data.goals.find((goal) => goalProgress(goal, data) < 100) ?? data.goals[0];
  const activity = useMemo(() => {
    const rows = [
      ...data.sales.map((sale) => ({ id: sale.id, date: sale.date, type: "sale" as const, title: sale.productName, detail: `${sale.quantity} sold`, amount: sale.quantity * sale.pricePerUnit })),
      ...data.expenses.map((expense) => ({ id: expense.id, date: expense.date, type: "expense" as const, title: expense.name, detail: expense.category, amount: -expense.amount })),
      ...data.productionRecords.map((record) => ({ id: record.id, date: record.producedAt.slice(0, 10), type: "production" as const, title: record.productName, detail: `${record.quantityMade} made`, amount: null })),
    ];
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [data.expenses, data.productionRecords, data.sales]);
  const hasFinancialData = monthSales.length > 0 || monthExpenses.length > 0;

  return (
    <div className="launchpad-fade-in">
      <SectionHeader
        title="Hello, business owner"
        description="Here’s a clear pulse check built only from the activity you’ve recorded."
        actions={<>
          <Button onClick={onNewSale}><Plus className="h-3.5 w-3.5" /> New sale</Button>
          <Button variant="secondary" onClick={() => downloadTrackerBackup(data)}><Download className="h-3.5 w-3.5" /> Export</Button>
        </>}
      />

      <div className="grid gap-3 lg:grid-cols-4">
        <Panel className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#2b2b2b]">Financial summary</h2>
            <span className="rounded-md bg-[#e4f5f6] px-2 py-1 text-[10px] font-bold text-[#17758a]">This month</span>
          </div>
          <div className="mt-5 grid grid-cols-3 divide-x divide-[#e3ebec]">
            <div className="pr-3"><p className="text-[10px] font-bold text-[#5b6472]">Revenue</p><p className="mt-1 min-h-6 text-lg font-semibold tabular-nums text-[#2b2b2b]">{monthSales.length ? money(revenue) : "Not yet"}</p></div>
            <div className="px-3"><p className="text-[10px] font-bold text-[#5b6472]">Expenses</p><p className="mt-1 min-h-6 text-lg font-semibold tabular-nums text-[#2b2b2b]">{monthExpenses.length ? money(expenses) : "Not yet"}</p></div>
            <div className="pl-3"><p className="text-[10px] font-bold text-[#5b6472]">Net profit</p><p className={`mt-1 min-h-6 text-lg font-semibold tabular-nums ${hasFinancialData && revenue - expenses < 0 ? "text-[#ba1a1a]" : "text-[#c6440f]"}`}>{hasFinancialData ? money(revenue - expenses) : "Not yet"}</p></div>
          </div>
        </Panel>
        <StatCard label="Units sold" value={monthSales.length ? String(unitsSold) : undefined} tone="sky" icon={<ShoppingCart className="h-5 w-5" />} />
        <StatCard label="Inventory" value={data.inventory.length ? String(inventoryRemaining) : undefined} tone="coral" icon={<Boxes className="h-5 w-5" />} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.45fr]">
        <Panel className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff3ed] text-[#c6440f]"><Goal className="h-4 w-4" /></span>
            <h2 className="font-display text-lg font-bold">Current goal</h2>
          </div>
          {currentGoal ? (() => {
            const progress = goalProgress(currentGoal, data);
            return <div className="mt-5"><div className="flex items-end justify-between gap-3"><p className="text-sm font-bold text-[#2b2b2b]">{currentGoal.name}</p><span className="text-xs font-bold text-[#c6440f]">{progress}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e3ebec]"><div className="h-full rounded-full bg-[#c6440f] transition-all" style={{ width: `${progress}%` }} /></div>{currentGoal.deadline && <p className="mt-3 text-xs text-[#5b6472]">Target date: {shortDate(currentGoal.deadline)}</p>}</div>;
          })() : <p className="mt-5 text-sm text-[#5b6472]">No goal has been added yet.</p>}
        </Panel>

        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e3ebec] px-5 py-4"><h2 className="font-display text-lg font-bold">Recent activity</h2><History className="h-4 w-4 text-[#5b6472]" /></div>
          {activity.length ? <div className="divide-y divide-[#e3ebec]">{activity.map((item) => (
            <div key={`${item.type}-${item.id}`} className="flex items-center gap-3 px-5 py-3.5">
              <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg ${item.type === "sale" ? "bg-[#e4f5f6] text-[#17758a]" : item.type === "expense" ? "bg-[#fff3ed] text-[#c6440f]" : "bg-[#f2fafb] text-[#3a3b45]"}`}>{item.type === "sale" ? <ShoppingBag className="h-4 w-4" /> : item.type === "expense" ? <Receipt className="h-4 w-4" /> : <Package className="h-4 w-4" />}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#2b2b2b]">{item.title}</p><p className="text-xs text-[#5b6472]">{item.detail} · {shortDate(item.date)}</p></div>
              {item.amount !== null && <p className={`text-xs font-bold tabular-nums ${item.amount >= 0 ? "text-[#17758a]" : "text-[#c6440f]"}`}>{item.amount >= 0 ? "+" : "−"}{money(Math.abs(item.amount))}</p>}
            </div>
          ))}</div> : <div className="p-5"><EmptyState title="No activity yet" description="Add inventory, record a sale, or log an expense to begin your activity history." /></div>}
        </Panel>
      </div>
    </div>
  );
}

function savedProductStatusClasses(status: ReturnType<typeof getSavedProductStatus>): string {
  if (status === "Profitable") return "bg-[#e4f5ec] text-[#14724e]";
  if (status === "Needs work") return "bg-[#fff3ed] text-[#c6440f]";
  if (status === "Missing costs") return "bg-[#fff8dc] text-[#775a00]";
  return "bg-[#e4f5f6] text-[#0f5566]";
}

function productDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function ProductsTab() {
  const navigate = useNavigate();
  const { state, loadSavedProduct, setActiveSavedProductId } = useAppState();
  const { unlinkSavedProduct } = useTracker();
  const [products, setProducts] = useState<SavedProduct[]>(() => readSavedProducts());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => subscribeToSavedProductCache(() => setProducts(readSavedProducts())), []);

  const profitableCount = products.filter((product) => getSavedProductStatus(product) === "Profitable").length;
  const readyCount = products.filter((product) => getSavedProductStatus(product) === "Profitable").length;

  function addProduct() {
    const saved = saveCurrentProduct(state, { existingId: state.activeSavedProductId });
    if (saved) setActiveSavedProductId(saved.id);
    navigate("/create");
  }

  function editProduct(product: SavedProduct) {
    loadSavedProduct(product);
    navigate("/setup");
  }

  function viewResults(product: SavedProduct) {
    loadSavedProduct(product);
    navigate("/results");
  }

  function duplicateProduct(id: string) {
    duplicateSavedProduct(id);
    setProducts(readSavedProducts());
  }

  function removeProduct(id: string) {
    unlinkSavedProduct(id);
    const nextProducts = deleteSavedProduct(id);
    if (state.activeSavedProductId === id) setActiveSavedProductId(null);
    if (expandedId === id) setExpandedId(null);
    setDeleteId(null);
    setProducts(nextProducts);
  }

  return (
    <div className="launchpad-fade-in">
      <SectionHeader
        title="Products"
        description="Open saved product plans, review the numbers, continue editing, or start another product."
        actions={<Button onClick={addProduct}><PackagePlus className="h-3.5 w-3.5" /> Add product</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Saved products" value={products.length ? String(products.length) : undefined} />
        <StatCard label="Profitable" value={products.length ? String(profitableCount) : undefined} tone="sky" />
        <StatCard label="Ready to sell" value={products.length ? String(readyCount) : undefined} tone="coral" />
      </div>

      {products.length ? <div className="mt-4 grid gap-4">{products.map((product) => {
        const status = getSavedProductStatus(product);
        const expanded = expandedId === product.id;
        const canViewResults = product.summary.sellingPrice > 0 && Number(product.pricing.unitsPerMonth) > 0;
        const details = [
          ["Description", product.productInfo.productDescription],
          ["Category", product.productInfo.category],
          ["Customer", product.productInfo.targetCustomer],
          ["What makes it special", product.productInfo.specialFeature],
          ["Current challenge", product.productInfo.currentChallenge],
          ["Improvement goal", product.productInfo.improvementGoal],
        ].filter((detail) => detail[1]?.trim());
        return <Panel key={product.id} className="overflow-hidden">
          <article className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-[#2b2b2b]">{product.productInfo.productName || "Untitled product"}</h2>
                  <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${savedProductStatusClasses(status)}`}>{status}</span>
                </div>
                {product.productInfo.productDescription.trim() && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5b6472]">{product.productInfo.productDescription}</p>}
                <p className="mt-2 text-xs font-semibold text-[#5b6472]">Updated {productDate(product.updatedAt)}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg bg-[#e4f5f6] px-3 py-3"><p className="text-[10px] font-bold text-[#17758a]">Selling price</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{product.summary.sellingPrice > 0 ? money(product.summary.sellingPrice) : "Not set"}</p></div>
              <div className="rounded-lg bg-[#f2fafb] px-3 py-3"><p className="text-[10px] font-bold text-[#5b6472]">Cost per item</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{status === "Missing costs" ? ADD_COSTS_LABEL : product.summary.costPerUnit > 0 ? money(product.summary.costPerUnit) : "Not set"}</p></div>
              <div className="rounded-lg bg-[#fff3ed] px-3 py-3"><p className="text-[10px] font-bold text-[#c6440f]">Profit per item</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{status === "Missing costs" ? ADD_COSTS_LABEL : product.summary.sellingPrice > 0 ? money(product.summary.profitPerUnit) : "Not set"}</p></div>
              <div className="rounded-lg bg-[#f2fafb] px-3 py-3"><p className="text-[10px] font-bold text-[#5b6472]">Monthly profit</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{status === "Missing costs" ? ADD_COSTS_LABEL : Number(product.pricing.unitsPerMonth) > 0 ? money(product.summary.monthlyProfit) : "Not set"}</p></div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setExpandedId(expanded ? null : product.id)}><Eye className="h-3.5 w-3.5" /> {expanded ? "Hide details" : "View details"}</Button>
              <Button onClick={() => editProduct(product)}><Edit3 className="h-3.5 w-3.5" /> Edit product</Button>
              <Button variant="ghost" onClick={() => duplicateProduct(product.id)}><Copy className="h-3.5 w-3.5" /> Duplicate</Button>
              {canViewResults && <Button variant="ghost" onClick={() => viewResults(product)}><TrendingUp className="h-3.5 w-3.5" /> Results</Button>}
              {deleteId === product.id ? <DeleteConfirm onDelete={() => removeProduct(product.id)} onCancel={() => setDeleteId(null)} /> : <Button variant="danger" ariaLabel={`Delete ${product.productInfo.productName || "product"}`} onClick={() => setDeleteId(product.id)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>}
            </div>

            {expanded && <div className="mt-5 border-t border-[#e3ebec] pt-4">
              <div className="grid gap-4 md:grid-cols-2">
                {details.map(([label, value]) => <div key={label}><p className="text-[10px] font-bold text-[#5b6472]">{label}</p><p className="mt-1 text-sm leading-relaxed text-[#2b2b2b]">{value}</p></div>)}
                <div><p className="text-[10px] font-bold text-[#5b6472]">Cost setup</p><p className="mt-1 text-sm text-[#2b2b2b]">{product.fixedCosts.length} fixed cost{product.fixedCosts.length === 1 ? "" : "s"} · {product.variableCosts.length} variable cost{product.variableCosts.length === 1 ? "" : "s"}</p></div>
                {status === "Missing costs" ? <div><p className="text-[10px] font-bold text-[#5b6472]">Break-even point</p><p className="mt-1 text-sm font-bold text-[#2b2b2b]">{ADD_COSTS_LABEL}</p></div> : product.summary.breakEvenUnits !== null && <div><p className="text-[10px] font-bold text-[#5b6472]">Break-even point</p><p className="mt-1 text-sm text-[#2b2b2b]">{product.summary.breakEvenUnits} unit{product.summary.breakEvenUnits === 1 ? "" : "s"}</p></div>}
              </div>
            </div>}
          </article>
        </Panel>;
      })}</div> : <div className="mt-4"><EmptyState title="No saved products yet" description="Create a product plan to calculate costs, choose a price, and keep it with the rest of your business records." action={<Button onClick={() => navigate(hasMeaningfulProductData(state) ? "/results" : "/create")}>Create your first product</Button>} /></div>}
    </div>
  );
}

interface InventoryFormState { savedProductId: string; name: string; quantityMade: string; costPerItem: string; sellingPrice: string; lowStockAt: string; }
interface SupplyFormState { materialId: string; name: string; quantity: string; unitType: string; cost: string; supplier: string; usedForProductId: string; lowStockAt: string; }
interface MakeProductFormState { productChoice: string; customProductName: string; quantityMade: string; supplyId: string; supplyQty: string; }

const emptyInventoryForm = (): InventoryFormState => ({ savedProductId: "", name: "", quantityMade: "", costPerItem: "", sellingPrice: "", lowStockAt: "" });
const emptySupplyForm = (): SupplyFormState => ({ materialId: "", name: "", quantity: "", unitType: "pieces", cost: "", supplier: "", usedForProductId: "", lowStockAt: "" });
const emptyMakeForm = (): MakeProductFormState => ({ productChoice: "", customProductName: "", quantityMade: "", supplyId: "", supplyQty: "" });

function productStatus(item: InventoryItem): "in" | "low" | "out" {
  const remaining = item.quantityMade - item.quantitySold;
  const threshold = Number(item.lowStockAt) || 3;
  if (remaining <= 0) return "out";
  if (remaining <= threshold || (item.quantityMade > 0 && remaining / item.quantityMade <= 0.2)) return "low";
  return "in";
}

function materialStatus(item: MaterialInventoryItem): "in" | "low" | "out" {
  const threshold = Number(item.lowStockAt) || 3;
  if (item.quantityAvailable <= 0) return "out";
  if (item.quantityAvailable <= threshold) return "low";
  return "in";
}

function Status({ value }: { value: "in" | "low" | "out" }) {
  const styles = { in: "bg-[#e4f5ec] text-[#14724e]", low: "bg-[#fff3ed] text-[#c6440f]", out: "bg-[#ffdad6] text-[#93000a]" };
  const labels = { in: "In stock", low: "Low stock", out: "Out of stock" };
  return <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold ${styles[value]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{labels[value]}</span>;
}

function InventoryTab() {
  const tracker = useTracker();
  const { data } = tracker;
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>(() => readSavedProducts());
  const [showForm, setShowForm] = useState<"product" | "supplies" | "make" | null>(null);
  const [productForm, setProductForm] = useState<InventoryFormState>(emptyInventoryForm());
  const [supplyForm, setSupplyForm] = useState<SupplyFormState>(emptySupplyForm());
  const [makeForm, setMakeForm] = useState<MakeProductFormState>(emptyMakeForm());
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [editProductForm, setEditProductForm] = useState<InventoryFormState>(emptyInventoryForm());
  const [editMaterialId, setEditMaterialId] = useState<string | null>(null);
  const [editMaterialForm, setEditMaterialForm] = useState<SupplyFormState>(emptySupplyForm());
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteMaterialId, setDeleteMaterialId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "low" | "out">("all");
  const [page, setPage] = useState(1);

  useEffect(() => subscribeToSavedProductCache(() => setSavedProducts(readSavedProducts())), []);

  const totalItems = data.inventory.reduce((sum, item) => sum + Math.max(0, item.quantityMade - item.quantitySold), 0);
  const lowStock = data.inventory.filter((item) => productStatus(item) === "low").length;
  const outOfStock = data.inventory.filter((item) => productStatus(item) === "out").length;
  const inventoryValue = data.inventory.reduce((sum, item) => sum + Math.max(0, item.quantityMade - item.quantitySold) * Number(item.sellingPrice || 0), 0);
  const missingSavedProducts = savedProducts.filter((product) => !data.inventory.some((item) => item.savedProductId === product.id));
  const filteredProducts = data.inventory.filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()) && (filter === "all" || productStatus(item) === filter));
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / 8));
  const visibleProducts = filteredProducts.slice((Math.min(page, pageCount) - 1) * 8, Math.min(page, pageCount) * 8);

  const selectedMaterial = makeForm.supplyId ? data.materials.find((item) => item.id === makeForm.supplyId) : null;
  const materialUsed = Number(makeForm.supplyQty) || 0;
  const shortage = selectedMaterial && materialUsed > selectedMaterial.quantityAvailable
    ? `You only have ${quantityWithItemName(selectedMaterial.quantityAvailable, selectedMaterial.unitType, selectedMaterial.name)}. Buy more before using ${materialUsed}.`
    : "";
  const productQuantity = productForm.quantityMade === "" ? 0 : Number(productForm.quantityMade);
  const productCost = productForm.costPerItem === "" ? "" : Number(productForm.costPerItem);
  const productPrice = productForm.sellingPrice === "" ? "" : Number(productForm.sellingPrice);
  const productLowStock = productForm.lowStockAt === "" ? "" : Number(productForm.lowStockAt);
  const productFormValid = Boolean(productForm.name.trim()) &&
    isValidNonNegativeInteger(productQuantity) &&
    isValidOptionalNonNegativeAmount(productCost) &&
    isValidOptionalNonNegativeAmount(productPrice) &&
    isValidOptionalNonNegativeAmount(productLowStock) &&
    (productLowStock === "" || Number.isInteger(productLowStock));
  const supplyQuantity = Number(supplyForm.quantity);
  const supplyCost = Number(supplyForm.cost);
  const supplyLowStock = supplyForm.lowStockAt === "" ? "" : Number(supplyForm.lowStockAt);
  const supplyFormValid = Boolean(supplyForm.materialId || supplyForm.name.trim()) &&
    Number.isFinite(supplyQuantity) && supplyQuantity > 0 &&
    supplyForm.cost !== "" && Number.isFinite(supplyCost) && supplyCost >= 0 &&
    isValidOptionalNonNegativeAmount(supplyLowStock) &&
    (supplyLowStock === "" || Number.isInteger(supplyLowStock));

  function selectSavedProduct(id: string) {
    const saved = savedProducts.find((item) => item.id === id);
    setProductForm((form) => ({
      ...form,
      savedProductId: id,
      name: saved?.productInfo.productName ?? form.name,
      costPerItem: saved?.summary.costPerUnit ? saved.summary.costPerUnit.toFixed(2) : form.costPerItem,
      sellingPrice: saved?.summary.sellingPrice ? saved.summary.sellingPrice.toFixed(2) : form.sellingPrice,
    }));
  }

  function saveProduct() {
    if (!productFormValid) return;
    tracker.addInventoryItem({
      savedProductId: productForm.savedProductId || null,
      name: productForm.name.trim(),
      quantityMade: productQuantity,
      costPerItem: productCost,
      sellingPrice: productPrice,
      lowStockAt: productLowStock,
    });
    setProductForm(emptyInventoryForm());
    setShowForm(null);
  }

  function importSavedProducts() {
    missingSavedProducts.forEach((product) => tracker.initializeProductInventory({
      savedProductId: product.id,
      name: product.productInfo.productName || "Untitled product",
      quantityMade: 0,
      costPerItem: product.summary.costPerUnit || "",
      sellingPrice: product.summary.sellingPrice || "",
      lowStockAt: 3,
    }));
  }

  function saveSupplies() {
    const existing = data.materials.find((item) => item.id === supplyForm.materialId);
    const name = existing?.name ?? supplyForm.name.trim();
    const quantity = supplyQuantity;
    const cost = supplyCost;
    if (!supplyFormValid || !name) return;
    const linkedProduct = data.inventory.find((item) => item.id === supplyForm.usedForProductId);
    tracker.buySupplies({ date: today(), materialId: existing?.id ?? null, name, quantityAdded: quantity, unitType: existing?.unitType ?? supplyForm.unitType, cost, supplier: supplyForm.supplier, usedForProductId: linkedProduct?.id ?? null, usedForProductName: linkedProduct?.name ?? "" });
    if (existing && supplyForm.lowStockAt !== "") tracker.updateMaterialItem(existing.id, { lowStockAt: Number(supplyForm.lowStockAt) || "" });
    setSupplyForm(emptySupplyForm());
    setShowForm(null);
  }

  function saveMadeProduct() {
    const quantity = Number(makeForm.quantityMade);
    if (!isValidCountableQuantity(quantity) || shortage) return;
    const inventory = makeForm.productChoice.startsWith("inv:") ? data.inventory.find((item) => item.id === makeForm.productChoice.slice(4)) : null;
    const saved = makeForm.productChoice.startsWith("saved:") ? savedProducts.find((item) => item.id === makeForm.productChoice.slice(6)) : null;
    const name = inventory?.name ?? saved?.productInfo.productName ?? makeForm.customProductName.trim();
    if (!name) return;
    const suppliesUsed: SupplyUsage[] = makeForm.supplyId && materialUsed > 0 ? [{ materialId: makeForm.supplyId, quantityUsed: materialUsed }] : [];
    tracker.makeProduct({ inventoryItemId: inventory?.id ?? null, savedProductId: saved?.id ?? inventory?.savedProductId ?? null, productName: name, quantityMade: quantity, costPerItem: inventory?.costPerItem ?? saved?.summary.costPerUnit ?? "", sellingPrice: inventory?.sellingPrice ?? saved?.summary.sellingPrice ?? "", suppliesUsed });
    setMakeForm(emptyMakeForm());
    setShowForm(null);
  }

  function startProductEdit(item: InventoryItem) {
    setEditProductId(item.id);
    setEditProductForm({ savedProductId: item.savedProductId ?? "", name: item.name, quantityMade: String(item.quantityMade), costPerItem: item.costPerItem === "" ? "" : String(item.costPerItem), sellingPrice: item.sellingPrice === "" ? "" : String(item.sellingPrice), lowStockAt: item.lowStockAt === "" || item.lowStockAt === undefined ? "" : String(item.lowStockAt) });
  }

  function saveProductEdit(id: string) {
    const quantityMade = Number(editProductForm.quantityMade);
    const costPerItem = editProductForm.costPerItem === "" ? "" : Number(editProductForm.costPerItem);
    const sellingPrice = editProductForm.sellingPrice === "" ? "" : Number(editProductForm.sellingPrice);
    const lowStockAt = editProductForm.lowStockAt === "" ? "" : Number(editProductForm.lowStockAt);
    if (!editProductForm.name.trim() || !isValidNonNegativeInteger(quantityMade) || !isValidOptionalNonNegativeAmount(costPerItem) || !isValidOptionalNonNegativeAmount(sellingPrice) || !isValidOptionalNonNegativeAmount(lowStockAt) || (lowStockAt !== "" && !Number.isInteger(lowStockAt))) return;
    tracker.updateInventoryItem(id, { name: editProductForm.name.trim(), quantityMade, costPerItem, sellingPrice, lowStockAt });
    setEditProductId(null);
  }

  function startMaterialEdit(item: MaterialInventoryItem) {
    setEditMaterialId(item.id);
    setEditMaterialForm({ materialId: item.id, name: item.name, quantity: String(item.quantityAvailable), unitType: item.unitType, cost: item.cost === "" ? "" : String(item.cost), supplier: item.supplier, usedForProductId: item.usedForProductId ?? "", lowStockAt: item.lowStockAt === "" ? "" : String(item.lowStockAt) });
  }

  function saveMaterialEdit(id: string) {
    const linkedProduct = data.inventory.find((item) => item.id === editMaterialForm.usedForProductId);
    if (!editMaterialForm.name.trim()) return;
    tracker.updateMaterialItem(id, { name: editMaterialForm.name.trim(), quantityAvailable: Number(editMaterialForm.quantity) || 0, unitType: editMaterialForm.unitType || "pieces", cost: editMaterialForm.cost === "" ? "" : Number(editMaterialForm.cost), supplier: editMaterialForm.supplier.trim(), usedForProductId: linkedProduct?.id ?? null, usedForProductName: linkedProduct?.name ?? "", lowStockAt: editMaterialForm.lowStockAt === "" ? "" : Number(editMaterialForm.lowStockAt) || "" });
    setEditMaterialId(null);
  }

  return (
    <div className="launchpad-fade-in">
      <SectionHeader title="Inventory management" description="Monitor stock levels, pricing, and the materials you use to make each product." actions={<><Button variant="secondary" onClick={() => setShowForm("supplies")}><ShoppingCart className="h-3.5 w-3.5" /> Buy supplies</Button><Button variant="secondary" onClick={() => setShowForm("make")}><Package className="h-3.5 w-3.5" /> Make product</Button><Button onClick={() => setShowForm("product")}><Plus className="h-3.5 w-3.5" /> Add product</Button></>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label="Total items" value={data.inventory.length ? String(totalItems) : undefined} /><StatCard label="Low stock" value={data.inventory.length ? String(lowStock) : undefined} tone="coral" /><StatCard label="Out of stock" value={data.inventory.length ? String(outOfStock) : undefined} tone="coral" /><StatCard label="Revenue if sold" value={data.inventory.length ? money(inventoryValue) : undefined} tone="sky" /></div>

      {showForm && <Panel className="mt-4 p-5">
        <div>
        <header className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{showForm === "product" ? "Add a product" : showForm === "supplies" ? "Buy supplies" : "Make Product"}</h2><button type="button" onClick={() => setShowForm(null)} aria-label="Close form" className="rounded-md p-1.5 text-[#5b6472] hover:bg-[#f2fafb]"><X className="h-4 w-4" /></button></header>
        {showForm === "product" && <div className="grid gap-3 md:grid-cols-2">
          {savedProducts.length > 0 && <Field label="Start from a saved product"><select className={fieldClass} value={productForm.savedProductId} onChange={(event) => selectSavedProduct(event.target.value)}><option value="">Choose a saved product</option>{savedProducts.map((product) => <option key={product.id} value={product.id}>{product.productInfo.productName || "Untitled product"}</option>)}</select></Field>}
          <Field label="Product name *"><input className={fieldClass} value={productForm.name} onChange={(event) => setProductForm((form) => ({ ...form, name: event.target.value }))} placeholder="e.g. Friendship Bracelet" /></Field>
          <Field label="How many did you make?"><input type="number" min="0" className={fieldClass} value={productForm.quantityMade} onChange={(event) => setProductForm((form) => ({ ...form, quantityMade: event.target.value }))} placeholder="e.g. 20" /></Field>
          <Field label="Cost to make (per item)"><MoneyInput value={productForm.costPerItem} onChange={(value) => setProductForm((form) => ({ ...form, costPerItem: value }))} /></Field>
          <Field label="Selling price"><MoneyInput value={productForm.sellingPrice} onChange={(value) => setProductForm((form) => ({ ...form, sellingPrice: value }))} /></Field>
          <Field label="Low stock warning"><input type="number" min="0" className={fieldClass} value={productForm.lowStockAt} onChange={(event) => setProductForm((form) => ({ ...form, lowStockAt: event.target.value }))} placeholder="e.g. 3" /></Field>
          {!productFormValid && (productForm.quantityMade !== "" || productForm.costPerItem !== "" || productForm.sellingPrice !== "" || productForm.lowStockAt !== "") && <p className="text-xs font-bold text-[#93000a] md:col-span-2">Use whole numbers of 0 or more for stock fields, and prices of $0 or more.</p>}
          <div className="flex gap-2 md:col-span-2"><Button disabled={!productFormValid} onClick={saveProduct}>Save product</Button><Button variant="ghost" onClick={() => setShowForm(null)}>Cancel</Button></div>
        </div>}
        {showForm === "supplies" && <div className="grid gap-3 md:grid-cols-2">
          {data.materials.length > 0 && <Field label="Add to existing material"><select className={fieldClass} value={supplyForm.materialId} onChange={(event) => setSupplyForm((form) => ({ ...form, materialId: event.target.value }))}><option value="">Create a new material</option>{data.materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}
          {!supplyForm.materialId && <Field label="Material or supply name *"><input className={fieldClass} value={supplyForm.name} onChange={(event) => setSupplyForm((form) => ({ ...form, name: event.target.value }))} placeholder="e.g. Beads, paper bags, thread" /></Field>}
          <Field label="Quantity added"><input type="number" min="0" className={fieldClass} value={supplyForm.quantity} onChange={(event) => setSupplyForm((form) => ({ ...form, quantity: event.target.value }))} placeholder="e.g. 50" /></Field>
          {!supplyForm.materialId && <Field label="Unit type"><input className={fieldClass} value={supplyForm.unitType} onChange={(event) => setSupplyForm((form) => ({ ...form, unitType: event.target.value }))} placeholder="pieces, packs, cups" /></Field>}
          <Field label="Total cost"><MoneyInput value={supplyForm.cost} onChange={(value) => setSupplyForm((form) => ({ ...form, cost: value }))} /></Field>
          <Field label="Store (optional)"><input className={fieldClass} value={supplyForm.supplier} onChange={(event) => setSupplyForm((form) => ({ ...form, supplier: event.target.value }))} placeholder="e.g. Craft store" /></Field>
          <Field label="Used for product (optional)"><select className={fieldClass} value={supplyForm.usedForProductId} onChange={(event) => setSupplyForm((form) => ({ ...form, usedForProductId: event.target.value }))}><option value="">Not linked</option>{data.inventory.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field label="Low stock warning"><input type="number" min="0" className={fieldClass} value={supplyForm.lowStockAt} onChange={(event) => setSupplyForm((form) => ({ ...form, lowStockAt: event.target.value }))} placeholder="e.g. 5" /></Field>
          {!supplyFormValid && (supplyForm.quantity !== "" || supplyForm.cost !== "" || supplyForm.lowStockAt !== "") && <p className="text-xs font-bold text-[#93000a] md:col-span-2">Enter a quantity above 0, a total cost of $0 or more, and a whole-number stock warning.</p>}
          <div className="flex gap-2 md:col-span-2"><Button disabled={!supplyFormValid} onClick={saveSupplies}>Save supplies</Button><Button variant="ghost" onClick={() => setShowForm(null)}>Cancel</Button></div>
        </div>}
        {showForm === "make" && <div className="grid gap-3 md:grid-cols-2">
          <Field label="Which product did you make?"><select className={fieldClass} value={makeForm.productChoice} onChange={(event) => setMakeForm((form) => ({ ...form, productChoice: event.target.value }))}><option value="">Choose a product</option>{data.inventory.map((item) => <option key={item.id} value={`inv:${item.id}`}>{item.name}</option>)}{missingSavedProducts.map((item) => <option key={item.id} value={`saved:${item.id}`}>{item.productInfo.productName}</option>)}<option value="custom">Another product</option></select></Field>
          {makeForm.productChoice === "custom" && <Field label="Product name"><input className={fieldClass} value={makeForm.customProductName} onChange={(event) => setMakeForm((form) => ({ ...form, customProductName: event.target.value }))} placeholder="e.g. Keychains" /></Field>}
          <Field label="How many did you make?"><input type="number" min="1" className={fieldClass} value={makeForm.quantityMade} onChange={(event) => setMakeForm((form) => ({ ...form, quantityMade: event.target.value }))} placeholder="e.g. 10" /></Field>
          {data.materials.length > 0 && <><Field label="Material used (optional)"><select className={fieldClass} value={makeForm.supplyId} onChange={(event) => setMakeForm((form) => ({ ...form, supplyId: event.target.value }))}><option value="">No material selected</option>{data.materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Amount used"><input type="number" min="0" className={fieldClass} value={makeForm.supplyQty} onChange={(event) => setMakeForm((form) => ({ ...form, supplyQty: event.target.value }))} placeholder="e.g. 10" /></Field></>}
          {shortage && <p className="rounded-lg bg-[#ffdad6] px-3 py-2 text-xs font-bold text-[#93000a] md:col-span-2">{shortage}</p>}
          {makeForm.quantityMade !== "" && !isValidCountableQuantity(Number(makeForm.quantityMade)) && <p className="text-xs font-bold text-[#93000a] md:col-span-2">Enter a whole number of products greater than 0.</p>}
          <div className="flex gap-2 md:col-span-2"><Button disabled={!makeForm.productChoice || !isValidCountableQuantity(Number(makeForm.quantityMade)) || (makeForm.productChoice === "custom" && !makeForm.customProductName.trim()) || Boolean(shortage)} onClick={saveMadeProduct}>Add Made Products</Button><Button variant="ghost" onClick={() => setShowForm(null)}>Cancel</Button></div>
        </div>}
        </div>
      </Panel>}

      <Panel className="mt-4 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#e3ebec] p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b6472]" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className={`${fieldClass} pl-9`} placeholder="Search inventory…" aria-label="Search inventory" /></div>
          <select value={filter} onChange={(event) => { setFilter(event.target.value as typeof filter); setPage(1); }} className={`${fieldClass} lg:w-40`} aria-label="Filter inventory"><option value="all">All stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
          <Button variant="ghost" onClick={() => downloadInventoryCsv(data)}><Download className="h-3.5 w-3.5" /> Export</Button>
          {missingSavedProducts.length > 0 && <Button variant="secondary" onClick={importSavedProducts}>Add saved products</Button>}
        </div>
        {visibleProducts.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] border-collapse text-left"><thead className="bg-[#f2fafb] text-[10px] font-bold uppercase tracking-[0.06em] text-[#5b6472]"><tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Stock status</th><th className="px-4 py-3 text-right">Selling price</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-[#e3ebec]">{visibleProducts.map((item) => editProductId === item.id ? <tr key={item.id}><td colSpan={5} className="p-4"><div className="grid gap-3 md:grid-cols-5"><Field label="Product name"><input className={fieldClass} value={editProductForm.name} onChange={(event) => setEditProductForm((form) => ({ ...form, name: event.target.value }))} /></Field><Field label="Made"><input type="number" className={fieldClass} value={editProductForm.quantityMade} onChange={(event) => setEditProductForm((form) => ({ ...form, quantityMade: event.target.value }))} /></Field><Field label="Cost / item"><MoneyInput value={editProductForm.costPerItem} onChange={(value) => setEditProductForm((form) => ({ ...form, costPerItem: value }))} /></Field><Field label="Sell price"><MoneyInput value={editProductForm.sellingPrice} onChange={(value) => setEditProductForm((form) => ({ ...form, sellingPrice: value }))} /></Field><Field label="Low stock warning"><input type="number" className={fieldClass} value={editProductForm.lowStockAt} onChange={(event) => setEditProductForm((form) => ({ ...form, lowStockAt: event.target.value }))} /></Field></div><div className="mt-3 flex gap-2"><Button onClick={() => saveProductEdit(item.id)}>Save changes</Button><Button variant="ghost" onClick={() => setEditProductId(null)}>Cancel</Button></div></td></tr> : <tr key={item.id} className="hover:bg-[#f2fafb]"><td className="px-4 py-3 text-sm font-bold">{item.name}</td><td className="px-4 py-3"><Status value={productStatus(item)} /></td><td className="px-4 py-3 text-right text-sm tabular-nums">{item.sellingPrice === "" ? "Not set" : money(item.sellingPrice)}</td><td className="px-4 py-3 text-right text-sm tabular-nums">{Math.max(0, item.quantityMade - item.quantitySold)}</td><td className="px-4 py-3"><div className="flex justify-end gap-1.5">{deleteId === item.id ? <DeleteConfirm onDelete={() => { tracker.deleteInventoryItem(item.id); setDeleteId(null); }} onCancel={() => setDeleteId(null)} /> : <><Button variant="ghost" ariaLabel={`Edit ${item.name}`} onClick={() => startProductEdit(item)}><Edit3 className="h-3.5 w-3.5" /></Button><Button variant="danger" ariaLabel={`Delete ${item.name}`} onClick={() => setDeleteId(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button></>}</div></td></tr>)}</tbody></table></div> : <div className="p-4"><EmptyState title={data.inventory.length ? "No products match" : "No products yet"} description={data.inventory.length ? "Try a different search or stock filter." : "Add a product, import a saved product, or record what you made."} action={!data.inventory.length ? <Button onClick={() => setShowForm("product")}>Add your first product</Button> : undefined} /></div>}
        <div className="flex items-center justify-between border-t border-[#e3ebec] px-4 py-3 text-xs text-[#5b6472]"><span>{filteredProducts.length ? `Showing ${(Math.min(page, pageCount) - 1) * 8 + 1}-${Math.min(Math.min(page, pageCount) * 8, filteredProducts.length)} of ${filteredProducts.length}` : "No items"}</span><div className="flex gap-1"><Button variant="ghost" ariaLabel="Previous inventory page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft className="h-3.5 w-3.5" /></Button><Button variant="ghost" ariaLabel="Next inventory page" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronRight className="h-3.5 w-3.5" /></Button></div></div>
      </Panel>

      <div className="mt-6 flex items-end justify-between"><div><h2 className="font-display text-xl font-bold">Raw materials & supplies</h2><p className="mt-1 text-sm text-[#5b6472]">Track the materials used for production.</p></div><Button variant="ghost" onClick={() => setShowForm("supplies")}><Plus className="h-3.5 w-3.5" /> Add supplies</Button></div>
      {data.materials.length ? <div className="mt-3 grid gap-3 lg:grid-cols-2">{data.materials.map((item) => editMaterialId === item.id ? <Panel key={item.id} className="p-4"><div className="grid gap-3 sm:grid-cols-2"><Field label="Material name"><input className={fieldClass} value={editMaterialForm.name} onChange={(event) => setEditMaterialForm((form) => ({ ...form, name: event.target.value }))} /></Field><Field label="Available"><input type="number" min="0" className={fieldClass} value={editMaterialForm.quantity} onChange={(event) => setEditMaterialForm((form) => ({ ...form, quantity: event.target.value }))} /></Field><Field label="Unit type"><input className={fieldClass} value={editMaterialForm.unitType} onChange={(event) => setEditMaterialForm((form) => ({ ...form, unitType: event.target.value }))} /></Field><Field label="Cost"><MoneyInput value={editMaterialForm.cost} onChange={(value) => setEditMaterialForm((form) => ({ ...form, cost: value }))} /></Field><Field label="Store"><input className={fieldClass} value={editMaterialForm.supplier} onChange={(event) => setEditMaterialForm((form) => ({ ...form, supplier: event.target.value }))} /></Field><Field label="Used for product"><select className={fieldClass} value={editMaterialForm.usedForProductId} onChange={(event) => setEditMaterialForm((form) => ({ ...form, usedForProductId: event.target.value }))}><option value="">Not linked</option>{data.inventory.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></Field><Field label="Low stock warning"><input type="number" min="0" className={fieldClass} value={editMaterialForm.lowStockAt} onChange={(event) => setEditMaterialForm((form) => ({ ...form, lowStockAt: event.target.value }))} /></Field></div><div className="mt-3 flex gap-2"><Button onClick={() => saveMaterialEdit(item.id)}>Save changes</Button><Button variant="ghost" onClick={() => setEditMaterialId(null)}>Cancel</Button></div></Panel> : <Panel key={item.id} className="p-4"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e4f5f6] text-[#17758a]"><Boxes className="h-4 w-4" /></span><div><p className="text-sm font-bold text-[#2b2b2b]">{item.name}</p><p className="mt-0.5 text-xs text-[#5b6472]">{item.quantityAvailable} {item.unitType} remaining</p>{item.usedForProductName && <p className="mt-1 text-[10px] text-[#5b6472]">Used for {item.usedForProductName}</p>}</div></div><Status value={materialStatus(item)} /></div><div className="mt-4 flex items-center justify-between border-t border-[#e3ebec] pt-3"><p className="text-xs text-[#5b6472]">{item.supplier || "No supplier recorded"}</p><div className="flex gap-1.5">{deleteMaterialId === item.id ? <DeleteConfirm onDelete={() => { tracker.deleteMaterialItem(item.id); setDeleteMaterialId(null); }} onCancel={() => setDeleteMaterialId(null)} /> : <><Button variant="ghost" ariaLabel={`Edit material ${item.name}`} onClick={() => startMaterialEdit(item)}><Edit3 className="h-3.5 w-3.5" /></Button><Button variant="danger" ariaLabel={`Delete material ${item.name}`} onClick={() => setDeleteMaterialId(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button></>}</div></div></Panel>)}</div> : <div className="mt-3"><EmptyState title="No materials yet" description="Buy supplies to track what you have available and automatically record the purchase as an expense." action={<Button onClick={() => setShowForm("supplies")}>Buy supplies</Button>} /></div>}
    </div>
  );
}

interface SaleFormState { date: string; productChoice: string; customProductName: string; quantity: string; price: string; buyer: string; note: string; allowOversell: boolean; }

function SalesTab({ focusRequest }: { focusRequest: boolean }) {
  const tracker = useTracker();
  const { data } = tracker;
  const productSelectRef = useRef<HTMLSelectElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<SaleFormState>({ date: today(), productChoice: "", customProductName: "", quantity: "1", price: "", buyer: "", note: "", allowOversell: false });
  const [showAll, setShowAll] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const focusForm = () => {
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    productSelectRef.current?.focus();
  };
  useEffect(() => { if (focusRequest) focusForm(); }, [focusRequest]);

  const selected = form.productChoice.startsWith("inv:") ? data.inventory.find((item) => item.id === form.productChoice.slice(4)) : null;
  const isOther = form.productChoice === "other";
  const quantity = Number(form.quantity);
  const price = Number(form.price);
  const remaining = selected ? selected.quantityMade - selected.quantitySold : null;
  const quantityError = selected && form.quantity !== "" && !isValidCountableQuantity(quantity) ? `Use a whole number of ${selected.name}.` : "";
  const oversell = selected && remaining !== null && quantity > remaining ? `Only ${Math.max(0, remaining)} ${selected.name} remain in stock.` : "";
  const revenue = data.sales.reduce((sum, sale) => sum + sale.quantity * sale.pricePerUnit, 0);
  const units = data.sales.reduce((sum, sale) => sum + sale.quantity, 0);
  const sortedSales = [...data.sales].sort((a, b) => b.date.localeCompare(a.date));
  const visibleSales = showAll ? sortedSales : sortedSales.slice(0, 5);
  const chartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const key = localDateString(date);
      return { date: key, label: new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date), revenue: data.sales.filter((sale) => sale.date === key).reduce((sum, sale) => sum + sale.quantity * sale.pricePerUnit, 0) };
    });
  }, [data.sales]);

  function chooseProduct(value: string) {
    const item = value.startsWith("inv:") ? data.inventory.find((candidate) => candidate.id === value.slice(4)) : null;
    setForm((current) => ({
      ...current,
      productChoice: value,
      customProductName: "",
      quantity: "1",
      price: item?.sellingPrice === "" || item?.sellingPrice === undefined ? "" : String(item.sellingPrice),
      allowOversell: false,
    }));
  }

  function saveSale() {
    if (!form.productChoice || (isOther && !form.customProductName.trim()) || quantity <= 0 || price <= 0 || quantityError || (oversell && !form.allowOversell)) return;
    tracker.addSale({ date: form.date || today(), productName: selected?.name ?? form.customProductName.trim(), savedProductId: selected?.savedProductId ?? null, inventoryItemId: selected?.id ?? null, quantity, pricePerUnit: price, buyer: form.buyer.trim() || undefined, note: form.note.trim(), allowOversell: form.allowOversell });
    setForm({ date: today(), productChoice: "", customProductName: "", quantity: "1", price: "", buyer: "", note: "", allowOversell: false });
  }

  return (
    <div className="launchpad-fade-in">
      <SectionHeader title="Sales" description="Record revenue and keep inventory quantities accurate." actions={<Button onClick={focusForm}><Plus className="h-3.5 w-3.5" /> Record a sale</Button>} />
      <div className="grid gap-3 sm:grid-cols-2"><StatCard label="Total revenue" value={data.sales.length ? money(revenue) : undefined} tone="coral" icon={<TrendingUp className="h-5 w-5" />} /><StatCard label="Units sold" value={data.sales.length ? String(units) : undefined} tone="sky" icon={<ShoppingBag className="h-5 w-5" />} /></div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <Panel className="p-5" ><div ref={formRef}><h2 className="font-display text-xl font-bold">Record a Sale</h2><p className="mt-1 text-xs text-[#5b6472]">Log one completed transaction.</p><div className="mt-5 grid gap-3 sm:grid-cols-2"><Field label="Date of sale"><input type="date" className={fieldClass} value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></Field><Field label="What did you sell?"><select ref={productSelectRef} className={fieldClass} value={form.productChoice} onChange={(event) => chooseProduct(event.target.value)}><option value="">Select product…</option>{data.inventory.map((item) => <option key={item.id} value={`inv:${item.id}`}>{item.name}</option>)}<option value="other">Another product or service</option></select></Field>{isOther && <Field label="Product name"><input className={fieldClass} value={form.customProductName} onChange={(event) => setForm((current) => ({ ...current, customProductName: event.target.value }))} placeholder="e.g. Custom order" /></Field>}<Field label="Quantity sold"><input type="number" min="1" step={selected ? "1" : "any"} className={fieldClass} value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value, allowOversell: false }))} placeholder="1" /></Field><Field label="Price per item"><MoneyInput value={form.price} onChange={(value) => setForm((current) => ({ ...current, price: value }))} /></Field><Field label="Buyer (optional)"><input className={fieldClass} value={form.buyer} onChange={(event) => setForm((current) => ({ ...current, buyer: event.target.value }))} placeholder="e.g. Customer or market" /></Field><Field label="Note (optional)"><input className={fieldClass} value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} placeholder="e.g. Sold at the school fair" /></Field></div>{quantityError && <p className="mt-3 rounded-lg bg-[#ffdad6] px-3 py-2 text-xs font-bold text-[#93000a]">{quantityError}</p>}{oversell && !quantityError && <div className="mt-3 rounded-lg bg-[#fff3ed] px-3 py-2 text-xs text-[#842500]"><p className="font-bold">{oversell}</p><label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={form.allowOversell} onChange={(event) => setForm((current) => ({ ...current, allowOversell: event.target.checked }))} /> Record anyway</label></div>}<div className="mt-4"><Button disabled={!form.productChoice || (isOther && !form.customProductName.trim()) || quantity <= 0 || price <= 0 || Boolean(quantityError) || Boolean(oversell && !form.allowOversell)} onClick={saveSale}>Save Sale</Button></div></div></Panel>
        <Panel className="overflow-hidden"><div className="flex items-center justify-between border-b border-[#e3ebec] px-5 py-4"><div><h2 className="font-display text-xl font-bold">Recent history</h2><p className="mt-1 text-xs text-[#5b6472]">Your latest completed sales.</p></div>{data.sales.length > 5 && <button type="button" onClick={() => setShowAll((value) => !value)} className="text-xs font-bold text-[#17758a] hover:underline">{showAll ? "Show recent" : "View all"}</button>}</div>{visibleSales.length ? <div className="divide-y divide-[#e3ebec]">{visibleSales.map((sale) => <div key={sale.id} className="flex items-center gap-3 px-5 py-3"><span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[#e4f5f6] text-[#17758a]"><ShoppingBag className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{sale.productName}</p><p className="text-xs text-[#5b6472]">{shortDate(sale.date)} · {sale.quantity} unit{sale.quantity === 1 ? "" : "s"}</p></div><p className="text-xs font-bold tabular-nums text-[#c6440f]">{money(sale.quantity * sale.pricePerUnit)}</p>{deleteId === sale.id ? <DeleteConfirm onDelete={() => { tracker.deleteSale(sale.id); setDeleteId(null); }} onCancel={() => setDeleteId(null)} /> : <Button variant="danger" ariaLabel={`Delete sale of ${sale.productName}`} onClick={() => setDeleteId(sale.id)}><Trash2 className="h-3.5 w-3.5" /></Button>}</div>)}</div> : <div className="p-5"><EmptyState title="No sales yet" description="Use the sale form to record your first completed transaction." /></div>}</Panel>
      </div>
      <Panel className="mt-4 p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="font-display text-lg font-bold text-[#0f5566]">Sales over the last seven days</h2><p className="mt-1 text-xs text-[#5b6472]">Only recorded sales are included.</p></div>{data.sales.length > 0 && <p className="text-sm font-bold text-[#2b2b2b]">Average transaction: {money(revenue / data.sales.length)}</p>}</div>{data.sales.length > 0 ? <ChartContainer config={salesChartConfig} className="mt-5 h-44 min-w-0" aria-label="Seven day sales chart"><RechartsBarChart data={chartData}><XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={11} /><Bar dataKey="revenue" fill="#f46c3e" radius={[5, 5, 0, 0]} /></RechartsBarChart></ChartContainer> : <div className="mt-4"><EmptyState title="No chart data yet" description="The chart will update after you record dated sales." /></div>}</Panel>
    </div>
  );
}

interface ExpenseFormState { date: string; name: string; amount: string; category: ExpenseCategory; note: string; }
const EXPENSE_CATEGORIES: ExpenseCategory[] = ["Materials", "Packaging", "Booth Fee", "Marketing", "Tools", "Other"];

function ExpensesTab() {
  const tracker = useTracker();
  const { data } = tracker;
  const [form, setForm] = useState<ExpenseFormState>({ date: today(), name: "", amount: "", category: "Materials", note: "" });
  const [showAll, setShowAll] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ExpenseFormState>({ date: "", name: "", amount: "", category: "Materials", note: "" });
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const amount = Number(form.amount);
  const canSave = form.name.trim().length > 0 && isValidExpenseAmount(amount);
  const sorted = [...data.expenses].sort((a, b) => b.date.localeCompare(a.date));
  const visible = showAll ? sorted : sorted.slice(0, 6);
  const total = data.expenses.reduce((sum, expense) => sum + expense.amount, 0);

  function saveExpense() {
    if (!canSave) return;
    tracker.addExpense({ date: form.date || today(), name: form.name.trim(), amount, category: form.category, note: form.note.trim() });
    setForm({ date: today(), name: "", amount: "", category: "Materials", note: "" });
  }

  function startEdit(expense: TrackerData["expenses"][number]) {
    setEditId(expense.id);
    setEditForm({ date: expense.date, name: expense.name, amount: String(expense.amount), category: expense.category, note: expense.note });
  }

  function saveEdit(id: string) {
    const nextAmount = Number(editForm.amount);
    if (!editForm.name.trim() || !isValidExpenseAmount(nextAmount)) return;
    tracker.updateExpense(id, { date: editForm.date, name: editForm.name.trim(), amount: nextAmount, category: editForm.category, note: editForm.note.trim() });
    setEditId(null);
  }

  return (
    <div className="launchpad-fade-in">
      <SectionHeader title="Expenses" description="Track every business cost so your profit stays accurate." />
      <div className="grid gap-3 sm:grid-cols-2"><StatCard label="Total spent" value={data.expenses.length ? money(total) : undefined} tone="coral" /><StatCard label="Expense count" value={data.expenses.length ? String(data.expenses.length) : undefined} tone="sky" /></div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <Panel className="p-5"><h2 className="font-display text-xl font-bold">Add new expense</h2><div className="mt-5 grid gap-3 sm:grid-cols-2"><Field label="Date"><input type="date" className={fieldClass} value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></Field><Field label="Amount spent"><MoneyInput value={form.amount} onChange={(value) => setForm((current) => ({ ...current, amount: value }))} /></Field><Field label="What was it for?"><input className={fieldClass} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Beads for bracelets" /></Field><Field label="Category"><select className={fieldClass} value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as ExpenseCategory }))}>{EXPENSE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field><div className="sm:col-span-2"><Field label="Note (optional)"><textarea rows={3} className={`${fieldClass} py-2.5`} value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} placeholder="Any extra details" /></Field></div></div>{form.amount !== "" && !isValidExpenseAmount(amount) && <p className="mt-3 text-xs font-bold text-[#93000a]">Enter an amount greater than 0.</p>}<div className="mt-4"><Button disabled={!canSave} onClick={saveExpense}>Save expense</Button></div></Panel>
        <Panel className="overflow-hidden"><div className="flex items-center justify-between border-b border-[#e3ebec] px-5 py-4"><h2 className="font-display text-xl font-bold">Recent expenses</h2>{data.expenses.length > 6 && <button type="button" onClick={() => setShowAll((value) => !value)} className="text-xs font-bold text-[#17758a] hover:underline">{showAll ? "Show recent" : "View all"}</button>}</div>{visible.length ? <div className="divide-y divide-[#e3ebec]">{visible.map((expense) => editId === expense.id ? <div key={expense.id} className="p-4"><div className="grid gap-3 sm:grid-cols-2"><Field label="Date"><input type="date" className={fieldClass} value={editForm.date} onChange={(event) => setEditForm((current) => ({ ...current, date: event.target.value }))} /></Field><Field label="Amount"><MoneyInput value={editForm.amount} onChange={(value) => setEditForm((current) => ({ ...current, amount: value }))} /></Field><Field label="Description"><input className={fieldClass} value={editForm.name} onChange={(event) => setEditForm((current) => ({ ...current, name: event.target.value }))} /></Field><Field label="Category"><select className={fieldClass} value={editForm.category} onChange={(event) => setEditForm((current) => ({ ...current, category: event.target.value as ExpenseCategory }))}>{EXPENSE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field></div><div className="mt-3 flex gap-2"><Button onClick={() => saveEdit(expense.id)}>Save changes</Button><Button variant="ghost" onClick={() => setEditId(null)}>Cancel</Button></div></div> : <div key={expense.id} className="flex items-center gap-3 px-5 py-3.5"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e4f5f6] text-[#17758a]"><Receipt className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{expense.name}</p><p className="text-xs text-[#5b6472]">{expense.category} · {shortDate(expense.date)}</p></div><p className="text-xs font-bold tabular-nums text-[#c6440f]">−{money(expense.amount)}</p>{deleteId === expense.id ? <DeleteConfirm onDelete={() => { tracker.deleteExpense(expense.id); setDeleteId(null); }} onCancel={() => setDeleteId(null)} /> : <><Button variant="ghost" ariaLabel={`Edit expense ${expense.name}`} onClick={() => startEdit(expense)}><Edit3 className="h-3.5 w-3.5" /></Button><Button variant="danger" ariaLabel={`Delete expense ${expense.name}`} onClick={() => setDeleteId(expense.id)}><Trash2 className="h-3.5 w-3.5" /></Button></>}</div>)}</div> : <div className="p-5"><EmptyState title="No expenses yet" description="Use the form to record your first business purchase." /></div>}</Panel>
      </div>
    </div>
  );
}

interface GoalFormState { name: string; type: GoalType; target: string; unitLabel: string; deadline: string; }
const emptyGoalForm = (): GoalFormState => ({ name: "", type: "money", target: "", unitLabel: "", deadline: "" });

function CustomGoalUpdater({ goal, onUpdate }: { goal: GoalRecord; onUpdate: (value: number) => void }) {
  const [value, setValue] = useState(String(goal.currentValue ?? 0));
  return <div className="mt-4 flex items-end gap-2"><div className="flex-1"><Field label={`Current ${goal.unitLabel || "progress"} for ${goal.name}`}><input type="number" min="0" className={fieldClass} value={value} onChange={(event) => setValue(event.target.value)} /></Field></div><Button onClick={() => onUpdate(Math.max(0, Number(value) || 0))}>Update</Button></div>;
}

function GoalsTab() {
  const tracker = useTracker();
  const { data } = tracker;
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<GoalFormState>(emptyGoalForm());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const target = Number(form.target);
  const targetValid = form.target.trim() !== "" && Number.isFinite(target) && target > 0;
  const unitValid = form.type !== "custom" || form.unitLabel.trim() !== "";
  const goalsWithProgress = data.goals.map((goal) => ({ goal, progress: goalProgress(goal, data), past: goalProgress(goal, data) >= 100 || Boolean(goal.deadline && goal.deadline < today()) }));
  const active = goalsWithProgress.filter((item) => !item.past);
  const past = goalsWithProgress.filter((item) => item.past);
  const visible = showPast ? past : active;
  const average = data.goals.length ? Math.round(goalsWithProgress.reduce((sum, item) => sum + item.progress, 0) / data.goals.length) : 0;
  const near = active.filter((item) => item.progress >= 75).length;

  function saveGoal() {
    if (!form.name.trim() || !targetValid || !unitValid) { setShowErrors(true); return; }
    const payload = { name: form.name.trim(), type: form.type, target, deadline: form.deadline, ...(form.type === "custom" ? { unitLabel: form.unitLabel.trim(), currentValue: editingId ? data.goals.find((goal) => goal.id === editingId)?.currentValue ?? 0 : 0 } : {}) };
    if (editingId) tracker.updateGoal(editingId, payload); else tracker.addGoal(payload);
    setForm(emptyGoalForm());
    setEditingId(null);
    setShowErrors(false);
    setShowForm(false);
  }

  function startEdit(goal: GoalRecord) {
    setEditingId(goal.id);
    setForm({ name: goal.name, type: goal.type, target: goal.target === "" ? "" : String(goal.target), unitLabel: goal.unitLabel ?? "", deadline: goal.deadline });
    setShowForm(true);
  }

  async function shareProgress() {
    const summary = `I’m tracking ${active.length} active business goal${active.length === 1 ? "" : "s"} in LaunchPad. My average progress is ${average}%.`;
    const share = (navigator as Navigator & { share?: (data: ShareData) => Promise<void> }).share;
    try {
      if (share) {
        await share.call(navigator, { title: "My LaunchPad goals", text: summary });
        setNotice("Progress shared.");
      } else {
        await navigator.clipboard.writeText(summary);
        setNotice("Progress copied to your clipboard.");
      }
    } catch {
      setNotice("Sharing was cancelled.");
    }
  }

  return (
    <div className="launchpad-fade-in">
      <SectionHeader title="Business goals" description="Track revenue, unit, and custom targets using the activity you record." actions={<Button onClick={() => { setEditingId(null); setForm(emptyGoalForm()); setShowForm(true); }}><Plus className="h-3.5 w-3.5" /> Add goal</Button>} />
      <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Active goals" value={data.goals.length ? String(active.length).padStart(2, "0") : undefined} tone="sky" /><StatCard label="Average progress" value={data.goals.length ? `${average}%` : undefined} tone="coral" /><StatCard label="Near completion" value={data.goals.length ? String(near).padStart(2, "0") : undefined} /></div>
        {showForm && <Panel className="mt-4 p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-bold">{editingId ? "Edit goal" : "Set a new goal"}</h2><button type="button" onClick={() => setShowForm(false)} aria-label="Close goal form" className="rounded-md p-1.5 text-[#5b6472] hover:bg-[#f2fafb]"><X className="h-4 w-4" /></button></div><div className="grid gap-3 md:grid-cols-2"><Field label="Goal name *"><input className={fieldClass} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder='e.g. "Save up $100" or "Sell 50 bracelets"' aria-invalid={showErrors && !form.name.trim()} />{showErrors && !form.name.trim() && <p className="mt-1 text-xs font-bold text-[#93000a]">Give your goal a name.</p>}</Field><Field label="What type of goal?"><select className={fieldClass} value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as GoalType }))}><option value="money">Money - track total revenue</option><option value="units">Units sold - track items</option><option value="custom">Custom - track manually</option></select></Field>{form.type === "custom" && <Field label="What are you counting? (unit name) *"><input className={fieldClass} value={form.unitLabel} onChange={(event) => setForm((current) => ({ ...current, unitLabel: event.target.value }))} placeholder="e.g. followers, flyers, sign-ups" aria-invalid={showErrors && !unitValid} />{showErrors && !unitValid && <p className="mt-1 text-xs font-bold text-[#93000a]">Name what this goal counts.</p>}</Field>}<Field label={form.type === "money" ? "Target amount ($) *" : form.type === "units" ? "Target number of units *" : "Target number *"}>{form.type === "money" ? <MoneyInput value={form.target} onChange={(value) => setForm((current) => ({ ...current, target: value }))} placeholder="100.00" /> : <input type="number" min="1" className={fieldClass} value={form.target} onChange={(event) => setForm((current) => ({ ...current, target: event.target.value }))} placeholder="e.g. 50" />}{showErrors && !targetValid && <p className="mt-1 text-xs font-bold text-[#93000a]">Enter a target greater than 0.</p>}</Field><Field label="Target date (optional)"><input type="date" className={fieldClass} value={form.deadline} onChange={(event) => setForm((current) => ({ ...current, deadline: event.target.value }))} /></Field><div className="flex gap-2 md:col-span-2"><Button onClick={saveGoal}>{editingId ? "Save changes" : "Save goal"}</Button><Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button></div></div></Panel>}
      {data.goals.length > 0 && <div className="mt-5 flex items-center justify-between"><div className="flex gap-2"><Button variant={showPast ? "ghost" : "secondary"} onClick={() => setShowPast(false)}>Active</Button><Button variant={showPast ? "secondary" : "ghost"} onClick={() => setShowPast(true)}><History className="h-3.5 w-3.5" /> Past goals</Button></div><Button variant="ghost" onClick={() => void shareProgress()}><Share2 className="h-3.5 w-3.5" /> Share progress</Button></div>}
      {notice && <p role="status" className="mt-3 rounded-lg bg-[#e4f5f6] px-3 py-2 text-xs font-bold text-[#0f5566]">{notice}</p>}
      {visible.length ? <div className="mt-4 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">{visible.map(({ goal, progress }) => {
        const totalRevenue = data.sales.reduce((sum, sale) => sum + sale.quantity * sale.pricePerUnit, 0);
        const totalUnits = data.sales.reduce((sum, sale) => sum + sale.quantity, 0);
        const current = goal.type === "money" ? totalRevenue : goal.type === "units" ? totalUnits : goal.currentValue ?? 0;
        return <Panel key={goal.id} className={`p-5 ${progress >= 100 ? "bg-[#fff3ed]" : ""}`}><div className="flex items-start justify-between gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e4f5f6] text-[#17758a]"><Flag className="h-4 w-4" /></span><div className="flex gap-1.5">{deleteId === goal.id ? <DeleteConfirm onDelete={() => { tracker.deleteGoal(goal.id); setDeleteId(null); }} onCancel={() => setDeleteId(null)} /> : <><Button variant="ghost" ariaLabel={`Edit goal ${goal.name}`} onClick={() => startEdit(goal)}><Edit3 className="h-3.5 w-3.5" /></Button><Button variant="danger" ariaLabel={`Delete goal ${goal.name}`} onClick={() => setDeleteId(goal.id)}><Trash2 className="h-3.5 w-3.5" /></Button></>}</div></div><p className="mt-4 text-sm font-bold text-[#2b2b2b]">{goal.name}</p><p className="mt-1 text-xs text-[#5b6472]">{goal.type === "money" ? `${money(Number(current))} of ${money(Number(goal.target) || 0)}` : `${current} of ${Number(goal.target) || 0} ${goal.type === "units" ? "units" : goal.unitLabel || "progress"}`}{goal.deadline ? ` · ${shortDate(goal.deadline)}` : ""}</p><div className="mt-4 flex items-center justify-between"><span className="text-[10px] font-bold text-[#17758a]">{progress >= 100 ? "Completed" : progress >= 75 ? "Almost there" : progress > 0 ? "In progress" : "Not started"}</span><span className="text-xs font-bold text-[#c6440f]">{progress}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e3ebec]"><div className="h-full rounded-full bg-[#c6440f] transition-all" style={{ width: `${progress}%` }} /></div>{goal.type === "custom" && <CustomGoalUpdater goal={goal} onUpdate={(currentValue) => tracker.updateGoal(goal.id, { currentValue })} />}</Panel>;
      })}</div> : <div className="mt-4"><EmptyState title={data.goals.length ? (showPast ? "No past goals" : "No active goals") : "No goals yet"} description={data.goals.length ? "Switch views to see your other goals." : "Set a target for revenue, units sold, or something you want to track manually."} action={!data.goals.length ? <Button onClick={() => setShowForm(true)}>Set your first goal</Button> : undefined} /></div>}
      {past.length > 0 && <div className="mt-6 rounded-xl bg-[#0f5566] p-6 text-white"><p className="font-display text-2xl font-bold">“Success is a series of small wins.”</p><p className="mt-2 text-sm text-white/75">You’ve completed {past.filter((item) => item.progress >= 100).length} goal{past.filter((item) => item.progress >= 100).length === 1 ? "" : "s"}. Keep recording the work that moves the next one forward.</p><div className="mt-4 flex gap-2"><Button variant="ghost" onClick={() => setShowPast(true)}>Review past goals</Button><Button variant="secondary" onClick={() => void shareProgress()}><Share2 className="h-3.5 w-3.5" /> Share progress</Button></div></div>}
    </div>
  );
}

export default function StitchTrackerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab: TabKey = TABS.some((tab) => tab.key === requestedTab) ? requestedTab as TabKey : "overview";
  const focusSale = searchParams.get("action") === "new-sale";
  const sampleLoaded = searchParams.get("sample") === "loaded";
  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistantTriggerRef = useRef<HTMLButtonElement>(null);
  const accountLabel = auth.isPermanent && auth.session?.user.email ? auth.session.user.email : "Guest";
  const openSettings = () => navigate("/settings", { state: { returnTo: `${location.pathname}${location.search}`, returnLabel: "Track My Business" } });

  function setTab(tab: TabKey, action?: string) {
    const next: Record<string, string> = { tab };
    if (action) next.action = action;
    setSearchParams(next);
  }

  return (
    <div className="min-h-[100dvh] bg-[#f2fafb] text-[#2b2b2b]">
      <header className="sticky top-0 z-40 flex h-16 items-center border-b border-[#e3ebec] bg-[#f2fafb]/95 backdrop-blur">
        <button type="button" onClick={() => navigate("/")} className="flex h-full min-w-0 shrink items-center whitespace-nowrap px-4 text-left font-display text-base font-bold text-[#c6440f] md:w-52 md:flex-none md:border-r md:border-[#e3ebec] md:px-5">LaunchPad</button>
        <nav className="ml-auto flex min-w-0 items-center gap-1 px-2 text-xs font-semibold sm:gap-2 sm:px-5" aria-label="Business links">
          <button type="button" onClick={() => navigate("/results")} className="hidden rounded-lg px-3 py-2 text-[#3a3b45] hover:bg-[#f2fafb] sm:block">Results</button>
          {auth.availability !== "local-only" && !auth.isPermanent && <button type="button" onClick={openSettings} className="min-h-11 shrink-0 whitespace-nowrap rounded-lg bg-[#c6440f] px-3 font-bold text-white transition hover:bg-[#9c3208]">Log in</button>}
          <SaveStatus className="flex min-h-8 items-center" />
          <button type="button" onClick={openSettings} aria-label="Account settings" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#3a3b45] hover:bg-[#f2fafb]"><Settings className="h-4 w-4" /></button>
        </nav>
      </header>

      <div className="flex">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-52 flex-none flex-col border-r border-[#e3ebec] bg-[#f2fafb] p-3 md:flex">
          <div className="px-2 pb-4 pt-2"><p className="font-display text-lg font-bold leading-tight">Track My<br />Business</p><p className="mt-1 text-[10px] font-semibold text-[#5b6472]">Dashboard</p></div>
          <nav className="space-y-1" aria-label="Business tracker sections">{TABS.map((tab) => { const Icon = tab.icon; const selected = tab.key === activeTab; return <button key={tab.key} type="button" onClick={() => setTab(tab.key)} aria-current={selected ? "page" : undefined} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-bold transition ${selected ? "bg-[#5ac8db] text-[#0f5566]" : "text-[#3a3b45] hover:bg-white"}`}><Icon className="h-4 w-4" />{tab.label}</button>; })}</nav>
          <div className="mt-auto border-t border-[#e3ebec] pt-3"><button type="button" onClick={openSettings} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white"><span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[#ffe7dc] text-[#c6440f]"><UserRound className="h-4 w-4" /></span><span className="min-w-0"><span className="block truncate text-[11px] font-bold">{accountLabel}</span><span className="block text-[9px] text-[#5b6472]">{auth.isPermanent ? "Synced account" : "Saving locally"}</span></span></button></div>
        </aside>

        <main id="main-content" className="assistant-clearance min-w-0 flex-1 px-4 pb-32 pt-6 transition-[padding] sm:px-6 lg:px-8 md:pb-28"><div className="mx-auto max-w-[1180px]">
          {sampleLoaded && <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#cdeef4] bg-[#e4f5f6] px-4 py-3 text-sm font-bold text-[#0f5566]" role="status"><span className="flex items-center gap-2"><Check className="h-4 w-4" /> Sample business loaded without replacing your other records.</span><button type="button" onClick={() => setTab(activeTab)} aria-label="Dismiss sample notice"><X className="h-4 w-4" /></button></div>}
          {activeTab === "overview" && <OverviewTab onNewSale={() => setTab("sales", "new-sale")} />}
          {activeTab === "products" && <ProductsTab />}
          {activeTab === "inventory" && <InventoryTab />}
          {activeTab === "sales" && <SalesTab focusRequest={focusSale} />}
          {activeTab === "expenses" && <ExpensesTab />}
          {activeTab === "goals" && <GoalsTab />}
        </div></main>
      </div>

      <nav className="tracker-mobile-nav fixed inset-x-0 bottom-0 z-40 flex overflow-hidden border-t border-[#e3ebec] bg-[#f2fafb]/95 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur md:hidden" aria-label="Mobile business tracker sections">
        {TABS.map((tab) => { const Icon = tab.icon; const selected = tab.key === activeTab; return <button key={tab.key} type="button" onClick={() => setTab(tab.key)} aria-current={selected ? "page" : undefined} className={`flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[8px] font-bold min-[360px]:text-[9px] ${selected ? "bg-[#e4f5f6] text-[#0f5566]" : "text-[#5b6472]"}`}><Icon className="h-4 w-4" />{tab.label}</button>; })}
        <button ref={assistantTriggerRef} type="button" onClick={() => setAssistantOpen((value) => !value)} aria-expanded={assistantOpen} aria-controls="tracker-assistant-panel" className={`flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[8px] font-bold min-[360px]:text-[9px] ${assistantOpen ? "bg-[#2f3045] text-[#5ac8db]" : "text-[#5b6472]"}`}><MessageCircle className="h-4 w-4" />Helper</button>
      </nav>
      <TrackerAssistant open={assistantOpen} onOpenChange={setAssistantOpen} />
    </div>
  );
}
