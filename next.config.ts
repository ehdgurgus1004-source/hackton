import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // lib/knowledge.ts가 실행 중에 읽는 교육과정 문서를 배포 묶음에 넣는다.
  outputFileTracingIncludes: {
    "/api/resident": ["./data/knowledge/*.md"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
