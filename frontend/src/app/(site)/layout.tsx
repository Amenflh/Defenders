import type { Metadata } from "next";
import { AutoReveal } from "@/components/AutoReveal";
import { CustomCursor } from "@/components/CustomCursor";
import { FloatingActions } from "@/components/FloatingActions";
import { FloatingRegister } from "@/components/FloatingRegister";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MetaPixel } from "@/components/MetaPixel";
import { SocialRail } from "@/components/SocialRail";
import { getCurrentUser } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { metaPixelId } from "@/lib/meta-pixel";
import { isTeam } from "@/lib/permissions";
import { ROUND_LOGO, brandIdentity, getContacts, getSiteSettings } from "@/lib/settings";
import { OG_LOCALE, getSeoSettings, homeSeo, jsonLd, siteUrl } from "@/lib/seo";
import { shareImageUrl, verificationCode } from "@/lib/seo-pages";

export async function generateMetadata(): Promise<Metadata> {
  const [settings, seo, { locale, t }] = await Promise.all([getSiteSettings(), getSeoSettings(), getDictionary()]);
  const { siteName, logoUrl = ROUND_LOGO } = brandIdentity(settings);
  const google = verificationCode(seo.googleVerification);
  const bing = verificationCode(seo.bingVerification);
  const shareImage = shareImageUrl(seo.shareImage);
  const { description } = homeSeo(settings, locale, t);

  return {
    title: { default: `${siteName} — Formations certifiantes`, template: `%s | ${siteName}` },
    description,
    icons: { icon: logoUrl },
    metadataBase: new URL(siteUrl()),
    openGraph: { type: "website", siteName, locale: OG_LOCALE[locale], images: [shareImage || logoUrl] },
    twitter: { card: shareImage ? "summary_large_image" : "summary" },
    // Site en test : caché à Google (admin › SEO).
    ...(seo.noindex ? { robots: { index: false, follow: false } } : {}),
    verification: { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) },
  };
}

/** Site marketing public. Les layouts enfants protégent les espaces client et administrateur. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, settings, { t }, contacts] = await Promise.all([getCurrentUser(), getSiteSettings(), getDictionary(), getContacts()]);
  const link = (key: "facebook" | "instagram" | "linkedin" | "tiktok" | "youtube") => contacts[key].href;
  const { logoUrl, brandName, brandDescriptor } = brandIdentity(settings);
  const identity = { logoUrl, brandName, brandDescriptor };
  const isAdmin = isTeam(user);
  // Les visites de l'équipe ne faussent pas les statistiques des publicités.
  const pixelId = isAdmin ? null : metaPixelId(settings.metaPixelId);

  // Fiche de l’académie pour Google (nom, logo, coordonnées, réseaux).
  const organization = jsonLd({
    "@type": "EducationalOrganization",
    name: `${brandName} ${brandDescriptor}`.trim(),
    url: siteUrl(),
    logo: new URL(logoUrl ?? ROUND_LOGO, siteUrl()).href,
    telephone: contacts.phone.label,
    email: contacts.email.label,
    address: { "@type": "PostalAddress", streetAddress: contacts.address.lines.join(", "), addressCountry: "TN" },
    sameAs: (["facebook", "instagram", "linkedin", "tiktok", "youtube"] as const).map(link).filter((href) => /^https:\/\//.test(href)),
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: organization }} />
      <Header user={user === "unavailable" ? null : user} identity={identity} />
      <main id="contenu" className="flex-1 pt-16 sm:pt-[4.5rem]">
        {children}
      </main>
      <Footer />
      <AutoReveal />
      <CustomCursor />
      {pixelId && <MetaPixel id={pixelId} />}
      <SocialRail
        label={t.floating.social}
        links={[
          { name: "facebook", label: "Facebook", href: link("facebook") },
          { name: "instagram", label: "Instagram", href: link("instagram") },
          { name: "linkedin", label: "LinkedIn", href: link("linkedin") },
          { name: "tiktok", label: "TikTok", href: link("tiktok") },
          { name: "youtube", label: "YouTube", href: link("youtube") },
        ]}
      />
      {!isAdmin && <FloatingRegister />}
      <FloatingActions
        viewer={
          user && user !== "unavailable"
            ? isTeam(user)
              ? { role: "admin" }
              : { role: "client", firstName: user.name.trim().split(/\s+/)[0] ?? "" }
            : { role: "guest" }
        }
      />
    </>
  );
}
