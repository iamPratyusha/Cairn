"use client";

import * as React from "react";
import { motion, AnimatePresence, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export interface UploadedFile {
  id: string;
  file: File;
  progress: number;
  status: "pending" | "uploading" | "completed" | "error";
}

interface FileUploadCardProps extends Omit<HTMLMotionProps<"div">, "ref" | "children"> {
  children?: React.ReactNode;
  files?: UploadedFile[];
  onFilesChange: (files: File[]) => void;
  onFileRemove: (id: string) => void;
  onClose?: () => void;
  title?: string;
  description?: string;
  dropHint?: string;
  sizeHint?: string;
  accept?: string;
  multiple?: boolean;
}

const fileItemVariants = {
  hidden: { opacity: 0, scale: 0.97 },
  visible: { opacity: 1, scale: 1 },
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

function formatFileSize(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function fileBadge(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return "PDF";
  if (
    name.endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "DOCX";
  }
  return file.type.split("/")[1]?.toUpperCase().substring(0, 4) || "FILE";
}

export const FileUploadCard = React.forwardRef<HTMLDivElement, FileUploadCardProps>(
  (
    {
      className,
      files = [],
      onFilesChange,
      onFileRemove,
      onClose,
      title = "Agreement",
      description = "Upload the approved PDF or DOCX contract",
      dropHint = "Drop contract here, or click to choose",
      sizeHint = "PDF or DOCX up to 10 MB",
      accept,
      multiple = true,
      children,
      ...props
    },
    ref,
  ) => {
    const [isDragging, setIsDragging] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const shouldReduceMotion = useReducedMotion();

    const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length > 0) onFilesChange(droppedFiles);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(e.target.files || []);
      e.target.value = "";
      if (selectedFiles.length > 0) onFilesChange(selectedFiles);
    };

    const triggerFileSelect = () => fileInputRef.current?.click();

    const statusPill = (status: UploadedFile["status"]) => {
      switch (status) {
        case "uploading":
          return (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--brand)]">
              <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
              Checking
            </span>
          );
        case "completed":
          return <span className="font-medium text-[var(--success)]">Checked</span>;
        case "error":
          return <span className="font-semibold text-destructive">Failed — try again</span>;
        default:
          return <span className="text-muted-foreground">Ready</span>;
      }
    };

    return (
      <motion.div ref={ref} className={cn("w-full", className)} {...props}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          </div>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 shrink-0 rounded-lg"
              onClick={onClose}
              aria-label="Close upload panel"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={handleFileSelect}
        />

        <button
          type="button"
          onClick={triggerFileSelect}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={handleDrop}
          aria-label={`${dropHint}. ${sizeHint}`}
          className={cn(
            "mt-4 flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-5 py-6 text-center transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            isDragging
              ? "border-primary bg-secondary"
              : "border-[var(--border-strong)] bg-secondary/50 hover:border-foreground hover:bg-secondary",
          )}
        >
          <UploadCloud className="mb-2.5 h-6 w-6 text-foreground" aria-hidden="true" />
          <span className="block text-sm font-medium text-foreground">{dropHint}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{sizeHint}</span>
        </button>

        {children}

        {files.length > 0 && (
          <div className="mt-4">
            <ul className="space-y-2.5">
              <AnimatePresence initial={false}>
                {files.map((uploaded) => (
                  <motion.li
                    key={uploaded.id}
                    variants={shouldReduceMotion ? undefined : fileItemVariants}
                    initial={shouldReduceMotion ? { opacity: 0 } : "hidden"}
                    animate={shouldReduceMotion ? { opacity: 1 } : "visible"}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border p-2.5",
                      uploaded.status === "error"
                        ? "border-[var(--destructive-border)] bg-[var(--destructive-soft)]"
                        : "border-border bg-secondary/60",
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono text-[11px] font-medium text-foreground">
                      {fileBadge(uploaded.file)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {uploaded.file.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {formatFileSize(uploaded.file.size)}
                        </span>
                        {statusPill(uploaded.status)}
                      </div>
                      {uploaded.status === "uploading" && (
                        <Progress
                          value={uploaded.progress}
                          indeterminate={uploaded.progress <= 0 || uploaded.progress >= 100}
                          className="mt-2 h-1.5"
                        />
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {uploaded.status === "completed" && (
                        <CheckCircle2
                          className="h-4 w-4 text-[var(--success)]"
                          aria-hidden="true"
                        />
                      )}
                      {uploaded.status === "error" && (
                        <AlertCircle
                          className="h-4 w-4 text-destructive"
                          aria-hidden="true"
                        />
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground"
                        onClick={() => onFileRemove(uploaded.id)}
                        aria-label={`Remove ${uploaded.file.name}`}
                      >
                        {uploaded.status === "completed" || uploaded.status === "error" ? (
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <X className="h-4 w-4" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        )}
      </motion.div>
    );
  },
);
FileUploadCard.displayName = "FileUploadCard";
