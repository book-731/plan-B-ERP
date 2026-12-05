import express from "express";
import { validateBody } from "../../middlewares/validateBody.js";
import { loginSchema } from "./auth.validation.js";
import { loginController, currentUserController} from "./auth.controller.js";
import { authenticate } from "../../middlewares/authenticate.js";

const router = express.Router();

router.post('/login',validateBody(loginSchema),loginController);
router.get('/me', authenticate, currentUserController);
export default router;