import { Button, Dialog, DialogActions, DialogClose, DialogHead, DialogTitle } from "../../src";
import { NameAndSpeed } from "./fields";

export default function Form() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>New practice</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <form method="dialog" className="grid gap-5">
        <NameAndSpeed />
        <DialogActions>
          <Button look="glass">Cancel</Button>
          <Button type="submit">Create</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
