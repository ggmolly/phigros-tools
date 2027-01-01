import {
  Button,
  Cross,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogTitle,
  Eye,
  Tile,
  Tiles,
  Users,
} from "../../src";

export default function Choose() {
  return (
    <Dialog open>
      <DialogHead>
        <DialogTitle>ggmolly#0042</DialogTitle>
        <DialogClose aria-label="Close" />
      </DialogHead>
      <Tiles>
        <Tile>
          <Eye className="text-green" />
          Watch
        </Tile>
        <Tile>
          <Users className="text-hd" />
          Profile
        </Tile>
        <Tile>
          <Cross className="text-red" />
          Remove
        </Tile>
      </Tiles>
      <DialogActions>
        <Button look="glass">Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}
