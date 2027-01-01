import { useState } from "react";
import {
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogTitle,
  Star,
  Toast,
  Toaster,
  Toasts,
  toast,
} from "../../../src";
import type { Values } from "../../controls";
import { AVATAR } from "../../data";

export const about =
  "Says something at the bottom of the page for a few seconds, from anywhere in the code. Pointing at it keeps it there.";

export const controls = { text: "Saved", seconds: { min: 1, max: 15, value: 5 } } as const;

export function Sandbox({ text, seconds }: Values<typeof controls>) {
  return (
    <div className="flex justify-center">
      <Button onClick={() => toast(text, { seconds })}>Save</Button>
      <Toaster />
    </div>
  );
}

export function TakenAwaySooner() {
  const send = () => {
    const done = toast("Sending the replay", { seconds: 60 });
    setTimeout(() => {
      done();
      toast("Replay sent", { className: "plate-white text-ink" });
    }, 1500);
  };
  return (
    <div>
      <Button onClick={send}>Send the replay</Button>
    </div>
  );
}

export function OverADialog() {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Button onClick={() => setShown(true)}>Rename</Button>
      <Dialog modal={shown} onClose={() => setShown(false)}>
        <DialogHead>
          <DialogTitle>Rename the room</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <DialogActions>
          <Button onClick={() => toast("This name is taken")}>Rename</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

export function InAListOfYours() {
  const [shown, setShown] = useState(["online", "update"]);
  const hide = (name: string) => setShown((all) => all.filter((each) => each !== name));
  return (
    <div className="grid h-40 content-start justify-center">
      <Button look="glass" onClick={() => setShown(["online", "update"])}>
        Show them again
      </Button>
      <Toasts>
        {shown.includes("online") && (
          <Toast seconds={20} onExpire={() => hide("online")}>
            <Avatar src={AVATAR} className="size-6" />
            ggmolly is online
          </Toast>
        )}
        {shown.includes("update") && (
          <Toast seconds={20} onExpire={() => hide("update")}>
            <Star className="size-5" />
            <button
              type="button"
              onClick={() => hide("update")}
              className="cursor-pointer hover:text-glow"
            >
              Update ready
            </button>
          </Toast>
        )}
      </Toasts>
    </div>
  );
}
