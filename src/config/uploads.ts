import path from "node:path";

// shortcut: local disk, so files live only on this host; swap saveImage's body for S3/Cloudinary when deploying to several servers.
export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
