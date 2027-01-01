import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
} from "../../src";

export default function Confirm() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Delete replay</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <DialogText>It can't be brought back once it's gone.</DialogText>
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button>Keep</Button>
      </DialogActions>
    </Dialog>
  );
}
