import { Router, type IRouter } from "express";
import { RequestUploadUrlBody } from "@workspace/api-zod";
import {
  createCompanyAssetUpload,
  getCompanyAsset,
  pipeCompanyAsset,
} from "../lib/object-storage";
import { requireAdmin } from "../lib/auth";

const router: IRouter = Router();

router.post("/storage/uploads/request-url", requireAdmin, async (req, res): Promise<void> => {
  const parsed = RequestUploadUrlBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Use a PNG, JPEG, or WebP image up to 5 MB." });
    return;
  }
  try {
    res.json(await createCompanyAssetUpload());
  } catch (error) {
    req.log.error({ err: error }, "Failed to create company asset upload URL");
    res.status(500).json({ error: "Could not prepare the image upload." });
  }
});

router.get("/storage/objects/*path", async (req, res): Promise<void> => {
  const raw = req.params.path;
  const wildcard = Array.isArray(raw) ? raw.join("/") : raw;
  try {
    const file = await getCompanyAsset(`/objects/${wildcard}`);
    await pipeCompanyAsset(file, res);
  } catch (error) {
    req.log.warn({ err: error }, "Company asset not found");
    res.status(404).json({ error: "Image not found" });
  }
});

export default router;