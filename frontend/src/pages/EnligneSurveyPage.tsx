import { useCallback, useEffect, useState } from "react";
import { getEnligneSurveyInventory, type EnligneSurveyOpportunity } from "../services/api";
import { useI18n } from "../i18n";
import LoadingIndicator from "../components/LoadingIndicator";

function safeEntryUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "enlignesurvey.com" || url.hostname.endsWith(".enlignesurvey.com")) ? url.toString() : null;
  } catch { return null; }
}

export default function EnligneSurveyPage() {
  const { language } = useI18n();
  const fa = language === "fa";
  const [items, setItems] = useState<EnligneSurveyOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await getEnligneSurveyInventory("all", 50);
      setItems(Array.isArray(result.data) ? result.data : []);
    } catch {
      setError(fa ? "دریافت فرصت‌های نظرسنجی ممکن نیست. کمی بعد دوباره تلاش کن." : "Survey opportunities are temporarily unavailable. Please try again shortly.");
    } finally { setLoading(false); }
  }, [fa]);
  useEffect(() => { void load(); }, [load]);
  const number = (value?: string | null) => {
    if (!value) return "—";
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString(fa ? "fa-IR" : "en-US", { maximumFractionDigits: 2 }) : "—";
  };
  return (
    <main className="page enligne-page" style={{ maxWidth: 1120, margin: "0 auto", padding: "40px 20px 96px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p style={{ color: "var(--color-accent, #16b8a6)", fontSize: 11, fontWeight: 800, letterSpacing: ".12em" }}>WALLET-FIND · ENLIGNE SURVEY</p>
          <h1>{fa ? "نظرسنجی‌ها و پیشنهادها" : "Surveys & Offers"}</h1>
          <p>{fa ? "فرصت‌های موجود را بررسی کن و در صورت تمایل وارد نظرسنجی شو." : "Explore available opportunities and choose whether to participate."}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>{fa ? "به‌روزرسانی" : "Refresh"}</button>
      </header>
      <p style={{ padding: 14, border: "1px solid var(--border-color, #334155)", borderRadius: 12, lineHeight: 1.7 }}>
        {fa ? "شرکت در نظرسنجی اختیاری است. موجود بودن و واجد شرایط بودن نهایی هنگام ورود توسط ارائه‌دهنده بررسی می‌شود. در این مرحله این صفحه فقط فرصت‌ها را نمایش می‌دهد؛ پاداش کاربر تا زمان فعال‌سازی و آزمایش جداگانه سیستم پرداخت، به موجودی کیف پول واریز نمی‌شود." : "Participation is optional. Final availability and eligibility are checked by the provider when you open an opportunity. This page currently displays opportunities only. Member rewards are not credited to wallet balances until a separate reward-payment flow has been enabled and tested."}
      </p>
      {loading && items.length === 0 && <div style={{ padding: 30 }}><LoadingIndicator label={fa ? "در حال دریافت فرصت‌ها…" : "Loading opportunities…"} /></div>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && items.length === 0 && <p>{fa ? "در حال حاضر فرصتی برای نمایش وجود ندارد." : "No opportunities are available right now."}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, marginTop: 20 }}>
        {items.map((item) => {
          const href = safeEntryUrl(item.entry_url);
          return <article key={item.id} style={{ border: "1px solid var(--border-color, #334155)", borderRadius: 16, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
            <small>{item.category ?? item.type}{item.network ? " · " + item.network : ""}</small>
            <h2 style={{ fontSize: 18, margin: 0 }}>{item.name}</h2>
            {item.description && <p style={{ lineHeight: 1.6 }}>{item.description}</p>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><small>{fa ? "زمان تقریبی" : "Estimated time"}</small><strong style={{ display: "block" }}>{item.loi ? number(item.loi) + (fa ? " دقیقه" : " min") : "—"}</strong></div>
              <div><small>{fa ? "پاداش اعلام‌شده" : "Displayed reward"}</small><strong style={{ display: "block" }}>{item.points ? number(item.points) + " " + (item.currency ?? "") : "—"}</strong></div>
            </div>
            <small>{fa ? "کشورهای هدف" : "Target countries"}: {(item.countries ?? []).join(", ") || "—"}</small>
            {href ? <a href={href} target="_blank" rel="noopener noreferrer">{fa ? "مشاهده و شروع" : "View & start"} ↗</a> : <small>{fa ? "لینک در دسترس نیست" : "Link unavailable"}</small>}
          </article>;
        })}
      </div>
    </main>
  );
}
