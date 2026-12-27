/**
 * @file noteUtils.js
 * @concept Form handling — controlled inputs
 * @concept Writing unit tests
 */

export const parseTagsInput = (inputString, delimiter = ",") =>
  String(inputString || "")
    .split(delimiter)
    .map((t) => t.trim())
    .filter(Boolean);

export const validateNoteForm = ({ title, content, imageFile }) => {
  const cleanTitle = String(title || "").trim();
  const cleanContent = String(content || "").trim();
  if (!cleanTitle || (!cleanContent && !imageFile)) {
    return {
      valid: false,
      error: "Please provide a note title and content or attach an image.",
    };
  }
  return { valid: true, error: "" };
};
