import { Router, type IRouter } from "express";
import healthRouter from "./health";
import chatRouter from "./chat";
import marketdataRouter from "./marketdata";
import analysisRouter from "./analysis";

const router: IRouter = Router();

router.use(healthRouter);
router.use(chatRouter);
router.use(marketdataRouter);
router.use(analysisRouter);

export default router;
