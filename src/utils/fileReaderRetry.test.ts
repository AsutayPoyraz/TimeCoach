import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSafeDataUrlResult,
  readFileAsDataUrlWithRetry,
  validatePickedFile,
} from './fileReaderRetry';

test('validatePickedFile rejects unsupported MIME, empty files, and oversized files', () => {
  const rule = {
    allowedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    maxBytes: 1_000_000,
    invalidTypeMessage: 'Geçersiz tür',
    oversizeMessage: 'Dosya çok büyük',
  };

  assert.deepEqual(validatePickedFile({ type: 'text/plain', size: 120 }, rule), {
    ok: false,
    error: 'Geçersiz tür',
  });
  assert.equal(validatePickedFile({ type: 'application/pdf', size: 0 }, rule).ok, false);
  assert.deepEqual(validatePickedFile({ type: 'image/png', size: 2_000_000 }, rule), {
    ok: false,
    error: 'Dosya çok büyük',
  });
  assert.deepEqual(validatePickedFile({ type: 'application/pdf', size: 2500 }, rule), {
    ok: true,
  });
});

test('parseSafeDataUrlResult detects empty or corrupt data URL payloads', () => {
  assert.equal(parseSafeDataUrlResult(null).ok, false);
  assert.equal(parseSafeDataUrlResult('data:image/png;base64,').ok, false);
  assert.equal(parseSafeDataUrlResult('invalid').ok, false);
  assert.deepEqual(parseSafeDataUrlResult('data:image/png;base64,AAAA'), {
    ok: true,
    dataUrl: 'data:image/png;base64,AAAA',
  });
});

test('readFileAsDataUrlWithRetry reports unreadable file error and succeeds on retry', () => {
  let attempt = 0;
  const fakeFile = { name: 'soru.pdf', type: 'application/pdf', size: 512 } as unknown as File;

  const mockFactory = () => {
    attempt += 1;
    const reader = {
      result: attempt === 1 ? null : 'data:application/pdf;base64,JVBERi0xLjQK',
      onload: null as null | (() => void),
      onerror: null as null | (() => void),
      onabort: null as null | (() => void),
      readAsDataURL() {
        if (attempt === 1) {
          this.onerror?.();
        } else {
          this.onload?.();
        }
      },
    };
    return reader as unknown as FileReader;
  };

  let failedName = '';
  let loadedUrl = '';

  readFileAsDataUrlWithRetry(
    fakeFile,
    {
      onSuccess: (url) => {
        loadedUrl = url;
      },
      onFailure: (failure) => {
        failedName = failure.fileName;
      },
    },
    mockFactory
  );

  assert.equal(failedName, 'soru.pdf');
  assert.equal(loadedUrl, '');

  // Retry the failed file
  readFileAsDataUrlWithRetry(
    fakeFile,
    {
      onSuccess: (url) => {
        loadedUrl = url;
      },
      onFailure: () => {
        assert.fail('Retry should succeed');
      },
    },
    mockFactory
  );

  assert.equal(loadedUrl, 'data:application/pdf;base64,JVBERi0xLjQK');
});
