import {
  Eye,
  FieldLabel,
  Header,
  HeaderIcon,
  HeaderLine,
  HeaderNote,
  HeaderTitle,
  Setting,
  Settings,
  Switch,
} from "../../src";

export default function SettingCategory() {
  return (
    <Settings>
      <Header>
        <HeaderIcon>
          <Eye />
        </HeaderIcon>
        <HeaderTitle>Look</HeaderTitle>
        <HeaderLine />
        <HeaderNote>Of the notes</HeaderNote>
      </Header>
      <Setting>
        <FieldLabel className="flex-1">Big notes</FieldLabel>
        <Switch />
      </Setting>
    </Settings>
  );
}
