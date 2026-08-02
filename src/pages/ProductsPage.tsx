import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Edit3, Eye, PackagePlus, Plus, Trash2 } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { unitsText } from "@/lib/format";
import {
  deleteSavedProduct,
  duplicateSavedProduct,
  getSavedProductStatus,
  hasMeaningfulProductData,
  readSavedProducts,
  saveCurrentProduct,
  type SavedProduct,
} from "@/lib/saved-products";
import logo from "../../logo.png";
import { subscribeToSavedProductCache } from "@/lib/supabase/product-repository";

function money(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function fmtDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function statusClasses(status: ReturnType<typeof getSavedProductStatus>): string {
  if (status === "Profitable") return "bg-success text-white";
  if (status === "Needs work") return "bg-coral text-white";
  return "bg-sky text-white";
}

function ProductCard({
  product,
  onOpen,
  onDuplicate,
  onDelete,
  onResults,
}: {
  product: SavedProduct;
  onOpen: (product: SavedProduct) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onResults: (product: SavedProduct) => void;
}) {
  const status = getSavedProductStatus(product);
  const description = product.productInfo.productDescription.trim() || "No description added yet.";
  const canViewResults = product.summary.sellingPrice > 0 && Number(product.pricing.unitsPerMonth) > 0;

  return (
    <article className="rounded-2xl border border-sky-soft bg-white px-5 py-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold leading-tight text-ink">
              {product.productInfo.productName || "Untitled product"}
            </h2>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${statusClasses(status)}`}>
              {status}
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>
          <p className="mt-2 text-xs font-semibold text-muted-soft">Last updated {fmtDate(product.updatedAt)}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-aqua px-3 py-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-deep">Price</p>
          <p className="mt-1 text-lg font-extrabold text-ink">{money(product.summary.sellingPrice)}</p>
        </div>
        <div className="rounded-xl bg-[#F3F8F4] px-3 py-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-success">Profit/unit</p>
          <p className="mt-1 text-lg font-extrabold text-ink">{money(product.summary.profitPerUnit)}</p>
        </div>
        <div className="rounded-xl bg-coral-softer px-3 py-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-ink">Monthly profit</p>
          <p className="mt-1 text-lg font-extrabold text-ink">{money(product.summary.monthlyProfit)}</p>
        </div>
        <div className="rounded-xl bg-aqua-faint px-3 py-3">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Break-even</p>
          <p className="mt-1 text-lg font-extrabold text-ink">
            {product.summary.breakEvenUnits === null ? "Not yet" : unitsText(product.summary.breakEvenUnits)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="inline-flex items-center gap-2 rounded-xl bg-coral-dark px-4 py-2 text-sm font-bold text-white transition hover:bg-coral-deeper"
        >
          <Edit3 className="h-4 w-4" />
          Open / Edit
        </button>
        <button
          type="button"
          onClick={() => onDuplicate(product.id)}
          className="inline-flex items-center gap-2 rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white transition hover:bg-coral-deeper"
        >
          <Copy className="h-4 w-4" />
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => onDelete(product.id)}
          className="inline-flex items-center gap-2 rounded-xl bg-danger px-4 py-2 text-sm font-bold text-white transition hover:bg-red-600"
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
        {canViewResults && (
          <button
            type="button"
            onClick={() => onResults(product)}
            className="inline-flex items-center gap-2 rounded-xl bg-sky px-4 py-2 text-sm font-bold text-white transition hover:bg-[#0F5566]"
          >
            <Eye className="h-4 w-4" />
            View Results
          </button>
        )}
      </div>
    </article>
  );
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const { state, loadSavedProduct, setActiveSavedProductId } = useAppState();
  const [products, setProducts] = useState<SavedProduct[]>(() => readSavedProducts());
  const productCountLabel = useMemo(() => {
    if (products.length === 1) return "1 saved product";
    return `${products.length} saved products`;
  }, [products.length]);

  const refreshProducts = () => setProducts(readSavedProducts());

  useEffect(() => subscribeToSavedProductCache(refreshProducts), []);

  const handleAddAnother = () => {
    const saved = saveCurrentProduct(state, { existingId: state.activeSavedProductId });
    if (saved) setActiveSavedProductId(saved.id);
    refreshProducts();
    navigate("/create");
  };

  const handleOpen = (product: SavedProduct) => {
    loadSavedProduct(product);
    navigate("/setup");
  };

  const handleResults = (product: SavedProduct) => {
    loadSavedProduct(product);
    navigate("/results");
  };

  const handleDuplicate = (id: string) => {
    duplicateSavedProduct(id);
    refreshProducts();
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Delete this product? This cannot be undone.")) return;
    const nextProducts = deleteSavedProduct(id);
    if (state.activeSavedProductId === id) setActiveSavedProductId(null);
    setProducts(nextProducts);
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/");
  };

  return (
    <div
      className="min-h-screen priceit-fade-in"
      style={{ background: "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)" }}
    >
      <header className="sticky top-0 z-20 flex items-center border-b border-sky-soft bg-white px-4 py-4 shadow-sm">
        <button
          type="button"
          onClick={handleBack}
          className="min-w-[86px] rounded-xl bg-coral-dark px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-coral"
        >
          Back
        </button>
        <div className="flex flex-1 justify-center">
          <img src={logo} alt="LaunchPad logo" className="h-12 w-auto" />
        </div>
        <button
          type="button"
          onClick={handleAddAnother}
          className="inline-flex min-w-[86px] items-center justify-end gap-1 rounded-xl bg-coral px-3 py-2 text-sm font-bold text-white transition hover:bg-coral-deeper"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </header>

      <main id="main-content" className="px-4 py-6">
        <div className="mx-auto w-full max-w-5xl">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-deep">My Business</p>
              <h1 className="mt-1 text-3xl font-extrabold leading-tight text-ink">My Products</h1>
              <p className="mt-1 text-sm font-semibold text-muted">{productCountLabel}</p>
            </div>
            <button
              type="button"
              onClick={handleAddAnother}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-coral-dark px-4 py-2.5 text-sm font-bold text-white transition hover:bg-coral"
            >
              <PackagePlus className="h-4 w-4" />
              Add Another Product
            </button>
          </div>

          {products.length === 0 ? (
            <section className="rounded-3xl border-2 border-dashed border-sky-soft bg-white px-5 py-12 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-aqua text-sky-deep">
                <PackagePlus className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-extrabold text-ink">You have not saved any products yet.</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                Create your first product to start building your business.
              </p>
              <button
                type="button"
                onClick={() => navigate(hasMeaningfulProductData(state) ? "/results" : "/create")}
                className="mt-5 rounded-xl bg-coral-dark px-5 py-2.5 text-sm font-bold text-white transition hover:bg-coral"
              >
                Create Product
              </button>
            </section>
          ) : (
            <div className="grid gap-4">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onOpen={handleOpen}
                  onDuplicate={handleDuplicate}
                  onDelete={handleDelete}
                  onResults={handleResults}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
