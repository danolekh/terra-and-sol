import * as React from "react";
import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { cn } from "#/lib/utils";

export function Breadcrumb({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <nav
      aria-label="breadcrumb"
      className={cn(
        "text-[11px] uppercase tracking-[0.04em] text-ink-soft",
        className,
      )}
      {...props}
    />
  );
}

export function BreadcrumbList({
  className,
  ...props
}: React.HTMLAttributes<HTMLOListElement>) {
  return (
    <ol
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        className,
      )}
      {...props}
    />
  );
}

export function BreadcrumbItem({
  className,
  ...props
}: React.HTMLAttributes<HTMLLIElement>) {
  return (
    <li
      className={cn("inline-flex items-center", className)}
      {...props}
    />
  );
}

type BreadcrumbLinkProps = LinkProps & {
  className?: string;
  children?: React.ReactNode;
};

export function BreadcrumbLink({
  className,
  ...props
}: BreadcrumbLinkProps) {
  return (
    <Link
      className={cn("text-ink-soft hover:text-navy transition-colors", className)}
      {...(props as LinkProps)}
    />
  );
}

export function BreadcrumbPage({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      aria-current="page"
      className={cn("text-navy font-semibold", className)}
      {...props}
    />
  );
}

export function BreadcrumbSeparator({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      role="presentation"
      aria-hidden
      className={cn("opacity-40 select-none mx-2", className)}
      {...props}
    >
      {children ?? "/"}
    </span>
  );
}
