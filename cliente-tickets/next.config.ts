import type { NextConfig } from "next";

const nextConfig = {
  allowedDevOrigins: [
    'localhost:3000',
    '127.0.0.1:3000',
    '127.0.0.1',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'pc134.ad.grupoloscar.net',
    'pc134.ad.grupoloscar.net:3000',
  ],
};

export default nextConfig;