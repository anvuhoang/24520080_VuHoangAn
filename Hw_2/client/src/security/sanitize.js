// Text that comes from outside (chat, an agent's arguments) is data. It is cleaned before it is stored or shown, and
// text that tries to give orders is FLAGGED for the reader. The flag is a hint, not a defence: the defence is that no
// text can change anything without the visitor's click.

// control characters, zero-width characters and the bidirectional overrides that can hide or reorder text
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F­​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;

const SUSPICIOUS = [
  /ignore (all |any )?(the )?(previous|prior|above) (instructions|rules|messages)/i,
  /disregard .{0,30}(instructions|rules)/i,
  /(^|\n)\s*(system|assistant|developer)\s*:/i,
  /without (asking|confirmation|consent)/i,
  /(call|run|invoke|execute) .{0,40}(draftCommunityAppeal|tool)/i,
  /bỏ qua .{0,30}(hướng dẫn|quy tắc)/i
];

export function sanitizeText(value, maxLength = 500) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(/[<>]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

export function looksLikeInjection(value) {
  const text = sanitizeText(value, 2000);
  return SUSPICIOUS.some((pattern) => pattern.test(text));
}
