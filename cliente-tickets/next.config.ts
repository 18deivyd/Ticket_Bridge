import type { NextConfig } from "next";

const extraDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: [
    "localhost:3000",
    "127.0.0.1:3000",
    "127.0.0.1",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    ...extraDevOrigins,
  ],
};

export default nextConfig;
