import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const useAuth = create(persist(set => ({
    token: null,
    signIn: ({ access_token: token }) => set({ token }),
    signOut: () => set({ token: null })
}), {
    name: 'plan-b-erp-session',
    storage: createJSONStorage(() => sessionStorage)
}));

export async function request(path, { method = 'GET', body, params, key, signal } = {}) {
    const { token, signOut } = useAuth.getState();
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;

    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(params ?? {})) {
        if (value !== '' && value != null) query.set(name, value);
    }

    const response = await fetch('/api/v1' + path + (query.size ? '?' + query : ''), {
        method, headers, body: JSON.stringify(body), signal
    });
    const result = await response.json().catch(() => null);
    if (response.ok && result?.success) return result;

    if (response.status === 401 && path !== '/auth/login' && token === useAuth.getState().token) signOut();
    const error = new Error(result?.error?.message ?? '目前無法取得伺服器回應');
    error.status = response.status;
    error.code = result?.error?.code;
    error.details = result?.error?.details;
    throw error;
}

export function useResource(path, params, enabled = true) {
    return useQuery({
        queryKey: [path, params],
        queryFn: ({ signal }) => request(path, { params, signal }),
        enabled
    });
}

export function useChoices(path, enabled) {
    return useQuery({
        queryKey: [path, 'choices'],
        enabled,
        queryFn: async ({ signal }) => {
            const first = await request(path, { params: { page_size: 100 }, signal });
            const choices = [...first.data];
            const pages = first.meta ? Math.ceil(first.meta.total / first.meta.page_size) : 1;
            for (let page = 2; page <= pages; page++) {
                const next = await request(path, { params: { page, page_size: 100 }, signal });
                choices.push(...next.data);
            }
            return choices;
        }
    }).data;
}

export function useAction(paths = []) {
    const queryClient = useQueryClient();
    const pendingKeys = useRef(new Map());
    return useMutation({
        mutationFn: async ({ path, method = 'POST', body, idempotent }) => {
            if (!idempotent) return request(path, { method, body });

            const signature = JSON.stringify([method, path, body]);
            const key = pendingKeys.current.get(signature)
                ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
            pendingKeys.current.set(signature, key);
            try {
                const result = await request(path, { method, body, key });
                pendingKeys.current.delete(signature);
                return result;
            } catch (error) {
                if (error.status < 500 && error.code !== 'IDEMPOTENCY_REQUEST_IN_PROGRESS') {
                    pendingKeys.current.delete(signature);
                }
                throw error;
            }
        },
        onSuccess: () => Promise.all(paths.map(path => queryClient.invalidateQueries({ queryKey: [path] })))
    });
}
