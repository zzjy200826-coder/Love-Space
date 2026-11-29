import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Occasion } from "../content";

export type AdminOccasionDraft = Pick<Occasion, "title" | "date" | "note" | "recurring">;

type AdminOccasionsProps = {
  occasions: readonly Occasion[];
  onSave: (draft: AdminOccasionDraft, id?: string) => void;
  onDelete?: (id: string) => void;
  canDelete?: (occasion: Occasion) => boolean;
};

type OccasionEditor = {
  id?: string;
  draft: AdminOccasionDraft;
};

export function AdminOccasions({ occasions, onSave, onDelete, canDelete }: AdminOccasionsProps) {
  const [editor, setEditor] = useState<OccasionEditor | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const formHeadingId = useId();
  const formId = useId();
  const isEditing = editor !== null;
  const editingId = editor?.id;
  const wasRemoved = editingId !== undefined && !occasions.some((occasion) => occasion.id === editingId);

  useLayoutEffect(() => {
    if (isEditing) titleInput.current?.focus();
  }, [isEditing, editingId]);

  useLayoutEffect(() => {
    if (deleteId) cancelDelete.current?.focus();
  }, [deleteId]);

  function openEditor(trigger: HTMLButtonElement, occasion?: Occasion) {
    if (editor && editor.id === occasion?.id) {
      titleInput.current?.focus();
      return;
    }
    actionTrigger.current = trigger;
    setDeleteId(null);
    setEditor({
      id: occasion?.id,
      draft: {
        title: occasion?.title ?? "",
        date: occasion?.date ?? "",
        note: occasion?.note ?? "",
        recurring: Boolean(occasion?.recurring)
      }
    });
  }

  function closeEditor() {
    setEditor(null);
    const trigger = actionTrigger.current;
    if (trigger?.isConnected) trigger.focus();
    else addButton.current?.focus();
  }

  return (
    <section className="admin-panel" aria-labelledby={headingId}>
      <header className="admin-panel__head">
        <div>
          <h2 id={headingId}>纪念日管理</h2>
          <p>维护首页提醒使用的纪念日与备注。</p>
        </div>
        <button
          ref={addButton}
          type="button"
          className="admin-button is-primary"
          aria-expanded={isEditing && editingId === undefined}
          aria-controls={isEditing && editingId === undefined ? formId : undefined}
          onClick={(event) => openEditor(event.currentTarget)}
        >
          新增纪念日
        </button>
      </header>

      {editor && (
        <form
          id={formId}
          className="admin-form"
          aria-labelledby={formHeadingId}
          onSubmit={(event) => {
            event.preventDefault();
            const { draft, id } = editor;
            const title = draft.title.trim();
            if (!title || !draft.date || wasRemoved) return;
            onSave({ ...draft, title, note: draft.note.trim() }, id);
            closeEditor();
          }}
        >
          <h3 id={formHeadingId}>{editor.id ? "编辑纪念日" : "新增纪念日"}</h3>
          <label className="admin-field">
            <span>名称</span>
            <input
              ref={titleInput}
              value={editor.draft.title}
              onChange={(event) => setEditor({ ...editor, draft: { ...editor.draft, title: event.currentTarget.value } })}
              required
            />
          </label>
          <label className="admin-field">
            <span>公历日期</span>
            <input
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={editor.draft.date}
              onChange={(event) => setEditor({ ...editor, draft: { ...editor.draft, date: event.currentTarget.value } })}
              required
            />
          </label>
          <label className="admin-field">
            <span>备注</span>
            <textarea
              rows={3}
              value={editor.draft.note}
              onChange={(event) => setEditor({ ...editor, draft: { ...editor.draft, note: event.currentTarget.value } })}
            />
          </label>
          <label className="admin-field admin-field--checkbox">
            <input
              type="checkbox"
              checked={Boolean(editor.draft.recurring)}
              onChange={(event) => setEditor({ ...editor, draft: { ...editor.draft, recurring: event.currentTarget.checked } })}
            />
            <span>每年重复</span>
          </label>
          {wasRemoved && <p role="status">这条纪念日已不在列表中。</p>}
          <div className="admin-form__actions">
            <button type="button" className="admin-button" onClick={closeEditor}>取消</button>
            <button type="submit" className="admin-button is-primary" disabled={!editor.draft.title.trim() || !editor.draft.date || wasRemoved}>
              保存纪念日
            </button>
          </div>
        </form>
      )}

      {occasions.length ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">名称</th>
              <th scope="col">公历日期</th>
              <th scope="col">重复</th>
              <th scope="col">备注</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {occasions.map((occasion) => {
              const removable = Boolean(onDelete && canDelete?.(occasion));
              const confirming = removable && deleteId === occasion.id;
              const expanded = editingId === occasion.id;

              return (
                <tr key={occasion.id}>
                  <td data-label="名称"><strong>{occasion.title}</strong></td>
                  <td data-label="公历日期"><time dateTime={occasion.date}>{occasion.date}</time></td>
                  <td data-label="重复"><span className="admin-tag">{occasion.recurring ? "每年" : "一次"}</span></td>
                  <td data-label="备注">{occasion.note || "—"}</td>
                  <td data-label="操作" className="admin-occasion-actions">
                    <div className="admin-form__actions">
                      <button
                        type="button"
                        className="admin-button"
                        aria-label={`编辑 ${occasion.title}`}
                        aria-expanded={expanded}
                        aria-controls={expanded ? formId : undefined}
                        onClick={(event) => openEditor(event.currentTarget, occasion)}
                      >
                        编辑
                      </button>
                      {removable && (
                        <button
                          type="button"
                          className="admin-button"
                          aria-label={`删除 ${occasion.title}`}
                          aria-expanded={confirming}
                          onClick={(event) => {
                            actionTrigger.current = event.currentTarget;
                            setEditor(null);
                            setDeleteId(occasion.id);
                          }}
                        >
                          删除
                        </button>
                      )}
                    </div>
                    {confirming && (
                      <div className="admin-occasion-confirm" role="group" aria-label={`删除 ${occasion.title} 的确认`}>
                        <p>删除「{occasion.title}」？</p>
                        <div className="admin-form__actions">
                          <button
                            ref={cancelDelete}
                            type="button"
                            className="admin-button"
                            onClick={() => {
                              setDeleteId(null);
                              actionTrigger.current?.focus();
                            }}
                          >
                            取消删除
                          </button>
                          <button
                            type="button"
                            className="admin-button is-danger"
                            onClick={() => {
                              if (!onDelete || !canDelete?.(occasion)) return;
                              setDeleteId(null);
                              onDelete(occasion.id);
                              addButton.current?.focus();
                            }}
                          >
                            确认删除
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p>还没有纪念日。</p>
      )}
    </section>
  );
}
