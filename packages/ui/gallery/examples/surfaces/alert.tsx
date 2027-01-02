import { useState } from "react";
import { Alert, Button, DocumentLink } from "../../../src";
import type { Values } from "../../controls";

export const about = "Something to know before going on, where it matters in the page.";

export const controls = {
  look: ["warning", "danger", "success", "info"],
  text: "A player already has this name.",
} as const;

export function Sandbox({ look, text }: Values<typeof controls>) {
  return <Alert look={look}>{text}</Alert>;
}

export function WithATitle() {
  return (
    <Alert look="danger">
      <h3 className="text-lg">This replay isn't yours</h3>
      <p className="text-white">
        It was played by another profile.{" "}
        <DocumentLink href="https://phigros.tools">See who</DocumentLink>
      </p>
    </Alert>
  );
}

export function SaidOnceItShows() {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid justify-items-start gap-4">
      <Button onClick={() => setFailed(!failed)}>{failed ? "Try again" : "Send"}</Button>
      {failed && (
        <Alert role="alert" look="danger">
          The server didn't answer.
        </Alert>
      )}
    </div>
  );
}
