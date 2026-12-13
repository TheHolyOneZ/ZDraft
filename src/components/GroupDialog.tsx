import { Group as GroupIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { editorHandles } from "../core/edit/types";
import { adapterFor, useDocumentStore } from "../store/useDocumentStore";
import { toast } from "../store/useToastStore";
import { Button, Modal, MultilineInput } from "./ui";

export function GroupDialog({
  open,
  onClose,
  ids,
}: {
  open: boolean;
  onClose(): void;
  ids: readonly string[];
}) {
  const engine = useDocumentStore((s) => s.engine);
  const diagramType = useDocumentStore((s) => s.scene?.diagramType);
  const groupNodes = useDocumentStore((s) => s.groupNodes);

  const [title, setTitle] = useState("");
  useEffect(() => {
    if (open) setTitle("");
  }, [open]);

  const supported = editorHandles(adapterFor(engine).edit, diagramType, "group");
  const trimmed = title.trim();

  const create = () => {
    if (trimmed === "") return;

    if (groupNodes(ids, trimmed)) {
      toast.success(`Grouped ${ids.length} node${ids.length === 1 ? "" : "s"}`, trimmed);
      onClose();
    } else {
      toast.error("Could not group these", "This diagram has no container ZDraft can write.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Group into a container"
      description={
        supported
          ? `${ids.length} node${ids.length === 1 ? "" : "s"}. This writes your source file — the nodes stay exactly where they are declared and the container claims them by name.`
          : "This diagram has no container ZDraft can write."
      }
      width={440}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={create} disabled={!supported || trimmed === ""}>
            <GroupIcon size={13} strokeWidth={1.75} />
            Group
          </Button>
        </div>
      }
    >
      <MultilineInput
        value={title}
        onChange={setTitle}
        placeholder="Edge tier"
        autoFocus
        onSubmit={create}
        hint="The label drawn on the box. Shift+Enter starts a new line."
      />
    </Modal>
  );
}
