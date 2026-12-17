import { existsSync, lstatSync, mkdirSync, openSync, closeSync, readFileSync, renameSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

// Paths here come from internal constants or validated slugs, never arbitrary document links.
export function inside(root, relative) {
  let path = root;
  for (const part of relative.split("/")) {
    if (!part || part === "." || part === ".." || /[\\:]/.test(part)) throw Error("Unsafe path");
    path = join(path, part);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error("Refusing link: " + relative);
  }
  return path;
}

export function read(file, limit = 2 ** 20) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > limit) throw Error("Invalid or oversized file: " + file);
  return readFileSync(file, "utf8");
}

export function atomic(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, data, { flag: "wx", mode: 0o600, flush: true });
    renameSync(temp, file);
  }
  finally { if (existsSync(temp)) unlinkSync(temp); }
}

export function locked(file, fn, waitMs = 0) {
  mkdirSync(dirname(file), { recursive: true });
  const lock = file + ".lock";
  let fd;
  const deadline = Date.now() + waitMs;
  while (fd === undefined) {
    try { fd = openSync(lock, "wx"); }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (Date.now() >= deadline) throw Error("Busy. Check for an active writer before removing " + lock);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15);
    }
  }
  try { return fn(); }
  finally { closeSync(fd); unlinkSync(lock); }
}


export function protectLocal(root) {
  const file = inside(root, ".ultraflow/local/.gitignore");
  if (!existsSync(file)) atomic(file, "*\n");
}
