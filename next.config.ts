import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      {
        pathname: "/api/image",
      },
      { pathname: "/images/alina-newborn-01.webp", search: "" },
      { pathname: "/images/alina-newborn-02.webp", search: "" },
    ],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
        pathname: "/gift-images/**",
      },
    ],
  },
};

export default nextConfig;
