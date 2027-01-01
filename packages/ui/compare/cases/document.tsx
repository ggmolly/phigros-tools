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
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "../../src";

export default function DocumentCase() {
  return (
    <article className="grid max-w-2xl gap-3">
      <Header>
        <HeaderTitle>Timing bar</HeaderTitle>
        <HeaderLine />
        <HeaderNote>1.4.0</HeaderNote>
      </Header>
      <DocumentText>
        Shows how <strong>early</strong> or <em>late</em> each note was hit, with{" "}
        <DocumentCode>toast</DocumentCode> and{" "}
        <DocumentLink href="https://docs.phigros.tools">a link</DocumentLink>.
      </DocumentText>
      <HeaderTitle level={3} className="font-semibold text-lg">
        Settings
      </HeaderTitle>
      <DocumentList>
        <li>
          Its size
          <DocumentList>
            <li>From 0.5 to 2</li>
          </DocumentList>
        </li>
      </DocumentList>
      <DocumentQuote>It hides while the song is paused.</DocumentQuote>
      <DocumentPre>{'local size = setting("Size", 1.0, { 0.5, 2 })'}</DocumentPre>
      <Table>
        <thead>
          <TableRow>
            <TableHeader>Judgment</TableHeader>
            <TableHeader>Window</TableHeader>
          </TableRow>
        </thead>
        <tbody>
          <TableRow>
            <TableCell>Perfect</TableCell>
            <TableCell>80 ms</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Good</TableCell>
            <TableCell>160 ms</TableCell>
          </TableRow>
        </tbody>
      </Table>
      <hr className="border-line" />
    </article>
  );
}
