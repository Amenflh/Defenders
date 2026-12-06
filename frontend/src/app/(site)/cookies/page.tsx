import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";
import { getDictionary } from "@/lib/i18n/server";
import { metaPixelId } from "@/lib/meta-pixel";
import { getSiteSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDictionary();
  return { title: t.pages.legal.cookies.title, description: t.pages.legal.cookies.description };
}

export default async function CookiesPage() {
  const [settings, { locale, t }] = await Promise.all([getSiteSettings(), getDictionary()]);
  const L = t.pages.legal;
  // Le texte personnalisé dans l'admin est rédigé en français : il n'est affiché qu'en français.
  const text = locale === "fr" && typeof settings.cookies === "string" && settings.cookies ? settings.cookies : "";
  // Pixel Meta actif : la page le dit (sauf si le texte de l'admin en parle déjà).
  const pixel = !!metaPixelId(settings.metaPixelId);
  const pixelNotice = pixel && !/pixel/i.test(text);
  const sections = L.cookies.sections.map(([title, body], index): [string, string] => [title, pixel && index === 0 ? L.metaPixel.necessary : body]);
  return (
    <>
      <PageIntro eyebrow={L.eyebrow} title={L.cookies.title} />
      <section className="py-16 lg:py-20">
        <article className="container-site max-w-4xl space-y-8 text-sm leading-7 text-mist">
          {text && pixelNotice && <PixelNotice title={L.metaPixel.title} body={L.metaPixel.body} />}
          {text ? <p className="whitespace-pre-line">{text}</p> : (
            <>
              {sections.map(([title, body]) => (
                <section key={title}>
                  <h2 className="mb-3 font-display text-xl uppercase text-bone">{title}</h2>
                  <p>{body}</p>
                </section>
              ))}
              {pixelNotice && <PixelNotice title={L.metaPixel.title} body={L.metaPixel.body} />}
              <Link href="/politique-de-confidentialite" className="inline-flex text-gold hover:text-bone">
                {L.cookies.link}
              </Link>
            </>
          )}
        </article>
      </section>
    </>
  );
}

function PixelNotice({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-xl uppercase text-bone">{title}</h2>
      <p>{body}</p>
    </section>
  );
}
