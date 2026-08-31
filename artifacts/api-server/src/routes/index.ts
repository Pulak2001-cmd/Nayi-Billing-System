import { Router, type IRouter } from "express";
import healthRouter from "./health";
import invoicesRouter from "./invoices";
import companiesRouter from "./companies";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(invoicesRouter);
router.use(companiesRouter);
router.use(storageRouter);

export default router;
