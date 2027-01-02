/* What the kinds of view share: the picture of a kind of file, a tool button, the plain panel with a download, the download itself. */
import type { ReactNode } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { Waiting } from "../../waiting.tsx";
import { blobUrl } from "../bytes.ts";
import { fmtSize, KIND, kindClass } from "../kinds.ts";
import type { ViewItem } from "../types.ts";

const PICTURE: { [kind: string]: string } = {
  pdf: "file-text",
  image: "image",
  text: "file-text",
  audio: "mic",
  video: "video",
  link: "link"
};

export const FileMark = ({ kind, big }: { kind: string; big?: boolean }) => (
  <span className={`ned-fi ${big ? "big" : ""} ${kindClass(kind)}`}>
    <Icon name={PICTURE[kind] ?? "file"} size={big ? 26 : 14} />
  </span>
);

export function Tool({
  label,
  icon,
  className = "ned-ib",
  ...rest
}: { label: string; icon: string; className?: string } & Omit<Parameters<typeof Hit>[0], "label" | "icon">) {
  return (
    <Hit {...rest} className={className} label={label} data-tip={label}>
      <Icon name={icon} size={14} />
    </Hit>
  );
}

const save = (href: string, name: string) => {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

export function download(id: string | number, item: ViewItem) {
  if (item.file) {
    const url = blobUrl(id, item.file);
    if (url) save(url, item.file.name);
  } else if (item.link) {
    const name =
      String(item.name || "recording")
        .replace(/[\\/:*?"<>|]+/g, " ")
        .trim() || "recording";
    if (/^(blob:|data:)/.test(item.link)) save(item.link, `${name}.wav`);
    else window.open(item.link, "_blank", "noopener,noreferrer");
  }
}

/** a page of the file while it is read */
export const Loading = () => (
  <div className="ned-page ned-soon">
    <Waiting label="Reading the file" lines={16} height={22} />
  </div>
);

/** a file the viewer does not draw: what it is, one plain line, and what can be done with it */
export function Panel(props: { item: ViewItem; line: string; children?: ReactNode }) {
  const { item } = props;
  return (
    <div className="ned-vm">
      <FileMark kind={item.kind} big />
      <b>{item.name}</b>
      <small>{item.file ? `${KIND[item.kind]} · ${fmtSize(item.size ?? 0)}` : "A link to the recording"}</small>
      <p className="ned-vline">{props.line}</p>
      <span className="ned-vacts">{props.children}</span>
    </div>
  );
}

export const Download = ({ id, item, label = "Download" }: { id: string | number; item: ViewItem; label?: string }) => (
  <Hit className="ned-btn pri" label={label} data-vd="" onClick={() => download(id, item)}>
    <Icon name={item.kind === "link" ? "link" : "download"} size={14} />
    <span>{label}</span>
  </Hit>
);
