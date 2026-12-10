import { mixed, object } from 'yup';

import { isAllowedType, MAX_UPLOAD_BYTES } from './limits';

/** Browser-side checks before sending; the Route Handler checks again, including content. */
export const uploadSchema = object({
  files: mixed<FileList>()
    .test('required', 'fileRequired', (files) => (files?.length ?? 0) > 0)
    .test('size', 'fileTooLarge', (files) => !files?.[0] || files[0].size <= MAX_UPLOAD_BYTES)
    .test('type', 'fileType', (files) => !files?.[0] || isAllowedType(files[0].type))
    .required('fileRequired'),
});
