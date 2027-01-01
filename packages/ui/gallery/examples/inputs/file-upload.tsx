import { useEffect, useState } from "react";
import {
  Button,
  Field,
  FieldHint,
  FieldLabel,
  FileName,
  FileRemove,
  FileSize,
  FileUpload,
  FileUploadButton,
  List,
  ListItem,
  ListRow,
  Progress,
  Upload,
} from "../../../src";
import type { Values } from "../../controls";

export const about = "An area or a button to pick files with, or to drop them on.";

export const controls = {
  text: "Drop your replays here, or click to pick them",
  accept: ".phr, image/*",
  multiple: true,
  disabled: false,
} as const;

export function Sandbox({ text, accept, multiple, disabled }: Values<typeof controls>) {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <div className="grid gap-5">
      <FileUpload
        files={files}
        onFiles={setFiles}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="mx-5"
      >
        <Upload />
        {text}
      </FileUpload>
      <List className="mx-8">
        {files.map((file, index) => (
          <ListItem key={`${index} ${file.name}`}>
            <ListRow className="gap-2">
              <FileName>{file.name}</FileName>
              <FileSize bytes={file.size} locale="en" />
              <FileRemove
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles(files.filter((other) => other !== file))}
              />
            </ListRow>
          </ListItem>
        ))}
      </List>
    </div>
  );
}

export function AsAButton() {
  const [name, setName] = useState("No save picked yet");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <FileUploadButton accept=".zip" onFiles={([save]) => save && setName(save.name)}>
        <Upload className="size-5" />
        Pick a save
      </FileUploadButton>
      <span role="status" className="min-w-0 wrap-anywhere text-dim">
        {name}
      </span>
    </div>
  );
}

export function WithProgress() {
  const [mod, setMod] = useState<File>();
  const [sent, setSent] = useState(0);
  useEffect(() => {
    if (!mod) return;
    const timer = setInterval(() => setSent((before) => Math.min(before + 0.02, 1)), 50);
    return () => clearInterval(timer);
  }, [mod]);
  const send = ([file]: File[]) => {
    setSent(0);
    setMod(file);
  };
  return (
    <div className="grid gap-5">
      <FileUpload accept=".zip,.lua" onFiles={send} className="mx-5">
        <Upload />
        Drop your mod here, or click to pick it
      </FileUpload>
      {mod && (
        <Progress aria-label={mod.name} value={sent} className="mx-5">
          <FileName>{mod.name}</FileName>
          <span>{sent < 1 ? `${Math.round(sent * 100)}%` : "Sent"}</span>
        </Progress>
      )}
    </div>
  );
}

export function InAForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState("");
  const send = (form: FormData) => {
    const names = form.getAll("replays").map((file) => (file instanceof File ? file.name : file));
    setSent(`Sent ${names.join(", ")}`);
    setFiles([]);
  };
  return (
    <form action={send} className="grid gap-5">
      <Field className="items-start">
        <FieldLabel>Replays</FieldLabel>
        <FileUploadButton
          name="replays"
          accept=".phr"
          multiple
          required
          files={files}
          onFiles={(more) => setFiles([...files, ...more])}
          className="justify-self-start"
        >
          Add replays
        </FileUploadButton>
        <FieldHint>They end with .phr, and you can add several.</FieldHint>
      </Field>
      <List className="mx-8">
        {files.map((file, index) => (
          <ListItem key={`${index} ${file.name}`}>
            <ListRow className="gap-2">
              <FileName>{file.name}</FileName>
              <FileSize bytes={file.size} locale="en" />
              <FileRemove
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles(files.filter((other) => other !== file))}
              />
            </ListRow>
          </ListItem>
        ))}
      </List>
      <div className="flex flex-wrap items-center justify-end gap-4">
        <span role="status" className="min-w-0 wrap-anywhere text-dim">
          {sent}
        </span>
        <Button type="submit">Send</Button>
      </div>
    </form>
  );
}

export function WrongFiles() {
  const [cover, setCover] = useState("");
  const [problem, setProblem] = useState("");
  return (
    <div className="grid gap-3">
      <FileUpload
        accept="image/png, image/jpeg"
        aria-invalid={!!problem}
        onFiles={([picture]) => {
          setCover(picture?.name ?? "");
          setProblem("");
        }}
        onReject={([rejected]) =>
          setProblem(
            rejected?.why === "type"
              ? `${rejected.file.name} isn't a PNG or a JPEG`
              : "A room only has one cover, the first picture was taken",
          )
        }
        className="mx-5"
      >
        <Upload />
        {cover || "Drop the cover of your room here"}
      </FileUpload>
      <p role="status" className="wrap-anywhere text-center text-red">
        {problem}
      </p>
    </div>
  );
}
