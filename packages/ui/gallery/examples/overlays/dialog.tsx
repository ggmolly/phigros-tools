import { useState } from "react";
import {
  Button,
  Cross,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  Eye,
  Field,
  FieldLabel,
  Input,
  Tile,
  Tiles,
  Users,
} from "../../../src";
import type { Values } from "../../controls";

export const about =
  "A popup over the page. Escape closes it, and the focus goes back to what opened it.";

export const controls = {
  title: "Delete replay",
  text: "It can't be brought back once it's gone.",
  danger: true,
} as const;

export function Sandbox({ title, text, danger }: Values<typeof controls>) {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>{title}</DialogTitle>
      </DialogHead>
      <DialogText>{text}</DialogText>
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button look={danger ? "danger" : "white"}>OK</Button>
      </DialogActions>
    </Dialog>
  );
}

export function OverThePage() {
  const [shown, setShown] = useState(false);
  const [answer, setAnswer] = useState("");
  const close = (said: string) => {
    setAnswer(said);
    setShown(false);
  };
  return (
    <div className="flex items-center gap-4">
      <Button onClick={() => setShown(true)}>Delete</Button>
      <span role="status">{answer}</span>
      <Dialog modal={shown} onClose={() => setShown(false)}>
        <DialogHead>
          <DialogTitle>Delete replay</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <DialogText>It can't be brought back once it's gone.</DialogText>
        <DialogActions>
          <Button look="glass" onClick={() => close("Kept")}>
            Cancel
          </Button>
          <Button look="danger" onClick={() => close("Deleted")}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

export function WithAForm() {
  const [shown, setShown] = useState(false);
  const [name, setName] = useState("Warmup");
  const save = (form: FormData) => {
    setName(String(form.get("name")));
    setShown(false);
  };
  return (
    <div className="flex items-center gap-4">
      <span className="text-xl">{name}</span>
      <Button look="glass" onClick={() => setShown(true)}>
        Rename
      </Button>
      <Dialog modal={shown} onClose={() => setShown(false)}>
        <DialogHead>
          <DialogTitle>Rename</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <form action={save} className="grid gap-5">
          <Field>
            <FieldLabel>Name</FieldLabel>
            <Input name="name" defaultValue={name} required />
          </Field>
          <DialogActions>
            <Button type="submit">Save</Button>
          </DialogActions>
        </form>
      </Dialog>
    </div>
  );
}

export function WithThingsToDo() {
  const [shown, setShown] = useState(false);
  const close = () => setShown(false);
  return (
    <>
      <Button onClick={() => setShown(true)} className="justify-self-start">
        ggmolly
      </Button>
      <Dialog modal={shown} onClose={close}>
        <DialogHead>
          <DialogTitle>ggmolly#0042</DialogTitle>
          <DialogClose aria-label="Close" />
        </DialogHead>
        <Tiles>
          <Tile onClick={close}>
            <Eye className="text-green" />
            Watch
          </Tile>
          <Tile onClick={close}>
            <Users className="text-glow" />
            Profile
          </Tile>
          <Tile onClick={close}>
            <Cross className="text-red" />
            Remove
          </Tile>
        </Tiles>
      </Dialog>
    </>
  );
}
