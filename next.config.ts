import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain static files: this demo has no server and no database.
  output: "export",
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
