import { Router, type IRouter } from "express";
import healthRouter from "./health";
import invoicesRouter from "./invoices";
import companiesRouter from "./companies";
import storageRouter from "./storage";
import authRouter from "./auth";
import adminRouter from "./admin";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(requireAuth);
router.use(adminRouter);
router.use(invoicesRouter);
router.use(companiesRouter);
router.use(storageRouter);

export default router;
