import { createLink } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BreadcrumbLink,
  ButtonLink,
  CardLink,
  DocumentLink,
  GalleryLink,
  ListLink,
  MenuLink,
  SettingLink,
  TabLink,
} from "judgeline";
import type { ComponentProps } from "react";

// Judgeline's links, going to a page of the site without loading it whole
export const ToButton = createLink(ButtonLink);
/** `current` says it's the one shown, where the router would mark every page over the one shown as well. */
export const ToTab = createLink(
  ({ current, ...props }: { current?: boolean } & ComponentProps<"a">) => (
    <TabLink {...props} aria-current={(current ?? props["aria-current"]) ? "page" : undefined} />
  ),
);
export const ToCard = createLink(CardLink);
export const ToList = createLink(ListLink);
export const ToGallery = createLink(GalleryLink);
export const ToMenu = createLink(MenuLink);
export const ToSetting = createLink(SettingLink);
export const ToBreadcrumb = createLink(BreadcrumbLink);
/** One in a sentence. */
export const ToText = createLink(DocumentLink);

/** A page further down, its name before an arrow. */
export const ToMore = createLink(({ children, ...props }: ComponentProps<"a">) => (
  <ButtonLink look="glass" {...props}>
    {children}
    <ArrowRight className="size-5" />
  </ButtonLink>
));

export const ToBack = createLink(({ children, ...props }: ComponentProps<"a">) => (
  <ButtonLink look="glass" {...props}>
    <ArrowLeft className="size-5" />
    {children}
  </ButtonLink>
));
