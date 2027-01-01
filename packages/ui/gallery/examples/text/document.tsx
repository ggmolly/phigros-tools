import {
  DocumentCode,
  DocumentLink,
  DocumentList,
  DocumentPre,
  DocumentQuote,
  DocumentText,
  Header,
  HeaderLine,
  HeaderNote,
  HeaderTitle,
} from "../../../src";
import type { Values } from "../../controls";

export const about = "A text to read, such as a mod's page or a changelog.";

export const controls = { title: "Timing bar", version: "1.4.0" } as const;

export function Sandbox({ title, version }: Values<typeof controls>) {
  return (
    <article className="grid gap-3">
      <Header>
        <HeaderTitle>{title}</HeaderTitle>
        <HeaderLine />
        <HeaderNote>{version}</HeaderNote>
      </Header>
      <DocumentText>
        Shows how <strong>early</strong> or <em>late</em> each note was hit, with{" "}
        <DocumentCode>toast</DocumentCode> and{" "}
        <DocumentLink href="https://docs.phigros.tools">a link</DocumentLink>.
      </DocumentText>
      <DocumentQuote>It hides while the song is paused.</DocumentQuote>
      <DocumentPre>{'local size = setting("Size", 1.0, { 0.5, 2 })'}</DocumentPre>
    </article>
  );
}

export function AChangelog() {
  return (
    <article className="grid gap-3">
      <HeaderTitle>What's new</HeaderTitle>
      <DocumentList>
        <li>Rooms take fan charts</li>
        <li>
          The editor got
          <DocumentList>
            <li>a faster timeline</li>
            <li>colors for each line</li>
          </DocumentList>
        </li>
        <li>Fewer bugs</li>
      </DocumentList>
    </article>
  );
}

export function LinesOfCode() {
  return (
    <DocumentPre>{`on("update", function()
  if playing then
    label.text = ("%.2f ms"):format(offset)
  end
end)`}</DocumentPre>
  );
}
