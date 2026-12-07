import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import {validateBody} from '../../middlewares/validateBody.js';
import { listUsersController, addUserController } from './users.controller.js';
import { listUsersQuerySchema, createUserSchema } from './users.validation.js';
import express from 'express';

const router = express.Router();

router.get('/',
    authenticate,
    requirePermission('user:read'),
    validateQuery(listUsersQuerySchema),
    listUsersController
);

router.post('/',
    authenticate,
    requirePermission('user:write'),
    validateBody(createUserSchema),
    addUserController
);



export default router;
