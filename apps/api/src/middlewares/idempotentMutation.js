import { createHash } from 'node:crypto';
import { pool } from '../config/database.js';
import {
    claimIdempotency,
    completeIdempotency,
    markIdempotencyFailed
} from '../repositories/idempotency.repository.js';

// 此處使用已通過 Zod 驗證的 body。物件欄位順序由 schema 決定。
export function idempotentMutation(status, message, mutate) {
    return async (req, res) => {
        const requestPath = req.baseUrl.toLowerCase()
            + req.route.path.replace(':id', req.validatedParams?.id ?? '');
        const claim = await claimIdempotency({
            actorKey: req.auth.userId,
            idempotencyKey: req.idempotencyKey,
            requestHash: createHash('sha256').update(JSON.stringify(req.body)).digest('hex'),
            requestPath,
            httpMethod: req.method
        });

        if (claim.response) {
            return res.status(claim.response.status).json(claim.response.body);
        }

        let client;
        let body;
        let failure;
        try {
            client = await pool.connect();
            await client.query('BEGIN');
            const data = await mutate(client, req);
            body = { success: true, message, data };
            await completeIdempotency(client, claim.id, body, status);
            await client.query('COMMIT');
        } catch (error) {
            failure = error;
            if (client) {
                try {
                    await client.query('ROLLBACK');
                } catch (rollbackError) {
                    client.release(rollbackError);
                    client = undefined;
                }
            }
        } finally {
            client?.release();
        }

        if (failure) {
            if (!failure.httpStatus) {
                console.error(failure);
            }
            const response = await markIdempotencyFailed(claim.id, failure);
            return res.status(response.status).json(response.body);
        }
        return res.status(status).json(body);
    };
}
