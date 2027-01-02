import { DocumentText, HeaderTitle } from "judgeline";
import type { ReactNode } from "react";
import { Page } from "./chrome";
import { Section } from "./primitives";

/** One of the pages of rules, as wide as it's read. */
export function Legal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Page>
      <Section level={1} title={title} className="mx-auto max-w-5xl">
        {children}
      </Section>
    </Page>
  );
}

export function Part({
  title,
  text = [],
  children,
}: {
  title: string;
  text?: string[];
  children?: ReactNode;
}) {
  return (
    <>
      <HeaderTitle className="mt-7 mb-2 text-xl">{title}</HeaderTitle>
      {text.map((line) => (
        <DocumentText key={line} className="mt-3 max-w-208">
          {line}
        </DocumentText>
      ))}
      {children}
    </>
  );
}
