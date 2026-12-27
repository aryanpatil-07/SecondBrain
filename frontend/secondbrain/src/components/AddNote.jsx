/**
 * @file AddNote.jsx
 * @concept React component composition
 * @concept Form handling — controlled inputs
 * @concept State management with useState
 * @concept File upload handling
 * @concept JavaScript — async/await
 * @concept JavaScript — Promises vs callbacks
 * @concept JavaScript — Event loop
 * @concept JavaScript — Closures
 * @concept JavaScript — Hoisting
 */

import { useEffect, useRef, useState } from "react";
import { createImageNote, createNote } from "../services/api";
import { animateModalEnter, animateButtonPress } from "../utils/animations";
import { parseTagsInput, validateNoteForm } from "../utils/noteUtils";

/**
 * Function Declaration Hoisting Example
 * @concept JavaScript — Hoisting
 * Function declarations are hoisted to the top of execution scope during creation phase
 */
export function parseTagsWithClosure(delimiter = ",") {
  // @concept JavaScript — Closures
  // Lexical closure retaining access to outer delimiter parameter
  return function (inputString) {
    return String(inputString || "")
      .split(delimiter)
      .map((t) => t.trim())
      .filter(Boolean);
  };
}

/**
 * Promisify Callback Utility Example
 * @concept JavaScript — Promises vs callbacks
 * Converts legacy Node error-first callbacks (err, result) into ES6 Promises
 */
export const promisifyCallback = (fn) => (...args) =>
  new Promise((resolve, reject) => {
    fn(...args, (err, res) => (err ? reject(err) : resolve(res)));
  });

/**
 * Event Loop Task Scheduler Example
 * @concept JavaScript — Event loop
 * Demonstrates Microtask Queue scheduling via queueMicrotask / Promise resolution
 */
export const scheduleMicrotask = (task) => {
  if (typeof queueMicrotask === "function") {
    queueMicrotask(task);
  } else {
    Promise.resolve().then(task);
  }
};

const AddNote = ({ onCreated, onClose }) => {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const backdropRef = useRef(null);
  const modalRef    = useRef(null);

  useEffect(() => {
    if (modalRef.current) {
      animateModalEnter(backdropRef.current, modalRef.current);
    }
  }, []);

  /**
   * Async Form Submission Handler
   * @concept JavaScript — async/await
   * @concept Form handling — controlled inputs
   * @concept Loading & error UI states
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const validation = validateNoteForm({ title, content, imageFile });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    const tagArray = parseTagsInput(tags, ",");

    setSubmitting(true);
    try {
      let res;
      if (imageFile) {
        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("content", content.trim());
        formData.append("tags", tagArray.join(","));
        formData.append("image", imageFile);
        res = await createImageNote(formData);
      } else {
        res = await createNote({ title: title.trim(), content: content.trim(), tags: tagArray });
      }

      // Schedule callback via Browser Event Loop Microtask Queue
      scheduleMicrotask(() => {
        onCreated?.(res);
        onClose?.();
      });
    } catch (err) {
      setError(err.message || "Failed to save note. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div 
      ref={backdropRef}
      className="modal-backdrop" 
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div 
        ref={modalRef}
        className="modal-card" 
        role="dialog" 
        aria-modal="true" 
        aria-label="Add note"
      >
        <div className="modal-header">
          <div>
            <h2>New Note</h2>
            <p>Capture an idea, thought, or image.</p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          {error && (
            <div className="state-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <input
            type="text"
            aria-label="Note title"
            placeholder="Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError("");
            }}
            required
          />

          <textarea
            aria-label="Note content"
            placeholder="Write your note… (markdown supported)"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError("");
            }}
            required={!imageFile}
          />

          <input
            type="text"
            aria-label="Note tags"
            placeholder="Tags, separated by commas"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />

          <label className="file-label">
            <span>{imageFile ? imageFile.name : "Attach an image (optional)"}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
          </label>

          <div className="modal-actions">
            <button 
              type="button" 
              className="secondary-button" 
              onClick={(e) => {
                animateButtonPress(e.currentTarget);
                onClose?.();
              }}
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="primary-button" 
              disabled={submitting}
              onClick={(e) => animateButtonPress(e.currentTarget)}
            >
              {submitting ? "Saving…" : imageFile ? "Upload & Save" : "Add Note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddNote;
