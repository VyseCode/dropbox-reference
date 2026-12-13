import type { FileKind } from "@/models/FileItem";
import { IconArchive, IconFile, IconFolder, IconImage, IconMusic, IconPdf, IconSheet, IconSlides, IconVideo } from "./icons";

const KIND_STYLES: Record<FileKind, { bg: string; fg: string; label: string }> = {
  folder: { bg: "#e8f0fe", fg: "#0061ff", label: "Folder" },
  doc: { bg: "#e3f0ff", fg: "#1a6fd4", label: "Doc" },
  sheet: { bg: "#e2f5e9", fg: "#12805c", label: "Sheet" },
  slides: { bg: "#fdf0e0", fg: "#b54708", label: "Slides" },
  image: { bg: "#f3e8fd", fg: "#7c3aed", label: "Image" },
  video: { bg: "#fde8ef", fg: "#c2185b", label: "Video" },
  audio: { bg: "#e0f7fa", fg: "#00838f", label: "Audio" },
  archive: { bg: "#eceff1", fg: "#546e7a", label: "Archive" },
  pdf: { bg: "#fdecea", fg: "#d92d20", label: "PDF" },
  other: { bg: "#eceff1", fg: "#546e7a", label: "File" },
};

export function FileKindIcon({ kind, size = 20 }: { kind: FileKind; size?: number }) {
  const s = KIND_STYLES[kind];
  const common = { size };
  const icon =
    kind === "folder" ? <IconFolder {...common} /> :
    kind === "sheet" ? <IconSheet {...common} /> :
    kind === "slides" ? <IconSlides {...common} /> :
    kind === "image" ? <IconImage {...common} /> :
    kind === "video" ? <IconVideo {...common} /> :
    kind === "audio" ? <IconMusic {...common} /> :
    kind === "archive" ? <IconArchive {...common} /> :
    kind === "pdf" ? <IconPdf {...common} /> :
    <IconFile {...common} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: s.bg, color: s.fg, width: size + 12, height: size + 12 }} aria-hidden="true">
      {icon}
    </span>
  );
}

export function kindLabel(kind: FileKind): string {
  return KIND_STYLES[kind].label;
}
