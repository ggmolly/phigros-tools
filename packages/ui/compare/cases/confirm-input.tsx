import { useId } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
  Input,
} from "../../src";

export default function ConfirmInput() {
  const question = useId();
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Rename</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <DialogText id={question}>What's its new name?</DialogText>
      <Input placeholder="Name" aria-labelledby={question} />
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button>OK</Button>
      </DialogActions>
    </Dialog>
  );
}
