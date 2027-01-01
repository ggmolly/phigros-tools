import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
} from "../../src";
import Segments from "./segments";
import Slider from "./slider";

export default function ConfirmBody() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Sort</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <DialogText>Anything goes between the message and the buttons.</DialogText>
      <Slider />
      <Segments />
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button>OK</Button>
      </DialogActions>
    </Dialog>
  );
}
