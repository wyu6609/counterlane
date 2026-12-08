import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Camera, ImagePlus, LoaderCircle, ScanLine, X } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import JsBarcode from "jsbarcode";
import { categories, uuid, validateProduct } from "./domain";
import type { Product } from "./domain";

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "brand-small" : ""}`}>
      <span className="brand-symbol">
        <i />
        <i />
        <i />
        <i />
        <i />
        <b />
      </span>
      {!small && (
        <span>
          counterlane<span className="brand-period">.</span>
        </span>
      )}
    </span>
  );
}
export function ProductArt({
  product,
  className = "",
}: {
  product: Pick<Product, "art" | "name" | "color">;
  className?: string;
}) {
  const id = useId().replaceAll(":", "");
  const { art } = product;
  let content: ReactNode;
  switch (art) {
    case "avocado":
      content = (
        <>
          <path
            d="M85 39C68 49 47 89 48 113c1 28 23 44 48 40 28-4 39-24 30-48-9-25-15-55-28-64-5-4-8-5-13-2"
            fill="#3b5940"
          />
          <path
            d="M87 49C75 57 56 92 57 112c1 21 17 32 37 29 23-3 31-18 24-38-8-22-12-45-22-52-4-3-6-4-9-2"
            fill="#c7d787"
          />
          <ellipse cx="87" cy="112" rx="20" ry="23" fill="#93603d" />
          <ellipse cx="82" cy="108" rx="13" ry="17" fill="#ad7950" />
          <path
            d="M143 65c-23 9-29 59-8 71 31 19 58-18 39-47-11-16-18-29-31-24"
            fill="#344d32"
          />
          <path
            d="M140 72c-16 10-18 43-5 51"
            fill="none"
            stroke="#72815a"
            strokeWidth="3"
          />
        </>
      );
      break;
    case "tomato":
      content = (
        <>
          <ellipse cx="88" cy="110" rx="43" ry="36" fill="#d76045" />
          <ellipse cx="139" cy="84" rx="35" ry="31" fill="#e5a445" />
          <ellipse cx="145" cy="130" rx="28" ry="25" fill="#bb5141" />
          <path
            d="m87 82-17-7 12 16-17 4 20 4 6 12 3-17 19-6-19-2 2-16z"
            fill="#4b6440"
          />
          <path d="m137 61-14-3 11 12 14 7-5-13 9-8z" fill="#5b7044" />
          <path
            d="M62 101c2-7 6-11 11-13"
            stroke="#ef9b79"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      );
      break;
    case "bread":
    case "baguette":
      content = (
        <g transform={art === "baguette" ? "rotate(-25 110 100)" : ""}>
          <path
            d="M40 115c-4-31 15-59 53-60 37-1 67 14 80 42 8 18-3 41-30 46-35 6-98-1-103-28"
            fill="#b97d41"
          />
          <path
            d="M43 106c2-26 21-43 52-43 35-1 64 14 73 36 6 16-7 28-33 31-38 4-78-1-92-13"
            fill="#d9b174"
          />
          <path
            d="m74 75 15 35m17-41 14 41m15-34 11 29"
            stroke="#f5e0b7"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="m73 73 13 25m19-30 11 29m17-21 9 21"
            stroke="#aa713c"
            strokeWidth="2"
          />
        </g>
      );
      break;
    case "eggs":
      content = (
        <>
          <path d="m37 100 127-8 15 45-127 11z" fill="#b9b4a0" />
          <path d="m45 99 115-5 11 32-118 12z" fill="#d2cbb6" />
          {[65, 103, 142].map((x, i) => (
            <g key={x}>
              <ellipse
                cx={x}
                cy={97 - i * 3}
                rx="17"
                ry="23"
                transform={`rotate(12 ${x} 95)`}
                fill={i === 1 ? "#e0bd91" : "#f5e4c9"}
              />
              <path
                d={`M${x - 9} ${90 - i * 3}q0-10 7-12`}
                stroke="#fff4e3"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          ))}
        </>
      );
      break;
    case "oil":
    case "water":
    case "juice": {
      const color =
        art === "oil" ? "#7c863d" : art === "juice" ? "#efad51" : "#81aaa5";
      content = (
        <>
          <path
            d="M95 42h32v33c0 6 17 10 17 23v54H78V98c0-13 17-17 17-23z"
            fill={color}
          />
          <path
            d="M97 49h8v33c0 8-16 12-16 24v40"
            stroke="#ffffff"
            opacity=".23"
            strokeWidth="5"
            fill="none"
          />
          <rect
            x="94"
            y="33"
            width="34"
            height="15"
            rx="3"
            fill={art === "oil" ? "#333e2b" : "#e2e8dd"}
          />
          <rect x="78" y="101" width="66" height="34" fill="#f7f4e8" />
          <text
            x="111"
            y="115"
            textAnchor="middle"
            fontSize="7"
            letterSpacing="2"
            fill="#53624c"
          >
            JUNIPER
          </text>
          <text x="111" y="128" textAnchor="middle" fontSize="8" fill="#53624c">
            {art === "oil"
              ? "OLIVE OIL"
              : art === "juice"
                ? "ORANGE"
                : "MINERAL"}
          </text>
          <path d="M161 121q-10-16 2-29 7 21-2 29" fill="#7a8b52" />
        </>
      );
      break;
    }
    case "milk":
      content = (
        <>
          <path d="m76 67 20-25h32l19 25v85H76z" fill="#e4cfaa" />
          <path d="m96 42 9 25v85H76V67z" fill="#d4ba92" />
          <path d="M76 72h71v58H76z" fill="#f5f2e4" />
          <text
            x="112"
            y="89"
            textAnchor="middle"
            fontSize="7"
            fill="#536548"
            letterSpacing="2"
          >
            JUNIPER
          </text>
          <text
            x="112"
            y="108"
            textAnchor="middle"
            fontSize="16"
            fill="#536548"
            fontWeight="700"
          >
            OAT
          </text>
          <text x="112" y="121" textAnchor="middle" fontSize="7" fill="#536548">
            MILK
          </text>
          <circle cx="132" cy="58" r="8" fill="#efede4" />
        </>
      );
      break;
    case "berry":
      content = (
        <>
          {[
            [79, 77],
            [127, 74],
            [103, 116],
            [148, 118],
            [60, 120],
          ].map(([x, y], i) => (
            <g key={i} transform={`rotate(${i * 17 - 20} ${x} ${y})`}>
              <path
                d={`M${x - 18} ${y}q18-19 36 0 0 17-18 32-18-15-18-32`}
                fill={i % 2 ? "#b74b48" : "#d06253"}
              />
              <path
                d={`m${x} ${y - 5}-13-8 6 13-7 3 15-4 10 5-6-12 5-7z`}
                fill="#5a7247"
              />
              {[-7, 3, 10].map((dx, j) => (
                <path
                  key={j}
                  d={`m${x + dx} ${y + 10 + j * 2} 0 3`}
                  stroke="#efc795"
                  strokeWidth="1.4"
                />
              ))}
            </g>
          ))}
        </>
      );
      break;
    case "butter":
    case "cheese":
      content = (
        <>
          <path d="m51 113 76-56 49 48-21 38-104-3z" fill="#f0ce77" />
          <path d="m51 113 104 9 21-17-49-48z" fill="#f8df97" />
          <path d="m51 113 104 9v21l-104-3z" fill="#d9b25d" />
          {art === "cheese" ? (
            [
              <ellipse key="a" cx="124" cy="95" rx="8" ry="5" fill="#dfb760" />,
              <ellipse key="b" cx="91" cy="109" rx="5" ry="3" fill="#dfb760" />,
            ]
          ) : (
            <path d="m59 108 19 28 76 9 10-12-95-13" fill="#f2f1e7" />
          )}
        </>
      );
      break;
    case "croissant":
      content = (
        <>
          <path
            d="M43 117q12-53 66-51 49 1 66 51l-24 11q-8-26-42-28-32-1-44 29z"
            fill="#bf8952"
          />
          <path d="m70 80 15 39 24-13 18 12 16-36-16-17-37 1z" fill="#ddb47a" />
          <path
            d="m89 69 20 37 18-40m-50 12 13 34m43-38-11 34"
            fill="none"
            stroke="#a8743d"
            strokeWidth="3"
          />
          <path
            d="m85 79 6-5m31 7 6-4m-21 5 4-5"
            stroke="#f8e8c8"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      );
      break;
    case "lemon":
      content = (
        <>
          <path
            d="M48 101q2-35 37-31 31 0 33 33-5 33-40 28-30-1-30-30"
            fill="#e6c74d"
          />
          <path
            d="M111 90q8-35 40-22 31 13 18 42-15 27-43 12-27-11-15-32"
            fill="#edda70"
          />
          <path d="M129 64q6-22 25-17-3 22-25 17" fill="#658754" />
          <path
            d="M61 91q5-11 16-11"
            stroke="#f3e494"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
          />
        </>
      );
      break;
    case "spinach":
      content = (
        <>
          {[
            [-32, 0, -35],
            [-9, -18, -12],
            [15, -11, 22],
            [35, 4, 50],
            [0, 14, 0],
          ].map(([x, y, rot], i) => (
            <g
              key={i}
              transform={`translate(${x} ${y}) rotate(${rot} 110 105)`}
            >
              <path
                d="M111 139c-33-15-29-60 0-79 30 23 27 63 0 79"
                fill={i % 2 ? "#6f9060" : "#52774c"}
              />
              <path
                d="M111 75v78m0-53-14-12m14 29 14-14"
                stroke="#97b27c"
                strokeWidth="2"
                fill="none"
              />
            </g>
          ))}
        </>
      );
      break;
    case "coffee":
    case "rice":
      content = (
        <>
          <path
            d="m76 46 66 0 14 106H64z"
            fill={art === "coffee" ? "#9a7554" : "#e4d9bb"}
          />
          <path d="M78 46h62l3 12H76z" fill="#6d624b" />
          <rect x="76" y="80" width="67" height="49" rx="2" fill="#f3f0e5" />
          <text
            x="109"
            y="96"
            textAnchor="middle"
            fontSize="7"
            fill="#475e48"
            letterSpacing="1.5"
          >
            JUNIPER
          </text>
          <text
            x="109"
            y="113"
            textAnchor="middle"
            fontSize="11"
            fill="#475e48"
            fontWeight="700"
          >
            {art === "coffee" ? "COFFEE" : "JASMINE"}
          </text>
          <text x="109" y="123" textAnchor="middle" fontSize="6" fill="#475e48">
            {art === "coffee" ? "HOUSE BLEND" : "LONG GRAIN RICE"}
          </text>
        </>
      );
      break;
    case "yogurt":
    case "mozzarella":
      content = (
        <>
          <path d="m68 75 12 72h63l13-72z" fill="#eff1e7" />
          <path d="m68 75 12 72h16l-6-72z" fill="#dde3d6" />
          <ellipse cx="112" cy="75" rx="46" ry="12" fill="#b9cbbb" />
          <ellipse cx="112" cy="72" rx="45" ry="10" fill="#e7eddf" />
          <text
            x="113"
            y="104"
            textAnchor="middle"
            fontSize="7"
            letterSpacing="1.5"
            fill="#54745d"
          >
            JUNIPER
          </text>
          <text
            x="113"
            y="121"
            textAnchor="middle"
            fontSize={art === "yogurt" ? 13 : 8}
            fontWeight="700"
            fill="#54745d"
          >
            {art === "yogurt" ? "GREEK" : "MOZZARELLA"}
          </text>
        </>
      );
      break;
    default:
      content = (
        <>
          <rect x="80" y="62" width="66" height="85" rx="12" fill="#c79b4a" />
          <rect x="78" y="51" width="70" height="17" rx="4" fill="#50603e" />
          <rect x="80" y="85" width="66" height="42" fill="#f4edda" />
          <text x="113" y="102" textAnchor="middle" fontSize="7" fill="#5c654c">
            JUNIPER
          </text>
          <text
            x="113"
            y="117"
            textAnchor="middle"
            fontSize="11"
            fill="#5c654c"
            fontWeight="700"
          >
            HONEY
          </text>
        </>
      );
  }
  return (
    <svg
      className={`product-art ${className}`}
      role="img"
      aria-label={product.name}
      viewBox="0 0 220 185"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <filter id={id}>
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width="220" height="185" fill={product.color} />
      <ellipse
        cx="110"
        cy="154"
        rx="57"
        ry="7"
        fill="#52623e"
        opacity=".13"
        filter={`url(#${id})`}
      />
      {content}
    </svg>
  );
}

export function Dialog({
  title,
  subtitle,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    dialog
      ?.querySelector<HTMLInputElement>(
        'form input:not([type="checkbox"]):not([type="hidden"]), form textarea',
      )
      ?.focus();
    return () => {
      dialog?.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog
      className={`dialog ${wide ? "dialog-wide" : ""}`}
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-head">
        <div>
          <h2 id={id}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current)
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height: 55,
        width: 1.6,
        margin: 12,
        fontSize: 12,
        background: "#ffffff",
        lineColor: "#162a23",
      });
  }, [value]);
  return (
    <svg
      ref={ref}
      role="img"
      aria-label={`Barcode ${value}`}
      className="barcode-svg"
    />
  );
}
export function ProductEditor({
  product,
  products,
  onSave,
  onClose,
  busy,
}: {
  product: Product;
  products: Product[];
  onSave: (p: Product) => Promise<boolean>;
  onClose: () => void;
  busy: boolean;
}) {
  const [form, setForm] = useState({
    ...product,
    price: product.priceCents ? (product.priceCents / 100).toFixed(2) : "",
    grams: String(product.weightGrams),
    stockValue: String(
      product.pricingMode === "weight" ? product.stock / 1000 : product.stock,
    ),
  });
  const [error, setError] = useState("");
  const exists = products.some((p) => p.id === product.id);
  return (
    <Dialog
      title={exists ? "Edit product" : "A new addition"}
      subtitle={
        exists
          ? "Keep the details on your shelf up to date."
          : "Scan it, name it, make it part of your store."
      }
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            const p = {
              ...product,
              name: form.name.trim(),
              barcode: form.barcode.trim(),
              category: form.category,
              pricingMode: form.pricingMode,
              priceCents: Math.round(Number(form.price) * 100),
              weightGrams: Number(form.grams),
              stock:
                form.pricingMode === "weight"
                  ? Math.round(Number(form.stockValue) * 1000)
                  : Number(form.stockValue),
            };
            validateProduct(p, products);
            if (await onSave(p)) onClose();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <label>
          Product name
          <input
            autoFocus
            required
            maxLength={100}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. House granola"
          />
        </label>
        <label>
          Barcode
          <input
            required
            value={form.barcode}
            onChange={(e) => setForm({ ...form, barcode: e.target.value })}
            placeholder="Scan or enter a barcode"
            maxLength={64}
          />
          <small>Barcodes stay as text, including leading zeros.</small>
        </label>
        <div className="form-grid">
          <label>
            Category
            <select
              value={form.category}
              onChange={(e) =>
                setForm({
                  ...form,
                  category: e.target.value as Product["category"],
                })
              }
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Sell by
            <select
              value={form.pricingMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  pricingMode: e.target.value as Product["pricingMode"],
                  stockValue: "0",
                })
              }
            >
              <option value="unit">Each / package</option>
              <option value="weight">Weight (per kg)</option>
            </select>
          </label>
        </div>
        <div className="form-grid">
          <label>
            {form.pricingMode === "weight"
              ? "Price per kg ($)"
              : "Price per item ($)"}
            <input
              required
              type="number"
              min="0.01"
              max="100000"
              step="0.01"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
            />
          </label>
          <label>
            {form.pricingMode === "weight"
              ? "Typical portion (g)"
              : "Package weight (g)"}
            <input
              required
              type="number"
              min="1"
              max="1000000"
              step="1"
              value={form.grams}
              onChange={(e) => setForm({ ...form, grams: e.target.value })}
            />
          </label>
        </div>
        <label>
          {form.pricingMode === "weight"
            ? "Stock on hand (kg)"
            : "Stock on hand (items)"}
          <input
            required
            type="number"
            min="0"
            max={form.pricingMode === "weight" ? 100000 : 100000000}
            step={form.pricingMode === "weight" ? "0.001" : "1"}
            value={form.stockValue}
            onChange={(e) => setForm({ ...form, stockValue: e.target.value })}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={18} /> : null}
            {exists ? "Save changes" : "Add to catalog"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function freshProduct(merchantId: string, barcode = ""): Product {
  return {
    id: uuid(),
    merchantId,
    barcode,
    name: "",
    category: "Pantry",
    priceCents: 0,
    weightGrams: 100,
    stock: 1,
    pricingMode: "unit",
    active: true,
    art: "jar",
    color: "#e8ede5",
  };
}

export function Scanner({
  onResult,
  onClose,
}: {
  onResult: (barcode: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const [active, setActive] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [code, setCode] = useState("");
  const alive = useRef(true),
    found = useRef(false);
  function stop() {
    controls.current?.stop();
    controls.current = null;
    const stream = video.current?.srcObject;
    if (stream instanceof MediaStream)
      stream.getTracks().forEach((t) => t.stop());
  }
  useEffect(() => {
    alive.current = true;
    const hide = () => {
      if (document.hidden) {
        stop();
        setActive(false);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      alive.current = false;
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function start() {
    setError("");
    setLoading(true);
    found.current = false;
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          "Camera scanning needs HTTPS and a supported browser. Enter the barcode below or scan a photo.",
        );
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader();
      const c = await reader.decodeFromConstraints(
        {
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        video.current!,
        (result) => {
          if (result && !found.current && alive.current) {
            found.current = true;
            stop();
            onResult(result.getText().trim());
          }
        },
      );
      if (!alive.current || found.current) c.stop();
      else {
        controls.current = c;
        setActive(true);
      }
    } catch (err) {
      if (alive.current)
        setError(
          (err as Error).name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access in your browser, or use the photo or manual option."
            : (err as Error).name === "NotFoundError"
              ? "No camera found. Use a USB scanner, photo, or manual barcode entry."
              : (err as Error).message,
        );
    } finally {
      if (alive.current) setLoading(false);
    }
  }
  async function readPhoto(file: File) {
    stop();
    setActive(false);
    setError("");
    setLoading(true);
    let url = "";
    try {
      if (!file.type.startsWith("image/"))
        throw new Error("Choose a photo of a barcode.");
      if (file.size > 15 * 1024 * 1024)
        throw new Error("Choose an image smaller than 15 MB.");
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      url = URL.createObjectURL(file);
      const r = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      if (alive.current) onResult(r.getText().trim());
    } catch {
      if (alive.current)
        setError(
          "No readable barcode found. Try a sharp, well-lit photo or enter the code below.",
        );
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (alive.current) setLoading(false);
    }
  }
  return (
    <Dialog
      title="Scan something good"
      subtitle="Point your camera at a product barcode."
      onClose={onClose}
    >
      <div className={`camera-view ${active ? "camera-active" : ""}`}>
        <video
          ref={video}
          playsInline
          muted
          aria-label="Barcode camera preview"
        />
        <div className="scan-frame">
          <ScanLine size={48} />
        </div>
        {!active && <span>Your camera stays on your device</span>}
      </div>
      <div className="scan-controls">
        <button
          className="button primary"
          disabled={loading}
          onClick={() => (active ? (stop(), setActive(false)) : void start())}
        >
          {loading ? (
            <LoaderCircle className="spin" size={17} />
          ) : (
            <Camera size={17} />
          )}
          {active ? "Stop camera" : "Start camera"}
        </button>
        <label className="button secondary file-button">
          <ImagePlus size={17} />
          Scan a photo
          <input
            type="file"
            accept="image/*"
            disabled={loading}
            onChange={(e) => {
              if (e.target.files?.[0]) void readPhoto(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="divider-text">or enter the barcode</div>
      <form
        className="manual-scan"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) {
            stop();
            onResult(code.trim());
          }
        }}
      >
        <input
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Barcode number"
          aria-label="Barcode number"
          maxLength={64}
        />
        <button className="button primary" disabled={!code.trim()}>
          Find product
        </button>
      </form>
      <p className="helper">
        EAN, UPC, Code 128 and QR codes supported. Unknown codes can be added to
        your catalog.
      </p>
    </Dialog>
  );
}
