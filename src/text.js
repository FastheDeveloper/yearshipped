// Names come from folders and commits that other people may have written. Strip control, escape and direction-changing characters.
export const clean = (s, n = 80) => String(s ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").trim().slice(0, n);
