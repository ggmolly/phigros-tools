import { useState } from "react";
import { Avatar, Star, Toast, Toasts } from "../../src";

export default function ToastCase() {
  const [shown, setShown] = useState(["online", "update", "saved"]);
  const hide = (name: string) => () => setShown((all) => all.filter((each) => each !== name));
  return (
    // a page has it at its bottom, this box is one
    <div className="h-52 contain-layout">
      <Toasts>
        {shown.includes("online") && (
          <Toast seconds={10} onExpire={hide("online")}>
            <Avatar src="/avatars/Introduction.avif" className="size-6" />
            ggmolly is online
          </Toast>
        )}
        {shown.includes("update") && (
          <Toast seconds={10} onExpire={hide("update")}>
            <Star className="size-5" />
            <button type="button" onClick={hide("update")} className="hover:text-glow">
              Update ready
            </button>
          </Toast>
        )}
        {shown.includes("saved") && (
          <Toast seconds={5} onExpire={hide("saved")}>
            Saved
          </Toast>
        )}
      </Toasts>
    </div>
  );
}
