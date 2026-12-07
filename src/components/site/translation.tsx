import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Languages, LoaderCircle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { translateTexts } from "@/lib/translate.functions";
import { PageTranslator, type SiteLanguage } from "@/lib/page-translation";

const LANGUAGE_KEY = "site-language";
/** Shown (in Arabic) only when translation keeps failing; the page keeps trying by itself. */
const PROBLEM_NOTE = "تتعذّر ترجمة بعض النصوص الآن، وستتم إعادة المحاولة تلقائيًا.";

type SiteLanguageState = {
  language: SiteLanguage;
  setLanguage: (language: SiteLanguage) => void;
  busy: boolean;
  problem: string | null;
};

const Ctx = createContext<SiteLanguageState | null>(null);

/**
 * The language of the site («الترجمة»): Arabic (the original, right to left) or English (the page
 * translated, left to right). The choice is kept in the browser, so it stays while moving between
 * pages and on the next visit.
 */
export function SiteLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<SiteLanguage>("ar");
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const translator = useRef<PageTranslator | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(LANGUAGE_KEY) === "en") setLanguage("en");
    } catch {
      // Browser storage unavailable: the site stays in Arabic.
    }
    setHydrated(true);
    return () => translator.current?.stop();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.lang = language;
    root.dir = language === "en" ? "ltr" : "rtl";
    root.dataset["pageLang"] = language;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // The choice then lasts until the page is reloaded.
    }
    translator.current ??= new PageTranslator(async (texts) => (await translateTexts({ data: { texts } })).translations, setProblem, setBusy);
    if (language === "ar") setProblem(null);
    translator.current.setLanguage(language);
  }, [hydrated, language]);

  return (
    <Ctx.Provider value={{ language, setLanguage, busy, problem }}>
      {children}
      {/* A small loading sign while text is being translated; the page stays usable meanwhile. When
          translation keeps failing, a calm Arabic note says so (it is retried by itself). */}
      {language === "en" && (problem || busy) && (
        <div role="status" aria-live="polite" data-no-translate data-translation-progress className="pointer-events-none fixed bottom-4 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-ink/90 px-3 py-1.5 text-xs font-semibold text-ink-foreground shadow-lg print:hidden">
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
          {problem ? (
            <span dir="rtl" lang="ar" data-translation-notice>{PROBLEM_NOTE}</span>
          ) : (
            <span dir="ltr" lang="en">Translating…</span>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useSiteLanguage() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useSiteLanguage outside provider");
  return value;
}

/** The language shown, or Arabic where there is no language provider (e.g. a single component). */
export function useShownLanguage(): SiteLanguage {
  return useContext(Ctx)?.language ?? "ar";
}

const LANGUAGES: Array<{ value: SiteLanguage; label: string; hint: string }> = [
  { value: "ar", label: "العربية", hint: "Arabic" },
  { value: "en", label: "English", hint: "الإنجليزية" },
];

/** «الترجمة» in the reading toolbar: a menu to choose the language of the site. */
export function TranslationMenu() {
  const { language, setLanguage, busy, problem } = useSiteLanguage();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="الترجمة"
        data-translation-menu
        className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-ink-foreground/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      >
        {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Languages className="size-3.5" aria-hidden="true" />}
        <span className="hidden sm:inline">الترجمة</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40" data-no-translate>
        <DropdownMenuRadioGroup value={language} onValueChange={(value) => setLanguage(value as SiteLanguage)}>
          {LANGUAGES.map((item) => (
            <DropdownMenuRadioItem key={item.value} value={item.value} dir={item.value === "en" ? "ltr" : "rtl"} lang={item.value} className="gap-2">
              <span className="font-semibold">{item.label}</span>
              <span className="text-xs text-muted-foreground">({item.hint})</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {problem && language === "en" && (
          <p role="status" dir="rtl" lang="ar" className="mt-1 border-t border-border px-2 pt-1.5 text-xs text-muted-foreground">
            {PROBLEM_NOTE}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
