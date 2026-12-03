import express, { Router, type IRouter } from "express";
import { RequestUploadUrlBody } from "@workspace/api-zod";
import { db, companiesTable } from "@workspace/db";
import { eq, or } from "drizzle-orm";
import type { AuthUser } from "../lib/auth";
import { createCompanyAssetUpload, serveCompanyAsset, saveLocalCompanyAsset, isLocalStorage } from "../lib/object-storage";
const router: IRouter = Router();
router.post("/storage/uploads/request-url", async (req,res) => {
  const parsed=RequestUploadUrlBody.safeParse(req.body);
  if(!parsed.success) { res.status(400).json({error:"Invalid image metadata"}); return; }
  const user=res.locals.authUser as AuthUser;
  try { res.json(await createCompanyAssetUpload(user.id,parsed.data.size,parsed.data.contentType)); }
  catch(error) { req.log.error({err:error},"Upload ticket failed"); res.status(500).json({error:"Could not prepare image upload"}); }
});
router.put("/storage/uploads/local/:id", express.raw({type:["image/png","image/jpeg","image/webp"],limit:"5mb",inflate:false}), async(req,res)=>{
  if(!isLocalStorage()) {res.sendStatus(404);return;}
  const user=res.locals.authUser as AuthUser;
  try { const ok=await saveLocalCompanyAsset(req.params.id,user.id,req.get("content-type")||"",req.body); res.sendStatus(ok?204:400); }
  catch(error){req.log.error({err:error},"Local upload failed");res.sendStatus(500);}
});
router.get("/storage/objects/*path",async(req,res)=>{
  const raw=req.params.path;
  const path=`/objects/${Array.isArray(raw)?raw.join("/"):raw}`;
  const user=res.locals.authUser as AuthUser;
  try {
    const rows=await db.select({key:companiesTable.key}).from(companiesTable).where(or(eq(companiesTable.logoPath,path),eq(companiesTable.signaturePath,path)));
    if(!rows.some(row=>user.role==="admin"||user.companyKeys.includes(row.key))){res.sendStatus(404);return;}
    await serveCompanyAsset(path,res);
  }catch(error){req.log.warn({err:error},"Asset retrieval failed");res.sendStatus(404);}
});
export default router;
