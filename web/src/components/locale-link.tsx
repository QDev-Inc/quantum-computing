"use client";

import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { localizePath, useLocale } from "@/i18n";

type LocaleLinkProps = Omit<LinkProps, "href"> &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    /** A site-relative path, written as the English one ("/glossary"). */
    href: string;
    children: ReactNode;
  };

/**
 * A <Link> that follows the reader's language: a path with a Spanish twin
 * points at /es/… while the page is in Spanish, and at the bare path in
 * English. Any other path passes through untouched. Use it for every link to
 * the home page, the glossary, pricing, privacy and the changelog, so a
 * Spanish reader (and a crawler on a Spanish page) stays on Spanish URLs.
 */
export function LocaleLink({ href, ...rest }: LocaleLinkProps) {
  const { locale } = useLocale();
  return <Link href={localizePath(href, locale)} {...rest} />;
}
