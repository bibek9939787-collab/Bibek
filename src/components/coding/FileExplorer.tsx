import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Trash2,
} from "lucide-react";
import type { StudioFile } from "../../types";

interface FileExplorerProps {
  projectName: string;
  files: StudioFile[];
  folders: string[];
  activePath: string;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (folderPath: string) => void;
  onDeleteFile: (path: string) => void;
}

interface TreeNode {
  name: string;
  fullPath: string;
  type: "folder" | "file";
  children: TreeNode[];
  file?: StudioFile;
}

function buildTree(files: StudioFile[], extraFolders: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  const ensureFolder = (parts: string[]) => {
    let current = root;
    let accum = "";
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let node = current.find(
        (n) => n.type === "folder" && n.name === part
      );
      if (!node) {
        node = {
          name: part,
          fullPath: accum,
          type: "folder",
          children: [],
        };
        current.push(node);
      }
      current = node.children;
    }
    return current;
  };

  for (const folderPath of extraFolders) {
    const parts = folderPath.split("/").filter(Boolean);
    if (parts.length > 0) ensureFolder(parts);
  }

  for (const file of files) {
    const parts = file.path.split("/").filter(Boolean);
    if (parts.length === 0) continue;
    const fileName = parts[parts.length - 1];
    const folderParts = parts.slice(0, -1);
    const parentList = ensureFolder(folderParts);
    parentList.push({
      name: fileName,
      fullPath: file.path,
      type: "file",
      children: [],
      file,
    });
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.type === "folder") sortNodes(n.children);
    }
  };

  sortNodes(root);
  return root;
}

export function FileExplorer({
  projectName,
  files,
  folders,
  activePath,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onDeleteFile,
}: FileExplorerProps) {
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    css: true,
    js: true,
    src: true,
    examples: true,
  });
  const [creatingMode, setCreatingMode] = useState<"file" | "folder" | null>(
    null
  );
  const [draftPath, setDraftPath] = useState("");

  const tree = useMemo(() => buildTree(files, folders), [files, folders]);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [path]: prev[path] === undefined ? false : !prev[path],
    }));
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftPath.trim().replace(/^\/+/, "");
    if (!cleaned) return;
    if (creatingMode === "file") {
      onCreateFile(cleaned);
    } else if (creatingMode === "folder") {
      onCreateFolder(cleaned);
      setExpandedFolders((prev) => ({ ...prev, [cleaned]: true }));
    }
    setDraftPath("");
    setCreatingMode(null);
  };

  const renderNodes = (nodes: TreeNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.type === "folder") {
        const isOpen = expandedFolders[node.fullPath] !== false;
        return (
          <div key={node.fullPath}>
            <button
              type="button"
              onClick={() => toggleFolder(node.fullPath)}
              style={{ paddingLeft: `${depth * 12 + 8}px` }}
              className="flex min-h-[30px] w-full cursor-pointer items-center gap-1.5 rounded-md pr-2 text-left text-xs text-slate-300 transition-colors hover:bg-cyan-500/10 hover:text-cyan-200"
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              )}
              <span className="truncate font-mono">{node.name}</span>
            </button>
            {isOpen && node.children.length > 0 && (
              <div>{renderNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const active = node.fullPath === activePath;
      return (
        <div
          key={node.fullPath}
          style={{ paddingLeft: `${depth * 12 + 12}px` }}
          className={`group flex min-h-[30px] items-center justify-between gap-1 rounded-md pr-1.5 text-xs transition-colors ${
            active
              ? "border border-cyan-400/40 bg-cyan-500/18 text-cyan-100"
              : "border border-transparent text-slate-300 hover:bg-cyan-500/10 hover:text-white"
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectFile(node.fullPath)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 text-left"
          >
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <span className="truncate font-mono">{node.name}</span>
          </button>
          {files.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteFile(node.fullPath)}
              aria-label={`Delete ${node.fullPath}`}
              className="cursor-pointer rounded p-1 text-slate-500 opacity-70 hover:text-rose-400 group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      );
    });

  return (
    <aside
      aria-label="Project File Explorer"
      className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black"
    >
      <div className="flex items-center justify-between gap-2 border-b border-cyan-400/25 px-3 py-2">
        <span className="truncate font-mono text-[11px] font-semibold tracking-wider text-cyan-300 uppercase">
          {projectName}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setCreatingMode(creatingMode === "file" ? null : "file");
              setDraftPath("");
            }}
            title="New File"
            aria-label="Create new file"
            className="cursor-pointer rounded p-1 text-cyan-300 hover:bg-cyan-500/15"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingMode(creatingMode === "folder" ? null : "folder");
              setDraftPath("");
            }}
            title="New Folder"
            aria-label="Create new folder"
            className="cursor-pointer rounded p-1 text-cyan-300 hover:bg-cyan-500/15"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {creatingMode && (
        <form
          onSubmit={handleSubmitCreate}
          className="border-b border-cyan-400/20 p-2"
        >
          <input
            type="text"
            value={draftPath}
            onChange={(e) => setDraftPath(e.target.value)}
            placeholder={
              creatingMode === "file" ? "e.g. src/main.py" : "e.g. utils"
            }
            autoFocus
            className="w-full rounded border border-cyan-400/40 bg-[#050810] px-2 py-1 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
          />
        </form>
      )}

      <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {renderNodes(tree)}
      </div>
    </aside>
  );
}
