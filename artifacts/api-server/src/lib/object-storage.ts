import type { Response } from "express";
import { isLocalStorage } from "./storage/config";
import * as local from "./storage/local";
import * as replit from "./storage/replit";
export { isLocalStorage };
export const saveLocalCompanyAsset = local.save;
export async function canAttachAsset(path:string,userId:number) { return !isLocalStorage() || local.owned(path,userId); }
export async function createCompanyAssetUpload(userId:number,size:number,contentType:string) {
  return isLocalStorage() ? local.issue(userId,size,contentType) : replit.createCompanyAssetUpload();
}
export async function serveCompanyAsset(path:string,res:Response) {
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if(!isLocalStorage()) return replit.pipeCompanyAsset(await replit.getCompanyAsset(path),res);
  const asset=await local.read(path);
  res.setHeader("Content-Type",asset.contentType);
  res.setHeader("Content-Length",String(asset.contents.length));
  res.end(asset.contents);
}
