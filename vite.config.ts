import { defineConfig, Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve } from 'path'
import sharp from 'sharp'
import { bundledCharacters } from './src/bundledCharacters'

// 只生成内置角色的手机版，不扫描或打包用户自行放入的角色卡。
function mobileAvatars(): Plugin {
  return {
    name: 'mobile-avatars',
    apply: 'build',
    async generateBundle() {
      for (const { id, image } of bundledCharacters) {
        const source = await sharp(resolve(__dirname, 'public', image))
          .resize({ width: 480, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()
        this.emitFile({ type: 'asset', fileName: `avatars/${id}.webp`, source })
      }
    }
  }
}

const removeManifestPlugin = (): Plugin => ({
  name: 'remove-manifest',
  transformIndexHtml(html) {
    return html.replace(/<link rel="manifest" href="\/manifest\.webmanifest" \/>/g, '')
  }
})

function getBeijingTime(): string {
  const now = new Date()
  const beijingOffset = 8 * 60
  const utcOffset = now.getTimezoneOffset()
  const beijingTime = new Date(now.getTime() + (beijingOffset + utcOffset) * 60 * 1000)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${beijingTime.getFullYear()}-${pad(beijingTime.getMonth() + 1)}-${pad(beijingTime.getDate())} ${pad(beijingTime.getHours())}:${pad(beijingTime.getMinutes())}:${pad(beijingTime.getSeconds())}`
}

const buildTime = getBeijingTime()

export default defineConfig(({ command, mode }) => {
  const isDev = mode === 'development'

  return {
    base: isDev ? '/' : '/role-play/',
    define: {
      __APP_BUILD_TIME__: JSON.stringify(buildTime)
    },
    plugins: [
      vue(),
      mobileAvatars(),
      ...(isDev ? [removeManifestPlugin()] : []),
      ...(!isDev ? [VitePWA({
        // 由应用统一注册。新版安装完成后等旧窗口关闭再接管，避免打断聊天。
        injectRegister: false,
        includeAssets: ['favicon.png'],
        manifest: {
          name: 'Role-Play',
          short_name: 'RolePlay',
          description: 'Role-Play - Role Play & Chat Application',
          theme_color: '#1f2937',
          background_color: '#1f2937',
          display: 'standalone',
          display_override: ['standalone', 'fullscreen', 'minimal-ui'],
          orientation: 'portrait',
          start_url: './',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        },
        workbox: {
          inlineWorkboxRuntime: true,
          clientsClaim: true,
          skipWaiting: false,
          globPatterns: [
            'index.html', 'favicon.png', 'default-avatar.svg', 'pwa-*.png', 'jquery.min.js',
            'assets/{index,ChatView,ChatSessionModal,ChatSearchModal,CustomModelConfigModal,AvatarImage*,messageRenderer,vuedraggable.umd}-*.{js,css}'
          ],
          navigateFallbackAllowlist: [/^\/role-play\/(?:index\.html)?(?:\?.*)?$/],
          runtimeCaching: [
            {
              // 仅缓存本站构建的带哈希静态模块，不接管模型、登录和同步请求。
              urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/role-play\/assets\/[\w.-]+-[\w-]+\.(js|css)$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'role-play-lazy-assets',
                expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] }
              }
            }
          ]
        }
      })] : [])
    ],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src')
      }
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true
        },
        // 本地开发时由同源 Vite 服务转发到本机模型网关，避免浏览器跨域拦截
        '/local-llm': {
          target: 'http://127.0.0.1:3425',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/local-llm/, '')
        }
      }
    },
    build: {
      outDir: resolve(__dirname, './dist'),
      emptyOutDir: true
    }
  }
})
