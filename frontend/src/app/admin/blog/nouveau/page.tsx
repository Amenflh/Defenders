import type { Metadata } from "next";
import Link from "next/link";
import { siteUrl } from "@/lib/seo";
import { BlogEditor } from "../BlogEditor";
import { EMPTY_POST } from "../data";
import { editorOptions } from "../shared";

export const metadata: Metadata = { title: "Nouvel article · Espace admin" };

export default async function NewPostPage() {
  const { formations, categories } = await editorOptions();
  return (
    <section>
      <p className="eyebrow text-gold"><Link href="/admin/blog" className="hover:text-bone">← Blog</Link></p>
      <h1 className="mt-2 mb-8 font-display text-2xl uppercase text-bone">Nouvel article</h1>
      <BlogEditor id={null} initial={EMPTY_POST} formations={formations} categories={categories} siteUrl={siteUrl()} />
    </section>
  );
}
