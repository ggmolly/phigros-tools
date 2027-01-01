import {
  Button,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
} from "../../src";

export default function ConfirmOne() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>Done</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <DialogText>The popup only tells something.</DialogText>
      <DialogActions>
        <Button>OK</Button>
      </DialogActions>
    </Dialog>
  );
}
