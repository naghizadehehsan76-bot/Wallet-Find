import { useCallback, useEffect, useState } from "react";
import { getEnligneSurveyInventory, type EnligneSurveyOpportunity } from "../services/api";
import { useI18n, type Language } from "../i18n";
import LoadingIndicator from "../components/LoadingIndicator";

const copy: Record<Language, { title: string; intro: string; refresh: string; notice: string; loading: string; error: string; empty: string; time: string; reward: string; countries: string; start: string; unavailable: string }> = {
  fa: { title: "نظرسنجی‌ها و پیشنهادها", intro: "فرصت‌های موجود را بررسی کن و در صورت تمایل وارد نظرسنجی شو.", refresh: "به‌روزرسانی", notice: "شرکت در نظرسنجی اختیاری است. موجود بودن و واجد شرایط بودن نهایی هنگام ورود توسط ارائه‌دهنده بررسی می‌شود. در این مرحله این صفحه فقط فرصت‌ها را نمایش می‌دهد؛ پاداش کاربر تا زمان فعال‌سازی و آزمایش جداگانه سیستم پرداخت، به موجودی کیف پول واریز نمی‌شود.", loading: "در حال دریافت فرصت‌ها…", error: "دریافت فرصت‌های نظرسنجی ممکن نیست. کمی بعد دوباره تلاش کن.", empty: "در حال حاضر فرصتی برای نمایش وجود ندارد.", time: "زمان تقریبی", reward: "پاداش اعلام‌شده", countries: "کشورهای هدف", start: "مشاهده و شروع", unavailable: "لینک در دسترس نیست" },
  en: { title: "Surveys & Offers", intro: "Explore available opportunities and choose whether to participate.", refresh: "Refresh", notice: "Participation is optional. Final availability and eligibility are checked by the provider when you open an opportunity. This page currently displays opportunities only. Member rewards are not credited to wallet balances until a separate reward-payment flow has been enabled and tested.", loading: "Loading opportunities…", error: "Survey opportunities are temporarily unavailable. Please try again shortly.", empty: "No opportunities are available right now.", time: "Estimated time", reward: "Displayed reward", countries: "Target countries", start: "View & start", unavailable: "Link unavailable" },
  de: { title: "Umfragen & Angebote", intro: "Entdecke verfügbare Angebote und entscheide selbst, ob du teilnehmen möchtest.", refresh: "Aktualisieren", notice: "Die Teilnahme ist freiwillig. Verfügbarkeit und Teilnahmeberechtigung werden beim Öffnen vom Anbieter geprüft. Diese Seite zeigt derzeit nur Angebote; Nutzerprämien werden erst nach Aktivierung und Prüfung eines separaten Auszahlungsablaufs dem Wallet gutgeschrieben.", loading: "Angebote werden geladen…", error: "Umfrageangebote sind vorübergehend nicht verfügbar. Bitte versuche es später erneut.", empty: "Derzeit sind keine Angebote verfügbar.", time: "Geschätzte Dauer", reward: "Angezeigte Prämie", countries: "Zielländer", start: "Ansehen & starten", unavailable: "Link nicht verfügbar" },
  es: { title: "Encuestas y ofertas", intro: "Explora las oportunidades disponibles y decide si quieres participar.", refresh: "Actualizar", notice: "La participación es voluntaria. El proveedor comprueba la disponibilidad y los requisitos al abrir cada oportunidad. Esta página solo muestra oportunidades por ahora; las recompensas no se abonarán al monedero hasta activar y probar un proceso de pago independiente.", loading: "Cargando oportunidades…", error: "Las encuestas no están disponibles temporalmente. Inténtalo de nuevo más tarde.", empty: "No hay oportunidades disponibles en este momento.", time: "Tiempo estimado", reward: "Recompensa mostrada", countries: "Países objetivo", start: "Ver y comenzar", unavailable: "Enlace no disponible" },
  fr: { title: "Sondages et offres", intro: "Découvrez les opportunités disponibles et choisissez librement d’y participer.", refresh: "Actualiser", notice: "La participation est facultative. Le fournisseur vérifie la disponibilité et l’éligibilité à l’ouverture. Cette page affiche uniquement les opportunités pour le moment ; les récompenses ne seront créditées au portefeuille qu’après activation et test d’un processus de paiement distinct.", loading: "Chargement des opportunités…", error: "Les sondages sont temporairement indisponibles. Réessayez un peu plus tard.", empty: "Aucune opportunité n’est disponible pour le moment.", time: "Durée estimée", reward: "Récompense affichée", countries: "Pays ciblés", start: "Voir et commencer", unavailable: "Lien indisponible" },
  ar: { title: "الاستبيانات والعروض", intro: "تصفّح الفرص المتاحة واختر ما إذا كنت ترغب في المشاركة.", refresh: "تحديث", notice: "المشاركة اختيارية. يتحقق المزوّد من التوفر والأهلية عند فتح الفرصة. تعرض هذه الصفحة الفرص فقط حالياً؛ ولن تُضاف مكافآت المستخدمين إلى المحفظة حتى يتم تفعيل واختبار نظام دفع منفصل.", loading: "جارٍ تحميل الفرص…", error: "الاستبيانات غير متاحة مؤقتاً. حاول مرة أخرى لاحقاً.", empty: "لا توجد فرص متاحة حالياً.", time: "الوقت التقريبي", reward: "المكافأة المعروضة", countries: "الدول المستهدفة", start: "عرض وبدء", unavailable: "الرابط غير متاح" },
  tr: { title: "Anketler ve teklifler", intro: "Mevcut fırsatları incele ve katılmak isteyip istemediğine karar ver.", refresh: "Yenile", notice: "Katılım isteğe bağlıdır. Sağlayıcı, fırsatı açtığında uygunluğu ve kullanılabilirliği kontrol eder. Bu sayfa şimdilik yalnızca fırsatları gösterir; kullanıcı ödülleri ayrı bir ödeme akışı etkinleştirilip test edilene kadar cüzdana aktarılmaz.", loading: "Fırsatlar yükleniyor…", error: "Anket fırsatları geçici olarak kullanılamıyor. Lütfen daha sonra tekrar dene.", empty: "Şu anda gösterilecek fırsat yok.", time: "Tahmini süre", reward: "Gösterilen ödül", countries: "Hedef ülkeler", start: "Görüntüle ve başla", unavailable: "Bağlantı kullanılamıyor" },
  pt: { title: "Pesquisas e ofertas", intro: "Explore as oportunidades disponíveis e escolha se deseja participar.", refresh: "Atualizar", notice: "A participação é opcional. O fornecedor verifica a disponibilidade e a elegibilidade quando você abre uma oportunidade. Esta página apenas apresenta oportunidades por enquanto; as recompensas não serão creditadas na carteira até que um fluxo de pagamento separado seja ativado e testado.", loading: "Carregando oportunidades…", error: "As pesquisas estão temporariamente indisponíveis. Tente novamente mais tarde.", empty: "Não há oportunidades disponíveis no momento.", time: "Tempo estimado", reward: "Recompensa exibida", countries: "Países-alvo", start: "Ver e começar", unavailable: "Link indisponível" },
};

function safeEntryUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "enlignesurvey.com" || url.hostname.endsWith(".enlignesurvey.com")) ? url.toString() : null;
  } catch { return null; }
}

export default function EnligneSurveyPage() {
  const { language } = useI18n();
  const fa = language === "fa";
  const labels = copy[language] ?? copy.en;
  const [items, setItems] = useState<EnligneSurveyOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await getEnligneSurveyInventory("all", 50);
      setItems(Array.isArray(result.data) ? result.data : []);
    } catch { setError(labels.error); }
    finally { setLoading(false); }
  }, [labels.error]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const number = (value?: string | null) => {
    if (!value) return "—";
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString(fa ? "fa-IR" : language, { maximumFractionDigits: 2 }) : "—";
  };
  return (
    <main className="page enligne-page" style={{ maxWidth: 1120, margin: "0 auto", padding: "40px 20px 96px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p style={{ color: "var(--color-accent, #16b8a6)", fontSize: 11, fontWeight: 800, letterSpacing: ".12em" }}>WALLET-FIND · ENLIGNE SURVEY</p>
          <h1>{labels.title}</h1>
          <p>{labels.intro}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>{labels.refresh}</button>
      </header>
      <p style={{ padding: 14, border: "1px solid var(--border-color, #334155)", borderRadius: 12, lineHeight: 1.7 }}>{labels.notice}</p>
      {loading && items.length === 0 && <div style={{ padding: 30 }}><LoadingIndicator label={labels.loading} /></div>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && items.length === 0 && <p>{labels.empty}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16, marginTop: 20 }}>
        {items.map((item) => {
          const href = safeEntryUrl(item.entry_url);
          return <article key={item.id} style={{ border: "1px solid var(--border-color, #334155)", borderRadius: 16, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
            <small>{item.category ?? item.type}{item.network ? " · " + item.network : ""}</small>
            <h2 style={{ fontSize: 18, margin: 0 }}>{item.name}</h2>
            {item.description && <p style={{ lineHeight: 1.6 }}>{item.description}</p>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><small>{labels.time}</small><strong style={{ display: "block" }}>{item.loi ? number(item.loi) + (fa ? " دقیقه" : " min") : "—"}</strong></div>
              <div><small>{labels.reward}</small><strong style={{ display: "block" }}>{item.points ? number(item.points) + " " + (item.currency ?? "") : "—"}</strong></div>
            </div>
            <small>{labels.countries}: {(item.countries ?? []).join(", ") || "—"}</small>
            {href ? <a href={href} target="_blank" rel="noopener noreferrer">{labels.start} ↗</a> : <small>{labels.unavailable}</small>}
          </article>;
        })}
      </div>
    </main>
  );
}
