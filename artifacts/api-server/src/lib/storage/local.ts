import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { Pool } from "pg";
import { storageRoot } from "./config";
import { UUID, MAX_BYTES, imageType } from "./validation";
let pool: Pool | undefined;
function sql() { return pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 4 }); }
function filename(id: string) {
  if (!UUID.test(id)) throw new Error("Invalid asset ID");
  return join(storageRoot(), "company-assets", id);
}
export async function issue(userId: number, size: number, contentType: string) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES || !["image/png","image/jpeg","image/webp"].includes(contentType)) throw new Error("Invalid image metadata");
  const id = randomUUID();
  await fs.mkdir(join(storageRoot(), "company-assets"), {recursive:true,mode:0o750});
  await sql().query("INSERT INTO storage_assets (id,owner_id,byte_size,content_type,expires_at) VALUES ($1,$2,$3,$4,now()+interval '15 minutes')", [id,userId,size,contentType]);
  return {uploadURL: `/api/storage/uploads/local/${id}`,objectPath:`/objects/company-assets/${id}`};
}
export async function save(id: string, userId: number, contentType: string, data: Buffer) {
  if (!UUID.test(id) || !Buffer.isBuffer(data) || data.length > MAX_BYTES || imageType(data)!==contentType) return false;
  const client=await sql().connect();
  const dest=filename(id), temp=dest+"."+randomUUID()+".tmp";
  let published=false;
  try {
    await client.query("BEGIN");
    const ticket=await client.query("SELECT id FROM storage_assets WHERE id=$1 AND owner_id=$2 AND byte_size=$3 AND content_type=$4 AND uploaded_at IS NULL AND expires_at>now() FOR UPDATE",[id,userId,data.length,contentType]);
    if (!ticket.rowCount) { await client.query("ROLLBACK"); return false; }
    await fs.writeFile(temp,data,{flag:"wx",mode:0o640});
    await fs.link(temp,dest); published=true;
    await client.query("UPDATE storage_assets SET uploaded_at=now() WHERE id=$1",[id]);
    await client.query("COMMIT"); return true;
  } catch(e) {
    await client.query("ROLLBACK").catch(()=>undefined);
    if(published) await fs.unlink(dest).catch(()=>undefined);
    throw e;
  } finally { await fs.unlink(temp).catch(()=>undefined); client.release(); }
}
export async function owned(path: string,userId:number) {
  const id=path.replace(/^\/objects\/company-assets\//, "");
  if (!UUID.test(id)) return false;
  const result=await sql().query("SELECT id FROM storage_assets WHERE id=$1 AND owner_id=$2 AND uploaded_at IS NOT NULL",[id,userId]);
  return Boolean(result.rowCount);
}
export async function read(path:string) {
  const id=path.replace(/^\/objects\/company-assets\//, "");
  const file=filename(id);
  const stat=await fs.stat(file);
  if(!stat.isFile() || stat.size>MAX_BYTES) throw new Error("Invalid asset");
  const contents=await fs.readFile(file), contentType=imageType(contents);
  if(!contentType) throw new Error("Invalid image");
  return {contents,contentType};
}
