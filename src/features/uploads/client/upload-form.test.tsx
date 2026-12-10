import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '@/core/errors/app-error';
import { renderWithIntl } from '@/test/intl';

import { MAX_UPLOAD_BYTES, type UploadResult } from '../limits';
import messages from '../messages/en.json';
import type { UploadOptions } from './upload-client';
import { UploadForm } from './upload-form';

type Upload = (file: File, options: UploadOptions) => Promise<UploadResult>;
const textFile = () => new File(['hello'], 'notes.txt', { type: 'text/plain' });

function setup(upload: Upload) {
  renderWithIntl(<UploadForm upload={upload} />, messages);
  return userEvent.setup({ applyAccept: false });
}

describe('UploadForm', () => {
  it('requires a file and checks size and type in the browser', async () => {
    const upload = vi.fn<Upload>();
    const user = setup(upload);
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText('Choose a file.')).toBeInTheDocument();
    const input = screen.getByLabelText('File');
    await user.upload(input, new File(['<b>'], 'page.html', { type: 'text/html' }));
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText(/not allowed/)).toBeInTheDocument();
    await user.upload(
      input,
      new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.txt', { type: 'text/plain' }),
    );
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByText('The file is larger than 2 MB.')).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it('shows progress while uploading and the result afterwards', async () => {
    let finish: (result: UploadResult) => void = () => undefined;
    const user = setup((_file, { onProgress }) => {
      onProgress?.(40);
      return new Promise((resolve) => (finish = resolve));
    });
    await user.upload(screen.getByLabelText('File'), textFile());
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByRole('progressbar', { name: 'Upload progress' })).toBeInTheDocument();
    expect(screen.getByText('40% uploaded')).toBeInTheDocument();
    finish({ name: 'notes.txt', size: 5, type: 'text/plain', sha256: 'abc123' });
    expect(await screen.findByText('abc123')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('can cancel an upload in progress', async () => {
    const user = setup(
      (_file, { signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new AppError({ code: 'ABORTED', status: 0, message: 'cancelled' }));
          });
        }),
    );
    await user.upload(screen.getByLabelText('File'), textFile());
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The upload was cancelled.');
  });

  it('explains server rejections', async () => {
    const user = setup(() =>
      Promise.reject(new AppError({ code: 'UNSUPPORTED_FILE_TYPE', status: 415, message: 'x' })),
    );
    await user.upload(screen.getByLabelText('File'), textFile());
    await user.click(screen.getByRole('button', { name: 'Upload' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('does not match');
  });
});
