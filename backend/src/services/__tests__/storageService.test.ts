import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// Mock environment variables
const mockEnv = {
  AWS_S3_BUCKET_NAME: 'test-bucket',
  AWS_ACCESS_KEY_ID: 'test-access-key',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
  AWS_DEFAULT_REGION: 'auto',
  AWS_ENDPOINT_URL: 'https://storage.railway.app',
};

// Hoisted mocks for AWS SDK
const { mockSend, mockGetSignedUrl, mockS3ClientConfig } = vi.hoisted(() => ({
  mockSend: vi.fn(),
  mockGetSignedUrl: vi.fn(() =>
    Promise.resolve('https://signed-url.example.com/file?signature=abc123')
  ),
  mockS3ClientConfig: vi.fn(),
}));

// Mock S3Client and Commands as proper class constructors
vi.mock('@aws-sdk/client-s3', () => {
  return {
    S3Client: class MockS3Client {
      constructor(config: unknown) {
        mockS3ClientConfig(config);
      }

      send = mockSend;
    },
    PutObjectCommand: class MockPutObjectCommand {
      constructor(public params: Record<string, unknown>) {}
    },
    DeleteObjectCommand: class MockDeleteObjectCommand {
      constructor(public params: Record<string, unknown>) {}
    },
    HeadObjectCommand: class MockHeadObjectCommand {
      constructor(public params: Record<string, unknown>) {}
    },
    GetObjectCommand: class MockGetObjectCommand {
      constructor(public params: Record<string, unknown>) {}
    },
  };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: mockGetSignedUrl,
}));

describe('storageService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    // Set up mock environment variables
    process.env = { ...originalEnv, ...mockEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('isStorageConfigured', () => {
    it('returns true when all required env vars are set', async () => {
      const { isStorageConfigured } = await import('../storageService');
      expect(isStorageConfigured()).toBe(true);
    });

    it('returns false when BUCKET is missing', async () => {
      delete process.env.AWS_S3_BUCKET_NAME;
      // Force reimport to get fresh module state
      vi.resetModules();
      const { isStorageConfigured } = await import('../storageService');
      expect(isStorageConfigured()).toBe(false);
    });
  });

  describe('configuration', () => {
    it('getMissingConfig returns all missing required vars', async () => {
      delete process.env.AWS_S3_BUCKET_NAME;
      delete process.env.AWS_ACCESS_KEY_ID;
      delete process.env.AWS_SECRET_ACCESS_KEY;

      vi.resetModules();
      const { getMissingConfig } = await import('../storageService');

      expect(getMissingConfig()).toEqual([
        'AWS_S3_BUCKET_NAME',
        'AWS_ACCESS_KEY_ID',
        'AWS_SECRET_ACCESS_KEY',
      ]);
    });

    it('applies default endpoint and region when generating a presigned URL', async () => {
      delete process.env.AWS_DEFAULT_REGION;
      delete process.env.AWS_ENDPOINT_URL;
      mockSend.mockResolvedValue({});

      vi.resetModules();
      const { getPresignedDownloadUrl } = await import('../storageService');
      await getPresignedDownloadUrl('uploads/example.pdf');

      expect(mockS3ClientConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          region: 'auto',
          endpoint: expect.any(String),
        })
      );
      expect(mockGetSignedUrl).toHaveBeenCalled();
    });
  });

  describe('uploadFiles validation', () => {
    it('rejects an unsupported mime type', async () => {
      vi.resetModules();
      const { uploadFiles } = await import('../storageService');
      const [result] = await uploadFiles([
        {
          originalname: 'unsupported.json',
          mimetype: 'application/json',
          size: 10,
          buffer: Buffer.from('{}'),
        } as Express.Multer.File,
      ]);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('Only image files');
      }
      expect(mockSend).not.toHaveBeenCalled();
    });
  });

  describe('uploadFiles single-file behavior', () => {
    beforeEach(() => {
      process.env = { ...originalEnv, ...mockEnv };
      mockSend.mockResolvedValue({});
    });

    it('rejects files exceeding max size', async () => {
      vi.resetModules();
      const { uploadFiles, MAX_FILE_SIZE } = await import('../storageService');

      const mockFile = {
        originalname: 'large.png',
        mimetype: 'image/png',
        size: MAX_FILE_SIZE + 1,
        buffer: Buffer.from('x'.repeat(100)),
      } as Express.Multer.File;

      const [result] = await uploadFiles([mockFile]);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('exceeds maximum');
      }
    });

    it('reports object-storage upload errors', async () => {
      mockSend.mockRejectedValue(new Error('S3 connection failed'));
      vi.resetModules();
      const { uploadFiles } = await import('../storageService');

      const mockFile = {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: 1024,
        buffer: Buffer.from('test'),
      } as Express.Multer.File;

      const [result] = await uploadFiles([mockFile]);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('Failed to upload file');
      }
    });

    it('uses Unknown error fallback when upload throws non-Error value', async () => {
      mockSend.mockRejectedValue('boom');
      vi.resetModules();
      const { uploadFiles } = await import('../storageService');

      const mockFile = {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: 1024,
        buffer: Buffer.from('test'),
      } as Express.Multer.File;

      const [result] = await uploadFiles([mockFile]);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('Unknown error');
      }
    });
  });

  describe('uploadFiles', () => {
    beforeEach(() => {
      process.env = { ...originalEnv, ...mockEnv };
      mockSend.mockResolvedValue({});
    });

    it('uploads multiple files', async () => {
      vi.resetModules();
      const { uploadFiles } = await import('../storageService');

      const mockFiles = [
        {
          originalname: 'file1.png',
          mimetype: 'image/png',
          size: 1024,
          buffer: Buffer.from('test1'),
        },
        {
          originalname: 'file2.pdf',
          mimetype: 'application/pdf',
          size: 2048,
          buffer: Buffer.from('test2'),
        },
      ] as Express.Multer.File[];

      const results = await uploadFiles(mockFiles, 'claims/1');

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(true);
    });

    it('rejects when exceeding MAX_FILES_UPLOAD', async () => {
      vi.resetModules();
      const { uploadFiles, MAX_FILES_UPLOAD } = await import('../storageService');

      // Create 11 mock files (exceeds MAX_FILES_UPLOAD of 10)
      const mockFiles = Array.from({ length: 11 }, (_, i) => ({
        originalname: `file${i + 1}.png`,
        mimetype: 'image/png',
        size: 1024,
        buffer: Buffer.from(`test${i}`),
      })) as Express.Multer.File[];

      const results = await uploadFiles(mockFiles);

      expect(results).toHaveLength(11);
      expect(results.every((r) => !r.success)).toBe(true);
      expect(results[0]).toMatchObject({
        success: false,
        error: `Cannot upload more than ${MAX_FILES_UPLOAD} files`,
      });
    });
  });

  describe('deleteFile', () => {
    beforeEach(() => {
      process.env = { ...originalEnv, ...mockEnv };
    });

    it('deletes a stored file', async () => {
      mockSend.mockResolvedValue({});
      vi.resetModules();
      const { deleteFile } = await import('../storageService');

      const result = await deleteFile('test-folder/abc123.png');

      expect(result).toBe(true);
    });

    it('returns false on delete error', async () => {
      mockSend.mockRejectedValue(new Error('Delete failed'));
      vi.resetModules();
      const { deleteFile } = await import('../storageService');

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const result = await deleteFile('test-folder/abc123.png');

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('getPresignedDownloadUrl', () => {
    beforeEach(() => {
      process.env = { ...originalEnv, ...mockEnv };
      mockSend.mockResolvedValue({});
    });

    it('generates a presigned URL', async () => {
      vi.resetModules();
      const { getPresignedDownloadUrl } = await import('../storageService');

      const url = await getPresignedDownloadUrl('test-folder/abc123.png');

      expect(url).toContain('https://signed-url.example.com');
      expect(mockGetSignedUrl).toHaveBeenCalled();
    });

    it('still generates URL when head object check fails', async () => {
      mockSend.mockRejectedValueOnce(new Error('not found'));

      vi.resetModules();
      const { getPresignedDownloadUrl } = await import('../storageService');

      const url = await getPresignedDownloadUrl('missing/file.png');

      expect(url).toContain('https://signed-url.example.com');
      expect(mockGetSignedUrl).toHaveBeenCalled();
    });
  });
  it.each([
    { files: undefined, error: 'Invalid files payload' },
    { files: [{ mimetype: 'image/png', size: 1 }], error: 'No valid files provided' },
  ])('rejects invalid upload batches before writing to storage', async ({ files, error }) => {
    const { uploadFiles } = await import('../storageService');
    mockSend.mockClear();
    await expect(uploadFiles(files)).resolves.toEqual([{ success: false, error }]);
    expect(mockSend).not.toHaveBeenCalled();
  });
});
