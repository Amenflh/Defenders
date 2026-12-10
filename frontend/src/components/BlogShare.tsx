"use client";

import { useEffect, useState } from "react";
import { countBlogViewAction } from "@/app/(site)/blog/actions";
import { Icon } from "./Icon";

/** Boutons de partage : Facebook, WhatsApp, LinkedIn, copie du lien (partage natif sur téléphone). */
export function BlogShare({ url, title, labels }: { url: string; title: string; labels: { share: string; copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  const encoded = encodeURIComponent(url);
  const links = [
    { name: "Facebook", icon: "facebook" as const, href: `https://www.facebook.com/sharer/sharer.php?u=${encoded}` },
    { name: "WhatsApp", icon: "phone" as const, href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
    { name: "LinkedIn", icon: "linkedin" as const, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}` },
  ];
  const button = "inline-flex min-h-11 items-center gap-2 border border-line px-4 text-xs uppercase tracking-[0.12em] text-mist transition-colors hover:border-gold hover:text-bone";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="me-2 text-xs uppercase tracking-[0.14em] text-mist">{labels.share}</span>
      {links.map((link) => (
        <a key={link.name} href={link.href} target="_blank" rel="noopener" className={button} aria-label={`${labels.share} : ${link.name}`}>
          <Icon name={link.icon} className="size-4" aria-hidden="true" />
          {link.name}
        </a>
      ))}
      <button
        type="button"
        className={button}
        onClick={async () => {
          if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
            await navigator.share({ title, url }).catch(() => undefined);
            return;
          }
          await navigator.clipboard?.writeText(url).catch(() => undefined);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2500);
        }}
      >
        {copied ? labels.copied : labels.copy}
      </button>
      <span role="status" className="sr-only">{copied ? labels.copied : ""}</span>
    </div>
  );
}

/** Compte une lecture par article et par session du navigateur. */
export function BlogViewPing({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `blog-view:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    void countBlogViewAction(slug);
  }, [slug]);
  return null;
}
