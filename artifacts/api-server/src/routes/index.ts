import { Router, type IRouter } from "express";
import healthRouter from "./health";
import chatRouter from "./chat";
import marketdataRouter from "./marketdata";
import analysisRouter from "./analysis";
import enginesRouter from "./engines";
import indicatorsRouter from "./indicators";
import screeningRouter from "./screening";
import pyProxyRouter from "./pyProxy";

const router: IRouter = Router();

router.use(healthRouter);
router.use(chatRouter);
router.use(marketdataRouter);
router.use(analysisRouter);
router.use(enginesRouter);
router.use(indicatorsRouter);
router.use(screeningRouter);
router.use(pyProxyRouter);

export default router;
