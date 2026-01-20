/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Exclude @xenova/transformers and related packages from client-side bundle
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        stream: false,
        util: false,
        buffer: false,
        process: false,
      }
      
      // Exclude server-only packages from client bundle
      config.externals = config.externals || []
      config.externals.push({
        '@xenova/transformers': 'commonjs @xenova/transformers',
        'onnxruntime-node': 'commonjs onnxruntime-node',
        'sharp': 'commonjs sharp',
      })
    }
    
    // Handle .node files (native modules)
    config.module.rules.push({
      test: /\.node$/,
      use: 'ignore-loader',
    })
    
    return config
  },
  
  // Ensure server-side only packages are not included in client bundle
  experimental: {
    serverComponentsExternalPackages: ['@xenova/transformers', 'onnxruntime-node', 'sharp']
  }
}

module.exports = nextConfig

