import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
} from "../../src";

export default function ConfirmDanger() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Delete everything?</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <DialogText>The choice can't be undone.</DialogText>
      <DialogActions>
        <Button look="glass">Cancel</Button>
        <Button look="danger">Delete</Button>
      </DialogActions>
    </Dialog>
  );
}
