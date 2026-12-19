import { pool } from '../../config/database.js';

const INTERNAL_ERROR_BODY = {
    success: false,
    error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: '伺服器內部錯誤'
    }
};

function isRetryableDatabaseError(error) { // 判斷是否為可重試的資料庫錯誤
    return [
        '40001',
        '40P01',
        '57P01',
        '57P02',
        '57P03',
        'ECONNRESET',
        'ETIMEDOUT',
        'ECONNREFUSED'
    ].includes(error.code)
        || (typeof error.code === 'string' && error.code.startsWith('08'));
}

function toFailureResponse(error) {
    if (error.httpStatus) {
        return {
            status: error.httpStatus,
            body: {
                success: false,
                error: {
                    code: error.code,
                    message: error.message
                }
            }
        };
    }

    return {
        status: 500,
        body: {
            success: false,
            error: {
                code: 'INTERNAL_SERVER_ERROR',
                message: '伺服器內部錯誤'
            }
        }
    };
}

function inProgressResponse() {
    return {
        response: {
            status: 409,
            body: {
                success: false,
                error: {
                    code: 'IDEMPOTENCY_REQUEST_IN_PROGRESS',
                    message: '相同的冪等請求仍在處理中'
                }
            }
        }
    };
}

export async function claimOrderIdempotency({
    actorKey,
    idempotencyKey,
    requestHash,
    requestPath,
    httpMethod = 'POST'
}) {
    await pool.query(
        `
        DELETE FROM idempotency_keys
        WHERE actor_key = $1
          AND http_method = $2
          AND request_path = $3
          AND idempotency_key = $4
          AND expires_at <= CURRENT_TIMESTAMP
        `,
        [actorKey, httpMethod, requestPath, idempotencyKey]
    );

    const insertResult = await pool.query(
        `
        INSERT INTO idempotency_keys (
            actor_key,
            http_method,
            request_path,
            idempotency_key,
            request_hash,
            status
        )
        VALUES ($1, $2, $3, $4, $5, 'PROCESSING')
        ON CONFLICT (actor_key, http_method, request_path, idempotency_key)
        DO NOTHING
        RETURNING id::text AS id
        `,
        [actorKey, httpMethod, requestPath, idempotencyKey, requestHash]
    );

    if (insertResult.rows[0]) {
        return { id: insertResult.rows[0].id };
    }

    const existingResult = await pool.query(
        `
        SELECT
            id::text AS id,
            request_hash,
            status,
            retryable,
            response_status,
            response_body
        FROM idempotency_keys
        WHERE actor_key = $1
          AND http_method = $2
          AND request_path = $3
          AND idempotency_key = $4
        `,
        [actorKey, httpMethod, requestPath, idempotencyKey]
    );
    const existing = existingResult.rows[0];

    if (!existing) {
        throw new Error('無法取得冪等請求紀錄');
    }

    if (existing.request_hash !== requestHash) {
        return {
            response: {
                status: 409,
                body: {
                    success: false,
                    error: {
                        code: 'IDEMPOTENCY_KEY_REUSED',
                        message: '相同的 Idempotency-Key 不可搭配不同的請求內容'
                    }
                }
            }
        };
    }

    if (existing.status === 'COMPLETED') {
        return {
            response: {
                status: existing.response_status,
                body: existing.response_body
            }
        };
    }

    if (existing.status === 'FAILED' && existing.retryable) {
        const retryResult = await pool.query(
            `
            UPDATE idempotency_keys
            SET status = 'PROCESSING',
                retryable = FALSE,
                response_status = NULL,
                response_body = NULL,
                created_at = CURRENT_TIMESTAMP,
                expires_at = CURRENT_TIMESTAMP + INTERVAL '24 hours'
            WHERE id = $1
              AND status = 'FAILED'
              AND retryable = TRUE
            RETURNING id::text AS id
            `,
            [existing.id]
        );

        if (retryResult.rows[0]) {
            return { id: retryResult.rows[0].id };
        }
    } else if (existing.status === 'FAILED') {
        return {
            response: {
                status: existing.response_status ?? 500,
                body: existing.response_body ?? INTERNAL_ERROR_BODY
            }
        };
    } else if (existing.status === 'PROCESSING') {
        return inProgressResponse();
    }

    const currentResult = await pool.query(
        `
        SELECT status, response_status, response_body
        FROM idempotency_keys
        WHERE id = $1
        `,
        [existing.id]
    );
    const current = currentResult.rows[0];

    if (current.status === 'COMPLETED' || current.status === 'FAILED') {
        return {
            response: {
                status: current.response_status ?? 500,
                body: current.response_body ?? INTERNAL_ERROR_BODY
            }
        };
    }

    return inProgressResponse();
}

export async function completeOrderIdempotency(
    client,
    id,
    responseBody,
    responseStatus = 201
) {
    await client.query(
        `
        UPDATE idempotency_keys
        SET status = 'COMPLETED',
            retryable = FALSE,
            response_status = $3,
            response_body = $2::jsonb
        WHERE id = $1
        `,
        [id, JSON.stringify(responseBody), responseStatus]
    );
}

export async function markOrderIdempotencyFailed(id, error) {
    const failure = toFailureResponse(error);

    await pool.query(
        `
        UPDATE idempotency_keys
        SET status = 'FAILED',
            retryable = $2,
            response_status = $3,
            response_body = $4::jsonb
        WHERE id = $1
          AND status = 'PROCESSING'
        `,
        [id, isRetryableDatabaseError(error), failure.status, JSON.stringify(failure.body)]
    );

    return failure;
}
