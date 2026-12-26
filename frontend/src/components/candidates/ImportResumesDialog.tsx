import { useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import Modal from "../Modal";
import { api } from "../../api/client";
import { resumeLimitMb, validateResumeFile } from "../../utils/resumeFile";
import type { CandidateView } from "../../candidatesTypes";

type FileState = "pending" | "uploading" | "done" | "error";

interface QueueItem {
  key: string;
  file: File;
  state: FileState;
  message: string;
}

interface UploadResult {
  textLength?: number;
  preview?: string;
}

const STATE_LABEL: Record<FileState, string> = {
  pending: "En attente",
  uploading: "Importation...",
  done: "Terminé",
  error: "Erreur",
};

interface Props {
  open: boolean;
  candidates: CandidateView[];
  onClose: () => void;
  onDone: () => void;
}

export default function ImportResumesDialog({
  open,
  candidates,
  onClose,
  onDone,
}: Props) {
  const [candidateId, setCandidateId] = useState<number | "">("");
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [over, setOver] = useState(false);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function addFiles(files: FileList | File[]) {
    const items: QueueItem[] = Array.from(files).map((file) => {
      const problem = validateResumeFile(file);
      return {
        key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        state: problem ? "error" : "pending",
        message: problem ?? `${(file.size / 1024).toFixed(0)} Ko`,
      };
    });
    setQueue((q) => [...q, ...items]);
  }

  const patch = (key: string, state: FileState, message: string) =>
    setQueue((q) =>
      q.map((i) => (i.key === key ? { ...i, state, message } : i)),
    );

  async function start() {
    if (candidateId === "") return;
    setRunning(true);
    for (const item of queue.filter((i) => i.state === "pending")) {
      patch(item.key, "uploading", "Envoi et extraction du texte...");
      try {
        const r: UploadResult = await api.upload(
          `/api/candidates/${candidateId}/resumes`,
          item.file,
        );
        patch(
          item.key,
          "done",
          `${r.textLength ?? 0} caractères extraits. Aperçu : ${(r.preview ?? "").slice(0, 140)}`,
        );
      } catch (err) {
        patch(
          item.key,
          "error",
          err instanceof Error ? err.message : "Échec de l'importation",
        );
      }
    }
    setRunning(false);
    onDone();
  }

  function close() {
    setQueue([]);
    setCandidateId("");
    onClose();
  }

  const pending = queue.filter((i) => i.state === "pending").length;

  return (
    <Modal open={open} title="Importer des CV" onClose={close} wide>
      <div className="sr-field">
        <label htmlFor="imp-candidate">Candidat concerné</label>
        <select
          id="imp-candidate"
          value={candidateId}
          onChange={(e) =>
            setCandidateId(e.target.value === "" ? "" : Number(e.target.value))
          }
        >
          <option value="">Choisir un candidat...</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.fullName}
            </option>
          ))}
        </select>
      </div>

      <div
        className={"cd-drop" + (over ? " over" : "")}
        style={{ marginTop: 14 }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <UploadCloud size={36} aria-hidden="true" />
        <h4>Déposez vos CV ici</h4>
        <p>Formats acceptés : PDF et DOCX, {resumeLimitMb} Mo maximum par fichier</p>
        <button
          type="button"
          className="sr-outline"
          onClick={() => inputRef.current?.click()}
        >
          Sélectionner des fichiers
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {queue.length > 0 && (
        <ul className="cd-files">
          {queue.map((i) => (
            <li key={i.key}>
              <span>
                <strong>{i.file.name}</strong>
                <small
                  className={
                    i.state === "error"
                      ? "cd-state-error"
                      : i.state === "done"
                        ? "cd-state-done"
                        : ""
                  }
                >
                  {STATE_LABEL[i.state]} : {i.message}
                </small>
              </span>
              {i.state !== "uploading" && (
                <button
                  className="sr-icon-btn"
                  aria-label={`Retirer ${i.file.name}`}
                  onClick={() =>
                    setQueue((q) => q.filter((x) => x.key !== i.key))
                  }
                >
                  <X size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="cd-demo-note">
        Le texte est extrait par le serveur. Vérifiez l'aperçu avant de lancer
        une analyse IA.
      </p>

      <div className="sr-actions">
        <button className="sr-ghost" onClick={close}>
          Fermer
        </button>
        <button
          className="sr-primary"
          disabled={running || candidateId === "" || pending === 0}
          onClick={start}
        >
          {running ? "Importation..." : `Importer (${pending})`}
        </button>
      </div>
    </Modal>
  );
}
