import { isAbsolute } from "node:path";
export function isLocalStorage() {
  const provider = process.env.STORAGE_PROVIDER || "replit";
  if (provider !== "local" && provider !== "replit") throw new Error("Invalid STORAGE_PROVIDER");
  return provider === "local";
}
export function storageRoot() {
  const root = process.env.PRIVATE_OBJECT_DIR;
  if (!root || !isAbsolute(root)) throw new Error("Absolute PRIVATE_OBJECT_DIR required");
  return root;
}
