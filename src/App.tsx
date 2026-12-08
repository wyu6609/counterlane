import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CreditCard,
  LayoutGrid,
  Leaf,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Minus,
  Package,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sprout,
  Store,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  Barcode,
  Dialog,
  freshProduct,
  Logo,
  ProductArt,
  ProductEditor,
  Scanner,
} from "./components";
import {
  archiveProduct,
  configured,
  sitesMode,
  privateAppUrl,
  createShop,
  fetchShop,
  importProducts,
  readDemo,
  recordSale,
  redirectUrl,
  resetDemo,
  saveDemo,
  storeProduct,
  supabase,
  updateMerchant,
} from "./backend";
import {
  buildSale,
  categories,
  lineTotal,
  money,
  quantityText,
  uuid,
  validateImport,
  weight,
} from "./domain";
import type { CartLine, Merchant, Product, Sale, ShopData } from "./domain";
import { privateApi } from "./private-api";

type Identity = { user: { id: string; email?: string } };

type Page = "register" | "catalog" | "sales" | "settings";
const pages: { key: Page; label: string; icon: typeof Store }[] = [
  { key: "register", label: "Register", icon: LayoutGrid },
  { key: "catalog", label: "Catalog", icon: Package },
  { key: "sales", label: "Sales history", icon: ReceiptText },
  { key: "settings", label: "Store settings", icon: Settings2 },
];
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";
const isToday = (date: string) =>
  new Date(date).toDateString() === new Date().toDateString();
function download(name: string, content: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csv = (v: unknown) => {
  let text = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
};

export default function App() {
  const [session, setSession] = useState<Identity | null>(null),
    [authLoading, setAuthLoading] = useState(Boolean(supabase) || sitesMode),
    [recovery, setRecovery] = useState(false);
  const [demo, setDemo] = useState(false),
    [shop, setShop] = useState<ShopData | null>(null),
    [loading, setLoading] = useState(false),
    [loadError, setLoadError] = useState("");
  const [page, setPage] = useState<Page>(
    (["register", "catalog", "sales", "settings"].includes(
      location.hash.slice(2),
    )
      ? location.hash.slice(2)
      : "register") as Page,
  );
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("All products"),
    [sort, setSort] = useState("featured"),
    [cart, setCart] = useState<CartLine[]>([]);
  const [scanner, setScanner] = useState(false),
    [editing, setEditing] = useState<Product | null>(null),
    [weighing, setWeighing] = useState<Product | null>(null),
    [labels, setLabels] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null),
    [checkout, setCheckout] = useState(false),
    [receipt, setReceipt] = useState<Sale | null>(null),
    [help, setHelp] = useState(false),
    [cartOpen, setCartOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [toast, setToast] = useState(""),
    [notice, setNotice] = useState(""),
    [orderNote, setOrderNote] = useState("");
  const orderId = useRef(uuid()),
    operation = useRef(false),
    loadSequence = useRef(0);
  const cartElement = useRef<HTMLElement>(null);
  const userId = session?.user.id;
  useEffect(() => {
    const onHash = () => {
      const p = location.hash.slice(2);
      if (pages.some((x) => x.key === p)) {
        setPage(p as Page);
        setSearch("");
        setCategory("All products");
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (sitesMode) {
      let alive = true;
      privateApi<Identity>("/api/me")
        .then((identity) => {
          if (alive) setSession(identity);
        })
        .catch((e) => {
          if (alive) setNotice(errorText(e));
        })
        .finally(() => {
          if (alive) setAuthLoading(false);
        });
      return () => {
        alive = false;
      };
    }
    if (!supabase) return;
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive) {
          if (error) setNotice(error.message);
          setSession(data.session);
          setAuthLoading(false);
        }
      })
      .catch((e) => {
        if (alive) {
          setNotice(errorText(e));
          setAuthLoading(false);
        }
      });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!cartOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = cartElement.current;
    panel
      ?.querySelector<HTMLButtonElement>('button[aria-label="Close order"]')
      ?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setCartOpen(false);
      }
      if (event.key !== "Tab" || !panel) return;
      const controls = [
        ...panel.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), textarea, select, a[href]",
        ),
      ].filter((el) => el.getClientRects().length);
      const first = controls[0],
        last = controls.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !panel.contains(document.activeElement))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !panel.contains(document.activeElement))
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      if (previous?.isConnected) previous.focus();
    };
  }, [cartOpen]);
  const reload = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadError("");
    try {
      const next = demo ? readDemo() : userId ? await fetchShop(userId) : null;
      if (sequence === loadSequence.current) setShop(next);
    } catch (e) {
      if (sequence === loadSequence.current) setLoadError(errorText(e));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [demo, userId]);
  useEffect(() => {
    setShop(null);
    setCart([]);
    setOrderNote("");
    setReceipt(null);
    setEditing(null);
    setScanner(false);
    setCheckout(false);
    setWeighing(null);
    setDeleting(null);
    setLabels(false);
    setCartOpen(false);
    void reload();
  }, [reload]);
  async function action(fn: () => Promise<void> | void, success?: string) {
    if (operation.current) return false;
    operation.current = true;
    setBusy(true);
    setNotice("");
    try {
      await fn();
      if (success) setToast(success);
      return true;
    } catch (e) {
      setNotice(errorText(e));
      return false;
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  function navigate(p: Page) {
    location.hash = `/${p}`;
    setPage(p);
    setSearch("");
    setCategory("All products");
    setCartOpen(false);
  }
  function commitLocal(data: ShopData) {
    saveDemo(data);
    setShop(data);
  }
  async function saveProduct(p: Product) {
    if (!shop) return false;
    return action(async () => {
      if (demo) {
        const next = {
          ...shop,
          products: shop.products.some((x) => x.id === p.id)
            ? shop.products.map((x) => (x.id === p.id ? p : x))
            : [...shop.products, p],
        };
        commitLocal(next);
      } else {
        await storeProduct(p, shop.products);
        await reload();
      }
    }, "Product saved to your catalog.");
  }
  const active = shop?.products.filter((p) => p.active) ?? [];
  const filtered = active
    .filter(
      (p) =>
        (category === "All products" || p.category === category) &&
        (!search ||
          `${p.name} ${p.barcode} ${p.category}`
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "price"
          ? a.priceCents - b.priceCents
          : sort === "stock"
            ? a.stock - b.stock
            : 0,
    );
  const todaySales = shop?.sales.filter((s) => isToday(s.createdAt)) ?? [];
  const lowStock = active.filter(
    (p) => p.stock <= (p.pricingMode === "weight" ? 1000 : 5),
  );
  const subtotal = cart.reduce((total, line) => {
    const p = active.find((p) => p.id === line.productId);
    return total + (p ? lineTotal(p, line.quantity) : 0);
  }, 0);
  const tax = shop ? Math.round((subtotal * shop.merchant.taxBps) / 10000) : 0;
  function add(p: Product, amount = 1) {
    const existing = cart.find((l) => l.productId === p.id)?.quantity ?? 0;
    if (amount + existing > p.stock) {
      setToast(
        `Only ${quantityText(p, p.stock)} ${p.pricingMode === "unit" ? "items" : ""} of ${p.name} available.`,
      );
      return;
    }
    setCart((lines) => {
      const current = lines.find((l) => l.productId === p.id);
      return current
        ? lines.map((l) =>
            l.productId === p.id ? { ...l, quantity: l.quantity + amount } : l,
          )
        : [...lines, { productId: p.id, quantity: amount }];
    });
    setToast(`${p.name} added to order.`);
  }
  function choose(p: Product) {
    if (!p.stock) {
      setToast("This item is out of stock. Update it in your catalog.");
      return;
    }
    if (p.pricingMode === "weight") setWeighing(p);
    else add(p);
  }
  function barcodeFound(code: string) {
    setScanner(false);
    const p = shop?.products.find(
      (p) => p.barcode.toLowerCase() === code.toLowerCase(),
    );
    if (p) {
      if (!p.active) {
        setEditing({ ...p, active: true });
        setToast(
          "This product was removed. Save it to restore it to your catalog.",
        );
      } else if (page === "catalog") setEditing(p);
      else choose(p);
    } else if (shop) {
      setEditing(freshProduct(shop.merchant.id, code));
      setToast("New barcode. Add the product details to your catalog.");
    }
  }
  function searchSubmit(e: FormEvent) {
    e.preventDefault();
    const exact = active.find(
      (p) => p.barcode.toLowerCase() === search.trim().toLowerCase(),
    );
    if (exact) {
      if (page === "catalog") setEditing(exact);
      else choose(exact);
      setSearch("");
    } else if (/^[0-9]{6,64}$/.test(search.trim())) {
      barcodeFound(search.trim());
      setSearch("");
    }
  }
  async function finishSale(payment: Sale["payment"]) {
    if (!shop) return;
    const success = await action(async () => {
      let sale: Sale;
      if (demo) {
        const existing = shop.sales.find((s) => s.id === orderId.current);
        sale =
          existing ??
          buildSale(
            shop.merchant,
            shop.products,
            cart,
            payment,
            orderNote,
            orderId.current,
          );
        if (!existing)
          commitLocal({
            ...shop,
            products: shop.products.map((p) => ({
              ...p,
              stock:
                p.stock -
                (cart.find((l) => l.productId === p.id)?.quantity ?? 0),
            })),
            sales: [sale, ...shop.sales],
          });
      } else {
        sale = await recordSale(
          shop,
          cart,
          payment,
          orderNote,
          orderId.current,
        );
        await reload();
      }
      setCart([]);
      setOrderNote("");
      orderId.current = uuid();
      setCheckout(false);
      setCartOpen(false);
      setReceipt(sale);
    }, "Sale recorded. A little win for your store.");
    return success;
  }
  async function exit() {
    if (demo) {
      setDemo(false);
      setShop(null);
    } else if (sitesMode) {
      location.assign("/signout-with-chatgpt?return_to=%2F");
    } else if (supabase) {
      await action(async () => {
        const { error } = await supabase!.auth.signOut();
        if (error) throw error;
        setShop(null);
        setSession(null);
      });
    }
  }
  if (authLoading) return <LoadingScreen />;
  if (recovery) return <PasswordRecovery onDone={() => setRecovery(false)} />;
  if (!demo && !session)
    return (
      <AuthScreen
        notice={notice}
        onDemo={() => {
          setNotice("");
          setDemo(true);
        }}
      />
    );
  if (loading && !shop) return <LoadingScreen />;
  if (loadError && !shop)
    return (
      <div className="center-screen">
        <Logo />
        <h1>Let’s get your store back.</h1>
        <p className="form-error" role="alert">
          {loadError}
        </p>
        <button className="button primary" onClick={() => void reload()}>
          Try again
        </button>
        {demo && (
          <button
            className="button secondary"
            onClick={() => {
              if (
                confirm(
                  "Reset the local demo? This permanently deletes its products and sales.",
                )
              ) {
                try {
                  setShop(resetDemo());
                  setLoadError("");
                } catch (e) {
                  setLoadError(errorText(e));
                }
              }
            }}
          >
            Reset local demo
          </button>
        )}
        <button className="text-button" onClick={() => void exit()}>
          Back to sign in
        </button>
      </div>
    );
  if (!shop)
    return (
      <Onboarding
        onCreate={async (name, starter) => {
          await createShop(name, starter);
          await reload();
        }}
        onSignOut={exit}
      />
    );
  const cartPanel = (
    <>
      <div className="cart-heading">
        <div>
          <span className="eyebrow">THE COUNTER</span>
          <h2>
            Current order <span className="count">{cart.length}</span>
          </h2>
        </div>
        <button
          className="icon-button mobile-only"
          onClick={() => setCartOpen(false)}
          aria-label="Close order"
        >
          <X size={21} />
        </button>
      </div>
      <div className="order-number">
        <span>
          <ShoppingBag size={15} />
          Walk-in customer
        </span>
        <span>#{orderId.current.slice(0, 5).toUpperCase()}</span>
      </div>
      <div className="cart-lines">
        {cart.length === 0 ? (
          <div className="empty-cart">
            <span className="empty-bag">
              <ShoppingBag size={38} strokeWidth={1.3} />
              <i>
                <Plus size={15} />
              </i>
            </span>
            <h3>A fresh start.</h3>
            <p>
              Tap a product or scan a barcode
              <br />
              to start your next order.
            </p>
            <button
              className="button secondary"
              onClick={() => setScanner(true)}
            >
              <ScanLine size={17} />
              Scan first item
            </button>
          </div>
        ) : (
          cart.map((line) => {
            const p = active.find((p) => p.id === line.productId);
            if (!p)
              return (
                <div className="cart-line" key={line.productId}>
                  <p>Unavailable product</p>
                  <button
                    className="icon-button"
                    onClick={() =>
                      setCart((lines) =>
                        lines.filter((l) => l.productId !== line.productId),
                      )
                    }
                    aria-label="Remove unavailable product"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            return (
              <div className="cart-line" key={p.id}>
                <ProductArt product={p} />
                <div className="cart-line-info">
                  <strong>{p.name}</strong>
                  <span>
                    {p.pricingMode === "weight"
                      ? `${money(p.priceCents)} / kg`
                      : weight(p.weightGrams)}
                  </span>
                  <div className="quantity-control">
                    {p.pricingMode === "unit" ? (
                      <>
                        <button
                          aria-label={`Decrease ${p.name}`}
                          onClick={() =>
                            setCart((lines) =>
                              line.quantity <= 1
                                ? lines.filter((l) => l.productId !== p.id)
                                : lines.map((l) =>
                                    l.productId === p.id
                                      ? { ...l, quantity: l.quantity - 1 }
                                      : l,
                                  ),
                            )
                          }
                        >
                          <Minus size={13} />
                        </button>
                        <span>{line.quantity}</span>
                        <button
                          aria-label={`Increase ${p.name}`}
                          disabled={line.quantity >= p.stock}
                          onClick={() => add(p)}
                        >
                          <Plus size={13} />
                        </button>
                      </>
                    ) : (
                      <button
                        className="weight-edit"
                        onClick={() => setWeighing(p)}
                      >
                        {weight(line.quantity)}
                        <Pencil size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="cart-line-price">
                  <strong>{money(lineTotal(p, line.quantity))}</strong>
                  <button
                    className="icon-button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() =>
                      setCart((lines) =>
                        lines.filter((l) => l.productId !== p.id),
                      )
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      {cart.length > 0 && (
        <div className="order-note">
          <input
            aria-label="Order note"
            maxLength={300}
            placeholder="Add an order note…"
            value={orderNote}
            onChange={(e) => setOrderNote(e.target.value)}
          />
          <button
            className="text-button muted"
            onClick={() => {
              if (confirm("Clear this order?")) {
                setCart([]);
                setOrderNote("");
                orderId.current = uuid();
              }
            }}
          >
            Clear order
          </button>
        </div>
      )}
      <div className="cart-summary">
        <div>
          <span>Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        <div>
          <span>Tax ({shop.merchant.taxBps / 100}%)</span>
          <span>{money(tax)}</span>
        </div>
        <div className="total-line">
          <span>Total</span>
          <strong>{money(subtotal + tax)}</strong>
        </div>
        <button
          className="button primary checkout-button"
          disabled={!cart.length || busy}
          onClick={() => setCheckout(true)}
        >
          <span>Review & record sale</span>
          <span>{money(subtotal + tax)}</span>
        </button>
        <p>
          <ShieldCheck size={13} />
          No payments are processed in this app
        </p>
      </div>
    </>
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <Logo />
        <button className="store-switch" onClick={() => navigate("settings")}>
          <span className="store-avatar">
            <Sprout size={23} />
          </span>
          <span>
            <strong>{shop.merchant.name}</strong>
            <small>{demo ? "Sample merchant" : "Merchant workspace"}</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <span className="nav-label">WORKSPACE</span>
        <nav aria-label="Main navigation">
          {pages.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`nav-link ${page === key ? "selected" : ""}`}
              onClick={() => navigate(key)}
              aria-current={page === key ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{label}</span>
              {key === "catalog" && <small>{active.length}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="tip-card">
            <span className="tip-icon">
              <Leaf size={19} />
            </span>
            <strong>
              Small store.
              <br />
              Big possibilities.
            </strong>
            <p>
              A little less admin.
              <br />A little more doing your thing.
            </p>
            <button className="text-button" onClick={() => setHelp(true)}>
              Make yourself at home
              <CircleHelp size={15} />
            </button>
          </div>
          <button className="nav-link" onClick={() => setHelp(true)}>
            <CircleHelp size={18} />
            Help & shortcuts
          </button>
          <button
            className="account-button"
            onClick={() => void exit()}
            disabled={busy}
          >
            <span className="user-avatar">
              {demo
                ? "JM"
                : (session?.user.email ?? "M").slice(0, 2).toUpperCase()}
            </span>
            <span>
              <strong>
                {demo ? "Juniper team" : session?.user.email?.split("@")[0]}
              </strong>
              <small>{demo ? "Leave demo" : "Sign out securely"}</small>
            </span>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <Store size={16} />
            <span>{shop.merchant.name}</span>
            <span className="slash">/</span>
            <strong>{pages.find((p) => p.key === page)?.label}</strong>
          </div>
          <div className="topbar-right">
            <span className={`mode-badge ${demo ? "demo-badge" : ""}`}>
              <span />
              {demo ? "Local demo" : "Private workspace"}
            </span>
            <button
              className="icon-button"
              aria-label="Refresh catalog and sales"
              disabled={loading || busy}
              onClick={() => void reload()}
            >
              <RefreshCw size={17} className={loading ? "spin" : ""} />
            </button>
            <button
              className="icon-button"
              aria-label="Open help"
              onClick={() => setHelp(true)}
            >
              <CircleHelp size={18} />
            </button>
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            <span>
              <LockKeyhole size={14} />
              <strong>Demo workspace</strong>
              <span className="hide-small">
                {" "}
                · Changes are saved only in this browser.
              </span>
            </span>
            <button onClick={() => void exit()}>
              Sign in to your store
              <ChevronRight size={14} />
            </button>
          </div>
        )}
        {(notice || loadError) && (
          <div className="error-banner" role="alert">
            <span>{notice || loadError}</span>
            <button
              className="icon-button"
              aria-label="Dismiss error"
              onClick={() => {
                setNotice("");
                setLoadError("");
              }}
            >
              <X size={17} />
            </button>
          </div>
        )}
        <div
          className={`content-layout ${page === "register" ? "with-cart" : ""}`}
        >
          <main id="main" tabIndex={-1}>
            <div className="page-title">
              <div>
                <div className="eyebrow">
                  {page === "register"
                    ? "MADE FOR YOUR EVERYDAY"
                    : page === "catalog"
                      ? "YOUR SHELVES, SORTED"
                      : page === "sales"
                        ? "EVERY LITTLE WIN"
                        : "MAKE IT YOURS"}
                </div>
                <h1>
                  {page === "register"
                    ? "Your everyday counter."
                    : page === "catalog"
                      ? "The good stuff."
                      : page === "sales"
                        ? "A record of good days."
                        : "A store that feels like you."}
                </h1>
                <p>
                  {page === "register"
                    ? "Good products. Familiar faces. Let’s make today a good one."
                    : page === "catalog"
                      ? "A tidy home for everything you sell."
                      : page === "sales"
                        ? "Your completed orders, all in one place."
                        : "Your details, preferences, and a little housekeeping."}
                </p>
              </div>
              {page !== "sales" && page !== "settings" && (
                <button
                  className="button primary"
                  onClick={() => setEditing(freshProduct(shop.merchant.id))}
                >
                  <Plus size={18} />
                  Add product
                </button>
              )}
            </div>
            {page === "register" && (
              <>
                <section className="stats-row" aria-label="Store overview">
                  <Stat
                    icon={<Wallet size={19} />}
                    label="Today’s sales"
                    value={money(
                      todaySales.reduce((s, x) => s + x.totalCents, 0),
                    )}
                    detail="Recorded, tax included"
                  />
                  <Stat
                    icon={<ReceiptText size={19} />}
                    label="Orders today"
                    value={String(todaySales.length).padStart(2, "0")}
                    detail="A fresh opportunity, every order"
                  />
                  <Stat
                    icon={<Package size={19} />}
                    label="On your shelves"
                    value={String(active.length)}
                    detail={`${categories.length} thoughtfully sorted categories`}
                  />
                </section>
                <div className="catalog-heading">
                  <h2>
                    On the shelves{" "}
                    <span className="count">{active.length}</span>
                  </h2>
                  <button
                    className="text-button"
                    onClick={() => navigate("catalog")}
                  >
                    Manage catalog
                    <SlidersHorizontal size={15} />
                  </button>
                </div>
              </>
            )}
            {(page === "register" || page === "catalog") && (
              <>
                <div className="search-toolbar">
                  <form className="product-search" onSubmit={searchSubmit}>
                    <Search size={19} />
                    <input
                      aria-label="Search products or scan a barcode"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Find a product or enter a barcode…"
                    />
                    <span className="keyboard-hint">↵</span>
                  </form>
                  <button
                    className="button scan-button"
                    aria-label="Scan barcode"
                    onClick={() => setScanner(true)}
                  >
                    <ScanLine size={19} />
                    <span>Scan barcode</span>
                  </button>
                </div>
                <div className="category-toolbar">
                  <div
                    className="category-tabs"
                    role="group"
                    aria-label="Product category"
                  >
                    {["All products", ...categories].map((c) => (
                      <button
                        key={c}
                        onClick={() => setCategory(c)}
                        className={category === c ? "active" : ""}
                        aria-pressed={category === c}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <label className="sort-control">
                    <span className="sr-only">Sort products</span>
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="featured">Featured</option>
                      <option value="name">Name A–Z</option>
                      <option value="price">Price: low first</option>
                      <option value="stock">Stock: low first</option>
                    </select>
                  </label>
                </div>
                {page === "catalog" && (
                  <div className="catalog-actions">
                    <span>
                      {filtered.length} products
                      {lowStock.length
                        ? ` · ${lowStock.length} running low`
                        : ""}
                    </span>
                    <div>
                      <label className="text-button file-button">
                        <ArrowUpFromLine size={15} />
                        Import JSON
                        <input
                          type="file"
                          accept="application/json,.json"
                          disabled={busy}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            await action(async () => {
                              if (file.size > 2 * 1024 * 1024)
                                throw new Error(
                                  "Choose a catalog smaller than 2 MB.",
                                );
                              const products = validateImport(
                                JSON.parse(await file.text()),
                                shop.merchant,
                              );
                              if (sitesMode && !demo && products.length > 40)
                                throw new Error(
                                  "Import up to 40 products per file in the private app.",
                                );
                              const existing = new Set(
                                shop.products.map((p) =>
                                  p.barcode.toLowerCase(),
                                ),
                              );
                              if (
                                products.some((p) =>
                                  existing.has(p.barcode.toLowerCase()),
                                )
                              )
                                throw new Error(
                                  "Import contains a barcode already in your catalog. Edit the existing product instead.",
                                );
                              if (demo)
                                commitLocal({
                                  ...shop,
                                  products: [...shop.products, ...products],
                                });
                              else {
                                await importProducts(products);
                                await reload();
                              }
                            }, "Catalog imported.");
                          }}
                        />
                      </label>
                      <button
                        className="text-button"
                        onClick={() =>
                          download(
                            "counterlane-catalog.json",
                            JSON.stringify(
                              { version: 1, products: active },
                              null,
                              2,
                            ),
                          )
                        }
                      >
                        <ArrowDownToLine size={15} />
                        Export
                      </button>
                      <button
                        className="text-button"
                        disabled={!filtered.length}
                        onClick={() => setLabels(true)}
                      >
                        <Printer size={15} />
                        Labels
                      </button>
                    </div>
                  </div>
                )}
                {!filtered.length ? (
                  <EmptyState
                    icon={<Search size={28} />}
                    title={
                      active.length
                        ? "No matches on these shelves."
                        : "Your next good thing starts here."
                    }
                    text={
                      active.length
                        ? "Try another name, barcode or category."
                        : "Add your first product or scan its barcode."
                    }
                  >
                    <button
                      className="button secondary"
                      onClick={() => {
                        if (active.length) {
                          setSearch("");
                          setCategory("All products");
                        } else setEditing(freshProduct(shop.merchant.id));
                      }}
                    >
                      {active.length ? "Clear filters" : "Add first product"}
                    </button>
                  </EmptyState>
                ) : page === "register" ? (
                  <div className="product-grid">
                    {filtered.map((p) => (
                      <button
                        key={p.id}
                        className={`product-card ${p.stock === 0 ? "out-of-stock" : ""}`}
                        onClick={() => choose(p)}
                        aria-label={`Add ${p.name}, ${money(p.priceCents)} ${p.pricingMode === "weight" ? "per kilogram" : ""}`}
                      >
                        <div className="product-image">
                          <ProductArt product={p} />
                          {p.stock <=
                            (p.pricingMode === "weight" ? 1000 : 5) && (
                            <span
                              className={`stock-label ${p.stock === 0 ? "sold-out" : ""}`}
                            >
                              {p.stock === 0
                                ? "Sold out"
                                : `${quantityText(p, p.stock)} left`}
                            </span>
                          )}
                          <span className="quick-add">
                            <Plus size={17} />
                          </span>
                        </div>
                        <div className="product-info">
                          <span className="product-category">{p.category}</span>
                          <h3>{p.name}</h3>
                          <div className="product-bottom">
                            <span>
                              {p.pricingMode === "weight"
                                ? "Sold by weight"
                                : weight(p.weightGrams)}
                            </span>
                            <strong>
                              {money(p.priceCents)}
                              {p.pricingMode === "weight" && <small>/kg</small>}
                            </strong>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="catalog-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Barcode</th>
                          <th>Weight</th>
                          <th>Price</th>
                          <th>Stock</th>
                          <th>
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div className="table-product">
                                <ProductArt product={p} />
                                <div>
                                  <strong>{p.name}</strong>
                                  <span>{p.category}</span>
                                </div>
                              </div>
                            </td>
                            <td className="mono">{p.barcode}</td>
                            <td>
                              {weight(p.weightGrams)}
                              {p.pricingMode === "weight" && (
                                <small>typical portion</small>
                              )}
                            </td>
                            <td>
                              <strong>{money(p.priceCents)}</strong>
                              {p.pricingMode === "weight" && (
                                <small>per kg</small>
                              )}
                            </td>
                            <td>
                              <span
                                className={
                                  p.stock <=
                                  (p.pricingMode === "weight" ? 1000 : 5)
                                    ? "low-stock"
                                    : "normal-stock"
                                }
                              >
                                {quantityText(p, p.stock)}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  className="icon-button"
                                  aria-label={`Edit ${p.name}`}
                                  onClick={() => setEditing(p)}
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  className="icon-button danger"
                                  aria-label={`Remove ${p.name}`}
                                  onClick={() => setDeleting(p)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <footer className="shelf-footer">
                  <span>
                    <Leaf size={14} />
                    Independent stores. Everyday possibilities.
                  </span>
                  <span>{filtered.length} products</span>
                </footer>
              </>
            )}
            {page === "sales" && (
              <>
                <section className="stats-row">
                  <Stat
                    icon={<Wallet size={19} />}
                    label="Today’s sales"
                    value={money(
                      todaySales.reduce((s, x) => s + x.totalCents, 0),
                    )}
                    detail="Tax included"
                  />
                  <Stat
                    icon={<ReceiptText size={19} />}
                    label="Recorded orders"
                    value={String(shop.sales.length)}
                    detail="Latest 1,000 orders in private accounts"
                  />
                  <Stat
                    icon={<ShoppingBag size={19} />}
                    label="Average order"
                    value={money(
                      shop.sales.length
                        ? Math.round(
                            shop.sales.reduce((s, x) => s + x.totalCents, 0) /
                              shop.sales.length,
                          )
                        : 0,
                    )}
                    detail="Across loaded sales"
                  />
                </section>
                <div className="catalog-heading">
                  <h2>Order history</h2>
                  <button
                    className="text-button"
                    disabled={!shop.sales.length}
                    onClick={() =>
                      download(
                        "counterlane-sales.csv",
                        [
                          [
                            "Receipt",
                            "Date",
                            "Subtotal",
                            "Tax",
                            "Total",
                            "Payment",
                            "Note",
                          ]
                            .map(csv)
                            .join(","),
                          ...shop.sales.map((s) =>
                            [
                              s.id,
                              s.createdAt,
                              (s.subtotalCents / 100).toFixed(2),
                              (s.taxCents / 100).toFixed(2),
                              (s.totalCents / 100).toFixed(2),
                              s.payment,
                              s.note,
                            ]
                              .map(csv)
                              .join(","),
                          ),
                        ].join("\r\n"),
                        "text/csv;charset=utf-8",
                      )
                    }
                  >
                    <ArrowDownToLine size={16} />
                    Export sales
                  </button>
                </div>
                <div className="product-search history-search">
                  <Search size={18} />
                  <input
                    aria-label="Search sales"
                    placeholder="Search a receipt, item, or note…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                {!shop.sales.length ? (
                  <EmptyState
                    icon={<ReceiptText size={29} />}
                    title="Your first sale is a good beginning."
                    text="Completed orders will appear here with their receipts."
                  >
                    <button
                      className="button primary"
                      onClick={() => navigate("register")}
                    >
                      Open register
                    </button>
                  </EmptyState>
                ) : (
                  <div className="sales-list">
                    {shop.sales
                      .filter((s) =>
                        `${s.id} ${s.note} ${s.items.map((i) => i.name).join(" ")}`
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((s) => (
                        <button
                          className="sale-row"
                          key={s.id}
                          onClick={() => setReceipt(s)}
                        >
                          <span className="sale-icon">
                            <ReceiptText size={21} />
                          </span>
                          <span className="sale-main">
                            <strong>
                              Order #{s.id.slice(0, 7).toUpperCase()}
                            </strong>
                            <small>
                              {new Date(s.createdAt).toLocaleString()} ·{" "}
                              {s.items.length} product
                              {s.items.length === 1 ? "" : "s"}
                            </small>
                          </span>
                          <span className="payment-pill">
                            {s.payment === "cash" ? "Cash" : "External card"}
                          </span>
                          <strong>{money(s.totalCents)}</strong>
                          <ChevronRight size={17} />
                        </button>
                      ))}
                    {!shop.sales.some((s) =>
                      `${s.id} ${s.note} ${s.items.map((i) => i.name).join(" ")}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    ) && (
                      <EmptyState
                        title="No orders found."
                        text="Try another item name or receipt number."
                      />
                    )}
                  </div>
                )}
              </>
            )}
            {page === "settings" && (
              <SettingsPage
                merchant={shop.merchant}
                demo={demo}
                busy={busy}
                onSave={(m) =>
                  action(async () => {
                    if (demo) commitLocal({ ...shop, merchant: m });
                    else {
                      await updateMerchant(m);
                      await reload();
                    }
                  }, "Store details saved.")
                }
                onExport={() =>
                  download(
                    "counterlane-backup.json",
                    JSON.stringify(shop, null, 2),
                  )
                }
                onReset={() =>
                  void action(() => {
                    if (
                      confirm(
                        "Permanently reset the local demo? All demo products and sales in this browser will be replaced.",
                      )
                    ) {
                      setShop(resetDemo());
                      setCart([]);
                      orderId.current = uuid();
                      setToast("Demo restored with 20 starter products.");
                    }
                  })
                }
                onHelp={() => setHelp(true)}
              />
            )}
          </main>
          {page === "register" && (
            <aside
              ref={cartElement}
              className={`cart-panel ${cartOpen ? "mobile-open" : ""}`}
              role={cartOpen ? "dialog" : undefined}
              aria-modal={cartOpen ? true : undefined}
              aria-label="Current order"
            >
              {cartPanel}
            </aside>
          )}
        </div>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {pages.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={page === key ? "selected" : ""}
              onClick={() => navigate(key)}
              aria-current={page === key ? "page" : undefined}
            >
              <Icon size={21} />
              <span>
                {key === "sales"
                  ? "Sales"
                  : key === "settings"
                    ? "Settings"
                    : label}
              </span>
            </button>
          ))}
        </nav>
        {page === "register" && (
          <button className="mobile-cart-bar" onClick={() => setCartOpen(true)}>
            <span>
              <ShoppingBag size={18} />
              {cart.length
                ? `${cart.length} products in order`
                : "Current order"}
            </span>
            <strong>{money(subtotal + tax)}</strong>
          </button>
        )}
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {scanner && (
        <Scanner onResult={barcodeFound} onClose={() => setScanner(false)} />
      )}{" "}
      {editing && (
        <ProductEditor
          key={editing.id}
          product={editing}
          products={shop.products}
          onSave={saveProduct}
          onClose={() => setEditing(null)}
          busy={busy}
        />
      )}
      {weighing && (
        <WeightDialog
          product={weighing}
          initial={
            cart.find((l) => l.productId === weighing.id)?.quantity ??
            weighing.weightGrams
          }
          onClose={() => setWeighing(null)}
          onConfirm={(qty) => {
            setCart((lines) =>
              lines.some((l) => l.productId === weighing.id)
                ? lines.map((l) =>
                    l.productId === weighing.id ? { ...l, quantity: qty } : l,
                  )
                : [...lines, { productId: weighing.id, quantity: qty }],
            );
            setWeighing(null);
            setToast(`${weighing.name} added at ${weight(qty)}.`);
          }}
        />
      )}
      {deleting && (
        <Dialog
          title="Take it off the shelf?"
          onClose={() => !busy && setDeleting(null)}
        >
          <p className="dialog-copy">
            Remove <strong>{deleting.name}</strong> from your active catalog?
            Past receipts stay intact. Scan or enter this barcode again to
            restore the product later.
          </p>
          <div className="dialog-actions">
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Keep product
            </button>
            <button
              className="button danger-button"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  if (demo)
                    commitLocal({
                      ...shop,
                      products: shop.products.map((p) =>
                        p.id === deleting.id ? { ...p, active: false } : p,
                      ),
                    });
                  else {
                    await archiveProduct(deleting);
                    await reload();
                  }
                  setCart((lines) =>
                    lines.filter((l) => l.productId !== deleting.id),
                  );
                  setDeleting(null);
                }, "Product removed from the shelf.")
              }
            >
              Remove product
            </button>
          </div>
        </Dialog>
      )}
      {checkout && (
        <CheckoutDialog
          total={subtotal + tax}
          busy={busy}
          error={notice}
          onClose={() => !busy && setCheckout(false)}
          onConfirm={finishSale}
        />
      )}
      {receipt && (
        <Dialog
          title="Another good order."
          subtitle="The sale is saved and stock has been updated."
          onClose={() => setReceipt(null)}
        >
          <div className="receipt print-area">
            <Logo />
            <h3>{shop.merchant.name}</h3>
            <p>
              #{receipt.id.slice(0, 7).toUpperCase()} ·{" "}
              {new Date(receipt.createdAt).toLocaleString()}
            </p>
            {receipt.items.map((i, index) => (
              <div className="receipt-item" key={index}>
                <span>
                  {i.name}
                  <small>
                    {i.pricingMode === "weight"
                      ? weight(i.quantity)
                      : `${i.quantity} × ${money(i.priceCents)}`}
                  </small>
                </span>
                <strong>{money(i.totalCents)}</strong>
              </div>
            ))}
            <div className="receipt-item">
              <span>Subtotal</span>
              <span>{money(receipt.subtotalCents)}</span>
            </div>
            <div className="receipt-item">
              <span>Tax</span>
              <span>{money(receipt.taxCents)}</span>
            </div>
            <div className="receipt-item receipt-total">
              <strong>Total</strong>
              <strong>{money(receipt.totalCents)}</strong>
            </div>
            <p>
              {receipt.payment === "cash"
                ? "Paid in cash"
                : "Card payment recorded externally"}
              <br />
              {receipt.note}
            </p>
            <p className="receipt-thanks">Thanks for shopping small.</p>
          </div>
          <div className="dialog-actions">
            <button className="button secondary" onClick={() => window.print()}>
              <Printer size={17} />
              Print receipt
            </button>
            <button
              className="button primary"
              onClick={() => {
                setReceipt(null);
                navigate("register");
              }}
            >
              Back to register
            </button>
          </div>
        </Dialog>
      )}
      {labels && (
        <Dialog
          title="Ready for the shelf"
          subtitle="Code 128 labels for the products in your current view."
          onClose={() => setLabels(false)}
          wide
        >
          <div className="labels-grid print-area">
            {filtered.map((p) => (
              <div className="print-label" key={p.id}>
                <strong>{p.name}</strong>
                <span>
                  {money(p.priceCents)}
                  {p.pricingMode === "weight"
                    ? " / kg"
                    : ` · ${weight(p.weightGrams)}`}
                </span>
                <Barcode value={p.barcode} />
              </div>
            ))}
          </div>
          <div className="dialog-actions">
            <button
              className="button secondary"
              onClick={() => setLabels(false)}
            >
              Close
            </button>
            <button className="button primary" onClick={() => window.print()}>
              <Printer size={17} />
              Print labels
            </button>
          </div>
        </Dialog>
      )}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="stat">
      <span className="stat-icon">{icon}</span>
      <div>
        <span className="stat-label">{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </div>
  );
}
function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon?: ReactNode;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon && <span className="empty-state-icon">{icon}</span>}
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
function LoadingScreen() {
  return (
    <div className="center-screen">
      <Logo />
      <LoaderCircle className="spin" size={25} />
      <p>Getting your counter ready…</p>
    </div>
  );
}
function WeightDialog({
  product,
  initial,
  onClose,
  onConfirm,
}: {
  product: Product;
  initial: number;
  onClose: () => void;
  onConfirm: (qty: number) => void;
}) {
  const [grams, setGrams] = useState(String(initial));
  const value = Number(grams);
  const valid =
    Number.isSafeInteger(value) && value > 0 && value <= product.stock;
  return (
    <Dialog
      title={`Weigh ${product.name.toLowerCase()}`}
      subtitle={`${money(product.priceCents)} per kg · ${weight(product.stock)} available`}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onConfirm(value);
        }}
      >
        <label>
          Weight from your scale (grams)
          <input
            autoFocus
            required
            type="number"
            min="1"
            max={product.stock}
            step="1"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
          <small>
            Enter a measured weight. Your phone is not a weighing scale.
          </small>
        </label>
        <div className="weight-presets">
          {[250, 500, 1000].map((g) => (
            <button
              type="button"
              disabled={g > product.stock}
              className="button secondary"
              key={g}
              onClick={() => setGrams(String(g))}
            >
              {weight(g)}
            </button>
          ))}
        </div>
        <div className="weight-total">
          <span>Item total</span>
          <strong>{valid ? money(lineTotal(product, value)) : "-"}</strong>
        </div>
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={!valid}>
            Add measured item
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function CheckoutDialog({
  total,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  total: number;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (p: Sale["payment"]) => Promise<unknown>;
}) {
  const [payment, setPayment] = useState<Sale["payment"]>("cash");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <Dialog
      title="All set at the counter?"
      subtitle="Review the payment before saving this order."
      onClose={onClose}
    >
      <div className="checkout-total">
        <small>ORDER TOTAL</small>
        <strong>{money(total)}</strong>
      </div>
      <div className="payment-options">
        <button
          className={payment === "cash" ? "chosen" : ""}
          onClick={() => {
            setPayment("cash");
            setConfirmed(false);
          }}
        >
          <Wallet size={23} />
          <strong>Cash</strong>
          <span>Collected at the counter</span>
        </button>
        <button
          className={payment === "external_card" ? "chosen" : ""}
          onClick={() => {
            setPayment("external_card");
            setConfirmed(false);
          }}
        >
          <CreditCard size={23} />
          <strong>External card</strong>
          <span>Paid on another terminal</span>
        </button>
      </div>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        <span>
          I have collected {money(total)}{" "}
          {payment === "cash" ? "in cash" : "on my external card terminal"}.
        </span>
      </label>
      <p className="helper">
        Counterlane records this sale. It does not charge cards, collect card
        details, or transfer funds.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button className="button secondary" disabled={busy} onClick={onClose}>
          Back to order
        </button>
        <button
          className="button primary"
          disabled={busy || !confirmed}
          onClick={() => void onConfirm(payment)}
        >
          {busy ? (
            <LoaderCircle size={17} className="spin" />
          ) : (
            <CheckCheck size={17} />
          )}
          Record sale
        </button>
      </div>
    </Dialog>
  );
}

function AuthScreen({
  onDemo,
  notice,
}: {
  onDemo: () => void;
  notice: string;
}) {
  if (supabase) return <EmailAuthScreen onDemo={onDemo} notice={notice} />;
  return (
    <div className="auth-shell">
      <section className="auth-story">
        <Logo />
        <div className="auth-story-copy">
          <span className="eyebrow">FOR THE STORES WE LOVE</span>
          <h1>
            Your counter.
            <br />
            Your kind of
            <br />
            <em>business.</em>
          </h1>
          <p>
            A barcode, a good product, and a familiar face.
            <br />
            Everything you need for your everyday counter.
          </p>
          <div className="auth-products">
            {[
              { art: "avocado", name: "Avocado", color: "#e6edd9" },
              { art: "bread", name: "Sourdough", color: "#f0e5d3" },
              { art: "oil", name: "Olive oil", color: "#e8eadb" },
            ].map((p) => (
              <ProductArt key={p.art} product={p} />
            ))}
          </div>
          <div className="auth-benefits">
            <span>
              <ScanLine size={17} />
              Scan & sell
            </span>
            <span>
              <Package size={17} />
              Your own catalog
            </span>
            <span>
              <LockKeyhole size={17} />
              Private by design
            </span>
          </div>
        </div>
        <span className="auth-footer">
          A little less admin. A little more possibility.
        </span>
      </section>
      <section className="auth-form-section">
        <div className="auth-form">
          <div className="welcome-icon">
            <Store size={26} />
          </div>
          <span className="eyebrow">
            {sitesMode ? "YOUR PRIVATE WORKSPACE" : "THE COUNTERLANE DEMO"}
          </span>
          <h2>
            {sitesMode
              ? "Welcome to your counter."
              : "Small shop. Big possibilities."}
          </h2>
          <p>
            {sitesMode
              ? "Sign in to open your private store. Products, stock, and sales stay with your merchant account across devices."
              : "Try a complete sample store with 20 products. Scan barcodes, build a catalog, and ring up a sample sale."}
          </p>
          {notice && (
            <p className="form-error" role="alert">
              {notice}
            </p>
          )}
          {sitesMode ? (
            <>
              <a
                className="button primary full-width"
                href="/signin-with-chatgpt?return_to=%2F"
                target="_top"
              >
                <LockKeyhole size={18} />
                Continue with ChatGPT
              </a>
              <button className="text-button" onClick={() => location.reload()}>
                Retry connection
              </button>
              <div className="divider-text">just having a look?</div>
              <button className="button secondary full-width" onClick={onDemo}>
                <Sprout size={18} />
                Explore the sample store
              </button>
            </>
          ) : (
            <>
              <button className="button primary full-width" onClick={onDemo}>
                <Sprout size={18} />
                Explore the sample store
              </button>
              <div className="divider-text">ready for your own counter?</div>
              <a
                className="button secondary full-width"
                href={privateAppUrl}
                target="_blank"
                rel="noreferrer"
              >
                <LockKeyhole size={18} />
                Open private merchant app
              </a>
            </>
          )}
          <p className="auth-privacy">
            <ShieldCheck size={15} />
            {sitesMode
              ? "Access is limited to approved accounts."
              : "Demo activity is saved only in this browser."}
            <br />
            No card details or payments are processed here.
          </p>
        </div>
      </section>
    </div>
  );
}

function EmailAuthScreen({
  onDemo,
  notice,
}: {
  onDemo: () => void;
  notice: string;
}) {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(notice),
    [message, setMessage] = useState(""),
    [setup, setSetup] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setSetup(true);
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "signin") {
        const r = await supabase.auth.signInWithPassword({ email, password });
        if (r.error) throw r.error;
      } else if (mode === "signup") {
        const r = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectUrl() },
        });
        if (r.error) throw r.error;
        if (!r.data.session)
          setMessage(
            "Check your email to confirm your account, then come back to sign in.",
          );
      } else {
        const r = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: redirectUrl(),
        });
        if (r.error) throw r.error;
        setMessage(
          "If an account exists for that email, a password reset link is on its way.",
        );
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      <section className="auth-story">
        <Logo />
        <div className="auth-story-copy">
          <span className="eyebrow">FOR THE STORES WE LOVE</span>
          <h1>
            Your counter.
            <br />
            Your kind of
            <br />
            <em>business.</em>
          </h1>
          <p>
            A barcode, a good product, and a familiar face.
            <br />
            Everything you need for your everyday counter.
          </p>
          <div className="auth-products">
            {[
              { art: "avocado", name: "Avocado", color: "#e6edd9" },
              { art: "bread", name: "Sourdough", color: "#f0e5d3" },
              { art: "oil", name: "Olive oil", color: "#e8eadb" },
            ].map((p) => (
              <ProductArt key={p.art} product={p} />
            ))}
          </div>
          <div className="auth-benefits">
            <span>
              <ScanLine size={17} />
              Scan & sell
            </span>
            <span>
              <Package size={17} />
              Your own catalog
            </span>
            <span>
              <LockKeyhole size={17} />
              Private by design
            </span>
          </div>
        </div>
        <span className="auth-footer">
          A little less admin. A little more possibility.
        </span>
      </section>
      <section className="auth-form-section">
        <div className="auth-form">
          <div className="welcome-icon">
            <Store size={26} />
          </div>
          <h2>
            {mode === "signin"
              ? "Welcome to your counter."
              : mode === "signup"
                ? "Make room for your business."
                : "Let’s get you back in."}
          </h2>
          <p>
            {mode === "signin"
              ? "Sign in to pick up where you left off."
              : mode === "signup"
                ? "Create an account for your own private store."
                : "We’ll send a link to reset your password."}
          </p>
          {!configured && (
            <div className="setup-notice">
              <ShieldCheck size={20} />
              <span>
                <strong>Private accounts are awaiting setup</strong>The app is
                ready to connect to Supabase. The sample workspace below works
                now.
              </span>
            </div>
          )}
          <form onSubmit={submit}>
            <label>
              Email address
              <input
                autoFocus
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourstore.com"
                maxLength={254}
              />
            </label>
            {mode !== "reset" && (
              <label>
                Password
                <input
                  type="password"
                  required
                  minLength={mode === "signup" ? 12 : 1}
                  maxLength={128}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "signup"
                      ? "At least 12 characters"
                      : "Your password"
                  }
                />
              </label>
            )}
            {mode === "signin" && (
              <button
                className="text-button forgot"
                type="button"
                onClick={() => {
                  setMode("reset");
                  setError("");
                  setMessage("");
                }}
              >
                Forgot password?
              </button>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="success-message" role="status">
                {message}
              </p>
            )}
            <button className="button primary full-width" disabled={busy}>
              {busy ? <LoaderCircle size={18} className="spin" /> : null}
              {mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create merchant account"
                  : "Send reset link"}
            </button>
          </form>
          <p className="auth-mode">
            {mode === "signin"
              ? "New around here?"
              : "Already have an account?"}{" "}
            <button
              className="text-button"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError("");
                setMessage("");
              }}
            >
              {mode === "signin" ? "Create a store" : "Sign in"}
            </button>
          </p>
          <div className="divider-text">get a feel for the counter</div>
          <button className="button secondary full-width" onClick={onDemo}>
            <Sprout size={18} />
            Explore the sample store
          </button>
          <p className="auth-privacy">
            <ShieldCheck size={15} />
            Real accounts keep merchant data separate.
            <br />
            The sample store saves only in this browser.
          </p>
        </div>
      </section>
      {setup && (
        <Dialog
          title="Connect your private backend"
          onClose={() => setSetup(false)}
        >
          <p className="dialog-copy">
            Private accounts are not active yet. Deploy the included Supabase
            migration, add the project URL and public anon key as GitHub Actions
            variables, then rebuild.
          </p>
          <ol className="help-list">
            <li>
              Run <code>supabase/migrations/001_counterlane.sql</code> in your
              project.
            </li>
            <li>
              Set <code>VITE_SUPABASE_URL</code> and{" "}
              <code>VITE_SUPABASE_ANON_KEY</code>.
            </li>
            <li>Add this site’s URL to Supabase Auth’s redirect allowlist.</li>
            <li>Deploy again. Never put a service-role key in the frontend.</li>
          </ol>
          <button
            className="button primary full-width"
            onClick={() => {
              setSetup(false);
              onDemo();
            }}
          >
            Explore demo while setup is pending
          </button>
        </Dialog>
      )}
    </div>
  );
}
function Onboarding({
  onCreate,
  onSignOut,
}: {
  onCreate: (name: string, starter: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [name, setName] = useState(""),
    [starter, setStarter] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="center-screen onboarding">
      <Logo />
      <div className="onboarding-card">
        <span className="welcome-icon">
          <Sprout size={28} />
        </span>
        <h1>Your store starts here.</h1>
        <p>Give your workspace a name. You can change it later.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await onCreate(name.trim(), starter);
            } catch (e) {
              setError(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Store name
            <input
              autoFocus
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Juniper Market"
            />
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={starter}
              onChange={(e) => setStarter(e.target.checked)}
            />
            <span>
              Start with 20 editable sample products.
              <small>Fictional barcodes, ready to replace with your own.</small>
            </span>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="button primary full-width"
            disabled={busy || !name.trim()}
          >
            {busy ? (
              <LoaderCircle className="spin" size={17} />
            ) : (
              <Store size={17} />
            )}
            Open my store
          </button>
        </form>
        <button className="text-button" onClick={() => void onSignOut()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
function PasswordRecovery({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="center-screen onboarding">
      <Logo />
      <div className="onboarding-card">
        <h1>A fresh password.</h1>
        <p>Choose a password with at least 12 characters.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const r = await supabase!.auth.updateUser({ password });
              if (r.error) throw r.error;
              onDone();
            } catch (e) {
              setError(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            New password
            <input
              type="password"
              autoFocus
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary full-width" disabled={busy}>
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      </div>
    </div>
  );
}
function SettingsPage({
  merchant,
  demo,
  busy,
  onSave,
  onExport,
  onReset,
  onHelp,
}: {
  merchant: Merchant;
  demo: boolean;
  busy: boolean;
  onSave: (m: Merchant) => Promise<boolean>;
  onExport: () => void;
  onReset: () => void;
  onHelp: () => void;
}) {
  const [name, setName] = useState(merchant.name),
    [tax, setTax] = useState(String(merchant.taxBps / 100)),
    [error, setError] = useState("");
  return (
    <div className="settings-grid">
      <section className="settings-card">
        <span className="settings-icon">
          <Store size={22} />
        </span>
        <h2>Store details</h2>
        <p>The name on your workspace and receipts.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            const rate = Math.round(Number(tax) * 100);
            if (
              !name.trim() ||
              name.trim().length > 80 ||
              !Number.isFinite(rate) ||
              rate < 0 ||
              rate > 3000
            ) {
              setError("Enter a store name and a tax rate between 0% and 30%.");
              return;
            }
            await onSave({ ...merchant, name: name.trim(), taxBps: rate });
          }}
        >
          <label>
            Store name
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label>
              Currency
              <input value="USD · US dollar" readOnly />
            </label>
            <label>
              Sales tax (%)
              <input
                type="number"
                min="0"
                max="30"
                step="0.01"
                required
                value={tax}
                onChange={(e) => setTax(e.target.value)}
              />
            </label>
          </div>
          <small className="helper">
            Tax defaults to 0%. Set the appropriate rate for your business. This
            version applies one rate to the whole order.
          </small>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy}>
            {busy ? "Saving…" : "Save store details"}
          </button>
        </form>
      </section>
      <div>
        <section className="settings-card">
          <span className="settings-icon">
            <ShieldCheck size={22} />
          </span>
          <h2>{demo ? "A place to try things." : "Just your business."}</h2>
          <p>
            {demo
              ? "This sample store uses browser storage. It has no private sign-in or cross-device sync."
              : "Your merchant account requires secure sign-in. Server-side ownership checks keep your products and sales separate from other merchant accounts."}
          </p>
          <button className="button secondary" onClick={onHelp}>
            <CircleHelp size={17} />
            How Counterlane works
          </button>
        </section>
        <section className="settings-card">
          <span className="settings-icon">
            <ArrowDownToLine size={21} />
          </span>
          <h2>Keep a copy.</h2>
          <p>
            Download your loaded catalog and sales as a JSON backup. Catalog
            imports add products only; they don’t restore sales.
          </p>
          <button className="button secondary" onClick={onExport}>
            <ArrowDownToLine size={17} />
            Download backup
          </button>
          {demo && (
            <button
              className="text-button danger reset-button"
              onClick={onReset}
              disabled={busy}
            >
              Reset demo data
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title="Make yourself at home."
      subtitle="A few small things to get you going."
      onClose={onClose}
    >
      <div className="help-items">
        <div>
          <ScanLine />
          <section>
            <h3>One scan, one good start.</h3>
            <p>
              Use your phone camera, a barcode photo, or a USB scanner. USB
              scanners type into the search field and press Enter. Unknown
              barcodes open Add product.
            </p>
          </section>
        </div>
        <div>
          <Package />
          <section>
            <h3>Your shelves, your rules.</h3>
            <p>
              Add, edit, import and remove products in Catalog. Choose per-item
              pricing or price per kg. Weighted items need a weight entered from
              your own scale.
            </p>
          </section>
        </div>
        <div>
          <ReceiptText />
          <section>
            <h3>Record a sale.</h3>
            <p>
              Add items, review the order, and confirm payment was collected.
              Cash and external card are recordkeeping options. No payment is
              processed here.
            </p>
          </section>
        </div>
        <div>
          <LockKeyhole />
          <section>
            <h3>A private home for your store.</h3>
            <p>
              Real accounts use a shared backend with account-level access
              rules. Demo mode is separate and local to this browser. Sample
              barcodes are fictional.
            </p>
          </section>
        </div>
      </div>
      <p className="helper">
        Keyboard: Tab through controls, Enter to activate, and Escape to close
        dialogs. A lost connection shows an error; private sales are never
        silently queued offline.
      </p>
      <button className="button primary full-width" onClick={onClose}>
        Got it. Let’s get going.
      </button>
    </Dialog>
  );
}
