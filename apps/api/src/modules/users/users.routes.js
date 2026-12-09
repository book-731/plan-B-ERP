import { authenticate } from '../../middlewares/authenticate.js';
import { requirePermission } from '../../middlewares/requirePermission.js';
import { validateQuery } from '../../middlewares/validateQuery.js';
import {validateBody} from '../../middlewares/validateBody.js';
import {validateParams} from '../../middlewares/validateParams.js';
import { listUsersController, addUserController, updateUserController } from './users.controller.js';
import { listUsersQuerySchema, createUserSchema, updateUserSchema, userIdParamSchema } from './users.validation.js';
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

router.patch('/:id',
    authenticate,
    requirePermission('user:write'),
    validateParams(userIdParamSchema),
    validateBody(updateUserSchema),
    updateUserController
);

export default router;
