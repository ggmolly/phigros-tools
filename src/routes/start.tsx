import { createFileRoute, redirect } from "@tanstack/react-router";

// bringing a save over is a step of /phigrospp since, older versions of the game still open this address
export const Route = createFileRoute("/start")({
  beforeLoad: () => {
    throw redirect({ to: "/phigrospp", search: { step: "save" }, statusCode: 301 });
  },
});
