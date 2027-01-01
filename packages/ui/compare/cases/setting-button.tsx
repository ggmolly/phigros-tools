import { Button, Settings } from "../../src";

export default function SettingButtonCase() {
  return (
    <Settings>
      <Button>Say hello</Button>
      <Button look="danger">Forget my records</Button>
    </Settings>
  );
}
