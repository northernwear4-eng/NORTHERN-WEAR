process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-that-is-long-enough-123';
process.env.LOG_LEVEL = 'silent';
process.env.UPLOAD_DIR = `${process.env.TEMP || process.env.TMPDIR || '/tmp'}/northwear-test-uploads-${process.pid}`;
process.env.TRYON_PROVIDER = 'mock';
