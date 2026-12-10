import axios, { isAxiosError, isCancel } from 'axios';

import { AppError } from '@/core/errors/app-error';
import { appErrorFromProblem } from '@/core/errors/problem';

import type { UploadResult } from '../limits';

/**
 * Axios is used here, and only here, because the browser's fetch cannot report upload progress
 * (Next.js blueprint: "Axios is added only for a documented need"). Same-origin requests carry
 * cookies; errors become AppError like everywhere else.
 */
export const uploadHttp = axios.create({ timeout: 60_000 });

export interface UploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  /** Base URL; only needed outside the browser (tests). */
  baseURL?: string;
}

export async function uploadFile(file: Blob & { name?: string }, options: UploadOptions = {}) {
  const body = new FormData();
  body.append('file', file, file.name ?? 'upload');
  try {
    const response = await uploadHttp.post<UploadResult>('/api/uploads', body, {
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      onUploadProgress: (event) => {
        if (event.total) options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      },
    });
    return response.data;
  } catch (error) {
    if (isCancel(error)) {
      throw new AppError({ code: 'ABORTED', status: 0, message: 'Upload cancelled', cause: error });
    }
    if (isAxiosError(error) && error.response) {
      const requestId = error.response.headers['x-request-id'] as string | undefined;
      throw appErrorFromProblem(error.response.status, error.response.data, requestId);
    }
    throw new AppError({
      code: isAxiosError(error) && error.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR',
      status: 0,
      message: 'Upload failed without a response',
      cause: error,
    });
  }
}
